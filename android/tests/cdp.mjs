#!/usr/bin/env node
// Tiny Chrome DevTools Protocol helper for the fixture acceptance harness.
//
// The test APK enables WebView remote debugging (BuildMode.TEST). The harness
// forwards a local TCP port to the app's webview_devtools_remote_<pid> socket
// and calls this script to assert real rendered DOM state (card id, scroll,
// view state, probe results) or to crash the renderer via Page.crash.
//
// Usage:
//   node cdp.mjs --port 9223 state
//   node cdp.mjs --port 9223 eval '<js expression>'
//   node cdp.mjs --port 9223 crash
//   node cdp.mjs --port 9223 wait --match /spa --timeout 10000
// Options: --port N, --match SUBSTRING (target url filter), --timeout MS.
import http from "node:http";

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--port" || a === "--match" || a === "--timeout") {
      out[a.slice(2)] = argv[++i];
    } else if (a.startsWith("--")) {
      out[a.slice(2)] = "1";
    } else {
      out._.push(a);
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const PORT = Number(args.port || process.env.CDP_PORT || 9222);
const MATCH = args.match || "";
const TIMEOUT = Number(args.timeout || 8000);
const CMD = args._[0] || "state";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getJson(path) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: "127.0.0.1", port: PORT, path, timeout: 1500 },
      (res) => {
        let body = "";
        res.on("data", (d) => { body += d; });
        res.on("end", () => {
          try { resolve(JSON.parse(body)); }
          catch (e) { reject(e); }
        });
      });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(new Error("timeout")); });
  });
}

async function findPage() {
  const deadline = Date.now() + TIMEOUT;
  let lastErr = "no target";
  while (Date.now() < deadline) {
    try {
      const list = await getJson("/json");
      const pages = (list || []).filter((p) => p.type === "page");
      const picked = MATCH
        ? pages.find((p) => (p.url || "").includes(MATCH))
        : pages.find((p) => (p.url || "").startsWith("http://"));
      if (picked) return picked;
      lastErr = "no matching page in " + JSON.stringify(pages.map((p) => p.url));
    } catch (e) {
      lastErr = e.message;
    }
    await sleep(250);
  }
  throw new Error("CDP no page: " + lastErr);
}

class Client {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 1;
    this.pending = new Map();
    this.events = [];
    this.ws.addEventListener("message", (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id && this.pending.has(m.id)) {
        this.pending.get(m.id)(m);
        this.pending.delete(m.id);
      } else if (m.method) {
        this.events.push(m);
      }
    });
  }
  open() {
    return new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (e) => reject(new Error("ws error")));
    });
  }
  send(method, params = {}, timeoutMs = 5000) {
    return new Promise((resolve) => {
      const id = this.id++;
      let done = false;
      const timer = setTimeout(() => {
        if (!done) { done = true; this.pending.delete(id); resolve({ timeout: true }); }
      }, timeoutMs);
      this.pending.set(id, (m) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(m);
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

const STATE_EXPR = `JSON.stringify({
  href: location.href,
  origin: location.origin,
  title: document.title,
  readyState: document.readyState,
  view: (document.getElementById('view-state') || {}).textContent || null,
  cards: [...document.querySelectorAll('[data-card]')].map(e => e.dataset.card),
  rects: [...document.querySelectorAll('[data-card]')].map(e => {
    const r = e.getBoundingClientRect();
    return { id: e.dataset.card, top: Math.round(r.top), bottom: Math.round(r.bottom) };
  }),
  scrollY: Math.round(window.scrollY),
  scrollHeight: document.documentElement.scrollHeight,
  innerHeight: window.innerHeight,
  backHandler: typeof window.__gitgitNativeBack,
  epochToken: (typeof window.__gitgitNativeBackEpoch === 'undefined') ? null : window.__gitgitNativeBackEpoch,
  netProbe: window.__netProbe || null,
  swProbe: window.__swProbe || null
})`;

async function connect() {
  const page = await findPage();
  const client = new Client(page.webSocketDebuggerUrl);
  await client.open();
  return client;
}

if (CMD === "state") {
  const c = await connect();
  const r = await c.send("Runtime.evaluate", { expression: STATE_EXPR, returnByValue: true });
  c.close();
  if (r.timeout || r.error || !r.result || !r.result.result) {
    console.error(JSON.stringify(r));
    process.exit(1);
  }
  console.log(r.result.result.value);
} else if (CMD === "eval") {
  const expr = args._[1] || "null";
  const c = await connect();
  const r = await c.send("Runtime.evaluate", {
    expression: expr, returnByValue: true, awaitPromise: true,
  });
  c.close();
  if (r.timeout || r.error || !r.result) {
    console.error(JSON.stringify(r));
    process.exit(1);
  }
  const res = r.result.result || {};
  if (res.subtype === "error" || r.result.exceptionDetails) {
    console.error(JSON.stringify(r.result));
    process.exit(1);
  }
  const v = res.value;
  console.log(typeof v === "string" ? v : JSON.stringify(v === undefined ? null : v));
} else if (CMD === "crash") {
  const c = await connect();
  const r = await c.send("Page.crash", {}, 1500);
  // The renderer dying usually drops the socket before a reply; either way
  // the crash was requested and the harness asserts recovery afterwards.
  c.close();
  console.log(JSON.stringify({ requested: true, reply: r && r.timeout ? "socket-timeout" : "ok" }));
} else if (CMD === "wait") {
  // Wait until the page's current URL contains --match (or any page exists).
  const deadline = Date.now() + TIMEOUT;
  let last = "";
  while (Date.now() < deadline) {
    try {
      const page = await findPage();
      last = page.url || "";
      if (!MATCH || last.includes(MATCH)) {
        console.log(JSON.stringify({ ok: true, url: last }));
        process.exit(0);
      }
    } catch (e) { last = e.message; }
    await sleep(250);
  }
  console.error(JSON.stringify({ ok: false, url: last }));
  process.exit(1);
} else {
  console.error("unknown command: " + CMD);
  process.exit(2);
}

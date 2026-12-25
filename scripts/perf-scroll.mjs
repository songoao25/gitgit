/* perf-scroll.mjs — feed swipe frame budget evidence (local
   Chromium, 4x CPU throttle, real feed.json, stubbed externals).
   NOT a real-device claim: measures main-thread frame times of a
   programmatic 6-card swipe; iOS Safari numbers will differ but
   regressions in scroll-handler/paint work show up here. */
import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..");
const { chromium } = createRequire(
  process.env.HOME + "/workspace/tools/playwright-pkg/package.json")("playwright-core");
const pwCache = process.env.HOME + "/.cache/ms-playwright";
const shellDir = fs.readdirSync(pwCache)
  .filter((d) => d.startsWith("chromium_headless_shell-")).sort().at(-1);
const exe = ["/chrome-headless-shell-linux64/chrome-headless-shell",
  "/chrome-linux/headless_shell"]
  .map((s) => pwCache + "/" + shellDir + s).find((p) => fs.existsSync(p));
const root = process.env.PERF_ROOT || path.join(repoRoot, "site");
const mime = { ".html": "text/html", ".js": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".png": "image/png",
  ".svg": "image/svg+xml", ".jpg": "image/jpeg" };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory())
    f = path.join(root, "index.html");
  res.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
const feedReal = fs.readFileSync(path.join(root, "feed.json"), "utf8");
/* 800x400 gradient PNG-ish: use og.png bytes for every external image
   so decode/blur layers carry realistic pixels */
const imgBytes = fs.readFileSync(path.join(root, "og.png"));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
  colorScheme: "dark", deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pg = await ctx.newPage();
await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
  (r) => /\.(png|jpe?g|gif|webp|svg)/i.test(new URL(r.request().url()).pathname)
    ? r.fulfill({ contentType: "image/png", body: imgBytes })
    : r.fulfill({ status: 404, body: "404" }));
await pg.route(/\/feed\.json/, (r) =>
  r.fulfill({ contentType: "application/json", body: feedReal }));
await pg.route(/\/api\//, (r) => {
  const u = new URL(r.request().url());
  const body = u.pathname.includes("/api/auth/me")
    ? { configured: true, user: null, starred: [], following: [] }
    : u.pathname.includes("/api/media") ? null : {};
  if (body === null) return r.fulfill({ contentType: "image/png", body: imgBytes });
  return r.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
});
const cdp = await ctx.newCDPSession(pg);
await cdp.send("Performance.enable");
await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.PERF_CPU || 4) });
await pg.addInitScript(() => { try { localStorage.setItem("gitgit:guideSeen", "true"); } catch {} });
await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" }).catch(() => {});
await pg.waitForTimeout(2500);
await cdp.send("Profiler.enable");
await cdp.send("Profiler.setSamplingInterval",{interval:200});
await cdp.send("Profiler.start");
const cards = await pg.evaluate(() =>
  document.querySelectorAll(".card[data-full]").length);
const stats = await pg.evaluate(async () => {
  const feed = document.querySelector("#feed");
  const h = feed.clientHeight;
  const frames = [];
  let last = performance.now(), stop = false;
  const longTasks = [];
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) longTasks.push(Math.round(e.duration));
    }).observe({ entryTypes: ["longtask"] });
  } catch {}
  const loop = (t) => { frames.push(t - last); last = t; if (!stop) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  /* 6 card swipes, 420ms ease each, like a fast thumb */
  for (let c = 0; c < 6; c++) {
    const from = feed.scrollTop, to = from + h, t0 = performance.now();
    await new Promise((done) => {
      const step = (t) => {
        const k = Math.min(1, (t - t0) / 420);
        feed.scrollTop = from + (to - from) * (1 - Math.pow(1 - k, 3));
        if (k < 1) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    await new Promise((r) => setTimeout(r, 260));
  }
  stop = true;
  const f = frames.slice(2).sort((a, b) => a - b);
  const q = (p) => +f[Math.min(f.length - 1, Math.floor(f.length * p))].toFixed(1);
  return { frames: f.length, p50: q(0.5), p90: q(0.9), p99: q(0.99),
    max: +f.at(-1).toFixed(1),
    over16: f.filter((x) => x > 16.7).length,
    over33: f.filter((x) => x > 33.4).length,
    longTasks: longTasks.length, longMax: Math.max(0, ...longTasks) };
});
const prof = (await cdp.send("Profiler.stop")).profile;
const selfMs = new Map();
const nodeById = new Map(prof.nodes.map(n=>[n.id,n]));
(prof.samples||[]).forEach((id,i)=>{const n=nodeById.get(id);if(!n)return;
 const f=n.callFrame;const name=(f.functionName||"(anon)")+"@"+(f.url.split("/").at(-1)||"")+":"+f.lineNumber;
 selfMs.set(name,(selfMs.get(name)||0)+(prof.timeDeltas[i]||0)/1000);});
const top=[...selfMs.entries()].sort((a,b)=>b[1]-a[1]).slice(0,14)
 .map(([k,v])=>k+" "+Math.round(v)+"ms");
const m = await cdp.send("Performance.getMetrics");
const pick = Object.fromEntries(m.metrics.filter((x) =>
  /RecalcStyle|LayoutCount|LayoutDuration|ScriptDuration|TaskDuration|Nodes|JSEventListeners/.test(x.name))
  .map((x) => [x.name, +x.value.toFixed(3)]));
console.log(JSON.stringify({ root, cards, ...stats, ...pick, top }, null, 1));
await browser.close(); srv.close();

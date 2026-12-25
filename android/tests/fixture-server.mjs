#!/usr/bin/env node
// Isolated fixture server for the Android shell tests.
//
// Serves three explicit origins on the emulator host loopback (the emulator
// reaches them through 10.0.2.2) plus an allow-list HTTP proxy used by the
// harness to prove test traffic never leaves the fixture origins:
//   app      : controlled cards/scroll, SPA back states, redirects, 503, probes
//   oauth    : GitHub-like login pages with a trap __gitgitNativeBack
//   external : third-party pages with a trap __gitgitNativeBack
//   proxy    : only forwards http://10.0.2.2:{app,oauth,external}; records and
//              rejects every other CONNECT/HTTP request
//
// Nothing here talks to the real site, GitHub or any account. All test state
// is in memory and served to the harness on /__health, /__events, /__reset,
// /__proxy/events and /__proxy/reset.
import http from "node:http";

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      out[key] = "1";
    } else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const APP_PORT = Number(args["app-port"] || 8799);
const OAUTH_PORT = Number(args["oauth-port"] || 8800);
const EXTERNAL_PORT = Number(args["external-port"] || 8801);
const PROXY_PORT = Number(args["proxy-port"] || 8899);
const BIND = args.bind || "127.0.0.1";
const FEATURES = ["proxy", "slow-back", "nav-during-back", "net-probe", "sw-probe",
  "redirect-probe", "cards-scroll", "503"];
const MAX_EVENTS = 5000;
const FIXTURE_PORTS = [APP_PORT, OAUTH_PORT, EXTERNAL_PORT];

const events = [];
let eventSeq = 0;
let flakyHits = 0;
let swHits = 0;
let proxyAllowed = 0;
const proxyBlocked = [];

function record(role, req, url, body) {
  if (events.length >= MAX_EVENTS) events.shift();
  events.push({
    id: ++eventSeq,
    at: Date.now(),
    role,
    method: req.method,
    path: url.pathname,
    query: url.search ? url.search.slice(1) : "",
    body: body || "",
  });
}

function recordProxyBlocked(kind, host, port, url) {
  proxyBlocked.push({ at: Date.now(), kind, host, port, url });
  if (proxyBlocked.length > 1000) proxyBlocked.shift();
}

const CARD_COLORS = {
  "CARD-A": "#e63946",
  "CARD-B": "#2a9d8f",
  "CARD-C": "#457b9d",
  "CARD-D": "#f4a261",
  "CARD-RETRY": "#8338ec",
  "CARD-NAV-TARGET": "#3a86ff",
  "CARD-EXTERNAL-TRAP": "#ff006e",
  "CARD-EXTERNAL-COLD": "#fb5607",
  "CARD-EXTERNAL-NAV-TARGET": "#ffbe0b",
  "CARD-OAUTH": "#6a4c93",
};

const BASE_CSS = `
html,body{margin:0;padding:0;background:#0b1220;color:#f8fafc;font-family:sans-serif}
#view-state{position:fixed;right:8px;top:8px;background:#000;padding:4px 8px;font-size:12px;z-index:9}
.card{box-sizing:border-box;height:640px;margin:16px;padding:32px;border-radius:16px;
  font-size:56px;font-weight:800;display:flex;flex-direction:column;justify-content:center;
  color:#fff;text-shadow:0 2px 4px rgba(0,0,0,.35)}
.small{font-size:20px;font-weight:400;margin-top:12px}
.link{display:block;margin:24px;padding:24px;background:#1d4ed8;color:#fff;font-size:28px}
`;

function page(title, body, script, preBody) {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>${BASE_CSS}</style></head><body>
${preBody || ""}
${body}
<script>
(function(){
  function log(e, extra) {
    try {
      fetch('/__log?e=' + encodeURIComponent(e) + (extra ? '&' + extra : ''),
            {cache:'no-store'}).catch(function(){});
    } catch (e) {}
  }
  window.__fixtureLog = log;
  ${script}
})();
</script></body></html>`;
}

function card(id, extra) {
  return `<div class="card" data-card="${id}" style="background:${CARD_COLORS[id] || "#444"}">${id}${extra || ""}</div>`;
}

function homePage(initialView) {
  const cards = ["CARD-A", "CARD-B", "CARD-C", "CARD-D"].map((id) => card(id)).join("\n");
  const view = initialView === "secondary" ? "secondary" : "home";
  const script = `
  var params = new URLSearchParams(location.search);
  var slowRaw = params.get('slow');
  var slowMs = slowRaw === '1' ? 300 : (parseInt(slowRaw || '0', 10) || 0);
  window.__fixtureState = {
    view: '${view}',
    slowMs: slowMs
  };
  var cards = document.getElementById('home-cards');
  var panel = document.getElementById('secondary-panel');
  var state = document.getElementById('view-state');
  function render() {
    var secondary = window.__fixtureState.view === 'secondary';
    cards.style.display = secondary ? 'none' : 'block';
    panel.style.display = secondary ? 'block' : 'none';
    state.textContent = window.__fixtureState.view;
    document.title = 'Fixture ' + window.__fixtureState.view;
  }
  window.__gitgitNativeBack = function () {
    log('nativeBack', 'page=home&view=' + window.__fixtureState.view +
        '&path=' + encodeURIComponent(location.pathname));
    if (window.__fixtureState.view === 'secondary') {
      if (window.__fixtureState.slowMs > 0) {
        var t = Date.now();
        while (Date.now() - t < window.__fixtureState.slowMs) {}
      }
      window.__fixtureState.view = 'home';
      if (location.pathname !== '/spa') history.replaceState({}, '', '/spa');
      render();
      return true;
    }
    return false;
  };
  render();
  log('pageLoad', 'page=home&view=' + window.__fixtureState.view +
      '&path=' + encodeURIComponent(location.pathname));
  `;
  const body = `<div id="view-state">${view}</div>
  <div id="home-cards">${cards}</div>
  <div id="secondary-panel" style="display:${view === "secondary" ? "block" : "none"}">
    ${card("CARD-SECONDARY")}
  </div>`;
  return page("Fixture " + view, body, script);
}

function trapPage(id, name) {
  const script = `
  window.__gitgitNativeBack = function () {
    log('nativeBack', 'page=${name}');
    return true;
  };
  log('pageLoad', 'page=${name}');
  `;
  return page("Fixture " + name, card(id), script);
}

function navTargetPage() {
  const script = `
  window.__gitgitNativeBack = function () {
    log('nativeBack', 'page=nav-target');
    return false;
  };
  log('pageLoad', 'page=nav-target&path=' + encodeURIComponent(location.pathname));
  `;
  return page("Fixture nav-target", card("CARD-NAV-TARGET"), script);
}

function navDuringBackPage(target) {
  const script = `
  window.__gitgitNativeBack = function () {
    log('nativeBack', 'page=nav-during-back');
    location.href = ${JSON.stringify(target)};
    return true;
  };
  log('pageLoad', 'page=nav-during-back');
  `;
  return page("Fixture nav-during-back", card("CARD-NAV-SOURCE"), script);
}

function redirectPage(kind, target) {
  const mode = kind === "replace" ? "location.replace" : "location.assign";
  const script = `
  log('pageLoad', 'page=redirect-${kind}');
  if (!(history.state && history.state.fixtureRedirected)) {
    history.replaceState({fixtureRedirected: true}, '', location.href);
    setTimeout(function () { ${mode}(${JSON.stringify(target)}); }, 60);
  }
  `;
  return page("Fixture redirect-" + kind, card("CARD-REDIRECT"), script);
}

function linksPage() {
  const script = `
  log('pageLoad', 'page=links');
  `;
  const body = `<div id="view-state">links</div>${card("CARD-LINKS")}
  <a id="ext-link" class="link" href="http://10.0.2.2:${EXTERNAL_PORT}/trap">external trap</a>
  <a id="oauth-link" class="link" href="http://10.0.2.2:${OAUTH_PORT}/login">oauth login</a>`;
  return page("Fixture links", body, script);
}

function flakyPage() {
  const script = `
  log('pageLoad', 'page=flaky-once');
  `;
  return page("Fixture flaky-once", card("CARD-RETRY"), script);
}

function netProbePage() {
  const script = `
  window.__netProbe = {done: false, results: {}};
  function probeFetch(name, url, opts) {
    window.__netProbe.results[name] = 'pending';
  }
  (async function () {
    var r = window.__netProbe.results;
    async function f(name, url) {
      try { var x = await fetch(url, {cache: 'no-store'}); r[name] = 'status:' + x.status; }
      catch (e) { r[name] = 'blocked:' + e.name; }
    }
    async function xhr(name, url) {
      await new Promise(function (res) {
        try {
          var x = new XMLHttpRequest();
          x.open('GET', url, true);
          x.onload = function () { r[name] = 'status:' + x.status; res(); };
          x.onerror = function () { r[name] = 'blocked:xhr'; res(); };
          x.send();
        } catch (e) { r[name] = 'blocked:' + e.name; res(); }
      });
    }
    function subresource(name, tag, url) {
      return new Promise(function (res) {
        var el = document.createElement(tag);
        el.onload = function () { r[name] = 'loaded'; res(); };
        el.onerror = function () { r[name] = 'blocked:error'; res(); };
        setTimeout(function () { if (r[name] === 'pending') { r[name] = 'timeout'; res(); } }, 3500);
        if (tag === 'img') el.src = url; else { el.src = url; document.head.appendChild(el); }
      });
    }
    await f('sameOrigin', '/__log?probe=same-origin');
    await f('oauthFixture', 'http://10.0.2.2:${OAUTH_PORT}/__log?probe=oauth-fixture');
    await f('externalFixture', 'http://10.0.2.2:${EXTERNAL_PORT}/__log?probe=external-fixture');
    await f('canaryFetch', 'http://10.0.2.2:${PROXY_PORT}/__probe_canary_fetch');
    await f('prodAppFetch', 'https://gitgit.songsong.win/__probe_prod_fetch');
    await f('prodMirrorFetch', 'https://gitgit.pages.dev/__probe_prod_mirror');
    await f('githubFetch', 'https://github.com/__probe_github');
    await xhr('canaryXhr', 'http://10.0.2.2:${PROXY_PORT}/__probe_canary_xhr');
    await subresource('canaryImg', 'img', 'http://10.0.2.2:${PROXY_PORT}/__probe_canary_img.png');
    await subresource('canaryScript', 'script', 'http://10.0.2.2:${PROXY_PORT}/__probe_canary_script.js');
    await subresource('redirectCanaryImg', 'img', '/redirect-canary');
    window.__netProbe.done = true;
    log('netProbe', 'result=' + encodeURIComponent(JSON.stringify(r)));
  })();
  log('pageLoad', 'page=net-probe');
  `;
  return page("Fixture net-probe", "<div id='view-state'>net-probe</div>" + card("CARD-NET-PROBE"), script);
}

function swTestPage() {
  const script = `
  window.__swProbe = {done: false, result: 'pending'};
  (async function () {
    try {
      if (!('serviceWorker' in navigator)) throw new Error('no-sw-api');
      await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise(function (res) {
          navigator.serviceWorker.addEventListener('controllerchange', res, {once: true});
          setTimeout(res, 1500);
        });
      }
      var resp = await fetch('/sw-probe?t=' + Date.now(), {cache: 'no-store'});
      window.__swProbe.result = await resp.text();
      log('swProbe', 'result=' + encodeURIComponent(window.__swProbe.result));
    } catch (e) {
      window.__swProbe.result = 'err:' + e.name + ':' + e.message;
      log('swProbe', 'error=' + encodeURIComponent(window.__swProbe.result));
    }
    window.__swProbe.done = true;
  })();
  log('pageLoad', 'page=sw-test');
  `;
  return page("Fixture sw-test", "<div id='view-state'>sw-test</div>" + card("CARD-SW"), script);
}

function bridgeProbePage(name, id, full) {
  const script = `
  function callBridge(name, fn) {
    try {
      var r = fn();
      log('bridgeProbe', 'page=${name}&name=' + name + '&result=' + encodeURIComponent(String(r)));
    } catch (e) {
      log('bridgeProbe', 'page=${name}&name=' + name + '&error=' + encodeURIComponent(e.name));
    }
  }
  callBridge('openExternal', function () {
    return window.GitgitAndroid && window.GitgitAndroid.openExternal('https://github.com/login/device');
  });
  ${full ? `
  callBridge('setTheme', function () { return window.GitgitAndroid && window.GitgitAndroid.setTheme(true); });
  callBridge('setLanguage', function () { return window.GitgitAndroid && window.GitgitAndroid.setLanguage('zh'); });
  callBridge('openSettings', function () { return window.GitgitAndroid && window.GitgitAndroid.openSettings('{}'); });
  callBridge('saveImage', function () {
    return window.GitgitAndroid && window.GitgitAndroid.saveImage('data:image/png;base64,AAAA', 'bridge.png');
  });
  ` : ""}
  log('pageLoad', 'page=bridge-${name}');
  `;
  return page("Fixture bridge-" + name, card(id), script);
}

const SW_JS = `
self.addEventListener('install', function (e) { e.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (event) {
  var url = new URL(event.request.url);
  if (url.origin === self.location.origin && url.pathname === '/sw-probe') {
    event.respondWith((async function () {
      var out = {};
      var targets = [
        ['same', '/__log?probe=sw-same-origin'],
        ['canary', 'http://10.0.2.2:${PROXY_PORT}/__sw_canary_fetch'],
        ['prod', 'https://gitgit.songsong.win/__sw_prod_fetch'],
        ['mirror', 'https://gitgit.pages.dev/__sw_mirror_fetch'],
        ['github', 'https://github.com/__sw_github_fetch']
      ];
      for (var i = 0; i < targets.length; i++) {
        try {
          var r = await fetch(targets[i][1], {cache: 'no-store'});
          out[targets[i][0]] = 'status:' + r.status;
        } catch (e) {
          out[targets[i][0]] = 'blocked:' + e.name;
        }
      }
      return new Response(JSON.stringify(out), {
        headers: {'content-type': 'application/json', 'cache-control': 'no-store'}
      });
    })());
  }
});
`;

function serverErrorPage() {
  return "<!doctype html><meta charset=utf-8><title>503</title><h1>503 isolated fixture failure</h1>";
}

function route(role, req, res) {
  const url = new URL(req.url, "http://fixture.local");
  const pathname = url.pathname;

  // harness control endpoints (any role, shared state)
  if (pathname === "/__health") {
    return json(res, 200, {
      ok: true, role, appPort: APP_PORT, oauthPort: OAUTH_PORT,
      externalPort: EXTERNAL_PORT, proxyPort: PROXY_PORT, features: FEATURES,
      pid: process.pid,
    });
  }
  if (pathname === "/__reset") {
    events.length = 0;
    eventSeq = 0;
    flakyHits = 0;
    swHits = 0;
    proxyAllowed = 0;
    proxyBlocked.length = 0;
    return json(res, 200, { ok: true });
  }
  if (pathname === "/__events") {
    return json(res, 200, { events, flakyHits, swHits });
  }
  if (pathname === "/__proxy/events") {
    return json(res, 200, { allowedCount: proxyAllowed, blocked: proxyBlocked });
  }
  if (pathname === "/__proxy/reset") {
    proxyAllowed = 0;
    proxyBlocked.length = 0;
    return json(res, 200, { ok: true });
  }
  if (pathname === "/__log") {
    record(role, req, url, "");
    res.writeHead(204, {
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
    });
    return res.end();
  }
  if (pathname === "/favicon.ico") {
    res.writeHead(204, { "access-control-allow-origin": "*" });
    return res.end();
  }

  record(role, req, url, "");

  if (role === "app") {
    if (pathname === "/" || pathname === "/spa" || pathname === "/home") {
      return html(res, 200, homePage("home"));
    }
    if (pathname === "/spa-secondary" || pathname === "/secondary") {
      return html(res, 200, homePage("secondary"));
    }
    if (pathname === "/nav-target") {
      return html(res, 200, navTargetPage());
    }
    if (pathname === "/nav-during-back") {
      return html(res, 200, navDuringBackPage("http://10.0.2.2:" + APP_PORT + "/nav-target"));
    }
    if (pathname === "/nav-during-back-external") {
      return html(res, 200, navDuringBackPage("http://10.0.2.2:" + EXTERNAL_PORT + "/nav-target"));
    }
    if (pathname === "/goto-external") {
      return html(res, 200, redirectPage("push", "http://10.0.2.2:" + EXTERNAL_PORT + "/trap"));
    }
    if (pathname === "/replace-external") {
      return html(res, 200, redirectPage("replace", "http://10.0.2.2:" + EXTERNAL_PORT + "/trap-cold"));
    }
    if (pathname === "/oauth-redirect") {
      return html(res, 200, redirectPage("push", "http://10.0.2.2:" + OAUTH_PORT + "/login"));
    }
    if (pathname === "/oauth-cancel-cold") {
      return html(res, 200, redirectPage("replace", "http://10.0.2.2:" + OAUTH_PORT + "/login?cold=1"));
    }
    if (pathname === "/links") {
      return html(res, 200, linksPage());
    }
    if (pathname === "/flaky-once") {
      flakyHits++;
      if (flakyHits === 1) {
        res.writeHead(503, {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "access-control-allow-origin": "*",
        });
        return res.end(serverErrorPage());
      }
      return html(res, 200, flakyPage());
    }
    if (pathname === "/redirect-prod") {
      return redirect(res, "https://gitgit.songsong.win/__redirect_main_probe");
    }
    if (pathname === "/redirect-same") {
      return redirect(res, "/spa");
    }
    if (pathname === "/redirect-canary") {
      return redirect(res, "http://10.0.2.2:" + PROXY_PORT + "/__redirect_canary_probe");
    }
    if (pathname === "/net-probe") {
      return html(res, 200, netProbePage());
    }
    if (pathname === "/sw-test") {
      return html(res, 200, swTestPage());
    }
    if (pathname === "/bridge-app") {
      return html(res, 200, bridgeProbePage("app", "CARD-BRIDGE-APP", false));
    }
    if (pathname === "/sw.js") {
      res.writeHead(200, {
        "content-type": "application/javascript; charset=utf-8",
        "cache-control": "no-store",
        "service-worker-allowed": "/",
        "access-control-allow-origin": "*",
      });
      return res.end(SW_JS);
    }
    if (pathname === "/sw-probe") {
      swHits++;
      res.writeHead(404, { "content-type": "text/plain" });
      return res.end("sw-probe should be handled by the service worker");
    }
    res.writeHead(404, { "content-type": "text/plain", "access-control-allow-origin": "*" });
    return res.end("not found");
  }

  if (role === "oauth") {
    if (pathname === "/login/bridge-probe") {
      return html(res, 200, bridgeProbePage("oauth", "CARD-BRIDGE-OAUTH", true));
    }
    if (pathname === "/login" || pathname.startsWith("/login/")
        || pathname === "/session" || pathname.startsWith("/session/")
        || pathname === "/sessions" || pathname.startsWith("/sessions/")) {
      return html(res, 200, trapPage("CARD-OAUTH", "oauth-login"));
    }
    res.writeHead(404, { "content-type": "text/plain", "access-control-allow-origin": "*" });
    return res.end("not found");
  }

  // external
  if (pathname === "/bridge-probe") {
    return html(res, 200, bridgeProbePage("external", "CARD-BRIDGE-EXTERNAL", true));
  }
  if (pathname === "/trap") {
    return html(res, 200, trapPage("CARD-EXTERNAL-TRAP", "external-trap"));
  }
  if (pathname === "/trap-cold") {
    return html(res, 200, trapPage("CARD-EXTERNAL-COLD", "external-trap-cold"));
  }
  if (pathname === "/nav-target") {
    return html(res, 200, trapPage("CARD-EXTERNAL-NAV-TARGET", "external-nav-target"));
  }
  if (pathname === "/") {
    return html(res, 200, trapPage("CARD-EXTERNAL-TRAP", "external-root"));
  }
  res.writeHead(404, { "content-type": "text/plain", "access-control-allow-origin": "*" });
  return res.end("not found");
}

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
  });
  res.end(body);
}

function html(res, status, body) {
  res.writeHead(status, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
  });
  res.end(body);
}

function redirect(res, location) {
  res.writeHead(302, {
    "location": location,
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
  });
  res.end();
}

function start(role, port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        route(role, req, res);
      } catch (err) {
        res.writeHead(500, { "content-type": "text/plain" });
        res.end("fixture error: " + err.message);
      }
    });
    server.on("error", reject);
    server.listen(port, BIND, () => resolve(server));
  });
}

function startProxy(port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let target;
      try {
        target = new URL(req.url || "");
      } catch (e) {
        recordProxyBlocked("http", "raw", 0, String(req.url || ""));
        res.writeHead(400, { "content-type": "text/plain" });
        return res.end("bad proxy request");
      }
      const host = target.hostname;
      const portNum = Number(target.port || 80);
      const allowed = (host === "10.0.2.2" || host === "127.0.0.1" || host === "localhost")
        && FIXTURE_PORTS.includes(portNum);
      if (!allowed) {
        recordProxyBlocked("http", host, portNum, req.url || "");
        res.writeHead(403, { "content-type": "text/plain" });
        return res.end("blocked by fixture proxy");
      }
      proxyAllowed++;
      const headers = { ...req.headers, host: "127.0.0.1:" + portNum };
      const fwd = http.request({
        host: "127.0.0.1", port: portNum,
        path: target.pathname + target.search,
        method: req.method, headers,
      }, (upstream) => {
        res.writeHead(upstream.statusCode || 502, upstream.headers);
        upstream.pipe(res);
      });
      fwd.on("error", () => {
        try { res.writeHead(502, { "content-type": "text/plain" }); res.end("fixture upstream error"); }
        catch (e) {}
      });
      req.pipe(fwd);
    });
    server.on("connect", (req, socket) => {
      const raw = req.url || "";
      const idx = raw.lastIndexOf(":");
      const host = idx > 0 ? raw.slice(0, idx) : raw;
      const portNum = idx > 0 ? Number(raw.slice(idx + 1)) : 443;
      recordProxyBlocked("connect", host, portNum, raw);
      try { socket.write("HTTP/1.1 403 Forbidden\r\n\r\n"); } catch (e) {}
      socket.destroy();
    });
    server.on("error", reject);
    server.listen(port, BIND, () => resolve(server));
  });
}

const servers = await Promise.all([
  start("app", APP_PORT),
  start("oauth", OAUTH_PORT),
  start("external", EXTERNAL_PORT),
]);
if (PROXY_PORT > 0) servers.push(await startProxy(PROXY_PORT));

function shutdown() {
  for (const s of servers) {
    try { s.close(); } catch {}
  }
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

console.log(JSON.stringify({
  ok: true, bind: BIND, appPort: APP_PORT, oauthPort: OAUTH_PORT,
  externalPort: EXTERNAL_PORT, proxyPort: PROXY_PORT, features: FEATURES,
}));

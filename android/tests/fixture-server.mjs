#!/usr/bin/env node
// Isolated fixture server for the Android shell tests.
//
// Serves three explicit origins on the emulator host loopback (the emulator
// reaches them through 10.0.2.2):
//   app      : controlled card feed, SPA back states, redirect / failure pages
//   oauth    : GitHub-like login pages with a trap __gitgitNativeBack
//   external : third-party pages with a trap __gitgitNativeBack
//
// Nothing here talks to the real site, GitHub or any account. All test state
// is in memory and served to the harness on /__health, /__events, /__reset.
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
const BIND = args.bind || "127.0.0.1";
const MAX_EVENTS = 3000;

const events = [];
let eventSeq = 0;
let flakyHits = 0;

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

function page(title, body, script) {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>${BASE_CSS}</style></head><body>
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
  window.__fixtureState = {
    view: '${view}',
    slow: params.get('slow') === '1'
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
      if (window.__fixtureState.slow) {
        var t = Date.now();
        while (Date.now() - t < 300) {}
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
      externalPort: EXTERNAL_PORT, pid: process.pid,
    });
  }
  if (pathname === "/__reset") {
    events.length = 0;
    eventSeq = 0;
    flakyHits = 0;
    return json(res, 200, { ok: true });
  }
  if (pathname === "/__events") {
    return json(res, 200, { events, flakyHits });
  }
  if (pathname === "/__log") {
    record(role, req, url, "");
    res.writeHead(204, { "cache-control": "no-store" });
    return res.end();
  }
  if (pathname === "/favicon.ico") {
    res.writeHead(204);
    return res.end();
  }

  record(role, req, url, "");

  if (role === "app") {
    if (pathname === "/" || pathname === "/spa") {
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
        res.writeHead(503, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        return res.end(serverErrorPage());
      }
      return html(res, 200, flakyPage());
    }
    res.writeHead(404, { "content-type": "text/plain" });
    return res.end("not found");
  }

  if (role === "oauth") {
    if (pathname === "/login" || pathname.startsWith("/login/")
        || pathname === "/session" || pathname.startsWith("/session/")
        || pathname === "/sessions" || pathname.startsWith("/sessions/")) {
      return html(res, 200, trapPage("CARD-OAUTH", "oauth-login"));
    }
    res.writeHead(404, { "content-type": "text/plain" });
    return res.end("not found");
  }

  // external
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
  res.writeHead(404, { "content-type": "text/plain" });
  return res.end("not found");
}

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(body);
}

function html(res, status, body) {
  res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  res.end(body);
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

const servers = await Promise.all([
  start("app", APP_PORT),
  start("oauth", OAUTH_PORT),
  start("external", EXTERNAL_PORT),
]);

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
  externalPort: EXTERNAL_PORT,
}));

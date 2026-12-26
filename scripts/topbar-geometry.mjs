#!/usr/bin/env node
/* topbar-geometry.mjs — rendered-geometry guard for topbar horizontal
 * placement across the breakpoint matrix.
 *
 * v378 bug (DSH plugin main area, ~999px CSS wide): the tablet topbar
 * capsule sat flush left at x=24 while the feed column was centred, so
 * the bar stopped 215px short of the right edge. Cause: two later
 * `margin:0` overrides (v307 floating controls, v309 breathing room)
 * wiped the 700–1023px `margin:0 auto` centring from v31. At 700px the
 * shell is width-limited (so it looked fine); the drift appears from
 * 808px up (where max-width:760px kicks in) and peaks at 1023px.
 *
 * This guard measures the rendered capsule: in the 700–1023px band it
 * must be optically centred on the viewport AND on the feed column
 * (within 1px); on phones it stays symmetric full-width; at >=1024px
 * the desktop sidebar layout is unchanged. Any fix must keep all three.
 *
 * Usage:  node scripts/topbar-geometry.mjs            (SKIP when no browser)
 *         node scripts/topbar-geometry.mjs --strict   (missing browser = exit 2)
 * Needs playwright-core at ~/workspace/tools/playwright-pkg and the
 * ms-playwright headless shell (~/.cache/ms-playwright), same as
 * scripts/avatar-geometry.mjs. CI has no browser yet, hence the SKIP.
 */
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = path.join(ROOT, "site");
const STRICT = process.argv.includes("--strict");

const pkg = process.env.HOME + "/workspace/tools/playwright-pkg/package.json";
const pwCache = process.env.HOME + "/.cache/ms-playwright";
let chromium, exe;
try {
  ({ chromium } = createRequire(pkg)("playwright-core"));
  const dirs = fs.existsSync(pwCache)
    ? fs.readdirSync(pwCache).filter((d) => d.startsWith("chromium_headless_shell-")).sort()
    : [];
  for (const d of dirs.reverse()) {
    for (const rel of ["chrome-headless-shell-mac-arm64/chrome-headless-shell",
                       "chrome-headless-shell-linux64/chrome-headless-shell",
                       "chrome-linux/headless_shell"]) {
      const p = path.join(pwCache, d, rel);
      if (fs.existsSync(p)) { exe = p; break; }
    }
    if (exe) break;
  }
} catch { /* handled below */ }
if (!chromium || !exe) {
  console.log("topbar-geometry: SKIP (no playwright-core / headless shell on this machine)");
  process.exit(STRICT ? 2 : 0);
}

const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg" };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(SITE, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(SITE, "index.html");
  res.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
const feedReal = fs.readFileSync(path.join(SITE, "feed.json"), "utf8");
const imgBytes = fs.readFileSync(path.join(SITE, "og.png"));

let fail = 0, total = 0;
const check = (name, ok, detail) => {
  total++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  " + detail : ""));
  if (!ok) fail++;
};
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 },
    colorScheme: "light", deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  pg.setDefaultTimeout(60000);
  await pg.route((u) => u.protocol.startsWith("http") && !u.hostname.includes("127.0.0.1"),
    (r) => {
      const u = new URL(r.request().url());
      if (u.pathname.includes("/api/auth/me"))
        return r.fulfill({ contentType: "application/json", body: JSON.stringify({ configured: true, user: null, starred: [], following: [] }) });
      if (/\.(png|jpe?g|gif|webp|svg)$/i.test(u.pathname))
        return r.fulfill({ contentType: "image/png", body: imgBytes });
      return r.fulfill({ status: 404, body: "404" });
    });
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json", body: "{}" }));
  await pg.addInitScript(() => { try {
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:theme", "light");
    localStorage.setItem("gitgit:langPref", "zh");
  } catch {} });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" }).catch(() => {});
  await pg.waitForSelector("#feed .card-inner", { timeout: 30000 }).catch(() => {});
  await pg.waitForTimeout(800);

  const read = () => pg.evaluate(() => {
    const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom, cx: b.x + b.width / 2 }; };
    const meta = document.querySelector('meta[name="viewport"]');
    return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth,
      topbar: rect("#topbar"), shell: rect(".topbar-shell"), inner: rect("#feed .card-inner"),
      viewportMeta: meta ? meta.getAttribute("content") : null };
  });

  const TABLET = [700, 768, 807, 808, 836, 900, 960, 999, 1023];
  for (const w of TABLET) {
    await pg.setViewportSize({ width: w, height: 900 });
    await pg.waitForTimeout(250);
    const m = await read();
    const s = m.shell;
    const tag = `tablet ${w}px`;
    if (!s) { check(`${tag}: .topbar-shell exists`, false); continue; }
    check(`${tag}: capsule centred on viewport`, near(s.x, m.vw - s.right),
      `left gap ${s.x.toFixed(1)} vs right gap ${(m.vw - s.right).toFixed(1)}`);
    check(`${tag}: capsule centre = viewport centre`, near(s.cx, m.vw / 2),
      `${s.cx.toFixed(1)} vs ${(m.vw / 2).toFixed(1)}`);
    if (m.inner) {
      check(`${tag}: capsule centre = feed column centre`, near(s.cx, m.inner.cx),
        `${s.cx.toFixed(1)} vs ${m.inner.cx.toFixed(1)}`);
    } else check(`${tag}: feed column measured`, false);
    check(`${tag}: capsule does not touch either edge`, s.x >= 1 && m.vw - s.right >= 1,
      `left ${s.x.toFixed(1)} right ${(m.vw - s.right).toFixed(1)}`);
    check(`${tag}: no horizontal overflow`, m.scrollW <= m.vw + 1, `${m.scrollW} vs ${m.vw}`);
    if (w >= 808) check(`${tag}: capped at max-width 760 and centred`, near(s.w, 760, 0.5), s.w.toFixed(1));
  }

  const PHONE = [360, 390, 430, 699];
  for (const w of PHONE) {
    await pg.setViewportSize({ width: w, height: 844 });
    await pg.waitForTimeout(250);
    const m = await read();
    const s = m.shell;
    const tag = `phone ${w}px`;
    if (!s) { check(`${tag}: .topbar-shell exists`, false); continue; }
    check(`${tag}: capsule symmetric (unchanged full-width layout)`, near(s.x, m.vw - s.right),
      `left gap ${s.x.toFixed(1)} vs right gap ${(m.vw - s.right).toFixed(1)}`);
    check(`${tag}: capsule fills the padded row`, s.x <= 16 && m.vw - s.right <= 16,
      `left ${s.x.toFixed(1)} right ${(m.vw - s.right).toFixed(1)}`);
    check(`${tag}: no horizontal overflow`, m.scrollW <= m.vw + 1, `${m.scrollW} vs ${m.vw}`);
  }

  for (const w of [1024, 1280, 1440]) {
    await pg.setViewportSize({ width: w, height: 900 });
    await pg.waitForTimeout(250);
    const m = await read();
    const s = m.shell;
    const tag = `desktop ${w}px`;
    if (!s) { check(`${tag}: .topbar-shell exists`, false); continue; }
    check(`${tag}: desktop topbar stays the left sidebar`,
      m.topbar && m.topbar.x === 0 && m.topbar.w <= 300 && s.x <= 1,
      `topbar ${m.topbar ? m.topbar.w.toFixed(1) : "?"}px, shell x ${s.x.toFixed(1)}`);
    check(`${tag}: sidebar does not reach the feed column`, m.topbar && m.inner && m.topbar.right <= m.inner.x + 1,
      m.topbar && m.inner ? `${m.topbar.right.toFixed(1)} <= ${m.inner.x.toFixed(1)}` : "missing");
    check(`${tag}: no horizontal overflow`, m.scrollW <= m.vw + 1, `${m.scrollW} vs ${m.vw}`);
  }
} finally {
  await browser.close();
  srv.close();
}
console.log(fail ? `topbar-geometry: ${fail} FAIL / ${total} checks` : `topbar-geometry: all ${total} checks PASS`);
process.exit(fail ? 1 : 0);

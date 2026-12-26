#!/usr/bin/env node
/* avatar-geometry.mjs — rendered-geometry guard for the account avatar.
 *
 * v360 bug: on desktop the bottom-left account button was a 40x44 oval
 * (min/max-width:40!important pinned the width, but the older
 * `#topbar .topbar-shell #authBtn{height:44px}` + min-height:44 still won
 * the height) and `#authBtn>*{width:40px!important}` blew the 19px SVG
 * person glyph up to 40x40 (clipped, off-centre). The old static
 * substring sentinel only checked min/max-width, so it stayed green.
 *
 * This guard measures the rendered box and its children in headless
 * Chromium at the real breakpoints, for every auth state: logged out
 * (SVG glyph), loading (pending bar), logged in (avatar image) and the
 * initial fallback (avatar image missing). Every fixed bug becomes a
 * geometry guard: assert width == height == 40, aspect-ratio 1, and the
 * child centred inside the circle.
 *
 * Usage:  node scripts/avatar-geometry.mjs            (SKIP when no browser)
 *         node scripts/avatar-geometry.mjs --strict   (missing browser = exit 2)
 * Needs playwright-core at ~/workspace/tools/playwright-pkg and the
 * ms-playwright headless shell (~/.cache/ms-playwright), same as
 * scripts/frame-budget.mjs. CI has no browser yet, hence the SKIP.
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
  console.log("avatar-geometry: SKIP (no playwright-core / headless shell on this machine)");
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

const SVG = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="currentColor"><path d="M10.561 8.073a6.005 6.005 0 0 1 3.432 5.142.75.75 0 1 1-1.498.07 4.5 4.5 0 0 0-8.99 0 .75.75 0 0 1-1.498-.07 6.004 6.004 0 0 1 3.431-5.142 3.999 3.999 0 1 1 5.123 0ZM10.5 5a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z"></path></svg>';
const AUTH = '<span class="avatar-fallback">S</span><img src="https://avatars.githubusercontent.com/u/53142663?s=160" alt="" data-err="remove"><span class="auth-name">songsong</span>';
const STATES = {
  loggedOut: SVG + '<span class="auth-name">Sign in</span>',
  pending: '<span class="auth-pending" aria-hidden="true"></span>',
  loggedIn: AUTH,
  fallback: '<span class="avatar-fallback">S</span><span class="auth-name">songsong</span>',
};

let fail = 0, total = 0;
const check = (name, ok, detail) => {
  total++;
  if (!ok) { fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  " + detail : "")); }
  else console.log("PASS " + name);
};
const near = (a, b, tol = 0.5) => Math.abs(a - b) <= tol;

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
      if (/.(png|jpe?g|gif|webp|svg)$/i.test(u.pathname))
        return r.fulfill({ contentType: "image/png", body: imgBytes });
      return r.fulfill({ status: 404, body: "404" });
    });
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json", body: "{}" }));
  await pg.addInitScript(() => { try { localStorage.setItem("gitgit:guideSeen", "true"); } catch {} });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" }).catch(() => {});
  await pg.waitForSelector("#authBtn");
  await pg.waitForTimeout(1200);
  await pg.evaluate(() => document.querySelector("#authBtn").removeAttribute("aria-busy"));

  const measure = (html) => pg.evaluate((html) => {
    const btn = document.querySelector("#authBtn");
    btn.innerHTML = html;
    const br = btn.getBoundingClientRect();
    const cs = getComputedStyle(btn);
    const kids = [...btn.children].map((c) => {
      const r = c.getBoundingClientRect(), s = getComputedStyle(c);
      return { tag: c.tagName, cls: c.getAttribute("class"), x: r.x, y: r.y, w: r.width, h: r.height,
        display: s.display, position: s.position };
    });
    return { x: br.x, y: br.y, w: br.width, h: br.height, radius: cs.borderRadius,
      overflow: cs.overflow, aspect: cs.aspectRatio, kids };
  }, html);

  const DESKTOP = [1024, 1280, 1440, 1600];
  for (const w of DESKTOP) {
    await pg.setViewportSize({ width: w, height: 900 });
    await pg.waitForTimeout(200);
    for (const [state, html] of Object.entries(STATES)) {
      const m = await measure(html);
      const tag = `desktop ${w} ${state}`;
      check(`${tag}: box is a 40x40 square`, near(m.w, 40, 0.01) && near(m.h, 40, 0.01),
        `${m.w.toFixed(2)}x${m.h.toFixed(2)}`);
      check(`${tag}: aspect-ratio 1, round, clipped`,
        m.aspect.replace(/\s/g, "") === "1/1" && m.radius === "50%" && m.overflow === "hidden",
        JSON.stringify({ aspect: m.aspect, radius: m.radius, overflow: m.overflow }));
      const cx = m.x + m.w / 2, cy = m.y + m.h / 2;
      const vis = m.kids.filter((k) => k.display !== "none");
      if (state === "loggedOut") {
        const svg = vis.find((k) => k.tag === "svg");
        check(`${tag}: SVG glyph is 19x19`, !!svg && near(svg.w, 19, 0.2) && near(svg.h, 19, 0.2),
          svg ? `${svg.w.toFixed(1)}x${svg.h.toFixed(1)}` : "missing");
        if (svg) check(`${tag}: SVG glyph centred`,
          near(svg.x + svg.w / 2, cx, 0.5) && near(svg.y + svg.h / 2, cy, 0.5),
          `centre offset ${(svg.x + svg.w / 2 - cx).toFixed(2)},${(svg.y + svg.h / 2 - cy).toFixed(2)}`);
      } else if (state === "pending") {
        const p = vis.find((k) => k.cls === "auth-pending");
        check(`${tag}: pending bar is 34x14`, !!p && near(p.w, 34, 0.3) && near(p.h, 14, 0.3),
          p ? `${p.w.toFixed(1)}x${p.h.toFixed(1)}` : "missing");
        if (p) check(`${tag}: pending bar centred`,
          near(p.x + p.w / 2, cx, 0.5) && near(p.y + p.h / 2, cy, 0.5));
      } else if (state === "loggedIn") {
        const img = vis.find((k) => k.tag === "IMG");
        check(`${tag}: avatar image fills the 38px content circle`,
          !!img && near(img.w, 38, 0.2) && near(img.h, 38, 0.2),
          img ? `${img.w.toFixed(1)}x${img.h.toFixed(1)}` : "missing");
        if (img) check(`${tag}: avatar image centred`,
          near(img.x + img.w / 2, cx, 0.5) && near(img.y + img.h / 2, cy, 0.5));
      } else {
        const fb = vis.find((k) => k.cls === "avatar-fallback");
        check(`${tag}: fallback fills 38x38 and is centred`,
          !!fb && near(fb.w, 38, 0.2) && near(fb.h, 38, 0.2) &&
          near(fb.x + fb.w / 2, cx, 0.5) && near(fb.y + fb.h / 2, cy, 0.5),
          fb ? `${fb.w.toFixed(1)}x${fb.h.toFixed(1)}` : "missing");
      }
      check(`${tag}: auth name hidden`,
        !m.kids.some((k) => k.cls === "auth-name" && k.display !== "none"));
      for (const k of vis) check(`${tag}: child ${k.tag}.${k.cls || "-"} inside box`,
        k.x >= m.x - 0.01 && k.y >= m.y - 0.01 &&
        k.x + k.w <= m.x + m.w + 0.01 && k.y + k.h <= m.y + m.h + 0.01,
        JSON.stringify({ x: k.x, y: k.y, w: k.w, h: k.h }));
    }
  }

  for (const w of [360, 390, 430, 768]) {
    await pg.setViewportSize({ width: w, height: 844 });
    await pg.waitForTimeout(200);
    for (const state of ["loggedOut", "loggedIn", "pending"]) {
      const m = await measure(STATES[state]);
      const tag = `mobile ${w} ${state}`;
      check(`${tag}: box is a 40x40 square`, near(m.w, 40, 0.01) && near(m.h, 40, 0.01),
        `${m.w.toFixed(2)}x${m.h.toFixed(2)}`);
      const cx = m.x + m.w / 2, cy = m.y + m.h / 2;
      const vis = m.kids.filter((k) => k.display !== "none");
      const box = vis[0];
      if (box) check(`${tag}: visible child centred`,
        near(box.x + box.w / 2, cx, 0.5) && near(box.y + box.h / 2, cy, 0.5),
        `centre offset ${(box.x + box.w / 2 - cx).toFixed(2)},${(box.y + box.h / 2 - cy).toFixed(2)}`);
    }
  }

  /* every avatar-ish surface: no ellipse anywhere (same class of bug) */
  const AV_SEL = ["#authBtn", ".rail-avatar-btn", ".avatar-wrap", ".avatar-wrap img",
    ".avatar-fallback", ".profile-avatar", ".comment-avatar", ".detail-rail-head img",
    ".meta-author img", ".author-row img", ".news-source .avatar-wrap",
    ".rail-avatar-btn img", ".rail-plus", ".rail-btn .circle"];
  for (const w of [360, 390, 430, 768, 1024, 1280, 1440]) {
    await pg.setViewportSize({ width: w, height: w > 1000 ? 900 : 844 });
    await pg.waitForTimeout(200);
    const bad = await pg.evaluate((sels) => {
      const out = [];
      for (const s of sels) for (const el of document.querySelectorAll(s)) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (Math.abs(r.width / r.height - 1) > 0.02)
          out.push({ s, w: +r.width.toFixed(1), h: +r.height.toFixed(1) });
      }
      return out;
    }, AV_SEL);
    check(`${w}px: every avatar surface is square`, bad.length === 0, JSON.stringify(bad.slice(0, 8)));
  }
} finally {
  await browser.close();
  srv.close();
}
console.log(fail ? `avatar-geometry: ${fail} FAIL / ${total} checks` : `avatar-geometry: all ${total} checks PASS`);
process.exit(fail ? 1 : 0);

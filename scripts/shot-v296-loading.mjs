/* shot-v296-loading.mjs — loading B evidence (local Chromium,
   feed.json held back so the brand-breathe state stays on screen;
   NOT a real-device claim). */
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
const root = path.join(repoRoot, "site");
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
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
let fails = 0;
const ok = (n, c, x = "") => { console.log((c ? "PASS " : "FAIL ") + n + (x ? " " + x : ""));
  if (!c) fails++; };
for (const scheme of ["dark", "light"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
    colorScheme: scheme, deviceScaleFactor: 2, reducedMotion: "no-preference" });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  /* hold the pool forever: loading B must stay */
  await pg.route(/feed\.json/, () => {});
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, starred: [], following: [] }) }));
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  const m = await pg.evaluate(() => {
    const brand = document.querySelector(".load-b-card .load-b-brand");
    const hint = document.querySelector(".load-b-card .load-b-hint");
    const arc = document.querySelector(".load-b-card .load-b-arc");
    const card = document.querySelector(".load-b-card");
    const cs = brand && getComputedStyle(brand);
    /* layout boxes, not bounding rects: breathe scale + arc spin
       inflate rects mid-animation; offset* is the spacing truth */
    const b = brand, h = hint, a = arc;
    const aRect = a && a.getBoundingClientRect();
    const bRect = b && b.getBoundingClientRect();
    return { brand: !!brand, arc: !!arc, sk: document.querySelectorAll(".sk").length,
      font: cs && cs.fontFamily, size: cs && cs.fontSize,
      anim: cs && cs.animationName,
      cardBorder: card && getComputedStyle(card).borderTopWidth,
      gapHint: b && h && +(h.offsetTop - (b.offsetTop + b.offsetHeight)).toFixed(1),
      gapArc: h && a && +(a.offsetTop - (h.offsetTop + h.offsetHeight)).toFixed(1),
      arcSize: a && a.offsetWidth,
      centerDx: b && a && +Math.abs((b.offsetLeft + b.offsetWidth / 2)
        - (a.offsetLeft + a.offsetWidth / 2)).toFixed(1),
      groupCenterPct: bRect && aRect
        && +(((bRect.top + aRect.bottom) / 2 / innerHeight) * 100).toFixed(1) };
  });
  ok(`loading B ${scheme} brand+arc, no skeleton blocks`,
    m.brand && m.arc && m.sk === 0, JSON.stringify(m));
  ok(`loading B ${scheme} serif breathe, frameless card`,
    /serif/.test(m.font || "") && m.anim === "load-b-breathe" && m.cardBorder === "0px");
  /* B1 spacing ladder (维护者选 B1 调间距): 16 / 30 / arc 24,
     optical center ~49% of viewport, centers aligned */
  ok(`loading B1 ${scheme} spacing ladder 16/30 arc24 center`,
    Math.abs(m.gapHint - 16) <= 0.6 && Math.abs(m.gapArc - 30) <= 0.6
    && m.arcSize === 24 && m.centerDx <= 1
    && m.groupCenterPct >= 46 && m.groupCenterPct <= 52,
    `gapHint=${m.gapHint} gapArc=${m.gapArc} arc=${m.arcSize} dx=${m.centerDx} cy=${m.groupCenterPct}%`);
  await pg.screenshot({ path: path.join(repoRoot,
    `screenshots/v296-loading-b-${scheme}.png`) });
  await ctx.close();
}
/* inline first frame (app.js held): no hint yet, arc 64px below
   brand so group height matches the hint version (no jump) */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
    colorScheme: "dark", deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  await pg.route(/app\.js/, () => {});
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "commit" });
  await pg.waitForSelector(".load-b-inline .load-b-arc");
  await pg.waitForTimeout(500);
  const gap = await pg.evaluate(() => {
    const b = document.querySelector(".load-b-inline .load-b-brand");
    const a = document.querySelector(".load-b-inline .load-b-arc");
    return b && a ? +(a.offsetTop - (b.offsetTop + b.offsetHeight)).toFixed(1) : null;
  });
  ok("loading B1 inline first-frame arc gap 64 (no-jump invariant)",
    gap !== null && Math.abs(gap - 64) <= 0.6, `gap=${gap}`);
  await ctx.close();
}
/* reduced motion: brand must be still */
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
  colorScheme: "dark", reducedMotion: "reduce" });
const pg = await ctx.newPage();
await pg.route(/feed\.json/, () => {});
await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await pg.waitForTimeout(600);
const rm = await pg.evaluate(() => {
  const b = document.querySelector(".load-b-brand");
  const a = document.querySelector(".load-b-arc");
  return [b && getComputedStyle(b).animationName,
          a && getComputedStyle(a).animationName];
});
ok("loading B reduced-motion still", rm[0] === "none" && rm[1] === "none", rm.join(","));
await browser.close(); srv.close();
process.exit(fails ? 1 : 0);

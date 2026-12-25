import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..");
const { chromium } = createRequire(process.env.HOME + "/workspace/tools/playwright-pkg/package.json")("playwright-core");
const pwCache = process.env.HOME + "/.cache/ms-playwright";
const shellDir = fs.readdirSync(pwCache).filter((d) => d.startsWith("chromium_headless_shell-")).sort().at(-1);
const exe = [pwCache + "/chrome-headless-shell-linux64/chrome-headless-shell",
  pwCache + "/" + shellDir + "/chrome-headless-shell-linux64/chrome-headless-shell"].find((p) => fs.existsSync(p));
const root = path.join(repoRoot, "site");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml",
  ".jpg": "image/jpeg", ".wasm": "application/wasm" };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, "index.html");
  res.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
const feedReal = fs.readFileSync(path.join(root, "feed.json"), "utf8");
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
  colorScheme: "dark", deviceScaleFactor: 2, hasTouch: true, isMobile: true,
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36" });
const pg = await ctx.newPage();
await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
  (r) => r.fulfill({ status: 404, body: "404" }));
await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
  body: JSON.stringify(r.request().url().includes("/api/auth/me")
    ? { configured: true, user: null, starred: [], following: [] } : {}) }));
await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen", "true");
  localStorage.setItem("gitgit:langPref", "zh"); });
await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await pg.waitForSelector(".card[data-full]", { timeout: 15000 });
await pg.waitForTimeout(600);
const state = async (label) => {
  const m = await pg.evaluate(() => {
    const sheet = document.querySelector("#sheet");
    const r = sheet.getBoundingClientRect();
    const cs = getComputedStyle(sheet);
    return { hidden: sheet.hidden, rect: [r.x, r.y, r.width, r.height].map(Math.round),
      transform: sheet.style.transform, bg: cs.backgroundColor,
      bodyClass: document.body.className,
      previews: document.querySelectorAll(".chan-preview").length,
      feedTransform: document.querySelector("#feed").style.transform,
      topbarTransform: document.querySelector("#topbar").style.transform,
      previewHTML: document.querySelector(".chan-preview")?.innerHTML.slice(0, 1200),
      ghostParent: [...document.querySelectorAll(".menu-row")]
        .map((el) => el.closest(".chan-preview,#sheet")?.className || el.closest("#sheet")?.id),
      atGhost: document.elementFromPoint(60, 105)?.outerHTML.slice(0, 300),
      menuRects: [...document.querySelectorAll(".menu-row")].map((el) => {
        const r = el.getBoundingClientRect();
        return [el.textContent.trim(), Math.round(r.x), Math.round(r.y),
          Math.round(r.width), Math.round(r.height)]; }) };
  });
  console.log(label, JSON.stringify(m));
};
await pg.tap("#authBtn");
await pg.waitForSelector("#infoDiscover", { timeout: 8000 });
await pg.waitForTimeout(900);
await state("menu-open");
await pg.screenshot({ path: path.join(repoRoot, "screenshots/repro-menu-open.png") });
/* swipe left on the sheet/menu area, then right on feed */
await pg.touchscreen.tap(195, 300).catch(() => {});
await pg.evaluate(() => {
  const el = document.querySelector("#feed");
  const mk = (type, x, y) => new TouchEvent(type, { bubbles: true, cancelable: true,
    touches: type === "touchend" ? [] : [new Touch({ identifier: 7, target: el, clientX: x, clientY: y })],
    changedTouches: [new Touch({ identifier: 7, target: el, clientX: x, clientY: y })] });
  el.dispatchEvent(mk("touchstart", 320, 420));
  for (let x = 300; x >= 80; x -= 20) el.dispatchEvent(mk("touchmove", x, 420));
  el.dispatchEvent(mk("touchend", 80, 420));
});
await pg.waitForTimeout(1200);
await state("after-feed-swipe-menu-open");
await pg.screenshot({ path: path.join(repoRoot, "screenshots/repro-menu-after-swipe.png") });
const previews = await pg.evaluate(() =>
  document.querySelectorAll(".chan-preview").length);
console.log(previews === 0 ? "ALL PASS" : "FAIL previews=" + previews);
process.exitCode = previews === 0 ? 0 : 1;
await browser.close(); srv.close();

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
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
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
await pg.waitForTimeout(700);
const swipe = (from, to, end) => pg.evaluate(([from, to, end]) => {
  const el = document.querySelector("#feed");
  const mk = (type, x) => new TouchEvent(type, { bubbles: true, cancelable: true,
    touches: type === "touchend" ? [] : [new Touch({ identifier: 9, target: el, clientX: x, clientY: 420 })],
    changedTouches: [new Touch({ identifier: 9, target: el, clientX: x, clientY: 420 })] });
  el.dispatchEvent(mk("touchstart", from));
  const step = from > to ? -16 : 16;
  for (let x = from + step; step < 0 ? x >= to : x <= to; x += step)
    el.dispatchEvent(mk("touchmove", x));
  if (end) el.dispatchEvent(mk("touchend", to));
}, [from, to, end]);
await swipe(340, 190, false);
await pg.waitForTimeout(120);
const mid = await pg.evaluate(() => ({
  ambient: document.querySelector("#pageAmbient").style.transform,
  feed: document.querySelector("#feed").style.transform,
  topbar: document.querySelector("#topbar").style.transform,
  preview: document.querySelector(".chan-preview")?.style.transform,
  previewText: document.querySelector(".chan-preview")?.textContent || "",
  apkHidden: document.querySelector("#apkTopBtn").hidden,
  apkDisplay: getComputedStyle(document.querySelector("#apkTopBtn")).display,
  feedComputed: getComputedStyle(document.querySelector("#feed")).transform,
  cardX: document.querySelector("#feed .card")?.getBoundingClientRect().x,
  brandX: document.querySelector("#topbar .brand")?.getBoundingClientRect().x,
  indX: document.querySelector(".chip-indicator")?.getBoundingClientRect().x,
  indTransform: document.querySelector(".chip-indicator")?.style.transform,
  railCircleBg: getComputedStyle(document.querySelector(".rail-btn .circle")).backgroundColor,
  chips: [...document.querySelectorAll("#channels .chip")].map((c) => [c.dataset.channel, c.offsetLeft, c.offsetWidth]),
}));
console.log("mid", JSON.stringify(mid));
await pg.screenshot({ path: path.join(repoRoot, "screenshots/v312-pager-mid.png") });
await pg.evaluate(() => {
  const el = document.querySelector("#feed");
  el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, cancelable: true,
    touches: [], changedTouches: [new Touch({ identifier: 9, target: el, clientX: 190, clientY: 420 })] }));
});
await pg.waitForTimeout(1800);
const after = await pg.evaluate(() => ({
  previews: document.querySelectorAll(".chan-preview").length,
  ambient: document.querySelector("#pageAmbient").style.transform,
  feed: document.querySelector("#feed").style.transform,
  topbar: document.querySelector("#topbar").style.transform,
  active: document.querySelector("#channels .chip.active")?.textContent,
}));
console.log("after", JSON.stringify(after));
await pg.screenshot({ path: path.join(repoRoot, "screenshots/v312-pager-after.png") });
const ghost = /发现我的星标历史|稍后看通知新手引导/.test(mid.previewText);
const coherent = !mid.ambient && mid.feed && !mid.topbar;
const ok = !ghost && coherent && after.previews === 0 && !after.feed &&
  mid.apkHidden && mid.apkDisplay === "none" &&
  Math.abs(mid.cardX + 121.282) < 1 && mid.brandX === 24 &&
  mid.indTransform !== "translate(4px, 40px) scaleX(1)" &&
  mid.railCircleBg === "rgba(0, 0, 0, 0)";
console.log(ok ? "ALL PASS" : "FAIL");
process.exitCode = ok ? 0 : 1;
await browser.close(); srv.close();

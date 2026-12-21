import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/json" };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, "index.html");
  res.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => srv.listen(8797, r));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
for (const [name, w, h] of [["phone-390", 390, 844], ["tablet-820", 820, 1180]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: { login: "songoao25", avatar: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='72' height='72'%3E%3Crect width='72' height='72' fill='%232f81f7'/%3E%3C/svg%3E" }, starred: [] }) }));
  await pg.route(/\/api\/(following-feed|live-feed)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await pg.addInitScript(() => { localStorage.setItem("gitgit:theme", "dark");
    localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); });
  await pg.goto("http://127.0.0.1:8797/?v=74", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector("#channels .chip", { timeout: 30000 });
  await pg.waitForTimeout(2500);
  const pos = () => pg.evaluate(() => {
    const R = s => { const b = document.querySelector(s).getBoundingClientRect();
      return { x: Math.round(b.x * 10) / 10, right: Math.round(b.right * 10) / 10, w: Math.round(b.width * 10) / 10 }; };
    return { auth: R("#authBtn"), info: R("#infoBtn"), more: R("#chanMore"),
      chips: [...document.querySelectorAll("#channels .chip")].map(c => Math.round(c.getBoundingClientRect().width * 10) / 10) };
  });
  const before = await pos();
  // switch channel (2nd visible chip), then page channels with arrow, switch again
  await pg.click("#channels .chip:nth-child(3)").catch(() => {});
  await pg.waitForTimeout(900);
  const afterSwitch = await pos();
  await pg.click("#chanMore").catch(() => {});
  await pg.waitForTimeout(1100);
  const afterPage = await pos();
  await pg.click("#chanMore").catch(() => {});
  await pg.waitForTimeout(1100);
  const afterBack = await pos();
  const dx = (a, b) => Math.abs(a.auth.x - b.auth.x) + Math.abs(a.info.x - b.info.x);
  const extra = await pg.evaluate(() => {
    const btn = document.querySelector("#authBtn").getBoundingClientRect();
    const img = document.querySelector("#authBtn img")?.getBoundingClientRect();
    const nav = document.querySelector("#channels");
    const chips = [...nav.querySelectorAll(".chip")];
    const navR = nav.getBoundingClientRect();
    const firstVisible = chips.map(c => c.getBoundingClientRect()).find(r => r.right > navR.left + 2);
    return {
      avatarCenterDelta: img ? [Math.round(((img.x + img.width/2) - (btn.x + btn.width/2)) * 10) / 10,
        Math.round(((img.y + img.height/2) - (btn.y + btn.height/2)) * 10) / 10] : null,
      chanLeftGap: firstVisible ? Math.round((firstVisible.x - navR.left) * 10) / 10 : null,
      topbarBg: getComputedStyle(document.querySelector("#topbar")).backgroundColor,
      chipBlur: getComputedStyle(chips[0]).backdropFilter,
    };
  });
  // mid-swipe: scroll feed halfway between cards, screenshot topbar
  await pg.evaluate(() => { const f = document.querySelector("#feed"); f.scrollTop = innerHeight * 0.45; });
  await pg.waitForTimeout(350);
  await pg.screenshot({ path: `screenshots/v40-midswipe-${name}.png` });
  console.log(name, JSON.stringify({ extra, before, afterSwitch, afterPage, afterBack,
    dxSwitch: dx(before, afterSwitch), dxPage: dx(before, afterPage), dxBack: dx(before, afterBack),
    chipWidthsStable: JSON.stringify(before.chips) === JSON.stringify(afterSwitch.chips) }));
  await pg.screenshot({ path: `screenshots/v40-topbar-${name}.png`, clip: { x: 0, y: 0, width: w, height: 140 } });
  await ctx.close();
}
await browser.close(); srv.close();

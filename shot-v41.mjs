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
await new Promise(r => srv.listen(8796, r));
const BASE = "http://127.0.0.1:8796";
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
async function page(theme) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: theme });
  const pg = await ctx.newPage();
  await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: { login: "songoao25", avatar: "https://avatars.githubusercontent.com/songoao25" }, starred: [] }) }));
  await pg.route(/\/api\/(following-feed|live-feed)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await pg.route(/\/api\/profile/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({
    user: { login: "songoao25", name: "songsong", avatar: "https://avatars.githubusercontent.com/songoao25", bio: "", followers: 10, following: 5 },
    repos: [], starred: [], user_ok: true, repos_ok: true, starred_ok: true, is_following: false }) }));
  await pg.addInitScript((t) => { localStorage.setItem("gitgit:theme", t);
    localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); }, theme);
  return { ctx, pg };
}
for (const theme of ["dark", "light"]) {
  const { ctx, pg } = await page(theme);
  await pg.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".smart-chip", { timeout: 30000 }).catch(() => {});
  await pg.waitForTimeout(2500);
  const m = await pg.evaluate(() => {
    const chip = document.querySelector(".card.settled .smart-chip") || document.querySelector(".smart-chip");
    if (!chip) return { chip: null };
    const cs = getComputedStyle(chip);
    const before = getComputedStyle(chip, "::before");
    return { chip: chip.textContent, color: cs.color, bg: cs.backgroundColor,
      borderColor: cs.borderTopColor, borderWidth: cs.borderTopWidth,
      fontWeight: cs.fontWeight, dotContent: before.content };
  });
  console.log("feed", theme, JSON.stringify(m));
  await pg.screenshot({ path: `screenshots/v41-feed-${theme}-390.png` });
  await ctx.close();
}
{
  const { ctx, pg } = await page("dark");
  await pg.goto(BASE + "/@songoao25", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".profile-top-name", { timeout: 30000 }).catch(() => {});
  await pg.waitForTimeout(2000);
  const m = await pg.evaluate(() => {
    const bar = document.querySelector(".profile-topbar");
    const name = document.querySelector(".profile-top-name");
    if (!bar || !name) return { bar: !!bar, name: !!name };
    const b = bar.getBoundingClientRect(), n = name.getBoundingClientRect();
    const left = bar.children[0].getBoundingClientRect(), right = bar.children[bar.children.length - 1].getBoundingClientRect();
    return { name: name.textContent, barCenter: +(b.x + b.width / 2).toFixed(1),
      nameCenter: +(n.x + n.width / 2).toFixed(1),
      dx: +((n.x + n.width / 2) - (b.x + b.width / 2)).toFixed(1),
      leftW: Math.round(left.width), rightW: Math.round(right.width),
      viewportCenter: innerWidth / 2 };
  });
  console.log("profile", JSON.stringify(m));
  await pg.screenshot({ path: "screenshots/v41-profile-390.png" });
  // topbar zoom
  await pg.screenshot({ path: "screenshots/v41-profile-topbar-390.png", clip: { x: 0, y: 0, width: 390, height: 120 } });
  await ctx.close();
}
await browser.close(); srv.close();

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
await new Promise(r => srv.listen(8792, r));
const BASE = "http://127.0.0.1:8792";
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
async function run(name, w, h, theme, act, path_ = "/?v=68") {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: w < 700, hasTouch: w < 700 });
  const pg = await ctx.newPage();
  await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: { login: "songoao25", avatar: "https://avatars.githubusercontent.com/songoao25" }, starred: [] }) }));
  await pg.route(/\/api\/following-feed/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await pg.route(/\/api\/live-feed/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await pg.route(/\/api\/profile/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({
    user: { login: "songoao25", name: "songsong", bio: "law + code", avatar: "https://avatars.githubusercontent.com/songoao25", followers: 10, following: 5 },
    works: [], starred: [], forks: [] }) }));
  await pg.addInitScript((t) => { localStorage.setItem("gitgit:theme", t);
    localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); }, theme);
  await pg.goto(BASE + path_, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card .media, .profile-head, .empty-state", { timeout: 30000 }).catch(() => {});
  await pg.waitForTimeout(3800);
  if (act) await act(pg);
  const m = await pg.evaluate(() => {
    const R = (e) => { if (!e) return null; const b = e.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom) }; };
    const q = (s) => document.querySelector(s);
    const nav = q("#channels"), navR = nav.getBoundingClientRect();
    const partial = [...nav.querySelectorAll(".chip")]
      .filter(c => { const b = c.getBoundingClientRect();
        return b.x < navR.right - 2 && b.right > navR.right + 2 && b.y < navR.bottom && b.bottom > navR.y; })
      .map(c => c.textContent);
    const empty = q("#feed > .empty-state");
    return { partial, avatar: R(q(".card.settled .avatar-wrap") || q(".card .avatar-wrap")),
      authAvatar: R(q("#authBtn img")), emptyDy: empty ? Math.round(empty.getBoundingClientRect().y + empty.getBoundingClientRect().height / 2 - innerHeight / 2) : null,
      detailTitle: q(".detail-rail-title")?.textContent || null,
      detailRightGap: q("#detailRail")?.offsetWidth ? innerWidth - q("#detailRail .detail-rail").getBoundingClientRect().right : null,
      sheetText: q("#sheet")?.hidden ? null : q("#sheetBody")?.textContent?.trim().slice(0, 40),
      settled: q(".card.settled .repo-title")?.textContent || null, hOverflow: document.documentElement.scrollWidth - innerWidth };
  });
  console.log(name, JSON.stringify(m));
  await pg.screenshot({ path: `screenshots/${name}.png` });
  if (w < 700) await pg.screenshot({ path: `screenshots/${name}-topbar.png`, clip: { x: 0, y: 0, width: w, height: 150 } });
  await ctx.close();
}
const info = (id) => async (pg) => {
  await pg.evaluate(() => document.querySelector("#infoBtn")?.click());
  await pg.waitForTimeout(800);
  await pg.evaluate((i) => document.querySelector(i)?.click(), id);
  await pg.waitForTimeout(2600);
};
for (const t of ["dark", "light"]) {
  await run(`v35-phone-feed-${t}`, 390, 844, t);
  await run(`v35-phone-following-${t}`, 390, 844, t, async (pg) => {
    await pg.evaluate(() => document.querySelector('[data-channel="following"]')?.click());
    await pg.waitForTimeout(3200);
  });
  await run(`v35-phone-detail-${t}`, 390, 844, t, async (pg) => {
    await pg.evaluate(() => document.querySelector(".card.settled .repo-title")?.click());
    await pg.waitForTimeout(2000);
  });
  await run(`v35-phone-profile-${t}`, 390, 844, t, null, "/@songoao25?v=68");
}
await run("v35-phone-discover", 390, 844, "dark", info("#infoDiscover"));
await run("v35-phone-search", 390, 844, "dark", info("#infoSearch"));
await run("v35-phone-settings", 390, 844, "dark", info("#infoSettings"));
await run("v35-phone-guide", 390, 844, "dark", info("#infoGuide"));
await run("v35-tablet-820", 820, 1180, "dark");
await run("v35-tablet-820-light", 820, 1180, "light");
await run("v35-desktop-1440", 1440, 900, "dark");
await run("v35-desktop-1440-light", 1440, 900, "light");
await run("v35-desktop-1920", 1920, 1080, "dark", async (pg) => {
  await pg.keyboard.press("ArrowDown"); await pg.waitForTimeout(1400);
  await pg.keyboard.press("ArrowRight"); await pg.waitForTimeout(900);
});
await run("v35-desktop-guide", 1440, 900, "dark", async (pg) => {
  await pg.evaluate(() => document.querySelector('[data-desk="guide"]')?.click());
  await pg.waitForTimeout(1400);
});
await browser.close(); srv.close();

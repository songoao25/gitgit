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
const BASE = "http://127.0.0.1:8797";
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
async function page(theme = "dark", w = 390, h = 844) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: theme });
  const pg = await ctx.newPage();
  await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: { login: "songoao25", avatar: "https://avatars.githubusercontent.com/songoao25" }, starred: [] }) }));
  await pg.route(/\/api\/(following-feed|live-feed)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await pg.addInitScript((t) => { localStorage.setItem("gitgit:theme", t);
    localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); }, theme);
  return { ctx, pg };
}
const tag = process.argv[2] || "v42";
// topbar dark + light + scrolled
for (const theme of ["dark", "light"]) {
  const { ctx, pg } = await page(theme);
  await pg.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector("#channels .chip", { timeout: 30000 }).catch(() => {});
  await pg.waitForTimeout(2200);
  const m = await pg.evaluate(() => {
    const nav = document.querySelector("#channels");
    const active = nav.querySelector(".chip.active"), ind = nav.querySelector(".chip-indicator");
    const a = active.getBoundingClientRect(), i = ind.getBoundingClientRect();
    const cs = getComputedStyle(active);
    return { active: active.textContent, chipBg: cs.backgroundColor, chipBorder: cs.borderTopWidth + " " + cs.borderTopColor,
      fontSize: cs.fontSize, indH: Math.round(i.height), indW: Math.round(i.width),
      indCenterDx: +(((i.x + i.width / 2) - (a.x + a.width / 2))).toFixed(1),
      fadeR: nav.classList.contains("fade-r"), fadeL: nav.classList.contains("fade-l"),
      moreVisible: !document.querySelector("#chanMore").hidden,
      scrollable: nav.scrollWidth > nav.clientWidth,
      avatarX: Math.round(document.querySelector("#authBtn").getBoundingClientRect().x),
      avatarSize: [document.querySelector("#authBtn").offsetWidth, document.querySelector("#authBtn").offsetHeight],
      infoSize: [document.querySelector("#infoBtn").offsetWidth, document.querySelector("#infoBtn").offsetHeight] };
  });
  console.log("topbar", theme, JSON.stringify(m));
  await pg.screenshot({ path: `screenshots/${tag}-topbar-${theme}-390.png`, clip: { x: 0, y: 0, width: 390, height: 110 } });
  await pg.screenshot({ path: `screenshots/${tag}-feed-${theme}-390.png` });
  if (theme === "dark") {
    await pg.evaluate(() => { document.querySelector("#channels").scrollLeft = 220; });
    await pg.waitForTimeout(600);
    const m2 = await pg.evaluate(() => { const nav = document.querySelector("#channels");
      return { sl: nav.scrollLeft, fadeL: nav.classList.contains("fade-l"), fadeR: nav.classList.contains("fade-r"),
        more: document.querySelector("#chanMore").textContent }; });
    console.log("topbar scrolled", JSON.stringify(m2));
    await pg.screenshot({ path: `screenshots/${tag}-topbar-scrolled-390.png`, clip: { x: 0, y: 0, width: 390, height: 110 } });
  }
  await ctx.close();
}
// detail audit
{
  const { ctx, pg } = await page("dark");
  await pg.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card .repo-title", { timeout: 30000 }).catch(() => {});
  await pg.waitForTimeout(2200);
  await pg.evaluate(() => { (document.querySelector(".card.settled .repo-title") || document.querySelector(".repo-title"))?.click(); });
  await pg.waitForTimeout(1800);
  const m = await pg.evaluate(() => {
    const body = document.querySelector("#sheetBody");
    if (!body) return { sheet: false };
    const kids = [...body.children].map((e) => {
      const b = e.getBoundingClientRect(), cs = getComputedStyle(e);
      return { cls: e.className || e.tagName, text: (e.textContent || "").trim().slice(0, 24),
        y: Math.round(b.y), h: Math.round(b.height), mt: cs.marginTop, mb: cs.marginBottom,
        fs: cs.fontSize, fw: cs.fontWeight, color: cs.color };
    });
    const later = document.querySelector("#detailLater"), ni = document.querySelector("#detailNotInterested");
    const btn = (e) => e ? { h: Math.round(e.getBoundingClientRect().height),
      bg: getComputedStyle(e).backgroundColor, border: getComputedStyle(e).borderTopColor } : null;
    return { kids, later: btn(later), notInterested: btn(ni),
      sheetScrollH: body.scrollHeight, sheetClientH: body.clientHeight };
  });
  console.log("detail", JSON.stringify(m, null, 1));
  await pg.screenshot({ path: `screenshots/${tag}-detail-390.png` });
  await pg.evaluate(() => { const b = document.querySelector("#sheetBody"); b.scrollTop = b.scrollHeight; });
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: `screenshots/${tag}-detail-bottom-390.png` });
  await ctx.close();
}
await browser.close(); srv.close();

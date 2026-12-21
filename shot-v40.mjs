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
await new Promise(r => srv.listen(8795, r));
const BASE = "http://127.0.0.1:8795";
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
async function run(name, w, h, short) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: { login: "songoao25", avatar: "https://avatars.githubusercontent.com/songoao25" }, starred: [] }) }));
  await pg.route(/\/api\/(following-feed|live-feed)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await pg.addInitScript(() => { localStorage.setItem("gitgit:theme", "dark");
    localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); });
  await pg.goto(BASE + "/?v=73", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card .media", { timeout: 30000 }).catch(() => {});
  await pg.waitForTimeout(3500);
  if (short) await pg.evaluate(() => { const c=document.querySelector(".card.settled")||document.querySelector(".card");
    const q=s=>c.querySelector(s); const sum=q(".card-summary"); if(sum) sum.style.display="none";
    q(".repo-title").style.webkitLineClamp="1"; q(".hook").style.webkitLineClamp="1";
    c.querySelectorAll(".topic-row > *").forEach((e,i)=>{ if(i>1) e.style.display="none"; }); });
  await pg.waitForTimeout(400);
  const m = await pg.evaluate(() => {
    const card = document.querySelector(".card.settled") || document.querySelector(".card");
    const R = (s) => { const e = card.querySelector(s); if (!e) return null;
      const b = e.getBoundingClientRect(); return { y: Math.round(b.y), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width), x: Math.round(b.x) }; };
    const media = R(".media"), author = R(".meta-author"), title = R(".repo-title"),
      hook = R(".hook"), stats = R(".stats"), tags = R(".topic-row"), actions = R(".rail-actions"),
      inner = R(".card-inner");
    const gap = (a, b) => (a && b) ? b.y - a.bottom : null;
    return {
      viewport: [innerWidth, innerHeight],
      topVoid: media?.y, media, inner,
      gaps: { media_author: gap(media, author), author_title: gap(author, title),
        title_hook: gap(title, hook), hook_stats: gap(hook, stats),
        stats_tags: gap(stats, tags), tags_actions: gap(tags || stats, actions) },
      actionsBottom: actions?.bottom, railGap: (media&&actions)?actions.y-media.bottom:null, railH: actions?.h, infoH2: R(".card-info")?.h, bottomVoid: actions ? innerHeight - actions.bottom : null,
      deskKbd: document.querySelectorAll("#deskNav kbd").length,
      railKbd: document.querySelectorAll("#detailRail kbd").length,
      hOverflow: document.documentElement.scrollWidth - innerWidth,
      dbg: (() => { const i = card.querySelector(".card-inner"), m2 = card.querySelector(".media"), f = card.querySelector(".card-info");
        const cs = getComputedStyle(i), cm = getComputedStyle(m2), cf = getComputedStyle(f);
        return { justify: cs.justifyContent, padTop: cs.paddingTop, mediaMT: cm.marginTop, infoMT: cf.marginTop, infoFlex: cf.flex, infoH: Math.round(f.getBoundingClientRect().height) }; })(),
    };
  });
  console.log(name, JSON.stringify(m));
  await pg.screenshot({ path: `screenshots/${name}.png` });
  await ctx.close();
}
await run("v40-phone-390", 390, 844);
await run("v40-phone-short-390", 390, 844, true);
await run("v40-phone-land-667", 667, 375, true);
await run("v40-tablet-820", 820, 1180);
await run("v40-desktop-1024", 1024, 768);
await run("v40-desktop-1440", 1440, 900);
await run("v40-desktop-1920", 1920, 1080);
await browser.close(); srv.close();

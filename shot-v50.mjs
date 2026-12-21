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
await new Promise(r => srv.listen(8800, r));
const BASE = "http://127.0.0.1:8800";
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: "dark" });
const pg = await ctx.newPage();
await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
  body: JSON.stringify({ configured: true, user: { login: "songoao25", avatar: "https://avatars.githubusercontent.com/songoao25" }, starred: [] }) }));
await pg.route(/\/api\/(following-feed|live-feed)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
const now = Date.now();
await pg.route(/\/api\/comments/, r => {
  const u = new URL(r.request().url());
  if (u.searchParams.get("counts")) {
    const counts = {};
    for (const repo of u.searchParams.get("counts").split(",")) counts[repo] = 12;
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ counts }) });
  }
  return r.fulfill({ contentType: "application/json", body: JSON.stringify({
    repo: u.searchParams.get("repo"), count: 3,
    comments: [
      { id: 3, parent_id: null, login: "alice-dev", avatar: "https://avatars.githubusercontent.com/alice", body: "这个演示图做得真好，一眼就看懂了。", created_at: now - 3600000, replies: [
        { id: 4, parent_id: 3, login: "bob", avatar: "https://avatars.githubusercontent.com/bob", body: "同感，README 也写得清楚。", created_at: now - 1800000, replies: [] } ] },
      { id: 2, parent_id: null, login: "carol", avatar: "https://avatars.githubusercontent.com/carol", body: "已经星标，回去试试自托管。", created_at: now - 7200000, replies: [] },
    ] }) });
});
await pg.route(/\/api\/news/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [
  { title: "OpenAI 发布新一代推理模型，开发者 API 同步开放", url: "https://example.com/a", summary: "新模型在代码与数学基准上大幅提升，价格下降三成，开发者今天起可通过 API 调用。", image: "", source: "The Verge AI", published: Date.now() - 3600000 },
  { title: "GitHub 推出 AI 代码审查，自动标注风险变更", url: "https://example.com/b", summary: "新功能会在 PR 中自动指出高风险改动并给出修复建议，先对企业版开放。", image: "", source: "GitHub Blog", published: Date.now() - 7200000 },
] }) }));
await pg.addInitScript(() => { localStorage.setItem("gitgit:theme", "dark");
  localStorage.setItem("gitgit:guideSeen", "true");
  Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); });
await pg.goto(BASE + "/", { waitUntil: "domcontentloaded" });
await pg.waitForSelector("#channels .chip.active", { timeout: 30000 });
await pg.waitForTimeout(2600);
/* scroll channel strip mid-way: both fades symmetric */
await pg.evaluate(() => { const nav = document.querySelector("#channels");
  nav.scrollLeft = (nav.scrollWidth - nav.clientWidth) / 2;
  nav.dispatchEvent(new Event("scroll")); });
await pg.waitForTimeout(600);
const m = await pg.evaluate(() => {
  const nav = document.querySelector("#channels"), wrap = nav.closest(".channels-wrap");
  const fl = wrap.querySelector(".channels-fade-l"), fr = wrap.querySelector(".channels-fade:not(.channels-fade-l)");
  const cs = (e) => { const s = getComputedStyle(e); return { opacity: s.opacity, w: e.offsetWidth, bg: s.backgroundImage.slice(0, 40) }; };
  return { scrollLeft: Math.round(nav.scrollLeft), fadeL: wrap.classList.contains("fade-on-l"),
    fadeR: wrap.classList.contains("fade-on"), left: cs(fl), right: cs(fr),
    railBtns: [...document.querySelectorAll(".card[data-full] .rail-btn")].slice(0, 5)
      .map(b => b.querySelector(".label").textContent) };
});
console.log("v49", JSON.stringify(m));
await pg.screenshot({ path: "screenshots/v50-topbar-symmetric-390.png", clip: { x: 0, y: 0, width: 390, height: 110 } });
await pg.screenshot({ path: "screenshots/v50-feed-390.png" });
await pg.evaluate(() => document.querySelector('[data-channel="news"]')?.click());
await pg.waitForTimeout(1800);
await pg.screenshot({ path: "screenshots/v50-news-390.png" });
await pg.evaluate(() => document.querySelector(".news-title")?.click());
await pg.waitForTimeout(900);
await pg.screenshot({ path: "screenshots/v50-news-post-390.png" });
await browser.close(); srv.close();

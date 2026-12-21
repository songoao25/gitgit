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
await new Promise(r => srv.listen(8801, r));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: "dark" });
const pg = await ctx.newPage();
await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
  body: JSON.stringify({ configured: true, user: { login: "songoao25", avatar: "https://avatars.githubusercontent.com/songoao25" }, starred: [] }) }));
await pg.route(/\/api\/(following-feed|live-feed|news)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
await pg.route(/\/api\/comments/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ counts: {}, comments: [], count: 0 }) }));
await pg.addInitScript(() => { localStorage.setItem("gitgit:theme", "dark");
  localStorage.setItem("gitgit:guideSeen", "true");
  Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); });
await pg.goto("http://127.0.0.1:8801/", { waitUntil: "domcontentloaded" });
await pg.waitForSelector(".card[data-full] .rail-btn", { timeout: 30000 });
await pg.waitForTimeout(2600);
const m = await pg.evaluate(() => {
  const rail = document.querySelector(".card[data-full] .rail-actions");
  const btns = [...rail.querySelectorAll(".rail-btn")];
  const rows = btns.map((b) => {
    const circle = b.querySelector(".circle"), label = b.querySelector(".label");
    const svg = b.querySelector("svg");
    const cr = circle.getBoundingClientRect(), br = b.getBoundingClientRect(), lr = label.getBoundingClientRect();
    let dx = null, dy = null;
    if (svg) {
      const bb = svg.getBBox();
      const sr = svg.getBoundingClientRect();
      const scaleX = sr.width / 16, scaleY = sr.height / 16;
      const iconCx = sr.left + (bb.x + bb.width / 2) * scaleX;
      const iconCy = sr.top + (bb.y + bb.height / 2) * scaleY;
      dx = +(iconCx - (cr.left + cr.width / 2)).toFixed(2);
      dy = +(iconCy - (cr.top + cr.height / 2)).toFixed(2);
    }
    const cs = getComputedStyle(label);
    return { label: label.textContent, btnH: Math.round(br.height), circle: Math.round(cr.width),
      gapCircleLabel: Math.round(lr.top - cr.bottom), font: cs.fontSize, lh: cs.lineHeight,
      weight: cs.fontWeight, iconDx: dx, iconDy: dy,
      transform: getComputedStyle(b.querySelector(".rail-icon") || svg).transform };
  });
  const gaps = [];
  for (let i = 1; i < btns.length; i++)
    gaps.push(Math.round(btns[i].getBoundingClientRect().top - btns[i - 1].getBoundingClientRect().bottom));
  /* topbar icons too */
  const top = ["#authBtn", "#infoBtn"].map((sel) => {
    const el = document.querySelector(sel);
    const svg = el.querySelector("svg"), img = el.querySelector("img");
    const r = el.getBoundingClientRect();
    const inner = (svg || img)?.getBoundingClientRect();
    return { sel, w: Math.round(r.width), h: Math.round(r.height),
      dx: inner ? +((inner.left + inner.width / 2) - (r.left + r.width / 2)).toFixed(2) : null,
      dy: inner ? +((inner.top + inner.height / 2) - (r.top + r.height / 2)).toFixed(2) : null };
  });
  return { railH: Math.round(rail.getBoundingClientRect().height), gaps, rows, top };
});
console.log("v51 rail", JSON.stringify(m, null, 1));
const railBox = await pg.evaluate(() => {
  const r = document.querySelector(".card[data-full] .rail-actions").getBoundingClientRect();
  return { x: Math.max(0, r.x - 16), y: Math.max(0, r.y - 16), width: r.width + 32, height: r.height + 32 };
});
await pg.screenshot({ path: "screenshots/v51-rail-390.png", clip: railBox });
await pg.screenshot({ path: "screenshots/v51-feed-390.png" });
const bad = m.rows.filter(r => Math.abs(r.iconDx) > 0.5 || Math.abs(r.iconDy) > 0.5);
const rhythmBad = m.gaps.some(g => g !== 8) || m.rows.some(r => r.btnH !== 62 || r.circle !== 42 || r.gapCircleLabel !== 4 || r.font !== "12px" || r.lh !== "16px" || r.weight !== "700");
console.log("v51 optical", bad.length ? "FAIL " + JSON.stringify(bad) : "PASS all |d|<=0.5px");
console.log("v51 rhythm", rhythmBad ? "FAIL" : "PASS 62/42/4/8, label 12/16/700");
await browser.close(); srv.close();
process.exit(bad.length || rhythmBad ? 1 : 0);

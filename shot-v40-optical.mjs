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
await new Promise(r => srv.listen(8798, r));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const pg = await ctx.newPage();
await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
  body: JSON.stringify({ configured: true, user: { login: "songoao25",
    avatar: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='72' height='72'%3E%3Crect width='72' height='72' fill='%232f81f7'/%3E%3C/svg%3E" }, starred: [] }) }));
await pg.route(/\/api\/(following-feed|live-feed|stats)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [], ok: true }) }));
await pg.addInitScript(() => { localStorage.setItem("gitgit:theme", "dark");
  localStorage.setItem("gitgit:guideSeen", "true");
  Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); });
await pg.goto("http://127.0.0.1:8798/?v=74", { waitUntil: "domcontentloaded" });
await pg.waitForSelector(".card .media", { timeout: 30000 }).catch(() => {});
await pg.waitForTimeout(3000);
const audit = () => pg.evaluate(() => {
  const out = [];
  const center = r => [r.x + r.width / 2, r.y + r.height / 2];
  document.querySelectorAll("button, .rail-btn").forEach(btn => {
    const br = btn.getBoundingClientRect();
    if (!br.width || br.bottom < 0 || br.top > innerHeight) return;
    btn.querySelectorAll(".ic, img").forEach(ic => {
      const ir = ic.getBoundingClientRect();
      if (!ir.width) return;
      // only icon-only / circle contexts: icon is the visual centerpiece
      const circle = btn.querySelector(".circle");
      const host = circle ? circle.getBoundingClientRect() : br;
      if (btn.textContent.trim().length > 4 && !circle && btn.id !== "authBtn" && btn.id !== "infoBtn") return;
      const [hx, hy] = center(host), [ix, iy] = center(ir);
      out.push({ btn: btn.id || btn.className.split(" ").slice(0, 2).join("."),
        dx: Math.round((ix - hx) * 10) / 10, dy: Math.round((iy - hy) * 10) / 10,
        host: [Math.round(host.width), Math.round(host.height)] });
    });
  });
  return out;
});
console.log("feed", JSON.stringify(await audit()));
await pg.screenshot({ path: "screenshots/v40-optical-feed.png", clip: { x: 240, y: 0, width: 150, height: 140 } });
await pg.click("#infoBtn"); await pg.waitForTimeout(900);
console.log("sheet", JSON.stringify(await audit()));
await pg.screenshot({ path: "screenshots/v40-optical-sheet.png" });
await browser.close(); srv.close();

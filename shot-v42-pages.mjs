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
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const pg = await ctx.newPage();
await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
  body: JSON.stringify({ configured: true, user: { login: "songoao25",
    avatar: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='72' height='72'%3E%3Crect width='72' height='72' fill='%232f81f7'/%3E%3C/svg%3E" }, starred: [] }) }));
await pg.route(/\/api\/profile/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ user:{login:"songoao25",name:"songsong",avatar:"",bio:"",followers:1,following:2}, repos:[], starred:[], user_ok:true, repos_ok:true, starred_ok:true }) }));
await pg.route(/\/api\/(following-feed|live-feed|stats)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [], ok: true }) }));
await pg.addInitScript(() => { localStorage.setItem("gitgit:theme", "dark");
  localStorage.setItem("gitgit:guideSeen", "true");
  Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); });
await pg.goto("http://127.0.0.1:8801/?v=78", { waitUntil: "domcontentloaded" });
await pg.waitForSelector(".card .media", { timeout: 30000 }).catch(() => {});
await pg.waitForTimeout(3000);
const shot = async (name) => { await pg.waitForTimeout(900);
  await pg.screenshot({ path: `screenshots/v42-page-${name}.png` }); console.log(name, "ok"); };
// detail via card info tap
await pg.click(".card .card-info").catch(()=>{});
await shot("detail");
await pg.keyboard.press("Escape"); await pg.waitForTimeout(600);
// info sheet -> discover / search / settings / guide / history
const viaInfo = async (id, name) => {
  await pg.evaluate(() => document.querySelector("#infoBtn")?.click()); await pg.waitForTimeout(700);
  await pg.evaluate((i) => document.querySelector(i)?.click(), id).catch(()=>{});
  await shot(name);
};
await viaInfo("#infoDiscover", "discover");
await pg.evaluate(() => history.back()).catch(()=>{}); await pg.waitForTimeout(600);
await viaInfo("#infoSearch", "search");
await pg.evaluate(() => history.back()).catch(()=>{}); await pg.waitForTimeout(600);
await viaInfo("#infoSettings", "settings");
await pg.evaluate(() => history.back()).catch(()=>{}); await pg.waitForTimeout(600);
await viaInfo("#infoGuide", "guide");
await pg.keyboard.press("Escape"); await pg.waitForTimeout(600);
await viaInfo("#infoLibrary", "history");
await pg.evaluate(() => history.back()).catch(()=>{}); await pg.waitForTimeout(600);
await pg.goto("http://127.0.0.1:8801/", { waitUntil: "domcontentloaded" }); await pg.waitForTimeout(2500);
await viaInfo("#infoInstall", "install");
await pg.keyboard.press("Escape"); await pg.waitForTimeout(600);
await pg.evaluate(() => history.back()).catch(()=>{}); await pg.waitForTimeout(600);
// profile
await pg.goto("http://127.0.0.1:8801/@songoao25", { waitUntil: "domcontentloaded" }).catch(()=>{});
await pg.waitForTimeout(3500);
await shot("profile");
await browser.close(); srv.close();

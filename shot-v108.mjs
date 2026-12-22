import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".json":"application/json", ".png":"image/png", ".svg":"image/svg+xml" };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, "index.html");
  const hdrs = { "Content-Type": mime[path.extname(f)] || "application/octet-stream" };
  if (p === "/" || p.endsWith(".html")) {
    const h = fs.readFileSync(path.join(root, "_headers"), "utf8");
    const m = h.match(/Content-Security-Policy: (.+)/);
    if (m) hdrs["Content-Security-Policy"] = m[1];
  }
  res.writeHead(200, hdrs); fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(8863, r));
const feedReal = fs.readFileSync("site/feed.json", "utf8");
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });

async function makePage(ctx, theme, lang) {
  const pg = await ctx.newPage();
  const errors = [];
  pg.on("pageerror", (e) => errors.push(String(e)));
  pg.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await pg.route(/avatars\.githubusercontent\.com/, (r) => r.fulfill({
    contentType: "image/png",
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64"),
  }));
  await pg.route(/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\/auth\/me/, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: { id: 269614376, login: "songoao25", avatar: "https://avatars.githubusercontent.com/u/1?v=4" }, starred: [] }) }));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/, (r) => r.fulfill({
    contentType: "application/json", body: JSON.stringify({ items: [], counts: {} }) }));
  await pg.addInitScript(({ theme, lang }) => {
    if (!localStorage.getItem("gitgit:theme")) localStorage.setItem("gitgit:theme", theme);
    localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => lang });
  }, { theme, lang });
  return { pg, errors };
}

async function shot(name, viewport, theme, lang = "zh-CN") {
  const ctx = await browser.newContext({ viewport, colorScheme: theme });
  const { pg, errors } = await makePage(ctx, theme, lang);
  await pg.goto("http://127.0.0.1:8863/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(1400);
  const audit = await pg.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    cards: document.querySelectorAll(".card[data-full]").length,
    theme: document.documentElement.dataset.theme,
    dupFallbacks: [...document.querySelectorAll(".avatar-fallback")]
      .filter((f) => f.parentElement.querySelector("img") &&
        getComputedStyle(f).display !== "none" && f.getBoundingClientRect().width > 0).length,
  }));
  await pg.screenshot({ path: `screenshots/${name}.png` });
  console.log(name, JSON.stringify(audit), "errors", errors.slice(0, 3));
  await ctx.close();
}

await shot("v108-phone-zh-dark", { width: 390, height: 844 }, "dark");
await shot("v108-phone-zh-light", { width: 390, height: 844 }, "light");
await shot("v108-desk-en-light", { width: 1440, height: 900 }, "light", "en-US");


// v160: rapid double-tap on star must send exactly one /api/star
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const { pg, errors } = await makePage(ctx, "dark", "zh-CN");
  let starReqs = 0;
  await pg.route(/\/api\/star/, async (r) => {
    starReqs++;
    await new Promise((res) => setTimeout(res, 900));
    await r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await pg.goto("http://127.0.0.1:8863/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full] .act-star", { timeout: 20000 });
  await pg.waitForTimeout(1200);
  const btn = pg.locator(".card[data-full] .act-star").first();
  await btn.click(); await btn.click(); await btn.click();
  await pg.waitForTimeout(1600);
  console.log("v163 star double-tap requests", starReqs, "errors", errors.slice(0,3));
  if (starReqs !== 1) { console.log("FAIL single-flight"); process.exitCode = 1; }
  await ctx.close();
}

await browser.close(); srv.close(); console.log("done");

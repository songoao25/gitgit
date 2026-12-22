import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((req2, res2) => {
  const p = decodeURIComponent(new URL(req2.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, "index.html");
  res2.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res2);
});
await new Promise((r) => srv.listen(8888, r));
const feedReal = fs.readFileSync("site/feed.json", "utf8");
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const seen = [];
async function shot(name, viewport, theme, lang, skip) {
  const ctx = await browser.newContext({ viewport, colorScheme: theme });
  const pg = await ctx.newPage();
  await pg.route(/raw\.githubusercontent\.com/, (r) =>
    r.request().url().includes("feed.json")
      ? r.fulfill({ contentType: "application/json", body: feedReal })
      : r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) }));
  await pg.addInitScript(({ theme, lang }) => {
    localStorage.setItem("gitgit:theme", theme);
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", lang.startsWith("zh") ? "zh" : "en");
    Object.defineProperty(navigator, "language", { get: () => lang });
  }, { theme, lang });
  await pg.goto("http://127.0.0.1:8888/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(900);
  /* rotate to a different real repo per shot — never same card twice */
  for (let i = 0; i < skip; i++) {
    await pg.evaluate(() => { const f = document.querySelector("#feed");
      f.scrollTo({ top: f.scrollTop + innerHeight, behavior: "instant" }); });
    await pg.waitForTimeout(650);
  }
  if (viewport.width > viewport.height) await pg.evaluate(() => {
    document.documentElement.style.setProperty("--safe-left", "47px");
    document.documentElement.style.setProperty("--safe-right", "47px");
  });
  await pg.waitForTimeout(500);
  const info = await pg.evaluate(() => ({
    settled: document.querySelector(".card.settled")?.dataset.full,
    tags: [...document.querySelectorAll(".card.settled .topic-chip,.card.settled .smart-chip")]
      .map((c) => c.textContent.trim()),
  }));
  console.log(name, JSON.stringify(info));
  if (seen.includes(info.settled)) { console.log("DUPLICATE CARD", name); process.exitCode = 1; }
  seen.push(info.settled);
  await pg.screenshot({ path: `screenshots/${name}.png` });
  await ctx.close();
}
await shot("v197-phone-zh-dark", { width: 390, height: 844 }, "dark", "zh-CN", 2);
await shot("v197-phone-zh-light", { width: 390, height: 844 }, "light", "zh-CN", 5);
await shot("v197-desk-en-light", { width: 1440, height: 900 }, "light", "en-US", 8);
await shot("v197-landscape-zh-dark", { width: 844, height: 390 }, "dark", "zh-CN", 11);
await browser.close(); srv.close(); console.log("distinct cards:", seen.join(" | "));

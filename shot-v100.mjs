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
await new Promise((r) => srv.listen(8856, r));
const feedReal = fs.readFileSync("site/feed.json", "utf8");
const pool = JSON.parse(feedReal);
const laterSeed = (pool.items || pool.repos || []).slice(0, 2)
  .map((it) => ({ full_name: it.full_name, ts: Date.now() }));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });

async function makePage(viewport, theme, lang, seed) {
  const ctx = await browser.newContext({ viewport, colorScheme: theme });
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
    body: JSON.stringify({ configured: true, user: { login: "songoao25", avatar: "https://avatars.githubusercontent.com/u/1?v=4" }, starred: [] }) }));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/, (r) => r.fulfill({
    contentType: "application/json", body: JSON.stringify({ items: [], counts: {} }) }));
  await pg.addInitScript(({ theme, lang, seed, laterSeed }) => {
    localStorage.setItem("gitgit:theme", theme);
    localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => lang });
    if (seed === "corrupt") {
      /* v156: every persisted shape wrong on purpose — boot must survive */
      localStorage.setItem("gitgit:following", JSON.stringify({ x: 1 }));
      localStorage.setItem("gitgit:saved", JSON.stringify("oops"));
      localStorage.setItem("gitgit:notInterested", "42");
      localStorage.setItem("gitgit:seen", "null");
      localStorage.setItem("gitgit:topicPref", JSON.stringify([1, 2]));
      localStorage.setItem("gitgit:authorPref", JSON.stringify({ A: "x", B: 99 }));
      localStorage.setItem("gitgit:recPrefs", JSON.stringify({ explore: 99, fresh: 0, personal: "x" }));
      localStorage.setItem("gitgit:trSettings", JSON.stringify("x"));
      localStorage.setItem("gitgit:newsRatio", JSON.stringify({}));
      localStorage.setItem("gitgit:commentCounts", JSON.stringify([]));
      localStorage.setItem("gitgit:trCache", JSON.stringify([]));
      localStorage.setItem("gitgit:detailCache", JSON.stringify("x"));
      localStorage.setItem("gitgit:history", JSON.stringify([
        { full_name: laterSeed[0]?.full_name, ts: Date.now() },
        { full_name: 42 }, "junk", { full_name: "news/abc" }, null,
      ]));
      localStorage.setItem("gitgit:later", JSON.stringify(laterSeed));
      localStorage.setItem("gitgit:langPref", "en");
    }
  }, { theme, lang, seed, laterSeed });
  return { ctx, pg, errors };
}

async function shot(name, viewport, theme, lang = "zh-CN", seed = "") {
  const { ctx, pg, errors } = await makePage(viewport, theme, lang, seed);
  await pg.goto("http://127.0.0.1:8856/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(1400);
  const audit = await pg.evaluate(() => {
    persistPrefs(); /* must not overwrite UI language key */
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      cards: document.querySelectorAll(".card[data-full]").length,
      title: document.querySelector(".card .repo-title")?.textContent?.trim(),
      langPrefKey: localStorage.getItem("gitgit:langPref"),
      langTasteKey: localStorage.getItem("gitgit:langTaste"),
      recPrefs: { ...recPrefs },
      newsRatio: newsRatio(),
      trAuto: trSettings().auto,
      later: laterList.length,
      history: historyList.map((h) => h.full_name),
      following: followingSet.size,
      dupFallbacks: [...document.querySelectorAll(".avatar-fallback")]
        .filter((f) => f.parentElement.querySelector("img") &&
          getComputedStyle(f).display !== "none" && f.getBoundingClientRect().width > 0).length,
    };
  });
  await pg.screenshot({ path: `screenshots/${name}.png` });
  console.log(name, JSON.stringify(audit), "errors", errors.slice(0, 3));
  await ctx.close();
  return audit;
}

await shot("v100-phone-zh-dark", { width: 390, height: 844 }, "dark", "zh-CN", "corrupt");
await shot("v100-phone-zh-light", { width: 390, height: 844 }, "light");
await shot("v100-desk-en-light", { width: 1440, height: 900 }, "light", "en-US", "corrupt");

/* watch-later clear: the const-assignment crash regression */
{
  const { ctx, pg, errors } = await makePage({ width: 390, height: 844 }, "dark", "zh-CN", "corrupt");
  await pg.goto("http://127.0.0.1:8856/library", { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(1800);
  await pg.evaluate(() => document.querySelector('[data-ltab="later"]')?.click());
  await pg.waitForTimeout(1800);
  const before = await pg.evaluate(() => ({
    tiles: document.querySelectorAll(".work-tile").length,
    later: laterList.length,
    clearVisible: !!document.querySelector("#libraryClear"),
  }));
  await pg.screenshot({ path: "screenshots/v100-library-later-390.png" });
  await pg.evaluate(() => document.querySelector("#libraryClear")?.click());
  await pg.waitForTimeout(900);
  const after = await pg.evaluate(() => ({
    later: laterList.length,
    stored: localStorage.getItem("gitgit:later"),
    empty: document.querySelector("#libraryList")?.textContent.replace(/\s+/g, " ").trim(),
    overflow: document.documentElement.scrollWidth - innerWidth,
  }));
  console.log("library-clear", JSON.stringify({ before, after }), "errors", errors.slice(0, 3));
  await ctx.close();
}

/* discover regression */
{
  const { ctx, pg, errors } = await makePage({ width: 390, height: 844 }, "dark", "zh-CN", "");
  await pg.goto("http://127.0.0.1:8856/discover", { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(1800);
  const m = await pg.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    chips: document.querySelectorAll(".chip").length,
  }));
  await pg.screenshot({ path: "screenshots/v100-discover-390.png" });
  console.log("discover", JSON.stringify(m), "errors", errors.slice(0, 3));
  await ctx.close();
}

await browser.close(); srv.close();

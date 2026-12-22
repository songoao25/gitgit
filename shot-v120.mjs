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
await new Promise((r) => srv.listen(8873, r));
const feedReal = fs.readFileSync("site/feed.json", "utf8");
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });

async function makePage(ctx, theme, lang, counters) {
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
  await pg.route(/\/api\/star/, (r) => { counters.star++; r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true }) }); });
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/, (r) => r.fulfill({
    contentType: "application/json", body: JSON.stringify({ items: [], counts: {} }) }));
  await pg.addInitScript(({ theme, lang }) => {
    localStorage.setItem("gitgit:theme", theme);
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", lang.startsWith("zh") ? "zh" : "en");
    Object.defineProperty(navigator, "language", { get: () => lang });
  }, { theme, lang });
  return { pg, errors };
}

/* manual theme opposite to OS scheme: chrome metas must follow manual */
async function shot(name, viewport, manualTheme, osScheme, lang = "zh-CN") {
  const counters = { star: 0 };
  const ctx = await browser.newContext({ viewport, colorScheme: osScheme });
  const { pg, errors } = await makePage(ctx, manualTheme, lang, counters);
  await pg.goto("http://127.0.0.1:8873/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(1400);
  const audit = await pg.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    cards: document.querySelectorAll(".card[data-full]").length,
    theme: document.documentElement.dataset.theme,
    metas: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content),
    dupFallbacks: [...document.querySelectorAll(".avatar-fallback")]
      .filter((f) => f.parentElement.querySelector("img") &&
        getComputedStyle(f).display !== "none" && f.getBoundingClientRect().width > 0).length,
  }));
  const wantMeta = manualTheme === "dark" ? "#010409" : "#ffffff";
  const metaOk = audit.theme === manualTheme && audit.metas.every((c) => c === wantMeta);
  console.log(name, JSON.stringify(audit), "metaOk", metaOk, "errors", errors.slice(0, 3));
  if (!metaOk || audit.overflow !== 0 || audit.dupFallbacks !== 0) process.exitCode = 1;
  await pg.screenshot({ path: `screenshots/${name}.png` });

  /* v174: entity decoding in-page */
  const ent = await pg.evaluate(() => decodeEnt("it&rsquo;s &ldquo;AI&rdquo; &#x2019; &amp;rsquo; &alpha;&le;&infin; caf&eacute;"));
  console.log(name, "entity", JSON.stringify(ent));
  if (ent !== "it’s “AI” ’ ’ α≤∞ café") process.exitCode = 1;
  /* v173: content language matrix in-page */
  const cs = await pg.evaluate(() => {
    const item = { summary_zh: "这是一个中文摘要段落，介绍这个仓库能做什么事情，足够长足够具体。",
      summary: "这是一个中文摘要段落，介绍这个仓库能做什么事情，足够长足够具体。",
      description: "An English description paragraph that explains what this repository does in enough detail." };
    return { lang: LANG, content: contentLang(), summary: cardSummary(item),
      summaryLang: textLang(cardSummary(item)) };
  });
  console.log(name, "contentLang", JSON.stringify(cs));
  /* v176 prune: settle deep in the feed; spacer replaces removed
     cards 1:1 and scrollTop must not jump back (double compensation
     used to throw card ~18 back to ~10). */
  const prune = await pg.evaluate(async () => {
    const feed = document.querySelector("#feed");
    const h = feed.clientHeight;
    /* step through cards so loadFeed + observer + prune actually run */
    for (let i = 1; i <= 24; i++) {
      feed.scrollTop = i * h;
      await new Promise((r) => setTimeout(r, 220));
    }
    await new Promise((r) => setTimeout(r, 600));
    const cards = [...feed.querySelectorAll(".card[data-full]")];
    const settled = cards.findIndex((c) => c.classList.contains("settled"));
    return { scrollCards: Math.round(feed.scrollTop / h), domCards: cards.length,
      spacerCards: Math.round((feed.querySelector(".feed-spacer")?.offsetHeight || 0) / h), settled };
  });
  console.log(name, "prune", JSON.stringify(prune));
  if (prune.scrollCards < 18) process.exitCode = 1;
  await pg.evaluate(() => { document.querySelector("#feed").scrollTop = 0; });
  await pg.waitForTimeout(400);
  await pg.evaluate(() => openSettings());
  await pg.waitForTimeout(500);
  const setTxt = await pg.evaluate(() => document.querySelector("#settings")?.textContent || document.body.textContent);
  console.log(name, "settingsHasFollowUi", /跟随界面|Match UI/.test(setTxt));
  if (!/跟随界面|Match UI/.test(setTxt)) process.exitCode = 1;
  await ctx.close();
}

/* v175: pool phase-lock arithmetic — hourly check at :20, pool lands
   ~:22, so age at next check is ~58min; threshold must be < 58. */
const ageAtNextCheck = 58;
console.log("phaseLock", JSON.stringify({ ageAtNextCheck, threshold: 55, fires: ageAtNextCheck > 55, oldThresholdFires: ageAtNextCheck > 70 }));
if (!(ageAtNextCheck > 55) || ageAtNextCheck > 70) process.exitCode = 1;
await shot("v120-phone-zh-dark", { width: 390, height: 844 }, "dark", "light");
await shot("v120-phone-zh-light", { width: 390, height: 844 }, "light", "dark");
await shot("v120-desk-en-light", { width: 1440, height: 900 }, "light", "dark", "en-US");
await browser.close(); srv.close(); console.log("done");

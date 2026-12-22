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
await new Promise((r) => srv.listen(8869, r));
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
  await pg.goto("http://127.0.0.1:8869/", { waitUntil: "domcontentloaded" });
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

  /* v171: Cmd/Ctrl combos must not trigger star/fork; plain s must */
  await pg.keyboard.press("Control+s");
  await pg.keyboard.press("Meta+f");
  await pg.waitForTimeout(500);
  const sheetAfterCombo = await pg.evaluate(() => !document.querySelector("#sheet").hidden);
  console.log(name, "comboStarReqs", counters.star, "sheetAfterCombo", sheetAfterCombo);
  if (counters.star !== 0 || sheetAfterCombo) process.exitCode = 1;
  await pg.keyboard.press("s");
  await pg.waitForTimeout(800);
  console.log(name, "plainStarReqs", counters.star);
  if (counters.star !== 1) process.exitCode = 1;

  /* v171: news date follows UI locale, not navigator.language */
  const dateCheck = await pg.evaluate(() => {
    const ts = Date.now() - 5 * 86400000;
    const html = newsCardHTML({ kind: "news", source: "Src", title: "T", summary: "S", url: "https://example.com", published: ts, full_name: "news:x" });
    const zh = new Date(ts).toLocaleDateString("zh-CN");
    const en = new Date(ts).toLocaleDateString("en-US");
    return { hasZh: html.includes(zh), hasEn: html.includes(en), zh, en, nav: navigator.language, lang: document.documentElement.lang };
  });
  console.log(name, "dateCheck", JSON.stringify(dateCheck));
  const wantZh = dateCheck.lang.startsWith("zh");
  if (wantZh ? !dateCheck.hasZh : !dateCheck.hasEn) process.exitCode = 1;
  await ctx.close();
}

await shot("v115-phone-zh-dark", { width: 390, height: 844 }, "dark", "light");
await shot("v115-phone-zh-light", { width: 390, height: 844 }, "light", "dark");
await shot("v115-desk-en-light", { width: 1440, height: 900 }, "light", "dark", "en-US");
await browser.close(); srv.close(); console.log("done");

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
await new Promise((r) => srv.listen(8868, r));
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
    localStorage.setItem("gitgit:theme", theme);
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", lang.startsWith("zh") ? "zh" : "en");
    Object.defineProperty(navigator, "language", { get: () => lang });
  }, { theme, lang });
  return { pg, errors };
}

const EXPECT = {
  zh: { skip:"跳到信息流", channels:"频道", info:"菜单", detail:"详情", desk:"桌面导航", close:"关闭",
    feed:"首页", profile:"个人主页", discover:"发现", settings:"设置", search:"搜索", library:"历史", notifications:"通知",
    guide:"30 秒看懂 gitgit" },
  en: { skip:"Skip to feed", channels:"Channels", info:"Menu", detail:"Detail", desk:"Desktop navigation", close:"Close",
    feed:"Home", profile:"Profile", discover:"Discover", settings:"Settings", search:"Search", library:"History", notifications:"Notifications",
    guide:"gitgit in 30 seconds" },
};

async function shot(name, viewport, theme, lang = "zh-CN") {
  const key = lang.startsWith("zh") ? "zh" : "en";
  const ctx = await browser.newContext({ viewport, colorScheme: theme });
  const { pg, errors } = await makePage(ctx, theme, lang);
  await pg.goto("http://127.0.0.1:8868/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(1400);
  const audit = await pg.evaluate(() => {
    const label = (s) => document.querySelector(s)?.getAttribute("aria-label");
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      cards: document.querySelectorAll(".card[data-full]").length,
      theme: document.documentElement.dataset.theme,
      lang: document.documentElement.lang,
      labels: {
        skip: document.querySelector(".skip-link")?.textContent.trim(),
        channels: label("#channels"), info: label("#infoBtn"), detail: label("#detailRail"),
        desk: label("#deskNav"), close: label("#sheetClose"), feed: label("#feed"),
        profile: label("#profile"), discover: label("#discover"), settings: label("#settings"),
        search: label("#search"), library: label("#library"), notifications: label("#notifications"),
      },
      dupFallbacks: [...document.querySelectorAll(".avatar-fallback")]
        .filter((f) => f.parentElement.querySelector("img") &&
          getComputedStyle(f).display !== "none" && f.getBoundingClientRect().width > 0).length,
    };
  });
  const exp = EXPECT[key];
  const labelOk = Object.entries(exp).filter(([k]) => k !== "guide")
    .every(([k, v]) => audit.labels[k] === v);
  console.log(name, JSON.stringify(audit), "labelOk", labelOk, "errors", errors.slice(0, 3));
  if (!labelOk || audit.overflow !== 0 || audit.dupFallbacks !== 0) process.exitCode = 1;
  await pg.screenshot({ path: `screenshots/${name}.png` });

  /* v170: modal sheet is named by its visible heading, and popping
     the return stack restores the previous sheet's name. */
  await pg.click("#infoBtn");
  await pg.waitForFunction(() => !document.querySelector("#sheet").hidden &&
    document.querySelector("#sheet").getAttribute("aria-label") === "gitgit", null, { timeout: 5000 });
  await pg.click("#infoGuide");
  await pg.waitForFunction((guide) =>
    document.querySelector("#sheet").getAttribute("aria-label") === guide &&
    document.querySelector("#sheetBody h2")?.textContent.trim() === guide,
    exp.guide, { timeout: 5000 });
  const guideLabel = await pg.evaluate(() => document.querySelector("#sheet").getAttribute("aria-label"));
  await pg.screenshot({ path: `screenshots/${name}-sheet.png` });
  await pg.click("#sheetClose");
  await pg.waitForFunction(() =>
    document.querySelector("#sheet").getAttribute("aria-label") === "gitgit" &&
    document.querySelector("#sheetBody h2")?.textContent.trim() === "gitgit",
    null, { timeout: 5000 });
  const backLabel = await pg.evaluate(() => document.querySelector("#sheet").getAttribute("aria-label"));
  console.log(name, "sheetLabels", JSON.stringify({ guideLabel, backLabel }));
  if (guideLabel !== exp.guide || backLabel !== "gitgit") process.exitCode = 1;
  await ctx.close();
}

await shot("v114-phone-zh-dark", { width: 390, height: 844 }, "dark");
await shot("v114-phone-zh-light", { width: 390, height: 844 }, "light");
await shot("v114-desk-en-light", { width: 1440, height: 900 }, "light", "en-US");
await browser.close(); srv.close(); console.log("done");

import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const fail=(l,c)=>{console.log(l,c?"OK":"FAIL");if(!c)process.exitCode=1};
/* ---- browser: real pool, mobile news detail + README language ---- */
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((req2, res2) => {
  const p = decodeURIComponent(new URL(req2.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, "index.html");
  const hdrs = { "Content-Type": mime[path.extname(f)] || "application/octet-stream" };
  if (p === "/" || p.endsWith(".html")) {
    const h = fs.readFileSync(path.join(root, "_headers"), "utf8");
    const m = h.match(/Content-Security-Policy: (.+)/);
    if (m) hdrs["Content-Security-Policy"] = m[1];
  }
  res2.writeHead(200, hdrs); fs.createReadStream(f).pipe(res2);
});
await new Promise((r) => srv.listen(8880, r));
const feedReal = fs.existsSync("/tmp/pool2.json")
  ? fs.readFileSync("/tmp/pool2.json", "utf8") : fs.readFileSync("site/feed.json", "utf8");
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });

async function shot(name, viewport, theme, lang, deep = false) {
  const ctx = await browser.newContext({ viewport, colorScheme: theme });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on("pageerror", (e) => errors.push(String(e)));
  pg.on("console", (m) => { if (/Content Security Policy|Refused to execute/i.test(m.text())) errors.push(m.text()); });
  await pg.route(/avatars\.githubusercontent\.com/, (r) => r.fulfill({
    contentType: "image/png",
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64") }));
  await pg.route(/raw\.githubusercontent\.com/, (r) => {
    const u = r.request().url();
    if (u.includes("feed.json")) return r.fulfill({ contentType: "application/json", body: feedReal });
    if (u.includes("README.zh-CN.md")) return r.fulfill({ contentType: "text/plain",
      body: "# 项目\n\n这是一个中文说明文档，详细介绍这个开源项目的主要功能、安装方法、配置选项和使用方式，内容足够长可以通过完整性检查，也方便用户快速上手并理解它的设计目标与适用场景。\n\n## 功能\n\n- 快速稳定\n- 简单易用\n- 文档齐全\n" });
    if (u.includes("README.md")) return r.fulfill({ contentType: "text/plain",
      body: "# Project\n\nThis is the English readme describing the project features and usage in enough detail to pass checks.\n" });
    return r.fulfill({ status: 404, contentType: "text/plain", body: "404" });
  });
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\/auth\/me/, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, starred: [], starred_ok: true }) }));
  await pg.route(/\/api\/news/, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ paragraphs: ["Full article paragraph one with substance.", "Paragraph two."],
      image: "", images: [] }) }));
  await pg.route(/\/api\/(comments|following-feed|live-feed)/, (r) => r.fulfill({
    contentType: "application/json", body: JSON.stringify({ items: [], counts: {}, count: 0, comments: [] }) }));
  await pg.addInitScript(({ theme, lang }) => {
    localStorage.setItem("gitgit:theme", theme);
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", lang.startsWith("zh") ? "zh" : "en");
    Object.defineProperty(navigator, "language", { get: () => lang });
  }, { theme, lang });
  await pg.goto("http://127.0.0.1:8880/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(1400);
  const audit = await pg.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    cards: document.querySelectorAll(".card[data-full]").length,
    dupFallbacks: [...document.querySelectorAll(".avatar-fallback")]
      .filter((f) => f.parentElement.querySelector("img") &&
        getComputedStyle(f).display !== "none" && f.getBoundingClientRect().width > 0).length,
    theme: document.documentElement.dataset.theme,
    interactiveCards: [...document.querySelectorAll(".card[data-full]")].filter((c) => !c.inert).length,
    pressed: [...document.querySelectorAll("#channels [aria-pressed]")].map((b) => b.getAttribute("aria-pressed")),
  }));
  console.log(name, JSON.stringify(audit), "errors", errors.slice(0, 3));
  if (audit.overflow !== 0 || audit.dupFallbacks !== 0 || audit.interactiveCards !== 1 ||
      audit.pressed.filter((v) => v === "true").length !== 1) process.exitCode = 1;
  await pg.screenshot({ path: `screenshots/${name}.png` });
  if (deep) {
    /* v180 sheet stack: live nodes keep listeners; Escape one level */
    const r = await pg.evaluate(async () => {
      window.__hits = 0;
      openSheet(`<h2>Menu</h2><button id="mBtn">go</button>`);
      const bgInert = document.querySelector("#feed").inert;
      document.querySelector("#mBtn").addEventListener("click", () => window.__hits++);
      openSheet(`<h2>Sub</h2><p>x</p>`);
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      const backToMenu = document.querySelector("#sheetBody h2")?.textContent;
      document.querySelector("#mBtn")?.click();
      return { backToMenu, hits: window.__hits, stack: window.__sheetStack.length, bgInert };
    });
    console.log(name, "sheetStack", JSON.stringify(r));
    fail("sheetStackLive", r.backToMenu === "Menu" && r.hits === 1 && r.stack === 0 && r.bgInert === true);
    await pg.evaluate(() => { while (sheetOpen) closeSheet(); });
    await pg.waitForTimeout(700);
    await pg.screenshot({ path: `screenshots/${name}-sheet.png` });
  }
  if (errors.length) { console.log(name, "PAGEERRORS", errors); process.exitCode = 1; }
  await ctx.close();
}
await shot("v127-phone-zh-dark", { width: 390, height: 844 }, "dark", "zh-CN", true);
await shot("v127-phone-zh-light", { width: 390, height: 844 }, "light", "zh-CN");
await shot("v127-desk-en-light", { width: 1440, height: 900 }, "light", "en-US");
await browser.close(); srv.close(); console.log("done");

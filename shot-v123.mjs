import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";

/* ---- v179 unit tests ---- */
const fail = (label, cond) => { console.log(label, cond ? "OK" : "FAIL"); if (!cond) process.exitCode = 1; };
const { channelTags } = await import("./site/functions/_lib/enrich.js");
const old = { topics: ["llm"], language: "Python", stars: 5000,
  created_at: new Date(Date.now() - 400 * 864e5).toISOString(),
  pushed_at: new Date(Date.now() - 60 * 864e5).toISOString(),
  channels: ["today", "new", "rust", "fun", "recommend"] };
const tags = channelTags(old);
console.log("channelExpiry", JSON.stringify(tags));
fail("todayNewExpire", !tags.includes("today") && !tags.includes("new") &&
  !tags.includes("rust") && tags.includes("ai") && tags.includes("python"));
const fresh = channelTags({ topics: [], language: "Go", stars: 300,
  created_at: new Date(Date.now() - 10 * 864e5).toISOString(),
  pushed_at: new Date().toISOString(), channels: [] });
fail("todayNewDerived", fresh.includes("today") && fresh.includes("new"));

const { readSessionCookie, readOauthCookie, makeSessionCookie } =
  await import("./site/functions/_lib/session.js");
const req = (cookie) => new Request("https://gitgit.songsong.win/", { headers: { Cookie: cookie } });
fail("legacyCookieNotRead", readSessionCookie(req("gg_session=planted")) === "" &&
  readOauthCookie(req("gg_oauth=planted")) === "" &&
  readSessionCookie(req("__Host-gg_session=real")) === "real");

/* comments: delete zero-write guard + report rate limit SQL */
const { onRequestPost: commentsPost } = await import("./site/functions/api/comments.js");
const env = { GITHUB_CLIENT_SECRET: "x".repeat(40) };
const cookie = (await makeSessionCookie(env,
  { token: "t".repeat(20), login: "songoao25", avatar: "", uid: 269614376 })).split(";")[0];
const sqls = [];
env.DB = { prepare(sql) { sqls.push(sql); return {
  bind() { return this; },
  async first() { return { uid: 999 }; },
  async run() { return { meta: { changes: 1, last_row_id: 1 } }; },
}; }, async batch(stmts) { return stmts.map(() => ({ meta: { changes: 1 } })); } };
const post = (body) => commentsPost({ request: new Request("https://gitgit.songsong.win/api/comments", {
  method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie,
    Origin: "https://gitgit.songsong.win", "Sec-Fetch-Site": "same-origin" },
  body: JSON.stringify(body) }), env });
let res = await post({ action: "delete", id: 5 });
fail("deleteGuard", res.status === 200 && sqls.some((s) => s.includes("status<>'deleted'")));
sqls.length = 0;
res = await post({ action: "report", id: 5 });
fail("reportRateLimited", res.status === 200 &&
  sqls.some((s) => s.includes("comment_reports WHERE uid=?")) &&
  sqls.some((s) => s.includes("status='visible'")));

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
await new Promise((r) => srv.listen(8876, r));
const feedReal = fs.existsSync("/tmp/pool2.json")
  ? fs.readFileSync("/tmp/pool2.json", "utf8") : fs.readFileSync("site/feed.json", "utf8");
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });

async function shot(name, viewport, theme, lang, deep = false) {
  const ctx = await browser.newContext({ viewport, colorScheme: theme });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on("pageerror", (e) => errors.push(String(e)));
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
  await pg.goto("http://127.0.0.1:8876/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(1400);
  const audit = await pg.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    cards: document.querySelectorAll(".card[data-full]").length,
    dupFallbacks: [...document.querySelectorAll(".avatar-fallback")]
      .filter((f) => f.parentElement.querySelector("img") &&
        getComputedStyle(f).display !== "none" && f.getBoundingClientRect().width > 0).length,
  }));
  console.log(name, JSON.stringify(audit), "errors", errors.slice(0, 3));
  if (audit.overflow !== 0 || audit.dupFallbacks !== 0) process.exitCode = 1;
  await pg.screenshot({ path: `screenshots/${name}.png` });
  if (deep) {
    /* v179 mobile news detail must not throw; body + buttons wired */
    await pg.evaluate(() => openNewsPost({
      kind: "news", full_name: "news:abc", source: "Hacker News",
      title: "A big technology story", summary: "Summary text here.",
      url: "https://example.com/story", image: "", published: Date.now(),
      sig: "a".repeat(64), exp: 9999999999 }));
    await pg.waitForTimeout(1200);
    const news = await pg.evaluate(() => ({
      body: document.querySelector("#newsBody")?.textContent || "",
      loading: !!document.querySelector(".news-loading"),
    }));
    console.log(name, "newsDetail", JSON.stringify(news), "errors", errors.slice(0, 3));
    if (news.loading || !news.body.trim()) process.exitCode = 1; /* body fetched; zh UI shows translating state in sandbox */
    await pg.screenshot({ path: `screenshots/${name}-news.png` });
    await pg.evaluate(() => { while (sheetOpen) closeSheet(); });
    await pg.waitForTimeout(800);
    /* v179 localized README must be picked for zh UI */
    await pg.evaluate(() => openDetail(feedPool.items[0]));
    await pg.waitForTimeout(2500);
    const readme = await pg.evaluate(() => document.querySelector("#sheetBody")?.textContent || "");
    console.log(name, "readmeZh", JSON.stringify({ zh: readme.includes("中文说明文档") }));
    if (!readme.includes("中文说明文档")) process.exitCode = 1;
    await pg.screenshot({ path: `screenshots/${name}-readme.png` });
  }
  if (errors.length) { console.log(name, "PAGEERRORS", errors); process.exitCode = 1; }
  await ctx.close();
}
await shot("v123-phone-zh-dark", { width: 390, height: 844 }, "dark", "zh-CN", true);
await shot("v123-phone-zh-light", { width: 390, height: 844 }, "light", "zh-CN");
await shot("v123-desk-en-light", { width: 1440, height: 900 }, "light", "en-US");
await browser.close(); srv.close(); console.log("done");

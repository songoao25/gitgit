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
await new Promise(r => srv.listen(8802, r));
const BASE = "http://127.0.0.1:8802";
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: "dark" });
const pg = await ctx.newPage();
const now = Date.now();
await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
  body: JSON.stringify({ configured: true, user: { login: "songoao25", avatar: BASE + "/icon-192.png" }, starred: [] }) }));
await pg.route(/\/api\/(following-feed|live-feed)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
await pg.route(/\/api\/news/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [
  { title: "OpenAI 发布新一代智能体框架，开发者可以一键部署到自己的服务器", url: "https://example.com/a",
    summary: "新框架把工具调用、记忆和多智能体协作打包成一个开源仓库，官方说本地运行只要一条命令，社区已经在复刻测试。",
    image: BASE + "/icon-512.png", source: "TechCrunch AI", published: now - 2 * 3600000 },
  { title: "GitHub 博客：我们每天都在用的 Copilot 技能清单", url: "https://example.com/b",
    summary: "GitHub 员工分享了日常工作流里最常用的技能组合。", image: "", source: "GitHub Blog", published: now - 5 * 3600000 },
] }) }));
let commentMode = "empty";
await pg.route(/\/api\/comments/, r => {
  const u = new URL(r.request().url());
  if (u.searchParams.get("counts")) {
    const counts = {};
    for (const repo of u.searchParams.get("counts").split(",")) counts[repo] = 12;
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ counts }) });
  }
  if (commentMode === "empty")
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ count: 0, comments: [] }) });
  return r.fulfill({ contentType: "application/json", body: JSON.stringify({ count: 3, comments: [
    { id: 3, parent_id: null, login: "alice-dev", avatar: BASE + "/icon-192.png", body: "这个项目图片做得真好，一眼就看懂了。", created_at: now - 3600000, replies: [
      { id: 4, parent_id: 3, login: "bob", avatar: BASE + "/icon-192.png", body: "同感，README 也写得清楚。", created_at: now - 1800000, replies: [] } ] },
    { id: 5, parent_id: null, login: "carol", avatar: BASE + "/icon-192.png", body: "已经星标，回去复刻一份试试。", created_at: now - 900000, replies: [] },
  ] }) });
});
await pg.route(/\/api\/notifications/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [
  { id: "1", unread: true, reason: "mention", repo: "songoao25/gitgit", title: "有人在 issue 里提及了你", type: "Issue", updated_at: new Date(now - 3600000).toISOString(), avatar: BASE + "/icon-192.png" },
  { id: "2", unread: false, reason: "subscribed", repo: "openai/codex", title: "新版本发布", type: "Release", updated_at: new Date(now - 86400000).toISOString(), avatar: BASE + "/icon-192.png" },
] }) }));
await pg.addInitScript(() => { localStorage.setItem("gitgit:theme", "dark");
  localStorage.setItem("gitgit:guideSeen", "true");
  Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); });
await pg.goto(BASE + "/", { waitUntil: "domcontentloaded" });
await pg.waitForSelector(".card[data-full] .rail-btn", { timeout: 30000 });
await pg.waitForTimeout(1800);
const shots = [];
const shot = async (name) => { await pg.screenshot({ path: `screenshots/v52-${name}-390.png`, animations: "disabled", timeout: 60000 }); shots.push(name); };
const measure = () => pg.evaluate(() => {
  const vis = [...document.querySelectorAll("main:not([hidden])")][0];
  const first = vis ? [...vis.querySelectorAll("*")].find(e => {
    const r = e.getBoundingClientRect();
    return r.height > 8 && r.top >= 0 && (e.textContent || "").trim().length > 1 && e.children.length < 3;
  }) : null;
  return { view: document.body.dataset.view,
    firstTop: first ? Math.round(first.getBoundingClientRect().top) : null,
    firstText: first ? first.textContent.trim().slice(0, 24) : null,
    overflowX: document.documentElement.scrollWidth - innerWidth };
});
const report = {};
await shot("feed"); report.feed = await measure();
report.kinds = await pg.evaluate(() => ({
  hero: mediaKindOf({ u: "https://x/docs/assets/readme/hero.jpg" }),
  shot: mediaKindOf({ u: "https://x/screenshots/website.png" }),
  demo: mediaKindOf({ u: "https://x/assets/demo.gif" }),
  arch: mediaKindOf({ u: "https://x/docs/architecture.png" }),
  build: mediaKindOf({ u: "https://x/assets/build-guide.png" }),
  badge: document.querySelector(".card[data-full] .media-badge")?.textContent || null,
}));
/* news channel */
await pg.evaluate(() => { [...document.querySelectorAll("#channels .chip")]
  .find(c => c.textContent.trim() === "资讯")?.click(); });
await pg.waitForTimeout(1600);
await shot("news"); report.news = await measure();
await pg.evaluate(() => document.querySelector(".card[data-full] .act-share")?.click());
await pg.waitForTimeout(900);
await shot("news-share");
report.newsShare = await pg.evaluate(() => ({
  card: !!document.querySelector(".share-card"),
  title: document.querySelector(".share-card h3")?.textContent?.slice(0, 20) }));
await pg.evaluate(() => closeSheet()); await pg.waitForTimeout(700);
await pg.evaluate(() => document.querySelector(".card[data-full] .news-read")?.click());
await pg.waitForTimeout(900);
await shot("news-post");
await pg.evaluate(() => closeSheet()); await pg.waitForTimeout(700);
/* back to hot, comments empty then list */
await pg.evaluate(() => { [...document.querySelectorAll("#channels .chip")]
  .find(c => c.textContent.trim() === "热门")?.click(); });
await pg.waitForTimeout(1400);
await pg.evaluate(() => document.querySelector(".card[data-full] .act-comment")?.click());
await pg.waitForTimeout(900);
await shot("comments-empty");
report.commentsEmpty = await pg.evaluate(() => {
  const s = document.querySelector("#sheet"), r = s.getBoundingClientRect();
  return { sheetH: Math.round(r.height), vh: innerHeight, ratio: +(r.height / innerHeight).toFixed(2),
    title: document.querySelector("#commentsTitle")?.textContent,
    emptyH: Math.round(document.querySelector(".comment-empty")?.getBoundingClientRect().height || 0),
    composerBottomGap: Math.round(r.bottom - document.querySelector(".comment-composer").getBoundingClientRect().bottom) };
});
commentMode = "list";
await pg.evaluate(() => { closeSheet(); });
await pg.waitForTimeout(700);
await pg.evaluate(() => document.querySelector(".card[data-full] .act-comment")?.click());
await pg.waitForTimeout(900);
await shot("comments");
report.comments = await pg.evaluate(() => ({
  title: document.querySelector("#commentsTitle")?.textContent,
  sheetH: Math.round(document.querySelector("#sheet").getBoundingClientRect().height) }));
await pg.evaluate(() => closeSheet()); await pg.waitForTimeout(700);
/* menu */
await pg.click("#infoBtn"); await pg.waitForTimeout(900);
await shot("menu");
report.menuIcons = await pg.evaluate(() =>
  [...document.querySelectorAll(".menu-row")].map(r => ({
    label: r.textContent.trim().slice(0, 12),
    viewBox: r.querySelector("svg")?.getAttribute("viewBox") })));
await pg.evaluate(() => closeSheet()); await pg.waitForTimeout(700);
report.follow = await pg.evaluate(() => {
  const card = document.querySelector(".card[data-full]");
  const cx = (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; };
  const av = card.querySelector(".rail-avatar-btn");
  const plus = card.querySelector(".rail-plus");
  const btns = [...card.querySelectorAll(".rail-btn")];
  return {
    leftFollowPill: !!card.querySelector(".card-info [data-follow]"),
    railAvatar: !!av, plus: !!plus,
    avatarDx: av && btns[0] ? +(cx(av) - cx(btns[0])).toFixed(1) : null,
    plusDx: av && plus ? +(cx(plus) - cx(av)).toFixed(1) : null,
    railLater: !!card.querySelector(".act-later"),
    railOrder: [...card.querySelector(".rail-actions").children]
      .map((e) => e.className.split(" ")[0] + ":" + (e.className.match(/act-\w+/)?.[0] || "")),
    railAlign: btns.map((b) => {
      const ic = b.querySelector(".ic"), lb = b.querySelector(".label");
      return { btn: b.className.match(/act-\w+/)?.[0],
        iconDx: +(cx(ic) - cx(b)).toFixed(1),
        labelDx: +(cx(lb) - cx(b)).toFixed(1),
        iconLabelGap: Math.round(lb.getBoundingClientRect().top -
          ic.getBoundingClientRect().bottom) };
    }),
  };
});
await pg.evaluate(() => { const it = settledItem(); if (it) openDetail(it); });
await pg.waitForTimeout(1100);
await shot("detail");
report.detail = await pg.evaluate(() => ({
  author: document.querySelector(".author-card [data-author]")?.dataset.author || null,
  follow: document.querySelector(".author-card [data-follow]")?.textContent || null,
}));
await pg.evaluate(() => closeSheet()); await pg.waitForTimeout(700);
/* secondary pages */
for (const [name, fn] of [
  ["discover", "renderDiscover(); showView('discover')"],
  ["search", "openSearch()"],
  ["settings", "openSettings()"],
  ["library", "renderLibrary('history', null)"],
  ["notifications", "openNotifications()"],
]) {
  await pg.evaluate((f) => { closeSheet(); eval(f); }, fn);
  await pg.waitForTimeout(1100);
  await shot(name); report[name] = await measure();
}
report.fps = await pg.evaluate(async () => {
  showView("home");
  const feed = document.querySelector("#feed");
  feed.scrollTop = 0;
  await new Promise((r) => setTimeout(r, 300));
  const frames = [];
  let last = performance.now();
  const t0 = last;
  await new Promise((done) => {
    const step = (t) => {
      frames.push(t - last); last = t;
      feed.scrollTop += feed.clientHeight / 22; /* fast continuous swipe */
      if (t - t0 < 2000) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
  frames.shift();
  const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
  return { fps: Math.round(1000 / avg), frames: frames.length,
    longFrames: frames.filter((f) => f > 34).length,
    worstMs: Math.round(Math.max(...frames)) };
});
await pg.evaluate(() => { showView("home"); openGuide(); });
await pg.waitForTimeout(900); await shot("guide");
await pg.evaluate(() => { openInstallSheet(); });
await pg.waitForTimeout(900); await shot("install");
console.log(JSON.stringify({ shots, report }, null, 1));
const bad = [];
if (report.kinds.hero !== "image" || report.kinds.shot !== "shot" ||
    report.kinds.demo !== "demo" || report.kinds.arch !== "arch" ||
    report.kinds.build !== "image") bad.push("media kinds " + JSON.stringify(report.kinds));
if (report.commentsEmpty.ratio > 0.7 || report.commentsEmpty.ratio < 0.55) bad.push("comments sheet ratio " + report.commentsEmpty.ratio);
if (report.commentsEmpty.title !== "评论") bad.push("comments title " + report.commentsEmpty.title);
if (report.commentsEmpty.emptyH > 110) bad.push("empty too tall " + report.commentsEmpty.emptyH);
if (report.menuIcons.some(m => m.viewBox !== "0 0 16 16")) bad.push("menu icons not octicons");
for (const k of ["discover", "search", "settings", "library", "notifications"])
  if (report[k].firstTop > 150) bad.push(k + " top blank " + report[k].firstTop);
await browser.close(); srv.close();
if (bad.length) { console.error("FAIL", bad); process.exit(1); }
console.log("v52 shot asserts PASS");

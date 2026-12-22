import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";

/* ---- v177 server unit tests (stubbed fetch, no network) ---- */
const { onRequestGet: newsGet } = await import("./site/functions/api/news.js");
const { getStarred } = await import("./site/functions/_lib/session.js");
const realFetch = globalThis.fetch;
const fail = (label, cond) => { console.log(label, cond ? "OK" : "FAIL"); if (!cond) process.exitCode = 1; };

/* evil article: unclosed tags everywhere (quadratic for lazy regex) */
const evil = "<html><head>" + "<meta ".repeat(8000) + "</head><body>" +
  "<article>".repeat(8000) + "<p>".repeat(8000) + "<!--".repeat(8000) +
  '<script type="application/ld+json">'.repeat(2000) +
  "<script>".repeat(4000) + "<img ".repeat(8000) + "x".repeat(50000) +
  "</body></html>";
globalThis.fetch = async () => new Response(evil,
  { status: 200, headers: { "content-type": "text/html" } });
let t0 = Date.now();
let res = await newsGet({ request: new Request(
  "https://gitgit.songsong.win/api/news?article=" +
  encodeURIComponent("https://example.com/evil")) });
let body = await res.json();
const evilMs = Date.now() - t0;
console.log("evilArticle", JSON.stringify({ ms: evilMs, paras: body.paragraphs.length, bytes: evil.length }));
fail("evilArticleFast", evilMs < 800 && body.paragraphs.length === 0);

/* normal article still extracts (JSON-LD + article paras + images) */
const para = "This is a real article paragraph with enough substance to pass the length gate and keep going for a while longer here.";
const normal = `<html><head><meta property="og:image" content="https://example.com/cover-large.jpg">
<script type="application/ld+json">${JSON.stringify({ articleBody: para + "\n\n" + para.replace("real", "second") })}</script></head>
<body><article><p>${para}</p><p>${para.replace("real", "second")}</p>
<img src="https://example.com/photo-large.jpg"></article></body></html>`;
globalThis.fetch = async () => new Response(normal,
  { status: 200, headers: { "content-type": "text/html" } });
res = await newsGet({ request: new Request(
  "https://gitgit.songsong.win/api/news?article=" +
  encodeURIComponent("https://example.com/story")) });
body = await res.json();
console.log("normalArticle", JSON.stringify({ paras: body.paragraphs.length, images: body.images }));
fail("normalArticleExtracts", body.paragraphs.length >= 2 && body.images.length >= 1);

/* news list: all sources fail -> short negative cache, not 30min */
globalThis.fetch = async () => new Response("down", { status: 500 });
res = await newsGet({ request: new Request("https://gitgit.songsong.win/api/news") });
body = await res.json();
console.log("newsListFail", JSON.stringify({ items: body.items.length, cc: res.headers.get("cache-control") }));
fail("newsListNegativeCache", body.items.length === 0 &&
  /s-maxage=300/.test(res.headers.get("cache-control")) &&
  !/s-maxage=1800/.test(res.headers.get("cache-control")));

/* news list success keeps the long cache */
const rss = `<?xml version="1.0"?><rss><channel><item>
<title>A sufficiently long technology headline for the feed</title>
<link>https://example.com/story-one</link>
<description>Summary text for the story that is long enough to keep.</description>
<media:content url="https://example.com/cover-large.jpg"/>
<pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`;
globalThis.fetch = async () => new Response(rss,
  { status: 200, headers: { "content-type": "application/rss+xml" } });
res = await newsGet({ request: new Request("https://gitgit.songsong.win/api/news") });
body = await res.json();
console.log("newsListOk", JSON.stringify({ items: body.items.length, cc: res.headers.get("cache-control") }));
fail("newsListLongCache", body.items.length >= 1 &&
  /s-maxage=1800/.test(res.headers.get("cache-control")));

/* getStarred: Link header bounds paging; partial failure keeps pages */
const starPage = (n, count) => Array.from({ length: count },
  (_, i) => ({ full_name: `o${n}/r${i}`, language: "Go", topics: ["ai"] }));
let starReqs = [];
const stubStarred = (handler) => {
  starReqs = [];
  globalThis.fetch = async (url) => {
    const page = Number(new URL(url).searchParams.get("page"));
    starReqs.push(page);
    return handler(page);
  };
};
const jsonRes = (data, headers = {}) => new Response(JSON.stringify(data),
  { status: 200, headers: { "content-type": "application/json", ...headers } });
stubStarred((p) => p === 1
  ? jsonRes(starPage(1, 100), { link: '<https://api.github.com/user/starred?per_page=100&page=2>; rel="next", <https://api.github.com/user/starred?per_page=100&page=2>; rel="last"' })
  : jsonRes(starPage(2, 50)));
let got = await getStarred({}, { token: "t".repeat(20) });
console.log("starredLink", JSON.stringify({ reqs: starReqs, names: got.names.length, partial: got.partial }));
fail("starredLinkPaging", starReqs.length === 2 && got.names.length === 150 && !got.partial);

stubStarred((p) => p === 1
  ? jsonRes(starPage(1, 100), { link: '<https://api.github.com/user/starred?per_page=100&page=3>; rel="last"' })
  : p === 2 ? jsonRes(starPage(2, 100))
  : new Response("rate", { status: 403 }));
got = await getStarred({}, { token: "t".repeat(20) });
console.log("starredPartial", JSON.stringify({ reqs: starReqs, names: got.names.length, partial: got.partial }));
fail("starredPartialKeepsPages", got.names.length === 200 && got.partial === true);

stubStarred((p) => jsonRes(starPage(p, p === 1 ? 100 : 30)));
got = await getStarred({}, { token: "t".repeat(20) });
console.log("starredNoLink", JSON.stringify({ reqs: starReqs, names: got.names.length }));
fail("starredNoLinkProbesSequentially", starReqs.length === 2 && got.names.length === 130);

stubStarred(() => jsonRes({ message: "not an array" }));
let threw = false;
try { await getStarred({}, { token: "t".repeat(20) }); } catch { threw = true; }
console.log("starredShape", JSON.stringify({ threw }));
fail("starredNonArrayThrows", threw);
globalThis.fetch = realFetch;

/* ---- browser: real pool data, screenshots + behaviour ---- */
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
await new Promise((r) => srv.listen(8874, r));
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
  await pg.route(/raw\.githubusercontent\.com/, (r) => r.request().url().includes("feed.json")
    ? r.fulfill({ contentType: "application/json", body: feedReal })
    : r.fulfill({ status: 404, contentType: "text/plain", body: "404" }));
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\/auth\/me/, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify(counters.meFail
      ? { configured: true, user: { id: 269614376, login: "songoao25", avatar: "https://avatars.githubusercontent.com/u/1?v=4" }, starred: [], starred_ok: false }
      : { configured: true, user: { id: 269614376, login: "songoao25", avatar: "https://avatars.githubusercontent.com/u/1?v=4" }, starred: [], starred_ok: true }) }));
  await pg.route(/\/api\/star/, (r) => { counters.star++; r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true }) }); });
  await pg.route(/\/api\/news/, async (r) => {
    if (counters.delayNews) await new Promise((res2) => setTimeout(res2, 1500));
    r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [], counts: {} }) });
  });
  await pg.route(/\/api\/(following-feed|live-feed|comments)/, (r) => r.fulfill({
    contentType: "application/json", body: JSON.stringify({ items: [], counts: {} }) }));
  await pg.addInitScript(({ theme, lang }) => {
    localStorage.setItem("gitgit:theme", theme);
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", lang.startsWith("zh") ? "zh" : "en");
    Object.defineProperty(navigator, "language", { get: () => lang });
  }, { theme, lang });
  return { pg, errors };
}

async function shot(name, viewport, manualTheme, osScheme, lang = "zh-CN", deep = false) {
  const counters = { star: 0, delayNews: false, meFail: false };
  const ctx = await browser.newContext({ viewport, colorScheme: osScheme });
  const { pg, errors } = await makePage(ctx, manualTheme, lang, counters);
  await pg.goto("http://127.0.0.1:8874/", { waitUntil: "domcontentloaded" });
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

  if (deep) {
    /* v177 settledItem fallback subtracts the prune spacer */
    const settled = await pg.evaluate(() => {
      const feed = document.querySelector("#feed");
      const cards = [...feed.querySelectorAll(".card[data-full]")];
      cards.forEach((c) => c.classList.remove("settled"));
      const spacer = document.createElement("div");
      spacer.className = "feed-spacer";
      spacer.style.height = (5 * feed.clientHeight) + "px";
      feed.prepend(spacer);
      feed.style.scrollSnapType = "none";
      feed.scrollTop = 7 * feed.clientHeight;
      const gotFull = settledItem()?.full_name;
      const wantFull = cards[2]?.dataset.full;
      spacer.remove(); feed.style.scrollSnapType = ""; feed.scrollTop = 0;
      return { gotFull, wantFull };
    });
    console.log(name, "settledSpacer", JSON.stringify(settled));
    if (!settled.gotFull || settled.gotFull !== settled.wantFull) process.exitCode = 1;
    await pg.waitForTimeout(500);

    /* v177 starred echo failure keeps previous echo */
    counters.meFail = true;
    const kept = await pg.evaluate(async () => {
      auth.starred = new Set(["a/b"]);
      await loadAuth();
      return [...auth.starred];
    });
    counters.meFail = false;
    console.log(name, "starredKeptOnFail", JSON.stringify(kept));
    if (kept.length !== 1 || kept[0] !== "a/b") process.exitCode = 1;
    await pg.evaluate(async () => { await loadAuth(); });

    /* v177 in-flight home load must not land in the author feed */
    counters.delayNews = true;
    const authorFulls = await pg.evaluate(() => {
      newsCache = null; newsCacheAt = 0;
      const items = feedPool.items.slice(0, 2);
      profileCtx = { login: items[0].owner, tab: "works", scrollTop: 0, data: {} };
      window.__loadP = loadFeed(true);
      openAuthorFeed(items[0].owner, items, items[0].full_name, "works", false);
      return items.map((i) => i.full_name);
    });
    await pg.waitForTimeout(2600);
    counters.delayNews = false;
    const afterLoad = await pg.evaluate(() => ({
      cards: [...document.querySelectorAll(".card[data-full]")].map((c) => c.dataset.full),
      rendered: rendered.size, hasMore, feedMode,
    }));
    console.log(name, "feedGen", JSON.stringify({ authorFulls, afterLoad }));
    if (JSON.stringify(afterLoad.cards) !== JSON.stringify(authorFulls) ||
        afterLoad.rendered !== 2 || afterLoad.hasMore !== false ||
        afterLoad.feedMode !== "author") process.exitCode = 1;

    /* v177 renderDetail wiring scoped to the sheet, no stacking */
    const topic = await pg.evaluate(async () => {
      const orig = openTopicFeed;
      window.__topicCalls = 0;
      openTopicFeed = () => { window.__topicCalls++; };
      const probe = document.createElement("button");
      probe.dataset.topic = "probe-topic";
      probe.textContent = "probe";
      document.body.appendChild(probe);
      const item = feedPool.items.find((i) => (i.topics || []).length) || feedPool.items[0];
      renderDetail(item);
      renderDetail(item, true);
      probe.click();
      const probeCalls = window.__topicCalls;
      const chip = document.querySelector("#sheetBody [data-topic]");
      if (chip) chip.click();
      const chipCalls = window.__topicCalls - probeCalls;
      probe.remove();
      closeSheet();
      openTopicFeed = orig;
      return { probeCalls, chipCalls, hasChip: !!chip };
    });
    console.log(name, "detailScope", JSON.stringify(topic));
    if (topic.probeCalls !== 0 || (topic.hasChip && topic.chipCalls !== 1)) process.exitCode = 1;
    await pg.waitForTimeout(1500); /* sheet close spring fully settles */
    await pg.screenshot({ path: `screenshots/${name}-author.png` });
  }
  await ctx.close();
}

await shot("v121-phone-zh-dark", { width: 390, height: 844 }, "dark", "light", "zh-CN", true);
await shot("v121-phone-zh-light", { width: 390, height: 844 }, "light", "dark");
await shot("v121-desk-en-light", { width: 1440, height: 900 }, "light", "dark", "en-US");
await browser.close(); srv.close(); console.log("done");

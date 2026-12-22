import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";

/* ---- v178 server unit tests (stubbed fetch, no network) ---- */
const { onRequestGet: newsGet } = await import("./site/functions/api/news.js");
const { onRequestPatch: notifPatch } = await import("./site/functions/api/notifications.js");
const { makeSessionCookie } = await import("./site/functions/_lib/session.js");
const realFetch = globalThis.fetch;
const fail = (label, cond) => { console.log(label, cond ? "OK" : "FAIL"); if (!cond) process.exitCode = 1; };
const env = { GITHUB_CLIENT_SECRET: "test-secret-for-v178-signing-0123456789" };

/* notifications: mark-all must PUT, single thread PATCH */
const cookie = (await makeSessionCookie(env,
  { token: "t".repeat(20), login: "songoao25", avatar: "", uid: 269614376 }))
  .split(";")[0];
let outbound = [];
globalThis.fetch = async (url, init = {}) => {
  outbound.push({ url: String(url), method: init.method || "GET" });
  return new Response(null, { status: 205 });
};
const notifReq = (body) => new Request("https://gitgit.songsong.win/api/notifications", {
  method: "PATCH",
  headers: { "Content-Type": "application/json", Cookie: cookie,
    Origin: "https://gitgit.songsong.win", "Sec-Fetch-Site": "same-origin" },
  body: JSON.stringify(body),
});
let res = await notifPatch({ request: notifReq({}), env });
console.log("notifAll", JSON.stringify({ status: res.status, outbound }));
fail("notifMarkAllPut", res.status === 200 && outbound[0].method === "PUT" &&
  outbound[0].url.endsWith("/notifications"));
outbound = [];
res = await notifPatch({ request: notifReq({ id: 123 }), env });
console.log("notifOne", JSON.stringify({ status: res.status, outbound }));
fail("notifSinglePatch", res.status === 200 && outbound[0].method === "PATCH" &&
  outbound[0].url.endsWith("/notifications/threads/123"));

/* news: list signs items; unsigned/tampered article fetch is 403 */
const rssFor = (host, n) => `<?xml version="1.0"?><rss><channel>${Array.from({ length: n }, (_, i) =>
  `<item><title>A sufficiently long technology headline ${host} ${i}</title>
   <link>https://${host}/story-${i}</link>
   <description>Summary text for the story that is long enough to keep around.</description>
   <pubDate>${new Date().toUTCString()}</pubDate></item>`).join("")}</channel></rss>`;
const para = "This is a real article paragraph with enough substance to pass the length gate and keep going.";
globalThis.fetch = async (url) => {
  const u = String(url);
  if (/story-\d+$/.test(u)) return new Response(
    `<html><body><article><p>${para}</p><p>${para} More here.</p></article></body></html>`,
    { status: 200, headers: { "content-type": "text/html" } });
  return new Response(rssFor(new URL(u).hostname.replace(/[^a-z0-9]/gi, "") + ".example.com", 2),
    { status: 200, headers: { "content-type": "application/rss+xml" } });
};
res = await newsGet({ request: new Request("https://gitgit.songsong.win/api/news"), env });
let body = await res.json();
const signed = body.items[0];
console.log("newsSigned", JSON.stringify({ items: body.items.length,
  sig: /^[0-9a-f]{64}$/.test(signed.sig || ""), exp: signed.exp > 0 }));
fail("newsListSigned", body.items.length >= 1 && /^[0-9a-f]{64}$/.test(signed.sig || ""));
const artUrl = (extra) => `https://gitgit.songsong.win/api/news?article=${encodeURIComponent(signed.url)}${extra}`;
res = await newsGet({ request: new Request(artUrl("")), env });
console.log("newsUnsigned", res.status);
fail("newsUnsigned403", res.status === 403);
res = await newsGet({ request: new Request(
  `https://gitgit.songsong.win/api/news?article=${encodeURIComponent(signed.url + "?x=random")}&exp=${signed.exp}&sig=${signed.sig}`), env });
console.log("newsTampered", res.status);
fail("newsTampered403", res.status === 403);
res = await newsGet({ request: new Request(artUrl(`&exp=${signed.exp}&sig=${signed.sig}`)), env });
body = await res.json();
console.log("newsSignedArticle", JSON.stringify({ status: res.status, paras: body.paragraphs.length }));
fail("newsSignedArticleOk", res.status === 200 && body.paragraphs.length >= 1);

/* news cover fill has a total budget: 48 imageless items whose article
   pages hang must not block the list anywhere near 48s. */
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (/story-\d+$/.test(u)) return new Promise((_, reject) => {
    /* keepalive timer: Node unrefs AbortSignal.timeout, else the
       process exits on unsettled top-level await before it fires */
    const keep = setTimeout(() => reject(new Error("hang")), 15000);
    init.signal?.addEventListener("abort", () => { clearTimeout(keep); reject(new Error("aborted")); });
  });
  return new Response(rssFor(new URL(u).hostname.replace(/[^a-z0-9]/gi, "") + ".example.com", 8),
    { status: 200, headers: { "content-type": "application/rss+xml" } });
};
let t0 = Date.now();
res = await newsGet({ request: new Request("https://gitgit.songsong.win/api/news"), env });
body = await res.json();
const fillMs = Date.now() - t0;
console.log("newsFillBudget", JSON.stringify({ ms: fillMs, items: body.items.length }));
fail("newsFillBudgeted", body.items.length === 48 && fillMs < 7000);
globalThis.fetch = realFetch;

/* ---- browser: real pool data, screenshots + behaviour ---- */
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".json":"application/json", ".png":"image/png", ".svg":"image/svg+xml" };
const srv = http.createServer((req, res2) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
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
await new Promise((r) => srv.listen(8875, r));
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
    body: JSON.stringify({ configured: true,
      user: { id: 269614376, login: "songoao25", avatar: "https://avatars.githubusercontent.com/u/1?v=4" },
      starred: [], starred_ok: true }) }));
  await pg.route(/api\.github\.com\/search/, async (r) => {
    counters.searchReqs++;
    await new Promise((res2) => setTimeout(res2, 1200));
    r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) });
  });
  await pg.route(/\/api\/comments/, async (r) => {
    const repo = new URL(r.request().url()).searchParams.get("repo") || "";
    if (repo === counters.slowRepo) await new Promise((res2) => setTimeout(res2, 1400));
    r.fulfill({ contentType: "application/json", body: JSON.stringify({
      count: repo === counters.slowRepo ? 111 : 222, comments: [] }) });
  });
  await pg.route(/\/api\/(news|following-feed|live-feed)/, (r) => r.fulfill({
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
  const counters = { searchReqs: 0, slowRepo: "" };
  const ctx = await browser.newContext({ viewport, colorScheme: osScheme });
  const { pg, errors } = await makePage(ctx, manualTheme, lang, counters);
  await pg.goto("http://127.0.0.1:8875/", { waitUntil: "domcontentloaded" });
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
    /* v178 comments: slow A must not rewrite B's title */
    const fulls = await pg.evaluate(() => feedPool.items.slice(0, 2).map((i) => i.full_name));
    counters.slowRepo = fulls[0];
    await pg.evaluate(async (f) => {
      const a = feedPool.items.find((i) => i.full_name === f[0]);
      const b = feedPool.items.find((i) => i.full_name === f[1]);
      openComments(a);
      await new Promise((r) => setTimeout(r, 250));
      openComments(b);
    }, fulls);
    await pg.waitForTimeout(2200);
    const title = await pg.evaluate(() => document.querySelector("#commentsTitle")?.textContent || "");
    console.log(name, "commentTitleRace", JSON.stringify({ title }));
    if (!title.includes("222")) process.exitCode = 1;
    await pg.evaluate(() => closeSheet());
    await pg.waitForTimeout(900);

    /* v178 search: clearing stales the in-flight request */
    await pg.evaluate(() => openSearch());
    await pg.waitForSelector("#searchInput");
    await pg.fill("#searchInput", "react");
    await pg.waitForTimeout(700); /* debounce fired, request in flight */
    await pg.fill("#searchInput", "");
    await pg.waitForTimeout(1800);
    const searchState = await pg.evaluate(() => ({
      value: document.querySelector("#searchInput")?.value,
      html: document.querySelector("#searchResults")?.innerHTML.slice(0, 200),
    }));
    console.log(name, "searchClear", JSON.stringify({ counters, searchState }));
    if (searchState.value !== "" || /work-grid|searchRetry/.test(searchState.html || ""))
      process.exitCode = 1;
    await pg.evaluate(() => { showView("home"); });

    /* v178 poster blob URL revoked on final sheet close */
    await pg.evaluate(async () => { await openPosterPreview(feedPool.items[0]); });
    await pg.waitForTimeout(600);
    const posterBefore = await pg.evaluate(() => ({
      urls: posterUrls.size,
      img: !!document.querySelector(".poster-img"),
    }));
    await pg.evaluate(() => { while (sheetOpen) closeSheet(); });
    await pg.waitForTimeout(900);
    const posterAfter = await pg.evaluate(() => posterUrls.size);
    console.log(name, "posterRevoke", JSON.stringify({ posterBefore, posterAfter }));
    if (!posterBefore.img || posterBefore.urls !== 1 || posterAfter !== 0) process.exitCode = 1;
    await pg.screenshot({ path: `screenshots/${name}-deep.png` });
  }
  await ctx.close();
}

await shot("v122-phone-zh-dark", { width: 390, height: 844 }, "dark", "light", "zh-CN", true);
await shot("v122-phone-zh-light", { width: 390, height: 844 }, "light", "dark");
await shot("v122-desk-en-light", { width: 1440, height: 900 }, "light", "dark", "en-US");
await browser.close(); srv.close(); console.log("done");

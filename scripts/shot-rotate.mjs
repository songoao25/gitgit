/* shot-rotate.mjs — THE parameterized rotation script (v218;
   per-version shot-rotate-vNNN.mjs copies are history).
   Usage: node scripts/shot-rotate.mjs [--version 218]
   Targets chosen by version hash from pool items WITH media;
   settled MUST equal target (miss = hard fail, no distinct-card
   fallback). Asserts theme/lang effective, no horizontal
   overflow, desktop geometry, rail avatar clear of cover,
   Comments label fits, tablet-landscape touch >=44, settings
   icon-slot alignment + 9-lang 3-col grid, search tab/clear 44,
   news half-sheet + English action buttons uncropped + sticky.
   Old screenshots for the version are cleaned first; temp-then-
   rename so a failed run never leaves half evidence.
   REAL COVERS ONLY (2026-12-23 user order): external images are
   proxied through node fetch; a shot whose settled cover did not
   actually load (naturalWidth=0) HARD FAILS and writes no image.
   Typographic-fallback screenshots must never be presented. */
import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..");
const verArg = process.argv.indexOf("--version");
const VER = verArg >= 0 ? process.argv[verArg + 1]
  : (fs.readFileSync(path.join(repoRoot, "site/index.html"), "utf8")
      .match(/styles\.css\?v=(\d+)/) || [])[1];
if (!VER) throw new Error("version unknown: pass --version N");
console.log("shot-rotate version:", VER);
/* v217 shot-env repair: playwright-core + headless shell are
   discovered, never hard-coded to another project's tree or a
   pinned browser revision (both vanished and killed v217 shots). */
const pwBases = [
  process.env.HOME + "/workspace/tools/playwright-pkg/package.json",
  repoRoot + "/package.json",
  process.env.HOME + "/workspace/brickindex-mirror/src/package.json",
];
let chromium = null;
for (const base of pwBases) {
  try { ({ chromium } = createRequire(base)("playwright-core")); break; } catch {}
}
if (!chromium) throw new Error("playwright-core not found; npm i playwright-core in ~/workspace/tools/playwright-pkg");
const pwCache = process.env.HOME + "/.cache/ms-playwright";
const shellDir = fs.readdirSync(pwCache).filter((d) => d.startsWith("chromium_headless_shell-")).sort().at(-1);
if (!shellDir) throw new Error("headless shell missing; python -m playwright install chromium-headless-shell");
const exe = ["/chrome-headless-shell-linux64/chrome-headless-shell", "/chrome-linux/headless_shell"]
  .map((s) => pwCache + "/" + shellDir + s).find((p) => fs.existsSync(p));
if (!exe) throw new Error("headless shell binary not found under " + shellDir);
const root = path.join(repoRoot, "site");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((req2, res2) => {
  const p = decodeURIComponent(new URL(req2.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, "index.html");
  res2.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res2);
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
const feedReal = fs.readFileSync(path.join(root, "feed.json"), "utf8");
const feed = JSON.parse(feedReal);
const withMedia = feed.items.filter((i) =>
  (i.media_list || []).some((m) => m.t === "img" && m.u));
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const targets = [];
for (let k = 0; targets.length < 4; k++) {
  const t = withMedia[hash(`v${VER}:${k}`) % withMedia.length];
  if (!targets.includes(t.full_name)) targets.push(t.full_name);
}
console.log("targets:", targets.join(" | "));
const shotDir = path.join(repoRoot, "screenshots");
fs.mkdirSync(shotDir, { recursive: true });
for (const f of fs.readdirSync(shotDir))
  if (f.startsWith(`v${VER}-`) || f.startsWith(`.tmp-v${VER}-`))
    fs.unlinkSync(path.join(shotDir, f)); /* clean this version's old shots */
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const seen = [];
const imgCache = new Map();
function proxyImageFor(target) {
  const item = feed.items.find((i) => i.full_name === target);
  const allowed = new Set((item?.media_list || [])
    .map((m) => m.u).filter((u) => u && u.startsWith("http")));
  return async (route) => {
  const url = route.request().url();
  /* only the settled target's real cover (+avatars) is fetched;
     neighbour preloads 404 fast instead of proxying the pool */
  if (!url.includes(target) && !allowed.has(url)
      && !url.includes("avatars.githubusercontent.com")
      && !url.includes("feed.json"))
    return route.fulfill({ status: 404, body: "404" });
  if (url.includes("feed.json"))
    return route.fulfill({ contentType: "application/json", body: feedReal });
  try {
    if (!imgCache.has(url)) {
      const r = await fetch(url, { redirect: "follow",
        signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(String(r.status));
      imgCache.set(url, { ct: r.headers.get("content-type") || "image/png",
        body: Buffer.from(await r.arrayBuffer()) });
    }
    const hit = imgCache.get(url);
    return route.fulfill({ contentType: hit.ct, body: hit.body });
  } catch { return route.fulfill({ status: 404, body: "404" }); }
}; }
const IMG_RE = /raw\.githubusercontent\.com|avatars\.githubusercontent\.com|opengraph\.githubassets\.com|user-images\.githubusercontent\.com|camo\.githubusercontent\.com|github\.com\/.*\.(png|jpe?g|gif|webp)/;
async function shot(name, viewport, theme, lang, target) {
  const ctx = await browser.newContext({ viewport, colorScheme: theme });
  const pg = await ctx.newPage();
  await pg.route(IMG_RE, proxyImageFor(target));
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => {
    /* v218 ?repo= deep link must land ON the target: serve the
       pool item in GitHub shape so fetchRepoDetail inserts it */
    const u = new URL(r.request().url());
    if (u.pathname === "/api/gh") {
      const p = u.searchParams.get("p") || "";
      const m = p.match(/^\/repos\/(.+)$/);
      const it = m && feed.items.find((i) => i.full_name === m[1]);
      if (it) return r.fulfill({ contentType: "application/json",
        body: JSON.stringify({ full_name: it.full_name, name: it.name,
          owner: { login: it.owner, avatar_url: it.avatar || "" },
          description: it.description || "", stargazers_count: it.stars,
          forks_count: it.forks, topics: it.topics || [],
          language: it.language || "", html_url: it.url,
          default_branch: it.default_branch || "main" }) });
    }
    return r.fulfill({ contentType: "application/json",
      body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) });
  });
  await pg.addInitScript(({ theme, lang }) => {
    localStorage.setItem("gitgit:theme", theme);
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", lang.startsWith("zh") ? "zh" : "en");
    Object.defineProperty(navigator, "language", { get: () => lang });
  }, { theme, lang });
  await pg.goto(`http://127.0.0.1:${port}/?repo=${encodeURIComponent(target)}`,
    { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForSelector(`.card[data-full="${target}"]`,
    { timeout: 15000 }).catch(() => {});
  await pg.evaluate((t) => document
    .querySelector(`.card[data-full="${t}"]`)
    ?.scrollIntoView({ block: "start", behavior: "instant" }), target);
  await pg.waitForFunction((t) =>
    document.querySelector(".card.settled")?.dataset.full === t,
    target, { timeout: 10000 }).catch(() => {});
  /* scroll until settled is the target (miss = hard fail) */
  for (let i = 0; i < 40; i++) {
    const settled = await pg.evaluate(() =>
      document.querySelector(".card.settled")?.dataset.full || "");
    if (settled === target) break; /* v218 miss = fail below */
    await pg.evaluate(() => { const f = document.querySelector("#feed");
      f.scrollTo({ top: f.scrollTop + innerHeight, behavior: "instant" }); });
    await pg.waitForTimeout(450);
  }
  if (viewport.width > viewport.height) await pg.evaluate(() => {
    document.documentElement.style.setProperty("--safe-left", "47px");
    document.documentElement.style.setProperty("--safe-right", "47px");
  });
  await pg.evaluate(() => document.querySelector(".card.settled")
    ?.scrollIntoView({ block: "start", behavior: "instant" }));
  /* real cover must load; carousel may start on intro page, so
     wait for any settled media img with naturalWidth>0 */
  await pg.waitForFunction(() => {
    const img = document.querySelector(".card.settled .media img");
    return img && img.naturalWidth > 0 && img.complete;
  }, null, { timeout: 20000 }).catch(() => {});
  await pg.waitForTimeout(700);
  const info = await pg.evaluate(() => {
    const card = document.querySelector(".card.settled");
    const img = card?.querySelector(".media img");
    return {
      settled: card?.dataset.full || "",
      skeleton: !!card?.classList.contains("skeleton"),
      theme: document.documentElement.dataset.theme || "",
      lang: document.documentElement.lang || "",
      coverLoaded: !!(img && img.naturalWidth > 0),
      ind: (() => { const n = document.querySelector("#channels");
        const i = n?.querySelector(".chip-indicator");
        if (!n || !i) return null;
        const nr = n.getBoundingClientRect(), ir = i.getBoundingClientRect();
        return { h: ir.height, inside: ir.top >= nr.top && ir.bottom <= nr.bottom }; })(),
      tags: [...(card?.querySelectorAll(".topic-chip,.smart-chip") || [])]
        .map((c) => c.textContent.trim()),
      corner: (() => { const m=card?.querySelector(".media,.news-media")?.getBoundingClientRect();
        const tb=document.querySelector("#topbar")?.getBoundingClientRect();
        const cs=m?getComputedStyle(card.querySelector(".media,.news-media")):null;
        return m?{mediaTop:m.top,mediaBottom:m.bottom,mediaLeft:m.left,mediaRight:m.right,
          topbarBottom:tb?tb.bottom:0,radius:cs?cs.borderTopLeftRadius:""}:null; })(),
      overflow: document.documentElement.scrollWidth - innerWidth,
      avatarMedia: (() => { const a = card?.querySelector(".rail-avatar-btn")?.getBoundingClientRect();
        const m = card?.querySelector(".media,.news-media")?.getBoundingClientRect();
        return a && m ? { avatarTop: a.top, mediaBottom: m.bottom,
          overlap: a.top < m.bottom - 1 && a.left < m.right } : null; })(),
      commentsLabel: (() => { const b = card?.querySelector(".act-comment .label");
        return b ? { text: b.textContent.trim(),
          fits: b.scrollWidth <= b.clientWidth + 1 } : null; })(),
      desktop: (() => { const r = card?.getBoundingClientRect();
        return r ? { cardW: r.width, cardLeft: r.left } : null; })(),
      rail: (() => { const btns=[...(card?.querySelectorAll(".rail-btn")||[])];
        return btns.map((b)=>{const br=b.getBoundingClientRect();
          const ic=b.querySelector(".rail-icon svg")?.getBoundingClientRect();
          const lb=b.querySelector(".label")?.getBoundingClientRect();
          return {cls:b.className, cx:br.left+br.width/2,
            iconCx:ic?ic.left+ic.width/2:0, labelCx:lb?lb.left+lb.width/2:0,
            iconBottom:ic?ic.bottom:0, labelTop:lb?lb.top:0,
            top:br.top, height:br.height, label:b.querySelector(".label")?.textContent.trim()};}); })(),
    };
  });
  console.log(name, JSON.stringify(info));
  /* v217 rail geometry contract: label below icon, centers aligned,
     equal heights, monotonic order — substring guards missed this */
  const railBad = viewport.width < 1024 && info.rail.length >= 2 && info.rail.some((r,i,a)=>
    Math.abs(r.iconCx-r.cx)>1 || Math.abs(r.labelCx-r.cx)>1.5 ||
    r.labelTop < r.iconBottom-0.5 || !r.label ||
    (i && (r.top<=a[i-1].top || Math.abs(r.height-a[0].height)>1)));
  const cornerBad = viewport.width < 1024 && (!info.corner ||
    info.corner.mediaTop < info.corner.topbarBottom + 4 ||
    info.corner.mediaBottom - info.corner.mediaTop < 120 || info.corner.mediaBottom > viewport.height - 4 || info.corner.mediaLeft < 8 || info.corner.mediaRight > viewport.width - 8 ||
    parseFloat(info.corner.radius) < 12);
  if (!info.coverLoaded) {
    console.log("COVER NOT LOADED (no typographic shot)", name, info.settled);
    process.exitCode = 1; await ctx.close(); return; }
  if (cornerBad) { console.log("CORNER GEOMETRY FAIL", name, JSON.stringify(info.corner)); process.exitCode=1; await ctx.close(); return; }
  if (railBad) { console.log("RAIL GEOMETRY FAIL", name, JSON.stringify(info.rail)); process.exitCode=1; await ctx.close(); return; }
  const themeOk = info.theme === theme;
  const langOk = lang.startsWith("zh") ? info.lang.startsWith("zh")
    : info.lang.startsWith("en");
  if (!themeOk || !langOk || info.overflow > 1 ||
      info.settled !== target ||
      (info.avatarMedia && viewport.width < 700 && info.avatarMedia.overlap) ||
      (info.commentsLabel && !info.commentsLabel.fits) ||
      (viewport.width >= 1024 && (!info.desktop ||
        info.desktop.cardW > viewport.width - 40))) {
    console.log("GEOMETRY FAIL", name, JSON.stringify(
      { themeOk, langOk, overflow: info.overflow, settled: info.settled,
        target, avatarMedia: info.avatarMedia,
        commentsLabel: info.commentsLabel, desktop: info.desktop }));
    process.exitCode = 1; await ctx.close(); return;
  }
  if (!info.settled || info.skeleton || seen.includes(info.settled)
      || (viewport.width < 1024 && (!info.ind || info.ind.h !== 3 || !info.ind.inside))) {
    console.log("ASSERT FAIL", name); process.exitCode = 1;
    await ctx.close(); return;
  }
  seen.push(info.settled);
  const tmp = path.join(shotDir, `.tmp-${name}.png`);
  const out = path.join(shotDir, `${name}.png`);
  await pg.screenshot({ path: tmp });
  fs.renameSync(tmp, out);
  await ctx.close();
}
await shot(`v${VER}-phone-zh-dark`, { width: 390, height: 844 }, "dark", "zh-CN", targets[0]);
await shot(`v${VER}-phone-zh-light`, { width: 390, height: 844 }, "light", "zh-CN", targets[1]);
await shot(`v${VER}-desk-en-light`, { width: 1440, height: 900 }, "light", "en-US", targets[2]);
await shot(`v${VER}-landscape-zh-dark`, { width: 844, height: 390 }, "dark", "zh-CN", targets[3]);

{ /* v217 README unquoted img + news half-sheet assertions */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage();
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) }));
  await pg.addInitScript(() => {
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", "en");
  });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  const md = await pg.evaluate(() => mdInline(
    'x <img src=.github/readme.gif width=100%> y <img src="a/b.png" width="50%">',
    { full_name: "o/r", default_branch: "main" }));
  console.log("README img sample:", md);
  if (!md.includes("<img") || md.includes("&lt;img") || !md.includes("readme.gif")) {
    console.log("README IMG FAIL"); process.exitCode = 1;
  }
  await pg.evaluate(() => openNewsPost({ kind: "news", full_name: "news:x",
    title: "A very long English headline about developer tools and AI agents shipping this week",
    summary: "Summary text that wraps across several lines on a phone screen for geometry checks.",
    source: "Src", url: "https://example.com/a",
    image: "", article_ok: false }));
  await pg.waitForTimeout(1400);
  const sheet = await pg.evaluate(() => { const el = document.querySelector("#sheet");
    const r = el.getBoundingClientRect();
    return { full: el.classList.contains("full"), top: r.top, h: r.height }; });
  console.log("news sheet:", JSON.stringify(sheet));
  if (sheet.full || sheet.top < 80) { console.log("NEWS SHEET FAIL"); process.exitCode = 1; }
  const newsBtns = await pg.evaluate(() =>
    [...document.querySelectorAll(".news-actions .btn")].map((b) => ({
      text: b.textContent.trim(), fits: b.scrollWidth <= b.clientWidth + 1,
      h: b.getBoundingClientRect().height,
      bottom: b.getBoundingClientRect().bottom })));
  console.log("news buttons:", JSON.stringify(newsBtns));
  if (!newsBtns.length || newsBtns.some((b) => !b.fits || b.h < 44 ||
      b.bottom > 845 || b.bottom < 760)) { /* v221贴底 */
    console.log("NEWS BUTTON GEOMETRY FAIL"); process.exitCode = 1;
  }
  await pg.screenshot({ path: path.join(shotDir, `v${VER}-news-half.png`) });
  await ctx.close();
}

{ /* v218 geometry probes: tablet landscape touch, settings
     alignment + lang grid, search tab/clear */
  const ctx = await browser.newContext(
    { viewport: { width: 1000, height: 700 } });
  const pg = await ctx.newPage();
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) }));
  await pg.route(/\/feed\.json/, (r) => r.fulfill(
    { contentType: "application/json", body: feedReal }));
  await pg.addInitScript(() => {
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", "en");
  });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(500);
  const touch = await pg.evaluate(() => {
    const h = (sel) => { const el = document.querySelector(sel);
      return el ? el.getBoundingClientRect().height : 0; };
    return { railBtn: h(".card.settled .rail-btn") || h(".rail-btn"),
      chip: h("#channels .chip"), overflow:
        document.documentElement.scrollWidth - innerWidth };
  });
  console.log("tablet landscape touch:", JSON.stringify(touch));
  if (touch.railBtn < 44 || touch.chip < 44 || touch.overflow > 1) {
    console.log("TABLET TOUCH FAIL"); process.exitCode = 1;
  }
  await pg.setViewportSize({ width: 390, height: 844 });
  await pg.evaluate(() => openSettings());
  await pg.waitForTimeout(600);
  const settings = await pg.evaluate(() => {
    const rows = [...document.querySelectorAll(
      ".settings-card .settings-row, .settings-card .settings-row-btn")];
    const labelLefts = rows.map((r) => {
      const span = r.querySelector(":scope > span");
      return span ? Math.round(span.getBoundingClientRect().left) : null;
    }).filter((v) => v !== null);
    const rowDetail = rows.map((r) => {
      const span = r.querySelector(":scope > span");
      return r.className + "|" + (span ? Math.round(
        span.getBoundingClientRect().left) : "-") + "|" +
        r.textContent.trim().slice(0, 18) + "|before=" +
        getComputedStyle(r, "::before").width + "|padL=" +
        getComputedStyle(r).paddingLeft + "|disp=" +
        getComputedStyle(r).display + "|gap=" +
        getComputedStyle(r).gap + "|rowL=" +
        Math.round(r.getBoundingClientRect().left) + "|kids=" +
        [...r.children].map((c) => c.tagName + ":" +
          Math.round(c.getBoundingClientRect().left) + "x" +
          Math.round(c.getBoundingClientRect().width)).join(",");
    });
    const grid = document.querySelector(".segmented.lang-grid");
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns
      .split(" ").length : 0;
    const langBtns = grid ? [...grid.querySelectorAll("button")] : [];
    return { labelLefts: [...new Set(labelLefts)], rowDetail, cols,
      langCount: langBtns.length,
      langMinH: langBtns.length ? Math.min(...langBtns.map(
        (b) => b.getBoundingClientRect().height)) : 0 };
  });
  console.log("settings geometry:", JSON.stringify(settings));
  if (settings.cols !== 3 || settings.langCount !== 9 ||
      settings.langMinH < 44 || settings.labelLefts.length > 1) {
    console.log("SETTINGS GEOMETRY FAIL"); process.exitCode = 1;
  }
  await pg.evaluate(() => openSearch());
  await pg.waitForTimeout(400);
  await pg.fill("#searchInput", "vue");
  await pg.waitForTimeout(200);
  const search = await pg.evaluate(() => {
    const tab = document.querySelector(".search-tabs button");
    const clr = document.querySelector("#searchClear");
    const cr = clr?.getBoundingClientRect();
    return { tabH: tab?.getBoundingClientRect().height || 0,
      clearVisible: !!clr && !clr.hidden,
      clearW: cr?.width || 0, clearH: cr?.height || 0 };
  });
  console.log("search geometry:", JSON.stringify(search));
  if (search.tabH < 44 || !search.clearVisible ||
      search.clearW < 44 || search.clearH < 44) {
    console.log("SEARCH GEOMETRY FAIL"); process.exitCode = 1;
  }
  await ctx.close();
}
{ /* v228 Android 360px: topbar chips fit, rail clears toolbar */
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, colorScheme: "light" });
  const pg = await ctx.newPage();
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) }));
  await pg.route(/\/feed\.json/, (r) => r.fulfill(
    { contentType: "application/json", body: feedReal }));
  await pg.addInitScript(() => {
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", "zh");
    localStorage.setItem("gitgit:theme", "light");
  });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(600);
  const g = await pg.evaluate(() => {
    const chips = [...document.querySelectorAll("#channels .chip")].map((c) => {
      const r = c.getBoundingClientRect();
      return { t: c.textContent.trim(), left: r.left, right: r.right,
        fits: c.scrollWidth <= c.clientWidth + 1 };
    });
    const auth = document.querySelector("#authBtn").getBoundingClientRect();
    const rail = document.querySelector(".card.settled .rail-actions")
      || document.querySelector(".rail-actions");
    const rr = rail?.getBoundingClientRect();
    return { chips, authLeft: auth.left,
      railBottomGap: rr ? innerHeight - rr.bottom : -1,
      alert: plainMdText("[!TIP] hello world this is a summary"),
      overflow: document.documentElement.scrollWidth - innerWidth };
  });
  console.log("v228 android geometry:", JSON.stringify(g));
  if (g.chips.length < 10 || g.chips.slice(0,3).some((c) => !c.fits ||
      c.right > g.authLeft - 2 || c.left < 0) ||
      g.railBottomGap < 20 || g.alert.includes("[!") || g.overflow > 1) {
    console.log("V228 ANDROID GEOMETRY FAIL"); process.exitCode = 1;
  }
  await ctx.close();
}
{ /* v230 narrow geometry: tall narrow panes (user screenshot)
     content group centred (no bottom void), News chip visible,
     data-card language never wraps mid-word */
  for (const [w,h] of [[390,844],[560,950],[640,1000],[820,1180]]) {
    const ctx = await browser.newContext({ viewport:{width:w,height:h}, colorScheme:"dark" });
    const pg = await ctx.newPage();
    await pg.route(/\/api\//, (r) => r.fulfill({ contentType:"application/json",
      body: JSON.stringify({ configured:true, user:null, items:[], comments:[], count:0 }) }));
    await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType:"application/json", body: feedReal }));
    await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen","true");
      localStorage.setItem("gitgit:langPref","en"); localStorage.setItem("gitgit:theme","dark"); });
    await pg.goto(`http://127.0.0.1:${port}/?repo=firecrawl%2Ffirecrawl`, { waitUntil:"domcontentloaded" });
    await pg.waitForSelector(".card[data-full]", { timeout:20000 }).catch(()=>{});
    await pg.waitForTimeout(800);
    const g = await pg.evaluate(() => {
      const card = document.querySelector(".card.settled") || document.querySelector(".card[data-full]");
      const media = card?.querySelector(".media")?.getBoundingClientRect();
      const info = card?.querySelector(".card-info")?.getBoundingClientRect();
      const chips = [...document.querySelectorAll("#channels .chip")].map(c=>{const r=c.getBoundingClientRect();
        return {t:c.textContent.trim(),left:r.left,right:r.right};});
      const auth = document.querySelector("#authBtn")?.getBoundingClientRect();
      const stat = card?.querySelector(".info-stat-text b");
      return { chips, authL: auth?auth.left:0,
        topGap: media?media.top:0, bottomGap: info?innerHeight-info.bottom:999,
        statWs: stat?getComputedStyle(stat).whiteSpace:"nowrap",
        statFits: stat?stat.scrollWidth<=stat.clientWidth+2:true,
        overflow: document.documentElement.scrollWidth-innerWidth };
    });
    console.log("v230 narrow", w+"x"+h, JSON.stringify(g));
    const desk = w>=1024;
    if (g.chips.length<10 || g.chips.slice(0,3).some(c=>c.left<0||c.right>w+1||(!desk&&c.right>g.authL-2)) ||
        g.bottomGap>235 || Math.abs(g.bottomGap-g.topGap)>90 ||
        g.statWs!=="nowrap" || !g.statFits || g.overflow>1) {
      console.log("V230 NARROW GEOMETRY FAIL", w, h); process.exitCode=1;
    }
    if (w===640) await pg.screenshot({ path: path.join(shotDir, `v${VER}-narrow-en-dark.png`) });
    await ctx.close();
  }
}
await browser.close(); srv.close();
console.log("distinct cards:", seen.join(" | "));
if (seen.length !== 4) process.exitCode = 1;

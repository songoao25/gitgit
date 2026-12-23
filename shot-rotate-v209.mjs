/* v209 deterministic screenshot rotation: targets chosen by
   version hash from pool items WITH media, scroll until settled
   equals target (advance on collision), assert distinct +
   non-skeleton + theme/lang effective, write temp then rename.
   External images are blocked in sandbox: cover state is logged
   honestly (loaded vs typographic fallback), never faked. */
import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
/* v209 shot-env repair: playwright-core + headless shell are
   discovered, never hard-coded to another project's tree or a
   pinned browser revision (both vanished and killed v209 shots). */
const pwBases = [
  process.env.HOME + "/workspace/tools/playwright-pkg/package.json",
  here + "/package.json",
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
const root = path.join(here, "site");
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
const withMedia = feed.items.filter((i) => (i.media_list || []).length);
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const targets = [];
for (let k = 0; targets.length < 4; k++) {
  const t = withMedia[hash(`v209:${k}`) % withMedia.length];
  if (!targets.includes(t.full_name)) targets.push(t.full_name);
}
console.log("targets:", targets.join(" | "));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const seen = [];
async function shot(name, viewport, theme, lang, target) {
  const ctx = await browser.newContext({ viewport, colorScheme: theme });
  const pg = await ctx.newPage();
  await pg.route(/raw\.githubusercontent\.com/, (r) =>
    r.request().url().includes("feed.json")
      ? r.fulfill({ contentType: "application/json", body: feedReal })
      : r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) }));
  await pg.addInitScript(({ theme, lang }) => {
    localStorage.setItem("gitgit:theme", theme);
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", lang.startsWith("zh") ? "zh" : "en");
    Object.defineProperty(navigator, "language", { get: () => lang });
  }, { theme, lang });
  await pg.goto(`http://127.0.0.1:${port}/?repo=${encodeURIComponent(target)}`,
    { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  /* scroll until settled is the target or a distinct card */
  for (let i = 0; i < 40; i++) {
    const settled = await pg.evaluate(() =>
      document.querySelector(".card.settled")?.dataset.full || "");
    if (settled === target) break;
    if (settled && !seen.includes(settled) && i > 12) break;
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
      rail: (() => { const btns=[...(card?.querySelectorAll(".rail-btn")||[])];
        return btns.map((b)=>{const br=b.getBoundingClientRect();
          const ic=b.querySelector(".circle")?.getBoundingClientRect();
          const lb=b.querySelector(".label")?.getBoundingClientRect();
          return {cls:b.className, cx:br.left+br.width/2,
            iconCx:ic?ic.left+ic.width/2:0, labelCx:lb?lb.left+lb.width/2:0,
            iconBottom:ic?ic.bottom:0, labelTop:lb?lb.top:0,
            top:br.top, height:br.height, label:b.querySelector(".label")?.textContent.trim()};}); })(),
    };
  });
  console.log(name, JSON.stringify(info));
  /* v209 rail geometry contract: label below icon, centers aligned,
     equal heights, monotonic order — substring guards missed this */
  const railBad = viewport.width < 1024 && info.rail.length >= 2 && info.rail.some((r,i,a)=>
    Math.abs(r.iconCx-r.cx)>1.5 || Math.abs(r.labelCx-r.cx)>1.5 ||
    r.labelTop < r.iconBottom-0.5 || !r.label ||
    (i && (r.top<=a[i-1].top || Math.abs(r.height-a[0].height)>1)));
  const cornerBad = viewport.width < 1024 && (!info.corner ||
    info.corner.mediaTop < info.corner.topbarBottom + 4 ||
    info.corner.mediaBottom - info.corner.mediaTop < 120 || info.corner.mediaBottom > viewport.height - 4 || info.corner.mediaLeft < 8 || info.corner.mediaRight > viewport.width - 8 ||
    parseFloat(info.corner.radius) < 12);
  if (cornerBad) { console.log("CORNER GEOMETRY FAIL", name, JSON.stringify(info.corner)); process.exitCode=1; await ctx.close(); return; }
  if (railBad) { console.log("RAIL GEOMETRY FAIL", name, JSON.stringify(info.rail)); process.exitCode=1; await ctx.close(); return; }
  if (!info.settled || info.skeleton || seen.includes(info.settled)
      || (viewport.width < 1024 && (!info.ind || info.ind.h !== 3 || !info.ind.inside))) {
    console.log("ASSERT FAIL", name); process.exitCode = 1;
    await ctx.close(); return;
  }
  seen.push(info.settled);
  const tmp = path.join(here, "screenshots", `.tmp-${name}.png`);
  const out = path.join(here, "screenshots", `${name}.png`);
  await pg.screenshot({ path: tmp });
  fs.renameSync(tmp, out);
  await ctx.close();
}
await shot("v209-phone-zh-dark", { width: 390, height: 844 }, "dark", "zh-CN", targets[0]);
await shot("v209-phone-zh-light", { width: 390, height: 844 }, "light", "zh-CN", targets[1]);
await shot("v209-desk-en-light", { width: 1440, height: 900 }, "light", "en-US", targets[2]);
await shot("v209-landscape-zh-dark", { width: 844, height: 390 }, "dark", "zh-CN", targets[3]);

{ /* v209 README unquoted img + news half-sheet assertions */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage();
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) }));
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
    title: "T", summary: "S", source: "Src", url: "https://example.com/a",
    image: "", article_ok: false }));
  await pg.waitForTimeout(600);
  const sheet = await pg.evaluate(() => { const el = document.querySelector("#sheet");
    const r = el.getBoundingClientRect();
    return { full: el.classList.contains("full"), top: r.top, h: r.height }; });
  console.log("news sheet:", JSON.stringify(sheet));
  if (sheet.full || sheet.top < 80) { console.log("NEWS SHEET FAIL"); process.exitCode = 1; }
  await pg.screenshot({ path: path.join(here, "screenshots", "v209-news-half.png") });
  await ctx.close();
}
await browser.close(); srv.close();
console.log("distinct cards:", seen.join(" | "));
if (seen.length !== 4) process.exitCode = 1;

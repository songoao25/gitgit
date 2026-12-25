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
/* v308 cover-fetch system: ONE cached, in-flight-deduped fetcher
   for preflight + image proxy + /api/media fixture. The old gate
   downloaded the cover in preflight, threw the bytes away, then
   re-fetched it in the proxy while --slide-img and the <img>
   raced duplicate downloads of the same multi-MB file over the
   sandbox tunnel — and only waited 20s for a proxy whose own
   retry budget was 3x20s. All four faces went COVER NOT LOADED
   (naturalWidth=0) on a slow-network run while /api/media was
   200 online: gate waiting, not a product regression. */
const imgCache = new Map(), imgInflight = new Map(), imgFailAt = new Map();
async function fetchImage(url, attempts = 3) {
  if (imgCache.has(url)) return imgCache.get(url);
  if (imgInflight.has(url)) return imgInflight.get(url);
  /* a URL that just exhausted its retries fails fast on the
     product's next degrade stage (/api/media fixture is the same
     node fetch here) instead of burning another 3x20s */
  if (Date.now() - (imgFailAt.get(url) || 0) < 60000)
    throw new Error("recent cover fetch failure");
  const p = (async () => {
    let lastErr = null;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const r = await fetch(url, { redirect: "follow",
          signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error(String(r.status));
        const hit = { ct: r.headers.get("content-type") || "image/png",
          body: Buffer.from(await r.arrayBuffer()) };
        imgCache.set(url, hit);
        return hit;
      } catch (e) {
        lastErr = e;
        if (attempt + 1 < attempts)
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
    imgFailAt.set(url, Date.now());
    throw lastErr || new Error("cover fetch");
  })();
  imgInflight.set(url, p);
  try { return await p; } finally { imgInflight.delete(url); }
}
/* cover preflight: a dead cover URL rotates to the next hash
   candidate instead of failing the whole gate (v232 JavaGuide).
   v308: the proven bytes stay in imgCache, so the shot serves
   the exact cover preflight verified — no second tunnel trip. */
for (let i = 0; i < targets.length; i++) {
  for (let k = 0; k < 40; k++) {
    const it = feed.items.find((x) => x.full_name === targets[i]);
    /* v266: preflight the media that actually renders FIRST
       (a demo GIF can lead the carousel while a later img is
       small — PaddleOCR gif never settled, gate hard-failed) */
    const url = (it?.media_list || []).find((m) => (m.t === "img" || m.t === "gif") && m.u)?.u;
    let ok = false;
    try { const hit = await fetchImage(url, 1);
      /* v256 9.5MB GIF never settles in gate; measure the body */
      ok = hit.ct.startsWith("image") && hit.body.length < 6_000_000;
      if (!ok) { imgCache.delete(url); imgFailAt.set(url, Date.now()); }
    } catch {}
    if (ok) break;
    const cand = withMedia[hash(`v${VER}:alt${i}:${k}`) % withMedia.length].full_name;
    if (!targets.includes(cand)) targets[i] = cand;
  }
}
console.log("targets:", targets.join(" | "));
const shotDir = path.join(repoRoot, "screenshots");
fs.mkdirSync(shotDir, { recursive: true });
/* v293: clean ONLY this script's own outputs. The old
   startsWith(`v${VER}-`) sweep deleted every other team's
   registered v293 evidence shots, then guards failed on the
   missing FILES — a self-inflicted deploy block. */
const OWN_SHOTS = ["phone-zh-dark", "phone-zh-light", "desk-en-light",
  "landscape-zh-dark", "news-half", "narrow-en-dark", "detail"]
  .map((n) => `v${VER}-${n}.png`);
for (const f of fs.readdirSync(shotDir))
  if (OWN_SHOTS.includes(f) || f.startsWith(`.tmp-v${VER}-`))
    fs.unlinkSync(path.join(shotDir, f));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const seen = [];
function proxyImageFor(target) {
  const item = feed.items.find((i) => i.full_name === target);
  const allowed = new Set((item?.media_list || [])
    .map((m) => m.u).filter((u) => u && u.startsWith("http")));
  return async (route) => {
  const url = route.request().url();
  /* only the settled target's real cover (+avatars) is fetched;
     neighbour preloads 404 fast instead of proxying the pool */
  if (/raw\.githubusercontent\.com\/.*\/README(\.[a-z-]+)?($|\?)/i.test(url)) /* v266: /README/ in an image path is not a README file (PaddleOCR gif) */
    return route.fulfill({ contentType: "text/plain",
      body: "# Project\n\nA useful open source project that helps developers work faster every day.\n\n## Features\n\nFast local search, offline reading and a clean interface for everyone.\n\n## Usage\n\nOpen the app, pick a project and start reading right away.\n" });
  if (!url.includes(target) && !allowed.has(url)
      && !url.includes("avatars.githubusercontent.com")
      && !url.includes("feed.json"))
    return route.fulfill({ status: 404, body: "404" });
  if (url.includes("feed.json"))
    return route.fulfill({ contentType: "application/json", body: feedReal });
  try {
    /* v293 cover fetch retry + v308 cache/dedupe (fetchImage) */
    const hit = await fetchImage(url);
    return route.fulfill({ contentType: hit.ct, body: hit.body });
  } catch { return route.fulfill({ status: 404, body: "404" }); }
}; }
const IMG_RE = /raw\.githubusercontent\.com|avatars\.githubusercontent\.com|opengraph\.githubassets\.com|user-images\.githubusercontent\.com|camo\.githubusercontent\.com|github\.com\/.*\.(png|jpe?g|gif|webp)/;
async function shot(name, viewport, theme, lang, target) {
  const ctx = await browser.newContext({ viewport, colorScheme: theme });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1", proxyImageFor(target)); /* v232 any cover host proxied */
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, async (r) => {
    /* v218 ?repo= deep link must land ON the target: serve the
       pool item in GitHub shape so fetchRepoDetail inserts it */
    const u = new URL(r.request().url());
    /* v256 JSON leak root: /api/media README proxy must serve
       markdown, never the catch-all API JSON (app now rejects it
       too, but the gate fixture must model the real route) */
    if (u.pathname === "/api/media") {
      const target2 = decodeURIComponent(u.searchParams.get("u") || "");
      if (/\/README(\.[a-z-]+)?($|\?)/i.test(target2)) /* v266 same */ return r.fulfill({ contentType: "text/plain",
        body: "# Project\n\nA useful open source project that helps developers work faster every day.\n\n## Features\n\nFast local search, offline reading and a clean interface for everyone.\n\n## Usage\n\nOpen the app, pick a project and start reading right away.\n" });
      try { const hit = await fetchImage(target2);
        return r.fulfill({ contentType: hit.ct, body: hit.body });
      } catch { return r.fulfill({ status: 404, body: "404" }); }
    }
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
    localStorage.setItem("gitgit:guideSeen", "true"); localStorage.setItem("gitgit:qrGuideSeenUids", "[1]");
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
     wait for any settled media img with naturalWidth>0.
     v293: lazy imgs on offscreen carousel slides never load in
     headless until scrolled to — visit the first img slide,
     wait for the real bytes, then return to the info slide
     the geometry probes measure. */
  await pg.evaluate(() => {
    const track = document.querySelector(".card.settled .carousel");
    const imgSlide = track?.querySelector(".slide img")?.closest(".slide");
    if (track && imgSlide)
      track.scrollTo({ left: imgSlide.offsetLeft, behavior: "instant" });
    /* v308: lazy slides past the first may never trigger in
       headless, so the one preflight-proven cover could sit
       unrequested while a hung first slide ate the whole wait.
       Eager-load the settled card's real media (assertion
       unchanged: some img must still decode, naturalWidth>0). */
    document.querySelectorAll(".card.settled .media img")
      .forEach((img) => { img.loading = "eager"; });
  });
  /* v308 pending-aware wait: the proxy retry budget is 3x20s, so
     a 20s cover wait failed slow-but-alive covers. Wait up to
     75s while any started img is still pending; bail early only
     when every started img finished broken (product degrade
     stages swap src synchronously on error, so a settled
     all-broken state after a grace beat is truly dead). */
  {
    const deadline = Date.now() + 75000, t0 = Date.now();
    for (;;) {
      const st = await pg.evaluate(() => {
        const imgs = [...document.querySelectorAll(".card.settled .media img")];
        return { loaded: imgs.some((i) => i.naturalWidth > 0 && i.complete),
          pending: imgs.some((i) => i.currentSrc && !i.complete),
          started: imgs.some((i) => i.currentSrc), total: imgs.length };
      }).catch(() => ({ loaded: false, pending: true, started: false, total: 0 }));
      if (st.loaded) break;
      if (!st.pending && Date.now() - t0 > 4000) break;
      if (Date.now() > deadline) break;
      await pg.waitForTimeout(500);
    }
  }
  await pg.evaluate(() => {
    const track = document.querySelector(".card.settled .carousel");
    const infoSlide = track?.querySelector(".info-slide")?.closest(".slide");
    if (track && infoSlide)
      track.scrollTo({ left: infoSlide.offsetLeft, behavior: "instant" });
  });
  await pg.waitForTimeout(700);
  /* v256 relevance: never measure/shoot mid-carousel-transition —
     snap track to nearest slide and let slide-on settle first */
  await pg.evaluate(() => { try { clearTimeout(carouselTimer); } catch {} });
  await pg.waitForFunction(() => { const t = document.querySelector(".card.settled .carousel");
    if (!t || t.children.length < 2) return true;
    const idx = Math.round(t.scrollLeft / Math.max(1, t.clientWidth));
    return Math.abs(t.scrollLeft - idx * t.clientWidth) < 3
      && t.children[idx]?.classList.contains("slide-on"); },
    null, { timeout: 10000 }).catch(async () => {
      await pg.evaluate(() => { const t = document.querySelector(".card.settled .carousel");
        if (t) t.scrollTo({ left: Math.round(t.scrollLeft / Math.max(1, t.clientWidth)) * t.clientWidth, behavior: "instant" }); });
      await pg.waitForTimeout(400);
    });
  const info = await pg.evaluate(() => {
    const card = document.querySelector(".card.settled");
    return {
      settled: card?.dataset.full || "",
      skeleton: !!card?.classList.contains("skeleton"),
      theme: document.documentElement.dataset.theme || "",
      lang: document.documentElement.lang || "",
      /* v293 any real media img loaded (first slide may be a
         dead gif while a later real shot loaded — the contract
         above always said "any", the probe read only first) */
      coverLoaded: [...(card?.querySelectorAll(".media img") || [])]
        .some((img) => img.naturalWidth > 0),
      /* v308 per-img evidence so a red face says WHY (hung vs
         404 vs never-started), not just naturalWidth=0 */
      coverImgs: [...(card?.querySelectorAll(".media img") || [])]
        .map((img) => ({ src: (img.currentSrc || img.src || "").slice(0, 110),
          nw: img.naturalWidth, complete: img.complete,
          stage: img.dataset.mirrored ? "mirror"
            : img.dataset.proxied ? "proxy" : "direct" })),
      ind: (() => { const n = document.querySelector("#channels");
        const i = n?.querySelector(".chip-indicator");
        if (!n || !i) return null;
        const nr = n.getBoundingClientRect(), ir = i.getBoundingClientRect();
        return { h: ir.height, inside: ir.top >= nr.top && ir.bottom <= nr.bottom, clearBottom: nr.bottom - ir.bottom }; })(),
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
      v232: (() => { const rail=card?.querySelector(".rail-actions")?.getBoundingClientRect();
        const av=card?.querySelector(".rail-avatar-btn")?.getBoundingClientRect();
        const plus=card?.querySelector(".rail-plus")?.getBoundingClientRect();
        const star=card?.querySelector(".act-star .rail-icon svg")?.getBoundingClientRect();
        const media=card?.querySelector(".media,.news-media")?.getBoundingClientRect();
        const info2=card?.querySelector(".card-info")?.getBoundingClientRect();
        return { railRightGap: rail?innerWidth-rail.right:-1,
          avatarStarGap: av&&star?star.top-(plus?plus.bottom:av.bottom):-1,
          topGap: media?media.top:0, bottomGap: info2?innerHeight-info2.bottom:999 }; })(),
      /* v250 re-audit: carousel neighbour peek (dark white edge)
         + smart-cover content fill span */
      v250: (() => { const media=card?.querySelector(".media");
        const track=card?.querySelector(".carousel");
        const mr=media?.getBoundingClientRect();
        let peek=0, fill=0;
        if (track && mr) { const idx=Math.round(track.scrollLeft/Math.max(1,track.clientWidth));
          const cur=track.children[idx];
          const covered=cur?.classList.contains("slide-on");
          [...track.querySelectorAll(".slide")].forEach((s,i)=>{ if(i===idx) return;
            const r=s.getBoundingClientRect();
            const overlap=Math.min(r.right,mr.right)-Math.max(r.left,mr.left);
            /* 2px overhang covered by current slide-on is not visible peek */
            peek=Math.max(peek, covered ? Math.max(0, overlap-2) : overlap); }); }
        const infoSlide=card?.querySelector(".info-slide");
        let maxGap=0, coverage=0;
        if (infoSlide) { const sr=infoSlide.getBoundingClientRect();
          const kids=[...infoSlide.children].map(k=>k.getBoundingClientRect())
            .filter(r=>r.height>0).sort((a,b)=>a.top-b.top);
          if (kids.length && sr.height>0) {
            fill=(Math.max(...kids.map(r=>r.bottom))-Math.min(...kids.map(r=>r.top)))/sr.height;
            /* v265 density, not span: space-between made span
               pass while the middle was empty (book-to-skill) */
            for (let i=1;i<kids.length;i++)
              maxGap=Math.max(maxGap, kids[i].top-kids[i-1].bottom);
            coverage=kids.reduce((s,r)=>s+r.height,0)/sr.height;
          } }
        return { peek: Math.round(peek*10)/10, fill: Math.round(fill*100)/100,
          maxGap: Math.round(maxGap), coverage: Math.round(coverage*100)/100,
          hasInfo: !!infoSlide }; })(),
      /* v251 unknown star/follow must paint fully opaque (real-device:
         dimmed star + transparent follow read as broken) */
      v251: (() => { const els=[card?.querySelector(".act-star"),
          card?.querySelector(".rail-plus")].filter(Boolean);
        return els.map((el)=>{ el.classList.add("unknown");
          const o=parseFloat(getComputedStyle(el).opacity);
          el.classList.remove("unknown"); return o; }); })(),
      /* v255 smart-card text overflow audit: every text node on
         every smart slide of the settled card must fit its box
         (scrollWidth<=clientWidth) and stay inside the slide;
         plus the exact real-device fixture "Jupyter Notebook"
         swapped into the language stat and measured, restored. */
      v255: (() => { const bad=[];
        const slides=[...(card?.querySelectorAll(".info-slide,.slide-fallback")||[])];
        const scan=(root,tag)=>{ root.querySelectorAll("b,p,span,code,small").forEach((el)=>{
          if(!el.textContent.trim()||el.children.length) return;
          const rg=document.createRange(); rg.selectNodeContents(el);
          const tw=rg.getBoundingClientRect().width;
          /* topic-chip ::after touch expansion inflates scrollWidth
             by design; text range is the overflow truth */
          if(tw>el.clientWidth+1) bad.push(tag+":"+el.className+":"+el.textContent.trim().slice(0,24)+":"+Math.round(tw)+">"+el.clientWidth); }); };
        slides.forEach((s)=>scan(s,"real"));
        const lang=card?.querySelector(".info-stat-text b");
        let fixture=null;
        if(lang){ const orig=lang.textContent; lang.textContent="Jupyter Notebook";
          const grid=lang.closest(".info-stat-grid")?.getBoundingClientRect();
          const r=lang.getBoundingClientRect();
          fixture={scrollW:lang.scrollWidth,clientW:lang.clientWidth,
            insideGrid:grid?r.right<=grid.right+1:null,
            font:parseFloat(getComputedStyle(lang).fontSize)};
          if(lang.scrollWidth>lang.clientWidth+1||fixture.insideGrid===false)
            bad.push("fixture:Jupyter Notebook:"+lang.scrollWidth+">"+lang.clientWidth);
          lang.textContent=orig; }
        return { bad, fixture, slides:slides.length }; })(),
      /* v252 topbar blur both themes + install cmd full/copy;
         v270: blur lives on the extended ::before mask layer and
         must survive feed-scrolling (the old probe read the bar
         itself, which passed while users saw nothing) */
      v252: (() => { const tb=document.querySelector("#topbar");
        document.body.classList.add("feed-scrolling");
        const cs=tb?getComputedStyle(tb,"::before"):null;
        const blur=cs?(cs.backdropFilter||cs.webkitBackdropFilter||""):"";
        const maskH=cs?parseFloat(cs.height):0;
        document.body.classList.remove("feed-scrolling");
        const cmd=card?.querySelector("[data-install-cmd]");
        return { blur, maskH, barH: tb?tb.getBoundingClientRect().height:0,
          cmdWrap: cmd?getComputedStyle(cmd).whiteSpace:null,
          cmdCopy: !!card?.querySelector("[data-copy-install]"),
          hasCmd: !!cmd }; })(),
      /* v256 one smart type system + plate size + relevance:
         hook/number/language/fallback display sizes equal, stage
         aspect 1.5, no JSON text anywhere, screenshot surface
         text matches its caption contract (theme/lang/title) */
      v256: (() => { const fs = (el) => el ? parseFloat(getComputedStyle(el).fontSize) : null;
        const media = card?.querySelector(".media,.news-media")?.getBoundingClientRect();
        const info2 = card?.querySelector(".card-info")?.getBoundingClientRect();
        const text = document.body.innerText || "";
        return { hook: fs(card?.querySelector(".smart-does")),
          num: null, /* v265 one plate, no display stat grid */
          langFs: fs(card?.querySelector(".info-stat-text b")),
          fb: fs(card?.querySelector(".slide-fallback .fb-name")),
          aspect: media ? Math.round(media.width / media.height * 100) / 100 : null,
          topGap: media ? Math.round(media.top) : null, /* v257 top dead space */
          bottomGap: info2 ? Math.round(innerHeight - info2.bottom) : null,
          jsonLeak: /\{\s*"configured"\s*:|\{\s*"(items|comments|count)"\s*:/.test(text),
          title: card?.querySelector(".repo-title")?.textContent.trim() || "",
          settledText: card?.innerText?.slice(0, 80) || "" }; })(),
      /* v259 readability floors: reading type measured, not logged.
         Hook/summary/smart display/label/meta hard floors; no
         visible text on the settled card below 12.5px. */
      v259: (() => { const fs=(el)=>el?parseFloat(getComputedStyle(el).fontSize):null;
        let min=99,minEl="";
        card?.querySelectorAll("b,p,span,small,code,button").forEach((el)=>{
          if(!el.textContent.trim()||el.children.length) return;
          const r=el.getBoundingClientRect(); if(r.width<2||r.height<2) return;
          const f=parseFloat(getComputedStyle(el).fontSize);
          if(f<min){min=f;minEl=el.className+":"+el.textContent.trim().slice(0,16);} });
        return { hook:fs(card?.querySelector(".card .hook,.hook")),
          summary:fs(card?.querySelector(".card-summary")),
          display:fs(card?.querySelector(".smart-does,.slide-fallback .fb-name")),
          label:fs(card?.querySelector(".info-label")),
          meta:fs(card?.querySelector(".info-meta-row")),
          min:min===99?null:min,minEl }; })(),
      /* v261 bottom-clip gate: EVERY info row (author/title/
         hook/summary/stats/tags) fully inside the viewport —
         Stirling real-device stats half-cut, tags off-screen,
         gate only measured 390x844 where it happened to fit */
      v261: (() => { const bad=[];
        card?.querySelectorAll(".card-info > *").forEach((el)=>{
          const r=el.getBoundingClientRect();
          if(r.height>0 && r.bottom>innerHeight-2)
            bad.push(el.className+":"+Math.round(r.bottom)+">"+innerHeight); });
        const rail=card?.querySelector(".rail-actions")?.getBoundingClientRect();
        if(rail && rail.bottom>innerHeight+2) bad.push("rail:"+Math.round(rail.bottom));
        return { bad }; })(),
    };
  });
  console.log(name, JSON.stringify(info));
  /* v217 rail geometry contract: label below icon, centers aligned,
     equal heights, monotonic order — substring guards missed this */
  const railBad = viewport.width < 1024 && info.rail.length >= 2 && info.rail.some((r,i,a)=>
    Math.abs(r.iconCx-r.cx)>1 || Math.abs(r.labelCx-r.cx)>1.5 ||
    r.labelTop < r.iconBottom-0.5 || !r.label ||
    (i && (r.top<=a[i-1].top || Math.abs(r.height-a[0].height)>1)));
  /* v245 matrix: media radius asserted at EVERY size incl desktop
     (was <1024 only — desktop square corners shipped unmeasured) */
  const cornerBad = !info.corner || parseFloat(info.corner.radius) < 20 ||
    (viewport.width < 1024 &&
    (info.corner.mediaTop < info.corner.topbarBottom + 4 ||
    info.corner.mediaBottom - info.corner.mediaTop < 120 || info.corner.mediaBottom > viewport.height - 4 || info.corner.mediaLeft < 8 || info.corner.mediaRight > viewport.width - 8));
  if (!info.coverLoaded) {
    console.log("COVER NOT LOADED (no typographic shot)", name, info.settled,
      JSON.stringify(info.coverImgs));
    process.exitCode = 1; await ctx.close(); return; }
  if (cornerBad) { console.log("CORNER GEOMETRY FAIL", name, JSON.stringify(info.corner)); process.exitCode=1; await ctx.close(); return; }
  if (railBad) { console.log("RAIL GEOMETRY FAIL", name, JSON.stringify(info.rail)); process.exitCode=1; await ctx.close(); return; }
  /* v232: underline clearance, rail edge margin, avatar-star
     gap, content group bottom/top balance (portrait phones) */
  const v232Bad = viewport.width < 700 && viewport.height > viewport.width &&
    (!info.ind || info.ind.clearBottom < 3 || info.v232.railRightGap < 2 ||
     info.v232.railRightGap > 8 || info.v232.avatarStarGap < 8 ||
     info.v232.bottomGap > 150); /* v256 bottom-anchored, no bottom void */
  if (v232Bad) { console.log("V232 GEOMETRY FAIL", name, JSON.stringify({ind:info.ind,v232:info.v232})); process.exitCode=1; await ctx.close(); return; }
  const v250Bad = info.v250.peek > 1.5 || (info.v250.hasInfo &&
    (info.v250.maxGap > 44 || info.v250.coverage < 0.5)); /* v265 density gate */
  if (v250Bad) { console.log("V250 CAROUSEL/FILL FAIL", name, JSON.stringify(info.v250)); process.exitCode=1; await ctx.close(); return; }
  if (info.v255.bad.length) { console.log("V255 SMART TEXT OVERFLOW FAIL", name, JSON.stringify(info.v255)); process.exitCode=1; await ctx.close(); return; }
  if (info.v251.some((o)=>o < 1)) { console.log("V251 UNKNOWN OPACITY FAIL", name, JSON.stringify(info.v251)); process.exitCode=1; await ctx.close(); return; }
  const v252Bad = (viewport.width < 1024 && (!String(info.v252.blur).includes("blur") ||
      info.v252.maskH < info.v252.barH + 12)) || /* v270 mask extends below bar, blur on while scrolling */
    (info.v252.hasCmd && (info.v252.cmdWrap !== "normal" || !info.v252.cmdCopy)); /* v265 token wrap */
  if (v252Bad) { console.log("V252 TOPBAR-BLUR/INSTALL FAIL", name, JSON.stringify(info.v252)); process.exitCode=1; await ctx.close(); return; }
  /* v256 relevance audit: caption contract = filename surface;
     settled card text must contain its own title, theme/lang
     already asserted, JSON leak anywhere fails the shot */
  const sizes = [info.v256.hook, info.v256.num].filter((x) => x != null); /* v257 language steps down, never breaks */
  const v256Bad = info.v256.jsonLeak || !info.v256.title ||
    (sizes.length > 1 && Math.max(...sizes) - Math.min(...sizes) > 1.5) ||
    (viewport.width < 700 && viewport.height > viewport.width &&
      (info.v256.aspect < 0.8 || info.v256.aspect > 1.75 /* v261 media flexes, info never clips */ || info.v256.bottomGap > 150 || info.v256.bottomGap < 0 ||
       info.v256.topGap > 190)); /* v257 stage 5/4 + top dead-space cap */
  if (v256Bad) { console.log("V257 STAGE-DISTRIBUTION FAIL", name, JSON.stringify(info.v256)); process.exitCode=1; await ctx.close(); return; }
  const v259Bad = (info.v259.hook!=null&&info.v259.hook<16) ||
    (info.v259.summary!=null&&info.v259.summary<15) ||
    (info.v259.display!=null&&info.v259.display<16.5) || /* v265 smart-does reading size */
    (info.v259.label!=null&&info.v259.label<13.5) ||
    (info.v259.meta!=null&&info.v259.meta<14.5) ||
    (info.v259.min!=null&&info.v259.min<12.5);
  if (v259Bad) { console.log("V259 READABILITY FAIL", name, JSON.stringify(info.v259)); process.exitCode=1; await ctx.close(); return; }
  if (info.v261.bad.length) { console.log("V261 BOTTOM-CLIP FAIL", name, JSON.stringify(info.v261)); process.exitCode=1; await ctx.close(); return; }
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
{ /* font-fallback guard (v271 audit): emoji fonts before
     sans-serif let Noto Color Emoji claim digits/space on Linux
     (1.25em advance, numbers spaced out). Probe the real body
     stack: "37k" at 16px tabular must stay < 2.2em wide. */
  const fctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const fpg = await fctx.newPage();
  await fpg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  const digitAdvance = await fpg.evaluate(() => {
    const el = document.createElement("span");
    el.textContent = "37k";
    el.style.cssText = "font-size:16px;font-weight:650;font-variant-numeric:tabular-nums;position:absolute;visibility:hidden";
    document.body.appendChild(el);
    const w = el.getBoundingClientRect().width; el.remove(); return w / 16;
  });
  console.log("font digitAdvance(em):", digitAdvance.toFixed(2));
  if (!(digitAdvance < 2.2)) { console.log("FONT FALLBACK FAIL digitAdvance", digitAdvance); process.exitCode = 1; }
  await fctx.close();
}
await shot(`v${VER}-phone-zh-dark`, { width: 390, height: 844 }, "dark", "zh-CN", targets[0]);
await shot(`v${VER}-phone-zh-light`, { width: 390, height: 844 }, "light", "zh-CN", targets[1]);
await shot(`v${VER}-desk-en-light`, { width: 1440, height: 900 }, "light", "en-US", targets[2]);
await shot(`v${VER}-landscape-zh-dark`, { width: 844, height: 390 }, "dark", "zh-CN", targets[3]);

{ /* v261 worst-case fixture: long hook+summary+tags at short
     heights (real-device 393x762 svh, 375x667, landscape) —
     stats/tags must stay fully on screen; profile enter
     animation must not replay on re-render nor sit under the
     exiting feed card; summary rows structured + deduped */
  const ctx = await browser.newContext({ viewport: { width: 393, height: 762 }, colorScheme: "dark" });
  const pg = await ctx.newPage();
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) }));
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen", "true"); localStorage.setItem("gitgit:qrGuideSeenUids", "[1]");
    localStorage.setItem("gitgit:langPref", "zh"); });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(600);
  for (const vp of [{width:393,height:762},{width:390,height:664},
      {width:375,height:667},
      {width:360,height:640},{width:844,height:390},{width:1280,height:720}]) {
    await pg.setViewportSize(vp); await pg.waitForTimeout(350);
    const m = await pg.evaluate(() => {
      const card = document.querySelector(".card.settled") || document.querySelector(".card[data-full]");
      card.scrollIntoView({ block: "start", behavior: "instant" });
      const hook = card.querySelector(".hook");
      if (hook) hook.textContent = "将其作为个人桌面应用在浏览器中运行，或使用私有 API 将其部署在你自己的服务器上，处理各种 PDF 文档。";
      let sum = card.querySelector(".card-summary");
      if (!sum) { sum = document.createElement("p"); sum.className = "card-summary"; hook.after(sum); }
      sum.textContent = "Stirling PDF 是一个功能强大的开源 PDF 编辑平台。将其作为个人桌面应用程序在浏览器中运行，或使用私有 API 将其部署在你自己的服务器上，支持合并、拆分、转换与签名。";
      const info = card.querySelector(".card-info");
      if (!info.querySelector(".topic-row")) { const d = document.createElement("div");
        d.className = "topic-row";
        d.innerHTML = '<span class="smart-chip">PDF 工具</span><button class="topic-chip">pdf</button><button class="topic-chip">self-hosted</button>';
        info.append(d); }
      const bad = [];
      info.querySelectorAll(":scope > *").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height > 0 && r.bottom > innerHeight - 2)
          bad.push(el.className + ":" + Math.round(r.bottom) + ">" + innerHeight); });
      card.querySelectorAll(".info-slide").forEach((s) => {
        const sr = s.getBoundingClientRect();
        [...s.children].forEach((k) => { const r = k.getBoundingClientRect();
          if (r.height > 0 && (r.top < sr.top - 1 || r.bottom > sr.bottom + 1))
            bad.push("slide:" + k.className + ":" + Math.round(r.bottom - sr.bottom)); }); });
      return { bad, tags: Math.round(info.querySelector(".topic-row").getBoundingClientRect().bottom) };
    });
    console.log("v261 fixture", vp.width + "x" + vp.height, JSON.stringify(m));
    if (m.bad.length) { console.log("V261 FIXTURE CLIP FAIL", vp, JSON.stringify(m));
      process.exitCode = 1; }
  }
  const prof = await pg.evaluate(() => {
    const shell = document.querySelector("#profile .page-shell")
      || (() => { const d = document.createElement("div");
        d.className = "page-shell"; document.querySelector("#profile").append(d); return d; })();
    document.body.classList.remove("view-switching");
    const replay = getComputedStyle(shell).animationName;
    const exit = document.createElement("div"); exit.className = "view-exit";
    document.body.append(exit);
    const exitZ = getComputedStyle(exit).zIndex;
    const profZ = getComputedStyle(document.querySelector("#profile")).zIndex;
    exit.remove();
    /* summary: hook sentence must not repeat as 它做什么,
       audience never invented from language alone */
    const rows = summaryRows({ full_name: "Stirling-Tools/Stirling-PDF",
      name: "Stirling-PDF", owner: "Stirling-Tools", language: "Java",
      topics: [], hook_zh: "将其作为个人桌面应用在浏览器中运行，或使用私有 API 部署在自己的服务器上。",
      summary_zh: "将其作为个人桌面应用在浏览器中运行，或使用私有 API 部署在自己的服务器上。支持合并、拆分、转换、签名等几十种 PDF 操作，文件不离开本机。",
      description: "", summary: "", hook: "" });
    return { replay, exitZ, profZ, rows };
  });
  console.log("v261 profile/summary", JSON.stringify(prof));
  if (prof.replay !== "none" || Number(prof.exitZ) >= Number(prof.profZ)
      || prof.rows.some(([k]) => k === "适合谁")
      || prof.rows.some(([, v]) => v.includes("将其作为个人桌面应用在浏览器中运行，或使用私有 API 部署在自己的服务器上。支持") === false && v.startsWith("将其作为个人桌面"))) {
    console.log("V261 PROFILE/SUMMARY FAIL", JSON.stringify(prof));
    process.exitCode = 1; }
  /* v265 book-to-skill real-device fixture: translation-note
     summary_zh must never paint, ONE smart plate, copy button
     inside the command box, command token never split */
  const v265 = await pg.evaluate(() => {
    const it = { full_name: "virgiliojr94/book-to-skill", name: "book-to-skill",
      owner: "virgiliojr94", stars: 40763, forks: 4390, language: "Python",
      license: "MIT", topics: ["agent-skills", "ai-agents"],
      pushed_at: new Date().toISOString(),
      hook_zh: "从人类知识到可测量的代理技能。",
      description: "Turn books and documents into structured Agent Skills.",
      install: "npx skills add virgiliojr94/book-to-skill",
      summary_zh: "翻译说明。 以英文 README 为准。本翻译可能落后于 master。 与英文版同步于 commit 125ee21。\n\n将任意技术书籍、文档文件夹或资料集合，转换为统一的 Agent Skill，可在工作中随时学习、查阅并使用。" };
    const sum = cardSummary(it);
    const slides = carouselSlides(it);
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;inset:0;width:361px;height:321px;z-index:99";
    host.innerHTML = infoSlideHTML(slides[0], it);
    document.body.append(host);
    const box = host.querySelector(".install-cmd")?.getBoundingClientRect();
    const btn = host.querySelector("[data-copy-install]")?.getBoundingClientRect();
    const plate = host.querySelector(".info-slide")?.getBoundingClientRect();
    const toks = [...host.querySelectorAll(".cmd-tok")].map((t) => {
      const r = t.getBoundingClientRect();
      return { text: t.textContent, h: Math.round(r.height) }; });
    const kids = [...host.querySelector(".info-slide").children]
      .map((k) => k.getBoundingClientRect()).filter((r) => r.height > 0)
      .sort((a, b) => a.top - b.top);
    let maxGap = 0;
    for (let i = 1; i < kids.length; i++)
      maxGap = Math.max(maxGap, kids[i].top - kids[i - 1].bottom);
    const out = { sum, slideKinds: slides.map((s) => s.k || s.t),
      junk: /翻译说明|以英文|本翻译|同步于/.test(host.innerText),
      copyInside: !!(box && btn && btn.left >= box.left && btn.right <= box.right + 1
        && btn.top >= box.top && btn.bottom <= box.bottom + 1),
      boxW: box ? Math.round(box.width) : 0,
      plateW: plate ? Math.round(plate.width) : 0,
      toks, maxGap: Math.round(maxGap) };
    host.remove();
    return out;
  });
  console.log("v265 smart fixture", JSON.stringify(v265));
  if (v265.junk || /翻译说明|以英文/.test(v265.sum)
      || v265.slideKinds.join() !== "smart,og" || !v265.copyInside
      || v265.boxW < v265.plateW - 72 || v265.maxGap > 44
      || v265.toks.some((t) => t.h > 30)
      || !v265.toks.some((t) => t.text === "virgiliojr94/book-to-skill")) {
    console.log("V265 SMART PLATE FAIL", JSON.stringify(v265));
    process.exitCode = 1; }
  /* v265 webapp skip-link: with a standalone safe-top the hidden
     white pill must sit fully above the viewport (维护者真机) */
  const skip = await pg.evaluate(async () => {
    document.documentElement.style.setProperty("--safe-top", "59px");
    await new Promise((r) => setTimeout(r, 350)); /* transform settles */
    const el = document.querySelector(".skip-link");
    const r = el.getBoundingClientRect();
    const out = { bottom: Math.round(r.bottom), top: Math.round(r.top),
      h: Math.round(r.height) };
    document.documentElement.style.removeProperty("--safe-top");
    return out;
  });
  console.log("v265 webapp skip-link", JSON.stringify(skip));
  if (skip.bottom > 0) {
    console.log("V265 WEBAPP SKIP-LINK FAIL", JSON.stringify(skip));
    process.exitCode = 1; }
  await ctx.close();
}

{ /* v217 README unquoted img + news half-sheet assertions */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage();
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) }));
  await pg.addInitScript(() => {
    localStorage.setItem("gitgit:guideSeen", "true"); localStorage.setItem("gitgit:qrGuideSeenUids", "[1]");
    localStorage.setItem("gitgit:langPref", "en");
  });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  const md = await pg.evaluate(() => mdInline(
    'x <img src=.github/readme.gif width=100%> y <img src="a/b.png" width="50%">',
    { full_name: "o/r", default_branch: "main" }));
  console.log("README img sample:", md);
  const badge = await pg.evaluate(() => mdInline(
    '<a href="https://x.dev"><img src="https://img.shields.io/badge/a-b?style=flat&logo=github&color=blue" alt="b"></a> [![CI](https://img.shields.io/badge/ci-pass?style=flat&label=ci)](https://x.dev/ci)',
    { full_name: "o/r", default_branch: "main" }));
  console.log("README badge sample:", badge);
  if (!badge.includes("md-badge") || badge.includes("&lt;img") || badge.includes("[![") || badge.includes("&amp;amp;")) {
    console.log("README BADGE FAIL"); process.exitCode = 1;
  }
  if (!md.includes("<img") || md.includes("&lt;img") || !md.includes("readme.gif")) {
    console.log("README IMG FAIL"); process.exitCode = 1;
  }
  await pg.evaluate(() => openNewsPost({ kind: "news", full_name: "news:x",
    title: "A very long English headline about developer tools and AI agents shipping this week",
    summary: "Summary text that wraps across several lines on a phone screen for geometry checks.",
    source: "Src", url: "https://example.com/a",
    image: "", article_ok: false }));
  await pg.waitForTimeout(1400);
  /* v233 wait sheet spring settle before geometry (top varied
     239-326 across runs, buttons measured mid-animation) */
  await pg.waitForFunction(() => {
    const r = document.querySelector("#sheet")?.getBoundingClientRect();
    return r && r.bottom <= innerHeight + 4;
  }, null, { timeout: 6000 }).catch(() => {});
  const sheet = await pg.evaluate(() => { const el = document.querySelector("#sheet");
    const r = el.getBoundingClientRect();
    return { full: el.classList.contains("full"), top: r.top, h: r.height }; });
  console.log("news sheet:", JSON.stringify(sheet));
  if (sheet.full || sheet.top < 80) { console.log("NEWS SHEET FAIL"); process.exitCode = 1; }
  const newsBtns = await pg.evaluate(() =>
    [...document.querySelectorAll(".news-actions .btn")].map((b) => ({
      text: b.textContent.trim(), fits: b.scrollWidth <= b.clientWidth + 1,
      cw: b.clientWidth, sw: b.scrollWidth,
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
    localStorage.setItem("gitgit:guideSeen", "true"); localStorage.setItem("gitgit:qrGuideSeenUids", "[1]");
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
    const segs = [...document.querySelectorAll(".settings-card .segmented")].map((seg) => {
      const ws = [...seg.querySelectorAll("button")].map((b) => b.getBoundingClientRect().width);
      const card = seg.closest(".settings-card").getBoundingClientRect();
      const sr = seg.getBoundingClientRect();
      const btn = seg.querySelector("button"), act = seg.querySelector("button.active");
      const ar = act?.getBoundingClientRect();
      const cs = getComputedStyle(seg);
      return { equal: Math.max(...ws) - Math.min(...ws) <= 1,
        inset: Math.round(sr.left - card.left),
        trackR: parseFloat(cs.borderTopLeftRadius),
        btnR: parseFloat(getComputedStyle(btn).borderTopLeftRadius),
        segH: sr.height, btnH: btn.getBoundingClientRect().height,
        langGrid: seg.classList.contains("lang-grid"),
        segBg: cs.backgroundColor, segShadow: cs.boxShadow,
        segBlur: cs.backdropFilter,
        /* seg-thumb is display:none site-wide; the active button
           itself carries the selected shape (bg + radius) */
        actBg: act ? getComputedStyle(act).backgroundColor : "",
        actR: act ? parseFloat(getComputedStyle(act).borderTopLeftRadius) : 0,
        actInsetY: ar ? ar.top - sr.top : -1,
        actH: ar ? ar.height : 0 };
    });
    const partOn = document.querySelector(".partition-chip.on");
    const grid = document.querySelector(".segmented.lang-grid");
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns
      .split(" ").length : 0;
    const langBtns = grid ? [...grid.querySelectorAll("button")] : [];
    return { labelLefts: [...new Set(labelLefts)], rowDetail, cols, segs,
      partOnColor: partOn ? getComputedStyle(partOn).color : "",
      langCount: langBtns.length,
      langMinH: langBtns.length ? Math.min(...langBtns.map(
        (b) => b.getBoundingClientRect().height)) : 0 };
  });
  console.log("settings geometry:", JSON.stringify(settings));
  /* v307 floating segmented, by form (not weaker than the old
     squircle-concentric rule): single-row = pill track + pill
     button, active shape concentric in the track (inset pad+border), float
     glass material; 3-row lang grid = squircle track r-xl with
     button radius track-pad (pill corner cut the selected
     corner cell, v232). */
  const floatBg = (v) => /\/\s*0\.72\)|,\s*0\.72\)/.test(v || "");
  if (settings.cols !== 3 || settings.langCount !== 9 ||
      settings.langMinH < 43.5 || settings.labelLefts.length > 2 ||
      settings.segs.some((g) => !g.equal || g.inset !== 17 ||
        !floatBg(g.segBg) || g.segShadow === "none" ||
        !g.segBlur.includes("blur") ||
        g.actBg === "rgba(0, 0, 0, 0)" || !g.actBg ||
        (g.langGrid
          ? Math.abs(g.trackR - 28) > 1 || Math.abs(g.trackR - g.btnR - 3) > 1 ||
            Math.abs(g.actR - g.btnR) > 1
          : g.trackR < g.segH / 2 - 1 || g.btnR < g.btnH / 2 - 1 ||
            g.actR < g.actH / 2 - 1 || Math.abs(g.actInsetY - 4) > 1))) {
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
    localStorage.setItem("gitgit:guideSeen", "true"); localStorage.setItem("gitgit:qrGuideSeenUids", "[1]");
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
      g.railBottomGap < 8 || g.alert.includes("[!") || g.overflow > 1) {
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
    await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen","true");localStorage.setItem("gitgit:qrGuideSeenUids","[1]");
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
        (w<700 ? g.bottomGap>150 : g.bottomGap>235 || Math.abs(g.bottomGap-g.topGap)>90) || /* v256 portrait bottom-anchored */
        !g.statFits /* v255: wrap at word boundary, fits is the contract (was nowrap, which clipped Jupyter Notebook) */ || g.overflow>1) {
      console.log("V230 NARROW GEOMETRY FAIL", w, h); process.exitCode=1;
    }
    if (w===640) await pg.screenshot({ path: path.join(shotDir, `v${VER}-narrow-en-dark.png`) });
    await ctx.close();
  }
}
{ /* v232 gesture zones + detail layout assertions */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage();
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) }));
  await pg.route(/\/api\/auth\/me/, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: {login:"probe",id:1,avatar_url:"https://github.com/probe.png"}, starred: [], following: [] }) }));
  /* v234 detail-zh gate: same-origin translate proxy fixture —
     detail hook+summary must land Chinese, never English/pending */
  await pg.route(/\/api\/translate/, (r) => {
    let text = "";
    try { text = JSON.parse(r.request().postData() || "{}").text || ""; } catch {}
    const parts = text.split("\n§\n");
    const zh = parts.length > 1
      ? parts.map((_, i) => `这是整理后的第${i + 1}条中文要点，帮助开发者更快理解这个项目。`).join("\n§\n")
      : "这是中文总结：该项目帮助开发者更快完成工作，打开详情即可直接阅读中文介绍。";
    return r.fulfill({ contentType: "application/json",
      body: JSON.stringify({ text: zh }) });
  });
  /* v242 digest fixture: structured README, bounded, full on tap */
  await pg.route(/raw\.githubusercontent\.com\/.*README/, (r) => r.fulfill({
    contentType: "text/plain",
    headers: { "access-control-allow-origin": "*" },
    body: "# Demo\n\nA demo project that helps developers ship faster with less setup work.\n\n## Features\n\n- Fast startup for every project you open in the browser today.\n- Works offline once the first load has finished completely.\n\n## Installation\n\nInstall the package and run the command to start the local server.\n\n## Usage\n\nOpen the dashboard and pick a project to begin exploring it.\n\n## License\n\nMIT license text that must never appear in the digest at all." }));
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen", "true"); localStorage.setItem("gitgit:qrGuideSeenUids", "[1]");
    localStorage.setItem("gitgit:langPref", "zh"); localStorage.setItem("gitgit:theme", "light"); });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card.settled", { timeout: 20000 });
  await pg.waitForTimeout(800);
  /* real CDP touch: synthetic TouchEvent does not drive the
     handlers (probe artifact, v232) — dispatchTouchEvent does */
  const cdp = await ctx.newCDPSession(pg);
  const swipe = async (x0, y0, x1, y1) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0, id: 1 }] });
    for (let i = 1; i <= 10; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove",
        touchPoints: [{ x: x0 + (x1-x0)*i/10, y: y0 + (y1-y0)*i/10, id: 1 }] });
      await pg.waitForTimeout(16);
    }
    /* v304 owner must be read BEFORE touchEnd: release() nulls
       it in the end handler, so the old post-end read was
       always null and the owner assertion never fired */
    const owner = await pg.evaluate(() => window.__gesture?.owner || null);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    return owner;
  };
  const before = await pg.evaluate(() => document.querySelector("#channels .chip.active")?.dataset.channel);
  const infoY = await pg.evaluate(()=>{const r=document.querySelector(".card.settled .card-info")?.getBoundingClientRect();return r?Math.round(r.top+40):640;});
  /* v304 zone-map proof: the swipe start must sit in the info
     zone — no carousel/media/topic/rail/button ancestor, the
     exact exclusions wireChannelSwipe applies (measured:
     DIV.card-info, owner=channel mid-swipe, 1:1 -180px) */
  const startZone = await pg.evaluate((y) => {
    const el = document.elementFromPoint(240, y);
    const bad = el?.closest(".carousel,.media,.topic-row,.rail-actions,button,a,input");
    return { at: el ? el.tagName + "." + el.className : null,
      excluded: bad ? bad.tagName + "." + bad.className : null };
  }, infoY);
  const ownerAfterInfo = await swipe(240, infoY, 40, infoY+5); /* info area x-swipe -> channel */
  /* v304 wait for the pager settle to COMMIT (spring + chip
     click), not a fixed 900ms: under load the settle outlasts
     the sleep, the read lands pre-commit, and the edge swipe
     then grabs the in-flight settle and cancels the switch —
     all three reads stuck on recommend. Same end-state
     assertion, bounded wait. */
  await pg.waitForFunction((b) =>
    document.querySelector("#channels .chip.active")?.dataset.channel !== b,
    before, { timeout: 6000 }).catch(() => {});
  const after = await pg.evaluate(() => document.querySelector("#channels .chip.active")?.dataset.channel);
  await pg.evaluate(() => { if (typeof closeSheet === "function") closeSheet(); }); await pg.waitForTimeout(500);
  const ownerAfterEdge = await swipe(12, 400, 200, 405); /* edge -> channel back */
  await pg.waitForFunction((b) =>
    document.querySelector("#channels .chip.active")?.dataset.channel === b,
    before, { timeout: 6000 }).catch(() => {});
  const back = await pg.evaluate(() => document.querySelector("#channels .chip.active")?.dataset.channel);
  console.log("v232 gesture:", JSON.stringify({ before, after, back, ownerAfterInfo, ownerAfterEdge, startZone }));
  if (before === after || back !== before || ownerAfterInfo !== "channel" || ownerAfterEdge !== "channel" || startZone.excluded) {
    console.log("V232 GESTURE FAIL"); process.exitCode = 1;
  }
  /* detail: title=repo name, meta wraps, actions below gallery, README folded */
  await pg.evaluate(() => { const it = [...itemByFull.values()].find((x) => x.kind !== "news");
    if (it) renderDetail(it); });
  await pg.waitForSelector("#detailReadme .readme-digest", { timeout: 10000 }).catch(() => {});
  await pg.waitForTimeout(300);
  const det = await pg.evaluate(() => {
    const title = document.querySelector(".detail-title")?.textContent.trim();
    const meta = document.querySelector(".detail-meta");
    const gal = document.querySelector("#sheetBody .gallery")?.getBoundingClientRect();
    const acts = document.querySelector("#sheetBody .sheet-actions")?.getBoundingClientRect();
    const digest = document.querySelector("#detailReadme .readme-digest");
    const full = document.querySelector("#detailReadme .readme-full");
    return { title, metaWrap: meta ? getComputedStyle(meta).flexWrap : "",
      /* v234 flex-wrap scrollWidth over-reports; measure kids' real right edge */
      metaFits: meta ? [...meta.children].every((k) => k.getBoundingClientRect().right <= meta.getBoundingClientRect().right + 1) : false,
      overlap: !!(gal && acts && acts.top < gal.bottom - 1 && getComputedStyle(document.querySelector("#sheetBody .sheet-actions")).position === "sticky"),
      foldClosed: !!digest && !!full && full.hidden,
      digestH: digest ? Math.round(digest.getBoundingClientRect().height) : 0,
      digestZh: /[\u4e00-\u9fff]/.test(digest?.textContent || ""),
      digestNoLicense: !(digest?.textContent || "").includes("MIT license"),
      summaryFirst: !!document.querySelector("#detailSummary"),
      hookZh: /[\u4e00-\u9fff]/.test(document.querySelector(".detail-hook")?.textContent || ""),
      summaryZh: /[\u4e00-\u9fff]/.test(document.querySelector("#detailSummary")?.textContent || ""),
      pending: (document.querySelector("#detailSummary")?.textContent || "").includes("正在翻译") };
  });
  console.log("v232 detail:", JSON.stringify(det));
  if (!det.title || det.title.includes(" ") && det.title.length > 40 || det.metaWrap !== "wrap" ||
      !det.metaFits || det.overlap || !det.foldClosed || !det.summaryFirst ||
      !det.hookZh || !det.summaryZh || det.pending ||
      !det.digestZh || !det.digestNoLicense || det.digestH > 520) {
    console.log("V232 DETAIL FAIL / v242 digest", JSON.stringify(det)); process.exitCode = 1;
  }
  /* v242 digest expand: full README appears only on tap */
  await pg.evaluate(() => document.querySelector("#detailReadme .readme-expand")?.click());
  await pg.waitForTimeout(600);
  const expanded = await pg.evaluate(() => {
    const full = document.querySelector("#detailReadme .readme-full");
    return !!full && !full.hidden && full.textContent.trim().length > 50;
  });
  console.log("v242 digest expanded:", expanded);
  if (!expanded) { console.log("V242 DIGEST EXPAND FAIL"); process.exitCode = 1; }
  /* v233 DOM full internal scan + topbar chip half-cut probe
     (logged-out auth state): no internal comment/version text
     anywhere in rendered DOM; no chip half-cut by auth button */
  const domScan = await pg.evaluate(() => {
    const text = document.body.innerText || "";
    const leak = text.match(/\/\*\s*v\d+|v23\d\s+(summary|audit|detail|news|rail)|\{\s*"configured"\s*:/); /* v256 JSON leak */
    const strip = document.querySelector("#channels")?.getBoundingClientRect();
    const auth = document.querySelector("#authBtn")?.getBoundingClientRect();
    const chips = [...document.querySelectorAll("#channels .chip")].map((c) => {
      const r = c.getBoundingClientRect();
      return { t: c.textContent.trim(), left: r.left, right: r.right,
        halfCut: !!(strip && r.left < strip.right - 2 && r.right > strip.right + 2) };
    });
    return { leak: leak ? leak[0] : null, chips,
      authLeft: auth ? auth.left : null, stripRight: strip ? strip.right : null };
  });
  console.log("v233 dom-scan:", JSON.stringify(domScan));
  if (domScan.leak || domScan.chips.some((c) => c.halfCut &&
      c.right > (domScan.authLeft ?? 1e9))) {
    console.log("V233 DOM SCAN FAIL"); process.exitCode = 1;
  }
  await pg.screenshot({ path: path.join(shotDir, `v${VER}-detail.png`) });
  await ctx.close();
}

{ /* v236 geometry: logged-in top strip rests whole (AI not half),
     rail visual right gap = left margin, topbar immersive wash
     not solid slab, gallery peek, structured summary, badges */
  for (const w of [390,360]) {
    const ctx = await browser.newContext({ viewport:{width:w,height:844}, colorScheme:"light" });
    const pg = await ctx.newPage();
    await pg.route(/\/api\/auth\/me/, (r)=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:{login:"probe",id:1,avatar_url:"https://github.com/probe.png"},starred:[],following:[]})}));
    await pg.route(/\/api\//, (r)=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,items:[],comments:[],count:0,text:"这是中文总结：帮助开发者更快完成工作。"})}));
    await pg.route(/\/feed\.json/, (r)=>r.fulfill({contentType:"application/json",body:feedReal}));
    await pg.addInitScript(()=>{localStorage.setItem("gitgit:guideSeen","true");localStorage.setItem("gitgit:qrGuideSeenUids","[1]");localStorage.setItem("gitgit:langPref","zh");localStorage.setItem("gitgit:theme","light");});
    await pg.goto(`http://127.0.0.1:${port}/`,{waitUntil:"domcontentloaded"});
    await pg.waitForSelector(".card.settled",{timeout:20000}); await pg.waitForTimeout(900);
    const g = await pg.evaluate(()=>{
      const chips=[...document.querySelectorAll("#channels .chip")].slice(0,4).map(c=>{const r=c.getBoundingClientRect();return{t:c.textContent.trim(),left:r.left,right:r.right};});
      const strip=document.querySelector("#channels").getBoundingClientRect();
      const auth=document.querySelector("#authBtn").getBoundingClientRect();
      const card=document.querySelector(".card.settled");
      const media=card?.querySelector(".media,.news-media")?.getBoundingClientRect();
      const av=card?.querySelector(".rail-avatar-btn")?.getBoundingClientRect();
      const tb=getComputedStyle(document.querySelector("#topbar"));
      const sh=getComputedStyle(document.querySelector(".topbar-shell"));
      /* README badge fixture: inline flow, not one per line */
      const fx=document.createElement("div"); fx.className="md-body"; fx.style.width="300px";
      fx.innerHTML='<p>'+'<a href="#"><img class="md-badge" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="80" height="20"></a>'.repeat(4)+'</p><div class="md-table-wrap"><table><tr><td>aaaaaaaaaaaaaaaaaaaa</td><td>bbbbbbbbbbbbbbbbbbbb</td></tr></table></div>';
      document.body.appendChild(fx);
      const badges=[...fx.querySelectorAll("img.md-badge")].map(b=>b.getBoundingClientRect().top);
      const badgeRows=new Set(badges.map(y=>Math.round(y))).size;
      const tableScroll=fx.querySelector(".md-table-wrap").scrollWidth>fx.querySelector(".md-table-wrap").clientWidth;
      fx.remove();
      const info=document.querySelector('#searchBtn').getBoundingClientRect(); const authImg=document.querySelector('#authBtn img')?.getBoundingClientRect();
      const shell=document.querySelector(".topbar-shell").getBoundingClientRect();
      const allChips=[...document.querySelectorAll("#channels .chip")].map(c=>{const r=c.getBoundingClientRect();return{left:r.left,right:r.right};});
      const wholeChips=allChips.filter(c=>c.right<=strip.right+1);
      return {chips,allChips,stripRight:strip.right,searchLeft:info.left,
        wholeCount:wholeChips.length,
        fillGap:wholeChips.length?strip.right-wholeChips.at(-1).right-document.querySelector("#channels").scrollLeft:999,
        shellLeft:shell.left,shellRightGap:innerWidth-shell.right,shellH:shell.height,
        shellRadius:parseFloat(sh.borderTopLeftRadius),shellShadow:sh.boxShadow,shellBlur:sh.backdropFilter,
        authLeft:auth.left,authW:auth.width,authH:auth.height,infoW:info.width,infoH:info.height,authImgW:authImg?.width,authImgH:authImg?.height,
        mediaLeft:media?media.left:-1, avatarRightGap:av?innerWidth-av.right:-1,
        topBg:getComputedStyle(document.querySelector("#topbar"),"::before").backgroundImage, /* v270 wash on mask layer */ shellBg:sh.backgroundColor, badgeRows, tableScroll,
        summary:(()=>{const it=[...itemByFull.values()].find(x=>x.kind!=="news");return it?smartSummaryText({...it,hook_zh:"请赞助作者，捐赠支持本项目继续开发下去。",summary:"npm install foo\n\nPull requests welcome, see contributing guide.\n\nPlease sponsor us on Patreon or buy me a coffee to support development.\n\n"+(it.summary||""),summary_zh:""}):"";})(),
        sponsorMd: stripSponsorMd("# Demo\n\nReal intro text here.\n\n## Sponsors\n\nThanks to our sponsors, please donate via Ko-fi.\n\n## Usage\n\nOpen the dashboard to begin.")};
    });
    console.log("v236 geometry",w,JSON.stringify(g));
    const half=g.allChips.some(c=>c.left<g.stripRight-2&&c.right>g.stripRight+2);
    /* v307 floating shell replaces the transparent immersive
       shell: float glass (alpha .72 + blur + shadow), pill
       capsule inset from both edges, whole chips fill the strip
       to its right edge (no dead hole) and the strip clears the
       search circle — stronger than the old transparent check. */
    const shellFloat=/\/\s*0\.72\)|,\s*0\.72\)/.test(g.shellBg)&&
      g.shellBlur.includes("blur")&&g.shellShadow!=="none"&&
      g.shellRadius>=g.shellH/2-1&&g.shellLeft>=12&&g.shellRightGap>=12;
    if (Math.abs(g.authW-44)>0.6||Math.abs(g.authH-44)>0.6||Math.abs(g.infoW-44)>0.6||Math.abs(g.infoH-44)>0.6){console.log('v239 top circles 44 FAIL',w,g.authW,g.authH,g.infoW,g.infoH);process.exitCode=1;} if (half||g.wholeCount<3||g.fillGap>2||g.fillGap<-2||
        g.stripRight>g.searchLeft-4||Math.abs(g.avatarRightGap-g.mediaLeft)>5||
        !g.topBg.includes("gradient")||!shellFloat||
        g.badgeRows>2||!g.tableScroll||
        !/(它做什么|适合谁|上手)/.test(g.summary)||/npm install foo|Pull requests/i.test(g.summary)) {
      console.log("V236 GEOMETRY FAIL",w); process.exitCode=1;
    }
    if (/赞助|捐赠|Patreon|buy me a coffee|sponsor/i.test(g.summary) || /Sponsors|donate|Ko-fi/i.test(g.sponsorMd) || !g.sponsorMd.includes("Usage")) {
      console.log("V250 SPONSOR FILTER FAIL",w,JSON.stringify({summary:g.summary,sponsorMd:g.sponsorMd})); process.exitCode=1;
    }
    await ctx.close();
  }
}

{ /* v264 topbar optical centre + search button + settings in avatar:
     brand ink / channel ink / search circle / avatar circle share
     ONE centre line (Δ<=1px) at phone/tablet, zh/en, in/out;
     search button opens search, avatar opens me menu with settings */
  for (const [w,h,lang,login] of [[393,762,"zh",1],[360,640,"zh",0],[390,844,"en",0],[820,1180,"zh",1]]) {
    const ctx = await browser.newContext({ viewport:{width:w,height:h}, colorScheme:"dark" });
    const pg = await ctx.newPage();
    await pg.route(/\/api\//, (r)=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,items:[],comments:[],count:0})}));
    await pg.route(/\/api\/auth\/me/, (r)=>r.fulfill({contentType:"application/json",body:JSON.stringify(login?{configured:true,user:{login:"probe",id:1,avatar_url:"https://github.com/probe.png"},starred:[],following:[]}:{configured:true,user:null})}));
    await pg.route(/\/feed\.json/, (r)=>r.fulfill({contentType:"application/json",body:feedReal}));
    await pg.addInitScript((l)=>{localStorage.setItem("gitgit:guideSeen","true");localStorage.setItem("gitgit:qrGuideSeenUids","[1]");localStorage.setItem("gitgit:langPref",l);localStorage.setItem("gitgit:theme","dark");}, lang);
    await pg.goto(`http://127.0.0.1:${port}/`,{waitUntil:"domcontentloaded"});
    await pg.waitForSelector(".card.settled",{timeout:20000}); await pg.waitForTimeout(700);
    const g = await pg.evaluate(()=>{
      const cy=(e)=>{const r=e.getBoundingClientRect();return r.top+r.height/2};
      const ink=(e)=>{const cs=getComputedStyle(e),ctx=document.createElement("canvas").getContext("2d");
        ctx.font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const m=ctx.measureText(e.textContent.trim());
        return cy(e)+(m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2-(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2};
      const chip=document.querySelector("#channels .chip.active");
      const ind=document.querySelector(".chip-indicator").getBoundingClientRect();
      const strip=document.querySelector("#channels").getBoundingClientRect();
      return { shell:cy(document.querySelector(".topbar-shell")),
        brandInk:ink(document.querySelector(".brand")), chipInk:ink(chip), chipBox:cy(chip),
        auth:cy(document.querySelector("#authBtn")), search:cy(document.querySelector("#searchBtn")),
        searchIc:cy(document.querySelector("#searchBtn .ic")),
        indClear:strip.bottom-ind.bottom,
        /* v270 straight-band mask: pill radius on the strip clipped
           the underline head on an arc (维护者真机/进度图) */
        stripRadius:getComputedStyle(document.querySelector("#channels")).borderTopLeftRadius,
        wrapRadius:getComputedStyle(document.querySelector(".channels-wrap")).borderTopLeftRadius,
        maskRadius:getComputedStyle(document.querySelector("#topbar"),"::before").borderTopLeftRadius,
        maskBg:getComputedStyle(document.querySelector("#topbar"),"::before").backgroundImage,
        maskMask:getComputedStyle(document.querySelector("#topbar"),"::before").maskImage,
        indInside:ind.left>=strip.left-0.5&&ind.right<=strip.right+0.5&&ind.top>=strip.top-0.5&&ind.bottom<=strip.bottom-3,
        /* v307 visible-geometry form: the 4th chip may rest fully
           hidden past the strip edge (360 zh: AI clipped whole),
           so assert what is seen — no chip half-cut at the strip
           edge, whole chips fill the strip (no dead hole in the
           floating capsule), strip clears the search circle. */
        stripRight:strip.right,
        halfCut:[...document.querySelectorAll("#channels .chip")].some(c=>{const r=c.getBoundingClientRect();return r.left<strip.right-2&&r.right>strip.right+2;}),
        wholeCount:[...document.querySelectorAll("#channels .chip")].filter(c=>c.getBoundingClientRect().right<=strip.right+1).length,
        fillGap:(()=>{const whole=[...document.querySelectorAll("#channels .chip")].map(c=>c.getBoundingClientRect()).filter(r=>r.right<=strip.right+1);return whole.length?strip.right-whole.at(-1).right-document.querySelector("#channels").scrollLeft:999;})(),
        searchLeft:document.querySelector("#searchBtn").getBoundingClientRect().left };
    });
    console.log("v264 topbar",w,lang,login,JSON.stringify(g));
    const bad=[g.brandInk,g.chipInk,g.chipBox,g.auth,g.search,g.searchIc].some(y=>Math.abs(y-g.shell)>1);
    const maskBad = parseFloat(g.stripRadius)>0 || parseFloat(g.wrapRadius)>0 ||
      parseFloat(g.maskRadius)>0 || !g.indInside ||
      /radial-gradient/.test(g.maskBg+g.maskMask);
    if (maskBad) { console.log("V270 TOPBAR STRAIGHT-MASK FAIL",w,lang,login,JSON.stringify(g)); process.exitCode=1; }
    if (bad || g.indClear<5 || g.halfCut ||
        g.wholeCount<(lang==="zh"?3:2) ||
        g.fillGap>2 || g.fillGap<-2 || g.stripRight>g.searchLeft-4) {
      console.log("V264 TOPBAR OPTICAL-CENTER FAIL",w,lang,login); process.exitCode=1;
    }
    if (w===393) {
      await pg.click("#searchBtn"); await pg.waitForTimeout(400);
      const searchOpen = await pg.evaluate(()=>document.body.dataset.view==="search" && !!document.querySelector("#searchInput"));
      await pg.click("#searchBack"); await pg.waitForTimeout(400);
      await pg.click("#authBtn"); await pg.waitForTimeout(600);
      const menu = await pg.evaluate(()=>({settings:!!document.querySelector("#infoSettings"),me:!!document.querySelector("#infoMe")}));
      if (menu.settings) { await pg.click("#infoSettings"); await pg.waitForTimeout(500); }
      const settingsOpen = await pg.evaluate(()=>document.body.dataset.view==="settings");
      console.log("v264 search/avatar/settings",searchOpen,JSON.stringify(menu),settingsOpen);
      if (!searchOpen || !menu.settings || !menu.me || !settingsOpen) {
        console.log("V264 SEARCH/AVATAR-MENU FAIL"); process.exitCode=1;
      }
    }
    await ctx.close();
  }
}
await browser.close(); srv.close();
console.log("distinct cards:", seen.join(" | "));
if (seen.length !== 4) process.exitCode = 1;

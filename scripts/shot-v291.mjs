/* shot-v291.mjs — v291 measurement gate (local Chromium, real
   rea pool data, owner auth stub; not a real-device claim).
   Tightened vs shot-v290 (v290 review P2: assertions that
   passed vacuously — review button tautology, topics label
   optional, surface presence without values):
   PR19: 1024/1100/1279 click opens detail SHEET; 1280/1281/
     1439/1440 click paints the visible rail at its exact band
     width, no sheet; off-home (discover) at 1280 rail computes
     display:none.
   PR20: dark ::before VALUES — opacity 1, inset 8px all sides,
     border 1px with alpha 0.36, gradient face; geometry dark
     == light; light has no surface.
   P2: review head/button/empty text EXACT, no bare check;
     topics label present WITH chips (not optional).
   Settings: every section sub-page shows exactly its own
     card (computed display), all other data-sec cards/titles
     compute none.
   Short stage: carousel dots must not overlap any visible
     text rect in the active slide at 360x520/360x600/
     375x640/390x680.
   Usage: node scripts/shot-v291.mjs */
import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..");
const { chromium } = createRequire(
  process.env.HOME + "/workspace/tools/playwright-pkg/package.json")("playwright-core");
const pwCache = process.env.HOME + "/.cache/ms-playwright";
const shellDir = fs.readdirSync(pwCache)
  .filter((d) => d.startsWith("chromium_headless_shell-")).sort().at(-1);
const exe = ["/chrome-headless-shell-linux64/chrome-headless-shell",
  "/chrome-linux/headless_shell"]
  .map((s) => pwCache + "/" + shellDir + s).find((p) => fs.existsSync(p));
const root = path.join(repoRoot, "site");
const mime = { ".html": "text/html", ".js": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".png": "image/png",
  ".svg": "image/svg+xml", ".jpg": "image/jpeg" };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory())
    f = path.join(root, "index.html");
  res.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
const feedReal = fs.readFileSync(path.join(root, "feed.json"), "utf8");
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
let fails = 0;
const ok = (name, cond, extra = "") => {
  console.log((cond ? "PASS " : "FAIL ") + name + (extra ? " " + extra : ""));
  if (!cond) fails++;
};
async function newPage(vp, theme = "dark", opts = {}) {
  const ctx = await browser.newContext({ viewport: vp, colorScheme: theme });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, async (r) => {
    const u = r.request().url();
    if (opts.holdReview && u.includes("/api/comments"))
      await new Promise((res) => setTimeout(res, 2500));
    const body = u.includes("/api/auth/me")
      ? { configured: true, user: { id: 269614376, login: "octocat", avatar: "" }, starred: [] }
      : { configured: true, user: null, items: [], comments: [],
          count: 0, held: [], held_total: 0 };
    r.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  });
  await pg.addInitScript((th) => {
    localStorage.setItem("gitgit:theme", th);
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:qrGuideSeenUids", "[269614376]");
    localStorage.setItem("gitgit:langPref", "zh");
  }, theme);
  return { ctx, pg };
}
const TARGET = "morluto/rea";
async function gotoCard(pg) {
  await pg.goto(`http://127.0.0.1:${port}/?repo=${encodeURIComponent(TARGET)}`,
    { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(`.card[data-full="${TARGET}"] .repo-title`, { timeout: 20000 });
  await pg.evaluate((t) => document.querySelector(`.card[data-full="${t}"]`)
    .scrollIntoView({ block: "start", behavior: "instant" }), TARGET);
  await pg.waitForTimeout(600);
}

/* PR19: detail entry across the whole rail band */
for (const w of [1024, 1100, 1279, 1280, 1281, 1439, 1440]) {
  const { ctx, pg } = await newPage({ width: w, height: 800 });
  await gotoCard(pg);
  await pg.evaluate((t) => document.querySelector(
    `.card[data-full="${t}"] .repo-title`).click(), TARGET);
  await pg.waitForTimeout(900);
  const m = await pg.evaluate(() => {
    const rail = document.querySelector("#detailRail");
    const sheet = document.querySelector("#sheet");
    const rr = rail.getBoundingClientRect();
    return {
      railDisplay: getComputedStyle(rail).display,
      railW: Math.round(rr.width),
      paintedFull: rail.dataset.paintedFull || "",
      sheetOpen: !sheet.hidden,
      sheetHasDetail: !!document.querySelector("#sheetBody [data-sheet-detail]"),
      view: document.body.dataset.view || "",
    };
  });
  if (w < 1280)
    ok(`${w}px click opens detail sheet (rail hidden)`,
      m.view === "home" && m.railDisplay === "none" && m.sheetOpen && m.sheetHasDetail,
      JSON.stringify(m));
  else {
    const wantW = w >= 1440 ? 400 : 360;
    ok(`${w}px click paints visible rail ${wantW}px, no sheet`,
      m.view === "home" && m.railDisplay !== "none" && m.railW === wantW &&
      m.paintedFull === TARGET && !m.sheetOpen,
      JSON.stringify(m));
  }
  await pg.screenshot({ path: path.join(repoRoot, "screenshots", `v291-detail-${w}.png`) });
  await ctx.close();
}
/* PR19 off-home: rail computes none at rail-band width */
{
  const { ctx, pg } = await newPage({ width: 1280, height: 800 });
  await pg.goto(`http://127.0.0.1:${port}/discover`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(1200);
  const m = await pg.evaluate(() => ({
    view: document.body.dataset.view || "",
    railDisplay: getComputedStyle(document.querySelector("#detailRail")).display,
  }));
  ok("1280 off-home (discover) rail display none",
    m.view === "discover" && m.railDisplay === "none", JSON.stringify(m));
  await pg.screenshot({ path: path.join(repoRoot, "screenshots", "v291-offhome-1280.png") });
  await ctx.close();
}

/* PR20: dark card surface values + paint-only geometry */
const rects = {};
for (const theme of ["dark", "light"]) {
  const { ctx, pg } = await newPage({ width: 390, height: 844 }, theme);
  await gotoCard(pg);
  const m = await pg.evaluate((t) => {
    const card = document.querySelector(`.card[data-full="${t}"]`);
    const cs = getComputedStyle(card, "::before");
    const r = (el) => { const b = el.getBoundingClientRect();
      return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
    return {
      before: { content: cs.content, position: cs.position,
        pointerEvents: cs.pointerEvents, opacity: cs.opacity,
        borderTopWidth: cs.borderTopWidth, borderTopStyle: cs.borderTopStyle,
        borderTopColor: cs.borderTopColor, backgroundImage: cs.backgroundImage,
        top: cs.top, right: cs.right, bottom: cs.bottom, left: cs.left },
      card: r(card), media: r(card.querySelector(".media")),
      info: r(card.querySelector(".card-info")),
    };
  }, TARGET);
  rects[theme] = m;
  console.log(theme, JSON.stringify(m));
  await pg.screenshot({ path: path.join(repoRoot, "screenshots", `v291-card-${theme}-390.png`) });
  await ctx.close();
}
{
  const b = rects.dark.before;
  const alpha = (() => {
    const m = b.borderTopColor.match(/\/\s*([\d.]+)\)/) ||
      b.borderTopColor.match(/rgba\([^)]*,\s*([\d.]+)\)/);
    return m ? parseFloat(m[1]) : null;
  })();
  ok("dark card ::before surface values (opacity/inset/border alpha/gradient)",
    b.content !== "none" && b.position === "absolute" &&
    b.pointerEvents === "none" && b.opacity === "1" &&
    b.top === "8px" && b.right === "8px" && b.bottom === "8px" && b.left === "8px" &&
    b.borderTopWidth === "1px" && b.borderTopStyle === "solid" &&
    alpha !== null && Math.abs(alpha - 0.36) <= 0.01 &&
    b.backgroundImage.includes("linear-gradient"),
    JSON.stringify({ ...b, alpha }));
}
ok("light card has no ::before surface", rects.light.before.content === "none",
  JSON.stringify(rects.light.before));
ok("card/media/info geometry identical dark vs light",
  JSON.stringify([rects.dark.card, rects.dark.media, rects.dark.info]) ===
  JSON.stringify([rects.light.card, rects.light.media, rects.light.info]),
  `dark=${JSON.stringify(rects.dark.card)} light=${JSON.stringify(rects.light.card)}`);

/* Settings: every sub-page shows exactly its own card */
for (const sec of ["qr", "review", "trTest", "blocked"]) {
  const { ctx, pg } = await newPage({ width: 390, height: 844 }, "dark",
    { holdReview: sec === "review" });
  await pg.goto(`http://127.0.0.1:${port}/settings?section=${sec}`,
    { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(1200);
  const read = () => pg.evaluate(() => {
    const vis = (sel) => [...document.querySelectorAll(sel)]
      .filter((e) => getComputedStyle(e).display !== "none")
      .map((e) => e.dataset.sec || "(none)");
    return {
      head: document.querySelector(".page-shell-title")?.textContent ?? null,
      visCards: vis(".settings-wrap > .settings-card[data-sec]"),
      visTitles: vis(".settings-wrap > .settings-title[data-sec]"),
      cardText: document.querySelector("#reviewCard")?.textContent ?? null,
      btnText: document.querySelector("#settingsReview")?.textContent ?? null,
    };
  });
  let m = await read();
  ok(`settings ${sec} shows exactly its card, other secs compute none`,
    JSON.stringify(m.visCards) === JSON.stringify([sec]) &&
    m.visTitles.length === 0, JSON.stringify(m));
  if (sec === "review") {
    /* button exact while the queue load is in flight (it is
       replaced by the result), then empty text exact */
    const btnBefore = m.btnText, headBefore = m.head;
    await pg.waitForTimeout(2200);
    m = await read();
    ok("review head/button/empty exact text, no bare check",
      headBefore === "待审核评论" && btnBefore === "加载待审核" &&
      m.cardText === "没有待审核评论", JSON.stringify({ headBefore, btnBefore, m }));
    await pg.screenshot({ path: path.join(repoRoot, "screenshots", "v291-settings-review.png") });
  }
  await ctx.close();
}

/* Topics label present WITH chips (not optional) */
{
  const { ctx, pg } = await newPage({ width: 390, height: 844 });
  await gotoCard(pg);
  await pg.evaluate((t) => document.querySelector(
    `.card[data-full="${t}"] .repo-title`).click(), TARGET);
  await pg.waitForTimeout(900);
  const m = await pg.evaluate(() => {
    const labels = [...document.querySelectorAll("#sheetBody .sheet-label")]
      .map((e) => e.textContent);
    const chips = [...document.querySelectorAll("#sheetBody .who-tags .topic")]
      .map((e) => e.textContent.trim()).filter(Boolean);
    return { labels, chips };
  });
  ok("detail topics carry the exact 话题 label with chips",
    m.labels.includes("话题") && m.chips.length >= 1, JSON.stringify(m));
  await pg.screenshot({ path: path.join(repoRoot, "screenshots", "v291-detail-topics-390.png") });
  await ctx.close();
}

/* Short stage: dots never overlap slide text */
for (const [w, h] of [[360, 520], [360, 600], [375, 640], [390, 680]]) {
  const { ctx, pg } = await newPage({ width: w, height: h });
  await gotoCard(pg);
  /* the dots-on-text surface is the info (smart) slide */
  await pg.evaluate((t) => {
    const card = document.querySelector(`.card[data-full="${t}"]`);
    const car = card.querySelector(".carousel");
    const info = card.querySelector(".slide-info");
    if (car && info) car.scrollLeft = info.offsetLeft;
  }, TARGET);
  await pg.waitForTimeout(700);
  const m = await pg.evaluate((t) => {
    const card = document.querySelector(`.card[data-full="${t}"]`);
    const dots = card.querySelector(".carousel-dots");
    if (!dots) return { error: "no dots" };
    const dr = dots.getBoundingClientRect();
    const dcs = getComputedStyle(dots);
    const mr = card.querySelector(".media").getBoundingClientRect();
    const infoSlide = card.querySelector(".slide-info .info-slide");
    /* visible text-bearing elements in the media stage */
    const overlaps = [];
    const clipped = [];
    for (const el of card.querySelectorAll(".media *")) {
      const direct = [...el.childNodes].some(
        (n) => n.nodeType === 3 && n.textContent.trim());
      if (!direct) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const ix = Math.min(dr.right, r.right) - Math.max(dr.left, r.left);
      const iy = Math.min(dr.bottom, r.bottom) - Math.max(dr.top, r.top);
      if (ix > 0 && iy > 0)
        overlaps.push({ cls: el.className, text: el.textContent.trim().slice(0, 24),
          ix: Math.round(ix), iy: Math.round(iy) });
      /* info-slide text must sit inside the stage, not clip */
      if (infoSlide && infoSlide.contains(el) &&
          r.left >= mr.left && r.right <= mr.right + 1 &&
          (r.top < mr.top - 1 || r.bottom > mr.bottom + 1))
        clipped.push({ cls: el.className, text: el.textContent.trim().slice(0, 24),
          top: Math.round(r.top - mr.top), bottom: Math.round(r.bottom - mr.top),
          mediaH: Math.round(mr.height) });
    }
    return { dots: [Math.round(dr.x), Math.round(dr.y),
        Math.round(dr.width), Math.round(dr.height)],
      transform: dcs.transform,
      padTop: infoSlide ? getComputedStyle(infoSlide).paddingTop : null,
      overlaps, clipped };
  }, TARGET);
  ok(`short ${w}x${h} dots clear of slide text, text inside stage`,
    !m.error && m.overlaps.length === 0 && m.clipped.length === 0 &&
    m.padTop === "20px", JSON.stringify(m));
  await pg.screenshot({ path: path.join(repoRoot, "screenshots", `v291-smart-${w}x${h}.png`) });
  await ctx.close();
}
await browser.close();
srv.close();
console.log(fails ? `V291 MEASURE FAIL ${fails}` : "V291 MEASURE PASS");
process.exit(fails ? 1 : 0);

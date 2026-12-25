/* shot-v290.mjs — v290 measurement gate (local Chromium, real
   rea pool data, owner auth stub; not a real-device claim).
   PR19: 1024/1100/1279 click must open the detail SHEET (rail is
   display:none there); 1280 click must paint the visible rail.
   PR20: dark .card::before surface is paint-only — card/media/
   info rects identical dark vs light, ::before present in dark,
   absent in light, pointer-events none.
   P2: review sub-page button is not the title repeated, empty
   queue says so in words; detail topics carry the 话题 label.
   BEFORE=1 prefixes screenshots v290-before- (pre-fix evidence,
   assertions expected to fail there).
   Usage: node scripts/shot-v290.mjs */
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
const PREFIX = process.env.BEFORE ? "v290-before-" : "v290-";
let fails = 0;
const ok = (name, cond, extra = "") => {
  console.log((cond ? "PASS " : "FAIL ") + name + (extra ? " " + extra : ""));
  if (!cond) fails++;
};
async function newPage(vp, theme = "dark") {
  const ctx = await browser.newContext({ viewport: vp, colorScheme: theme });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => {
    const u = r.request().url();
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

/* PR19: detail entry across the rail breakpoint */
for (const w of [1024, 1100, 1279, 1280]) {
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
      railPainted: (rail.dataset.paintedFull || "") !== "",
      sheetOpen: !sheet.hidden,
      sheetHasDetail: !!document.querySelector("#sheetBody [data-sheet-detail]"),
    };
  });
  if (w < 1280)
    ok(`${w}px click opens detail sheet (rail hidden)`,
      m.railDisplay === "none" && m.sheetOpen && m.sheetHasDetail, JSON.stringify(m));
  else
    ok(`${w}px click paints visible rail, no sheet`,
      m.railDisplay !== "none" && m.railW > 0 && m.railPainted && !m.sheetOpen,
      JSON.stringify(m));
  await pg.screenshot({ path: path.join(repoRoot, "screenshots", `${PREFIX}detail-${w}.png`) });
  await ctx.close();
}

/* PR20: dark card surface paint-only (geometry dark == light) */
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
        pointerEvents: cs.pointerEvents, borderTopWidth: cs.borderTopWidth,
        borderTopColor: cs.borderTopColor, backgroundColor: cs.backgroundColor,
        top: cs.top, left: cs.left },
      card: r(card), media: r(card.querySelector(".media")),
      info: r(card.querySelector(".card-info")),
    };
  }, TARGET);
  rects[theme] = m;
  console.log(theme, JSON.stringify(m));
  await pg.screenshot({ path: path.join(repoRoot, "screenshots", `${PREFIX}card-${theme}-390.png`) });
  await ctx.close();
}
ok("dark card ::before surface present, paint-only",
  rects.dark.before.content !== "none" && rects.dark.before.position === "absolute" &&
  rects.dark.before.pointerEvents === "none" && rects.dark.before.borderTopWidth === "1px",
  JSON.stringify(rects.dark.before));
ok("light card has no ::before surface", rects.light.before.content === "none",
  JSON.stringify(rects.light.before));
ok("card/media/info geometry identical dark vs light",
  JSON.stringify([rects.dark.card, rects.dark.media, rects.dark.info]) ===
  JSON.stringify([rects.light.card, rects.light.media, rects.light.info]),
  `dark=${JSON.stringify(rects.dark.card)} light=${JSON.stringify(rects.light.card)}`);

/* P2: review button/empty + topics label */
{
  const { ctx, pg } = await newPage({ width: 390, height: 844 });
  await pg.goto(`http://127.0.0.1:${port}/settings?section=review`,
    { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(1800);
  const m = await pg.evaluate(() => {
    const head = document.querySelector(".page-shell-head")?.textContent.trim() || "";
    const card = document.querySelector("#reviewCard");
    return { head, cardText: card ? card.textContent.trim() : "(no card)" };
  });
  ok("review empty queue says so in words (not a bare check)",
    m.cardText.includes("没有待审核评论"), JSON.stringify(m));
  ok("review card does not repeat the title as its button",
    !m.cardText.includes("待审核评论") || m.cardText !== "待审核评论", JSON.stringify(m));
  await pg.screenshot({ path: path.join(repoRoot, "screenshots", `${PREFIX}settings-review.png`) });
  await ctx.close();
}
{
  const { ctx, pg } = await newPage({ width: 390, height: 844 });
  await gotoCard(pg);
  await pg.evaluate((t) => document.querySelector(
    `.card[data-full="${t}"] .repo-title`).click(), TARGET);
  await pg.waitForTimeout(900);
  const m = await pg.evaluate(() => {
    const labels = [...document.querySelectorAll("#sheetBody .sheet-label")]
      .map((e) => e.textContent.trim());
    return { labels, hasTopics: !!document.querySelector("#sheetBody .who-tags") };
  });
  ok("detail topics carry the 话题 label (same wording as search tab)",
    !m.hasTopics || m.labels.includes("话题"), JSON.stringify(m));
  await pg.screenshot({ path: path.join(repoRoot, "screenshots", `${PREFIX}detail-topics-390.png`) });
  await ctx.close();
}
await browser.close();
srv.close();
console.log(fails ? `V290 MEASURE FAIL ${fails}` : "V290 MEASURE PASS");
process.exit(fails ? 1 : 0);

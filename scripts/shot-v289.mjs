/* shot-v289.mjs — v289 review-blocker measurement gate.
   B2: settings sub-pages qr/blocked/trTest/review must show
   EXACTLY ONE visible card and the section title once (v288
   showed 11 cards: [hidden] lost the cascade to display:flex,
   plus a duplicated <h3>). Review is measured on a cold deep
   link with an owner auth stub (identity resolves after route).
   P2: short-stage carousel dots must not overlap the smart
   command bar; short-stage topics chips must be whole (fully
   inside topics box + slide) or absent — never half a chip.
   Topics are measured on the real rea card with the command
   bar removed in-DOM (simulating a no-install-command item,
   same topics) and with sparse/thin density forced.
   Usage: node scripts/shot-v289.mjs */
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

async function newPage(vp) {
  const ctx = await browser.newContext({ viewport: vp, colorScheme: "dark" });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/,
    (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => {
    const u = r.request().url();
    const body = u.includes("/api/auth/me")
      ? { configured: true, user: { id: 269614376, login: "octocat", avatar: "" }, starred: [] }
      : { configured: true, user: null, items: [], comments: [],
          count: 0, held: [], held_total: 0 };
    r.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  });
  await pg.addInitScript(() => {
    localStorage.setItem("gitgit:theme", "dark");
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:qrGuideSeenUids", "[269614376]");
    localStorage.setItem("gitgit:langPref", "zh");
  });
  return { ctx, pg };
}

/* B2: four sub-pages, cold deep link, visible cards == 1 */
for (const sec of ["qr", "blocked", "trTest", "review"]) {
  const { ctx, pg } = await newPage({ width: 390, height: 844 });
  await pg.goto(`http://127.0.0.1:${port}/settings?section=${sec}`,
    { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(1800);
  const m = await pg.evaluate(() => {
    const vis = (el) => {
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      return cs.display !== "none" && cs.visibility !== "hidden" &&
        r.width > 0 && r.height > 0;
    };
    const cards = [...document.querySelectorAll(".settings-wrap > .settings-card")];
    const titles = [...document.querySelectorAll(".settings-wrap > .settings-title")];
    const head = document.querySelector(".page-shell-head");
    return {
      visCards: cards.filter(vis).length,
      visSecs: cards.filter(vis).map((c) => c.dataset.sec || "(none)"),
      hiddenButVisible: cards.filter((c) => c.hidden && vis(c)).length,
      visTitles: titles.filter(vis).map((t) => t.textContent.trim()),
      headText: head ? head.textContent.trim() : "(no head)",
    };
  });
  ok(`settings ${sec} visible cards == 1`,
    m.visCards === 1 && m.visSecs[0] === sec && m.hiddenButVisible === 0,
    JSON.stringify(m));
  ok(`settings ${sec} title once (head only)`,
    m.visTitles.length === 0 && m.headText.length > 0, m.headText);
  await pg.screenshot({ path: path.join(repoRoot, "screenshots",
    `v289-settings-${sec}.png`) });
  await ctx.close();
}

/* P2: dots vs command bar + topics wholeness, short stages */
const TARGET = "morluto/rea";
for (const vp of [{ width: 360, height: 600 }, { width: 375, height: 640 },
                  { width: 390, height: 680 }, { width: 320, height: 568 },
                  { width: 375, height: 844 }]) {
  const { ctx, pg } = await newPage(vp);
  await pg.goto(`http://127.0.0.1:${port}/?repo=${encodeURIComponent(TARGET)}`,
    { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(`.card[data-full="${TARGET}"] .info-smart`,
    { timeout: 20000 });
  await pg.evaluate((t) => {
    const card = document.querySelector(`.card[data-full="${t}"]`);
    card.scrollIntoView({ block: "start", behavior: "instant" });
    const car = card.querySelector(".carousel");
    const slides = [...car.querySelectorAll(".slide")];
    const idx = slides.findIndex((s) => s.querySelector(".info-smart"));
    car.scrollLeft = idx * car.clientWidth;
  }, TARGET);
  await pg.waitForTimeout(500);
  const m = await pg.evaluate((t) => {
    const card = document.querySelector(`.card[data-full="${t}"]`);
    const media = card.querySelector(".media").getBoundingClientRect();
    const dots = card.querySelector(".carousel-dots").getBoundingClientRect();
    const cmd = card.querySelector(".info-smart .install-cmd")
      .getBoundingClientRect();
    const overlap = !(dots.bottom <= cmd.top || dots.top >= cmd.bottom ||
      dots.right <= cmd.left || dots.left >= cmd.right);
    return { mediaH: Math.round(media.height),
      dots: { top: Math.round(dots.top), bottom: Math.round(dots.bottom) },
      cmd: { top: Math.round(cmd.top), bottom: Math.round(cmd.bottom) },
      overlap };
  }, TARGET);
  ok(`${vp.width}x${vp.height} dots clear of command bar`,
    !m.overlap, JSON.stringify(m));
  if ([600, 640, 680].includes(vp.height))
    await pg.screenshot({ path: path.join(repoRoot, "screenshots",
      `v289-smart-${vp.width}x${vp.height}.png`) });
  /* topics: no-command simulation + forced density variants */
  for (const density of ["", "info-sparse", "info-thin"]) {
    const tm = await pg.evaluate(({ t, density }) => {
      const card = document.querySelector(`.card[data-full="${t}"]`);
      const slide = card.querySelector(".info-smart");
      slide.classList.remove("info-sparse", "info-thin");
      if (density) slide.classList.add(density);
      const cmd = slide.querySelector(".install-cmd");
      if (cmd) cmd.dataset.savedDisplay = cmd.style.display, cmd.remove();
      const topics = slide.querySelector(".info-topics");
      const tr = topics.getBoundingClientRect();
      const sr = slide.getBoundingClientRect();
      const disp = getComputedStyle(topics).display;
      const chips = [...topics.querySelectorAll(".topic-chip")].map((c) => {
        const r = c.getBoundingClientRect();
        const intersects = disp !== "none" && r.bottom > tr.top &&
          r.top < tr.bottom && r.right > tr.left && r.left < tr.right;
        const whole = r.top >= tr.top - 1 && r.bottom <= tr.bottom + 1 &&
          r.left >= tr.left - 1 && r.right <= tr.right + 1 &&
          r.bottom <= sr.bottom + 1 && r.top >= sr.top - 1;
        return { text: c.textContent, intersects, whole };
      });
      return { disp, topicsH: Math.round(tr.height),
        partial: chips.filter((c) => c.intersects && !c.whole),
        visible: chips.filter((c) => c.intersects).length };
    }, { t: TARGET, density });
    ok(`${vp.width}x${vp.height} topics ${density || "plain"} no half chip`,
      tm.partial.length === 0, JSON.stringify(tm));
  }
  await ctx.close();
}
await browser.close();
srv.close();
console.log(fails ? `V289 MEASURE FAIL ${fails}` : "V289 MEASURE PASS");
process.exit(fails ? 1 : 0);

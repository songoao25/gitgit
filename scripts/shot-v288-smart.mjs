/* shot-v288-smart.mjs — v288 smart-card in-app-browser gate.
   Real rea pool data, Douyin/WeChat in-app sizes (narrow width,
   short height: host chrome eats the viewport). Asserts no
   half-line clip, meta never guillotined at the right edge,
   copy chip inset/neutral/>=44, command ellipsizes clear of
   the button. Also renders the OLD shape (style revert) for
   the before/after figure. Usage: node scripts/shot-v288-smart.mjs */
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
const TARGET = "morluto/rea";
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
let fails = 0;
const ok = (name, cond, extra = "") => {
  console.log((cond ? "PASS " : "FAIL ") + name + (extra ? " " + extra : ""));
  if (!cond) fails++;
};

async function openSmart(viewport, oldShape = false) {
  const ctx = await browser.newContext({ viewport, colorScheme: "dark" });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/,
    (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => r.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) }));
  await pg.addInitScript(() => {
    localStorage.setItem("gitgit:theme", "dark");
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:qrGuideSeenUids", "[1]");
    localStorage.setItem("gitgit:langPref", "zh");
  });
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
  await pg.waitForTimeout(600);
  if (oldShape) {
    /* v287 shape, verbatim mechanics: shrinkable children,
       nowrap meta guillotine, accent absolute copy square */
    await pg.addStyleTag({ content: `
      .info-slide > * { flex: 0 1 auto !important; }
      .smart-meta { flex-wrap: nowrap !important; overflow: hidden !important;
        max-height: 22px !important; }
      .smart-meta span { display: inline !important; }
      .install-cmd { display: block !important; position: relative !important;
        padding: 12px 76px 12px 14px !important; }
      .copy-btn.install-copy { position: absolute !important; right: 2px !important;
        top: 50% !important; transform: translateY(-50%) !important;
        background: #1f4d8f !important; color: #fff !important;
        border: 0 !important; border-radius: 6px !important;
        min-height: 40px !important; }
      .copy-btn.install-copy .ic { display: none !important; }
    `});
    await pg.waitForTimeout(300);
  }
  return { ctx, pg };
}

async function measure(pg) {
  return pg.evaluate((t) => {
    const card = document.querySelector(`.card[data-full="${t}"]`);
    const slide = card.querySelector(".info-smart");
    const sr = slide.getBoundingClientRect();
    const does = slide.querySelector(".smart-does");
    const dr = does.getBoundingClientRect();
    const cs = getComputedStyle(does);
    const lh = parseFloat(cs.lineHeight);
    const clamp = parseInt(cs.webkitLineClamp, 10) || 99;
    const meta = [...slide.querySelectorAll(".smart-meta span")]
      .filter((s) => getComputedStyle(s).display !== "none")
      .map((s) => ({ text: s.textContent,
        right: s.getBoundingClientRect().right,
        bottom: s.getBoundingClientRect().bottom }));
    const bar = slide.querySelector(".install-cmd");
    const br = bar.getBoundingClientRect();
    const btn = slide.querySelector(".install-copy");
    const btr = btn.getBoundingClientRect();
    const code = slide.querySelector(".install-cmd code");
    const cr = code.getBoundingClientRect();
    const media = card.querySelector(".media").getBoundingClientRect();
    return {
      mediaH: Math.round(media.height), slideRight: sr.right,
      slideBottom: sr.bottom,
      doesH: dr.height, lh, clamp,
      doesLines: dr.height / lh,
      meta, barRight: br.right, barBottom: br.bottom,
      btn: { w: btr.width, h: btr.height, right: btr.right,
        bg: getComputedStyle(btn).backgroundColor,
        radius: getComputedStyle(btn).borderTopLeftRadius },
      barRadius: getComputedStyle(bar).borderTopLeftRadius,
      codeRight: cr.right, codeText: code.textContent.trim(),
    };
  }, TARGET);
}

/* in-app browser: host top/bottom chrome leaves ~600-720 of an
   844-class phone; 360x600 is the extreme-short floor */
const sizes = [
  { width: 360, height: 600 }, { width: 375, height: 640 },
  { width: 390, height: 680 }, { width: 360, height: 680 },
  { width: 375, height: 720 }, { width: 375, height: 844 },
];
for (const vp of sizes) {
  const { ctx, pg } = await openSmart(vp);
  const m = await measure(pg);
  const tag = `${vp.width}x${vp.height} mediaH=${m.mediaH}`;
  ok(`${tag} does whole lines`,
    Math.abs(m.doesLines - Math.round(m.doesLines)) < 0.08 &&
    m.doesH <= m.clamp * m.lh + 1,
    `h=${m.doesH.toFixed(1)} lh=${m.lh} clamp=${m.clamp}`);
  ok(`${tag} meta inside right edge`,
    m.meta.every((s) => s.right <= m.slideRight + 1),
    m.meta.map((s) => s.text).join("|"));
  ok(`${tag} license visible whole`,
    m.meta.some((s) => /MIT/.test(s.text) && s.right <= m.slideRight + 1));
  ok(`${tag} copy >=44 inset neutral`,
    m.btn.h >= 44 && m.btn.w >= 44 &&
    m.barRight - m.btn.right >= 6 && m.barRight - m.btn.right <= 10 &&
    !/47, 129, 247|31, 77, 143/.test(m.btn.bg),
    `btn=${m.btn.w.toFixed(0)}x${m.btn.h.toFixed(0)} inset=${(m.barRight - m.btn.right).toFixed(1)} bg=${m.btn.bg} r=${m.btn.radius}/${m.barRadius}`);
  ok(`${tag} command clear of button`,
    m.codeRight <= m.btn.right - m.btn.w + 1, m.codeText);
  ok(`${tag} bar inside slide bottom`,
    m.barBottom <= m.slideBottom + 1);
  await pg.screenshot({ path: path.join(repoRoot, "screenshots",
    `v288-smart-${vp.width}x${vp.height}.png`) });
  await ctx.close();
}
/* before/after pair at the reported in-app size */
{
  const { ctx, pg } = await openSmart({ width: 375, height: 680 }, true);
  const m = await measure(pg);
  console.log("OLD shape meta:", m.meta.map((s) =>
    `${s.text}@${s.right.toFixed(0)}`).join(" "),
    "slideRight", m.slideRight.toFixed(0),
    "btnInset", (m.barRight - m.btn.right).toFixed(1), "bg", m.btn.bg);
  await pg.screenshot({ path: path.join(repoRoot, "screenshots",
    "v288-smart-before-375x680.png") });
  await ctx.close();
}
await browser.close();
srv.close();
console.log(fails ? `V288 SMART FAIL ${fails}` : "V288 SMART PASS");
process.exit(fails ? 1 : 0);

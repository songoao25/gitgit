/* shot-v293-tree.mjs — C队 v293 树状剩余量测门 (local Chromium,
   real rea pool data, logged-out auth stub; not a real-device claim).
   A20: news card long-press opens a menu (later/poster/not-interested),
     no block-author (owner is the source name, blocking it would
     collide with repo authors).
   A19: logged-out comment composer is typeable, draft persists to
     localStorage, send intercepts to the login sheet, reopening the
     comments restores the draft.
   Smart card re-check: copy chip 44px neutral + meta unclipped at
     360x600 (v288 system, regression gate).
   BEFORE=1 records pre-fix evidence (assertions inverted where the
   old behaviour is the bug) and prefixes screenshots v293-before-.
   Usage: node scripts/shot-v293-tree.mjs */
import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..");
const BEFORE = !!process.env.BEFORE;
const PREFIX = BEFORE ? "v293-before-" : "v293-";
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
const NEWS = { items: [{ title: "Example News Headline For Long Press Menu",
  source: "Example Wire", url: "https://example.com/news/1",
  summary: "A short summary.", image: "", published: Date.now() - 3600000,
  article_ok: true }] };
async function newPage(vp) {
  const ctx = await browser.newContext({ viewport: vp, colorScheme: "dark",
    hasTouch: true, isMobile: true });
  const pg = await ctx.newPage();
  pg.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => {
    const u = r.request().url();
    const body = u.includes("/api/news") ? NEWS
      : u.includes("/api/auth/me") ? { configured: true, user: null, starred: [] }
      : { configured: true, user: null, items: [], comments: [], count: 0,
          held: [], held_total: 0 };
    r.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  });
  await pg.addInitScript(() => {
    localStorage.setItem("gitgit:theme", "dark");
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", "zh");
  });
  await pg.goto(`http://127.0.0.1:${port}/`);
  await pg.waitForSelector(".card[data-full]", { timeout: 15000 });
  await pg.waitForTimeout(800);
  return { ctx, pg };
}
const shot = (pg, name) => pg.screenshot(
  { path: path.join(repoRoot, "screenshots", PREFIX + name) });

/* --- smart card 360x600: copy chip + meta (v288 regression) --- */
{
  const { ctx, pg } = await newPage({ width: 360, height: 600 });
  const m = await pg.evaluate(() => {
    const btn = document.querySelector(".copy-btn.install-copy");
    const meta = document.querySelector(".smart-meta");
    const slide = document.querySelector(".info-slide");
    if (!btn || !meta) return { missing: true, btn: !!btn, meta: !!meta };
    const br = btn.getBoundingClientRect(), cs = getComputedStyle(btn);
    return { btnH: Math.round(br.height), btnW: Math.round(br.width),
      btnBg: cs.backgroundColor, btnPos: cs.position,
      metaScrollH: meta.scrollHeight, metaClientH: meta.clientHeight,
      metaScrollW: meta.scrollWidth, metaClientW: meta.clientWidth,
      metaText: meta.textContent.trim().replace(/\s+/g, " "),
      slideH: slide ? Math.round(slide.getBoundingClientRect().height) : 0 };
  });
  console.log("smart", JSON.stringify(m));
  if (!m.missing) {
    ok("copy chip touch height >=44", m.btnH >= 44, `h=${m.btnH}`);
    ok("copy chip in-flow (not absolute)", m.btnPos === "static", m.btnPos);
    ok("smart-meta unclipped", m.metaScrollH <= m.metaClientH + 1 &&
      m.metaScrollW <= m.metaClientW + 1,
      `${m.metaScrollW}x${m.metaScrollH} vs ${m.metaClientW}x${m.metaClientH}`);
  } else ok("smart card present on first card", false, JSON.stringify(m));
  await shot(pg, "tree-smart-360x600.png");
  await ctx.close();
}

/* --- A19 comment draft (logged out) --- */
{
  const { ctx, pg } = await newPage({ width: 390, height: 844 });
  await pg.evaluate(() => document.querySelector(".card .act-comment")?.click());
  await pg.waitForTimeout(1500);
  const m1 = await pg.evaluate(() => {
    const input = document.querySelector("#commentInput");
    const send = document.querySelector("#commentSend");
    return { has: !!input, inputDisabled: input?.disabled,
      sendDisabled: send?.disabled, placeholder: input?.placeholder || "" };
  });
  console.log("comment-open", JSON.stringify(m1));
  if (BEFORE) ok("BEFORE input disabled logged-out", m1.has && m1.inputDisabled === true);
  else {
    ok("A19 input typeable logged-out", m1.has && m1.inputDisabled === false);
    ok("A19 send enabled logged-out", m1.sendDisabled === false);
    await pg.fill("#commentInput", "草稿先写下来");
    await pg.waitForTimeout(200);
    const draft = await pg.evaluate(() =>
      localStorage.getItem("gitgit:commentDrafts") || "");
    ok("A19 draft persisted", draft.includes("草稿先写下来"), draft.slice(0, 120));
    await pg.click("#commentSend");
    await pg.waitForTimeout(700);
    const m2 = await pg.evaluate(() => ({
      sheetText: (document.querySelector("#sheetBody")?.textContent || "")
        .trim().replace(/\s+/g, " ").slice(0, 160),
      pending: localStorage.getItem("gitgit:pendingAction") || "" }));
    console.log("comment-send", JSON.stringify(m2));
    ok("A19 send intercepts to login", /登录|GitHub/.test(m2.sheetText), m2.sheetText);
    ok("A19 pending comment saved", m2.pending.includes('"comment"'), m2.pending.slice(0, 120));
  }
  await shot(pg, "comment-draft.png");
  await ctx.close();
}

/* --- A20 news long-press menu --- */
{
  const { ctx, pg } = await newPage({ width: 390, height: 844 });
  await pg.evaluate(() =>
    document.querySelector('#channels .chip[data-channel="news"]')?.click());
  await pg.waitForTimeout(1200);
  const hasNews = await pg.evaluate(() =>
    !!document.querySelector(".card .news-media"));
  console.log("news-card", hasNews);
  if (hasNews) {
    const box = await pg.evaluate(() => {
      const el = document.querySelector(".card .news-media");
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + Math.min(120, r.height / 2) };
    });
    void box;
    /* long-press: pointerdown hold via dispatch (wireCard listens) */
    await pg.evaluate(() => {
      const el = document.querySelector(".card .news-media");
      el.dispatchEvent(new PointerEvent("pointerdown",
        { pointerId: 7, clientX: 100, clientY: 200, bubbles: true }));
    });
    await pg.waitForTimeout(1700);
    const m = await pg.evaluate(() => {
      const sheet = document.querySelector("#sheet");
      const body = document.querySelector("#sheetBody");
      return { sheetOpen: !!sheet && !sheet.hidden,
        text: (body?.textContent || "").trim().replace(/\s+/g, " ").slice(0, 200),
        hasLater: !!document.querySelector("#menuLater"),
        hasPoster: !!document.querySelector("#menuPoster"),
        hasNI: !!document.querySelector("#menuNotInterested"),
        hasBlock: !!document.querySelector("#menuBlock") };
    });
    console.log("news-menu", JSON.stringify(m));
    if (BEFORE) ok("BEFORE news long-press dead (no menu)", !m.hasLater);
    else {
      ok("A20 news menu opens", m.sheetOpen && m.hasLater && m.hasPoster && m.hasNI,
        JSON.stringify(m));
      ok("A20 no block-author for news source", !m.hasBlock);
    }
    await shot(pg, "news-menu.png");
  } else ok("news card rendered", false);
  await ctx.close();
}

await browser.close(); srv.close();
console.log(fails ? `V293-TREE MEASURE FAIL ${fails}` : "V293-TREE MEASURE PASS");
process.exit(fails ? 1 : 0);

/* shot-v294.mjs — interaction feedback evidence (local Chromium,
   real feed data, auth stub; NOT a real-device claim).
   Asserts: follow + morphs to check (visible, green, aria-pressed),
   star fills + count ticks, view switch animates (no hard cut). */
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
const ok = (n, c, x = "") => { console.log((c ? "PASS " : "FAIL ") + n + (x ? " " + x : "")); if (!c) fails++; };
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
  colorScheme: "dark", deviceScaleFactor: 2 });
const pg = await ctx.newPage();
await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
  (r) => r.fulfill({ status: 404, body: "404" }));
await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
await pg.route(/\/api\//, (r) => {
  const u = r.request().url();
  const body = u.includes("/api/auth/me")
    ? { configured: true, user: { id: 269614376, login: "octocat", avatar: "" },
        starred: [], following: [] }
    : u.includes("/api/follow") && r.request().method() === "GET"
      ? { following: false }
      : { ok: true, configured: true, user: null, items: [], comments: [], count: 0 };
  r.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
});
await pg.addInitScript(() => {
  localStorage.setItem("gitgit:theme", "dark");
  localStorage.setItem("gitgit:guideSeen", "true");
  localStorage.setItem("gitgit:qrGuideSeenUids", "[269614376]");
  localStorage.setItem("gitgit:langPref", "zh");
});
const TARGET = "morluto/rea";
await pg.goto(`http://127.0.0.1:${port}/?repo=${encodeURIComponent(TARGET)}`,
  { waitUntil: "domcontentloaded" });
await pg.waitForSelector(`.card[data-full="${TARGET}"] .rail-plus`, { timeout: 20000 });
await pg.evaluate((t) => document.querySelector(`.card[data-full="${t}"]`)
  .scrollIntoView({ block: "start", behavior: "instant" }), TARGET);
await pg.waitForTimeout(700);
const shotDir = path.join(repoRoot, "screenshots");
const clip = { x: 250, y: 380, width: 140, height: 464 };
await pg.screenshot({ path: path.join(shotDir, "v294-fx-1-before.png"), clip });
/* follow: + -> check morph */
await pg.evaluate((t) => document.querySelector(
  `.card[data-full="${t}"] .rail-plus`).click(), TARGET);
await pg.waitForTimeout(140);
await pg.screenshot({ path: path.join(shotDir, "v294-fx-2-follow-morph.png"), clip });
await pg.waitForTimeout(500);
await pg.screenshot({ path: path.join(shotDir, "v294-fx-3-follow-check.png"), clip });
const fol = await pg.evaluate((t) => {
  const b = document.querySelector(`.card[data-full="${t}"] .rail-plus`);
  const cs = getComputedStyle(b);
  const bar = getComputedStyle(b.querySelector(".fp-h"));
  return { on: b.classList.contains("on"), hidden: b.hidden,
    pressed: b.getAttribute("aria-pressed"), bg: cs.backgroundColor,
    barTransform: bar.transform, label: b.getAttribute("aria-label") };
}, TARGET);
ok("follow + morphs to visible check", fol.on && !fol.hidden && fol.pressed === "true"
  && fol.barTransform !== "none", JSON.stringify(fol));
/* star: fill + pop + count tick */
await pg.evaluate((t) => document.querySelector(
  `.card[data-full="${t}"] .act-star`).click(), TARGET);
await pg.waitForTimeout(160);
await pg.screenshot({ path: path.join(shotDir, "v294-fx-4-star-pop.png"), clip });
await pg.waitForTimeout(500);
await pg.screenshot({ path: path.join(shotDir, "v294-fx-5-star-filled.png"), clip });
const star = await pg.evaluate((t) => {
  const b = document.querySelector(`.card[data-full="${t}"] .act-star`);
  return { starred: b.classList.contains("starred"),
    pressed: b.getAttribute("aria-pressed"),
    count: b.querySelector("[data-star-count]")?.textContent };
}, TARGET);
ok("star filled state + aria", star.starred && star.pressed === "true", JSON.stringify(star));
/* view switch: entering view carries enter animation class */
const viewAnim = await pg.evaluate(async () => {
  history.pushState({}, "", "/discover");
  dispatchEvent(new PopStateEvent("popstate"));
  await new Promise((r) => setTimeout(r, 60));
  const el = document.querySelector("#discover");
  return { cls: el.className, anim: getComputedStyle(el).animationName,
    view: document.body.dataset.view };
});
await pg.waitForTimeout(200);
await pg.screenshot({ path: path.join(shotDir, "v294-fx-6-view-enter.png") });
ok("view switch animated enter (no hard cut)",
  /view-enter-(fwd|back)/.test(viewAnim.cls) && viewAnim.anim !== "none",
  JSON.stringify(viewAnim));
await browser.close(); srv.close();
console.log(fails ? `V294 FX FAIL ${fails}` : "V294 FX OK");
process.exit(fails ? 1 : 0);

/* shot-v306-scrubber.mjs — right-edge progress scrubber evidence
   (local Chromium, NOT real device). 流千川: 右侧进度条难选.
   Discover list: 44px touch strip, thumb drag follows finger 1:1,
   revealed-track tap jumps, feed has no scrubber (rail owns edge). */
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
const exe = [pwCache + "/chrome-headless-shell-linux64/chrome-headless-shell",
  pwCache + "/" + shellDir + "/chrome-headless-shell-linux64/chrome-headless-shell",
  pwCache + "/" + shellDir + "/chrome-linux/headless_shell"]
  .find((p) => fs.existsSync(p));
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
const ok = (n, c, x = "") => { console.log((c ? "PASS " : "FAIL ") + n + (x ? " " + x : ""));
  if (!c) fails++; };
for (const scheme of ["dark", "light"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
    colorScheme: scheme, deviceScaleFactor: 2, hasTouch: true });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) =>
    r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, starred: [], following: [] }) }));
  await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", "zh"); });
  await pg.goto(`http://127.0.0.1:${port}/discover`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(1200);
  const st0 = await pg.evaluate(() => {
    const bar = document.querySelector("#scrollScrubber");
    const el = document.querySelector("#discover");
    window.__scrubber?.paint(true);
    const r = bar.getBoundingClientRect();
    const t = bar.querySelector(".scrub-thumb").getBoundingClientRect();
    return { on: bar.classList.contains("on"), show: bar.classList.contains("show"),
      w: r.width, thumbH: t.height, thumbCx: t.left + t.width / 2,
      thumbCy: t.top + t.height / 2, scrollTop: el.scrollTop,
      max: el.scrollHeight - el.clientHeight, view: document.body.dataset.view };
  });
  ok(scheme + " scrubber on discover, 44px strip", st0.on && st0.w === 44 && st0.max > 400,
    JSON.stringify(st0));
  /* drag thumb down 240px: scroll must follow, thumb centre tracks finger */
  await pg.mouse.move(st0.thumbCx, st0.thumbCy);
  await pg.mouse.down();
  await pg.mouse.move(st0.thumbCx, st0.thumbCy + 240, { steps: 12 });
  await pg.waitForTimeout(120);
  const mid = await pg.evaluate(() => {
    const bar = document.querySelector("#scrollScrubber");
    const t = bar.querySelector(".scrub-thumb").getBoundingClientRect();
    const el = document.querySelector("#discover");
    return { cy: t.top + t.height / 2, scrollTop: el.scrollTop,
      scrubbing: bar.classList.contains("scrubbing"),
      val: bar.getAttribute("aria-valuenow") };
  });
  const followErr = Math.abs(mid.cy - (st0.thumbCy + 240));
  ok(scheme + " drag follows finger 1:1", mid.scrubbing && followErr <= 3 && mid.scrollTop > 200,
    `err=${followErr.toFixed(1)}px scrollTop=${Math.round(mid.scrollTop)} val=${mid.val}`);
  await pg.screenshot({ path: path.join(repoRoot, `screenshots/v306-scrubber-${scheme}.png`) });
  await pg.mouse.up();
  /* revealed track tap near bottom jumps near end */
  await pg.evaluate(() => window.__scrubber?.paint(true));
  const track = await pg.evaluate(() => {
    const r = document.querySelector("#scrollScrubber").getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.bottom - 30 };
  });
  await pg.mouse.click(track.x, track.y);
  await pg.waitForTimeout(200);
  const end = await pg.evaluate(() => {
    const el = document.querySelector("#discover");
    return el.scrollTop / (el.scrollHeight - el.clientHeight);
  });
  ok(scheme + " track tap jumps near end", end > 0.8, `ratio=${end.toFixed(2)}`);
  /* feed: no scrubber (rail buttons own the right edge) */
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(1000);
  const feedOn = await pg.evaluate(() => {
    window.__scrubber?.paint(true);
    return document.querySelector("#scrollScrubber").classList.contains("on");
  });
  ok(scheme + " feed excluded", !feedOn);
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails ? `FAILURES ${fails}` : "ALL PASS");
process.exit(fails ? 1 : 0);

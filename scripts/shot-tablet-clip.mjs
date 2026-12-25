/* shot-tablet-clip.mjs — #17 card bottom-clip gate (local
   Chromium, real feed.json pool data; not a real-device claim).
   Tablet portrait 700-1023: the static rail row used to land
   16px past the card bottom (scrollHeight +40). Asserts every
   rendered card's rail/tags/info stay inside the card and the
   card does not overflow, across the band + phone/desktop
   neighbours. Grid is the single 档数口径 (v293): 7 widths
   x 3 heights = 21 viewports, same grid the clearance doc
   and overview quote — the old 9-viewport gate under-ran
   the claimed 21. Usage: node scripts/shot-tablet-clip.mjs */
import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "site");
const { chromium } = createRequire(
  process.env.HOME + "/workspace/tools/playwright-pkg/package.json")("playwright-core");
const pwCache = process.env.HOME + "/.cache/ms-playwright";
const shellDir = fs.readdirSync(pwCache)
  .filter((d) => d.startsWith("chromium_headless_shell-")).sort().at(-1);
const exe = ["/chrome-headless-shell-linux64/chrome-headless-shell",
  "/chrome-linux/headless_shell"]
  .map((s) => pwCache + "/" + shellDir + s).find((p) => fs.existsSync(p));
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
const WIDTHS = [390, 700, 760, 820, 900, 1023, 1280];
const HEIGHTS = [700, 800, 900];
const GRID = WIDTHS.flatMap((w) => HEIGHTS.map((h) => [w, h]));
console.log(`#17 clip grid ${GRID.length} viewports (${WIDTHS.length} widths x ${HEIGHTS.length} heights)`);
for (const [w, h] of GRID) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: "dark" });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: null, items: [], comments: [], count: 0 }) }));
  await pg.addInitScript(() => {
    localStorage.setItem("gitgit:theme", "dark");
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", "zh");
  });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card .repo-title", { timeout: 20000 });
  await pg.waitForTimeout(500);
  const m = await pg.evaluate(() => [...document.querySelectorAll(".card")]
    .slice(0, 6).map((c) => {
      const r = c.getBoundingClientRect();
      const bottom = (s) => { const e = c.querySelector(s);
        return e && e.getBoundingClientRect().height
          ? Math.round(e.getBoundingClientRect().bottom - r.top) : null; };
      return { h: Math.round(r.height), scrollH: c.scrollHeight,
        rail: bottom(".rail-actions"), tags: bottom(".topic-row"),
        info: bottom(".card-info") };
    }));
  const bad = m.filter((c) => c.scrollH > c.h + 1 ||
    [c.rail, c.tags, c.info].some((b) => b !== null && b > c.h + 1));
  console.log(`${bad.length ? "FAIL" : "PASS"} #17 clip ${w}x${h}`,
    JSON.stringify(m[0]), bad.length ? JSON.stringify(bad) : "");
  if (bad.length) fails++;
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails ? `${fails} FAIL` : "all #17 clip checks OK");
process.exit(fails ? 1 : 0);

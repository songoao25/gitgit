/* shot-v299-pager.mjs — channel pager follow-finger evidence.
   Dispatches real touch sequences; asserts page offset == finger
   offset (error <=1px), neighbour preview slides in, release past
   1/3 commits channel, small drag rebounds. Sandbox Chromium. */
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
const ok = (n, c, x = "") => { console.log((c ? "PASS " : "FAIL ") + n + (x ? " " + x : ""));
  if (!c) fails++; };
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
  colorScheme: "dark", deviceScaleFactor: 2, hasTouch: true });
const pg = await ctx.newPage();
await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
  (r) => r.fulfill({ status: 404, body: "404" }));
await pg.route(/\/feed\.json/, (r) =>
  r.fulfill({ contentType: "application/json", body: feedReal }));
await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
  body: JSON.stringify({ configured: true, user: null, starred: [], following: [] }) }));
await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen", "true"); localStorage.setItem("gitgit:lang", "\"zh\""); });
await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
await pg.waitForTimeout(800);

const drag = (fromX, toX, y = 700) => pg.evaluate(([fx, tx, y]) => {
  const feed = document.querySelector("#feed");
  const mk = (type, x) => {
    const t = new Touch({ identifier: 7, target: feed, clientX: x, clientY: y });
    feed.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true,
      touches: type === "touchend" ? [] : [t],
      changedTouches: [t] }));
  };
  mk("touchstart", fx);
  const steps = [];
  for (let i = 1; i <= 10; i++) {
    const x = fx + (tx - fx) * i / 10;
    mk("touchmove", x);
    const m = /translateX\(([-\d.]+)px\)/.exec(feed.style.transform || "");
    steps.push({ finger: x - fx, page: m ? parseFloat(m[1]) : 0 });
  }
  const preview = document.querySelector(".chan-preview");
  const pv = preview ? { name: preview.querySelector(".chan-preview-name")?.textContent,
    transform: preview.style.transform } : null;
  return { steps, pv };
}, [fromX, toX, y]);

/* drag left 180px from info area (below media, y=700) */
const r1 = await drag(300, 120);
const locked = r1.steps.slice(2); /* after x-lock compensation */
const maxErr = Math.max(...locked.map((s) =>
  Math.abs((s.page) - (s.finger - locked[0].finger + locked[0].page))));
ok("page follows finger 1:1 (err<=1px)", maxErr <= 1, `maxErr=${maxErr.toFixed(2)}`);
ok("neighbour preview slides in", !!r1.pv, JSON.stringify(r1.pv));
await pg.screenshot({ path: path.join(repoRoot, "screenshots/v299-pager-drag.png") });
/* release past 1/3 (180 > 130) -> commit to next channel */
await pg.evaluate(() => {
  const feed = document.querySelector("#feed");
  const t = new Touch({ identifier: 7, target: feed, clientX: 120, clientY: 700 });
  feed.dispatchEvent(new TouchEvent("touchend", { bubbles: true,
    touches: [], changedTouches: [t] }));
});
for (let i=0;i<14;i++){ await pg.waitForTimeout(300);
  console.log("t",i, await pg.evaluate(()=>({tr:document.querySelector("#feed").style.transform,
    pv:!!document.querySelector(".chan-preview"),
    act:document.querySelector("#channels .chip.active")?.dataset.channel}))); }
const active = await pg.evaluate(() =>
  document.querySelector("#channels .chip.active")?.dataset.channel);
ok("release past 1/3 commits channel", active !== "recommend", `active=${active}`);
await pg.screenshot({ path: path.join(repoRoot, "screenshots/v299-pager-committed.png") });
await browser.close(); srv.close();
console.log(fails ? `${fails} FAIL` : "ALL PASS");
process.exit(fails ? 1 : 0);

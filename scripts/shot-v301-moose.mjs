/* shot-v301-moose.mjs — moose cutout burst evidence (local Chromium,
   NOT a real-device claim). Sprite frames cut from the reference
   video; pause at peak frame for the screenshot. */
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
const freshItem = (full, desc, stars) => ({
  full_name: full, name: full.split("/")[1], owner: full.split("/")[0],
  avatar: "", description: desc, hook: desc, stars, forks: 12,
  language: "Rust", topics: ["cli"], channels: ["recommend"],
  source_label: "fresh", rank_score: 80,
  created_at: new Date().toISOString(),
  pushed_at: new Date().toISOString(),
});
const freshBody = JSON.stringify({ source: "fresh",
  generated_at: new Date().toISOString(),
  items: [freshItem("octocat/fresh-one", "刚刚发布的新项目一", 320),
    freshItem("octocat/fresh-two", "刚刚发布的新项目二", 210),
    freshItem("octocat/fresh-three", "刚刚发布的新项目三", 150)] });
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
let fails = 0;
const ok = (n, c, x = "") => { console.log((c ? "PASS " : "FAIL ") + n + (x ? " " + x : ""));
  if (!c) fails++; };
for (const scheme of ["dark", "light"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
    colorScheme: scheme, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) =>
    r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => {
    const u = new URL(r.request().url());
    let body = {};
    if (u.pathname.includes("/api/auth/me"))
      body = { configured: true, user: null, starred: [], following: [] };
    return r.fulfill({ contentType: "application/json",
      body: JSON.stringify(body) }); });
  await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen", "true"); localStorage.setItem("gitgit:lang", '"zh"'); });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 15000 });
  await pg.evaluate(() => { const c = document.querySelector(".card[data-full]");
    starBurst(c, 195, 360); const e=document.querySelector('.moose-frames'); e.style.animationDelay='-0.4s'; e.style.animationPlayState='paused'; });
  await pg.waitForTimeout(120);
  const n = await pg.evaluate(() => ({
    burst: !!document.querySelector(".moose-burst .moose-frames"),
    dashes: getComputedStyle(document.querySelector('.moose-frames')).backgroundImage.includes('moose-burst-v301') ? 8 : 0, rect: (()=>{const e=document.querySelector('.moose-burst'); if(!e) return null; const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return [r.x,r.y,r.width,r.height,cs.position,cs.opacity,cs.transform,cs.zIndex, document.elementFromPoint(195,360)?.className?.baseVal||document.elementFromPoint(195,360)?.className, e.innerHTML.length, e.querySelector('.moose-frames')?.getBoundingClientRect().width];})() }));
  ok(`moose burst (${scheme})`, n.burst && n.dashes === 8, JSON.stringify(n));
  await pg.screenshot({ path: path.join(repoRoot,
    `screenshots/v301-moose-${scheme}.png`) });
  await pg.waitForTimeout(1100);
  ok(`burst cleans up (${scheme})`, await pg.evaluate(() =>
    !document.querySelector(".moose-burst")));
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails ? `FAILED ${fails}` : "ALL PASS");
process.exit(fails ? 1 : 0);

/* shot-v307-floating.mjs — iOS27 floating controls evidence
   (local Chromium, NOT real device). Topbar/rail glass material,
   channel tabs text-only, secondary back sticky after scroll. */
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
  .map((s) => pwCache + "/chrome-headless-shell-linux64/chrome-headless-shell")
  .concat([pwCache + "/" + shellDir + "/chrome-headless-shell-linux64/chrome-headless-shell",
    pwCache + "/" + shellDir + "/chrome-linux/headless_shell"])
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
const gcItem = (n) => ({
  full_name: `harmony-practice-center/HarmonyDemo${n}`,
  name: `HarmonyDemo${n}`, owner: "harmony-practice-center",
  description: `鸿蒙开发智能体示例项目 ${n}，用华为云码道快速搭建本地应用，含完整工程与说明文档。`,
  language: "ArkTS", stars: 3200 - n * 100, forks: 120 - n,
  url: `https://gitcode.com/harmony-practice-center/HarmonyDemo${n}`,
  avatar: "", topics: [], source: "gitcode",
});
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
let fails = 0;
const ok = (n, c, x = "") => { console.log((c ? "PASS " : "FAIL ") + n + (x ? " " + x : ""));
  if (!c) fails++; };
for (const scheme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
    colorScheme: scheme, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) =>
    r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify(r.request().url().includes("/api/auth/me")
      ? { configured: true, user: null, starred: [], following: [] } : {}) }));
  await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", "zh");
    localStorage.setItem("gitgit:history", JSON.stringify(
      Array.from({length:30},(_,i)=>({full_name:"octocat/demo"+i,ts:Date.now()-i}))));
  });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 15000 });
  await pg.waitForTimeout(800);
  const home = await pg.evaluate(() => {
    const cs = (s) => { const e = document.querySelector(s);
      if (!e) return null; const c = getComputedStyle(e);
      return { bg: c.backgroundColor, shadow: c.boxShadow, blur: c.backdropFilter,
        r: e.getBoundingClientRect() }; };
    const shell = cs(".topbar-shell"), search = cs("#searchBtn");
    const chip = cs("#channels .chip.active"), rail = cs(".rail-btn .circle");
    return { shellBg: shell?.bg, shellShadow: shell?.shadow !== "none",
      searchBg: search?.bg, chipBg: chip?.bg, railBg: rail?.bg,
      railShadow: rail?.shadow !== "none" };
  });
  const solid = (v) => v && v !== "rgba(0, 0, 0, 0)" && v !== "transparent";
  ok(scheme + " topbar shell floating glass", solid(home.shellBg) && home.shellShadow, JSON.stringify(home));
  ok(scheme + " search round floating", solid(home.searchBg));
  ok(scheme + " channel tab text-only no mask", !solid(home.chipBg), home.chipBg);
  ok(scheme + " rail circle floating", solid(home.railBg) && home.railShadow);
  await pg.screenshot({ path: path.join(repoRoot, `screenshots/v307-floating-home-${scheme}.png`) });
  await pg.goto(`http://127.0.0.1:${port}/library`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector("#libraryBack", { timeout: 15000 });
  await pg.waitForTimeout(600);
  await pg.evaluate(() => { const el = document.querySelector("#library");
    if (el) el.scrollTop = 900; window.scrollTo(0, 900); });
  await pg.waitForTimeout(500);
  const lib = await pg.evaluate(() => {
    const b = document.querySelector("#libraryBack");
    const r = b?.getBoundingClientRect(); const c = b && getComputedStyle(b);
    return { top: r?.top, bottom: r?.bottom, w: r?.width, h: r?.height,
      bg: c?.backgroundColor, shadow: c?.boxShadow !== "none" };
  });
  ok(scheme + " library back sticky floating after scroll",
    lib.top >= 0 && lib.bottom <= 140 && lib.w >= 44 && lib.h >= 44 && solid(lib.bg) && lib.shadow,
    JSON.stringify(lib));
  await pg.screenshot({ path: path.join(repoRoot, `screenshots/v307-floating-library-${scheme}.png`) });
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails ? `FAILURES ${fails}` : "ALL PASS");
process.exit(fails ? 1 : 0);

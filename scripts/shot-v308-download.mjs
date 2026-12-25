/* shot-v308-download.mjs — android download entry evidence
   (local Chromium, NOT real device). Home topbar pill, settings
   top card, about, share poster, avatar menu + install sheet. */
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
    colorScheme: scheme, deviceScaleFactor: 2,
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36" });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) =>
    r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify(r.request().url().includes("/api/auth/me")
      ? { configured: true, user: null, starred: [], following: [] } : {}) }));
  await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", "zh"); });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 15000 });
  await pg.waitForTimeout(700);
  const home = await pg.evaluate(() => { const b = document.querySelector("#apkTopBtn");
    const r = b?.getBoundingClientRect(), c = b && getComputedStyle(b);
    const chips = [...document.querySelectorAll("#channels .chip")].slice(0, 3)
      .map((e) => { const q = e.getBoundingClientRect();
        return { t: e.textContent.trim(), l: q.left, r: q.right }; });
    return { vis: !!b && !b.hidden && r.width > 60 && r.height >= 36,
      href: b?.getAttribute("href"), label: b?.textContent.trim(),
      bg: c?.backgroundColor, right: r?.right, vw: innerWidth,
      pillL: r?.left, chips }; });
  ok(scheme + " home topbar android pill", home.vis && /gitgit-1\.0\.62\.apk$/.test(home.href || "")
    && home.label.includes("安卓版") && home.right <= home.vw
    && home.chips.length === 3 && home.chips[2].r <= home.pillL + 1,
    JSON.stringify(home));
  await pg.screenshot({ path: path.join(repoRoot, `screenshots/v308-download-home-${scheme}.png`) });
  await pg.click(".card[data-full] .act-share");
  await pg.waitForSelector(".apk-download-share", { timeout: 8000 });
  await pg.waitForTimeout(600);
  const share = await pg.evaluate(() => { const a = document.querySelector(".apk-download-share");
    const r = a?.getBoundingClientRect();
    return { href: a?.getAttribute("href"), h: r?.height, top: r?.top, vh: innerHeight,
      text: a?.textContent.trim().slice(0, 40) }; });
  ok(scheme + " share poster download entry", /1\.0\.62\.apk$/.test(share.href || "")
    && share.h >= 60 && share.top < share.vh, JSON.stringify(share));
  if (scheme === "dark")
    await pg.screenshot({ path: path.join(repoRoot, "screenshots/v308-download-share-dark.png") });
  await pg.click("#sheetClose"); await pg.waitForTimeout(500);
  await pg.click("#authBtn");
  await pg.waitForSelector("#infoInstall", { timeout: 8000 });
  const menu = await pg.evaluate(() =>
    document.querySelector("#infoInstall")?.textContent.trim());
  ok(scheme + " avatar menu download row", (menu || "").includes("下载 gitgit 安卓版"), menu);
  await pg.click("#infoInstall");
  await pg.waitForSelector(".apk-download-hero", { timeout: 8000 });
  await pg.waitForTimeout(500);
  const hero = await pg.evaluate(() => { const a = document.querySelector(".apk-download-hero");
    const h2 = document.querySelector("#sheetBody h2")?.textContent.trim();
    return { href: a?.getAttribute("href"), h: a?.getBoundingClientRect().height, h2 }; });
  ok(scheme + " install sheet download first", /1\.0\.62\.apk$/.test(hero.href || "")
    && hero.h >= 60 && (hero.h2 || "").includes("下载"), JSON.stringify(hero));
  if (scheme === "light")
    await pg.screenshot({ path: path.join(repoRoot, "screenshots/v308-download-install-light.png") });
  await pg.click("#sheetClose"); await pg.waitForTimeout(500);
  await pg.goto(`http://127.0.0.1:${port}/settings`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".settings-apk .apk-download", { timeout: 15000 });
  await pg.waitForTimeout(600);
  const set = await pg.evaluate(() => { const a = document.querySelector(".settings-apk .apk-download");
    const titles = [...document.querySelectorAll(".settings-title")].map((e) => e.textContent.trim());
    return { href: a?.getAttribute("href"), first: titles[0],
      about: !!document.querySelector(".settings-about .apk-download") }; });
  ok(scheme + " settings top + about download", /1\.0\.62\.apk$/.test(set.href || "")
    && set.first.includes("下载") && set.about, JSON.stringify(set));
  if (scheme === "light")
    await pg.screenshot({ path: path.join(repoRoot, "screenshots/v308-download-settings-light.png") });
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails ? `FAILURES ${fails}` : "ALL PASS");
process.exit(fails ? 1 : 0);

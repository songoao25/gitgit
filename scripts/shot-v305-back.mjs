/* shot-v305-back.mjs — secondary back-button regression evidence
   (local Chromium, stubbed API, NOT real device).
   流千川/风: 历史页左上角返回失效. Root: menu closeSheet marker
   traversal raced the destination pushState. Every avatar-menu
   destination + direct deep links must enter with a real route
   entry and Back must land home; the floating head must stay
   pinned after scrolling (维护者 iOS27 悬浮控件). */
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
  ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json" };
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
async function setup(scheme = "dark") {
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
      body = { configured: true, user: { login: "octocat", id: 1, avatar: "" },
        starred: [], following: [] };
    else if (u.pathname.includes("/api/profile"))
      body = { user: { login: "octocat", name: "Octo", avatar: "", public_repos: 0 },
        works: [], liked: [], forks: [], starred: [], sections: {} };
    else if (u.pathname.includes("/api/notifications")) body = { items: [] };
    return r.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  });
  await pg.addInitScript(() => {
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:qrGuideSeenUids", "[1]");
    localStorage.setItem("gitgit:langPref", "zh");
    localStorage.setItem("gitgit:history",
      JSON.stringify([{ full_name: "HKUDS/nanobot", ts: Date.now() }]));
  });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForFunction(() => !document.querySelector("#topbar")?.inert,
    { timeout: 8000 }).catch(() => {});
  await pg.waitForTimeout(250);
  return { ctx, pg };
}
const state = (pg) => pg.evaluate(() => ({
  url: location.pathname + location.search, depth: history.state?.ggDepth ?? null,
  view: document.body.dataset.view }));
const ONLY_FLOATING = process.env.GG_ONLY_FLOATING === "1";
/* avatar-menu destinations: the exact reported path */
for (const [name, sel, back, view] of ONLY_FLOATING ? [] : [
  ["history", "#infoLibrary", "#libraryBack", "library"],
  ["stars", "#infoStars", "#libraryBack", "library"],
  ["discover", "#infoDiscover", "#discoverBack", "discover"],
  ["notifications", "#infoNotif", "#notifBack", "notifications"],
  ["settings", "#infoSettings", "#settingsBack", "settings"],
  ["profile", "#infoMe", "#profileBack", "profile"],
]) {
  const { ctx, pg } = await setup();
  await pg.click("#authBtn", { timeout: 8000 });
  await pg.waitForSelector(sel, { timeout: 8000 });
  await pg.waitForTimeout(650);
  await pg.click(sel, { timeout: 8000 });
  await pg.waitForTimeout(550);
  const entered = await state(pg);
  ok(name + " menu entry owns route", entered.view === view &&
    entered.url !== "/" && entered.depth >= 1, JSON.stringify(entered));
  await pg.click(back, { timeout: 8000 });
  await pg.waitForTimeout(450);
  const after = await state(pg);
  ok(name + " back lands home", after.view === "home" && after.url === "/",
    JSON.stringify(after));
  await ctx.close();
}
/* direct deep links: depth 0 back heals home, never exits */
for (const url of ONLY_FLOATING ? [] : ["/library?tab=history", "/discover", "/search",
  "/settings", "/notifications"]) {
  const { ctx, pg } = await setup();
  await pg.goto(`http://127.0.0.1:${port}${url}`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(450);
  const back = await pg.evaluate(() =>
    document.querySelector("[id$='Back']")?.id);
  ok("direct " + url + " has back", !!back, String(back));
  if (back) {
    await pg.click("#" + back, { timeout: 8000 });
    await pg.waitForTimeout(450);
    const after = await state(pg);
    ok("direct " + url + " back home", after.view === "home" && after.url === "/",
      JSON.stringify(after));
  }
  await ctx.close();
}
/* floating head stays pinned after scrolling, both themes */
for (const scheme of ["dark", "light"]) {
  const { ctx, pg } = await setup(scheme);
  await pg.goto(`http://127.0.0.1:${port}/library?tab=history`,
    { waitUntil: "domcontentloaded" });
  await pg.waitForSelector("#libraryBack", { timeout: 8000 });
  await pg.waitForTimeout(450);
  const pinned = await pg.evaluate(() => {
    const lib = document.querySelector("#library");
    const spacer = document.createElement("div");
    spacer.style.height = "2400px"; lib.querySelector(".settings-wrap").appendChild(spacer);
    lib.scrollTop = 1200;
    const head = document.querySelector(".page-shell-head");
    const btn = document.querySelector("#libraryBack");
    const r = btn.getBoundingClientRect();
    return { scrollTop: lib.scrollTop, headTop: head.getBoundingClientRect().top,
      btnTop: r.top, btnH: r.height,
      pos: getComputedStyle(head).position,
      radius: getComputedStyle(btn).borderRadius };
  });
  ok(scheme + " floating back pinned", pinned.pos === "sticky" &&
    pinned.scrollTop > 600 && pinned.btnTop >= 0 && pinned.btnTop < 80 && pinned.btnH >= 44,
    JSON.stringify(pinned));
  await pg.screenshot({ path: path.join(repoRoot,
    `screenshots/v305-floating-back-${scheme}.png`) });
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails ? `FAILURES ${fails}` : "ALL PASS");
process.exit(fails ? 1 : 0);

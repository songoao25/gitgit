/* shot-v302-refresh-notice.mjs — refresh receipt evidence (local
   Chromium, stubbed /api/fresh, NOT a real-device claim). v302
   Douyin calibre: fresh arrivals while browsing queue SILENTLY
   (no pill, no notice over the card); tapping the active channel
   refreshes, arrivals head the batch, and only then the receipt
   "为你更新了 N 个新项目" shows briefly. A second refresh with
   nothing new receipts "暂无新项目". */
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
    else if (u.pathname.includes("/api/fresh"))
      return r.fulfill({ contentType: "application/json", body: freshBody });
    return r.fulfill({ contentType: "application/json",
      body: JSON.stringify(body) });
  });
  await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen", "true"); localStorage.setItem("gitgit:langPref", "zh"); });
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 15000 });
  await pg.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")));
  await pg.waitForTimeout(1500); /* poll lands, must stay silent */
  const silent = await pg.evaluate(() => ({
    pill: !!document.querySelector("#newPill"),
    noticeHidden: document.querySelector("#refreshNotice").hidden,
    first: document.querySelector(".card[data-full]")?.dataset.full,
  }));
  ok(`browsing silent, no pill (${scheme})`,
    !silent.pill && silent.noticeHidden &&
    silent.first !== "octocat/fresh-one", JSON.stringify(silent));
  await pg.click("#channels .chip.active"); /* tap active = refresh */
  await pg.waitForFunction(() => {
    const n = document.querySelector("#refreshNotice");
    return n && !n.hidden && n.textContent.includes("3") &&
      document.querySelector(".card[data-full]")?.dataset.full ===
        "octocat/fresh-one";
  }, { timeout: 10000 });
  const noticeText = await pg.textContent("#refreshNotice");
  ok(`receipt after refresh, fresh at head (${scheme})`,
    noticeText.includes("为你更新了 3 个新项目"), noticeText.trim());
  await pg.screenshot({ path: path.join(repoRoot,
    `screenshots/v302-refresh-notice-${scheme}.png`) });
  if (scheme === "dark") {
    /* v308: receipt must not ride into History and overlap its
       header/tabs (维护者真机截图: 有30个新项目盖住历史顶栏) */
    await pg.evaluate(() => { location.hash = ""; history.pushState({}, "", "/library"); dispatchEvent(new PopStateEvent("popstate")); });
    await pg.waitForTimeout(700);
    const hist = await pg.evaluate(() => {
      const n = document.querySelector("#refreshNotice");
      const lib = document.querySelector("#library");
      return { view: document.body.dataset.view,
        noticeHidden: n.hidden,
        noticeShown: getComputedStyle(n).display !== "none" &&
          n.classList.contains("show"),
        libVisible: !!lib && !lib.hidden };
    });
    ok("receipt never overlaps History header", hist.libVisible &&
      hist.noticeHidden && !hist.noticeShown, JSON.stringify(hist));
    await pg.screenshot({ path: path.join(repoRoot,
      "screenshots/v308-history-no-notice.png") });
    await pg.evaluate(() => { history.pushState({}, "", "/"); dispatchEvent(new PopStateEvent("popstate")); });
    await pg.waitForTimeout(700);
  }
  if (scheme === "dark") {
    await pg.waitForTimeout(2800); /* receipt auto-dismisses */
    const gone = await pg.evaluate(() =>
      document.querySelector("#refreshNotice").hidden);
    ok("receipt auto-dismisses", gone);
    await pg.click("#channels .chip.active");
    await pg.waitForFunction(() => {
      const n = document.querySelector("#refreshNotice");
      return n && !n.hidden && n.textContent.includes("暂无新项目");
    }, { timeout: 10000 });
    ok("explicit refresh, nothing new receipts 暂无新项目", true);
  }
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails ? `FAILED ${fails}` : "ALL PASS");
process.exit(fails ? 1 : 0);

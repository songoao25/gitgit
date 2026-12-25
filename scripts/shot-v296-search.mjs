/* shot-v295-search.mjs — search exact-match evidence (local
   Chromium, stubbed /api/gh, NOT a real-device claim).
   Regression: searching HKUDS/nanobot put bcefghj/learn-nanobot
   first; exact repo must pin first via direct lookup + tiers. */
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
const repo = (full, desc, stars) => ({ full_name: full,
  name: full.split("/")[1], owner: { login: full.split("/")[0], avatar_url: "" },
  description: desc, stargazers_count: stars, forks_count: 92,
  language: "Python", topics: [], default_branch: "main" });
const learn = repo("bcefghj/learn-nanobot",
  "面向小白的 HKUDS/nanobot 面试学习指南 | 17章深度教程", 931);
const exact = repo("HKUDS/nanobot", "A tiny personal AI agent", 12000);
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
let fails = 0;
const ok = (n, c, x = "") => { console.log((c ? "PASS " : "FAIL ") + n + (x ? " " + x : ""));
  if (!c) fails++; };
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
  colorScheme: "dark", deviceScaleFactor: 2 });
const pg = await ctx.newPage();
await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
  (r) => r.fulfill({ status: 404, body: "404" }));
await pg.route(/\/feed\.json/, (r) =>
  r.fulfill({ contentType: "application/json", body: feedReal }));
await pg.route(/\/api\//, (r) => {
  const u = new URL(r.request().url());
  const p = u.searchParams.get("p") || "";
  let body;
  if (u.pathname.includes("/api/auth/me"))
    body = { configured: true, user: null, starred: [], following: [] };
  else if (p.startsWith("/repos/HKUDS/nanobot")) body = exact;
  else if (p.startsWith("/search/repositories"))
    body = { total_count: 2, incomplete_results: false, items: [learn, exact] };
  else if (u.pathname.includes("/api/gitcode"))
    body = { items: [], has_more: false, page: 1 };
  else body = { ok: true, configured: true, user: null, items: [], comments: [], count: 0 };
  r.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
});
await pg.addInitScript(() => {
  localStorage.setItem("gitgit:theme", "dark");
  localStorage.setItem("gitgit:guideSeen", "true");
  localStorage.setItem("gitgit:langPref", "zh"); localStorage.setItem("gg-search-history", JSON.stringify(["HKUDS/nanobot","机器学习"]));
});
await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await pg.waitForSelector("#searchBtn", { timeout: 20000 });
await pg.click("#searchBtn");
await pg.waitForSelector("#searchInput", { timeout: 10000 });
await pg.waitForTimeout(900);
const homeTxt = await pg.$eval("#searchResults", e => e.innerText);
ok("history+hot home", homeTxt.includes("最近搜索") && homeTxt.includes("热门话题"), homeTxt.slice(0,60));
await pg.screenshot({ path: path.join(repoRoot, "screenshots", "v296-search-home.png") });
await pg.fill("#searchInput", "https://github.com/HKUDS/nanobot.git");
await pg.waitForSelector(".search-grid .work-tile", { timeout: 15000 });
await pg.waitForTimeout(600);
const order = await pg.$$eval(".search-grid .work-tile",
  (els) => els.map((e) => e.dataset.full));
ok("exact repo first", order[0] === "HKUDS/nanobot", order.join(","));
ok("learn-nanobot below exact+owner tiers",
  order.indexOf("bcefghj/learn-nanobot") > 0 &&
  order.slice(1, order.indexOf("bcefghj/learn-nanobot"))
    .every((f) => f.startsWith("HKUDS/")), order.join(","));
await pg.screenshot({ path: path.join(repoRoot, "screenshots",
  "v296-search-url-intent.png") });
await browser.close(); srv.close();
process.exit(fails ? 1 : 0);

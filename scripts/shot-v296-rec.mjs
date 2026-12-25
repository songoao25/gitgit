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
  if (!localStorage.getItem("gitgit:theme")) localStorage.setItem("gitgit:theme", "dark");
  localStorage.setItem("gitgit:guideSeen", "true");
  localStorage.setItem("gitgit:langPref", "zh");
  localStorage.setItem("gitgit:langTaste", JSON.stringify({ rust: 3, python: 2 }));
  localStorage.setItem("gitgit:topicPref", JSON.stringify({ ai: 3, "self-hosted": 2,
    rust: 2.5, "a-very-long-topic-name-that-must-ellipsize-inside-the-card": 2 }));
});
await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await pg.waitForSelector("#authBtn", { timeout: 20000 });
await pg.click("#authBtn");
await pg.waitForSelector("#infoSettings", { timeout: 10000 });
await pg.click("#infoSettings");
await pg.waitForSelector("#recPersonalizedSwitch", { timeout: 10000 });
await pg.$eval("#recPersonalizedSwitch", (e) => e.scrollIntoView({ block: "center" }));
await pg.waitForTimeout(500);
ok("personalized switch on", await pg.$eval("#recPersonalizedSwitch",
  (e) => e.getAttribute("aria-checked") === "true"));
ok("taste profile visible", (await pg.locator("#settings").innerText()).includes("你的口味"));
ok("interest chips present", await pg.locator("[data-interest]").count() === 8);
await pg.click("#recPersonalizedSwitch");
await pg.waitForTimeout(300);
ok("switch off persists", await pg.evaluate(() =>
  JSON.parse(localStorage.getItem("gitgit:recPrefs")).personalized === false));
await pg.click("#recPersonalizedSwitch");
await pg.waitForTimeout(300);
await pg.$eval("#recPersonalizedSwitch", (e) => e.scrollIntoView({ block: "center" }));
await pg.waitForTimeout(400);
/* taste chip geometry: text optically centered (Δ≤1px), chips
   never overlap, never overflow the card, long label ellipsizes,
   duplicate rust (lang+topic) shows once. Multi-size/theme. */
const measure = () => pg.evaluate(() => {
  const chips = [...document.querySelectorAll("span.partition-chip")];
  const rows = chips.map((c) => {
    const r = c.getBoundingClientRect();
    const t = c.querySelector(".chip-label").getBoundingClientRect();
    return { text: c.textContent, x: r.x, y: r.y, w: r.width, h: r.height,
      dy: Math.abs((t.top + t.height / 2) - (r.top + r.height / 2)),
      cardRight: c.closest(".settings-card").getBoundingClientRect().right,
      ellipsized: c.querySelector(".chip-label").scrollWidth >
        c.querySelector(".chip-label").clientWidth };
  });
  let overlap = 0;
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const a = rows[i], b = rows[j];
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) overlap++;
  }
  return { rows, overlap };
});
let m = await measure();
ok("taste chips text centered Δ≤1px", m.rows.every((r) => r.dy <= 1),
  JSON.stringify(m.rows.map((r) => [r.text, +r.dy.toFixed(2)])));
ok("taste chips no overlap / no card overflow",
  m.overlap === 0 && m.rows.every((r) => r.x + r.w <= r.cardRight + 0.5));
ok("duplicate rust deduped + long topic ellipsized",
  m.rows.filter((r) => r.text === "rust").length === 1 &&
  m.rows.some((r) => r.ellipsized));
await pg.screenshot({ path: path.join(repoRoot, "screenshots", "v296-rec-settings.png") });
await pg.setViewportSize({ width: 360, height: 780 });
await pg.waitForTimeout(300);
m = await measure();
ok("360px taste chips centered, no overflow",
  m.rows.every((r) => r.dy <= 1 && r.x + r.w <= r.cardRight + 0.5) && m.overlap === 0);
await pg.screenshot({ path: path.join(repoRoot, "screenshots", "v296-rec-settings-360.png") });
await pg.setViewportSize({ width: 390, height: 844 });
await pg.evaluate(() => { localStorage.setItem("gitgit:theme", "light"); location.reload(); });
await pg.waitForSelector("#authBtn", { timeout: 20000 });
await pg.click("#authBtn");
await pg.waitForSelector("#infoSettings", { timeout: 10000 });
await pg.click("#infoSettings");
await pg.waitForSelector("#recPersonalizedSwitch", { timeout: 10000 });
await pg.$eval("#recPersonalizedSwitch", (e) => e.scrollIntoView({ block: "center" }));
await pg.waitForTimeout(400);
m = await measure();
ok("light taste chips centered, no overflow",
  m.rows.every((r) => r.dy <= 1 && r.x + r.w <= r.cardRight + 0.5) && m.overlap === 0);
await pg.screenshot({ path: path.join(repoRoot, "screenshots", "v296-rec-settings-light.png") });
await browser.close(); srv.close();
process.exit(fails ? 1 : 0);

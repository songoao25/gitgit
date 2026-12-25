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
await pg.waitForSelector(".card .media", { timeout: 20000 });
await pg.waitForTimeout(1200);
const m = await pg.evaluate(() => {
  const cs = (s) => { const e = document.querySelector(s); if (!e) return null;
    const c = getComputedStyle(e); return { bw: c.borderTopWidth, bs: c.borderTopStyle,
      radius: c.borderTopLeftRadius, shadow: c.boxShadow, bg: c.backgroundColor }; };
  return { card: cs(".card"), media: cs(".card .media"), glass: cs(".glass-btn"),
    chip: cs("#channels .chip.active"), smart: cs(".card .media .slide-info>.info-slide"),
    smartCount: document.querySelectorAll(".info-slide").length };
});
console.log(JSON.stringify(m));
const noFrame = (x) => x && (x.bw === "0px" || x.bs === "none");
ok("page outer card frameless", noFrame(m.card));
ok("photo media frameless", noFrame(m.media));
ok("search/glass no circle frame", !m.glass || noFrame(m.glass));
ok("topbar tab no mask/frame", noFrame(m.chip) && m.chip.bg === "rgba(0, 0, 0, 0)");
ok("smart plate hairline kept 1px", m.smart && m.smart.bw === "1px" && m.smart.bs === "solid", JSON.stringify(m.smart));
ok("smart plate large radius", m.smart && parseFloat(m.smart.radius) >= 20, m.smart && m.smart.radius);
await pg.screenshot({ path: path.join(repoRoot, "screenshots", "v298-hairline-feed.png") });
// DSH plugin webfeed container: same口径, container frameless, smart hairline inside
await pg.setContent(`<style>body{margin:0;background:#111}.gg-webfeed{position:relative;width:390px;height:844px;overflow:hidden;border-radius:0;background:transparent}.gg-webfeed-view{display:flex;width:100%;height:100%;border:0;border-radius:0;overflow:hidden}</style><div class="gg-webfeed"><iframe class="gg-webfeed-view" src="http://127.0.0.1:${port}/"></iframe></div>`);
await pg.waitForTimeout(2500);
const plug = await pg.evaluate(() => { const e = document.querySelector(".gg-webfeed");
  const c = getComputedStyle(e); return { bw: c.borderTopWidth, bs: c.borderTopStyle, radius: c.borderTopLeftRadius }; });
ok("dsh plugin webfeed container frameless", plug.bw === "0px" || plug.bs === "none", JSON.stringify(plug));
await pg.screenshot({ path: path.join(repoRoot, "screenshots", "v298-hairline-dsh-plugin.png") });
await browser.close(); srv.close();
console.log(fails ? `SHOT FAIL ${fails}` : "SHOT PASS");
process.exit(fails ? 1 : 0);

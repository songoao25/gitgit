/* shot-v304-partition.mjs — partition tap = swipe feed evidence
   (local Chromium, stubbed /api/gitcode, NOT real device).
   Discover 来源分区 GitCode·鸿蒙 tap must land on full-screen
   cards (no expanded list), back pill names the partition. */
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
  await pg.route(/\/api\//, (r) => {
    const u = new URL(r.request().url());
    let body = {};
    if (u.pathname.includes("/api/auth/me"))
      body = { configured: true, user: null, starred: [], following: [] };
    else if (u.pathname.includes("/api/gitcode")) {
      const page = Number(u.searchParams.get("p") || 1);
      body = { items: Array.from({ length: 20 }, (_, i) => gcItem((page - 1) * 20 + i)),
        page, has_more: page < 3, source: "gitcode" };
    }
    return r.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  });
  await pg.addInitScript(() => { localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", "zh"); });
  await pg.goto(`http://127.0.0.1:${port}/discover`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector("[data-gitcode]", { timeout: 15000 });
  await pg.waitForTimeout(600);
  if (scheme === "light")
    await pg.screenshot({ path: path.join(repoRoot, "screenshots/v304-discover-partitions.png") });
  await pg.click('[data-gitcode="鸿蒙"]');
  await pg.waitForSelector(".card[data-full]", { timeout: 15000 });
  await pg.waitForTimeout(900);
  const st = await pg.evaluate(() => ({
    view: document.body.dataset.view,
    cards: document.querySelectorAll(".card[data-full]").length,
    first: document.querySelector(".card[data-full]")?.dataset.full,
    list: !!document.querySelector("#gitcodeList,.gitcode-feed"),
    back: document.querySelector("#backPill")?.textContent?.trim(),
    backHidden: document.querySelector("#backPill")?.hidden,
    label: document.querySelector(".card .source-label")?.textContent,
    og: !!document.querySelector(".card .slide-og"),
    toast: (() => { const t = document.querySelector("#toast");
      return t && !t.hidden ? t.textContent.trim() : ""; })(),
  }));
  ok(scheme + " partition tap lands on swipe feed", st.view === "home" && st.cards >= 10, JSON.stringify(st));
  ok(scheme + " no expanded list", !st.list);
  ok(scheme + " back pill names partition", !st.backHidden && /GitCode · 鸿蒙/.test(st.back || ""), st.back);
  ok(scheme + " source labelled, no GitHub OG", st.label === "GitCode" && !st.og);
  ok(scheme + " no meaningless bottom toast", !st.toast, st.toast);
  await pg.screenshot({ path: path.join(repoRoot, `screenshots/v304-partition-feed-${scheme}.png`) });
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails ? `FAILURES ${fails}` : "ALL PASS");
process.exit(fails ? 1 : 0);

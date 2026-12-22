import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".json":"application/json", ".png":"image/png", ".svg":"image/svg+xml" };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, "index.html");
  const hdrs = { "Content-Type": mime[path.extname(f)] || "application/octet-stream" };
  if (p === "/" || p.endsWith(".html")) {
    const h = fs.readFileSync(path.join(root, "_headers"), "utf8");
    const m = h.match(/Content-Security-Policy: (.+)/);
    if (m) hdrs["Content-Security-Policy"] = m[1];
  }
  res.writeHead(200, hdrs); fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(8866, r));
const feedReal = fs.readFileSync("site/feed.json", "utf8");
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });

async function makePage(ctx, theme, lang) {
  const pg = await ctx.newPage();
  const errors = [];
  pg.on("pageerror", (e) => errors.push(String(e)));
  pg.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await pg.route(/avatars\.githubusercontent\.com/, (r) => r.fulfill({
    contentType: "image/png",
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64"),
  }));
  await pg.route(/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\/auth\/me/, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: { id: 269614376, login: "songoao25", avatar: "https://avatars.githubusercontent.com/u/1?v=4" }, starred: [] }) }));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/, (r) => r.fulfill({
    contentType: "application/json", body: JSON.stringify({ items: [], counts: {} }) }));
  await pg.addInitScript(({ theme, lang }) => {
    if (!localStorage.getItem("gitgit:theme")) localStorage.setItem("gitgit:theme", theme);
    localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => lang });
  }, { theme, lang });
  return { pg, errors };
}

async function shot(name, viewport, theme, lang = "zh-CN") {
  const ctx = await browser.newContext({ viewport, colorScheme: theme });
  const { pg, errors } = await makePage(ctx, theme, lang);
  await pg.goto("http://127.0.0.1:8866/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(1400);
  const audit = await pg.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    cards: document.querySelectorAll(".card[data-full]").length,
    theme: document.documentElement.dataset.theme,
    dupFallbacks: [...document.querySelectorAll(".avatar-fallback")]
      .filter((f) => f.parentElement.querySelector("img") &&
        getComputedStyle(f).display !== "none" && f.getBoundingClientRect().width > 0).length,
  }));
  await pg.screenshot({ path: `screenshots/${name}.png` });
  console.log(name, JSON.stringify(audit), "errors", errors.slice(0, 3));
  await ctx.close();
}

await shot("v112-phone-zh-dark", { width: 390, height: 844 }, "dark");
await shot("v112-phone-zh-light", { width: 390, height: 844 }, "light");
await shot("v112-desk-en-light", { width: 1440, height: 900 }, "light", "en-US");


// v160: rapid double-tap on star must send exactly one /api/star
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const { pg, errors } = await makePage(ctx, "dark", "zh-CN");
  let starReqs = 0;
  await pg.route(/\/api\/star/, async (r) => {
    starReqs++;
    await new Promise((res) => setTimeout(res, 900));
    await r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await pg.goto("http://127.0.0.1:8866/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full] .act-star", { timeout: 20000 });
  await pg.waitForTimeout(1200);
  const btn = pg.locator(".card[data-full] .act-star").first();
  await btn.click(); await btn.click(); await btn.click();
  await pg.waitForTimeout(1600);
  console.log("v168 star double-tap requests", starReqs, "errors", errors.slice(0,3));
  if (starReqs !== 1) { console.log("FAIL single-flight"); process.exitCode = 1; }
  await ctx.close();
}

// v168: deep-link/history system — dot-segment ?repo= must not retarget
// the GitHub API path, Back closes the sheet, ?work= lands on the feed.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const { pg, errors } = await makePage(ctx, "dark", "zh-CN");
  const ghUrls = [];
  await pg.route(/api\.github\.com/, (r) => { ghUrls.push(r.request().url());
    return r.fulfill({ status: 404, contentType: "application/json", body: "{}" }); });
  await pg.goto("http://127.0.0.1:8866/?repo=..%2Fuser", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  await pg.waitForTimeout(800);
  const units = await pg.evaluate(() => ({
    dotRepo: validFullName("../user"), dotSeg: validFullName("a/.."),
    good: validFullName("songoao25/gitgit"), dotGithub: validFullName("a/.github"),
    underLogin: validLogin("foo_bar"), edgeHyphen: validLogin("-foo"),
    goodLogin: validLogin("songoao25"),
  }));
  console.log("v168 validators", JSON.stringify(units), "ghUrls", ghUrls);
  if (units.dotRepo || units.dotSeg || !units.good || !units.dotGithub ||
      units.underLogin || units.edgeHyphen || !units.goodLogin ||
      ghUrls.some((u) => /api\.github\.com\/(user|repos\/\.)/.test(u))) {
    console.log("FAIL v168 validators/deep-link"); process.exitCode = 1;
  }
  // sheet + Back
  await pg.click("#infoBtn");
  await pg.waitForFunction(() => !document.querySelector("#sheet").hidden);
  await pg.waitForTimeout(600);
  await pg.evaluate(() => history.back());
  await pg.waitForFunction(() => document.querySelector("#sheet").hidden, null, { timeout: 5000 });
  const afterBack = await pg.evaluate(() => location.pathname);
  console.log("v168 sheet back-close pathname", afterBack, "errors", errors.slice(0, 3));
  if (afterBack !== "/") { console.log("FAIL v168 sheet back"); process.exitCode = 1; }
  // reopen + programmatic close keeps URL/view
  await pg.click("#infoBtn");
  await pg.waitForFunction(() => !document.querySelector("#sheet").hidden);
  await pg.waitForTimeout(600);
  await pg.click("#sheetClose");
  await pg.waitForFunction(() => document.querySelector("#sheet").hidden, null, { timeout: 5000 });
  const afterClose = await pg.evaluate(() => location.pathname);
  console.log("v168 sheet programmatic-close pathname", afterClose);
  if (afterClose !== "/") { console.log("FAIL v168 sheet close"); process.exitCode = 1; }
  await ctx.close();
}
{
  const pool = JSON.parse(feedReal);
  const first = pool.items.find((i) => i.owner && i.name);
  const owner = first.owner, work = first.name;
  const repo = (name, stars) => ({ full_name: `${owner}/${name}`, name,
    owner: { login: owner, avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" },
    description: "demo", stargazers_count: stars, forks_count: 1, language: "JavaScript",
    topics: [], license: null, fork: false, default_branch: "main",
    created_at: "2026-01-01T00:00:00Z", pushed_at: "2026-12-01T00:00:00Z",
    html_url: `https://github.com/${owner}/${name}` });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const { pg, errors } = await makePage(ctx, "dark", "zh-CN");
  await pg.route(/\/api\/profile/, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ user_ok: true, repos_ok: true, starred_ok: true, is_following: false,
      user: { login: owner, name: owner, avatar_url: "https://avatars.githubusercontent.com/u/1?v=4",
        bio: "", followers: 1, following: 1, public_repos: 2, html_url: `https://github.com/${owner}` },
      repos: [repo(work, 10), repo("second-work", 5)], starred: [] }) }));
  await pg.goto(`http://127.0.0.1:8866/@${owner}?work=${encodeURIComponent(work)}`,
    { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(`.card[data-full="${owner}/${work}"]`, { timeout: 20000 });
  await pg.waitForTimeout(600);
  const landed = await pg.evaluate(() => ({
    profileHidden: document.querySelector("#profile").hidden,
    backPill: !document.querySelector("#backPill").hidden,
    path: location.pathname + location.search,
  }));
  console.log("v168 work deep-link", JSON.stringify(landed), "errors", errors.slice(0, 3));
  if (!landed.profileHidden || !landed.backPill) {
    console.log("FAIL v168 work deep-link"); process.exitCode = 1;
  }
  await pg.screenshot({ path: "screenshots/v112-work-deeplink-390.png" });
  /* in-app flow: profile -> work tile -> Back profile -> Forward feed */
  await pg.goto(`http://127.0.0.1:8866/@${owner}`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(`.work-tile[data-full="${owner}/${work}"]`, { timeout: 20000 });
  await pg.click(`.work-tile[data-full="${owner}/${work}"]`);
  await pg.waitForFunction(() => document.querySelector("#profile").hidden &&
    document.querySelector(".card[data-full]"), null, { timeout: 5000 });
  await pg.evaluate(() => history.back());
  await pg.waitForFunction(() => !document.querySelector("#profile").hidden, null, { timeout: 5000 });
  console.log("v168 work back-to-profile ok");
  await pg.evaluate(() => history.forward());
  await pg.waitForFunction(() => document.querySelector("#profile").hidden &&
    document.querySelector(".card[data-full]"), null, { timeout: 5000 });
  console.log("v168 work forward-to-feed ok");
  await ctx.close();
}

await browser.close(); srv.close(); console.log("done");

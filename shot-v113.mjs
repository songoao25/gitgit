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
await new Promise((r) => srv.listen(8867, r));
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
  await pg.goto("http://127.0.0.1:8867/", { waitUntil: "domcontentloaded" });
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

await shot("v113-phone-zh-dark", { width: 390, height: 844 }, "dark");
await shot("v113-phone-zh-light", { width: 390, height: 844 }, "light");
await shot("v113-desk-en-light", { width: 1440, height: 900 }, "light", "en-US");



// v169: back pill in nav chrome — author feed at phone/tablet/desktop,
// pill must not overlap the media card, must live inside the topbar.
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
  for (const [name, vp, theme, lang] of [
    ["v113-author-390-dark", { width: 390, height: 844 }, "dark", "zh-CN"],
    ["v113-author-390-light", { width: 390, height: 844 }, "light", "zh-CN"],
    ["v113-author-820-dark", { width: 820, height: 1180 }, "dark", "zh-CN"],
    ["v113-author-1440-en-light", { width: 1440, height: 900 }, "light", "en-US"],
  ]) {
    const ctx = await browser.newContext({ viewport: vp, colorScheme: theme });
    const { pg, errors } = await makePage(ctx, theme, lang);
    await pg.route(/\/api\/profile/, (r) => r.fulfill({ contentType: "application/json",
      body: JSON.stringify({ user_ok: true, repos_ok: true, starred_ok: true, is_following: false,
        user: { login: owner, name: owner, avatar_url: "https://avatars.githubusercontent.com/u/1?v=4",
          bio: "", followers: 1, following: 1, public_repos: 2, html_url: `https://github.com/${owner}` },
        repos: [repo(work, 10), repo("second-work", 5)], starred: [] }) }));
    await pg.goto(`http://127.0.0.1:8867/@${owner}?work=${encodeURIComponent(work)}`,
      { waitUntil: "domcontentloaded" });
    await pg.waitForSelector(`.card[data-full="${owner}/${work}"]`, { timeout: 20000 });
    await pg.waitForTimeout(700);
    const m = await pg.evaluate(() => {
      const pill = document.querySelector("#backPill");
      const media = document.querySelector(".card[data-full] .media, .card[data-full] .news-media");
      const pr = pill.getBoundingClientRect(), mr = media?.getBoundingClientRect();
      const overlap = mr ? Math.max(0, Math.min(pr.bottom, mr.bottom) - Math.max(pr.top, mr.top)) *
        Math.max(0, Math.min(pr.right, mr.right) - Math.max(pr.left, mr.left)) : -1;
      return { pillHidden: pill.hidden, pillText: pill.textContent.trim(),
        inTopbar: !!pill.closest("#topbar"), position: getComputedStyle(pill).position,
        pill: [pr.x, pr.y, pr.width, pr.height].map(Math.round),
        mediaTop: mr ? Math.round(mr.top) : null, overlap: Math.round(overlap),
        overflow: document.documentElement.scrollWidth - innerWidth,
        shell: (() => { const s=document.querySelector(".topbar-shell"); const cs=getComputedStyle(s);
          const r=(q)=>{const e=document.querySelector(q); if(!e) return null; const b=e.getBoundingClientRect(); return [b.x,b.y,b.width,b.height].map(Math.round);};
          return {display:cs.display, areas:cs.gridTemplateAreas, cols:cs.gridTemplateColumns, rows:cs.gridTemplateRows,
            shell:r(".topbar-shell"), brand:r(".brand"), wrap:r(".channels-wrap"), actions:r(".topbar-actions"), topbar:r("#topbar")}; })() };
    });
    console.log(name, JSON.stringify(m), "errors", errors.slice(0, 3));
    if (m.pillHidden || !m.inTopbar || m.position !== "relative" || m.overlap !== 0 || m.overflow !== 0) {
      console.log("FAIL v169", name); process.exitCode = 1;
    }
    await pg.screenshot({ path: `screenshots/${name}.png` });
    if (name === "v113-author-390-dark") {
      await pg.click("#backPill");
      await pg.waitForFunction(() => !document.querySelector("#profile").hidden, null, { timeout: 5000 });
      console.log("v169 pill click returns to profile ok");
    }
    await ctx.close();
  }
}
await browser.close(); srv.close(); console.log("done");

import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/json" };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, "index.html");
  res.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => srv.listen(8796, r));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const repo = (name, fork) => ({ full_name: `octo/${name}`, name, owner: { login: "octo", avatar_url: "" },
  description: "demo", stargazers_count: 10, forks_count: 2, language: "Go", topics: [],
  pushed_at: "2026-12-20T00:00:00Z", html_url: `https://github.com/octo/${name}`, fork, license: { spdx_id: "MIT" } });
async function scenario(name, profileBody, profileStatus=200) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  let direct = 0, proxy = 0;
  await pg.route(/api\.github\.com/, r => { direct++; r.abort(); });
  await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: { login: "songoao25", avatar: "" }, starred: [] }) }));
  await pg.route(/\/api\/profile/, r => { proxy++; r.fulfill({ status: profileStatus, contentType: "application/json", body: JSON.stringify(profileBody) }); });
  await pg.route(/\/api\/(following-feed|live-feed)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await pg.addInitScript(() => {
    localStorage.setItem("gitgit:theme", "dark"); localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => "zh-CN" });
    const item = { full_name: "octo/cached-fork", owner: "octo", name: "cached-fork", description: "cached",
      stars: 5, forks: 1, language: "Go", topics: [], pushed_at: "2026-12-20T00:00:00Z", hook: "cached fork" };
    localStorage.setItem("gitgit:profile:octo", JSON.stringify({ ts: Date.now() - 7200e3, data: {
      user: { login: "octo", name: "Octo", avatar: "", bio: "", followers: 1, following: 1, public_repos: 1, html_url: "https://github.com/octo" },
      works: [], liked: [], forks: [item], is_self: false, is_following: false, partial: true } }));
  });
  await pg.goto("http://127.0.0.1:8796/@octo", { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(2500);
  await pg.click('.profile-tabs button[data-tab="forks"]').catch(() => {});
  await pg.waitForTimeout(600);
  const txt = await pg.evaluate(() => document.querySelector("#profile")?.innerText || "");
  console.log(name, JSON.stringify({ direct, proxy, hasCachedFork: txt.includes("cached-fork"),
    hasRateText: txt.includes("限流"), snippet: txt.slice(0, 200).replace(/\n/g, " | ") }));
  await pg.screenshot({ path: `screenshots/${name}.png` });
  await ctx.close();
}
// repos section failed on proxy (rate limited server-side), starred ok
await scenario("v40-profile-forks-partial", {
  user: { login: "octo", name: "Octo", avatar_url: "", bio: "", followers: 1, following: 1, public_repos: 1, html_url: "https://github.com/octo" },
  repos: [], starred: [repo("starred-one", false)],
  user_ok: true, repos_ok: false, starred_ok: true, rate_limited: true, partial: true, is_following: false });
// proxy hard failure while signed in: must not leak to direct
await scenario("v40-profile-proxy-502", { error: "github 502", rate_limited: true }, 502);
await browser.close(); srv.close();

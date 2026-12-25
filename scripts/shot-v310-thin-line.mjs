/* shot-v310-thin-line.mjs — v310 B material evidence on the real
   DOM (local Chromium, NOT real device): 94% solid, 1px hairline,
   faint 1px/2px shadow, no highlight, no blur. */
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
  ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".wasm": "application/wasm" };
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

const SURFACES = [
  ".topbar-shell", "#searchBtn", "#authBtn", ".glass-btn", "#backPill",
  ".rail-btn .circle", "#deskNav", ".sheet-close", ".search-box input",
  ".segmented", ".profile-tabs", ".chip", ".topic-chip", ".partition-chip",
  ".btn:not(.primary):not(.github)", ".follow-btn:not(.on)",
  ".settings-row-btn", ".icon-btn", "#toast", "#refreshNotice", "#loading",
  ".readme-tr-bar", ".page-shell-head>button.icon-btn",
  ".people-head>button.icon-btn", ".page-shell-title", ".people-title",
  ".profile-top-actions .btn", ".profile-top-actions>button.icon-btn",
].join(",");
const variantCss = (kind) => {
  const surface = kind === "c"
    ? "transparent"
    : "color-mix(in srgb,var(--card) 94%,transparent)";
  const border = kind === "c"
    ? "color-mix(in srgb,var(--text) 20%,transparent)"
    : "var(--border)";
  const shadow = kind === "b" ? "0 1px 2px rgba(0,0,0,.18)" : "none";
  return `
    :root{--float-surface:${surface};--float-blur:none;
      --float-edge:0 0 0 transparent;--float-shadow:${shadow}}
    html[data-theme="light"]{--float-edge:0 0 0 transparent;
      --float-shadow:${shadow}}
    ${SURFACES}{background:${surface}!important;
      border:1px solid ${border}!important;box-shadow:${shadow}!important;
      backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    #channels .chip,#channels .chip.active{background:transparent!important;
      border:none!important;box-shadow:none!important}
    #topbar::before{backdrop-filter:none!important;
      -webkit-backdrop-filter:none!important}
    .apk-top-btn,.apk-download{box-shadow:none!important}
    .topbar-shell .apk-top-btn{background:var(--accent)!important;
      border:1px solid transparent!important;color:#fff!important}
    .switch-knob{box-shadow:0 1px 2px rgba(0,0,0,.22)!important}
    .segmented .seg-thumb{box-shadow:none!important;
      border:1px solid ${border}}
  `;
};

async function pageFor(scheme, css) {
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
  if (css) await pg.addStyleTag({ content: css });
  await pg.waitForTimeout(700);
  return { ctx, pg };
}

const shots = [
  { name: "b-dark", scheme: "dark", css: "" },
  { name: "b-light", scheme: "light", css: "" },
];
let failures = 0;
for (const s of shots) {
  const { ctx, pg } = await pageFor(s.scheme, s.css);
  const m = await pg.evaluate(() => {
    const shell = document.querySelector(".topbar-shell");
    const cs = getComputedStyle(shell);
    const apk = getComputedStyle(document.querySelector(".apk-top-btn"));
    const rail = getComputedStyle(document.querySelector(".rail-btn .circle"));
    const rootCs = getComputedStyle(document.documentElement);
    return { surfaceVar: rootCs.getPropertyValue("--float-surface"),
      shadowVar: rootCs.getPropertyValue("--float-shadow"),
      glassVar: rootCs.getPropertyValue("--glass"),
      glassBorderVar: rootCs.getPropertyValue("--glass-border"),
      shadowToken: rootCs.getPropertyValue("--shadow"),
      bg: cs.backgroundColor, border: cs.borderTopColor,
      shadow: cs.boxShadow, backdrop: cs.backdropFilter,
      apkBg: apk.backgroundColor, apkShadow: apk.boxShadow,
      railShadow: rail.boxShadow, railBackdrop: rail.backdropFilter };
  });
  console.log(s.name, JSON.stringify(m));
  const ok = m.bg.includes("/ 0.94") && m.border.includes("0.12") &&
    m.shadow === "rgba(0, 0, 0, 0.18) 0px 1px 2px 0px" &&
    m.backdrop === "none" && m.apkShadow === "none" &&
    m.railShadow === m.shadow && m.railBackdrop === "none";
  if (!ok) { failures++; console.log("FAIL", s.name); }
  await pg.screenshot({
    path: path.join(repoRoot, `screenshots/v310-${s.name}-topbar.png`),
    clip: { x: 0, y: 0, width: 390, height: 150 } });
  await pg.screenshot({
    path: path.join(repoRoot, `screenshots/v310-${s.name}-home.png`) });
  await ctx.close();
}

/* B on settings + search: segmented, switch, search box, chips. */
{
  const { ctx, pg } = await pageFor("dark", "");
  await pg.click("#authBtn");
  await pg.waitForSelector("#infoSettings", { timeout: 8000 });
  await pg.click("#infoSettings");
  await pg.waitForSelector(".settings-apk .apk-download", { timeout: 15000 });
  await pg.waitForTimeout(700);
  await pg.screenshot({
    path: path.join(repoRoot, "screenshots/v310-b-settings.png") });
  await ctx.close();
  const s = await pageFor("dark", "");
  await s.pg.click("#searchBtn");
  await s.pg.waitForSelector(".search-box input", { timeout: 15000 });
  await s.pg.waitForTimeout(700);
  await s.pg.screenshot({
    path: path.join(repoRoot, "screenshots/v310-b-search.png") });
  await s.ctx.close();
}
await browser.close(); srv.close();
console.log(failures ? failures + " FAILURES" : "ALL PASS");
process.exitCode = failures ? 1 : 0;

/* shot-v309-topbar.mjs — topbar breathing-room evidence
   (local Chromium, NOT real device). Measures the floating
   capsule geometry at phone/tablet widths, zh + en, dark/light. */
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
let fails = 0;
const ok = (n, c, x = "") => { console.log((c ? "PASS " : "FAIL ") + n + (x ? " " + x : ""));
  if (!c) fails++; };
const cases = [
  { name: "360-dark", width: 360, scheme: "dark", lang: "zh" },
  { name: "390-dark", width: 390, scheme: "dark", lang: "zh" },
  { name: "390-light", width: 390, scheme: "light", lang: "zh" },
  { name: "390-en-dark", width: 390, scheme: "dark", lang: "en" },
  { name: "430-dark", width: 430, scheme: "dark", lang: "zh" },
  { name: "768-dark", width: 768, scheme: "dark", lang: "zh" },
];
for (const c of cases) {
  const ctx = await browser.newContext({ viewport: { width: c.width, height: 844 },
    colorScheme: c.scheme, deviceScaleFactor: 2,
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36" });
  const pg = await ctx.newPage();
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) =>
    r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify(r.request().url().includes("/api/auth/me")
      ? { configured: true, user: null, starred: [], following: [] } : {}) }));
  await pg.addInitScript((lang) => { localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", lang); }, c.lang);
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 15000 });
  await pg.waitForTimeout(700);
  const m = await pg.evaluate(() => {
    const rect = (s) => { const e = document.querySelector(s);
      if (!e) return null; const r = e.getBoundingClientRect();
      return { l: +r.left.toFixed(1), r: +r.right.toFixed(1),
        t: +r.top.toFixed(1), b: +r.bottom.toFixed(1),
        w: +r.width.toFixed(1), h: +r.height.toFixed(1),
        cy: +((r.top + r.bottom) / 2).toFixed(1) }; };
    const chips = [...document.querySelectorAll("#channels .chip")].slice(0, 5)
      .map((e) => { const r = e.getBoundingClientRect();
        return { t: e.textContent.trim(), l: +r.left.toFixed(1),
          r: +r.right.toFixed(1), w: +r.width.toFixed(1) }; });
    const shell = rect(".topbar-shell"), brand = rect(".brand"),
      wrap = rect(".channels-wrap"), actions = rect(".topbar-actions"),
      apk = rect("#apkTopBtn"), search = rect("#searchBtn"), auth = rect("#authBtn");
    const cs = getComputedStyle(document.querySelector(".topbar-shell"));
    const acs = getComputedStyle(document.querySelector(".topbar-actions"));
    return { vw: innerWidth, shell, brand, wrap, actions, apk, search, auth, chips,
      shellPadL: cs.paddingLeft, shellPadR: cs.paddingRight,
      shellGap: cs.columnGap, actionGap: acs.columnGap,
      apkLabel: document.querySelector(".apk-top-label")?.offsetParent !== null };
  });
  console.log(c.name, JSON.stringify(m));
  const whole3 = c.lang === "en"
    ? m.chips.length >= 3 && m.chips[1].r <= m.wrap.r + 1
      && m.wrap.r - m.chips[2].l >= 8
    : m.chips.length >= 3 && m.chips[2].r <= m.wrap.r + 1;
  const noOverlap = m.brand.r <= m.wrap.l + 1 && m.wrap.r <= m.actions.l + 1
    && m.apk.r <= m.search.l + 1 && m.search.r <= m.auth.l + 1
    && m.shell.l >= 0 && m.shell.r <= m.vw + 1;
  const centred = [m.brand, m.apk, m.search, m.auth]
    .every((r) => Math.abs(r.cy - m.shell.cy) <= 2);
  ok(c.name + " first-three-chips whole", whole3);
  ok(c.name + " no overlap / inside viewport", noOverlap);
  ok(c.name + " optical centre line", centred);
  ok(c.name + " breathing geometry",
    m.shell.h === 54 && m.search.w === 40 && m.auth.w === 40
    && m.actionGap === "6px"
    && (c.width > 699 || (m.shellGap === "4px"
      && m.shellPadL === "11px" && m.shellPadR === "9px")));
  await pg.screenshot({ path: path.join(repoRoot, `screenshots/v309-topbar-${c.name}.png`),
    clip: { x: 0, y: 0, width: c.width, height: 150 } });
  if (c.name === "390-dark")
    await pg.screenshot({ path: path.join(repoRoot, "screenshots/v309-topbar-home-dark.png") });
  if (c.name === "390-light")
    await pg.screenshot({ path: path.join(repoRoot, "screenshots/v309-topbar-home-light.png") });
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails ? `FAILURES ${fails}` : "ALL PASS");
process.exit(fails ? 1 : 0);

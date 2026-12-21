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
await new Promise(r => srv.listen(8798, r));
const BASE = "http://127.0.0.1:8798";
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
async function page(theme) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: theme });
  const pg = await ctx.newPage();
  await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: { login: "songoao25", avatar: "https://avatars.githubusercontent.com/songoao25" }, starred: [] }) }));
  await pg.route(/\/api\/(following-feed|live-feed)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await pg.addInitScript((t) => { localStorage.setItem("gitgit:theme", t);
    localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); }, theme);
  return { ctx, pg };
}
for (const theme of ["dark", "light"]) {
  const { ctx, pg } = await page(theme);
  await pg.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector("#channels .chip.active", { timeout: 30000 });
  await pg.waitForTimeout(2400);
  const m = await pg.evaluate(() => {
    const nav = document.querySelector("#channels"), wrap = nav.closest(".channels-wrap");
    const fade = wrap.querySelector(".channels-fade");
    const active = nav.querySelector(".chip.active"), ind = nav.querySelector(".chip-indicator");
    const nr = nav.getBoundingClientRect(), ar = active.getBoundingClientRect(), ir = ind.getBoundingClientRect();
    const fcs = getComputedStyle(fade);
    const smart = document.querySelector(".smart-chip"), topic = document.querySelector(".topic-chip");
    const cs = (e) => e ? { bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e).color,
      border: getComputedStyle(e).borderTopColor, text: e.textContent } : null;
    return { active: active.textContent, fadeOn: wrap.classList.contains("fade-on"),
      fadeOpacity: fcs.opacity, fadeRadius: fcs.borderTopLeftRadius,
      fadeBg: fcs.backgroundImage.slice(0, 60), fadeMask: (fcs.maskImage || fcs.webkitMaskImage || "").slice(0, 60),
      activeRightGapToStrip: Math.round(nr.right - ar.right),
      ind: { w: +ir.width.toFixed(1), h: +ir.height.toFixed(1), radius: getComputedStyle(ind).borderTopLeftRadius,
        leftGapToStrip: +(ir.left - nr.left).toFixed(1) },
      smart: cs(smart), topic: cs(topic) };
  });
  console.log("v48", theme, JSON.stringify(m));
  await pg.screenshot({ path: `screenshots/v48-topbar-${theme}-390.png`, clip: { x: 0, y: 0, width: 390, height: 110 } });
  await pg.evaluate(() => {
    const card = [...document.querySelectorAll(".card")].find(c => c.querySelector(".topic-chip") && c.querySelector(".smart-chip"));
    card?.scrollIntoView();
  });
  await pg.waitForTimeout(700);
  const tags = await pg.evaluate(() => {
    const smart = document.querySelector(".card .smart-chip"), topic = document.querySelector(".card .topic-chip");
    const cs = (e) => e ? { bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e).color, text: e.textContent } : null;
    return { smart: cs(smart), topic: cs(topic) };
  });
  console.log("v48 tags", theme, JSON.stringify(tags));
  await pg.screenshot({ path: `screenshots/v48-feed-${theme}-390.png` });
  await pg.evaluate(() => document.querySelector("#feed").scrollTo({ top: 0 }));
  if (theme === "dark") {
    // select 今日精选: active must rest clear of fade, underline whole
    await pg.evaluate(() => document.querySelector('[data-channel="today"]')?.click());
    await pg.waitForTimeout(1100);
    const m2 = await pg.evaluate(() => {
      const nav = document.querySelector("#channels"), wrap = nav.closest(".channels-wrap");
      const active = nav.querySelector(".chip.active"), ind = nav.querySelector(".chip-indicator");
      const nr = nav.getBoundingClientRect(), ar = active.getBoundingClientRect(), ir = ind.getBoundingClientRect();
      return { active: active.textContent, fadeOn: wrap.classList.contains("fade-on"),
        activeRightGap: Math.round(nr.right - ar.right), indRightGap: Math.round(nr.right - ir.right),
        indW: +ir.width.toFixed(1), scrollLeft: Math.round(nav.scrollLeft), navW: nav.clientWidth, chipLeft: active.offsetLeft, chipW: active.offsetWidth, snap: getComputedStyle(nav).scrollSnapType };
    });
    console.log("v48 today selected", JSON.stringify(m2));
    await pg.screenshot({ path: "screenshots/v48-topbar-today-390.png", clip: { x: 0, y: 0, width: 390, height: 110 } });
    const rail = await pg.evaluate(() => [...document.querySelectorAll(".card[data-full] .rail-btn")].slice(0, 4).map((b) => {
      const l = b.querySelector(".label"), c = b.querySelector(".circle");
      const cs = getComputedStyle(l);
      return { text: l.textContent, font: cs.fontSize, lh: cs.lineHeight, weight: cs.fontWeight,
        gap: Math.round(l.getBoundingClientRect().top - c.getBoundingClientRect().bottom),
        btnH: Math.round(b.getBoundingClientRect().height) };
    }));
    console.log("v48 rail labels", JSON.stringify(rail));
    await pg.evaluate(() => { location.hash = ""; document.querySelector("#infoBtn")?.click(); });
    await pg.waitForTimeout(900);
    await pg.evaluate(() => [...document.querySelectorAll("#sheet button,#sheet a")].find((e) => e.textContent.trim().startsWith("设置"))?.click());
    await pg.waitForTimeout(900);
    await pg.evaluate(() => document.querySelector(".sheet-close")?.click());
    await pg.waitForTimeout(500);
    await pg.evaluate(() => document.querySelector("[data-rec]")?.scrollIntoView({ block: "center" }));
    await pg.waitForTimeout(400);
    await pg.screenshot({ path: "screenshots/v48-settings-rec-390.png" });
  }
  await ctx.close();
}
await browser.close(); srv.close();

import { createRequire } from "node:module";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const BASE = process.env.BASE || "http://127.0.0.1:8791";
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
async function shot(name, w, h, theme, clipH) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: w < 700, hasTouch: w < 700 });
  const page = await ctx.newPage();
  await page.addInitScript((t) => {
    localStorage.setItem("gitgit:theme", t);
    if(!window.__showGuide) localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => "zh-CN" });
  }, theme);
  await page.goto(BASE + "/?v=66", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(6500);
  const m = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e);
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), radius: cs.borderTopLeftRadius, corner: cs.cornerShape || "n/a" }; };
    return { shell: r(".topbar-shell"), chip: r("#channels .chip.active"), ind: r(".chip-indicator"),
      channels: r("#channels"), actions: r(".topbar-actions"), inner: r(".card-inner"), rail: r(".rail-actions"),
      lensInTopbar: document.querySelectorAll(".topbar-shell .lg-surface-layer").length,
      tagsBottomGap: (()=>{const t=document.querySelector(".card .topic-row");return t?Math.round(innerHeight-t.getBoundingClientRect().bottom):null})(),
      media: r(".card .media"), rightRail: r("#rightRail"), topbar: r("#topbar") };
  });
  console.log(name, JSON.stringify(m));
  if (clipH) await page.screenshot({ path: `screenshots/${name}.png`, clip: { x: 0, y: 0, width: w, height: clipH } });
  else await page.screenshot({ path: `screenshots/${name}.png` });
  await ctx.close();
}
if(!process.env.ONLY_DESKTOP) await shot("v32-dark-feed", 390, 844, "dark");
await shot("v32-dark-topbar", 390, 844, "dark", 150);
await shot("v32-light-feed", 390, 844, "light");
await shot("v32-light-topbar", 390, 844, "light", 150);
await shot("v31-tablet-820", 820, 1180, "dark");
await shot("v31-desktop-1440", 1440, 900, "dark");
await shot("v31-desktop-1024", 1024, 768, "dark");
await shot("v31-desktop-1440-light", 1440, 900, "light");
await browser.close();
console.log("done");

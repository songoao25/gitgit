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
    localStorage.setItem("gitgit:guideSeen", "true");
    Object.defineProperty(navigator, "language", { get: () => "zh-CN" });
  }, theme);
  await page.goto(BASE + "/?v=67", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector(".card .media", { timeout: 20000 }).catch(()=>{}); await page.waitForTimeout(4500);
  const m = await page.evaluate(() => {
    const icons = [...document.querySelectorAll(".rail-btn")].slice(0,4).map(b=>{
      const svg=b.querySelector("svg"), cir=b.querySelector(".circle");
      if(!svg||!cir) return null;
      const bb=svg.getBBox(), cb=cir.getBoundingClientRect(), sb=svg.getBoundingClientRect();
      const scale=sb.width/16;
      const cx=sb.x+(bb.x+bb.width/2)*scale, cy=sb.y+(bb.y+bb.height/2)*scale;
      return {cls:b.className, dx:+(cx-(cb.x+cb.width/2)).toFixed(2), dy:+(cy-(cb.y+cb.height/2)).toFixed(2),
        bw:+(bb.width*scale).toFixed(1), bh:+(bb.height*scale).toFixed(1)};
    });
    const R = (e) => { if (!e) return null; const b = e.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height),
        right: Math.round(b.right), bottom: Math.round(b.bottom) }; };
    const q = (s) => document.querySelector(s);
    const chips = [...document.querySelectorAll("#channels .chip")].slice(0, 3).map(c => ({ t: c.textContent, ...R(c) }));
    const media = R(q(".card .media")), author = R(q(".card .author-row") || q(".card-info > *")),
      info = R(q(".card-info")), tags = R(q(".card .topic-row"));
    return { brand: R(q(".brand")), channels: R(q("#channels")), chips,
      chanMask: getComputedStyle(q("#channels")).maskImage,
      active: R(q("#channels .chip.active")), ind: R(q(".chip-indicator")),
      media, author, info, tags,
      coverToAuthor: media && author ? author.y - media.bottom : null,
      tagsBottomGap: tags ? innerHeight - tags.bottom : null,
      coverTop: media ? media.y : null, icons };
  });
  console.log(name, JSON.stringify(m));
  if (clipH) await page.screenshot({ path: `screenshots/${name}.png`, clip: { x: 0, y: 0, width: w, height: clipH } });
  else await page.screenshot({ path: `screenshots/${name}.png` });
  await ctx.close();
}
await shot("v33-dark-feed", 390, 844, "dark");
await shot("v33-dark-topbar", 390, 844, "dark", 150);
await shot("v33-light-feed", 390, 844, "light");
await shot("v33-light-topbar", 390, 844, "light", 150);
await shot("v33-tablet-820", 820, 1180, "dark");
await shot("v33-desktop-1024", 1024, 768, "dark");
await shot("v33-desktop-1440", 1440, 900, "dark");
await shot("v33-desktop-1440-light", 1440, 900, "light");
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const fs = await import("node:fs");
  const pool = JSON.parse(fs.readFileSync("site/feed.json", "utf8"));
  const lite = pool.items.filter(i => /litellm/i.test(i.full_name));
  lite.forEach(i=>{i.score=9999;i.channels=['recommend']}); const rest = pool.items.filter(i => !/litellm/i.test(i.full_name)).slice(0, 30).map(i=>({...i,score:0}));
  const body = JSON.stringify({ ...pool, items: [...lite, ...rest] });
  await page.route(/feed\.json/, r => r.fulfill({ contentType: "application/json", body }));
  await page.addInitScript(() => { localStorage.setItem("gitgit:theme","dark");
    localStorage.setItem("gitgit:guideSeen","true");
    Object.defineProperty(navigator,"language",{get:()=>"zh-CN"}); });
  await page.goto(BASE + "/?v=67", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(8000);
  const info = await page.evaluate(() => ({
    title: document.querySelector(".repo-title")?.textContent,
    slides: [...document.querySelectorAll(".card .slide")].map(s=>s.className+" "+(s.querySelector("img")?.src||"").slice(0,70)),
    fit: getComputedStyle(document.querySelector(".card .slide-media")).objectFit }));
  console.log("litellm", JSON.stringify(info));
  await page.evaluate(() => { const t=[...document.querySelectorAll(".repo-title")].find(e=>/litellm/i.test(e.textContent));
    t?.closest(".card")?.scrollIntoView(); });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "screenshots/v33-litellm.png" });
  await page.screenshot({ path: "screenshots/v33-rail-zoom.png", clip: { x: 300, y: 480, width: 90, height: 364 } });
  await ctx.close();
}
await browser.close();
console.log("done");

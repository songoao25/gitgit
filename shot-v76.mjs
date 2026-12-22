import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".svg":"image/svg+xml" };
const srv = http.createServer((req,res)=>{ const p=decodeURIComponent(new URL(req.url,"http://x").pathname);
  let f=path.join(root,p); if(!fs.existsSync(f)||fs.statSync(f).isDirectory()) f=path.join(root,"index.html");
  res.writeHead(200,{"Content-Type":mime[path.extname(f)]||"application/octet-stream"}); fs.createReadStream(f).pipe(res); });
await new Promise(r=>srv.listen(8835,r));
const feedReal=fs.readFileSync("site/feed.json","utf8");
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
async function page(w,h,scheme,lang){
  const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,colorScheme:scheme});
  const pg=await ctx.newPage();
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript(([s,l])=>{localStorage.setItem("gitgit:theme",s);localStorage.setItem("gitgit:guideSeen","true");
    Object.defineProperty(navigator,"language",{get:()=>l});},[scheme,lang]);
  await pg.goto("http://127.0.0.1:8835/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card .repo-title",{timeout:30000});
  await pg.waitForTimeout(2600);
  return {ctx,pg};
}
const measure = () => {
  const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();
    return{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),disp:getComputedStyle(e).display}};
  const gal=document.querySelector("#detailRail .gallery");
  const items=[...document.querySelectorAll("#detailRail .gallery-item")];
  const imgs=[...document.querySelectorAll("#detailRail .gallery-item img")];
  const media=r(".card.settled .media")||r(".card .media");
  const info=r(".card.settled .card-info")||r(".card .card-info");
  return {
    rail:r("#detailRail"), topbar:r("#topbar"), media, info,
    topVoid: media?media.y:null,
    bottomVoid: info?Math.round(innerHeight-(info.y+info.h)):null,
    gallery: gal?{h:Math.round(gal.getBoundingClientRect().height),items:items.length,
      visibleItems:items.filter(i=>i.getBoundingClientRect().height>0&&getComputedStyle(i).display!=="none").length,
      loadedImgs:imgs.filter(i=>i.complete&&i.naturalWidth>0).length,totalImgs:imgs.length}:null,
    overflow:document.documentElement.scrollWidth-innerWidth,
    title:document.querySelector(".card .repo-title")?.textContent,
  };
};
for(const [w,h,name,scheme,lang] of [
  [1024,768,"v76-desk-1024-light","light","zh-CN"],
  [1280,800,"v76-desk-1280-light","light","zh-CN"],
  [1440,900,"v76-desk-1440-light","light","zh-CN"],
  [1440,900,"v76-desk-1440-dark","dark","zh-CN"],
  [1920,1080,"v76-desk-1920-dark","dark","zh-CN"],
  [820,1180,"v76-tab-820-light","light","zh-CN"],
  [390,844,"v76-phone-390-light","light","zh-CN"],
]){
  const {ctx,pg}=await page(w,h,scheme,lang);
  console.log(name,JSON.stringify(await pg.evaluate(measure)));
  await pg.screenshot({path:`screenshots/${name}.png`,animations:"disabled"});
  await ctx.close();
}
// resize adaptive: same page 1440 -> 390 -> 820 -> 1440
{
  const {ctx,pg}=await page(1440,900,"light","zh-CN");
  for(const [w,h] of [[390,844],[820,1180],[1440,900]]){
    await pg.setViewportSize({width:w,height:h}); await pg.waitForTimeout(900);
    console.log("resize",w,JSON.stringify(await pg.evaluate(measure)));
  }
  await ctx.close();
}
await browser.close(); srv.close();

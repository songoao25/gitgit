/* v54 acceptance: REAL live data + REAL images (fetched from
   production /api/news + feed.json, image files downloaded and
   served locally only because sandbox Chromium has no egress).
   No mock copy, no placeholder art. */
import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".svg":"image/svg+xml",".webmanifest":"application/json" };
const srv = http.createServer((req,res)=>{ const p=decodeURIComponent(new URL(req.url,"http://x").pathname);
  let f = p.startsWith("/realimg/") ? path.join("/tmp/v54img/img", path.basename(p)) : path.join(root,p);
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory()) f=path.join(root,"index.html");
  res.writeHead(200,{"Content-Type":mime[path.extname(f)]||"application/octet-stream"}); fs.createReadStream(f).pipe(res); });
await new Promise(r=>srv.listen(8804,r));
const BASE="http://127.0.0.1:8804";
const feedReal = fs.readFileSync("/tmp/v54img/feed-real.json","utf8");
const newsReal = fs.readFileSync("/tmp/v54img/news-real.json","utf8");
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
const measure = () => {
  const card = [...document.querySelectorAll(".card")].find(c => {
    const r=c.getBoundingClientRect(); return r.top>-innerHeight/2 && r.top<innerHeight/2;
  }) || document.querySelector(".card");
  const m=card.querySelector(".media")?.getBoundingClientRect();
  const i=card.querySelector(".card-info")?.getBoundingClientRect();
  const img=card.querySelector(".media img.loaded,.news-img.loaded");
  return { title:card.querySelector(".repo-title")?.textContent?.slice(0,44),
    mediaH:m&&Math.round(m.height), infoH:i&&Math.round(i.height),
    gap:m&&i&&Math.round(i.top-m.bottom), bottomGap:i&&Math.round(innerHeight-i.bottom),
    img:img?img.currentSrc.split("/").pop():null,
    natural:img?img.naturalWidth+"x"+img.naturalHeight:null,
    overflowX:document.documentElement.scrollWidth-innerWidth };
};
for (const [name,w,h] of [["phone-390",390,844],["tablet-820",820,1180],["desktop-1440",1440,900]]) {
  const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,colorScheme:"dark"});
  const pg=await ctx.newPage();
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/news/,r=>r.fulfill({contentType:"application/json",body:newsReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
  await pg.route(/\/api\/(following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript(()=>{localStorage.setItem("gitgit:theme","dark");localStorage.setItem("gitgit:guideSeen","true");
    Object.defineProperty(navigator,"language",{get:()=>"zh-CN"});});
  await pg.goto(BASE+"/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card .repo-title",{timeout:30000}); await pg.waitForTimeout(3500);
  console.log(name,"project",JSON.stringify(await pg.evaluate(measure)));
  await pg.screenshot({path:`screenshots/v54-project-${name}.png`,animations:"disabled"});
  await pg.evaluate(()=>document.querySelector("#feed").scrollBy({top:innerHeight,behavior:"instant"}));
  await pg.waitForTimeout(3000);
  console.log(name,"project2",JSON.stringify(await pg.evaluate(measure)));
  await pg.screenshot({path:`screenshots/v54-project2-${name}.png`,animations:"disabled"});
  await pg.evaluate(()=>{[...document.querySelectorAll("#channels .chip")].find(c=>c.textContent.includes("资讯"))?.click();});
  await pg.waitForSelector(".news-title",{timeout:20000}); await pg.waitForTimeout(3500);
  console.log(name,"news",JSON.stringify(await pg.evaluate(measure)));
  await pg.screenshot({path:`screenshots/v54-news-${name}.png`,animations:"disabled"});
  await pg.evaluate(()=>document.querySelector("#feed").scrollBy({top:innerHeight,behavior:"instant"}));
  await pg.waitForTimeout(3000);
  console.log(name,"news2",JSON.stringify(await pg.evaluate(measure)));
  await pg.screenshot({path:`screenshots/v54-news2-${name}.png`,animations:"disabled"});
  await ctx.close();
}
await browser.close(); srv.close();

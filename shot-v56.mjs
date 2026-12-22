/* v55 PTR full-cycle audit on real data: angle=f(distance), hold
   still, reverse, release refresh keeps cards (no skeleton), indicator
   retracts+hides. Plus feed/news screenshots. */
import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".svg":"image/svg+xml" };
const srv = http.createServer((req,res)=>{ const p=decodeURIComponent(new URL(req.url,"http://x").pathname);
  let f = p.startsWith("/realimg/") ? path.join("/tmp/v54img/img", path.basename(p)) : path.join(root,p);
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory()) f=path.join(root,"index.html");
  res.writeHead(200,{"Content-Type":mime[path.extname(f)]||"application/octet-stream"}); fs.createReadStream(f).pipe(res); });
await new Promise(r=>srv.listen(8807,r));
const BASE="http://127.0.0.1:8807";
const feedReal=fs.readFileSync("/tmp/v54img/feed-real.json","utf8");
const newsReal=fs.readFileSync("/tmp/v54img/news-real.json","utf8");
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,colorScheme:"dark",hasTouch:true,isMobile:true});
const pg=await ctx.newPage();
await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
await pg.route(/\/api\/news/,r=>r.fulfill({contentType:"application/json",body:newsReal}));
await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
await pg.route(/\/api\/(following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
await pg.addInitScript(()=>{localStorage.setItem("gitgit:theme","dark");localStorage.setItem("gitgit:guideSeen","true");
  Object.defineProperty(navigator,"language",{get:()=> "zh-CN"});});
await pg.goto(BASE+"/",{waitUntil:"domcontentloaded"});
await pg.waitForSelector(".card .repo-title",{timeout:30000}); await pg.waitForTimeout(3000);
await pg.screenshot({path:"screenshots/v56-feed-phone-390.png",animations:"disabled"});
const tagBox=await pg.evaluate(()=>{const r=document.querySelector(".topic-row")?.getBoundingClientRect();
 const st=document.querySelector(".stats")?.getBoundingClientRect();
 return {row:r&&{x:r.x,y:r.y,w:r.width,h:r.height},stats:st&&{y:st.y,h:st.height},
 chips:[...document.querySelectorAll(".topic-chip")].map(c=>c.textContent),
 meta:[...document.querySelectorAll(".meta-text")].map(c=>c.textContent),
 smartChips:document.querySelectorAll(".smart-chip").length};});
console.log("tags:",JSON.stringify(tagBox));
if(tagBox.row) await pg.screenshot({path:"screenshots/v56-tags-zoom.png",animations:"disabled",
 clip:{x:0,y:Math.max(0,(tagBox.stats?.y||tagBox.row.y)-16),width:390,height:110}});
const ptr = await pg.evaluate(async () => {
  const feed=document.querySelector("#feed"); feed.scrollTop=0;
  const ind=document.querySelector(".ptr-indicator");
  const fire=(type,y)=>{ const t=new Touch({identifier:1,target:feed,clientX:195,clientY:y});
    feed.dispatchEvent(new TouchEvent(type,{touches:type==="touchend"||type==="touchcancel"?[]:[t],bubbles:true,cancelable:true})); };
  const angle=()=>parseFloat(((ind.querySelector(".spinner").style.transform.match(/rotate\(([\-\d.]+)deg\)/)||[])[1]||0));
  const out=[]; fire("touchstart",200);
  for (const dy of [22,55,110,165,244]) { fire("touchmove",200+dy);
    await new Promise(r=>setTimeout(r,60)); out.push([dy,Math.round(angle())]); }
  await new Promise(r=>setTimeout(r,500)); out.push(["hold",Math.round(angle())]);
  for (const dy of [165,55,0]) { fire("touchmove",200+dy);
    await new Promise(r=>setTimeout(r,60)); out.push([dy,Math.round(angle())]); }
  fire("touchcancel",200);
  await new Promise(r=>setTimeout(r,600));
  out.push(["afterCancelVisible", getComputedStyle(ind).visibility, ind.style.opacity]);
  /* full refresh cycle: pull past threshold, release */
  fire("touchstart",200); fire("touchmove",200+200);
  await new Promise(r=>setTimeout(r,80));
  fire("touchend",400);
  await new Promise(r=>setTimeout(r,350));
  const during={ skeleton: !!document.querySelector(".skeleton"),
    cards: document.querySelectorAll(".card[data-full]").length,
    indVisible: getComputedStyle(ind).visibility };
  await new Promise(r=>setTimeout(r,3500));
  const after={ skeleton: !!document.querySelector(".skeleton"),
    cards: document.querySelectorAll(".card[data-full]").length,
    indVisible: getComputedStyle(ind).visibility, opacity: ind.style.opacity,
    transform: ind.style.transform };
  return { out, during, after };
});
console.log("PTR:", JSON.stringify(ptr));
await pg.screenshot({path:"screenshots/v56-after-refresh-390.png",animations:"disabled"});
await pg.evaluate(()=>{[...document.querySelectorAll("#channels .chip")].find(c=>c.textContent.includes("资讯"))?.click();});
await pg.waitForSelector(".news-title",{timeout:20000}); await pg.waitForTimeout(3000);
console.log("news card:", JSON.stringify(await pg.evaluate(()=>({
  readBtn: !!document.querySelector(".card .news-read"),
  title: document.querySelector(".news-title")?.textContent?.slice(0,40)}))));
await pg.screenshot({path:"screenshots/v56-news-phone-390.png",animations:"disabled"});
/* icon semantic audit: menu (bell/book/gear…) + guide rows */
await pg.evaluate(()=>document.querySelector("#infoBtn")?.click());
await pg.waitForTimeout(900);
await pg.screenshot({path:"screenshots/v56-menu-icons-390.png",animations:"disabled"});
await pg.evaluate(()=>document.querySelector("#infoGuide")?.click());
await pg.waitForTimeout(900);
await pg.screenshot({path:"screenshots/v56-guide-icons-390.png",animations:"disabled"});
console.log("menu:",JSON.stringify(await pg.evaluate(()=>[...document.querySelectorAll(".menu-row span:first-of-type")].map(x=>x.textContent))));
console.log("guide icons:", JSON.stringify(await pg.evaluate(()=>
  [...document.querySelectorAll(".guide-ic svg")].map(x=>x.getAttribute("viewBox")))));
/* channel horizontal swipe: left on info area -> following;
   vertical-dominant move must not switch */
await pg.evaluate(()=>{document.querySelector("#sheetClose")?.click();});
await pg.waitForTimeout(500);
const swipe = await pg.evaluate(async () => {
  const info=document.querySelector(".card-info")||document.querySelector(".card");
  const fire=(type,x,y)=>{ const t=new Touch({identifier:2,target:info,clientX:x,clientY:y});
    info.dispatchEvent(new TouchEvent(type,{touches:type==="touchend"?[]:[t],bubbles:true,cancelable:true})); };
  const active=()=>document.querySelector("#channels .chip.active")?.dataset.channel;
  const before=active();
  fire("touchstart",300,600); fire("touchmove",290,480); fire("touchend",290,480);
  await new Promise(r=>setTimeout(r,400)); const afterVertical=active();
  fire("touchstart",80,600); fire("touchmove",140,605); fire("touchmove",200,608); fire("touchend",200,608);
  await new Promise(r=>setTimeout(r,800)); const afterLeft=active();
  return { before, afterVertical, afterLeft };
});
console.log("channel swipe:", JSON.stringify(swipe));
await browser.close(); srv.close();

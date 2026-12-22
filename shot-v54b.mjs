/* v54 round2 audit: click hot-zone, double-tap zoom, PTR angle
   mapping — measured on real-data cards (see shot-v54.mjs). */
import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".svg":"image/svg+xml" };
const srv = http.createServer((req,res)=>{ const p=decodeURIComponent(new URL(req.url,"http://x").pathname);
  let f = p.startsWith("/realimg/") ? path.join("/tmp/v54img/img", path.basename(p))
    : p==="/icon-v54.html" ? path.join(process.cwd(),"screenshots/icon-v54.html") : path.join(root,p);
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory()) f=path.join(root,"index.html");
  res.writeHead(200,{"Content-Type":mime[path.extname(f)]||"application/octet-stream"}); fs.createReadStream(f).pipe(res); });
await new Promise(r=>srv.listen(8805,r));
const BASE="http://127.0.0.1:8805";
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
  Object.defineProperty(navigator,"language",{get:()=>"zh-CN"});});
await pg.goto(BASE+"/",{waitUntil:"domcontentloaded"});
await pg.waitForSelector(".card .repo-title",{timeout:30000}); await pg.waitForTimeout(3000);
/* PTR angle mapping: dispatch touch pull 0->55->110->55->0 (dy raw,
   pull = dy*0.45 capped 110; angle must follow and reverse) */
const ptr = await pg.evaluate(async () => {
  const feed=document.querySelector("#feed"); feed.scrollTop=0;
  const fire=(type,y)=>{ const t=new Touch({identifier:1,target:feed,clientX:195,clientY:y});
    feed.dispatchEvent(new TouchEvent(type,{touches:type==="touchend"?[]:[t],bubbles:true,cancelable:true})); };
  const angle=()=>{ const tr=document.querySelector(".ptr-indicator .spinner").style.transform;
    return parseFloat((tr.match(/rotate\(([-\d.]+)deg\)/)||[])[1]||0); };
  const out=[]; fire("touchstart",200);
  for (const dy of [22,55,110,165,244,165,55,0]) { fire("touchmove",200+dy);
    await new Promise(r=>setTimeout(r,60)); out.push([dy,Math.round(angle())]); }
  fire("touchend",200); return out;
});
console.log("PTR dy->angle:", JSON.stringify(ptr));
/* stale selection must not eat title tap */
const clickTest = await pg.evaluate(async () => {
  const hook=document.querySelector(".card .hook");
  const range=document.createRange(); range.selectNodeContents(hook);
  const sel=getSelection(); sel.removeAllRanges(); sel.addRange(range);
  const before=String(sel).length;
  const title=document.querySelector(".card .repo-title");
  title.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}));
  title.click();
  await new Promise(r=>setTimeout(r,900));
  return { selBefore:before, sheetOpen:document.body.classList.contains("sheet-open")
    || !!document.querySelector("#sheet:not([hidden]) .detail-title") };
});
console.log("title tap with stale selection:", JSON.stringify(clickTest));
await pg.screenshot({path:"screenshots/v54-detail-after-tap.png",animations:"disabled"});
/* double-tap zoom: touch-action + dblclick default prevented */
const zoom = await pg.evaluate(() => {
  const cs=(s)=>getComputedStyle(document.querySelector(s)).touchAction;
  const ev=new MouseEvent("dblclick",{bubbles:true,cancelable:true});
  document.querySelector(".card .repo-title").dispatchEvent(ev);
  return { media:cs(".card .media"), info:cs(".card-info"), title:cs(".repo-title"),
    dblclickPrevented:ev.defaultPrevented, scale:visualViewport.scale };
});
console.log("zoom guard:", JSON.stringify(zoom));
/* news zh-only + no read-original on card, small entry in detail */
await pg.evaluate(()=>{document.querySelector("#sheetClose")?.click();});
await pg.waitForTimeout(600);
await pg.evaluate(()=>{[...document.querySelectorAll("#channels .chip")].find(c=>c.textContent.includes("资讯"))?.click();});
await pg.waitForSelector(".news-title",{timeout:20000}); await pg.waitForTimeout(2500);
console.log("news card:", JSON.stringify(await pg.evaluate(()=>({
  readBtn: !!document.querySelector(".card .news-read"),
  title: document.querySelector(".news-title")?.textContent?.slice(0,30),
  summary: document.querySelector(".news-summary")?.textContent?.slice(0,30)}))));
await pg.screenshot({path:"screenshots/v54-news-zh-phone-390.png",animations:"disabled"});
await pg.evaluate(()=>document.querySelector(".news-title")?.click());
await pg.waitForTimeout(2500);
console.log("news detail:", JSON.stringify(await pg.evaluate(()=>({
  title: document.querySelector("#newsTitle")?.textContent?.slice(0,30),
  body: document.querySelector("#newsBody")?.textContent?.slice(0,40),
  readSmall: !!document.querySelector(".news-read-small")}))));
await pg.screenshot({path:"screenshots/v54-news-detail-zh.png",animations:"disabled"});
/* toggle back to original */
await pg.evaluate(()=>document.querySelector(".tr-toggle")?.click());
await pg.waitForTimeout(500);
console.log("after toggle:", JSON.stringify(await pg.evaluate(()=>({
  title: document.querySelector("#newsTitle")?.textContent?.slice(0,30),
  btn: document.querySelector(".tr-toggle")?.textContent}))));
await pg.evaluate(()=>{localStorage.setItem("gitgit:trShowOriginal","false");});
/* icon directions contact sheet */
await pg.setViewportSize({width:1180,height:760});
await pg.goto(BASE+"/icon-v54.html",{waitUntil:"load"}); await pg.waitForTimeout(600);
await pg.screenshot({path:"screenshots/v54-icon-directions.png",animations:"disabled"});
await browser.close(); srv.close();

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
await new Promise(r=>srv.listen(8827,r));
const BASE="http://127.0.0.1:8827";
const feedReal=fs.readFileSync("site/feed.json","utf8");
const newsReal=JSON.stringify({items:[{title:"AI model release",url:"https://example.com/a",summary:"Article URL: https://example.com/a Points: 128 # Comments: 42 A real summary sentence about the release.",source:"Hacker News",published:Date.now()-3600000,image:""}]});
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
async function shot(theme, name, channel){
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,colorScheme:theme,hasTouch:true,isMobile:true});
  const pg=await ctx.newPage();
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/news/,r=>r.fulfill({contentType:"application/json",body:newsReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
  await pg.route(/\/api\/(following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript((t)=>{localStorage.setItem("gitgit:theme",t);localStorage.setItem("gitgit:guideSeen","true");
    Object.defineProperty(navigator,"language",{get:()=> "zh-CN"});}, theme);
  await pg.goto(BASE+"/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card .repo-title",{timeout:30000});
  if(channel==="news"){
    await pg.evaluate(()=>{[...document.querySelectorAll("#channels .chip")].find(c=>c.textContent.includes("资讯"))?.click();});
    await pg.waitForSelector(".news-title",{timeout:20000});
  }
  await pg.waitForTimeout(5200);
  const m=await pg.evaluate(()=>{
    const cs=getComputedStyle(document.documentElement);
    const media=document.querySelector(".card.settled .media")||document.querySelector(".card .media");
    const r=media?.getBoundingClientRect();
    const info=document.querySelector(".card.settled .card-info")||document.querySelector(".card-info");
    const ir=info?.getBoundingClientRect();
    return {amb:[cs.getPropertyValue("--amb-a").trim(),cs.getPropertyValue("--amb-b").trim(),cs.getPropertyValue("--amb-c").trim()],
      stage:r&&{w:Math.round(r.width),h:Math.round(r.height),ar:+(r.width/r.height).toFixed(2),top:Math.round(r.top)},
      gap:(r&&ir)?Math.round(ir.top-r.bottom):null,
      title:document.querySelector(".card.settled .repo-title")?.textContent?.slice(0,30)};
  });
  const sys = await pg.evaluate(() => ({
    gesture: !!window.__gesture && window.__gesture.lock(30, 5) === "x" && window.__gesture.lock(5, 30) === "y",
    trStates: [...document.querySelectorAll("[data-tr-state]")].map((e) => e.dataset.trState).slice(0, 6),
    pendingClean: !localStorage.getItem("gitgit:pendingAction"),
  }));
  const circles = await pg.evaluate(() => [...document.querySelectorAll("#authBtn,#infoBtn,.rail-avatar-btn,.rail-plus,.avatar-wrap,.lang-dot,.carousel-dots .dot")].filter(e=>e.offsetParent||e.getBoundingClientRect().width).slice(0,14).map(e=>{const r=e.getBoundingClientRect();return (e.id||e.className)+":"+Math.round(r.width)+"x"+Math.round(r.height)}));
  const zones=await pg.evaluate(()=>({feed:getComputedStyle(document.querySelector("#feed")).touchAction,
 car:document.querySelector(".carousel")?getComputedStyle(document.querySelector(".carousel")).touchAction:"news",
 shadow:getComputedStyle(document.querySelector(".card .media")).boxShadow.slice(0,120),
 auth:(()=>{const r=document.querySelector("#authBtn").getBoundingClientRect();return Math.round(r.width)+"x"+Math.round(r.height)})(),
 info:(()=>{const r=document.querySelector("#infoBtn").getBoundingClientRect();return Math.round(r.width)+"x"+Math.round(r.height)})()}));
  console.log(name, JSON.stringify({ ...m, ...sys, circles, zones }));
  await pg.screenshot({path:`screenshots/${name}.png`,animations:"disabled"});
  await ctx.close();
}
await shot("dark","v67-feed-dark-390","hot");
await shot("light","v67-feed-light-390","hot");
await shot("dark","v67-news-dark-390","news");

await browser.close(); srv.close();

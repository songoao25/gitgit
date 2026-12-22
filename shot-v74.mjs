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
await new Promise(r=>srv.listen(8832,r));
const feedReal=fs.readFileSync("site/feed.json","utf8");
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
async function page(w,h){
  const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,colorScheme:"light"});
  const pg=await ctx.newPage();
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript(()=>{localStorage.setItem("gitgit:theme","light");localStorage.setItem("gitgit:guideSeen","true");
    Object.defineProperty(navigator,"language",{get:()=>"en-US"});});
  await pg.goto("http://127.0.0.1:8832/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card .repo-title",{timeout:30000});
  await pg.waitForTimeout(2200);
  return {ctx,pg};
}
for(const [w,h,name,stats] of [[390,844,"v74-stats-390",1],[820,1180,"v74-size-820",0],[1440,900,"v74-size-1440",0]]){
  const {ctx,pg}=await page(w,h);
  if(stats) await pg.evaluate(()=>{const s=document.querySelector(".card .info-stats")?.closest(".slide");
    const c=s?.closest(".carousel"); if(s&&c){c.scrollLeft=s.offsetLeft;}});
  await pg.waitForTimeout(600);
  const m=await pg.evaluate(()=>{const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}};
    const st=document.querySelector(".card .info-stats");
    return {media:r(".card .media"),auth:document.querySelector("#authBtn")?.textContent,
      statsText:st?.innerText.replace(/\n/g," | "),overflow:document.documentElement.scrollWidth-innerWidth,
      galleryBg:getComputedStyle(document.querySelector(".detail-rail .gallery-item")||document.body).backgroundColor};});
  console.log(name,JSON.stringify(m));
  await pg.screenshot({path:`screenshots/${name}.png`,animations:"disabled"});
  await ctx.close();
}
await browser.close(); srv.close();

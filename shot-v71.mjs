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
await new Promise(r=>srv.listen(8831,r));
const BASE="http://127.0.0.1:8831";
const feedReal=fs.readFileSync("site/feed.json","utf8");
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
async function page(w,h,theme,guide){
  const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,colorScheme:theme});
  const pg=await ctx.newPage();
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript((a)=>{localStorage.setItem("gitgit:theme",a.t); if(a.g)localStorage.setItem("gitgit:guideSeen","true");
    Object.defineProperty(navigator,"language",{get:()=>"zh-CN"});},{t:theme,g:guide});
  await pg.goto(BASE+"/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card .repo-title",{timeout:30000});
  await pg.waitForTimeout(guide?2500:1800);
  return {ctx,pg};
}
for(const [w,h,theme,name,guide] of [[1440,900,"light","v71-desk-1440-light",1],[1920,1080,"dark","v71-desk-1920-dark",1],[1440,900,"light","v71-guide-1440",0]]){
  const {ctx,pg}=await page(w,h,theme,guide);
  const m=await pg.evaluate(()=>{const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}};
    return {topbar:r("#topbar"),feed:r("#feed"),detail:r("#detailRail"),media:r(".card .media"),auth:r("#authBtn"),sheet:r("#sheet"),
      overflow:document.documentElement.scrollWidth-innerWidth,
      blur:getComputedStyle(document.querySelector("#detailRail")).backdropFilter,
      bgAttach:getComputedStyle(document.body).backgroundAttachment};});
  console.log(name,JSON.stringify(m));
  await pg.screenshot({path:`screenshots/${name}.png`,animations:"disabled"});
  await ctx.close();
}
// fps: programmatic continuous scroll 3s at 1440
{
  const {ctx,pg}=await page(1440,900,"light",1);
  const fps=await pg.evaluate(async()=>{const feed=document.querySelector("#feed");const frames=[];let last=performance.now();
    const t0=last;await new Promise(done=>{const step=t=>{frames.push(t-last);last=t;
      feed.scrollTop+=14; if(t-t0<3000)requestAnimationFrame(step);else done();};requestAnimationFrame(step);});
    frames.sort((a,b)=>a-b);const avg=frames.reduce((a,b)=>a+b,0)/frames.length;
    return {frames:frames.length,avgMs:+avg.toFixed(2),p95Ms:+frames[Math.floor(frames.length*.95)].toFixed(2),long:frames.filter(f=>f>34).length};});
  console.log("fps1440",JSON.stringify(fps));
  await ctx.close();
}
await browser.close(); srv.close();

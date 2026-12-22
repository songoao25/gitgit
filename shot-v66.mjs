import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".svg":"image/svg+xml" };
const srv = http.createServer((req,res)=>{ const p=decodeURIComponent(new URL(req.url,"http://x").pathname);
  let f = path.join(root,p);
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory()) f=path.join(root,"index.html");
  res.writeHead(200,{"Content-Type":mime[path.extname(f)]||"application/octet-stream"}); fs.createReadStream(f).pipe(res); });
await new Promise(r=>srv.listen(8821,r));
const BASE="http://127.0.0.1:8821";
const pool=JSON.parse(fs.readFileSync("site/feed.json","utf8"));
const typoItems=pool.items.filter(x=>!(x.media_list||[]).length && !x.media).slice(0,40);
const imgItems=pool.items.filter(x=>(x.media_list||[]).length).slice(0,40);
const feedOf=items=>JSON.stringify({...pool,items,count:items.length});
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
async function shot(theme,name,items,blockOg){
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,colorScheme:theme,hasTouch:true,isMobile:true});
  const pg=await ctx.newPage();
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedOf(items)}));
  await pg.route(/\/api\/news/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[]})}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
  await pg.route(/\/api\/(following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  if(blockOg) await pg.route(/opengraph\.githubassets\.com/,r=>r.abort());
  await pg.addInitScript((t)=>{localStorage.setItem("gitgit:theme",t);localStorage.setItem("gitgit:guideSeen","true");
    Object.defineProperty(navigator,"language",{get:()=> "zh-CN"});}, theme);
  await pg.goto(BASE+"/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card .repo-title",{timeout:30000});
  await pg.waitForTimeout(5200);
  const m=await pg.evaluate(()=>{
    const card=document.querySelector(".card.settled")||document.querySelector(".card");
    const media=card.querySelector(".media"), r=media.getBoundingClientRect();
    const info=card.querySelector(".card-info"), ir=info.getBoundingClientRect();
    const cs=getComputedStyle(media);
    return {cls:card.className, title:card.querySelector(".repo-title")?.textContent,
      stage:{w:Math.round(r.width),h:Math.round(r.height),ar:+(r.width/r.height).toFixed(2),top:Math.round(r.top),bottom:Math.round(r.bottom)},
      flexGrow:cs.flexGrow, maxHeight:cs.maxHeight,
      gap:Math.round(ir.top-r.bottom), infoBottom:Math.round(ir.bottom),
      fbVisible:(()=>{const f=card.querySelector(".slide-fallback");return f?getComputedStyle(f).visibility+"/"+getComputedStyle(f).opacity:null})(),
      sumLines:getComputedStyle(card.querySelector(".card-summary")).webkitLineClamp};
  });
  console.log(name, JSON.stringify(m));
  await pg.screenshot({path:`screenshots/${name}.png`,animations:"disabled"});
  await ctx.close();
}
await shot("dark","v66-typo-dark-390",typoItems,true);
await shot("light","v66-typo-light-390",typoItems,true);
await shot("dark","v66-imgcard-dark-390",imgItems,false);
await browser.close(); srv.close();

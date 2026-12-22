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
await new Promise(r=>srv.listen(8837,r));
const feedReal=fs.readFileSync("site/feed.json","utf8");
let newsBody=JSON.stringify({items:[]});
try{ const n=await (await fetch("https://gitgit.songsong.win/api/news")).json(); newsBody=JSON.stringify(n); fs.writeFileSync("/tmp/news.json",newsBody);}catch{}
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
async function page(w,h,theme,lang,route="/"){
  const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,colorScheme:theme});
  const pg=await ctx.newPage(); const errs=[];
  pg.on("pageerror",e=>errs.push(String(e).slice(0,160)));
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
  await pg.route(/\/api\/news$/,r=>r.fulfill({contentType:"application/json",body:newsBody}));
  await pg.route(/\/api\/(following-feed|live-feed|comments|notifications)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{},notifications:[]})}));
  await pg.addInitScript(([t,l])=>{localStorage.setItem("gitgit:theme",t);localStorage.setItem("gitgit:guideSeen","true");localStorage.setItem("gitgit:lang",l);
    Object.defineProperty(navigator,"language",{get:()=>l==="zh"?"zh-CN":"en-US"});},[theme,lang]);
  await pg.goto("http://127.0.0.1:8837"+route,{waitUntil:"domcontentloaded"});
  await pg.waitForTimeout(2600);
  return {ctx,pg,errs};
}
const audit=(pg)=>pg.evaluate(()=>{
  const de=document.documentElement;
  const clipped=[...document.querySelectorAll("button,a,.chip,.topic-chip,.smart-chip,h1,h2,.page-title")]
    .filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.right>innerWidth+1||r.left<-1)})
    .slice(0,6).map(e=>e.className+":"+e.textContent.trim().slice(0,30));
  const small=[...document.querySelectorAll("button,a")]
    .filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.height<36&&getComputedStyle(e).display!=="none"})
    .slice(0,6).map(e=>e.className+":"+e.textContent.trim().slice(0,20)+":"+Math.round(e.getBoundingClientRect().height));
  return {overflow:de.scrollWidth-innerWidth,clipped,small,
    title:document.title,bodyStart:document.body.innerText.split("\n").filter(Boolean).slice(0,5).join(" | ")};
});
const shots=[
 [390,844,"v82-phone-zh-light","light","zh","/"],
 [390,844,"v82-phone-en-dark","dark","en","/"],
 [820,1180,"v82-tab-zh-dark","dark","zh","/"],
 [1440,900,"v82-desk-en-light","light","en","/"],
 [390,844,"v82-discover-zh-light","light","zh","/discover"],
 [390,844,"v82-settings-en-dark","dark","en","/settings"],
 [390,844,"v82-search-zh-dark","dark","zh","/search"],
 [1440,900,"v82-library-en-light","light","en","/library"],
];
for(const [w,h,name,theme,lang,route] of shots){
  const {ctx,pg,errs}=await page(w,h,theme,lang,route);
  console.log(name,JSON.stringify(await audit(pg)),"errs",JSON.stringify(errs));
  await pg.screenshot({path:`screenshots/${name}.png`,animations:"disabled"});
  await ctx.close();
}
await browser.close(); srv.close();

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
await new Promise(r=>srv.listen(8833,r));
const feedReal=fs.readFileSync("site/feed.json","utf8");
const newsReal=JSON.parse(fs.readFileSync("/tmp/news.json","utf8"));
/* real items, no-image first then with-image, rest as-is */
const noimg=newsReal.items.filter(i=>!i.image), withimg=newsReal.items.filter(i=>i.image);
const newsBody=JSON.stringify({items:[noimg[0],withimg[0],...newsReal.items.filter(i=>i!==noimg[0]&&i!==withimg[0])]});
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
async function page(w,h,theme){
  const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,colorScheme:theme});
  const pg=await ctx.newPage();
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
  await pg.route(/\/api\/news\?article=/,async r=>{
    try{ const resp=await fetch("https://gitgit.songsong.win"+new URL(r.request().url()).pathname+new URL(r.request().url()).search);
      r.fulfill({status:resp.status,contentType:"application/json",body:await resp.text()}); }
    catch{ r.fulfill({contentType:"application/json",body:JSON.stringify({paragraphs:[],images:[]})}); }});
  await pg.route(/\/api\/news$/,r=>r.fulfill({contentType:"application/json",body:newsBody}));
  await pg.route(/\/api\/(following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript((t)=>{localStorage.setItem("gitgit:theme",t);localStorage.setItem("gitgit:guideSeen","true");
    Object.defineProperty(navigator,"language",{get:()=>"en-US"});},theme);
  await pg.goto("http://127.0.0.1:8833/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card .repo-title",{timeout:30000});
  await pg.waitForTimeout(1500);
  return {ctx,pg};
}
async function toNews(pg){
  await pg.evaluate(()=>{ [...document.querySelectorAll("#channels .chip, #channels button, .channel-tab")]
    .find(e=>/News/.test(e.textContent))?.click(); });
  await pg.waitForSelector(".card .news-title",{timeout:20000});
  await pg.waitForTimeout(2500);
}
const audit=(pg)=>pg.evaluate(()=>{
  const rail=document.querySelector("#detailRail");
  const txt=rail?rail.innerText:"";
  const tag=s=>{const e=document.querySelector(s);if(!e)return null;const c=getComputedStyle(e);
    return {bg:c.backgroundColor,color:c.color,h:e.getBoundingClientRect().height,fs:c.fontSize,fw:c.fontWeight}};
  return {railHasProjectImages:/Project images/.test(txt),railHasProjectCard:/Project card/.test(txt),
    railHasStarFork:/\bStar\b|\bFork\b|README/.test(txt),railHead:txt.split("\n").slice(0,4).join(" | "),
    smartCover:!!document.querySelector(".news-smart-cover"),
    overflow:document.documentElement.scrollWidth-innerWidth,
    smartTag:tag(".smart-chip"),topicTag:tag(".topic-chip")};
});
for(const [w,h,name,theme,news] of [
  [1440,900,"v78-desk-news-noimg-1440-light","light",1],
  [1440,900,"v78-desk-news-noimg-1440-dark","dark",1],
  [390,844,"v78-phone-news-noimg-390-light","light",1],
  [820,1180,"v78-tab-news-noimg-820-dark","dark",1],
  [1440,900,"v78-desk-project-tags-1440-light","light",0],
]){
  const {ctx,pg}=await page(w,h,theme);
  if(news) await toNews(pg);
  console.log(name,JSON.stringify(await audit(pg)));
  await pg.screenshot({path:`screenshots/${name}.png`,animations:"disabled"});
  await ctx.close();
}
await browser.close(); srv.close();

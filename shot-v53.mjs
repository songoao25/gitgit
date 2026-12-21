import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".webmanifest":"application/json" };
const srv = http.createServer((req,res)=>{ let p=decodeURIComponent(new URL(req.url,"http://x").pathname);
  let f=path.join(root,p); if(!fs.existsSync(f)||fs.statSync(f).isDirectory()) f=path.join(root,"index.html");
  res.writeHead(200,{"Content-Type":mime[path.extname(f)]||"application/octet-stream"}); fs.createReadStream(f).pipe(res); });
await new Promise(r=>srv.listen(8803,r));
const BASE="http://127.0.0.1:8803";
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,colorScheme:"dark"});
const pg=await ctx.newPage(); const now=Date.now();
await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:{login:"songoao25",avatar:BASE+"/icon-192.png"},starred:[]})}));
await pg.route(/\/api\/(following-feed|live-feed)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[]})}));
await pg.route(/\/api\/news/,r=>{ const u=new URL(r.request().url());
  if(u.searchParams.get("article")) return r.fulfill({contentType:"application/json",body:JSON.stringify({
    paragraphs:["国会已把三项芯片出口管制法案送到总统办公桌上，起因是英伟达爆出重大安全丑闻，年末最后几周两党议员罕见团结一致。众议院周一以 331 比 0 通过了这套方案，其中包括《AI OVERWATCH 法案》《MATCH 法案》和《芯片安全法案》。","法案要求出口到中国等国家的先进 AI 芯片必须先通过国会审查，商务部还要定期报告许可证发放情况。支持者说这是堵住走私漏洞的必要一步，反对者则担心审查会拖慢正常贸易。","英伟达方面回应称公司一直遵守出口管制规定，并支持加强芯片追踪技术。法案接下来送交参议院，预计下个会期表决。"],
    image:BASE+"/icon-512.png", images:[BASE+"/icon-512.png"] })});
  return r.fulfill({contentType:"application/json",body:JSON.stringify({items:[
    {title:"Nvidia scandal propels Congress to crack down on chip exports",url:"https://www.theverge.com/policy/x",
     summary:"Congress has sent three chip export control bills to the president's desk [...]",
     image:BASE+"/icon-512.png",source:"The Verge AI",published:now-3600000}]})}); });
await pg.route(/\/api\/comments/,r=>{ const u=new URL(r.request().url());
  if(u.searchParams.get("counts")){ const counts={}; for(const k of u.searchParams.get("counts").split(",")) counts[k]=3;
    return r.fulfill({contentType:"application/json",body:JSON.stringify({counts})}); }
  return r.fulfill({contentType:"application/json",body:JSON.stringify({count:2,comments:[
    {id:1,parent_id:null,login:"alice-dev",avatar:BASE+"/icon-192.png",body:"331 比 0，这票数太夸张了。",created_at:now-3600000,replies:[]},
    {id:2,parent_id:null,login:"bob",avatar:BASE+"/icon-192.png",body:"芯片追踪这块值得看原文细节。",created_at:now-1800000,replies:[]}]})}); });
await pg.addInitScript(()=>{localStorage.setItem("gitgit:theme","dark");localStorage.setItem("gitgit:guideSeen","true");
  Object.defineProperty(navigator,"language",{get:()=>"zh-CN"});});
await pg.goto(BASE+"/",{waitUntil:"domcontentloaded"});
await pg.waitForSelector(".card[data-full]",{timeout:30000}); await pg.waitForTimeout(1500);
// go to news channel
await pg.evaluate(()=>{ [...document.querySelectorAll("#channels .chip")].find(c=>c.textContent.includes("资讯"))?.click(); });
await pg.waitForSelector(".news-title",{timeout:15000}); await pg.waitForTimeout(1200);
const rail = await pg.evaluate(()=>[...document.querySelectorAll(".card .rail-btn .label")].map(e=>e.textContent));
console.log("rail labels:", rail.join(" | "));
await pg.screenshot({path:"screenshots/v53-news-card-390.png",animations:"disabled"});
await pg.evaluate(()=>document.querySelector(".news-title")?.click());
await pg.waitForTimeout(1800);
const body = await pg.evaluate(()=>({paras:document.querySelectorAll("#newsBody p").length,
  text:document.querySelector("#newsBody")?.textContent.slice(0,80),
  imgLoaded:document.querySelector(".news-gallery img")?.classList.contains("loaded"),
  imgOpacity:document.querySelector(".news-gallery img")?getComputedStyle(document.querySelector(".news-gallery img")).opacity:null,
  actions:[...document.querySelectorAll(".news-actions .btn")].map(b=>b.textContent.trim())}));
console.log("detail:", JSON.stringify(body));
await pg.screenshot({path:"screenshots/v53-news-detail-390.png",animations:"disabled"});
await pg.evaluate(()=>document.querySelector("#newsComment")?.click());
await pg.waitForTimeout(1200);
console.log("comments title:", await pg.evaluate(()=>document.querySelector("#commentsTitle")?.textContent));
await pg.screenshot({path:"screenshots/v53-news-comments-390.png",animations:"disabled"});
await browser.close(); srv.close();

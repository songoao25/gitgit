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
await new Promise(r=>srv.listen(8830,r));
const BASE="http://127.0.0.1:8830";
const feedReal=fs.readFileSync("site/feed.json","utf8");
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
async function ctxPage(theme){
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,colorScheme:theme,hasTouch:true,isMobile:true});
  const pg=await ctx.newPage();
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript((t)=>{localStorage.setItem("gitgit:theme",t);localStorage.setItem("gitgit:guideSeen","true");
    Object.defineProperty(navigator,"language",{get:()=> "zh-CN"});}, theme);
  return {ctx,pg};
}
// discover (PageShell) dark + settings light
for (const [theme,url,name,sel] of [["dark","/discover","v70-discover-dark-390",".page-shell-head"],
  ["light","/settings","v70-settings-light-390",".page-shell-head"],
  ["dark","/library","v70-library-dark-390",".page-shell-head"]]) {
  const {ctx,pg}=await ctxPage(theme);
  await pg.goto(BASE+url,{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(sel,{timeout:20000}); await pg.waitForTimeout(1500);
  const m=await pg.evaluate(()=>{const h=document.querySelector(".page-shell-head");const t=document.querySelector(".page-shell-title");
    const hr=h.getBoundingClientRect(),tr=t.getBoundingClientRect();
    return {title:t.textContent,headTop:Math.round(hr.top),titleDx:Math.round((tr.left+tr.right)/2-195),
      state:document.querySelector("[data-state]")?.dataset.state||null};});
  console.log(name,JSON.stringify(m));
  await pg.screenshot({path:`screenshots/${name}.png`,animations:"disabled"});
  await ctx.close();
}
// sheet stack: detail -> fork(login) -> close pops back to detail
{
  const {ctx,pg}=await ctxPage("dark");
  await pg.goto(BASE+"/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card .repo-title",{timeout:30000}); await pg.waitForTimeout(2500);
  await pg.evaluate(()=>document.querySelector(".card .repo-title")?.click());
  await pg.waitForSelector("#detailFork",{timeout:15000}); await pg.waitForTimeout(800);
  await pg.evaluate(()=>document.querySelector("#detailFork")?.click());
  await pg.waitForTimeout(1200);
  const stacked=await pg.evaluate(()=>({depth:window.__sheetStack.length,
    head:document.querySelector("#sheetBody h2")?.textContent?.slice(0,24)}));
  await pg.screenshot({path:"screenshots/v70-sheet-stack-390.png",animations:"disabled"});
  await pg.evaluate(()=>document.querySelector("#sheetClose")?.click());
  await pg.waitForTimeout(1000);
  const popped=await pg.evaluate(()=>({depth:window.__sheetStack.length,
    backToDetail:!!document.querySelector("#detailFork"),
    sheetHidden:document.querySelector("#sheet").hidden}));
  console.log("sheet-stack",JSON.stringify({stacked,popped}));
  await pg.screenshot({path:"screenshots/v70-sheet-popped-390.png",animations:"disabled"});
  await ctx.close();
}
await browser.close(); srv.close();

import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".svg":"image/svg+xml" };
const srv = http.createServer((req,res)=>{ const p=decodeURIComponent(new URL(req.url,"http://x").pathname);
  let f=path.join(root,p); if(!fs.existsSync(f)||fs.statSync(f).isDirectory()) f=path.join(root,"index.html");
  const hdrs={"Content-Type":mime[path.extname(f)]||"application/octet-stream"};
  if(p==="/"||p.endsWith(".html")){const h=fs.readFileSync(path.join(root,"_headers"),"utf8");const m=h.match(/Content-Security-Policy: (.+)/);if(m)hdrs["Content-Security-Policy"]=m[1];}
  res.writeHead(200,hdrs); fs.createReadStream(f).pipe(res); });
await new Promise(r=>srv.listen(8852,r));
const feedReal=fs.readFileSync("site/feed.json","utf8");
const browser=await chromium.launch({executablePath:exe,args:["--no-sandbox"]});
async function shot(name, viewport, theme, lang="zh-CN"){
  const ctx=await browser.newContext({viewport,colorScheme:theme});
  const pg=await ctx.newPage();
  const errors=[]; pg.on("pageerror",e=>errors.push(String(e))); pg.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  await pg.route(/avatars\.githubusercontent\.com/,r=>r.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==","base64")}));
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:{login:"songoao25",avatar:"https://avatars.githubusercontent.com/u/1?v=4"},starred:[]})}));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript(({theme,lang})=>{localStorage.setItem("gitgit:theme",theme);localStorage.setItem("gitgit:guideSeen","true");
    Object.defineProperty(navigator,"language",{get:()=>lang});},{theme,lang});
  await pg.goto("http://127.0.0.1:8852/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card[data-full]",{timeout:20000}); await pg.waitForTimeout(1400);
  const audit=await pg.evaluate(()=>({
    mains:document.querySelectorAll("main").length,
    viewport:document.querySelector('meta[name="viewport"]')?.content,
    overflow:document.documentElement.scrollWidth-innerWidth,
    title:document.querySelector(".card.settled .repo-title,.card .repo-title")?.textContent?.trim(),
    skip:!!document.querySelector(".skip-link"), authFallback:(()=>{const f=document.querySelector("#authBtn .avatar-fallback");return f?getComputedStyle(f).display:"none"})(), authImgs:document.querySelectorAll("#authBtn img").length,
    dupFallbacks:[...document.querySelectorAll(".avatar-fallback")].filter(f=>{const par=f.parentElement;return par.querySelector("img")&&getComputedStyle(f).display!=="none"&&f.getBoundingClientRect().width>0}).length,
    authBox:(()=>{const a=document.querySelector("#authBtn").getBoundingClientRect(),i=document.querySelector("#infoBtn").getBoundingClientRect();return [Math.round(a.width),Math.round(a.height),Math.round(i.width),Math.round(i.height)]})(),
    safeCases:["freefall.run","//evil.com/x","javascript:alert(1)","java\tscript:alert(1)","data:text/html,x","https://a.com/b","vbscript:x",""].map(u=>safeHref(u)),
    mediaCases:["https://a.com/x.png","//a.com/x.png","javascript:alert(1)","data:image/svg+xml,x","file:///etc/passwd","java\tscript:x",""].map(u=>safeMedia(u)),
    cssSeal:(()=>{const d=document.createElement("div");d.innerHTML=`<div style="--slide-img:${esc(cssMediaUrl("https://a.com/x');position:fixed;inset:0;background:red;--y:url('"))}"></div>`;const el=d.firstElementChild;return {position:el.style.position,inset:el.style.inset,bg:el.style.background,slideImg:el.style.getPropertyValue("--slide-img")};})(),
    mdCases:(()=>{const d={full_name:"a/b",default_branch:"main"};const h=renderMarkdown("[docs][d] ![logo][l] [![ci][b]][c] `https://code.example/x` see https://example.com/path.\n\n[d]: https://example.com/docs\n[l]: https://example.com/logo.png\n[b]: https://img.shields.io/badge/ci-ok-green\n[c]: https://example.com/ci",d);return {html:h,nested:/<a[^>]*>\s*<a/.test(h),codeLink:h.includes("<code><a"),refRaw:h.includes("[docs]"),defRaw:h.includes("[d]:"),trail:h.includes('href="https://example.com/path"')};})(),
    railFallback:(()=>{const f=document.querySelector(".rail-avatar-btn .avatar-fallback");return f?getComputedStyle(f).display+" "+Math.round(f.getBoundingClientRect().height):"none"})(),
  }));
  await pg.screenshot({path:`screenshots/${name}.png`});
  console.log(name,JSON.stringify(audit),"errors",errors.slice(0,3));
  await ctx.close();
  return audit;
}
await shot("v96-phone-zh-dark",{width:390,height:844},"dark");
await shot("v96-phone-zh-light",{width:390,height:844},"light");
await shot("v96-desk-en-light",{width:1440,height:900},"light","en-US");
// sheet focus: open info sheet by keyboard, Tab stays inside, Esc returns focus
{
  const ctx=await browser.newContext({viewport:{width:390,height:844},colorScheme:"dark"});
  const pg=await ctx.newPage();
  await pg.route(/avatars\.githubusercontent\.com/,r=>r.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==","base64")}));
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:{login:"songoao25",avatar:"https://avatars.githubusercontent.com/u/1?v=4"},starred:[]})}));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript(()=>{localStorage.setItem("gitgit:theme","dark");localStorage.setItem("gitgit:guideSeen","true");});
  await pg.goto("http://127.0.0.1:8852/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card[data-full]",{timeout:20000}); await pg.waitForTimeout(900);
  await pg.focus("#infoBtn"); await pg.keyboard.press("Enter"); await pg.waitForTimeout(900);
  const inSheet=await pg.evaluate(()=>document.querySelector("#sheet").contains(document.activeElement));
  for(let i=0;i<12;i++) await pg.keyboard.press("Tab");
  const stillIn=await pg.evaluate(()=>document.querySelector("#sheet").contains(document.activeElement));
  await pg.screenshot({path:"screenshots/v96-sheet-focus-390.png"});
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(1100);
  const returned=await pg.evaluate(()=>document.activeElement?.id);
  console.log("sheet focus",JSON.stringify({inSheet,stillIn,returned}));
  await ctx.close();
}

// v141: discover/library action pill + desktop typo stage measure
for (const [name,url,vp] of [["v96-discover-390","/discover",{width:390,height:844}],["v96-library-390","/library",{width:390,height:844}]]) {
  const ctx=await browser.newContext({viewport:vp,colorScheme:"dark"});
  const pg=await ctx.newPage();
  await pg.route(/avatars\.githubusercontent\.com/,r=>r.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==","base64")}));
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:{login:"songoao25",avatar:"https://avatars.githubusercontent.com/u/1?v=4"},starred:[]})}));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript(()=>{localStorage.setItem("gitgit:theme","dark");localStorage.setItem("gitgit:guideSeen","true");
    localStorage.setItem("gitgit:history",JSON.stringify([{full_name:"morluto/rea",name:"rea",owner:"morluto",description:"Ask your coding agent",stars:507000,forks:121000,language:"TypeScript",ts:Date.now()}]));});
  await pg.goto("http://127.0.0.1:8852"+url,{waitUntil:"domcontentloaded"});
  await pg.waitForTimeout(1600);
  const m=await pg.evaluate(()=>{const b=document.querySelector(".page-shell-head .profile-top-actions .btn");
    return {btn:b?{h:b.getBoundingClientRect().height,r:getComputedStyle(b).borderRadius}:null,
    overflow:document.documentElement.scrollWidth-innerWidth,
    ranks:[...document.querySelectorAll("#topicRank .chip,#langRank .chip")].slice(0,3).map(c=>({t:c.textContent,h:c.getBoundingClientRect().height,color:getComputedStyle(c).color,bg:getComputedStyle(c).backgroundColor,op:getComputedStyle(c).opacity})),
    rankCount:document.querySelectorAll("#topicRank .chip,#langRank .chip").length};});
  await pg.screenshot({path:`screenshots/${name}.png`});
  console.log(name,JSON.stringify(m));
  await ctx.close();
}

// v145 README task list audit (mobile detail + desktop rail)
const taskMd = ["# Demo","","Roadmap for the project with enough descriptive text here.","","- [x] Ship the first release with **bold** notes","- [ ] Add offline mode","  - [ ] Nested task item","  - plain nested item","- [ ] Long task that continues","  on the next indented line here","","1. [x] Ordered task done",""," > - [ ] Quoted task item","> - [x] Quoted task done"].join("\n");
for (const [name,vp,theme] of [["v96-task-390",{width:390,height:844},"dark"],["v96-task-desk-1440",{width:1440,height:900},"light"]]) {
  const ctx=await browser.newContext({viewport:vp,colorScheme:theme});
  const pg=await ctx.newPage(); const errors=[];
  pg.on("pageerror",e=>errors.push(String(e)));
  await pg.route(/avatars\.githubusercontent\.com/,r=>r.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==","base64")}));
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/raw\.githubusercontent\.com/,r=>r.fulfill({contentType:"text/plain",body:taskMd}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript((theme)=>{localStorage.setItem("gitgit:theme",theme);localStorage.setItem("gitgit:guideSeen","true");},theme);
  await pg.goto("http://127.0.0.1:8852/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card[data-full]",{timeout:20000}); await pg.waitForTimeout(1200);
  if (vp.width<700) { await pg.evaluate(()=>document.querySelector(".card .repo-title")?.click()); await pg.waitForTimeout(1800); }
  else await pg.waitForTimeout(1800);
  const m=await pg.evaluate(()=>{const scope=document.querySelector("#detailSummary")||document.querySelector("#drSummary");
    return {boxes:scope?scope.querySelectorAll('.md-task input[type="checkbox"]').length:-1,
      checked:scope?scope.querySelectorAll('.md-task input:checked').length:-1,
      raw:scope?/\[\s*[xX ]\s*\]/.test(scope.textContent):null,
      text:scope?scope.textContent.replace(/\s+/g," ").slice(0,220):null,
      overflow:document.documentElement.scrollWidth-innerWidth};});
  await pg.screenshot({path:`screenshots/${name}.png`});
  console.log(name,JSON.stringify(m),"errors",errors.slice(0,2));
  await ctx.close();
}
await browser.close(); srv.close();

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
await new Promise(r=>srv.listen(8855,r));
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
  await pg.goto("http://127.0.0.1:8855/",{waitUntil:"domcontentloaded"});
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
    mdCases:(()=>{const d={full_name:"a/b",default_branch:"main"};const md=["[docs][d] ![logo][l] [![ci][b]][c] `https://code.example/x` see https://example.com/path.","","[d]: https://example.com/docs","[l]: https://example.com/logo.png","[b]: https://img.shields.io/badge/ci-ok-green","[c]: https://example.com/ci","","Project Title","=============","","## Getting Started ##","","[Jump](#getting-started) note[^n1] _soft_ snake_case_name www.example.com/a, mail dev@example.com <https://angle.example/x>","","[^n1]: Footnote **text** here","","| Name | Value | Note |","|:--|--:|:-:|","| a \\| b | `x|y` | mid |","| short |","","~~~js","const x = 1;","~~~","","<a href=\"https://html.example\"><img src=\"https://img.shields.io/badge/html-ok-green\" alt=\"html\"></a> plain <strong>bold</strong>"].join("\n");const h=renderMarkdown(md,d);const h2=renderMarkdown("[x][d]",d);return {nested:/<a[^>]*>\s*<a/.test(h),codeLink:h.includes("<code><a"),refRaw:h.includes("[docs]"),defRaw:h.includes("[d]:"),trail:h.includes('href="https://example.com/path"'),setext:h.includes('<h1 id="md-h-project-title">'),anchor:h.includes('href="#md-h-getting-started"')&&h.includes('id="md-h-getting-started"'),footnote:h.includes('md-footnotes')&&h.includes('id="md-fn-n1"')&&!h.includes("[^n1]"),underscore:h.includes("<em>soft</em>")&&h.includes("snake_case_name"),www:h.includes('href="https://www.example.com/a"'),email:h.includes('href="mailto:dev@example.com"'),angle:h.includes('href="https://angle.example/x"'),tablePipe:h.includes("a | b")&&h.includes("<code>x|y</code>"),align:h.includes("md-align-right")&&h.includes("md-align-center"),tilde:h.includes('<pre class="md-code" data-lang="js"><code>const x = 1;</code></pre>'),htmlBadge:h.includes('href="https://html.example"')&&h.includes('class="md-badge"'),htmlStrong:h.includes("<strong>bold</strong>"),refLeak:h2.includes("example.com/docs"),v154:(()=>{const d2={full_name:"a/b",default_branch:"main"};const md2=["Hi @octocat and @org/team fix #42 and other/repo#7 :rocket: $x^2+y^2=z^2$ \\*literal\\*","","> [!NOTE] same line alert","","3. third","4. fourth","","    indented code","","line one  ","line two","","$$","E = mc^2","$$","","<p align=\"center\">centered</p>","","<img src=\"https://example.com/hero.png\" width=\"320\" align=\"right\" alt=\"hero\">","","<picture><source media=\"(prefers-color-scheme: dark)\" srcset=\"dark.png\"><source media=\"(prefers-color-scheme: light)\" srcset=\"light.png\"><img src=\"light.png\" alt=\"logo\"></picture>","","https://example.com/demo.mp4","","sha "+"a".repeat(40)].join("\n");const x=renderMarkdown(md2,d2);return {mention:x.includes('href="https://github.com/octocat"'),team:x.includes('/orgs/org/teams/team'),issue:x.includes('/a/b/issues/42'),xissue:x.includes('/other/repo/issues/7'),emoji:x.includes('🚀'),math:x.includes('md-math'),esc:x.includes('*literal*')&&!x.includes('\\*'),alert:x.includes('same line alert'),start:x.includes('start="3"'),indent:x.includes('indented code'),hard:x.includes('line one<br>line two'),mathBlock:x.includes('md-math-block'),align:x.includes('md-align-center'),imgSize:x.includes('width:320px')&&x.includes('md-img-right'),pic:x.includes('md-pic-dark')&&x.includes('md-pic-light'),video:x.includes('<video class="md-video"'),sha:x.includes('/a/b/commit/'+'a'.repeat(40))};})()};})(),
    railFallback:(()=>{const f=document.querySelector(".rail-avatar-btn .avatar-fallback");return f?getComputedStyle(f).display+" "+Math.round(f.getBoundingClientRect().height):"none"})(),
  }));
  await pg.screenshot({path:`screenshots/${name}.png`});
  console.log(name,JSON.stringify(audit),"errors",errors.slice(0,3));
  await ctx.close();
  return audit;
}
await shot("v99-phone-zh-dark",{width:390,height:844},"dark");
await shot("v99-phone-zh-light",{width:390,height:844},"light");
await shot("v99-desk-en-light",{width:1440,height:900},"light","en-US");
// sheet focus: open info sheet by keyboard, Tab stays inside, Esc returns focus
{
  const ctx=await browser.newContext({viewport:{width:390,height:844},colorScheme:"dark"});
  const pg=await ctx.newPage();
  await pg.route(/avatars\.githubusercontent\.com/,r=>r.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==","base64")}));
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:{login:"songoao25",avatar:"https://avatars.githubusercontent.com/u/1?v=4"},starred:[]})}));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript(()=>{localStorage.setItem("gitgit:theme","dark");localStorage.setItem("gitgit:guideSeen","true");});
  await pg.goto("http://127.0.0.1:8855/",{waitUntil:"domcontentloaded"});
  await pg.waitForSelector(".card[data-full]",{timeout:20000}); await pg.waitForTimeout(900);
  await pg.focus("#infoBtn"); await pg.keyboard.press("Enter"); await pg.waitForTimeout(900);
  const inSheet=await pg.evaluate(()=>document.querySelector("#sheet").contains(document.activeElement));
  for(let i=0;i<12;i++) await pg.keyboard.press("Tab");
  const stillIn=await pg.evaluate(()=>document.querySelector("#sheet").contains(document.activeElement));
  await pg.screenshot({path:"screenshots/v99-sheet-focus-390.png"});
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(1100);
  const returned=await pg.evaluate(()=>document.activeElement?.id);
  console.log("sheet focus",JSON.stringify({inSheet,stillIn,returned}));
  await ctx.close();
}

// v141: discover/library action pill + desktop typo stage measure
for (const [name,url,vp] of [["v99-discover-390","/discover",{width:390,height:844}],["v99-library-390","/library",{width:390,height:844}]]) {
  const ctx=await browser.newContext({viewport:vp,colorScheme:"dark"});
  const pg=await ctx.newPage();
  await pg.route(/avatars\.githubusercontent\.com/,r=>r.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==","base64")}));
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:{login:"songoao25",avatar:"https://avatars.githubusercontent.com/u/1?v=4"},starred:[]})}));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript(()=>{localStorage.setItem("gitgit:theme","dark");localStorage.setItem("gitgit:guideSeen","true");
    localStorage.setItem("gitgit:history",JSON.stringify([{full_name:"morluto/rea",name:"rea",owner:"morluto",description:"Ask your coding agent",stars:507000,forks:121000,language:"TypeScript",ts:Date.now()}]));});
  await pg.goto("http://127.0.0.1:8855"+url,{waitUntil:"domcontentloaded"});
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
const taskMd = ["Demo Project","============","","Roadmap for the project with enough descriptive text here.[^n1]","","- [x] Ship the first release with **bold** notes","- [ ] Add offline mode","  - [ ] Nested task item","  - plain nested item","- [ ] Long task that continues","  on the next indented line here","","1. [x] Ordered task done",""," > - [ ] Quoted task item","> - [x] Quoted task done","","| Feature | Status |","|:--|--:|","| Swipe \\| star | ready |","","[^n1]: Footnote rendered at the end."].join("\n");
for (const [name,vp,theme] of [["v99-task-390",{width:390,height:844},"dark"],["v99-task-desk-1440",{width:1440,height:900},"light"]]) {
  const ctx=await browser.newContext({viewport:vp,colorScheme:theme});
  const pg=await ctx.newPage(); const errors=[];
  pg.on("pageerror",e=>errors.push(String(e)));
  await pg.route(/avatars\.githubusercontent\.com/,r=>r.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==","base64")}));
  await pg.route(/feed\.json/,r=>r.fulfill({contentType:"application/json",body:feedReal}));
  await pg.route(/raw\.githubusercontent\.com/,r=>r.fulfill({contentType:"text/plain",body:taskMd}));
  await pg.route(/\/api\/auth\/me/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({configured:true,user:null,starred:[]})}));
  await pg.route(/\/api\/(news|following-feed|live-feed|comments)/,r=>r.fulfill({contentType:"application/json",body:JSON.stringify({items:[],counts:{}})}));
  await pg.addInitScript((theme)=>{localStorage.setItem("gitgit:theme",theme);localStorage.setItem("gitgit:guideSeen","true");},theme);
  await pg.goto("http://127.0.0.1:8855/",{waitUntil:"domcontentloaded"});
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
// v155 README language: OS zh + manual English UI must pick English README;
// Chinese-only README must whole-translate with original toggle.
{
  const zhMd = "# 中文项目\n\n这是一个中文项目介绍，帮助用户快速浏览开源仓库并发现值得星标的作品，包含完整的使用说明和功能列表。\n\n- 功能一：快速浏览\n- 功能二：智能推荐\n";
  const enMd = "# English Project\n\nThis English README explains how the project helps people browse open source repositories quickly and discover works worth starring every day.\n\n- Fast browsing\n- Smart recommendations\n";
  for (const mode of ["localized", "translated"]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
    const pg = await ctx.newPage(); const errors = []; const rawHits = [];
    pg.on("pageerror", e => errors.push(String(e)));
    await pg.route(/avatars\.githubusercontent\.com/, r => r.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64") }));
    await pg.route(/feed\.json/, r => r.fulfill({ contentType: "application/json", body: feedReal }));
    await pg.route(/raw\.githubusercontent\.com/, r => {
      const p = new URL(r.request().url()).pathname; rawHits.push(p.split("/").slice(-2).join("/"));
      if (mode === "localized" && p.endsWith("/README.en.md")) return r.fulfill({ contentType: "text/plain", body: enMd });
      if (p.endsWith("/README.md")) return r.fulfill({ contentType: "text/plain", body: zhMd });
      return r.fulfill({ status: 404, body: "404" });
    });
    await pg.route(/edge\.microsoft\.com/, r => r.fulfill({ status: 401, body: "" }));
    await pg.route(/translate\.googleapis\.com/, r => r.fulfill({ contentType: "application/json",
      body: JSON.stringify([[["Translated README. This project helps people browse open source repositories quickly and discover works worth starring.", "", null, null]]]) }));
    await pg.route(/\/api\/auth\/me/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ configured: true, user: null, starred: [] }) }));
    await pg.route(/\/api\/(news|following-feed|live-feed|comments)/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [], counts: {} }) }));
    await pg.addInitScript(() => { localStorage.setItem("gitgit:theme", "light"); localStorage.setItem("gitgit:guideSeen", "true");
      localStorage.setItem("gitgit:langPref", "en");
      Object.defineProperty(navigator, "language", { get: () => "zh-CN" }); });
    await pg.goto("http://127.0.0.1:8855/", { waitUntil: "domcontentloaded" });
    await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
    await pg.waitForFunction((mode) => {
      const label = document.querySelector("[data-readme-for]");
      return mode === "localized" ? label?.dataset.readmeLang === "localized"
        : label?.dataset.readmeLang === "translated";
    }, mode, { timeout: 20000 }).catch(() => {});
    await pg.waitForTimeout(600);
    const m = await pg.evaluate(() => {
      const el = document.querySelector("#drSummary");
      const label = document.querySelector("[data-readme-for]");
      return { text: el?.textContent.replace(/\s+/g, " ").slice(0, 220),
        hasZh: /[\u4e00-\u9fff]/.test(el?.textContent || ""),
        label: label?.textContent, labelState: label?.dataset.readmeLang,
        overflow: document.documentElement.scrollWidth - innerWidth };
    });
    await pg.screenshot({ path: `screenshots/v99-readme-${mode}-desk.png` });
    let toggle = null;
    if (mode === "translated") {
      await pg.evaluate(() => document.querySelector(".tr-toggle")?.click());
      await pg.waitForTimeout(500);
      toggle = await pg.evaluate(() => ({ hasZh: /[\u4e00-\u9fff]/.test(document.querySelector("#drSummary")?.textContent || ""),
        label: document.querySelector("[data-readme-for]")?.textContent }));
      await pg.evaluate(() => document.querySelector(".tr-toggle")?.click());
      await pg.waitForTimeout(500);
    }
    const dbg = await pg.evaluate(async () => {
      let tr = null, err = null;
      try { tr = await translateText("这是一个中文项目介绍，帮助用户快速浏览开源仓库。"); }
      catch (e) { err = String(e); }
      return { lang: LANG, pref: readmePreferredLang(), auto: trSettings().auto,
        target: trTargetBase(), needs: needsTranslate("这是一个中文项目介绍，帮助用户快速浏览开源仓库。"),
        hasTranslator: "Translator" in window, tr, err };
    });
    console.log("readme-lang", mode, JSON.stringify({ ...m, toggle, dbg, rawHits: rawHits.slice(0, 8) }), "errors", errors.slice(0, 2));
    await ctx.close();
  }
}
await browser.close(); srv.close();

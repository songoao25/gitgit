import { writeFileSync, mkdirSync } from "node:fs";
const CDP = "http://127.0.0.1:9922";
const OUT = "/home/hatch/workspace/gitgit/screenshots";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function newTab(){ const r=await fetch(`${CDP}/json/new?about:blank`,{method:"PUT"}); return r.json(); }
function connect(wsUrl){ return new Promise((resolve,reject)=>{ const ws=new WebSocket(wsUrl); let id=0; const pending=new Map(); const handlers=[];
  ws.onmessage=(ev)=>{const m=JSON.parse(ev.data); if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);} else handlers.forEach(h=>h(m));};
  ws.onopen=()=>resolve({send:(method,params={})=>new Promise(res=>{const mid=++id;pending.set(mid,res);ws.send(JSON.stringify({id:mid,method,params}));}),on:h=>handlers.push(h),close:()=>ws.close()});
  ws.onerror=reject; }); }
async function evalJs(cdp,e){ const r=await cdp.send("Runtime.evaluate",{expression:e,returnByValue:true}); return r.result?.result?.value; }
async function setup(cdp){ await cdp.send("Page.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await cdp.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-color-scheme",value:"dark"}]});
  await cdp.send("Page.addScriptToEvaluateOnNewDocument",{source:"try{localStorage.clear()}catch(e){} Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});"}); }
async function capture(cdp,name){ const r=await cdp.send("Page.captureScreenshot",{format:"png"}); writeFileSync(`${OUT}/${name}.png`,Buffer.from(r.result.data,"base64")); console.log(name,"saved"); }
// 1 loading state: pause /api/feed
{ const tab=await newTab(); const cdp=await connect(tab.webSocketDebuggerUrl); await setup(cdp);
  await cdp.send("Page.navigate",{url:"https://gitgit.songsong.win/"});
  await sleep(1500);
  await evalJs(cdp,`(async()=>{const rs=await navigator.serviceWorker.getRegistrations();await Promise.all(rs.map(r=>r.unregister()));const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)));return true;})()`);
  await cdp.send("Fetch.enable",{patterns:[{urlPattern:"*api/feed*"}]});
  cdp.on(()=>{}); // requests stay paused
  await cdp.send("Page.navigate",{url:"https://gitgit.songsong.win/"});
  await sleep(1800);
  console.log("loading skeleton:", await evalJs(cdp,`!!document.querySelector('.skeleton .sk-brand')`));
  await capture(cdp,"iphone-loading-v10");
  cdp.close(); await fetch(`${CDP}/json/close/${tab.id}`).catch(()=>{}); }
// 2 feed + nav measure
{ const tab=await newTab(); const cdp=await connect(tab.webSocketDebuggerUrl); await setup(cdp);
  await cdp.send("Page.navigate",{url:"https://gitgit.songsong.win/"});
  for(let i=0;i<60;i++){ if(await evalJs(cdp,`!!document.querySelector('.card[data-full]')`)) break; await sleep(500); }
  await sleep(2400);
  console.log("nav measure:", await evalJs(cdp,`(()=>{const s=document.querySelector('#navSlider').getBoundingClientRect();const b=document.querySelector('.nav-btn.active').getBoundingClientRect();const icon=document.querySelector('.nav-btn.active svg').getBoundingClientRect();return JSON.stringify({sliderCx:+(s.left+s.width/2).toFixed(2),btnCx:+(b.left+b.width/2).toFixed(2),iconCx:+(icon.left+icon.width/2).toFixed(2),sliderW:+s.width.toFixed(2),btnW:+b.width.toFixed(2),idx:document.querySelector('#bottomNav').dataset.activeIndex});})()`));
  await capture(cdp,"iphone-390x844-dark-v10");
  // switch to discover, measure again after spring
  await evalJs(cdp,`document.querySelector('[data-nav="discover"]').click()`);
  await sleep(900);
  console.log("nav measure discover:", await evalJs(cdp,`(()=>{const s=document.querySelector('#navSlider').getBoundingClientRect();const b=document.querySelector('.nav-btn.active').getBoundingClientRect();return JSON.stringify({deltaCx:+((s.left+s.width/2)-(b.left+b.width/2)).toFixed(2),idx:document.querySelector('#bottomNav').dataset.activeIndex});})()`));
  await capture(cdp,"iphone-discover-v10");
  cdp.close(); await fetch(`${CDP}/json/close/${tab.id}`).catch(()=>{}); }
// 3 profile
{ const tab=await newTab(); const cdp=await connect(tab.webSocketDebuggerUrl); await setup(cdp);
  await cdp.send("Page.navigate",{url:"https://gitgit.songsong.win/@songoao25"});
  for(let i=0;i<60;i++){ if(await evalJs(cdp,`document.querySelectorAll('.work-tile').length>=3`)) break; await sleep(500); }
  await sleep(1800);
  await capture(cdp,"iphone-profile-v10");
  cdp.close(); await fetch(`${CDP}/json/close/${tab.id}`).catch(()=>{}); }
console.log("ALL DONE");

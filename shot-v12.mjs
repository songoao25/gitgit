import{writeFileSync}from"node:fs";const CDP="http://127.0.0.1:9922";const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function tab(){const r=await fetch(`${CDP}/json/new?about:blank`,{method:"PUT"});return r.json();}
function conn(u){return new Promise((res,rej)=>{const ws=new WebSocket(u);let id=0;const p=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m);p.delete(m.id);}};ws.onopen=()=>res({send:(m,params={})=>new Promise(r=>{const i=++id;p.set(i,r);ws.send(JSON.stringify({id:i,method:m,params}));}),close:()=>ws.close()});ws.onerror=rej;});}
async function ev(c,e){const r=await c.send("Runtime.evaluate",{expression:e,returnByValue:true});return r.result?.result?.value;}
for(const[theme,name]of[["dark","iphone-390x844-dark-v12"],["light","iphone-390x844-light-v12"]]){
 const t=await tab();const c=await conn(t.webSocketDebuggerUrl);
 await c.send("Page.enable");await c.send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:2,mobile:true});
 await c.send("Page.addScriptToEvaluateOnNewDocument",{source:`localStorage.clear();localStorage.setItem('gitgit:theme','${theme}');Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});`});
 await c.send("Page.navigate",{url:"https://gitgit.songsong.win/"});
 for(let i=0;i<60;i++){if(await ev(c,`!!document.querySelector('.card[data-full]')`))break;await sleep(500);}
 await sleep(3000);
 // scroll feed down hard: nav must stay
 await ev(c,`document.querySelector('#feed').scrollTop=3000;'scrolled'`);await sleep(900);
 console.log(theme,"nav after scroll:",await ev(c,`(()=>{const n=document.querySelector('#bottomNav');const r=n.getBoundingClientRect();return JSON.stringify({top:Math.round(r.top),bottom:Math.round(r.bottom),opacity:getComputedStyle(n).opacity,defined:!!customElements.get('lg-navbar'),filter:n.querySelector('.lg-nav__copy')?getComputedStyle(n.querySelector('.lg-nav__copy')).filter.slice(0,40):null});})()`));
 const r=await c.send("Page.captureScreenshot",{format:"png"});writeFileSync(`/home/hatch/workspace/gitgit/screenshots/${name}.png`,Buffer.from(r.result.data,"base64"));
 if(theme==="dark"){const r2=await c.send("Page.captureScreenshot",{format:"png",clip:{x:0,y:700,width:390,height:144,scale:2}});writeFileSync(`/home/hatch/workspace/gitgit/screenshots/nav-closeup-v12.png`,Buffer.from(r2.result.data,"base64"));}
 console.log(name,"saved");c.close();await fetch(`${CDP}/json/close/${t.id}`).catch(()=>{});
}

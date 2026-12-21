import { writeFileSync } from "node:fs";
const CDP = "http://127.0.0.1:9922", BASE = "https://gitgit.songsong.win";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function session(theme) {
  const t = await (await fetch(`${CDP}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const p = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; p.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (e) => {
    const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) console.log("EXC", JSON.stringify(r.result.exceptionDetails).slice(0, 250));
    return r.result?.result?.value;
  };
  const shot = async (name, clip) => {
    const r = await send("Page.captureScreenshot", clip ? { format: "png", clip: { ...clip, scale: 3 } } : { format: "png" });
    writeFileSync(`/home/hatch/workspace/gitgit/screenshots/${name}.png`, Buffer.from(r.result.data, "base64"));
    console.log(name, "saved");
  };
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `
    if (!sessionStorage.getItem('v23binit')) { localStorage.clear(); sessionStorage.setItem('v23binit','1');
      localStorage.setItem('gitgit:theme','${theme}'); }
    Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});
    const __f = window.fetch.bind(window);
    window.fetch = (url, init) => { const u = String(url);
      if (u.includes('/api/auth/me')) return Promise.resolve(new Response(JSON.stringify(
        {configured:true,user:{login:'songoao25',avatar:'https://github.com/songoao25.png?size=80'},starred:[]}),
        {headers:{'Content-Type':'application/json'}}));
      return __f(url, init); };` });
  return { send, ev, shot };
}
for (const theme of ["dark", "light"]) {
  const { send, ev, shot } = await session(theme);
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(9000);
  console.log(theme, "guide-rows", await ev(`JSON.stringify([...document.querySelectorAll('.guide-row')].map(r=>{const ic=r.querySelector('.guide-ic').getBoundingClientRect(),p=r.querySelector('p').getBoundingClientRect();return Math.round(Math.abs((ic.top+ic.height/2)-(p.top+p.height/2))*10)/10;}))`));
  await shot(`v23-${theme}-guide`);
  await ev(`document.querySelector('#guideStart')?.click()`);
  await sleep(3000);
  console.log(theme, "tr-trace", await ev(`document.querySelectorAll('.tr-btn').length`),
    "amb", await ev(`getComputedStyle(document.documentElement).getPropertyValue('--amb-a')`),
    "tags", await ev(`JSON.stringify([...document.querySelectorAll('.topic-row')].slice(0,6).map(t=>Math.round(t.getBoundingClientRect().height)))`));
  await shot(`v23-${theme}-amb1`);
  // fps during programmatic swipe through 3 cards
  const fps = await ev(`new Promise(res=>{const f=document.querySelector('#feed');let n=0;const t0=performance.now();
    const loop=()=>{n++;if(performance.now()-t0<2400)requestAnimationFrame(loop);else res(Math.round(n/2.4));};
    requestAnimationFrame(loop); f.scrollBy({top:f.clientHeight*3,behavior:'smooth'});})`);
  console.log(theme, "fps-swipe", fps);
  await sleep(2500);
  console.log(theme, "amb2", await ev(`getComputedStyle(document.documentElement).getPropertyValue('--amb-a')`));
  await shot(`v23-${theme}-amb2`);
  await ev(`(()=>{const f=document.querySelector('#feed');f.scrollBy({top:f.clientHeight,behavior:'smooth'});})()`);
  await sleep(2800);
  console.log(theme, "amb3", await ev(`getComputedStyle(document.documentElement).getPropertyValue('--amb-a')`));
  await shot(`v23-${theme}-amb3`);
  // mid-swipe state: half card under topbar
  await ev(`(()=>{const f=document.querySelector('#feed');f.style.scrollSnapType='none';f.scrollTop+=f.clientHeight*0.45;})()`);
  await sleep(900);
  await shot(`v23-${theme}-midswipe`);
  await ev(`(()=>{const f=document.querySelector('#feed');f.style.scrollSnapType='';f.scrollTo({top:0,behavior:'smooth'});})()`);
  await sleep(2200);
  // info grouped list
  await ev(`document.querySelector('#infoBtn').click()`);
  await sleep(1600);
  await shot(`v23-${theme}-info`);
  await ev(`document.querySelector('#infoSettings')?.click()`);
  await sleep(1600);
  await shot(`v23-${theme}-settings`);
  await ev(`document.querySelector('#settingsBack')?.click()`);
  await sleep(1200);
  await ev(`document.querySelector('#infoBtn').click()`);
  await sleep(1400);
  await ev(`document.querySelector('#infoInstall')?.click()`);
  await sleep(1500);
  await ev(`document.querySelector('#sheetBody').scrollTop = 99999`);
  await sleep(900);
  await shot(`v23-${theme}-install-mirrors`);
  const mb = await ev(`JSON.stringify((()=>{const r=document.querySelector('.mirror-link').getBoundingClientRect();return{x:r.left-6,y:r.top-6,width:170,height:r.height+12};})())`);
  await shot(`v23-${theme}-mirror-corner`, JSON.parse(mb));
  await ev(`document.querySelector('#sheetClose').click()`);
  await sleep(900);
  await ev(`document.querySelector('.card .hook')?.click()`);
  await sleep(2200);
  await shot(`v23-${theme}-detail`);
}
console.log("done");

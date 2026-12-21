import { writeFileSync } from "node:fs";
const CDP = "http://127.0.0.1:9922", BASE = process.env.BASE || "http://127.0.0.1:8811";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function session(theme) {
  const t = await (await fetch(`${CDP}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const p = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; p.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (e) => {
    const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) console.log("EXC", JSON.stringify(r.result.exceptionDetails).slice(0, 300));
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
    if (!sessionStorage.getItem('v23init')) {
      localStorage.clear(); sessionStorage.setItem('v23init','1');
      localStorage.setItem('gitgit:theme','${theme}');
    }
    Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});
    const __f = window.fetch.bind(window);
    window.fetch = (url, init) => { const u = String(url);
      if (u.includes('/api/auth/me')) return Promise.resolve(new Response(JSON.stringify(
        {configured:true,user:{login:'songoao25',avatar:'https://github.com/songoao25.png?size=80'},starred:[]}),
        {headers:{'Content-Type':'application/json'}}));
      return __f(url, init); };` });
  return { send, ev, shot };
}
const centerDelta = `((sel) => { const sheet=document.querySelector('#sheet').getBoundingClientRect();
  const sc=sheet.left+sheet.width/2;
  const out={sheetCenter:Math.round(sc*10)/10};
  for (const [k,s] of Object.entries(sel)) { const el=document.querySelector(s); if(!el){out[k]=null;continue;}
    const r=el.getBoundingClientRect(); out[k]=Math.round(Math.abs(r.left+r.width/2-sc)*10)/10; }
  return JSON.stringify(out); })`;
for (const theme of ["dark", "light"]) {
  const { send, ev, shot } = await session(theme);
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(9000);
  console.log(theme, "guide-centers", await ev(`${centerDelta}({brand:'.guide-brand',title:'.guide-head h2',terms:'.guide-terms',start:'#guideStart',skip:'#guideSkip',list:'.guide-list'})`));
  console.log(theme, "guide-rows", await ev(`JSON.stringify([...document.querySelectorAll('.guide-row')].map(r=>{const ic=r.querySelector('.guide-ic').getBoundingClientRect(),p=r.querySelector('p').getBoundingClientRect();return Math.round(Math.abs((ic.top+ic.height/2)-(p.top+p.height/2))*10)/10;}))`));
  await shot(`v23-${theme}-guide`);
  const gb = await ev(`JSON.stringify((()=>{const r=document.querySelector('#guideStart').getBoundingClientRect();return{x:r.left-6,y:r.top-6,width:150,height:r.height+12};})())`);
  await shot(`v23-${theme}-guide-btn-corner`, JSON.parse(gb));
  await ev(`document.querySelector('#guideStart')?.click()`);
  await sleep(2500);
  console.log(theme, "cover", await ev(`JSON.stringify((()=>{const m=document.querySelector('.card[data-full] .media')||document.querySelector('.card .media');const r=m.getBoundingClientRect();return{w:Math.round(r.width),h:Math.round(r.height),left:Math.round(r.left),right:Math.round(390-r.right),ratio:Math.round(r.width/r.height*100)/100};})())`));
  await shot(`v23-${theme}-feed`);
  const cb = await ev(`JSON.stringify((()=>{const r=document.querySelector('.card .media').getBoundingClientRect();return{x:0,y:r.top-4,width:170,height:110};})())`);
  await shot(`v23-${theme}-cover-corner`, JSON.parse(cb));
  // install sheet mirrors
  await ev(`document.querySelector('#infoBtn').click()`);
  await sleep(1400);
  await ev(`document.querySelector('#infoInstall')?.click()`);
  await sleep(1600);
  await ev(`document.querySelector('#sheetBody').scrollTop = 99999`);
  await sleep(900);
  console.log(theme, "mirror-contour", await ev(`JSON.stringify([...document.querySelectorAll('.mirror-link')].slice(0,2).map(a=>{const r=a.getBoundingClientRect(),s=a.querySelector('.lg-surface-layer'),sr=s?.getBoundingClientRect(),cs=getComputedStyle(a);return{hostBorder:cs.borderTopColor,surf:s?{dx:Math.round((sr.left-r.left)*10)/10,dy:Math.round((sr.top-r.top)*10)/10,dw:Math.round((sr.width-r.width)*10)/10,dh:Math.round((sr.height-r.height)*10)/10}:null};}))`));
  await shot(`v23-${theme}-install-mirrors`);
  const mb = await ev(`JSON.stringify((()=>{const r=document.querySelector('.mirror-link').getBoundingClientRect();return{x:r.left-6,y:r.top-6,width:170,height:r.height+12};})())`);
  await shot(`v23-${theme}-mirror-corner`, JSON.parse(mb));
  // settings
  await ev(`document.querySelector('#sheetClose').click()`);
  await sleep(900);
  await ev(`document.querySelector('#infoBtn').click()`);
  await sleep(1200);
  await ev(`document.querySelector('#infoSettings')?.click()`);
  await sleep(1500);
  await shot(`v23-${theme}-settings`);
  // detail
  await ev(`document.querySelector('#sheetClose').click()`);
  await sleep(900);
  await ev(`document.querySelector('.card[data-full] .hook, .card .hook')?.click()`);
  await sleep(2200);
  console.log(theme, "detail", await ev(`document.querySelector('#sheetBody h2')?.textContent || null`));
  await shot(`v23-${theme}-detail`);
}
console.log("done");

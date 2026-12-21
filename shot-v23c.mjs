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
  const shot = async (name) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`/home/hatch/workspace/gitgit/screenshots/${name}.png`, Buffer.from(r.result.data, "base64"));
    console.log(name, "saved");
  };
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `
    if (!sessionStorage.getItem('v23cinit')) { localStorage.clear(); sessionStorage.setItem('v23cinit','1');
      localStorage.setItem('gitgit:theme','${theme}'); localStorage.setItem('gitgit:guideSeen','true'); }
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
  console.log(theme, "default-channel", await ev(`document.querySelector('.chip.active')?.dataset.channel`));
  // rapid taps across channels, then measure indicator vs active chip
  await ev(`(async()=>{const chips=[...document.querySelectorAll('.chip')];
    for(const i of [3,5,2,6,1,0]){chips[i]?.click();await new Promise(r=>setTimeout(r,90));}})()`);
  await sleep(1600);
  console.log(theme, "indicator", await ev(`JSON.stringify((()=>{const a=document.querySelector('.chip.active'),i=document.querySelector('.chip-indicator');
    const ar=a.getBoundingClientRect(),ir=i.getBoundingClientRect();
    return{active:a.dataset.channel,dx:Math.round(Math.abs(ar.left-ir.left)*10)/10,dw:Math.round(Math.abs(ar.width-ir.width)*10)/10};})())`));
  await shot(`v23-${theme}-feed`);
  await ev(`document.querySelector('#infoBtn').click()`);
  await sleep(1400);
  await ev(`document.querySelector('#infoSettings')?.click()`);
  await sleep(1500);
  await shot(`v23-${theme}-settings`);
  await ev(`history.pushState(null,'','/@songoao25'); dispatchEvent(new PopStateEvent('popstate'))`);
  await sleep(6000);
  console.log(theme, "profile-toast-hidden", await ev(`document.querySelector('#toast').hidden`),
    "works", await ev(`document.querySelectorAll('.work-tile').length`));
  await shot(`v23-${theme}-profile`);
}
console.log("done");

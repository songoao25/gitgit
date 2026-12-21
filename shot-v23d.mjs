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
    if (!sessionStorage.getItem('v23dinit')) { localStorage.clear(); sessionStorage.setItem('v23dinit','1');
      localStorage.setItem('gitgit:theme','${theme}'); localStorage.setItem('gitgit:guideSeen','true'); }
    Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});` });
  return { send, ev, shot };
}
for (const theme of ["dark", "light"]) {
  const { send, ev, shot } = await session(theme);
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(9000);
  console.log(theme, "rail", await ev(`JSON.stringify([...document.querySelectorAll('.card .rail-btn .label')].slice(0,4).map(x=>x.textContent))`));
  await shot(`v23-${theme}-feed`);
  // detail sheet detent: drag head up -> full
  await ev(`document.querySelector('.card .hook')?.click()`);
  await sleep(2200);
  const h1 = await ev(`Math.round(document.querySelector('#sheet').getBoundingClientRect().height)`);
  await ev(`(()=>{const head=document.querySelector('#sheetHead');const r=head.getBoundingClientRect();
    const opts={pointerId:7,bubbles:true,clientX:195,clientY:r.top+16};
    head.dispatchEvent(new PointerEvent('pointerdown',opts));
    for(let i=1;i<=6;i++) dispatchEvent(new PointerEvent('pointermove',{...opts,clientY:r.top+16-i*22}));
    dispatchEvent(new PointerEvent('pointerup',{...opts,clientY:r.top+16-132}));})()`);
  await sleep(1100);
  const h2 = await ev(`Math.round(document.querySelector('#sheet').getBoundingClientRect().height)`);
  console.log(theme, "sheet-heights half/full", h1, h2, "full-class", await ev(`document.querySelector('#sheet').classList.contains('full')`));
  await shot(`v23-${theme}-detail-full`);
  await ev(`document.querySelector('#sheetClose').click()`);
  await sleep(1000);
  // profile three tabs (unauth direct; may rate-limit, pool fallback)
  await send("Page.navigate", { url: BASE + "/@songoao25" });
  await sleep(8000);
  console.log(theme, "profile-tabs", await ev(`JSON.stringify([...document.querySelectorAll('.profile-tabs button')].map(b=>b.textContent))`),
    "topbar-top", await ev(`Math.round(document.querySelector('.profile-topbar')?.getBoundingClientRect().top ?? -1)`),
    "toast-hidden", await ev(`document.querySelector('#toast').hidden`));
  await shot(`v23-${theme}-profile`);
  await ev(`document.querySelector('[data-tab="liked"]')?.click()`);
  await sleep(1200);
  await shot(`v23-${theme}-profile-starred`);
}
console.log("done");

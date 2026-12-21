import { writeFileSync } from "node:fs";
const CDP = "http://127.0.0.1:9922", BASE = process.env.BASE || "https://gitgit.songsong.win";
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
  const shot = async (name) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`/home/hatch/workspace/gitgit/screenshots/${name}.png`, Buffer.from(r.result.data, "base64"));
    console.log(name, "saved");
  };
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `
    if (!sessionStorage.getItem('v22init')) {
      localStorage.clear(); sessionStorage.setItem('v22init','1');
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
for (const theme of ["dark", "light"]) {
  const { send, ev, shot } = await session(theme);
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(9000);
  // 1) first-visit guide (guideSeen not set)
  console.log(theme, "guide", await ev(`document.querySelector('#sheetBody h2')?.textContent || null`));
  await shot(`v22-${theme}-guide`);
  await ev(`document.querySelector('#guideStart')?.click()`);
  await sleep(1200);
  // 2) translate first card hook
  const before = await ev(`(() => { const c=document.querySelector('.card[data-full]'); return {hook:c?.querySelector('.hook')?.textContent, btn:c?.querySelector('.tr-btn')?.textContent || null}; })()`);
  console.log(theme, "hook-before", JSON.stringify(before));
  await sleep(7000); // auto-translate, no button tap
  const after = await ev(`(() => { const c=document.querySelector('.card[data-full]'); return {hook:c?.querySelector('.hook')?.textContent, btn:c?.querySelector('.tr-btn')?.textContent || null}; })()`);
  console.log(theme, "hook-after", JSON.stringify(after));
  await shot(`v22-${theme}-translate`);
  // 3) install sheet via info layer
  await ev(`document.querySelector('#infoBtn').click()`);
  await sleep(1500);
  await ev(`document.querySelector('#infoInstall')?.click()`);
  await sleep(1500);
  console.log(theme, "install", await ev(`JSON.stringify({h:document.querySelector('#sheetBody h2')?.textContent, mirrors:[...document.querySelectorAll('.mirror-link')].map(a=>a.href)})`));
  await shot(`v22-${theme}-install`);
  await ev(`document.querySelector('#sheetBody').scrollTop = 99999`);
  await sleep(800);
  await shot(`v22-${theme}-install-mirrors`);
  // 4) settings translation switch + profile avatar top
  await ev(`document.querySelector('#sheetClose').click()`);
  await sleep(900);
  await ev(`document.querySelector('#infoBtn').click()`);
  await sleep(1200);
  await ev(`document.querySelector('#infoSettings')?.click()`);
  await sleep(1500);
  console.log(theme, "settings-tr", await ev(`JSON.stringify({sw:document.querySelector('#trAutoSwitch')?.className, targets:[...document.querySelectorAll('[data-trtarget]')].map(b=>b.textContent+':'+b.className)})`));
  await shot(`v22-${theme}-settings-translate`);
  console.log(theme, "align-delta", await ev(`JSON.stringify([...document.querySelectorAll('.settings-row-btn')].slice(0,4).map(b=>{const ic=b.querySelector('.ic'); if(!ic) return null; const r=ic.getBoundingClientRect(), br=b.getBoundingClientRect(); return Math.round(Math.abs((r.top+r.height/2)-(br.top+br.height/2))*10)/10;}))`));
  console.log(theme, "cover", await ev(`JSON.stringify((()=>{const m=document.querySelector('.card[data-full] .media'); return m?{w:Math.round(m.getBoundingClientRect().width),h:Math.round(m.getBoundingClientRect().height)}:null})())`));
  await ev(`history.pushState(null,'','/@songoao25'); dispatchEvent(new PopStateEvent('popstate'))`);
  await sleep(6000);
  console.log(theme, "profile", await ev(`JSON.stringify({avatarTop:Math.round(document.querySelector('.profile-avatar')?.getBoundingClientRect().top||-1), partial:!!document.querySelector('.profile-partial') && getComputedStyle(document.querySelector('.profile-partial')).display})`));
  await shot(`v22-${theme}-profile`);
  // 5) detail sheet (复刻) + discover + search
  await ev(`history.pushState(null,'','/'); dispatchEvent(new PopStateEvent('popstate'))`);
  await sleep(2500);
  await ev(`document.querySelector('.card[data-full] .hook')?.click()`);
  await sleep(600);
  console.log(theme, "detail-first-paint-ms", await ev(`window.__detailFirstPaintMs ?? null`));
  await sleep(4000);
  console.log(theme, "detail", await ev(`document.querySelector('#detailFork')?.textContent || null`));
  await shot(`v22-${theme}-detail`);
  await ev(`document.querySelector('#sheetClose').click()`);
  await sleep(900);
  await ev(`document.querySelector('#infoBtn').click()`);
  await sleep(1100);
  await ev(`document.querySelector('#infoDiscover')?.click()`);
  await sleep(3500);
  await shot(`v22-${theme}-discover`);
  await ev(`document.querySelector('#infoBtn').click()`);
  await sleep(1100);
  await ev(`document.querySelector('#infoSearch')?.click()`);
  await sleep(1500);
  await shot(`v22-${theme}-search`);
}
console.log("done");

import { writeFileSync } from "node:fs";
const CDP = "http://127.0.0.1:9922", BASE = "http://127.0.0.1:8791";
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
    localStorage.clear(); localStorage.setItem('gitgit:theme','${theme}');
    Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});
    const __f = window.fetch.bind(window);
    window.fetch = (url, init) => { const u = String(url);
      if (u.includes('/api/auth/me')) return Promise.resolve(new Response(JSON.stringify(
        {configured:true,user:{login:'songoao25',avatar:'https://github.com/songoao25.png?size=80'},starred:[]}),
        {headers:{'Content-Type':'application/json'}}));
      if (u.includes('raw.githubusercontent')) return Promise.reject(new Error('local'));
      return __f(url, init); };` });
  return { t, ws, send, ev, shot };
}
const audit = `JSON.stringify((() => {
  const q = (s) => document.querySelector(s);
  const chip = q('.chip.active'), ind = q('.chip-indicator');
  const ink = q('.tab-ink'), tab = q('.profile-tabs button.active');
  const r = (el) => el ? Math.round(el.getBoundingClientRect().left) : null;
  const w = (el) => el ? Math.round(el.getBoundingClientRect().width) : null;
  return { view: document.body.dataset.view,
    cards: document.querySelectorAll('.card[data-full]').length,
    chipLeft: r(chip), indLeft: r(ind), chipW: w(chip), indW: w(ind),
    inkCenter: ink ? Math.round(ink.getBoundingClientRect().left + 14) : null,
    tabCenter: tab ? Math.round(tab.getBoundingClientRect().left + tab.offsetWidth/2) : null,
    coverRadius: q('.card .media') ? getComputedStyle(q('.card .media')).borderRadius : null,
    tileRadius: q('.work-tile') ? getComputedStyle(q('.work-tile')).borderRadius : null,
    sheetRadius: q('#sheet') && !q('#sheet').hidden ? getComputedStyle(q('#sheet')).borderRadius : null,
    overflowX: document.documentElement.scrollWidth - innerWidth };
})())`;
for (const theme of ["dark", "light"]) {
  const { t, ws, send, ev, shot } = await session(theme);
  await send("Page.navigate", { url: BASE + "/" });
  for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('.card[data-full]')`)) break; await sleep(250); }
  await sleep(2200);
  console.log(theme, "feed", await ev(audit));
  await shot(`v17-${theme}-feed`);
  // channel switch: indicator must travel to AI chip
  await ev(`document.querySelector('[data-channel="ai"]').click()`);
  await sleep(1600);
  console.log(theme, "channel ai", await ev(audit));
  await shot(`v17-${theme}-channel`);
  // profile + tab switch ink
  await ev(`document.querySelector('#authBtn').click()`);
  await sleep(4500);
  console.log(theme, "profile", await ev(audit));
  await shot(`v17-${theme}-profile`);
  await ev(`document.querySelectorAll('.profile-tabs button')[1].click()`);
  await sleep(900);
  console.log(theme, "liked ink", await ev(audit));
  // back home, open detail sheet
  await ev(`document.querySelector('#profileBack').click()`);
  await sleep(700);
  await ev(`document.querySelector('.card .repo-title')?.click()`);
  await sleep(1800);
  console.log(theme, "sheet", await ev(audit));
  await shot(`v17-${theme}-sheet`);
  ws.close(); await fetch(`${CDP}/json/close/${t.id}`).catch(() => {});
}

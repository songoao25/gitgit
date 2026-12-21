import { writeFileSync } from "node:fs";
const CDP = "http://127.0.0.1:9922", BASE = "https://gitgit.songsong.win";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function session(theme, loggedIn = true) {
  const t = await (await fetch(`${CDP}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const p = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; p.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (e) => {
    const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) console.log("EXC", JSON.stringify(r.result.exceptionDetails).slice(0, 240));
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
    window.__cls = 0; window.__t0 = performance.now();
    try { new PerformanceObserver((l) => { for (const e of l.getEntries())
      if (!e.hadRecentInput) window.__cls += e.value; }).observe({type:'layout-shift', buffered:true}); } catch(e) {}
    const __f = window.fetch.bind(window);
    window.fetch = (url, init) => { const u = String(url);
      if (u.includes('/api/auth/me')) return Promise.resolve(new Response(JSON.stringify(
        ${loggedIn
          ? "{configured:true,user:{login:'songoao25',avatar:'https://github.com/songoao25.png?size=80'},starred:[]}"
          : "{configured:true,user:null,starred:[]}"}),
        {headers:{'Content-Type':'application/json'}}));
      return __f(url, init); };` });
  return { t, ws, send, ev, shot };
}
const audit = `JSON.stringify((() => {
  const q = (s) => document.querySelector(s);
  const chip = q('.chip.active'), ind = q('.chip-indicator');
  const ink = q('.tab-ink'), tab = q('.profile-tabs button.active');
  const L = (el) => el ? Math.round(el.getBoundingClientRect().left) : null;
  const W = (el) => el ? Math.round(el.getBoundingClientRect().width) : null;
  const small = [...document.querySelectorAll('button')].filter(b =>
    b.offsetParent && b.getBoundingClientRect().height > 0 && b.getBoundingClientRect().height < 36).length;
  return { view: document.body.dataset.view, cards: document.querySelectorAll('.card[data-full]').length,
    chipL: L(chip), indL: L(ind), chipW: W(chip), indW: W(ind),
    inkC: ink ? Math.round(ink.getBoundingClientRect().left + 14) : null,
    tabC: tab ? Math.round(tab.getBoundingClientRect().left + tab.offsetWidth/2) : null,
    coverR: q('.card .media') ? getComputedStyle(q('.card .media')).borderRadius : null,
    tileR: q('.work-tile') ? getComputedStyle(q('.work-tile')).borderRadius : null,
    sheetOpen: !!q('#sheet') && !q('#sheet').hidden,
    sheetR: q('#sheet') && !q('#sheet').hidden ? getComputedStyle(q('#sheet')).borderRadius : null,
    overflowX: document.documentElement.scrollWidth - innerWidth, smallBtns: small,
    cls: Math.round((window.__cls||0)*1000)/1000 };
})())`;
async function waitCard(ev) {
  for (let i = 0; i < 80; i++) { if (await ev(`!!document.querySelector('.card[data-full]')`)) return; await sleep(250); }
}
for (const theme of ["dark", "light"]) {
  const { t, ws, send, ev, shot } = await session(theme);
  const navT = Date.now();
  await send("Page.navigate", { url: BASE + "/" });
  await waitCard(ev);
  console.log(theme, "first-card-ms", Date.now() - navT);
  await sleep(2000);
  console.log(theme, "feed", await ev(audit));
  await shot(`v18-${theme}-feed`);
  // FPS during programmatic swipe through 3 cards
  const fps = await ev(`new Promise((res) => {
    const feed = document.querySelector('#feed'); const frames = [];
    let last = performance.now(); const start = last;
    feed.scrollTo({ top: feed.clientHeight * 3, behavior: 'smooth' });
    (function loop(now) { frames.push(now - last); last = now;
      if (now - start < 1600) requestAnimationFrame(loop);
      else { const d = frames.slice(2).sort((a,b)=>a-b);
        res(JSON.stringify({ frames: d.length,
          medianMs: Math.round(d[Math.floor(d.length/2)]*10)/10,
          p95Ms: Math.round(d[Math.floor(d.length*0.95)]*10)/10,
          fps: Math.round(1000/(d.reduce((a,b)=>a+b,0)/d.length)) })); } })(performance.now());
  })`);
  console.log(theme, "scroll-fps", fps);
  await ev(`document.querySelector('#feed').scrollTop = 0`);
  await sleep(600);
  await ev(`document.querySelector('[data-channel="ai"]').click()`);
  await sleep(1500);
  console.log(theme, "channel", await ev(audit));
  await shot(`v18-${theme}-channel`);
  // detail sheet + poster + long-press menu
  await ev(`document.querySelector('.card .repo-title')?.click()`);
  await sleep(2200);
  console.log(theme, "detail", await ev(audit));
  await shot(`v18-${theme}-detail`);
  await ev(`document.querySelector('#detailPoster')?.click()`);
  await sleep(2500);
  console.log(theme, "poster", await ev(audit));
  await shot(`v18-${theme}-poster`);
  await ev(`document.querySelector('#sheetClose')?.click()`);
  await sleep(700);
  await ev(`(() => { const m = document.querySelector('.card .media');
    m.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true})); })()`);
  await sleep(950);
  console.log(theme, "longpress", await ev(audit));
  await shot(`v18-${theme}-menu`);
  await ev(`document.querySelector('#sheetClose')?.click()`);
  await sleep(700);
  // topic feed
  await ev(`document.querySelector('.card .topic-chip')?.click()`);
  await sleep(1800);
  console.log(theme, "topic", await ev(audit));
  await shot(`v18-${theme}-topic`);
  await ev(`document.querySelector('#backPill')?.click()`);
  await sleep(800);
  // info sheet -> discover
  await ev(`document.querySelector('#infoBtn').click()`);
  await sleep(900);
  await shot(`v18-${theme}-info`);
  await ev(`document.querySelector('#infoDiscover')?.click()`);
  await sleep(2200);
  console.log(theme, "discover", await ev(audit));
  await shot(`v18-${theme}-discover`);
  // profile (avatar) + liked ink
  await ev(`document.querySelector('#authBtn').click()`);
  await sleep(5000);
  console.log(theme, "profile", await ev(audit));
  await shot(`v18-${theme}-profile`);
  await ev(`document.querySelectorAll('.profile-tabs button')[1]?.click()`);
  await sleep(900);
  console.log(theme, "liked", await ev(audit));
  await shot(`v18-${theme}-liked`);
  // settings / search / library via profile buttons + info
  await ev(`document.querySelector('#profileSettings')?.click()`);
  await sleep(900);
  console.log(theme, "settings", await ev(audit));
  await shot(`v18-${theme}-settings`);
  await ev(`document.querySelector('#settingsHistory')?.click()`);
  await sleep(2500);
  console.log(theme, "history", await ev(audit));
  await shot(`v18-${theme}-history`);
  await ev(`document.querySelector('[data-ltab="later"]')?.click()`);
  await sleep(1200);
  await shot(`v18-${theme}-later`);
  await ev(`document.querySelector('#libraryBack')?.click()`);
  await sleep(700);
  await ev(`document.querySelector('#infoBtn').click()`);
  await sleep(800);
  await ev(`document.querySelector('#infoSearch')?.click()`);
  await sleep(1000);
  console.log(theme, "search", await ev(audit));
  await shot(`v18-${theme}-search`);
  ws.close(); await fetch(`${CDP}/json/close/${t.id}`).catch(() => {});
}
// logged-out login sheet + auth error retry sheet
for (const theme of ["dark", "light"]) {
  const { t, ws, send, ev, shot } = await session(theme, false);
  await send("Page.navigate", { url: BASE + "/?auth=error&reason=state" });
  await waitCard(ev);
  await sleep(2600);
  console.log(theme, "login-sheet", await ev(audit));
  await shot(`v18-${theme}-login`);
  ws.close(); await fetch(`${CDP}/json/close/${t.id}`).catch(() => {});
}

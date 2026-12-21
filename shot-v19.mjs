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
    localStorage.clear(); localStorage.setItem('gitgit:theme','${theme}');
    Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});
    const __f = window.fetch.bind(window);
    window.fetch = (url, init) => { const u = String(url);
      if (u.includes('/api/auth/me')) return Promise.resolve(new Response(JSON.stringify(
        {configured:true,user:{login:'songoao25',avatar:'https://github.com/songoao25.png?size=80'},starred:[]}),
        {headers:{'Content-Type':'application/json'}}));
      return __f(url, init); };` });
  return { t, ws, send, ev, shot };
}
const probe = `JSON.stringify((() => {
  const nav = document.querySelector('#channels');
  const ind = nav.querySelector('.chip-indicator');
  const act = nav.querySelector('.chip.active');
  const r = (el) => el ? {l: Math.round(el.getBoundingClientRect().left), w: Math.round(el.getBoundingClientRect().width),
    h: Math.round(el.getBoundingClientRect().height)} : null;
  return { scrollLeft: Math.round(nav.scrollLeft), active: act?.dataset.channel, actR: r(act), indR: r(ind),
    indStyle: ind ? ind.getAttribute('style') : null,
    chips: [...nav.querySelectorAll('.chip')].slice(0,5).map(c => c.textContent + '@' + Math.round(c.getBoundingClientRect().left) + 'w' + Math.round(c.getBoundingClientRect().width)),
    deltaL: act && ind ? Math.round(ind.getBoundingClientRect().left - act.getBoundingClientRect().left) : null,
    deltaW: act && ind ? Math.round(ind.getBoundingClientRect().width - act.getBoundingClientRect().width) : null };
})())`;
for (const theme of ["dark", "light"]) {
  const { send, ev, shot } = await session(theme);
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(3500);
  console.log(theme, "initial", await ev(probe));
  await shot(`v19-${theme}-feed`);
  // switch channel to 今日精选 then back to 热门
  await ev(`document.querySelector('[data-channel="today"]').click()`);
  await sleep(900);
  console.log(theme, "today", await ev(probe));
  await ev(`document.querySelector('[data-channel="recommend"]').click()`);
  await sleep(900);
  console.log(theme, "back-hot", await ev(probe));
  await shot(`v19-${theme}-feed-hot`);
  // horizontal scroll nav then measure
  await ev(`document.querySelector('#channels').scrollLeft = 220`);
  await sleep(400);
  console.log(theme, "scrolled", await ev(probe));
  await ev(`document.querySelector('#channels').scrollLeft = 0`);
  await sleep(300);
  await shot(`v19-${theme}-feed-final`);
  console.log(theme, "corner-shape", await ev(`CSS.supports('corner-shape: squircle') + ' mediaClip=' + getComputedStyle(document.querySelector('.card .media')).clipPath`));
  await ev(`document.querySelector('.act-share').click()`);
  await sleep(2600);
  console.log(theme, "poster", await ev(`JSON.stringify({img: !!document.querySelector('.poster-img'), shareDisabled: document.querySelector('#posterShare')?.disabled, actions: [...document.querySelectorAll('.poster-actions .btn')].map(b=>b.textContent.trim())})`));
  await shot(`v19-${theme}-poster-preview`);
  await ev(`document.querySelector('#sheetClose').click()`);
  await sleep(700);
  await ev(`document.querySelector('.repo-title').click()`);
  await sleep(3200);
  console.log(theme, "detail", await ev(`JSON.stringify({btns:[...document.querySelectorAll('#sheet .sheet-actions .btn')].map(b=>b.textContent.trim()), readmeLang: document.querySelector('.readme-lang')?.textContent || null, rail:[...document.querySelectorAll('.rail-btn .label')].map(b=>b.textContent)})`));
  await shot(`v19-${theme}-detail`);
  await send("Page.navigate", { url: BASE + "/?repo=songoao25/gitgit" });
  await sleep(4000);
  await ev(`document.querySelector('.card[data-full="songoao25/gitgit"] .repo-title')?.click()`);
  await sleep(3500);
  console.log(theme, "detail-zh", await ev(`JSON.stringify({readmeLang: document.querySelector('.readme-lang')?.textContent || null, head: document.querySelector('#sheet h2')?.textContent})`));
  await shot(`v19-${theme}-detail-zh-readme`);
}
console.log("done");
process.exit(0);

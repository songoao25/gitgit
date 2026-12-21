import { writeFileSync } from "node:fs";
const CDP = "http://127.0.0.1:9922", BASE = "https://gitgit.songsong.win";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function session(mock, theme) {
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
      ${mock}
      return __f(url, init); };` });
  return { t, ws, send, ev, shot };
}
const audit = `JSON.stringify((() => {
  const q = (s) => document.querySelector(s);
  const box = (el) => el ? [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)] : null;
  return { view: document.body.dataset.view, path: location.pathname,
    profileName: q('.profile-login')?.textContent, works: document.querySelectorAll('.work-tile').length,
    partial: q('.profile-partial')?.textContent || null,
    iconBtn: box(q('#profileBack')), railIcon: box(q('.rail-btn .ic')),
    infoBtn: box(q('#infoBtn')), sheetClose: box(q('#sheetClose')),
    profileText: q('#profile')?.innerText?.slice(0, 160) };
})())`;

// 1. dark feed + own profile (normal network)
{
  const { t, ws, send, ev, shot } = await session("", "dark");
  await send("Page.navigate", { url: BASE + "/" });
  for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('.card[data-full]')`)) break; await sleep(250); }
  await sleep(2500);
  console.log("dark feed", await ev(audit));
  await shot("v16-dark-feed");
  await ev(`document.querySelector('#authBtn').click()`);
  await sleep(5000);
  console.log("dark own profile", await ev(audit));
  await shot("v16-dark-own-profile");
  await ev(`document.querySelectorAll('.profile-tabs button')[1].click()`);
  await sleep(1500);
  console.log("dark liked tab", await ev(audit));
  await shot("v16-dark-liked");
  ws.close(); await fetch(`${CDP}/json/close/${t.id}`).catch(() => {});
}
// 2. light author profile (normal)
{
  const { t, ws, send, ev, shot } = await session("", "light");
  await send("Page.navigate", { url: BASE + "/" });
  for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('.card[data-full]')`)) break; await sleep(250); }
  await sleep(1500);
  const owner = await ev(`document.querySelector('.card .meta-author')?.dataset.author || document.querySelector('.repo-title')?.textContent`);
  console.log("author:", owner);
  await ev(`document.querySelector('.card .meta-author').click()`);
  await sleep(5000);
  console.log("light author profile", await ev(audit));
  await shot("v16-light-author-profile");
  ws.close(); await fetch(`${CDP}/json/close/${t.id}`).catch(() => {});
}
// 3. rate-limited GitHub (403 everything) — profile must still open from pool
{
  const mock = `if (u.includes('api.github.com')) return Promise.resolve(new Response(
    JSON.stringify({message:'API rate limit exceeded'}),
    {status:403, headers:{'Content-Type':'application/json','x-ratelimit-remaining':'0','x-ratelimit-reset':'1893456000'}}));`;
  const { t, ws, send, ev, shot } = await session(mock, "dark");
  await send("Page.navigate", { url: BASE + "/" });
  for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('.card[data-full]')`)) break; await sleep(250); }
  await sleep(1500);
  await ev(`openProfile('songoao25')`);
  await sleep(4000);
  console.log("ratelimit own profile", await ev(audit));
  await shot("v16-dark-profile-ratelimit");
  // author in pool
  const poolAuthor = await ev(`(async () => { const p = await loadFeedPool(); return p.items[0].owner; })()`);
  await ev(`openProfile(${JSON.stringify("POOL_AUTHOR")}.replace('POOL_AUTHOR', ${JSON.stringify("")} || '${poolAuthor}'))`);
  await sleep(4000);
  console.log("ratelimit pool author", poolAuthor, await ev(audit));
  await shot("v16-dark-author-ratelimit");
  ws.close(); await fetch(`${CDP}/json/close/${t.id}`).catch(() => {});
}
// 4. icon sheet close-up (render ICONS on a grid, both themes)
{
  const { t, ws, send, ev, shot } = await session("", "dark");
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(3000);
  await ev(`(() => {
    const names = Object.keys(ICONS);
    document.body.innerHTML = '<div style="padding:28px;display:grid;grid-template-columns:repeat(4,1fr);gap:26px;background:var(--bg-deep);color:var(--text);min-height:100svh;align-content:start">' +
      names.map(n => '<div style="display:flex;flex-direction:column;align-items:center;gap:8px"><span style="width:56px;height:56px;border-radius:50%;display:grid;place-items:center;background:var(--glass);border:1px solid var(--glass-border)"><span style="display:grid;place-items:center;width:25px;height:25px">' +
        ICONS[n].replace('class="ic"','class="ic" style="width:25px;height:25px"') +
        '</span></span><small style="font-size:11px;color:var(--muted)">' + n + '</small></div>').join('') + '</div>';
  })()`);
  await sleep(600);
  await shot("v16-icons-dark");
  await ev(`document.documentElement.dataset.theme='light'`);
  await sleep(400);
  await shot("v16-icons-light");
  ws.close(); await fetch(`${CDP}/json/close/${t.id}`).catch(() => {});
}
console.log("done");

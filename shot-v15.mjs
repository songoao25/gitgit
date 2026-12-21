import { writeFileSync } from "node:fs";
const CDP = "http://127.0.0.1:9922";
const BASE = process.env.SHOT_BASE || "http://127.0.0.1:8931";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function tab() { const r = await fetch(`${CDP}/json/new?about:blank`, { method: "PUT" }); return r.json(); }
function conn(u) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(u); let id = 0; const p = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
    ws.onopen = () => res({
      send: (m, params = {}) => new Promise((r) => { const i = ++id; p.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params })); }),
      close: () => ws.close(),
    });
    ws.onerror = rej;
  });
}
async function ev(c, e) {
  const r = await c.send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) console.log("eval error:", JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result?.result?.value;
}
async function shot(c, name) {
  const r = await c.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`/home/hatch/workspace/gitgit/screenshots/${name}.png`, Buffer.from(r.result.data, "base64"));
  console.log(name, "saved");
}
const MOCK = (user) => `
  localStorage.clear();
  Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});
  const __fetch = window.fetch.bind(window);
  window.fetch = (url, init) => {
    if (String(url).includes('/api/auth/me')) return Promise.resolve(new Response(JSON.stringify({
      configured: true,
      user: ${user ? `{login:'songoao25', avatar:'https://github.com/songoao25.png?size=80'}` : "null"},
      starred: [] }), { headers: {'Content-Type':'application/json'} }));
    return __fetch(url, init);
  };`;

for (const theme of ["dark", "light"]) {
  const t = await tab(); const c = await conn(t.webSocketDebuggerUrl);
  await c.send("Page.enable");
  await c.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send("Page.addScriptToEvaluateOnNewDocument", {
    source: MOCK(theme === "dark") + `localStorage.setItem('gitgit:theme','${theme}');`,
  });
  await c.send("Page.navigate", { url: BASE + "/" });
  await sleep(350);
  await shot(c, `v15-${theme}-loading`);
  for (let i = 0; i < 60; i++) { if (await ev(c, `!!document.querySelector('.card[data-full]')`)) break; await sleep(250); }
  await sleep(3000);
  console.log(theme, "topbar audit:", await ev(c, `JSON.stringify((() => {
    const brand = document.querySelector('.brand').getBoundingClientRect();
    const auth = document.querySelector('#authBtn').getBoundingClientRect();
    const info = document.querySelector('#infoBtn').getBoundingClientRect();
    const chans = document.querySelector('#channels').getBoundingClientRect();
    const chip = document.querySelector('#channels .chip').getBoundingClientRect();
    const media = document.querySelector('.card .media').getBoundingClientRect();
    return { brandY: Math.round(brand.y), authY: Math.round(auth.y), infoY: Math.round(info.y),
      channelsY: Math.round(chans.y), channelsW: Math.round(chans.width), chipH: Math.round(chip.height),
      mediaY: Math.round(media.y), channelsBelowRow1: chans.y > brand.bottom - 2,
      mediaBelowChannels: media.y > chans.bottom,
      authHasAvatar: !!document.querySelector('#authBtn img'),
      coverLoaded: !!document.querySelector('.card .media.has-img'),
      fallbackVisible: (() => { const f = document.querySelector('.card .media-fallback');
        return f ? getComputedStyle(f).display !== 'none' : null; })(),
      title: document.querySelector('.repo-title')?.textContent };
  })())`));
  await shot(c, `v15-${theme}-feed`);

  // detail sheet + drag assertions
  await ev(c, `document.querySelector('.repo-title').click()`);
  await sleep(1600);
  await shot(c, `v15-${theme}-detail-sheet`);
  console.log(theme, "drag:", await ev(c, `(async () => {
    const head = document.querySelector('#sheetHead');
    const sheet = document.querySelector('#sheet');
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const pe = (type, y) => new PointerEvent(type, { pointerId: 7, clientY: y, bubbles: true, cancelable: true });
    const ty = () => new DOMMatrix(getComputedStyle(sheet).transform).m42;
    head.dispatchEvent(pe('pointerdown', 300));
    for (const y of [320, 345, 365, 380]) { dispatchEvent(pe('pointermove', y)); await sleep(70); }
    await sleep(60);
    const halfY = Math.round(ty());
    const backdropHalf = document.querySelector('#sheetBackdrop').style.opacity;
    dispatchEvent(pe('pointerup', 380));
    await sleep(900);
    const backY = Math.round(ty());
    const stillOpen = !sheet.hidden;
    head.dispatchEvent(pe('pointerdown', 300));
    for (const y of [360, 430, 490, 520]) { dispatchEvent(pe('pointermove', y)); await sleep(50); }
    await sleep(60);
    dispatchEvent(pe('pointerup', 520));
    await sleep(1100);
    return JSON.stringify({ halfY, backdropHalf, backY, stillOpen, closedAfterDrag: sheet.hidden });
  })()`));

  if (theme === "dark") {
    // avatar -> own profile
    await ev(c, `document.querySelector('#authBtn').click()`);
    await sleep(3500);
    console.log("avatar->profile:", await ev(c, `JSON.stringify({view: document.body.dataset.view, path: location.pathname, name: document.querySelector('.profile-login')?.textContent})`));
    await shot(c, `v15-${theme}-own-profile`);
    await ev(c, `document.querySelector('#profileBack')?.click()`);
    await sleep(600);
  } else {
    // login sheet (logged out)
    await ev(c, `document.querySelector('#authBtn').click()`);
    await sleep(900);
    await shot(c, `v15-${theme}-login-sheet`);
    await ev(c, `document.querySelector('#sheetClose').click()`);
    await sleep(900);
    // author profile via card author
    await ev(c, `document.querySelector('.meta-author').click()`);
    await sleep(3500);
    await shot(c, `v15-${theme}-author-profile`);
    await ev(c, `document.querySelector('#profileBack')?.click()`);
    await sleep(600);
  }

  // info sheet -> discover / search / settings / library
  for (const [btn, name, wait] of [
    ["#infoDiscover", "discover", 3000],
    ["#infoSearch", "search", 900],
    ["#infoSettings", "settings", 700],
    ["#infoLibrary", "library", 1500],
  ]) {
    await ev(c, `document.querySelector('#infoBtn').click()`);
    await sleep(700);
    if (name === "discover") await shot(c, `v15-${theme}-info-sheet`);
    await ev(c, `document.querySelector('${btn}')?.click()`);
    await sleep(wait);
    await shot(c, `v15-${theme}-${name}`);
    await ev(c, `showView('home'); history.pushState(null,'','/')`);
    await sleep(400);
  }

  // topic feed
  await ev(c, `document.querySelector('.topic-chip')?.click()`);
  await sleep(2500);
  await shot(c, `v15-${theme}-topic`);
  await ev(c, `showView('home'); history.pushState(null,'','/')`);
  await sleep(400);

  // error / empty state: nonexistent profile
  await ev(c, `openProfile('gitgit-no-such-user-xyz123')`);
  await sleep(3000);
  await shot(c, `v15-${theme}-error`);
  c.close();
  await fetch(`${CDP}/json/close/${t.id}`).catch(() => {});
}
console.log("done");

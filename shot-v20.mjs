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
  return { send, ev, shot };
}
const probe = `JSON.stringify((() => {
  const card = document.querySelector('.card[data-full]');
  const car = card?.querySelector('.carousel');
  return { full: card?.dataset.full,
    slides: car ? car.children.length : 0,
    dots: card?.querySelectorAll('.carousel-dots .dot').length,
    badge: card?.querySelector('.media-badge')?.textContent || null,
    smart: [...(card?.querySelectorAll('.smart-chip') || [])].map(c => c.textContent),
    firstSrc: car?.querySelector('.slide-media')?.getAttribute('src')?.slice(0, 90) || null,
    mediaH: Math.round(card?.querySelector('.media')?.getBoundingClientRect().height || 0),
    mediaW: Math.round(card?.querySelector('.media')?.getBoundingClientRect().width || 0) };
})())`;
for (const theme of ["dark", "light"]) {
  const { send, ev, shot } = await session(theme);
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(9000);
  // find first card whose carousel has >2 slides, scroll feed to it
  const target = await ev(`(() => {
    const cards = [...document.querySelectorAll('.card[data-full]')];
    const i = cards.findIndex(c => c.querySelectorAll('.carousel .slide').length > 2);
    if (i >= 0) cards[i].scrollIntoView();
    return i >= 0 ? cards[i].dataset.full : null;
  })()`);
  await sleep(7000);
  console.log(theme, "carousel-card", target, await ev(probe));
  await shot(`v20-${theme}-carousel`);
  // swipe carousel to second slide
  await ev(`(() => { const car = document.querySelector('.card.settled .carousel') || document.querySelector('.carousel');
    if (car) car.scrollTo({ left: car.clientWidth, behavior: 'instant' }); })()`);
  await sleep(1200);
  console.log(theme, "after-swipe", await ev(`JSON.stringify({
    dotOn: [...document.querySelectorAll('.card.settled .carousel-dots .dot, .carousel-dots .dot')].findIndex(d => d.classList.contains('on')),
    badge: document.querySelector('.media-badge')?.textContent })`));
  await shot(`v20-${theme}-carousel-2`);
  // open detail of settled card -> gallery
  await ev(`(document.querySelector('.card.settled .repo-title') || document.querySelector('.repo-title')).click()`);
  await sleep(3500);
  console.log(theme, "gallery", await ev(`JSON.stringify({
    items: document.querySelectorAll('.gallery-item').length,
    caps: [...document.querySelectorAll('.gallery-item figcaption')].map(c => c.textContent),
    smartInDetail: !!document.querySelector('#sheet .gallery') })`));
  await shot(`v20-${theme}-detail-gallery`);
  await ev(`document.querySelector('.gallery')?.scrollTo({ left: 300, behavior: 'instant' })`);
  await sleep(800);
  await shot(`v20-${theme}-detail-gallery-2`);
}
console.log("done");
process.exit(0);

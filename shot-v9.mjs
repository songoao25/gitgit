/* v9 immersive shots via local Chromium CDP. */
import { writeFileSync, mkdirSync } from "node:fs";
const CDP = "http://127.0.0.1:9922";
const OUT = "/home/hatch/workspace/gitgit/screenshots";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function newTab() {
  const res = await fetch(`${CDP}/json/new?about:blank`, { method: "PUT" });
  return res.json();
}
function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let id = 0; const pending = new Map();
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
    ws.onopen = () => resolve({
      send: (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); }),
      close: () => ws.close(),
    });
    ws.onerror = reject;
  });
}
async function evalJs(cdp, expression) {
  const r = await cdp.send("Runtime.evaluate", { expression, returnByValue: true });
  return r.result?.result?.value;
}
const AUDIT = `(()=>{
  const hook=document.querySelector('.card .hook');
  const info=document.querySelector('.card .card-info')?.getBoundingClientRect();
  const rail=document.querySelector('.card .rail-actions')?.getBoundingClientRect();
  const chip=document.querySelector('#channels .chip.active');
  const tile=document.querySelector('.work-tile');
  const og=document.querySelector('.work-og')?.getBoundingClientRect();
  const ogImg=document.querySelector('.work-og img');
  return JSON.stringify({
    hook:hook?.textContent,
    hookLines:hook?Math.round(hook.getBoundingClientRect().height/parseFloat(getComputedStyle(hook).lineHeight)):null,
    infoRailOverlap:(info&&rail)?(info.right>rail.left&&info.bottom>rail.top&&info.top<rail.bottom):null,
    activeChip:chip?.textContent,
    railIcons:[...document.querySelectorAll('.card .rail-icon svg')].map(e=>e.getAttribute('width')),
    gridCols:tile?getComputedStyle(document.querySelector('.work-grid')).gridTemplateColumns:null,
    ogBox:og?Math.round(og.width)+'x'+Math.round(og.height):null,
    ogNatural:ogImg?ogImg.naturalWidth+'x'+ogImg.naturalHeight:null,
    ogFit:ogImg?getComputedStyle(ogImg).objectFit:null,
    scrollW:document.documentElement.scrollWidth,innerW:innerWidth});
})()`;
async function shot(name, url, width, height, scheme, waitExpr) {
  const tab = await newTab();
  const cdp = await connect(tab.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: width < 700 ? 2 : 1, mobile: width < 700,
  });
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: "try{localStorage.clear()}catch(e){} Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});Object.defineProperty(navigator,'languages',{get:()=>['zh-CN']});",
  });
  await cdp.send("Page.navigate", { url });
  for (let i = 0; i < 60; i++) {
    if (await evalJs(cdp, waitExpr)) break;
    await sleep(500);
  }
  await sleep(2600);
  console.log(name, await evalJs(cdp, AUDIT));
  const r = await cdp.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64"));
  console.log(name, "saved");
  cdp.close();
  await fetch(`${CDP}/json/close/${tab.id}`).catch(() => {});
}
const HOME = "https://gitgit.songsong.win/";
const READY = `!!document.querySelector('.card[data-full] .media-fg.loaded')`;
await shot("iphone-390x844-dark-v9", HOME, 390, 844, "dark", READY);
await shot("iphone-profile-v9", "https://gitgit.songsong.win/@songoao25", 390, 844, "dark",
  `document.querySelectorAll('.work-tile').length >= 3 && document.querySelector('.work-og img')?.complete`);
await shot("tablet-820x1180-v9", HOME, 820, 1180, "dark", READY);
await shot("desktop-1440x900-v9", HOME, 1440, 900, "dark", READY);
await shot("iphone-settings-v9", "https://gitgit.songsong.win/settings", 390, 844, "dark",
  `!!document.querySelector('.segmented button.active')`);
await shot("iphone-profile-light-v9", "https://gitgit.songsong.win/@songoao25", 390, 844, "light",
  `document.querySelectorAll('.work-tile').length >= 3`);
await shot("iphone-search-v9", "https://gitgit.songsong.win/search", 390, 844, "dark",
  `!!document.querySelector('#searchInput')`);
await shot("iphone-discover-v9", "https://gitgit.songsong.win/discover", 390, 844, "dark",
  `document.querySelectorAll('#topicRank .chip').length >= 5`);
console.log("ALL DONE");

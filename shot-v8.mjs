/* v8 adaptation matrix shots via local Chromium CDP. */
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
async function shot(name, url, width, height, scheme, waitExpr) {
  const tab = await newTab();
  const cdp = await connect(tab.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: width < 700 ? 2 : 1, mobile: width < 700,
  });
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: "Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});Object.defineProperty(navigator,'languages',{get:()=>['zh-CN']});",
  });
  await cdp.send("Page.navigate", { url });
  for (let i = 0; i < 60; i++) {
    if (await evalJs(cdp, waitExpr)) break;
    await sleep(500);
  }
  await sleep(2200);
  const audit = await evalJs(cdp, `(()=>{
    const media=document.querySelector('.card .media')?.getBoundingClientRect();
    const acts=[...document.querySelectorAll('.card .actions .circle')].map(e=>{const r=e.getBoundingClientRect();return Math.round(r.width)+'x'+Math.round(r.height)});
    const hook=document.querySelector('.card .hook');
    const hookLines=hook?Math.round(hook.getBoundingClientRect().height/parseFloat(getComputedStyle(hook).lineHeight)):0;
    const overlap=media?[...document.querySelectorAll('.card .actions .circle')].some(e=>{const r=e.getBoundingClientRect();return r.top<media.bottom&&r.bottom>media.top&&r.left<media.right&&r.right>media.left}):null;
    return JSON.stringify({hook:hook?.textContent,hookLines,acts,overlapMedia:overlap,
      scrollW:document.documentElement.scrollWidth,innerW:innerWidth});
  })()`);
  console.log(name, audit);
  const r = await cdp.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64"));
  console.log(name, "saved");
  cdp.close();
  await fetch(`${CDP}/json/close/${tab.id}`).catch(() => {});
}
const HOME = "https://gitgit.songsong.win/";
const READY = `!!document.querySelector('.card[data-full] .media img.loaded')`;
await shot("iphone-390x844-dark-v8", HOME, 390, 844, "dark", READY);
await shot("iphone-390x844-light-v8", HOME, 390, 844, "light", READY);
await shot("iphone-landscape-v8", HOME, 844, 390, "dark", READY);
await shot("small-320-v8", HOME, 320, 640, "dark", READY);
await shot("tablet-820x1180-v8", HOME, 820, 1180, "dark", READY);
await shot("tablet-land-1024x768-v8", HOME, 1024, 768, "dark", READY);
await shot("desktop-1440x900-v8", HOME, 1440, 900, "dark", READY);
await shot("profile-desktop-v8", "https://gitgit.songsong.win/@songoao25", 1440, 900, "dark",
  `document.querySelectorAll('.work-tile').length >= 6`);
console.log("ALL DONE");

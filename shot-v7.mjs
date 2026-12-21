/* v7 shots: profile grid, author feed from work click, discover, home nav. */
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
async function capture(cdp, name) {
  const r = await cdp.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64"));
  console.log(name, "saved");
}
async function waitFor(cdp, expr, label) {
  for (let i = 0; i < 60; i++) {
    const v = await evalJs(cdp, expr);
    if (v) { console.log(label, "ready"); return v; }
    await sleep(500);
  }
  console.log(label, "TIMEOUT");
}
const tab = await newTab();
const cdp = await connect(tab.webSocketDebuggerUrl);
await cdp.send("Page.enable");
await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
  source: "Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});Object.defineProperty(navigator,'languages',{get:()=>['zh-CN']});",
});
await cdp.send("Page.navigate", { url: "https://gitgit.songsong.win/@songoao25" });
await waitFor(cdp, `document.querySelectorAll('.work-tile').length >= 6`, "profile");
await sleep(2500);
console.log("profile state", await evalJs(cdp, `JSON.stringify({name:document.querySelector('.profile-name')?.textContent,tiles:document.querySelectorAll('.work-tile').length,counts:document.querySelector('.profile-counts')?.textContent.replace(/\\s+/g,' ')})`));
await capture(cdp, "iphone-profile-v7");
// click first work -> author vertical feed
await evalJs(cdp, `document.querySelector('.work-tile')?.click()`);
await waitFor(cdp, `!!document.querySelector('.card[data-full] .media img.loaded')`, "author feed");
await sleep(1800);
console.log("author feed", await evalJs(cdp, `JSON.stringify({url:location.pathname+location.search,back:!document.querySelector('#backPill').hidden,cards:document.querySelectorAll('.card[data-full]').length,first:document.querySelector('.card[data-full]')?.dataset.full})`));
await capture(cdp, "iphone-author-feed-v7");
// back to profile, then discover
await evalJs(cdp, `document.querySelector('#backPill')?.click()`);
await sleep(1200);
console.log("back", await evalJs(cdp, `JSON.stringify({profileVisible:!document.querySelector('#profile').hidden,tiles:document.querySelectorAll('.work-tile').length})`));
await evalJs(cdp, `document.querySelector('[data-nav="discover"]')?.click()`);
await waitFor(cdp, `document.querySelectorAll('.author-row').length >= 5`, "discover");
await sleep(1500);
await capture(cdp, "iphone-discover-v7");
// home with bottom nav
await evalJs(cdp, `document.querySelector('[data-nav="home"]')?.click()`);
await waitFor(cdp, `!!document.querySelector('.card[data-full] .media img.loaded')`, "home");
await sleep(1800);
await capture(cdp, "iphone-home-v7");
cdp.close();
await fetch(`${CDP}/json/close/${tab.id}`).catch(() => {});
console.log("ALL DONE");

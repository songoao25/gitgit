/* Screenshot gitgit v5 via local Chromium CDP (127.0.0.1:9922).
   Run via systemd-run (exec sandbox blocks big file writes).
   Shots: iPhone first card, iPhone detail sheet, desktop first card. */
import { writeFileSync, mkdirSync } from "node:fs";

const CDP = "http://127.0.0.1:9922";
const URL_TO_SHOT = process.argv[2] || "https://gitgit.songsong.win/";
const OUT = process.argv[3] || "/home/hatch/workspace/gitgit/screenshots";
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newTab() {
  const res = await fetch(`${CDP}/json/new?about:blank`, { method: "PUT" });
  return res.json();
}
function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let id = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    };
    ws.onopen = () => resolve({
      send(method, params = {}) {
        return new Promise((res) => {
          const mid = ++id;
          pending.set(mid, res);
          ws.send(JSON.stringify({ id: mid, method, params }));
        });
      },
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
  const shotRes = await cdp.send("Page.captureScreenshot", { format: "png" });
  const data = shotRes.result?.data;
  if (!data) throw new Error("no screenshot data for " + name);
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(data, "base64"));
  console.log(name, "saved");
}
async function openPage(width, height, mobile) {
  const tab = await newTab();
  const cdp = await connect(tab.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: "Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});Object.defineProperty(navigator,'languages',{get:()=>['zh-CN']});",
  });
  await cdp.send("Page.navigate", { url: URL_TO_SHOT });
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    const raw = await evalJs(cdp, `(()=>{const c=document.querySelectorAll('.card[data-full]');const img=document.querySelector('.card .media img.loaded');const hook=document.querySelector('.card .hook')?.textContent||'';return JSON.stringify({cards:c.length,img:!!img,hook:hook.slice(0,60)})})()`);
    const state = JSON.parse(raw || "{}");
    if (state.cards >= 5 && state.img) { console.log("ready", state); break; }
    if (i === 59) console.log("timeout state", state);
  }
  await sleep(1500);
  return { tab, cdp };
}
async function closePage({ tab, cdp }) {
  cdp.close();
  await fetch(`${CDP}/json/close/${tab.id}`).catch(() => {});
}

// iPhone first card + detail sheet
{
  const page = await openPage(390, 844, true);
  await capture(page.cdp, "iphone-390x844-v6");
  // pending-action simulation: unauthenticated star -> login sheet + saved pending
  await evalJs(page.cdp, `document.querySelector('.card .act-star')?.click()`);
  await sleep(700);
  const sheetOpen = await evalJs(page.cdp, `!document.querySelector('#sheet').hidden`);
  if (!sheetOpen) { await evalJs(page.cdp, `document.querySelector('.card .act-star')?.click()`); }
  await sleep(1400);
  const pend = await evalJs(page.cdp, `localStorage.getItem('gitgit:pendingAction')`);
  console.log("PENDING_SAVED", pend);
  await capture(page.cdp, "iphone-login-v6");
  await evalJs(page.cdp, `document.querySelector('#sheetLater')?.click()`);
  await sleep(900);
  const pendAfter = await evalJs(page.cdp, `localStorage.getItem('gitgit:pendingAction')`);
  console.log("PENDING_AFTER_LATER", pendAfter);
  await evalJs(page.cdp, `document.querySelector('.card .act-detail')?.click()`);
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    const raw = await evalJs(page.cdp, `(()=>{const s=document.querySelector('#sheet');const body=document.querySelector('#sheetBody')?.textContent||'';return JSON.stringify({open:!!s&&!s.hidden,ready:body.includes('适合谁')||body.includes('去 GitHub')})})()`);
    const state = JSON.parse(raw || "{}");
    if (state.open && state.ready) { console.log("detail ready"); break; }
    if (i === 39) console.log("detail timeout", state);
  }
  await sleep(1200);
  await capture(page.cdp, "iphone-detail-v6");
  await closePage(page);
}
// Desktop
{
  const page = await openPage(1280, 800, false);
  await capture(page.cdp, "desktop-1280x800-v6");
  await closePage(page);
}
console.log("ALL DONE");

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
for (const [theme, name] of [["dark", "iphone-390x844-dark-v13"], ["light", "iphone-390x844-light-v13"]]) {
  const t = await tab(); const c = await conn(t.webSocketDebuggerUrl);
  await c.send("Page.enable");
  await c.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `localStorage.clear();localStorage.setItem('gitgit:theme','${theme}');Object.defineProperty(navigator,'language',{get:()=>'zh-CN'});`,
  });
  const t0 = Date.now();
  await c.send("Page.navigate", { url: BASE + "/" });
  let firstCardMs = null;
  for (let i = 0; i < 80; i++) {
    if (await ev(c, `!!document.querySelector('.card[data-full]')`)) { firstCardMs = Date.now() - t0; break; }
    await sleep(250);
  }
  await sleep(3500);
  console.log(theme, "first card ms:", firstCardMs);
  console.log(theme, "audit:", await ev(c, `JSON.stringify({
    cards: document.querySelectorAll('.card[data-full]').length,
    bottomNav: !!document.querySelector('#bottomNav'),
    shade: !!document.querySelector('.card-shade'),
    chips: [...document.querySelectorAll('#channels .chip')].slice(0,4).map(x=>x.textContent),
    rail: [...document.querySelectorAll('.card[data-full] .rail-btn .label')].slice(0,3).map(x=>x.textContent),
    title: document.querySelector('.repo-title')?.textContent,
    topics: document.querySelectorAll('.topic-chip').length,
    overlap: (() => { const info=document.querySelector('.card-info')?.getBoundingClientRect();
      const rail=document.querySelector('.rail-actions')?.getBoundingClientRect();
      return info && rail ? info.right > rail.left + 4 : null; })(),
  })`));
  const r = await c.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`/home/hatch/workspace/gitgit/screenshots/${name}.png`, Buffer.from(r.result.data, "base64"));
  console.log(name, "saved");
  c.close(); await fetch(`${CDP}/json/close/${t.id}`).catch(() => {});
}

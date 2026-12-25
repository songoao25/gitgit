#!/usr/bin/env node
/* frame-budget.mjs — 120Hz frame-budget guard for the gitgit feed.
 *
 * Budget: 120Hz = 8.33ms/frame. This guard measures, in local headless
 * Chromium (software rendering / SwiftShader, shared sandbox CPU):
 *   1. static structure of site/styles.css + site/app.js
 *      (backdrop-filter / blur / mask / will-change / box-shadow /
 *       color-mix(--amb-*) / background-attachment:fixed counts)
 *   2. live DOM structure (computed backdrop/filter/mask/will-change
 *      elements, total vs in-viewport, CDP layer count)
 *   3. a programmatic 6-card swipe (same shape as perf-scroll.mjs:
 *      420ms cubic ease per card, 260ms settle, real feed.json,
 *      external images stubbed with og.png bytes)
 *      - frame-interval distribution vs 8.33 / 16.7 / 33.4ms
 *      - long tasks (>50ms) and long animation frames if exposed
 *      - CDP Performance deltas over the swipe only
 *        (RecalcStyle / Layout / Script / Task, per-frame)
 *      - CPU profiler self-time top list over the swipe
 *
 * Modes (FB_MODE):
 *   vsync (default)     headless pacing is 60Hz, so rAF interval can
 *                       NEVER show <=8.33ms; interval checks read as
 *                       dropped-frame evidence vs 16.7ms, and the
 *                       120Hz 8.33ms budget is enforced on measured
 *                       main-thread work per frame (CDP task/recalc/
 *                       layout deltas + long tasks), which is the
 *                       part that must fit inside 8.33ms on device.
 *   uncapped            --disable-frame-rate-limit: rAF interval ≈
 *                       work per frame, checked directly vs 8.33ms.
 *                       WARNING: measured 2026-12-25, uncapped makes
 *                       this page's idle animations/ambient repaint
 *                       spin at max rate and saturate the sandbox
 *                       CPU (idle p50 123ms, swipe run >120s), so it
 *                       is a diagnostic mode, not the default gate.
 *
 * ⚠ Sandbox software rendering ≠ real-device 120Hz. Absolute numbers
 * here are a regression signal, not a phone claim: no GPU raster,
 * CPU is shared with other agents (load is printed), images are
 * stubbed, scroll is programmatic (no touch/compositor scrolling).
 * A FAIL here does not prove the phone drops frames; a PASS here
 * does not prove 120Hz on device. True 120Hz needs a real
 * 120Hz phone (ProMotion / 120Hz Android) + on-device trace.
 *
 * Usage:
 *   node scripts/frame-budget.mjs                 # human + PASS/FAIL
 *   node scripts/frame-budget.mjs --json          # machine readable
 *   FB_CPU=4 node scripts/frame-budget.mjs        # CPU throttle (def 1)
 *   FB_DSF=2 node scripts/frame-budget.mjs        # deviceScaleFactor
 *   FB_MODE=vsync node scripts/frame-budget.mjs
 *   FB_ABLATE=no-blur|no-mask-shadow|no-amb-write|freeze-motion|plain \
 *     node scripts/frame-budget.mjs               # bottleneck ablation
 *   FB_CARDS=6 FB_SETTLE_MS=2500                  # swipe size / settle
 * Exit code: 0 = PASS, 1 = FAIL, 2 = harness error.
 * Thresholds below are the ratchet: tighten as fixes land, never
 * loosen to make a red run green without recording why in design/.
 */
import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..");
const root = process.env.PERF_ROOT || path.join(repoRoot, "site");
const JSON_OUT = process.argv.includes("--json");
const CPU = Number(process.env.FB_CPU || 1);
const DSF = Number(process.env.FB_DSF || 2);
const MODE = process.env.FB_MODE || "vsync";
const PROFILE = process.env.FB_PROFILE !== "0";
const ABLATE = process.env.FB_ABLATE || "none";
const CARDS = Number(process.env.FB_CARDS || 6);
const SETTLE_MS = Number(process.env.FB_SETTLE_MS || 2500);
const BUDGET_120 = 1000 / 120; // 8.333…

/* ---- ratchet thresholds (see design/frame-budget-120hz-20261225.md) ---- */
const LIMITS = {
  swipeP95Ms: BUDGET_120,      // uncapped only: 95% of frames in 120Hz budget
  swipeP99Ms: 2 * BUDGET_120,  // uncapped only: tail <= one dropped frame
  vsyncP95Ms: 1000 / 60,       // vsync mode: sandbox pacing ceiling
  taskMsPerFrame: BUDGET_120,  // main-thread work must fit the 120Hz frame
  longTasks: 0,                // no >50ms main-thread task mid-swipe
  recalcMsPerFrame: 2.0,       // style recalc share of the 8.33ms
  layoutMsPerFrame: 1.0,
  visibleBackdrop: 4,   // measured 1 visible / 12 live (2026-12-25)          // in-viewport backdrop-filter elements
  visibleWillChange: 8,  // measured 2 visible       // in-viewport will-change elements
  liveWillChange: 16,     // measured 4 live          // whole-DOM will-change elements
};

/* ---------------- static structure ---------------- */
const count = (text, re) => (text.match(re) || []).length;
function staticStructure() {
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  const js = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  return {
    version: (html.match(/\?v=(\d+)/) || [])[1] || "?",
    cssBytes: Buffer.byteLength(css), jsBytes: Buffer.byteLength(js),
    backdropFilterDecls: count(css, /backdrop-filter\s*:/g),
    filterDecls: count(css, /(?<![-\w])filter\s*:/g),
    blurFns: count(css, /blur\(/g),
    maskDecls: count(css, /mask(-image)?\s*:/g),
    willChangeDecls: count(css, /will-change\s*:/g),
    boxShadowDecls: count(css, /box-shadow\s*:/g),
    ambColorMix: count(css, /color-mix\([^)]*var\(--amb-/g),
    ambVarUses: count(css, /var\(--amb-/g),
    bgAttachmentFixed: count(css, /background-attachment\s*:\s*fixed/g),
    propertyRules: count(css, /@property\s+--/g),
    contentVisibility: count(css, /content-visibility\s*:/g),
    containDecls: count(css, /(?<![-\w])contain\s*:/g),
    keyframes: count(css, /@keyframes/g),
    jsRaf: count(js, /requestAnimationFrame/g),
    jsScrollListeners: count(js, /addEventListener\(\s*["']scroll["']/g),
    jsAmbWrites: count(js, /setProperty\(\s*`--amb-/g),
  };
}

/* ---------------- harness (mirrors perf-scroll.mjs) ---------------- */
const { chromium } = createRequire(
  process.env.HOME + "/workspace/tools/playwright-pkg/package.json")("playwright-core");
const pwCache = process.env.HOME + "/.cache/ms-playwright";
const shellDir = fs.readdirSync(pwCache)
  .filter((d) => d.startsWith("chromium_headless_shell-")).sort().at(-1);
const exe = ["/chrome-headless-shell-linux64/chrome-headless-shell",
  "/chrome-linux/headless_shell"]
  .map((s) => pwCache + "/" + shellDir + s).find((p) => fs.existsSync(p));
if (!exe) { console.error("frame-budget: no headless shell in " + pwCache); process.exit(2); }

const mime = { ".html": "text/html", ".js": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".png": "image/png",
  ".svg": "image/svg+xml", ".jpg": "image/jpeg" };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory())
    f = path.join(root, "index.html");
  res.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
const feedReal = fs.readFileSync(path.join(root, "feed.json"), "utf8");
const imgBytes = fs.readFileSync(path.join(root, "og.png"));

const args = ["--no-sandbox"];
if (MODE === "uncapped") args.push("--disable-frame-rate-limit",
  "--disable-gpu-vsync", "--run-all-compositor-stages-before-draw");
const browser = await chromium.launch({ executablePath: exe, args });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
    colorScheme: "dark", deviceScaleFactor: DSF, isMobile: true, hasTouch: true });
  const pg = await ctx.newPage();
  pg.setDefaultTimeout(90000);
  await pg.route((u) => u.protocol.startsWith("http") && u.hostname !== "127.0.0.1",
    (r) => /\.(png|jpe?g|gif|webp|svg)/i.test(new URL(r.request().url()).pathname)
      ? r.fulfill({ contentType: "image/png", body: imgBytes })
      : r.fulfill({ status: 404, body: "404" }));
  await pg.route(/\/feed\.json/, (r) =>
    r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\//, (r) => {
    const u = new URL(r.request().url());
    const body = u.pathname.includes("/api/auth/me")
      ? { configured: true, user: null, starred: [], following: [] }
      : u.pathname.includes("/api/media") ? null : {};
    if (body === null) return r.fulfill({ contentType: "image/png", body: imgBytes });
    return r.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  });
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send("Performance.enable");
  if (CPU > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  await pg.addInitScript((ablate) => {
    try { localStorage.setItem("gitgit:guideSeen", "true"); } catch {}
    if (ablate === "no-amb-write" || ablate === "plain") {
      const orig = CSSStyleDeclaration.prototype.setProperty;
      CSSStyleDeclaration.prototype.setProperty = function (k, v, p) {
        if (typeof k === "string" && k.startsWith("--amb-")) return;
        return orig.call(this, k, v, p);
      };
    }
  }, ABLATE);
  await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" }).catch(() => {});
  await pg.waitForTimeout(SETTLE_MS);

  if (ABLATE === "no-blur" || ABLATE === "plain")
    await pg.addStyleTag({ content:
      "*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;filter:none!important}" });
  if (ABLATE === "no-mask-shadow" || ABLATE === "plain")
    await pg.addStyleTag({ content:
      "*{mask-image:none!important;-webkit-mask-image:none!important;box-shadow:none!important}" });
  if (ABLATE === "freeze-motion" || ABLATE === "plain")
    await pg.addStyleTag({ content:
      "*{animation:none!important;transition:none!important}" });
  if (ABLATE === "plain")
    await pg.addStyleTag({ content:
      "*{will-change:auto!important}body{background:#0d1117!important;background-attachment:scroll!important}" });
  if (ABLATE !== "none") await pg.waitForTimeout(400);

  /* ---- live structure ---- */
  const live = await pg.evaluate(() => {
    const els = [...document.querySelectorAll("*")];
    const vw = innerWidth, vh = innerHeight;
    const tally = () => ({ total: 0, visible: 0 });
    const t = { backdrop: tally(), filter: tally(), mask: tally(),
      willChange: tally(), shadow: tally(), fixed: tally() };
    for (const el of els) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const vis = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh
        && r.right > 0 && r.left < vw;
      const hit = (k, on) => { if (on) { t[k].total++; if (vis) t[k].visible++; } };
      hit("backdrop", cs.backdropFilter && cs.backdropFilter !== "none");
      hit("filter", cs.filter && cs.filter !== "none");
      const maskImg = cs.maskImage || cs.getPropertyValue("-webkit-mask-image");
      hit("mask", maskImg && maskImg !== "none");
      hit("willChange", cs.willChange && cs.willChange !== "auto");
      hit("shadow", cs.boxShadow && cs.boxShadow !== "none");
      hit("fixed", cs.position === "fixed");
    }
    return { nodes: els.length,
      cards: document.querySelectorAll(".card[data-full]").length, ...t };
  });
  let layers = null;
  try {
    await cdp.send("LayerTree.enable");
    const lt = await new Promise((resolve) => {
      const to = setTimeout(() => resolve(null), 1500);
      cdp.on("LayerTree.layerTreeDidChange", (e) => {
        clearTimeout(to); resolve(e.layers ? e.layers.length : null);
      });
    });
    layers = lt;
    await cdp.send("LayerTree.disable").catch(() => {});
  } catch {}

  const idle = await pg.evaluate(async () => {
    const frames = [], longTasks = [];
    let last = performance.now();
    try { new PerformanceObserver((l) => {
      for (const e of l.getEntries()) longTasks.push(Math.round(e.duration));
    }).observe({ entryTypes: ["longtask"] }); } catch {}
    const t0 = performance.now();
    await new Promise((done) => {
      const loop = (t) => { frames.push(t - last); last = t;
        if (t - t0 < 2000) requestAnimationFrame(loop); else done(); };
      requestAnimationFrame(loop);
    });
    const f = frames.slice(2).filter((x) => x >= 0).sort((a, b) => a - b);
    const q = (p) => f.length ? +f[Math.min(f.length - 1, Math.floor(f.length * p))].toFixed(1) : null;
    return { frames: f.length, p50: q(0.5), p95: q(0.95),
      max: f.length ? +f.at(-1).toFixed(1) : null,
      longTasks: longTasks.length, longMax: Math.max(0, ...longTasks) };
  });
  const metrics = async () => Object.fromEntries(
    (await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const before = await metrics();

  if (PROFILE) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
    await cdp.send("Profiler.start");
  }

  const swipe = await pg.evaluate(async (nCards) => {
    const feed = document.querySelector("#feed");
    const h = feed.clientHeight;
    const frames = [], longTasks = [], loaf = [];
    let last = performance.now(), stop = false;
    try { new PerformanceObserver((l) => {
      for (const e of l.getEntries()) longTasks.push(Math.round(e.duration));
    }).observe({ entryTypes: ["longtask"] }); } catch {}
    try { new PerformanceObserver((l) => {
      for (const e of l.getEntries()) loaf.push(Math.round(e.duration));
    }).observe({ type: "long-animation-frame", buffered: false }); } catch {}
    const loop = (t) => { frames.push(t - last); last = t;
      if (!stop) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    const t0 = performance.now();
    for (let c = 0; c < nCards; c++) {
      const from = feed.scrollTop, to = from + h, s0 = performance.now();
      await new Promise((done) => {
        const step = (t) => {
          const k = Math.min(1, (t - s0) / 420);
          feed.scrollTop = from + (to - from) * (1 - Math.pow(1 - k, 3));
          if (k < 1) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
      });
      await new Promise((r) => setTimeout(r, 260));
    }
    stop = true;
    const wallMs = performance.now() - t0;
    const f = frames.slice(2).filter((x) => x >= 0).sort((a, b) => a - b);
    const q = (p) => +f[Math.min(f.length - 1, Math.floor(f.length * p))].toFixed(2);
    const over = (ms) => f.filter((x) => x > ms).length;
    return { frames: f.length, wallMs: Math.round(wallMs),
      effectiveFps: +(f.length / (wallMs / 1000)).toFixed(1),
      mean: +(f.reduce((a, b) => a + b, 0) / f.length).toFixed(2),
      p50: q(0.5), p90: q(0.9), p95: q(0.95), p99: q(0.99),
      max: +f.at(-1).toFixed(1),
      over8_3: over(1000 / 120), over16_7: over(1000 / 60), over33_4: over(1000 / 30),
      pctOver8_3: +(100 * over(1000 / 120) / f.length).toFixed(1),
      dropped120: f.reduce((a, x) => a + Math.max(0, Math.floor(x / (1000 / 120)) - 1), 0),
      longTasks: longTasks.length,
      longTaskMs: longTasks.reduce((a, b) => a + b, 0),
      longMax: Math.max(0, ...longTasks),
      loaf: loaf.length, loafMax: Math.max(0, ...loaf) };
  }, CARDS);

  const prof = PROFILE ? (await cdp.send("Profiler.stop")).profile
    : { nodes: [], samples: [], timeDeltas: [] };
  const after = await metrics();
  const selfMs = new Map();
  const nodeById = new Map(prof.nodes.map((n) => [n.id, n]));
  (prof.samples || []).forEach((id, i) => {
    const n = nodeById.get(id); if (!n) return;
    const cf = n.callFrame;
    const name = (cf.functionName || "(anon)") + "@"
      + (cf.url.split("/").at(-1) || "") + ":" + cf.lineNumber;
    selfMs.set(name, (selfMs.get(name) || 0) + (prof.timeDeltas[i] || 0) / 1000);
  });
  const top = [...selfMs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
    .map(([k, v]) => `${k} ${Math.round(v)}ms`);
  const delta = (k) => +(((after[k] || 0) - (before[k] || 0)) * 1000).toFixed(1);
  const cdpDelta = {
    recalcStyleMs: delta("RecalcStyleDuration"),
    recalcStyleCount: Math.round((after.RecalcStyleCount || 0) - (before.RecalcStyleCount || 0)),
    layoutMs: delta("LayoutDuration"),
    layoutCount: Math.round((after.LayoutCount || 0) - (before.LayoutCount || 0)),
    scriptMs: delta("ScriptDuration"), taskMs: delta("TaskDuration"),
  };
  cdpDelta.recalcMsPerFrame = +(cdpDelta.recalcStyleMs / Math.max(1, swipe.frames)).toFixed(2);
  cdpDelta.layoutMsPerFrame = +(cdpDelta.layoutMs / Math.max(1, swipe.frames)).toFixed(2);
  cdpDelta.taskMsPerFrame = +(cdpDelta.taskMs / Math.max(1, swipe.frames)).toFixed(2);

  const stat = staticStructure();
  const checks = [
    ...(MODE === "uncapped"
      ? [["swipe p95 <= 8.33ms (120Hz)", swipe.p95, LIMITS.swipeP95Ms],
         ["swipe p99 <= 16.67ms", swipe.p99, LIMITS.swipeP99Ms]]
      : [["swipe p95 <= 16.67ms (sandbox 60Hz pacing)", swipe.p95, LIMITS.vsyncP95Ms]]),
    ["task ms/frame <= 8.33ms (120Hz work budget)", cdpDelta.taskMsPerFrame, LIMITS.taskMsPerFrame],
    ["long tasks during swipe", swipe.longTasks, LIMITS.longTasks],
    ["recalc ms/frame", cdpDelta.recalcMsPerFrame, LIMITS.recalcMsPerFrame],
    ["layout ms/frame", cdpDelta.layoutMsPerFrame, LIMITS.layoutMsPerFrame],
    ["visible backdrop-filter els", live.backdrop.visible, LIMITS.visibleBackdrop],
    ["visible will-change els", live.willChange.visible, LIMITS.visibleWillChange],
    ["live will-change els", live.willChange.total, LIMITS.liveWillChange],
  ].map(([name, value, limit]) => ({ name, value, limit, pass: value <= limit }));
  const pass = checks.every((c) => c.pass);

  const report = { pass, mode: MODE, cpuThrottle: CPU, dsf: DSF, ablate: ABLATE,
    loadavg: os.loadavg().map((x) => +x.toFixed(2)), cpus: os.cpus().length,
    budget120Ms: +BUDGET_120.toFixed(2), static: stat,
    live: { ...live, layers }, idle, swipe, cdpDelta, top, checks,
    caveat: "sandbox software rendering != real-device 120Hz" };

  if (JSON_OUT) console.log(JSON.stringify(report, null, 1));
  else {
    console.log(`frame-budget  v${stat.version}  mode=${MODE} cpu=${CPU}x dsf=${DSF} ablate=${ABLATE} load=${report.loadavg[0]}/${report.cpus}cpu`);
    console.log(`static  backdrop=${stat.backdropFilterDecls} filter=${stat.filterDecls} blur=${stat.blurFns} mask=${stat.maskDecls} will-change=${stat.willChangeDecls} shadow=${stat.boxShadowDecls} ambColorMix=${stat.ambColorMix} bgFixed=${stat.bgAttachmentFixed} content-visibility=${stat.contentVisibility}`);
    console.log(`live    nodes=${live.nodes} cards=${live.cards} layers=${layers} backdrop=${live.backdrop.visible}vis/${live.backdrop.total} filter=${live.filter.visible}vis/${live.filter.total} mask=${live.mask.visible}vis/${live.mask.total} will-change=${live.willChange.visible}vis/${live.willChange.total} shadow=${live.shadow.visible}vis/${live.shadow.total} fixed=${live.fixed.visible}vis/${live.fixed.total}`);
    console.log(`idle    frames=${idle.frames}/2s p50=${idle.p50} p95=${idle.p95} max=${idle.max}ms longTasks=${idle.longTasks}(max ${idle.longMax})`);
    console.log(`swipe   frames=${swipe.frames} wall=${swipe.wallMs}ms fps=${swipe.effectiveFps} mean=${swipe.mean} p50=${swipe.p50} p90=${swipe.p90} p95=${swipe.p95} p99=${swipe.p99} max=${swipe.max}ms`);
    console.log(`        over8.3=${swipe.over8_3}(${swipe.pctOver8_3}%) over16.7=${swipe.over16_7} over33.4=${swipe.over33_4} dropped@120=${swipe.dropped120} longTasks=${swipe.longTasks}(${swipe.longTaskMs}ms,max ${swipe.longMax}) loaf=${swipe.loaf}(max ${swipe.loafMax})`);
    console.log(`cdpΔ    recalc=${cdpDelta.recalcStyleMs}ms/${cdpDelta.recalcStyleCount} (${cdpDelta.recalcMsPerFrame}ms/f) layout=${cdpDelta.layoutMs}ms/${cdpDelta.layoutCount} (${cdpDelta.layoutMsPerFrame}ms/f) script=${cdpDelta.scriptMs}ms task=${cdpDelta.taskMs}ms (${cdpDelta.taskMsPerFrame}ms/f)`);
    console.log(`top     ${top.join(" | ")}`);
    for (const c of checks)
      console.log(`  ${c.pass ? "PASS" : "FAIL"}  ${c.name}: ${c.value} <= ${c.limit}`);
    console.log(`${pass ? "PASS" : "FAIL"}  frame-budget (sandbox software rendering != real-device 120Hz)`);
  }
  process.exitCode = pass ? 0 : 1;
} finally {
  await browser.close().catch(() => {});
  srv.close();
}

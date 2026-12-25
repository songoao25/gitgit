#!/usr/bin/env node
/* bench-rust-core.mjs — gitgit 网页端 Rust/WASM 核心量化基准（v306 子项 C）
 *
 * 量什么（min-of-reps 为主口径，同时报 median；共享 VM 争抢下 min 最接近
 * 无争抢真值，倍率只看数量级）：
 *   1. MMR 重排四路同选 120 条：
 *      - JS 全量：全池候选贪心（v306 前 orderLocal 语义，f64、topic 集合）
 *      - JS 窗口：生产 v306 语义，预选 top-160 选 120（CORE_MMR_WINDOW/
 *        SELECT），其余保分序
 *      - JS 滑动窗口：与 Rust mmr_window 完全同语义的 JS 镜像（每槽扫
 *        剩余池头部 160、f32 舍入、64 位 topic 掩码），隔离「语言收益」
 *        与「语义差异」
 *      - WASM 窗口：site/core.wasm 存在则实测（常驻口径 + encode 成本
 *        单列）；不存在报「待集成」，绝不拿 design/rust-wasm-spike 冒充
 *      - JS 全序（旧生产全量输出 n 条）仅 420/2000 计时；10000 的候选
 *        访问量 n(n+1)/2≈5.0e7，默认跳过计时（BENCH_FULLORDER=1 强开），
 *        只报访问量不估算时间
 *   2. 搜索排序：JS 全量扫描（复刻 rankSearchItems：每查询重算小写字段与
 *      tokens）vs JS 预建索引（字段/tokens 算一次，建索引成本单列）vs
 *      WASM search_rank（只排预计算 tier/score，对照 JS 同任务排序）。
 *      文本评分本身不在 WASM 内，文档注明。
 *   3. 弹簧批量：JS AoS（生产 springAnimate 形态）vs JS SoA f64 vs
 *      WASM spring_batch（f32 状态 n×5）。420/2000/10000 为压力规模，
 *      真实并发 ≤3，另报 N=3。120Hz 每帧 dt=1/120、2 子步（~4ms 子步）。
 *   4. 常驻池（子项 A）：score+MMR 一 job 两路对照——
 *      - legacy 每 job：JS 编码 score 13 车道（含逐名 hash、口味查表）
 *        + alloc/拷贝入 wasm + score_batch + 读回权重 + JS 排序 +
 *        编码 bitmask MMR 7 车道（生产车道）+ alloc/拷贝 + mmr_window
 *      - resident：loadPool 一次入境（静态 SoA 编码+拷贝，单列并算
 *        回本 job 数），每 job 只发 delta（口味稀疏条目+已看下标+
 *        seed 前缀）+ pool_mmr（核内 score→稳定排序→滑动窗口 MMR）
 *        + 读回全序。另报 pool_score 与每 job 入境字节数。
 *      旧 core.wasm 无 pool_* 导出时本段报「待集成」，不硬失败。
 *
 * 规模 420（当前 feed.json 池）/2000/10000。数据种子确定性合成，分布按
 * 2026-12-25 feed.json 校准（score 中位 ~148、语言 Python/TS/Rust/Go/JS
 * 为主、topics 中位 6/条、owner 近唯一、topic 词表 ~1000）；2000/10000
 * 是外推压力规模，不是线上池。
 *
 * 真实 ABI（core/src/lib.rs，2026-12-25 实测 core.wasm 21,312B）：
 *   alloc(size)->ptr / dealloc(ptr,size) / memory
 *   mmr_window(scores:f32*, owner:u32*, lang:u32*, topicLo:u32*,
 *     topicHi:u32*, novelty:f32*, rand:f32*, n, window, outCount,
 *     exploreEvery, out:u32*) -> count
 *     输入须按 score 降序预排；owner/lang 0=无（永不阻挡/惩罚，与 JS
 *     undefined===undefined 阻挡不同，编码层须把缺失 owner 映射为共享
 *     id 才等价）；topic 为 64 位掩码（生产编码频次 top-64 得 bit、其余
 *     丢弃，只低估 overlap 不虚增；本基准同策略并量化顺序漂移）；window 为
 *     每槽扫描剩余池头部条数（滑动补位，与 JS 预选窗口不同语义）。
 *   mmr_csr(weights:f64*, explore:f64*, owner:u32*, lang:u32*,
 *     topicOffsets:u32*, topicIds:u32*, n, window, select,
 *     exploreEvery, out:u32*) -> count   // 精确车道：与 JS 预选窗口
 *     同语义（f64+CSR topic 集合），存在则实测并硬校验逐位一致
 *   search_rank(tier:i32*, score:f32*, n, out:u32*)  稳定排序
 *   spring_batch(state:f32* n×5 [x,v,target,k,c], n, dt:f32) 原地推进
 *   pool_load(base,stars,createdMs,pushedMs,mediaN,hasMedia,owner,lang,
 *     topicOffsets,topicIds,topicTotal,nameOffsets,nameUnits,nameTotal,
 *     seen,n)->n / pool_taste_set(langMap,..,topicMap,..,authorMap,..)
 *     / pool_taste_delta(which,ids,values,count)
 *     / pool_seen_delta(indices,count,value)
 *     / pool_score(jitterPrefix,..,explorePrefix,..,chanToday,
 *         personalScale,freshScale,nowMs,outW,outExplore)->n
 *     / pool_mmr(同上前缀/标量,window,select,exploreEvery,out,outCap,
 *         outW)->written（全序：MMR 头+分数序尾）
 *
 * 硬校验（不过 exit 1）：WASM MMR 与 JS f32 滑动镜像逐位一致；WASM
 * search_rank 与 JS 稳定排序逐位一致；搜索索引版与扫描版逐位一致；
 * 弹簧 AoS/SoA 数值一致；WASM 弹簧与 JS f32 镜像差 ≤1e-4（f32 累积）；
 * 常驻 pool_score 与 legacy score_batch 权重/explore 差 ≤1e-9（today
 * 通道同查）；pool_mmr 全窗口头与 JS 全量贪心逐位一致、滑动窗口头与
 * JS 滑动镜像逐位一致、全序为排列；seen delta 权重恰 ×0.35。
 * 软指标（只报不判）：窗口 vs 全量 top-120 重叠与前缀一致长度（生产
 * 声称典型池前 36 一致）、WASM 掩码顺序 vs JS 真值窗口重叠。
 *
 * 用法：node scripts/bench-rust-core.mjs [--json] [--quick]
 *       BENCH_WASM=/path/core.wasm node scripts/bench-rust-core.mjs
 * Exit: 0 硬校验全过；1 一致性失败；2 harness 错误。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..");
const JSON_OUT = process.argv.includes("--json");
const QUICK = process.argv.includes("--quick");
const WASM_PATH = process.env.BENCH_WASM || path.join(repoRoot, "site", "core.wasm");
const FULLORDER_10K = process.env.BENCH_FULLORDER === "1";

const SCALES = [420, 2000, 10000];
const WINDOW = 160;        // CORE_MMR_WINDOW（生产 v306）
const SELECT = 120;        // CORE_MMR_SELECT
const EXPLORE_EVERY = 6;
const SEED = 20261225;

/* ---------------- deterministic data ---------------- */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashNum(str) { // 生产 app.js 原样
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 2246822519); h ^= h >>> 16;
  return h >>> 0;
}
const hashRand = (str) => (hashNum(str) % 10000) / 10000;

const LANGS = [["Python", .28], ["TypeScript", .23], ["Rust", .17], ["Go", .10],
  ["JavaScript", .08], ["C++", .02], ["C", .02], [null, .02],
  ["Java", .03], ["Swift", .02], ["Kotlin", .02], ["Ruby", .01]];
const TOPIC_VOCAB = 1000;

function genPool(n, seed) {
  const rnd = mulberry32(seed);
  const items = [];
  for (let i = 0; i < n; i++) {
    const g = (rnd() + rnd() + rnd() + rnd() - 2) / 2;
    const score = Math.max(90, Math.min(210, 148 + g * 36));
    let r = rnd(), lang = null;
    for (const [name, p] of LANGS) { if (r < p) { lang = name; break; } r -= p; }
    const tCount = Math.max(0, Math.round(6 + (rnd() + rnd() - 1) * 5));
    const topics = new Set();
    while (topics.size < tCount)
      topics.add(Math.floor(TOPIC_VOCAB * Math.pow(rnd(), 2.2)));
    const owner = rnd() < 0.92 ? i : Math.floor(rnd() * Math.max(1, n / 8));
    const full = `owner${owner}/repo${i}`;
    const w = score * (0.82 + 0.36 * hashRand(`${SEED}:recommend:${full}`))
      * Math.exp((rnd() - 0.5) * 0.35) * (rnd() < 0.08 ? 0.35 : 1);
    const novelty = topics.size ? 1 - Math.min(1, rnd() * 0.7) : 0.5;
    const rand = hashRand(`${SEED}:explore:${full}`);
    items.push({ idx: i, full, w, lang, owner, topics,
      topicIds: [...topics], novelty, rand,
      explore: 1 + novelty * 0.9 * rand });
  }
  return items;
}
const sortByW = (items) => items.slice().sort((a, b) => b.w - a.w || a.idx - b.idx);

/* ---------------- MMR variants ---------------- */
/* 生产语义贪心：pool 为已按 w 降序的候选序列（副本），选 k 条。
   与 app.js 差异仅省去每槽 slice(-3) 的重复分配（v306 已改每槽一次），
   结果逐位相同。 */
function mmrGreedy(sortedPool, k) {
  const pool = sortedPool.slice();
  const out = [];
  while (pool.length && out.length < k) {
    const pos = out.length;
    const topW = pool[0].w || 1;
    const prev = out[pos - 1];
    const exploreSlot = pos % EXPLORE_EVERY === EXPLORE_EVERY - 1;
    let bestIdx = 0, bestVal = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const cand = pool[i];
      if (pos && cand.owner === prev.owner) continue;
      let penalty = 1;
      for (let j = Math.max(0, pos - 3); j < pos; j++) {
        const recent = out[j];
        if (cand.lang && cand.lang === recent.lang) penalty *= 0.86;
        let overlap = 0;
        for (const t of cand.topicIds) if (recent.topics.has(t)) overlap++;
        if (overlap) penalty *= Math.max(0.7, 1 - overlap * 0.08);
      }
      let val = cand.w * penalty;
      if (exploreSlot && cand.w >= topW * 0.55) val *= cand.explore;
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    }
    out.push(pool.splice(bestIdx, 1)[0]);
  }
  return out.map((x) => x.idx);
}
const mmrFull = (items, k) => mmrGreedy(sortByW(items), k);
const mmrWindowPreselect = (items, k, win) =>
  mmrGreedy(sortByW(items).slice(0, win), k);

/* Rust mmr_window 的 JS f32 镜像：输入为编码后 SoA（score 降序），
   每槽扫剩余头部 window 条，掩码 popcount，逐步 Math.fround。 */
const popcount32 = (x) => {
  x = x - ((x >> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >> 2) & 0x33333333);
  return (((x + (x >> 4)) & 0x0f0f0f0f) * 0x01010101) >> 24;
};
function encodeMmr(sorted) {
  const n = sorted.length;
  const scores = new Float32Array(n), novelty = new Float32Array(n);
  const rand = new Float32Array(n);
  const owner = new Uint32Array(n), lang = new Uint32Array(n);
  const topicLo = new Uint32Array(n), topicHi = new Uint32Array(n);
  const langIds = new Map();
  /* 生产编码：频次 top-64 topic 得 bit，其余丢弃（无假 overlap，
     只会低估惩罚）；与 app.js flushCoreShadow 同策略 */
  const freq = new Map();
  for (const it of sorted) for (const t of it.topicIds)
    freq.set(t, (freq.get(t) || 0) + 1);
  const bitOf = new Map([...freq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 64)
    .map(([t], i) => [t, i]));
  sorted.forEach((it, i) => {
    scores[i] = it.w; novelty[i] = it.novelty; rand[i] = it.rand;
    owner[i] = it.owner + 1; // 0=无；合成数据 owner 恒存在
    if (it.lang) {
      if (!langIds.has(it.lang)) langIds.set(it.lang, langIds.size + 1);
      lang[i] = langIds.get(it.lang);
    }
    for (const t of it.topicIds) {
      const b = bitOf.get(t);
      if (b === undefined) continue;
      if (b < 32) topicLo[i] |= 1 << b; else topicHi[i] |= 1 << (b - 32);
    }
  });
  return { scores, owner, lang, topicLo, topicHi, novelty, rand, n };
}
function encodeCsr(sorted) {
  const n = sorted.length;
  const weights = new Float64Array(n), explore = new Float64Array(n);
  const owner = new Uint32Array(n), lang = new Uint32Array(n);
  const offsets = new Uint32Array(n + 1);
  const langIds = new Map();
  let total = 0;
  sorted.forEach((it, i) => {
    weights[i] = it.w; explore[i] = it.explore;
    owner[i] = it.owner + 1;
    if (it.lang) {
      if (!langIds.has(it.lang)) langIds.set(it.lang, langIds.size + 1);
      lang[i] = langIds.get(it.lang);
    }
    offsets[i] = total; total += it.topicIds.length;
  });
  offsets[n] = total;
  const topicIds = new Uint32Array(total);
  sorted.forEach((it, i) => topicIds.set(it.topicIds, offsets[i]));
  return { weights, explore, owner, lang, offsets, topicIds, n };
}
function mmrSlidingF32(enc, k, win) {
  const { scores, owner, lang, topicLo, topicHi, novelty, rand, n } = enc;
  const alive = new Uint8Array(n).fill(1);
  const out = [];
  let head = 0;
  const fr = Math.fround;
  while (out.length < k && head < n) {
    const pos = out.length;
    const explore = pos % EXPLORE_EVERY === EXPLORE_EVERY - 1;
    let topW = -Infinity, scanned = 0;
    if (explore) {
      for (let i = head; i < n && scanned < win; i++) {
        if (!alive[i]) continue;
        scanned++;
        if (scores[i] > topW) topW = scores[i];
      }
      if (!Number.isFinite(topW)) topW = 1;
    }
    const prevPick = pos ? out[pos - 1] : -1;
    let best = -1, bestVal = -Infinity;
    scanned = 0;
    for (let i = head; i < n && scanned < win; i++) {
      if (!alive[i]) continue;
      scanned++;
      if (prevPick >= 0 && owner[i] !== 0 && owner[i] === owner[prevPick])
        continue;
      let penalty = 1;
      for (let j = Math.max(0, pos - 3); j < pos; j++) {
        const r = out[j];
        if (lang[i] !== 0 && lang[i] === lang[r]) penalty = fr(penalty * fr(0.86));
        const overlap = popcount32(topicLo[i] & topicLo[r])
          + popcount32(topicHi[i] & topicHi[r]);
        if (overlap)
          penalty = fr(penalty * Math.max(fr(0.7), fr(1 - fr(overlap * fr(0.08)))));
      }
      let val = fr(scores[i] * penalty);
      if (explore && scores[i] >= fr(topW * fr(0.55)))
        val = fr(val * fr(1 + fr(fr(novelty[i] * fr(0.9)) * rand[i])));
      if (val > bestVal) { bestVal = val; best = i; }
    }
    if (best < 0) best = head;
    alive[best] = 0;
    out.push(best);
    while (head < n && !alive[head]) head++;
  }
  return out; // 编码序下标（= sorted 位置）
}

/* ---------------- search ---------------- */
const WORDS = ("ai agent llm rust wasm web framework database cli tool devops "
  + "machine learning model inference vector search engine ui component "
  + "python typescript go react server client api sdk parser compiler "
  + "terminal editor plugin automation workflow data pipeline cache queue "
  + "security auth crypto network proxy monitor dashboard chart map game "
  + "audio video image text code review deploy build test lint format").split(" ");
function genCorpus(n, seed) {
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  const pick = () => WORDS[Math.floor(WORDS.length * Math.pow(rnd(), 1.6))];
  return Array.from({ length: n }, (_, i) => ({
    idx: i,
    full_name: `owner${Math.floor(rnd() * n)}/${pick()}-${pick()}${rnd() < 0.3 ? "-" + pick() : ""}`,
    description: Array.from({ length: 8 + Math.floor(rnd() * 14) }, pick).join(" "),
    topics: Array.from({ length: Math.floor(rnd() * 6) }, pick),
    stars: Math.floor(Math.exp(rnd() * 12)),
  }));
}
function searchTokens(text) { // app.js 原样
  return String(text || "").replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase().split(/[^a-z0-9+#]+/).filter(Boolean);
}
const termHit = (term, fieldText, fieldTokens) =>
  /^[a-z0-9+#]{1,3}$/.test(term) ? fieldTokens.includes(term)
    : fieldText.includes(term);
function prepSearchItem(it) {
  const name = it.full_name.toLowerCase();
  const desc = it.description.toLowerCase();
  const topics = it.topics.join(" ").toLowerCase();
  return { it, name, desc, topics,
    nameTok: searchTokens(it.full_name),
    descTok: searchTokens(desc), topicTok: searchTokens(topics),
    nameKey: name.replace(/[^a-z0-9]/g, ""),
    descKey: desc.replace(/\s+/g, "") };
}
/* rankSearchItems 英文路径复刻（合成语料无 CJK/同义词，该路径未测）；
   返回 {idx,tier,score} 全量（含 tier=0 前的评分，供 WASM 排序对照） */
function scoreSearch(prepped, q) {
  const groups = q.toLowerCase().split(/[^a-z0-9+#]+/).filter(Boolean)
    .map((t) => [t]);
  const phrase = q.toLowerCase().replace(/\s+/g, "");
  const ql = q.trim().toLowerCase();
  const phraseKey = phrase.replace(/[^a-z0-9]/g, "");
  return prepped.map((p) => {
    let score = 0, matched = 0;
    const [ownerPart = "", repoPart = ""] = p.name.split("/");
    const exactTier = p.name === ql ? 6
      : repoPart && repoPart === ql ? 5
      : ownerPart && ownerPart === ql ? 4 : 0;
    if (exactTier) score += exactTier * 100;
    if (phraseKey && p.nameKey.includes(phraseKey)) score += 100;
    if (phrase && p.descKey.includes(phrase)) score += 60;
    for (const g of groups) {
      let hit = 0;
      for (const t of g) {
        if (termHit(t, p.name, p.nameTok)) hit = Math.max(hit, 30);
        else if (termHit(t, p.topics, p.topicTok)) hit = Math.max(hit, 20);
        else if (termHit(t, p.desc, p.descTok)) hit = Math.max(hit, 15);
      }
      if (hit) matched++;
      score += hit;
    }
    score += Math.min(10, Math.log10((p.it.stars || 0) + 1) * 2);
    const tier = exactTier || (score >= 100 ? 3
      : matched === groups.length ? 2
      : matched >= Math.ceil(groups.length * 2 / 3) && matched > 0 ? 1 : 0);
    return { idx: p.it.idx, tier, score };
  });
}
const rankFromScores = (scored) => scored.filter((x) => x.tier > 0)
  .sort((a, b) => b.tier - a.tier || b.score - a.score || a.idx - b.idx)
  .map((x) => x.idx);
const SEARCH_Q = "ai agent framework";

/* ---------------- springs ---------------- */
const SPRINGS = [{ k: 157.9, c: 25.13 }, { k: 157.91, c: 21.36 },
  { k: 157.91, c: 17.59 }];
function genSprings(n, seed) {
  const rnd = mulberry32(seed ^ 0x51ab);
  return Array.from({ length: n }, (_, i) => ({
    x: rnd() * 400 - 200, v: 0, target: rnd() * 100 - 50, ...SPRINGS[i % 3],
  }));
}
function springFrameAoS(state, dt) {
  const steps = Math.max(1, Math.round(dt / 0.004)), h = dt / steps;
  for (const s of state)
    for (let i = 0; i < steps; i++) {
      const a = -s.k * (s.x - s.target) - s.c * s.v;
      s.v += a * h; s.x += s.v * h;
    }
}
function springFrameSoA(S, dt) {
  const steps = Math.max(1, Math.round(dt / 0.004)), h = dt / steps;
  const { x, v, target, k, c } = S;
  for (let j = 0; j < x.length; j++) {
    let xj = x[j], vj = v[j];
    for (let i = 0; i < steps; i++) {
      const a = -k[j] * (xj - target[j]) - c[j] * vj;
      vj += a * h; xj += vj * h;
    }
    x[j] = xj; v[j] = vj;
  }
}
const toSoA = (state) => ({
  x: Float64Array.from(state, (s) => s.x),
  v: Float64Array.from(state, (s) => s.v),
  target: Float64Array.from(state, (s) => s.target),
  k: Float64Array.from(state, (s) => s.k),
  c: Float64Array.from(state, (s) => s.c),
});
/* WASM f32 镜像：state n×5 f32，逐步 fround */
function springBatchF32(state, dt) {
  const fr = Math.fround;
  const steps = Math.max(1, Math.round(dt / 0.004));
  const h = fr(fr(dt) / steps);
  for (let j = 0; j < state.length; j += 5) {
    let x = state[j], v = state[j + 1];
    const target = state[j + 2], k = state[j + 3], c = state[j + 4];
    for (let i = 0; i < steps; i++) {
      const a = fr(fr(-k * fr(x - target)) - fr(c * v));
      v = fr(v + fr(a * h)); x = fr(x + fr(v * h));
    }
    state[j] = x; state[j + 1] = v;
  }
}

/* ---------------- timing ---------------- */
let sink = 0;
function bench(fn, reps, warmup = 2) {
  for (let i = 0; i < warmup; i++) sink += fn() | 0;
  const times = [];
  for (let i = 0; i < reps; i++) {
    const t0 = performance.now();
    sink += fn() | 0;
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  return { minMs: times[0], medianMs: times[Math.floor(times.length / 2)], reps };
}
const repsFor = (base) => (QUICK ? Math.max(2, Math.ceil(base / 5)) : base);
const checksum = (arr) => arr.reduce((s, v, i) => s + (v + 1) * (i + 1), 0);
const overlapOf = (a, b) => { const s = new Set(b); return a.filter((v) => s.has(v)).length; };
const prefixOf = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };

/* ---------------- WASM ---------------- */
async function loadWasm() {
  if (!fs.existsSync(WASM_PATH))
    return { status: "absent", path: WASM_PATH,
      note: "site/core.wasm 不存在，WASM 列待集成（不以 spike 冒充）" };
  const bytes = fs.readFileSync(WASM_PATH);
  let instance;
  try {
    ({ instance } = await WebAssembly.instantiate(bytes, {}));
  } catch (e) {
    return { status: "instantiate-failed", path: WASM_PATH,
      bytes: bytes.length, error: String(e && e.message || e) };
  }
  const need = ["memory", "alloc", "dealloc", "mmr_window", "search_rank", "spring_batch"];
  const missing = need.filter((k) => !(k in instance.exports));
  if (missing.length)
    return { status: "abi-mismatch", path: WASM_PATH, bytes: bytes.length,
      missing, note: "core.wasm 存在但缺 ABI 导出，未测" };
  return { status: "ok", path: WASM_PATH, bytes: bytes.length, ex: instance.exports };
}
/* 把 typed array 拷入 wasm 内存（常驻：只拷一次，计时单列） */
function wasmPut(ex, arr) {
  const ptr = ex.alloc(arr.byteLength);
  if (!ptr && arr.byteLength) throw new Error("wasm alloc failed");
  new Uint8Array(ex.memory.buffer, ptr, arr.byteLength)
    .set(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength));
  return ptr;
}

/* ---------------- resident pool (子项 A) ----------------
 * Score inputs are derived deterministically from item fields (no rng
 * draws, so the sections above keep their exact data). Taste maps are
 * dense by id, sparse-valued, like production lang/topic/author prefs. */
const POOL_NOW = 1800000000000;
function poolInputs(items) {
  const n = items.length;
  const langIds = new Map();
  const base = new Float64Array(n), stars = new Float64Array(n);
  const createdMs = new Float64Array(n), pushedMs = new Float64Array(n);
  const mediaN = new Uint32Array(n), hasMedia = new Uint32Array(n);
  const owner = new Uint32Array(n), lang = new Uint32Array(n);
  const seen = new Uint32Array(n);
  const topicOffsets = new Uint32Array(n + 1);
  const nameOffsets = new Uint32Array(n + 1);
  const nameUnitsArr = [];
  items.forEach((it, i) => {
    const h = hashNum(it.full);
    base[i] = 90 + (h % 120);
    stars[i] = h % 50000;
    createdMs[i] = i % 17 === 0 ? NaN : POOL_NOW - (h % 400) * 86400000;
    pushedMs[i] = i % 19 === 0 ? NaN : POOL_NOW - (h % 90) * 86400000;
    mediaN[i] = h % 4;
    hasMedia[i] = (h >> 3) % 2;
    owner[i] = it.owner + 1; // 0 = missing (synthetic owners all present)
    if (it.lang) {
      if (!langIds.has(it.lang)) langIds.set(it.lang, langIds.size + 1);
      lang[i] = langIds.get(it.lang);
    }
    seen[i] = i % 13 === 0 ? 1 : 0;
    topicOffsets[i + 1] = topicOffsets[i] + it.topicIds.length;
    nameOffsets[i] = nameUnitsArr.length;
    for (const c of it.full) nameUnitsArr.push(c.charCodeAt(0));
  });
  nameOffsets[n] = nameUnitsArr.length;
  const topicIds = new Uint32Array(topicOffsets[n]);
  items.forEach((it, i) => topicIds.set(it.topicIds, topicOffsets[i]));
  const langMap = new Float64Array(langIds.size + 1);
  for (let id = 1; id < langMap.length; id++) langMap[id] = ((id * 37) % 9 - 4) / 2;
  const topicMap = new Float64Array(TOPIC_VOCAB);
  for (let t = 0; t < TOPIC_VOCAB; t++)
    if (t % 17 === 0) topicMap[t] = ((t * 13) % 7 - 3) / 2;
  const authorMap = new Float64Array(n + 1);
  for (let a = 1; a < authorMap.length; a++)
    if (a % 23 === 0) authorMap[a] = ((a * 11) % 7 - 3) / 2;
  return { n, base, stars, createdMs, pushedMs, mediaN, hasMedia, owner,
    lang, seen, topicOffsets, topicIds, nameOffsets,
    nameUnits: Uint16Array.from(nameUnitsArr), langMap, topicMap, authorMap };
}
/* Legacy per-job encode: everything JS must rebuild each score job —
   per-name hashes, taste lookups, novelty — into 13 fresh lanes. */
function encodeScoreLanes(items, inp) {
  const n = inp.n;
  const jitter = new Float64Array(n), exploreRand = new Float64Array(n);
  const createdAge = new Float64Array(n), pushedAge = new Float64Array(n);
  const langPref = new Float64Array(n), topicPrefAvg = new Float64Array(n);
  const authorPref = new Float64Array(n), novelty = new Float64Array(n);
  items.forEach((it, i) => {
    jitter[i] = hashRand(`${SEED}:recommend:${it.full}`);
    exploreRand[i] = hashRand(`${SEED}:explore:${it.full}`);
    createdAge[i] = Number.isNaN(inp.createdMs[i])
      ? NaN : (POOL_NOW - inp.createdMs[i]) / 86400000;
    pushedAge[i] = Number.isNaN(inp.pushedMs[i])
      ? NaN : (POOL_NOW - inp.pushedMs[i]) / 86400000;
    langPref[i] = inp.lang[i] ? inp.langMap[inp.lang[i]] || 0 : NaN;
    if (it.topicIds.length) {
      let sum = 0, known = 0;
      for (const t of it.topicIds) {
        const v = inp.topicMap[t] || 0;
        sum += v;
        if (v) known++;
      }
      topicPrefAvg[i] = sum / it.topicIds.length;
      novelty[i] = 1 - known / it.topicIds.length;
    } else {
      topicPrefAvg[i] = NaN;
      novelty[i] = 0.5;
    }
    authorPref[i] = inp.owner[i] ? inp.authorMap[inp.owner[i]] || 0 : NaN;
  });
  return [Float64Array.from(inp.base), jitter, Float64Array.from(inp.stars),
    createdAge, pushedAge, Uint32Array.from(inp.mediaN),
    Uint32Array.from(inp.hasMedia), langPref, topicPrefAvg, authorPref,
    Uint32Array.from(inp.seen), novelty, exploreRand];
}
const laneBytes = (arrs) => arrs.reduce((s, a) => s + a.byteLength, 0);
/* alloc + copy in, run, free — the worker's withBuffers shape. */
function wasmJob(ex, arrs, fn) {
  const ptrs = arrs.map((a) => (a.byteLength ? wasmPut(ex, a) : 0));
  try { return fn(ptrs); }
  finally { ptrs.forEach((p, i) => { if (p) ex.dealloc(p, arrs[i].byteLength); }); }
}
const readCopy = (ex, ptr, Type, count) =>
  new Type(ex.memory.buffer, ptr, count).slice();
/* One legacy score+MMR job end to end (production-shaped). */
function legacyScoreMmrJob(ex, items, inp, chanToday = 0) {
  const n = inp.n;
  const lanes = encodeScoreLanes(items, inp);
  const wPtr = ex.alloc(n * 8), ePtr = ex.alloc(n * 8);
  let weights, explore;
  try {
    wasmJob(ex, lanes, (p) => ex.score_batch(...p, n, chanToday, 1, 1, wPtr, ePtr));
    weights = readCopy(ex, wPtr, Float64Array, n);
    explore = readCopy(ex, ePtr, Float64Array, n);
  } finally { ex.dealloc(wPtr, n * 8); ex.dealloc(ePtr, n * 8); }
  const orderIdx = Array.from({ length: n }, (_, i) => i)
    .sort((a, b) => weights[b] - weights[a]);
  const sortedItems = orderIdx.map((i) => ({ w: weights[i],
    novelty: lanes[11][i], rand: lanes[12][i], owner: items[i].owner,
    lang: items[i].lang, topicIds: items[i].topicIds }));
  const enc = encodeMmr(sortedItems);
  const mmrLanes = [enc.scores, enc.owner, enc.lang, enc.topicLo,
    enc.topicHi, enc.novelty, enc.rand];
  const k = Math.min(SELECT, n);
  const outPtr = ex.alloc(k * 4);
  let orderPos;
  try {
    const count = wasmJob(ex, mmrLanes, (p) => ex.mmr_window(...p, n,
      WINDOW, k, EXPLORE_EVERY, outPtr));
    orderPos = readCopy(ex, outPtr, Uint32Array, count);
  } finally { ex.dealloc(outPtr, k * 4); }
  return { weights, explore, orderIdx, orderPos,
    inputBytes: laneBytes(lanes) + laneBytes(mmrLanes) };
}
function residentLoad(ex, inp) {
  const lanes = [inp.base, inp.stars, inp.createdMs, inp.pushedMs,
    inp.mediaN, inp.hasMedia, inp.owner, inp.lang, inp.topicOffsets,
    inp.topicIds, inp.nameOffsets, inp.nameUnits, inp.seen];
  const loaded = wasmJob(ex, lanes, (p) => ex.pool_load(
    p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9],
    inp.topicIds.length, p[10], p[11], inp.nameUnits.length, p[12], inp.n));
  const maps = [inp.langMap, inp.topicMap, inp.authorMap];
  const ok = wasmJob(ex, maps, ([lm, tm, am]) => ex.pool_taste_set(
    lm, maps[0].length, tm, maps[1].length, am, maps[2].length));
  return { loaded, ok, inputBytes: laneBytes(lanes) + laneBytes(maps) };
}
const encodePrefix = (s) =>
  Uint16Array.from([...s], (c) => c.charCodeAt(0));
/* JS sliding-window mirror of pool_mmr (app.js orderLocal scan). */
function mmrSlidingExact(sortedPool, k, win) {
  const pool = sortedPool.slice();
  const out = [];
  while (pool.length && out.length < k) {
    const pos = out.length;
    const topW = pool[0].w || 1;
    const prev = out[pos - 1];
    const exploreSlot = pos % EXPLORE_EVERY === EXPLORE_EVERY - 1;
    let bestIdx = 0, bestVal = -Infinity;
    const scanN = Math.min(win, pool.length);
    for (let i = 0; i < scanN; i++) {
      const cand = pool[i];
      if (pos && cand.owner === prev.owner) continue;
      let penalty = 1;
      for (let j = Math.max(0, pos - 3); j < pos; j++) {
        const recent = out[j];
        if (cand.lang && cand.lang === recent.lang) penalty *= 0.86;
        let overlap = 0;
        for (const t of cand.topicIds) if (recent.topics.has(t)) overlap++;
        if (overlap) penalty *= Math.max(0.7, 1 - overlap * 0.08);
      }
      let val = cand.w * penalty;
      if (exploreSlot && cand.w >= topW * 0.55) val *= cand.explore;
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    }
    out.push(pool.splice(bestIdx, 1)[0]);
  }
  return out.map((x) => x.idx);
}

const wasm = await loadWasm();
const checks = [];
const check = (name, pass, detail) => checks.push({ name, pass, detail });
const rows = { mmr: [], search: [], spring: [], resident: [] };

for (const n of SCALES) {
  console.error(`[bench] scale ${n} …`);
  const items = genPool(n, SEED + n);
  const sorted = sortByW(items);
  const k = Math.min(SELECT, n);

  const fullOrder = mmrFull(items, k);
  const winOrder = mmrWindowPreselect(items, k, WINDOW);
  const enc = encodeMmr(sorted);
  const slidingPos = mmrSlidingF32(enc, k, WINDOW);
  const slidingOrder = slidingPos.map((p) => sorted[p].idx);

  const rFull = bench(() => checksum(mmrFull(items, k)),
    repsFor(n === 420 ? 40 : n === 2000 ? 10 : 3), n === 10000 ? 1 : 2);
  const rWin = bench(() => checksum(mmrWindowPreselect(items, k, WINDOW)),
    repsFor(n === 420 ? 80 : n === 2000 ? 50 : 30));
  const rSliding = bench(() => checksum(mmrSlidingF32(enc, k, WINDOW)),
    repsFor(n === 420 ? 80 : n === 2000 ? 50 : 30));
  const rEncode = bench(() => encodeMmr(sortByW(items)).scores[0], /* 含排序+字典+掩码 */
    repsFor(n === 420 ? 40 : n === 2000 ? 20 : 10));
  const fullOrderVisits = n * (n + 1) / 2;
  const rFullOrder = (n === 10000 && !FULLORDER_10K) || (QUICK && n > 420)
    ? null
    : bench(() => checksum(mmrFull(items, n)),
        repsFor(n === 420 ? 12 : n === 2000 ? 3 : 1), n === 420 ? 1 : 0);

  let wasmRow = null;
  if (wasm.status === "ok") {
    const ex = wasm.ex;
    const ptrs = [enc.scores, enc.owner, enc.lang, enc.topicLo, enc.topicHi,
      enc.novelty, enc.rand].map((a) => wasmPut(ex, a));
    const outPtr = ex.alloc(4 * k);
    const run = () => {
      const count = ex.mmr_window(...ptrs, n, WINDOW, k, EXPLORE_EVERY, outPtr);
      return [...new Uint32Array(ex.memory.buffer, outPtr, count)];
    };
    const wasmPos = run();
    check(`wasm mmr_window 与 JS f32 滑动镜像逐位一致 n=${n}`,
      JSON.stringify(wasmPos) === JSON.stringify(slidingPos),
      `wasm ${wasmPos.length} 条 / 镜像 ${slidingPos.length} 条 / 前缀 ${prefixOf(wasmPos, slidingPos)}`);
    const timed = bench(() => checksum(run()),
      repsFor(n === 420 ? 80 : n === 2000 ? 50 : 30));
    wasmRow = { ...timed, encodeMsOnce: rEncode.minMs,
      endToEndMs: timed.minMs + rEncode.minMs,
      overlapVsJsWindow: overlapOf(wasmPos.map((p) => sorted[p].idx), winOrder),
      overlapVsFull: overlapOf(wasmPos.map((p) => sorted[p].idx), fullOrder) };
    for (const [i, a] of [enc.scores, enc.owner, enc.lang, enc.topicLo,
      enc.topicHi, enc.novelty, enc.rand].entries())
      ex.dealloc(ptrs[i], a.byteLength);
    ex.dealloc(outPtr, 4 * k);
    if (ex.mmr_csr) {
      const csr = encodeCsr(sorted);
      const cPtrs = [csr.weights, csr.explore, csr.owner, csr.lang,
        csr.offsets, csr.topicIds].map((a) => wasmPut(ex, a));
      const cOut = ex.alloc(4 * k);
      const runCsr = () => {
        const count = ex.mmr_csr(...cPtrs, n, WINDOW, k, EXPLORE_EVERY, cOut);
        return [...new Uint32Array(ex.memory.buffer, cOut, count)];
      };
      const csrOrder = runCsr().map((p) => sorted[p].idx);
      check(`wasm mmr_csr 与 JS 预选窗口逐位一致 n=${n}`,
        JSON.stringify(csrOrder) === JSON.stringify(winOrder),
        `csr ${csrOrder.length} 条 / js ${winOrder.length} 条 / 前缀 ${prefixOf(csrOrder, winOrder)}`);
      const csrTimed = bench(() => checksum(runCsr()),
        repsFor(n === 420 ? 80 : n === 2000 ? 50 : 30));
      const csrEncode = bench(() => encodeCsr(sortByW(items)).weights[0],
        repsFor(n === 420 ? 40 : n === 2000 ? 20 : 10));
      wasmRow.csr = { ...csrTimed, encodeMsOnce: csrEncode.minMs,
        endToEndMs: csrTimed.minMs + csrEncode.minMs };
      for (const [i, a] of [csr.weights, csr.explore, csr.owner, csr.lang,
        csr.offsets, csr.topicIds].entries())
        ex.dealloc(cPtrs[i], a.byteLength);
      ex.dealloc(cOut, 4 * k);
    }
  }
  rows.mmr.push({ n, window: WINDOW, select: k,
    jsFull: rFull, jsWindow: rWin, jsSlidingF32: rSliding,
    jsEncode: rEncode, jsFullOrder: rFullOrder, fullOrderVisits,
    wasmWindow: wasmRow,
    ratioWindowVsFull: rFull.minMs / rWin.minMs,
    ratioWasmVsJsSliding: wasmRow ? rSliding.minMs / wasmRow.minMs : null,
    ratioWasmEndToEndVsJsWindow: wasmRow
      ? rWin.minMs / wasmRow.endToEndMs : null,
    ratioWasmCsrVsJsWindow: wasmRow?.csr
      ? rWin.minMs / wasmRow.csr.minMs : null,
    ratioWasmCsrEndToEndVsJsWindow: wasmRow?.csr
      ? rWin.minMs / wasmRow.csr.endToEndMs : null,
    windowOverlapVsFull: overlapOf(winOrder, fullOrder),
    windowPrefixVsFull: prefixOf(winOrder, fullOrder),
    slidingOverlapVsFull: overlapOf(slidingOrder, fullOrder) });

  /* ---- search ---- */
  const corpus = genCorpus(n, SEED + n);
  const scanScored = scoreSearch(corpus.map(prepSearchItem), SEARCH_Q);
  const prepped = corpus.map(prepSearchItem);
  const idxScored = scoreSearch(prepped, SEARCH_Q);
  const scanOrder = rankFromScores(scanScored);
  check(`search 索引版与扫描版逐位一致 n=${n}`,
    JSON.stringify(scanOrder) === JSON.stringify(rankFromScores(idxScored)),
    `命中 ${scanOrder.length}/${n}`);
  const rScan = bench(
    () => checksum(rankFromScores(scoreSearch(corpus.map(prepSearchItem), SEARCH_Q))),
    repsFor(n === 420 ? 50 : n === 2000 ? 16 : 6), n === 10000 ? 1 : 2);
  const rIdx = bench(() => checksum(rankFromScores(scoreSearch(prepped, SEARCH_Q))),
    repsFor(n === 420 ? 120 : n === 2000 ? 60 : 30));
  const rBuild = bench(() => corpus.map(prepSearchItem).length,
    repsFor(n === 420 ? 16 : n === 2000 ? 6 : 3), 1);
  /* tier/score 排序子任务：JS vs WASM search_rank（同输入同输出） */
  const tiers = Int32Array.from(scanScored, (x) => x.tier);
  const scoresF32 = Float32Array.from(scanScored, (x) => x.score);
  const jsSortIdx = () => [...Array(n).keys()]
    .sort((a, b) => tiers[b] - tiers[a] || scoresF32[b] - scoresF32[a] || a - b);
  const rJsSort = bench(() => checksum(jsSortIdx()),
    repsFor(n === 420 ? 80 : n === 2000 ? 40 : 20));
  let wasmSort = null;
  if (wasm.status === "ok") {
    const ex = wasm.ex;
    const tPtr = wasmPut(ex, tiers), sPtr = wasmPut(ex, scoresF32);
    const oPtr = ex.alloc(4 * n);
    const run = () => {
      ex.search_rank(tPtr, sPtr, n, oPtr);
      return [...new Uint32Array(ex.memory.buffer, oPtr, n)];
    };
    check(`wasm search_rank 与 JS 稳定排序逐位一致 n=${n}`,
      JSON.stringify(run()) === JSON.stringify(jsSortIdx()), `n=${n}`);
    wasmSort = bench(() => checksum(run()),
      repsFor(n === 420 ? 80 : n === 2000 ? 40 : 20));
    ex.dealloc(tPtr, tiers.byteLength);
    ex.dealloc(sPtr, scoresF32.byteLength);
    ex.dealloc(oPtr, 4 * n);
  }
  rows.search.push({ n, query: SEARCH_Q, hits: scanOrder.length,
    jsScan: rScan, jsIndexedQuery: rIdx, jsIndexBuild: rBuild,
    jsTierScoreSort: rJsSort, wasmSearchRank: wasmSort,
    ratioIndexedVsScan: rScan.minMs / rIdx.minMs,
    ratioWasmSortVsJsSort: wasmSort ? rJsSort.minMs / wasmSort.minMs : null,
    breakEvenQueries: rBuild.minMs / Math.max(1e-9, rScan.minMs - rIdx.minMs) });

  /* ---- springs ---- */
  for (const sn of n === SCALES[0] ? [3, n] : [n]) {
    const state = genSprings(sn, SEED + sn);
    const frames = Math.max(20, Math.round(120000 / sn));
    const reps = repsFor(7);
    const runVariant = (make, step) => {
      const times = [];
      let finalState = null;
      for (let r = 0; r < reps; r++) {
        const s = make();
        const t0 = performance.now();
        for (let f = 0; f < frames; f++) step(s, 1 / 120);
        times.push((performance.now() - t0) / frames * 1000);
        finalState = s;
      }
      times.sort((a, b) => a - b);
      return { minUsPerFrame: times[0],
        medianUsPerFrame: times[Math.floor(times.length / 2)], reps, finalState };
    };
    const aos = runVariant(() => state.map((s) => ({ ...s })), springFrameAoS);
    const soa = runVariant(() => toSoA(state), springFrameSoA);
    const maxDiff = Math.max(...aos.finalState.map(
      (s, i) => Math.abs(s.x - soa.finalState.x[i])));
    check(`spring AoS/SoA 数值一致 n=${sn}`, maxDiff === 0, `max|x差|=${maxDiff}`);
    let wasmSpring = null;
    if (wasm.status === "ok") {
      const ex = wasm.ex;
      const flat = new Float32Array(sn * 5);
      state.forEach((s, i) => flat.set([s.x, s.v, s.target, s.k, s.c], i * 5));
      const ptr = wasmPut(ex, flat);
      const reset = () => new Float32Array(ex.memory.buffer, ptr, sn * 5).set(flat);
      const runFrames = () => {
        for (let f = 0; f < frames; f++) ex.spring_batch(ptr, sn, 1 / 120);
        return new Float32Array(ex.memory.buffer, ptr, sn * 5)[0];
      };
      reset(); runFrames();
      const wasmFinal = [...new Float32Array(ex.memory.buffer, ptr, sn * 5)];
      const mirror = flat.slice();
      for (let f = 0; f < frames; f++) springBatchF32(mirror, 1 / 120);
      const mirrorDiff = Math.max(...wasmFinal.map((v, i) => Math.abs(v - mirror[i])));
      const f64Diff = Math.max(...state.map(
        (s, i) => Math.abs(wasmFinal[i * 5] - soa.finalState.x[i])));
      check(`wasm spring_batch 与 JS f32 镜像差≤1e-4 n=${sn}`,
        mirrorDiff <= 1e-4, `max差=${mirrorDiff.toExponential(2)}，vs f64 差=${f64Diff.toExponential(2)}`);
      const times = [];
      for (let r = 0; r < reps; r++) {
        reset();
        const t0 = performance.now();
        sink += runFrames() | 0;
        times.push((performance.now() - t0) / frames * 1000);
      }
      times.sort((a, b) => a - b);
      wasmSpring = { minUsPerFrame: times[0],
        medianUsPerFrame: times[Math.floor(times.length / 2)], reps,
        maxDiffVsF64: f64Diff };
      ex.dealloc(ptr, flat.byteLength);
    }
    rows.spring.push({ n: sn, framesPerRep: frames,
      jsAoS: { minUsPerFrame: aos.minUsPerFrame, medianUsPerFrame: aos.medianUsPerFrame, reps },
      jsSoA: { minUsPerFrame: soa.minUsPerFrame, medianUsPerFrame: soa.medianUsPerFrame, reps },
      wasmBatch: wasmSpring,
      ratioSoAVsAoS: aos.minUsPerFrame / soa.minUsPerFrame,
      ratioWasmVsJsSoA: wasmSpring
        ? soa.minUsPerFrame / wasmSpring.minUsPerFrame : null });
  }
}

/* ---- resident pool: encode tax before/after (子项 A) ---- */
const POOL_EXPORTS = ["pool_load", "pool_taste_set", "pool_taste_delta",
  "pool_seen_delta", "pool_score", "pool_mmr", "pool_clear",
  "pool_generation"];
for (const n of SCALES) {
  console.error(`[bench] resident scale ${n} …`);
  const items = genPool(n, SEED + n);
  const inp = poolInputs(items);
  const k = Math.min(SELECT, n);
  if (wasm.status !== "ok" || !POOL_EXPORTS.every((name) => wasm.ex[name])) {
    rows.resident.push({ n, status: wasm.status === "ok" ? "absent" : wasm.status,
      note: "core.wasm 无 pool_* 导出，常驻段待集成（旧 wasm 走 legacy/JS fallback）" });
    continue;
  }
  const ex = wasm.ex;
  const jitterPrefix = encodePrefix(`${SEED}:recommend:`);
  const explorePrefix = encodePrefix(`${SEED}:explore:`);
  const jPtr = wasmPut(ex, jitterPrefix), ePtr = wasmPut(ex, explorePrefix);
  const outPtr = ex.alloc(n * 4);
  const wPtr = ex.alloc(n * 8), xPtr = ex.alloc(n * 8);
  const poolScore = (chanToday) => {
    const count = ex.pool_score(jPtr, jitterPrefix.length,
      ePtr, explorePrefix.length, chanToday, 1, 1, POOL_NOW, wPtr, xPtr);
    return { count, weights: readCopy(ex, wPtr, Float64Array, n),
      explore: readCopy(ex, xPtr, Float64Array, n) };
  };
  const poolMmr = (window, select) => {
    const count = ex.pool_mmr(jPtr, jitterPrefix.length,
      ePtr, explorePrefix.length, 0, 1, 1, POOL_NOW, window, select,
      EXPLORE_EVERY, outPtr, n, 0);
    return readCopy(ex, outPtr, Uint32Array, count);
  };
  try {
    /* load once: static encode + copy-in (reps reload identical pool) */
    const rLoad = bench(() => {
      const fresh = poolInputs(items);
      return residentLoad(ex, fresh).loaded;
    }, repsFor(n === 420 ? 10 : n === 2000 ? 6 : 3), 1);
    const loadInfo = residentLoad(ex, inp);
    check(`resident loadPool n=${n}`, loadInfo.loaded === n && loadInfo.ok === 1,
      `loaded=${loadInfo.loaded} generation=${ex.pool_generation()}`);

    /* equivalence: resident score vs legacy score_batch, both channels */
    const legacy = legacyScoreMmrJob(ex, items, inp, 0);
    const resident = poolScore(0);
    const maxDiff = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    check(`pool_score 与 score_batch 一致 n=${n}`,
      resident.count === n
        && maxDiff(resident.weights, legacy.weights) <= 1e-9
        && maxDiff(resident.explore, legacy.explore) <= 1e-9,
      `max|Δw|=${maxDiff(resident.weights, legacy.weights).toExponential(2)}`);
    const legacyToday = legacyScoreMmrJob(ex, items, inp, 1);
    const residentToday = poolScore(1);
    check(`pool_score today 通道与 score_batch 一致 n=${n}`,
      maxDiff(residentToday.weights, legacyToday.weights) <= 1e-9,
      `max|Δw|=${maxDiff(residentToday.weights, legacyToday.weights).toExponential(2)}`);

    /* equivalence: pool_mmr vs JS greedy (full) + JS sliding mirror */
    const scored = items.map((it, i) => ({ idx: i, w: resident.weights[i],
      explore: resident.explore[i], owner: it.owner, lang: it.lang,
      topics: it.topics, topicIds: it.topicIds }));
    const sortedScored = sortByW(scored);
    const fullHead = [...poolMmr(0, k)].slice(0, k);
    check(`pool_mmr 全窗口头与 JS 全量贪心逐位一致 n=${n}`,
      JSON.stringify(fullHead) === JSON.stringify(mmrGreedy(sortedScored, k)),
      `head=${k}`);
    const slidingOrder = poolMmr(WINDOW, k);
    const slidingHead = [...slidingOrder].slice(0, k);
    check(`pool_mmr 滑动窗口头与 JS 滑动镜像逐位一致 n=${n}`,
      JSON.stringify(slidingHead)
        === JSON.stringify(mmrSlidingExact(sortedScored, k, WINDOW)),
      `window=${WINDOW} select=${k}`);
    const perm = [...slidingOrder].sort((a, b) => a - b);
    check(`pool_mmr 全序为排列 n=${n}`,
      slidingOrder.length === n && perm.every((v, i) => v === i),
      `count=${slidingOrder.length}`);

    /* delta: seen mark is exactly x0.35, then restored */
    const probe = inp.seen.findIndex((v) => v === 0);
    wasmJob(ex, [Uint32Array.from([probe])],
      ([p]) => ex.pool_seen_delta(p, 1, 1));
    const afterSeen = poolScore(0).weights[probe];
    wasmJob(ex, [Uint32Array.from([probe])],
      ([p]) => ex.pool_seen_delta(p, 1, 0));
    check(`pool seen delta 权重 x0.35 n=${n}`,
      Math.abs(afterSeen - resident.weights[probe] * 0.35) <= 1e-9,
      `probe=${probe}`);

    /* per-job timing. Resident delta is idempotent (taste entry set to
       its current value, already-seen index re-marked) so timed reps
       measure the delta path without drifting state. */
    const deltaIds = Uint32Array.from([1]);
    const deltaValues = Float64Array.from([inp.langMap[1] || 0]);
    const deltaSeen = Uint32Array.from([0]); // seen[0] already 1
    const residentJob = () => {
      wasmJob(ex, [deltaIds, deltaValues],
        ([ids, values]) => ex.pool_taste_delta(0, ids, values, 1));
      wasmJob(ex, [deltaSeen], ([p]) => ex.pool_seen_delta(p, 1, 1));
      new Uint8Array(ex.memory.buffer, jPtr, jitterPrefix.byteLength)
        .set(new Uint8Array(jitterPrefix.buffer));
      new Uint8Array(ex.memory.buffer, ePtr, explorePrefix.byteLength)
        .set(new Uint8Array(explorePrefix.buffer));
      const count = ex.pool_mmr(jPtr, jitterPrefix.length,
        ePtr, explorePrefix.length, 0, 1, 1, POOL_NOW, WINDOW, k,
        EXPLORE_EVERY, outPtr, n, 0);
      return checksum(readCopy(ex, outPtr, Uint32Array, count));
    };
    const rLegacy = bench(
      () => checksum(legacyScoreMmrJob(ex, items, inp, 0).orderPos),
      repsFor(n === 420 ? 30 : n === 2000 ? 12 : 5), 1);
    const rResident = bench(residentJob,
      repsFor(n === 420 ? 80 : n === 2000 ? 50 : 30));
    const rResidentScore = bench(() => {
      const s = poolScore(0);
      return s.weights[0] + s.explore[0];
    }, repsFor(n === 420 ? 80 : n === 2000 ? 50 : 30));
    const residentInputBytes = deltaIds.byteLength + deltaValues.byteLength
      + deltaSeen.byteLength + jitterPrefix.byteLength
      + explorePrefix.byteLength;
    rows.resident.push({ n, status: "ok", window: WINDOW, select: k,
      loadOnce: rLoad, loadInputBytes: loadInfo.inputBytes,
      legacyJob: rLegacy, legacyInputBytes: legacy.inputBytes,
      residentJob: rResident, residentInputBytes,
      residentScore: rResidentScore,
      ratioLegacyVsResident: rLegacy.minMs / rResident.minMs,
      encodeTaxMs: rLegacy.minMs - rResident.minMs,
      inputBytesRatio: legacy.inputBytes / residentInputBytes,
      breakEvenJobs: rLoad.minMs
        / Math.max(1e-9, rLegacy.minMs - rResident.minMs) });
  } finally {
    ex.pool_clear();
    ex.dealloc(jPtr, jitterPrefix.byteLength);
    ex.dealloc(ePtr, explorePrefix.byteLength);
    ex.dealloc(outPtr, n * 4);
    ex.dealloc(wPtr, n * 8);
    ex.dealloc(xPtr, n * 8);
  }
}

const report = {
  bench: "bench-rust-core v306", at: new Date().toISOString(),
  node: process.version, platform: `${os.platform()} ${os.arch()}`,
  cpus: os.cpus().length, loadavg: os.loadavg().map((x) => +x.toFixed(2)),
  quick: QUICK, seed: SEED,
  params: { scales: SCALES, window: WINDOW, select: SELECT,
    exploreEvery: EXPLORE_EVERY, searchQuery: SEARCH_Q },
  wasm: { status: wasm.status, path: wasm.path, bytes: wasm.bytes ?? null,
    missing: wasm.missing ?? null, note: wasm.note ?? wasm.error ?? null },
  mmr: rows.mmr, search: rows.search, spring: rows.spring,
  resident: rows.resident, checks, sink,
  caveats: [
    "min-of-reps 口径；共享 VM 争抢，median 仅参考，倍率看数量级，绝对值真机更小",
    "合成数据按 feed.json 分布校准；2000/10000 为外推压力规模，非线上池",
    "WASM 常驻口径不含 Worker postMessage/transfer 与 fetch/compile；encode 单列",
    "常驻段 legacy 为生产形状 score+bitmask MMR 全编码 job，resident 为 delta+pool_mmr 全序读回；两者窗口语义不同（bitmask 滑动 vs CSR 滑动，头序等价性由 JS 镜像硬校验），计时差主要来自 encode/alloc/拷贝消除",
    "常驻 loadOnce 含静态 SoA 编码+拷贝+口味 map 入境；回本 job 数 = loadOnce/(legacy-resident)，池不变时摊销，池大改才重 load",
    "topic top-64 掩码与 JS 集合语义不等价（稀有 topic 丢弃），重叠指标量化漂移",
    "搜索合成语料英文词表，CJK bigram/同义词路径未测；WASM 只排 tier/score",
    "JS 全序 10000 默认未计时（候选访问 5.0e7），不估算",
  ],
};

const fmt = (x, d = 3) => x == null ? "—" : x.toFixed(d);
if (JSON_OUT) console.log(JSON.stringify(report, null, 1));
else {
  console.log(`bench-rust-core v306  node=${report.node} ${report.platform} load=${report.loadavg[0]}/${report.cpus}cpu quick=${QUICK}`);
  console.log(`wasm: ${wasm.status} ${wasm.path} ${wasm.bytes ?? ""}B${wasm.note ? " — " + wasm.note : ""}`);
  console.log(`\nMMR 选${SELECT} 窗口${WINDOW}（min ms）`);
  for (const r of rows.mmr)
    console.log(`  n=${r.n} JS全量 ${fmt(r.jsFull.minMs)} JS窗口(预选) ${fmt(r.jsWindow.minMs)}` +
      ` JS滑动f32 ${fmt(r.jsSlidingF32.minMs)} WASM窗口 ${r.wasmWindow ? fmt(r.wasmWindow.minMs) : "待集成"}` +
      (r.wasmWindow ? ` (+encode ${fmt(r.wasmWindow.encodeMsOnce)} = ${fmt(r.wasmWindow.endToEndMs)})` : "") +
      `\n      窗口/全量 ${fmt(r.ratioWindowVsFull, 1)}x` +
      (r.ratioWasmVsJsSliding ? ` WASM/JS滑动 ${fmt(r.ratioWasmVsJsSliding, 1)}x WASM端到端/JS窗口 ${fmt(r.ratioWasmEndToEndVsJsWindow, 2)}x` : "") +
      ` JS全序 ${r.jsFullOrder ? fmt(r.jsFullOrder.minMs, 1) + "ms" : `未计时(访问${r.fullOrderVisits})`}` +
      `\n      顺序: 窗口vs全量 重叠${r.windowOverlapVsFull}/${r.select} 前缀${r.windowPrefixVsFull}` +
      ` 滑动vs全量 重叠${r.slidingOverlapVsFull}/${r.select}` +
      (r.wasmWindow ? ` WASM vs JS窗口 重叠${r.wasmWindow.overlapVsJsWindow}/${r.select} vs全量 ${r.wasmWindow.overlapVsFull}/${r.select}` : "") +
      (r.wasmWindow?.csr ? `\n      WASM-CSR精确车道 ${fmt(r.wasmWindow.csr.minMs)} (+encode ${fmt(r.wasmWindow.csr.encodeMsOnce)} = ${fmt(r.wasmWindow.csr.endToEndMs)})` +
        ` vs JS窗口 ${fmt(r.ratioWasmCsrVsJsWindow, 1)}x 端到端 ${fmt(r.ratioWasmCsrEndToEndVsJsWindow, 2)}x` : ""));
  console.log(`\n搜索 q="${SEARCH_Q}"（min ms）`);
  for (const r of rows.search)
    console.log(`  n=${r.n} 命中${r.hits} JS扫描 ${fmt(r.jsScan.minMs)} JS索引查询 ${fmt(r.jsIndexedQuery.minMs)}` +
      ` 索引加速 ${fmt(r.ratioIndexedVsScan, 1)}x 建索引 ${fmt(r.jsIndexBuild.minMs, 1)}ms(~${fmt(r.breakEvenQueries, 0)}次回本)` +
      `\n      tier/score排序 JS ${fmt(r.jsTierScoreSort.minMs)} WASM ${r.wasmSearchRank ? fmt(r.wasmSearchRank.minMs) : "待集成"}` +
      (r.ratioWasmSortVsJsSort ? ` (${fmt(r.ratioWasmSortVsJsSort, 1)}x)` : ""));
  console.log(`\n弹簧 120Hz（µs/帧 min）`);
  for (const r of rows.spring)
    console.log(`  n=${r.n} JS-AoS ${fmt(r.jsAoS.minUsPerFrame, 2)} JS-SoA ${fmt(r.jsSoA.minUsPerFrame, 2)}` +
      ` WASM ${r.wasmBatch ? fmt(r.wasmBatch.minUsPerFrame, 2) : "待集成"}` +
      (r.ratioWasmVsJsSoA ? ` WASM/JS-SoA ${fmt(r.ratioWasmVsJsSoA, 2)}x` : "") +
      ` JS-SoA占帧预算 ${fmt(r.jsSoA.minUsPerFrame / 8333 * 100, 3)}%`);
  console.log(`\n常驻池 score+MMR 选${SELECT} 窗口${WINDOW}（min ms，encode 税消除）`);
  for (const r of rows.resident) {
    if (r.status !== "ok") {
      console.log(`  n=${r.n} 待集成（${r.note}）`);
      continue;
    }
    console.log(`  n=${r.n} legacy每job ${fmt(r.legacyJob.minMs)}` +
      ` resident每job ${fmt(r.residentJob.minMs)}` +
      ` (${fmt(r.ratioLegacyVsResident, 1)}x，省 ${fmt(r.encodeTaxMs)}ms/job)` +
      ` pool_score ${fmt(r.residentScore.minMs)}` +
      `\n      loadPool一次 ${fmt(r.loadOnce.minMs)}ms/${r.loadInputBytes}B` +
      ` ~${fmt(r.breakEvenJobs, 1)} job 回本；` +
      `入境字节/job legacy ${r.legacyInputBytes}B -> resident ${r.residentInputBytes}B` +
      ` (${fmt(r.inputBytesRatio, 0)}x)`);
  }
  console.log(`\n硬校验 ${checks.filter((c) => c.pass).length}/${checks.length} 过`);
  for (const c of checks) console.log(`  ${c.pass ? "PASS" : "FAIL"} ${c.name}（${c.detail}）`);
  for (const c of report.caveats) console.log(`  注：${c}`);
}
process.exitCode = checks.every((c) => c.pass) ? 0 : 1;

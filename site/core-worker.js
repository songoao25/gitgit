/* gitgit core worker — resident Rust/WASM core, JS is a thin DOM shell.
 *
 * The wasm module lazy-loads on the first message and stays resident.
 * Messages run serially in arrival order. Typed arrays should be sent
 * transferable (inputs are consumed); results return transferable.
 * Any failure replies {id, error} and the caller falls back to JS.
 *
 * Protocol:
 *   -> {id, type:"warmup"}                        <- {id, type:"ready"}
 *   -> {id, type:"mmr", weights:F64, explore:F64, owner:U32, lang:U32,
 *       topicOffsets:U32, topicIds:U32, window, select, exploreEvery}
 *      <- {id, type:"mmr", order:U32, indices:U32, count}
 *   -> {id, type:"mmr", scores:F32, owner:U32, lang:U32, topicLo:U32,
 *       topicHi:U32, novelty:F32, rand:F32, window, outCount, exploreEvery}
 *      <- same reply shape (bitmask-topic variant)
 *   -> {id, type:"rank", tiers:I32, scores:F64}   <- {id, type:"rank", order, indices, count}
 *   -> {id, type:"search", tier:I32, score:F32}   <- {id, type:"search", order, indices, count}
 *   -> {id, type:"score", base:F64, jitter:F64, stars:F64, createdAge:F64,
 *       pushedAge:F64, mediaN:U32, hasMedia:U32, langPref:F64,
 *       topicPrefAvg:F64, authorPref:F64, seen:U32, novelty:F64,
 *       exploreRand:F64, chanToday, personalScale, freshScale}
 *      <- {id, type:"score", weights:F64, explore:F64}
 *      (NaN in an F64 lane = absent, JS branch skipped; jitter/exploreRand
 *       may instead come from names: {jitterNames:[str], jitterPrefix:str,
 *       exploreNames:[str], explorePrefix:str} hashed inside the core)
 *   -> {id, type:"taste", op:"learn", langMap:F64, langId, topicMap:F64,
 *       topicIds:U32, authorMap:F64, authorId, weight}
 *      <- {id, type:"taste", langMap, topicMap, authorMap}
 *   -> {id, type:"taste", op:"decay", maps:[F64...], factor}
 *      <- {id, type:"taste", maps, alive:[n...]}
 *   -> {id, type:"taste", op:"trim", maps:[F64...], caps:[n...]}
 *      <- {id, type:"taste", maps, evicted:[n...]}
 *   -> {id, type:"hash", strings:[str...]}  <- {id, type:"hash", values:F64}
 *   -> {id, type:"velocity", times:F64, positions:F64, now, windowMs}
 *      <- {id, type:"velocity", velocity}   (px/s; sync export preferred
 *       on the gesture path — worker round-trip adds a frame)
 *   -> {id, type:"spring", state:F32 (n*5 x,v,target,k,c), dt}
 *      <- {id, type:"spring", state:F32}
 *   -> {id, type:"spring-curve", name, k, c, dt?, duration?}
 *      <- {id, type:"spring-curve", name, dt, ax:F64, av:F64, bx:F64, bv:F64}
 *       (unit response curves; main thread Hermite-samples synchronously)
 *
 * Resident pool (load once, delta per job — kills the per-job encode +
 * alloc + copy tax of the legacy mmr/score jobs above, which stay as
 * the compat/fallback lane with identical semantics):
 *   -> {id, type:"load-pool", poolId?, base:F64, stars?:F64,
 *       createdMs?:F64, pushedMs?:F64, mediaN?:U32, hasMedia?:U32,
 *       owner?:U32, lang?:U32, topicOffsets?:U32(n+1), topicIds?:U32,
 *       nameOffsets?:U32(n+1), nameUnits?:U16, seen?:U32,
 *       langMap?:F64, topicMap?:F64, authorMap?:F64}
 *      <- {id, type:"load-pool", n, generation, resident:true, poolId}
 *      Static SoA lanes cross once and stay in the core. owner 0 =
 *      missing (shared id for MMR adjacency, no author taste); lang 0 =
 *      none; topic slices are deduped id sets; nameUnits is full_name
 *      as one UTF-16 unit per code point (see packStrings); createdMs/
 *      pushedMs are epoch ms (NaN = absent, ages derive from nowMs).
 *      Taste maps are dense F64 indexed by lang/topic/owner id.
 *   -> {id, type:"pool-delta", generation?, langMap?, topicMap?,
 *       authorMap?, tasteDelta?:[{which:"lang"|"topic"|"author",
 *       ids:U32, values:F64}], seenAdd?:U32, seenRemove?:U32,
 *       seenClear?:bool}
 *      <- {id, type:"pool-delta", generation, applied:{taste, seen}}
 *      Small updates only: taste entries, seen indices. A generation
 *      mismatch errors (stale pool) so the caller reloads or falls back.
 *   -> {id, type:"pool-score", generation?, seed?, chan?,
 *       jitterPrefix?, explorePrefix?, chanToday?, personalScale?,
 *       freshScale?, nowMs?}
 *      <- {id, type:"pool-score", weights:F64, explore:F64, generation}
 *      Seed delta is just the two hash prefixes (default
 *      `${seed}:${chan}:` / `${seed}:explore:`); hashes run inside the
 *      core over resident names. Weights are in pool order.
 *   -> {id, type:"pool-mmr", ...same delta scalars, window?=160,
 *       select?=120, exploreEvery?=6, fullOrder?=true, wantWeights?}
 *      <- {id, type:"pool-mmr", order:U32, indices:U32, count, select,
 *       generation, weights?:F64}
 *      Score + stable sort + sliding-window MMR in one resident job;
 *      order is the full permutation of pool indices (MMR head +
 *      score-order rest) unless fullOrder:false (select head only).
 *   -> {id, type:"pool-clear"}  <- {id, type:"pool-clear", cleared:true}
 * camelCase aliases loadPool/poolDelta/poolScore/poolMmr/poolClear are
 * accepted. An older core.wasm without the pool exports errors these
 * jobs ({id, error}) and warmup reports resident:false — the caller
 * keeps the legacy jobs / JS fallback, semantics unchanged.
 */
"use strict";

const WASM_URL = new URL("core.wasm?v=306", self.location.href).href;
const EXPORTS = ["memory", "alloc", "dealloc", "mmr_window", "mmr_csr",
  "search_rank", "search_rank_f64", "score_batch", "taste_learn",
  "taste_decay", "taste_trim", "hash_num", "hash_rand", "hash_rand_batch",
  "velocity_estimate", "spring_batch", "spring_curve"];
/* Optional: absent on an older core.wasm, which then serves only the
   legacy jobs above (pool jobs error, JS fallback stands). */
const POOL_EXPORTS = ["pool_load", "pool_clear", "pool_len",
  "pool_generation", "pool_taste_set", "pool_taste_delta",
  "pool_seen_delta", "pool_seen_clear", "pool_score", "pool_mmr"];
let corePromise = null;
/* Resident pool bookkeeping + grow-only scratch output buffers, so a
   pool job allocates nothing in wasm memory. Both are tied to one wasm
   instance: a reload (after a load failure) invalidates them. */
let poolState = null; // {n, generation, poolId}
let residentOwner = null;
const scratch = new Map(); // key -> {ptr, cap}

function hasPoolExports(ex) {
  return POOL_EXPORTS.every((name) => typeof ex[name] === "function");
}

function scratchPtr(ex, key, bytes) {
  let slot = scratch.get(key);
  if (!slot || slot.cap < bytes) {
    if (slot) ex.dealloc(slot.ptr, slot.cap);
    const ptr = bytes ? ex.alloc(bytes) : 0;
    if (bytes && !ptr) throw new Error("core alloc failed");
    slot = { ptr, cap: bytes };
    scratch.set(key, slot);
  }
  return slot.ptr;
}

/* One UTF-16 unit per code point (charCodeAt(0) semantics, as in
   packStrings) for the small seed-prefix delta. */
function encodeUnits(str) {
  return Uint16Array.from([...String(str ?? "")], (c) => c.charCodeAt(0));
}

function prefixPtr(ex, key, str) {
  const units = encodeUnits(str);
  const ptr = scratchPtr(ex, key, units.byteLength);
  if (units.byteLength) {
    new Uint8Array(ex.memory.buffer, ptr, units.byteLength)
      .set(new Uint8Array(units.buffer, units.byteOffset, units.byteLength));
  }
  return [ptr, units.length];
}

function requirePool(ex, msg) {
  if (!hasPoolExports(ex)) {
    throw new Error("pool: core.wasm has no resident exports (legacy/JS fallback)");
  }
  if (!poolState) throw new Error("pool: no resident pool loaded");
  if (msg.generation != null && msg.generation !== poolState.generation) {
    throw new Error(
      `pool: stale generation ${msg.generation} != ${poolState.generation}`);
  }
  return poolState;
}

/* Seed/scalar delta shared by pool-score and pool-mmr. */
function poolDeltaScalars(msg) {
  const seed = msg.seed ?? "";
  return {
    jitterPrefix: msg.jitterPrefix ?? `${seed}:${msg.chan ?? "recommend"}:`,
    explorePrefix: msg.explorePrefix ?? `${seed}:explore:`,
    chanToday: msg.chanToday ? 1 : 0,
    personalScale: msg.personalScale ?? 1,
    freshScale: msg.freshScale ?? 1,
    nowMs: msg.nowMs ?? Date.now(),
  };
}

function loadCore() {
  if (!corePromise) {
    corePromise = (async () => {
      let instance;
      try {
        ({ instance } = await WebAssembly.instantiateStreaming(fetch(WASM_URL), {}));
      } catch (_) {
        const buf = await (await fetch(WASM_URL)).arrayBuffer();
        ({ instance } = await WebAssembly.instantiate(buf, {}));
      }
      const ex = instance.exports;
      for (const name of EXPORTS) {
        if (!ex[name]) throw new Error(`core.wasm missing export ${name}`);
      }
      return ex;
    })();
    corePromise.catch(() => { corePromise = null; }); // next message retries
  }
  return corePromise;
}

/* Copy typed arrays into wasm memory, run fn(ptrs), always free.
   Views re-acquired after allocs because memory may grow. */
function withBuffers(ex, arrays, fn) {
  const ptrs = [];
  try {
    for (const arr of arrays) {
      const bytes = arr ? arr.byteLength : 0;
      const ptr = bytes ? ex.alloc(bytes) : 0;
      if (bytes && !ptr) throw new Error("core alloc failed");
      ptrs.push([ptr, bytes]);
      if (bytes) new Uint8Array(ex.memory.buffer, ptr, bytes)
        .set(new Uint8Array(arr.buffer, arr.byteOffset, bytes));
    }
    return fn(ptrs.map(([ptr]) => ptr));
  } finally {
    for (const [ptr, bytes] of ptrs) if (bytes) ex.dealloc(ptr, bytes);
  }
}

function allocOut(ex, bytes) {
  const ptr = bytes ? ex.alloc(bytes) : 0;
  if (bytes && !ptr) throw new Error("core alloc failed");
  return ptr;
}

function readOut(ex, ptr, Type, count) {
  const out = new Type(count);
  if (count) out.set(new Type(ex.memory.buffer, ptr, count));
  return out;
}

/* Pack strings as CSR UTF-16 units for hash_rand_batch. */
function packStrings(strings, prefix) {
  const offsets = new Uint32Array(strings.length + 1);
  let total = 0;
  // JS hashNum iterates code points and reads charCodeAt(0): one unit
  // per code point (the high surrogate for astral chars). Match exactly.
  const full = strings.map((s) => [...((prefix || "") + s)].map((c) => c.charCodeAt(0)));
  full.forEach((unitsOf, i) => { offsets[i] = total; total += unitsOf.length; });
  offsets[strings.length] = total;
  const units = new Uint16Array(total);
  full.forEach((unitsOf, i) => units.set(unitsOf, offsets[i]));
  return { offsets, units };
}

function hashStrings(ex, strings, prefix) {
  const { offsets, units } = packStrings(strings, prefix);
  const outPtr = allocOut(ex, strings.length * 8);
  try {
    withBuffers(ex, [offsets, units],
      ([o, u]) => ex.hash_rand_batch(o, u, strings.length, outPtr));
    return readOut(ex, outPtr, Float64Array, strings.length);
  } finally {
    if (strings.length) ex.dealloc(outPtr, strings.length * 8);
  }
}

const POOL_ALIASES = { loadPool: "load-pool", poolDelta: "pool-delta",
  poolScore: "pool-score", poolMmr: "pool-mmr", poolClear: "pool-clear" };

async function handle(msg) {
  const ex = await loadCore();
  if (residentOwner !== ex) { // wasm reloaded: pool + scratch are gone
    residentOwner = ex;
    poolState = null;
    scratch.clear();
  }
  const type = POOL_ALIASES[msg.type] || msg.type;
  switch (type) {
    case "warmup":
      return [{ id: msg.id, type: "ready", resident: hasPoolExports(ex),
        poolGeneration: poolState ? poolState.generation : 0 }, []];

    case "load-pool": {
      if (!hasPoolExports(ex)) {
        throw new Error("pool: core.wasm has no resident exports (legacy/JS fallback)");
      }
      if (!ArrayBuffer.isView(msg.base) || !msg.base.length) {
        throw new Error("load-pool: non-empty typed-array base lane required");
      }
      const n = msg.base.length;
      const lane = (name, len) => {
        const arr = msg[name];
        if (arr == null) return null;
        if (!ArrayBuffer.isView(arr)) {
          throw new Error(`load-pool: ${name} must be a typed array`);
        }
        if (arr.length !== len) {
          throw new Error(`load-pool: ${name} length ${arr.length} != ${len}`);
        }
        return arr;
      };
      const empty64 = new Float64Array(0), empty32 = new Uint32Array(0);
      const lanes = [
        msg.base, lane("stars", n) || empty64,
        lane("createdMs", n) || empty64, lane("pushedMs", n) || empty64,
        lane("mediaN", n) || empty32, lane("hasMedia", n) || empty32,
        lane("owner", n) || empty32, lane("lang", n) || empty32,
        lane("topicOffsets", n + 1) || empty32, msg.topicIds || empty32,
        lane("nameOffsets", n + 1) || empty32, msg.nameUnits || new Uint16Array(0),
        lane("seen", n) || empty32,
      ];
      for (const name of ["topicIds", "nameUnits",
        "langMap", "topicMap", "authorMap"]) {
        if (msg[name] != null && !ArrayBuffer.isView(msg[name])) {
          throw new Error(`load-pool: ${name} must be a typed array`);
        }
      }
      // One-time copy-in; the core owns its SoA copy from here on.
      const loaded = withBuffers(ex, lanes, (p) => ex.pool_load(
        p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9],
        lanes[9].length, p[10], p[11], lanes[11].length, p[12], n));
      if (loaded !== n) {
        throw new Error(`load-pool: core rejected pool (n=${n})`);
      }
      if (msg.langMap || msg.topicMap || msg.authorMap) {
        const maps = [msg.langMap || empty64, msg.topicMap || empty64,
          msg.authorMap || empty64];
        const ok = withBuffers(ex, maps, ([lm, tm, am]) => ex.pool_taste_set(
          lm, maps[0].length, tm, maps[1].length, am, maps[2].length));
        if (!ok) throw new Error("load-pool: taste maps rejected");
      }
      poolState = { n, generation: ex.pool_generation(),
        poolId: msg.poolId ?? null };
      return [{ id: msg.id, type: msg.type, n,
        generation: poolState.generation, resident: true,
        poolId: poolState.poolId }, []];
    }

    case "pool-delta": {
      const pool = requirePool(ex, msg);
      let tasteApplied = 0, seenApplied = 0;
      if (msg.langMap || msg.topicMap || msg.authorMap) {
        const empty64 = new Float64Array(0);
        const maps = [msg.langMap || empty64, msg.topicMap || empty64,
          msg.authorMap || empty64];
        const ok = withBuffers(ex, maps, ([lm, tm, am]) => ex.pool_taste_set(
          lm, maps[0].length, tm, maps[1].length, am, maps[2].length));
        if (!ok) throw new Error("pool-delta: taste maps rejected");
        tasteApplied += maps.reduce((s, m) => s + m.length, 0);
      }
      const whichOf = { lang: 0, topic: 1, author: 2 };
      for (const delta of msg.tasteDelta || []) {
        const which = typeof delta.which === "number"
          ? delta.which : whichOf[delta.which];
        if (which == null || !delta.ids || !delta.values
            || delta.ids.length !== delta.values.length) {
          throw new Error("pool-delta: bad tasteDelta entry");
        }
        tasteApplied += withBuffers(ex, [delta.ids, delta.values],
          ([ids, values]) => ex.pool_taste_delta(
            which, ids, values, delta.ids.length));
      }
      if (msg.seenClear) ex.pool_seen_clear();
      for (const [indices, value] of [[msg.seenAdd, 1], [msg.seenRemove, 0]]) {
        if (indices && indices.length) {
          seenApplied += withBuffers(ex, [indices],
            ([ptr]) => ex.pool_seen_delta(ptr, indices.length, value));
        }
      }
      return [{ id: msg.id, type: msg.type, generation: pool.generation,
        applied: { taste: tasteApplied, seen: seenApplied } }, []];
    }

    case "pool-score": {
      const pool = requirePool(ex, msg);
      const d = poolDeltaScalars(msg);
      const [jPtr, jLen] = prefixPtr(ex, "prefix-jitter", d.jitterPrefix);
      const [ePtr, eLen] = prefixPtr(ex, "prefix-explore", d.explorePrefix);
      const wPtr = scratchPtr(ex, "pool-weights", pool.n * 8);
      const xPtr = scratchPtr(ex, "pool-explore", pool.n * 8);
      const count = ex.pool_score(jPtr, jLen, ePtr, eLen, d.chanToday,
        d.personalScale, d.freshScale, d.nowMs, wPtr, xPtr);
      if (count !== pool.n) throw new Error("pool-score: core returned no weights");
      const weights = readOut(ex, wPtr, Float64Array, pool.n);
      const explore = readOut(ex, xPtr, Float64Array, pool.n);
      return [{ id: msg.id, type: msg.type, weights, explore,
        generation: pool.generation }, [weights.buffer, explore.buffer]];
    }

    case "pool-mmr": {
      const pool = requirePool(ex, msg);
      const d = poolDeltaScalars(msg);
      const [jPtr, jLen] = prefixPtr(ex, "prefix-jitter", d.jitterPrefix);
      const [ePtr, eLen] = prefixPtr(ex, "prefix-explore", d.explorePrefix);
      const select = Math.min(msg.select ?? 120, pool.n);
      const outCap = msg.fullOrder === false ? select : pool.n;
      const oPtr = scratchPtr(ex, "pool-order", outCap * 4);
      const wPtr = msg.wantWeights
        ? scratchPtr(ex, "pool-weights", pool.n * 8) : 0;
      const count = ex.pool_mmr(jPtr, jLen, ePtr, eLen, d.chanToday,
        d.personalScale, d.freshScale, d.nowMs, msg.window ?? 160,
        select, msg.exploreEvery ?? 6, oPtr, outCap, wPtr);
      if (!count) throw new Error("pool-mmr: core returned no order");
      const order = readOut(ex, oPtr, Uint32Array, count);
      const reply = { id: msg.id, type: msg.type, order, indices: order,
        count, select, generation: pool.generation };
      const transfer = [order.buffer];
      if (msg.wantWeights) {
        reply.weights = readOut(ex, wPtr, Float64Array, pool.n);
        transfer.push(reply.weights.buffer);
      }
      return [reply, transfer];
    }

    case "pool-clear": {
      if (hasPoolExports(ex)) ex.pool_clear();
      poolState = null;
      return [{ id: msg.id, type: msg.type, cleared: true }, []];
    }

    case "mmr": {
      if (msg.weights) { // CSR variant (app.js v306 shadow)
        const n = msg.weights.length;
        const select = Math.min(msg.select ?? n, msg.window ? Math.min(msg.window, n) : n);
        const outPtr = allocOut(ex, select * 4);
        try {
          const count = withBuffers(ex,
            [msg.weights, msg.explore, msg.owner, msg.lang, msg.topicOffsets, msg.topicIds],
            ([w, e, o, l, to, ti]) => ex.mmr_csr(w, e, o, l, to, ti, n,
              msg.window >>> 0, select, msg.exploreEvery >>> 0, outPtr));
          const order = readOut(ex, outPtr, Uint32Array, count);
          return [{ id: msg.id, type: "mmr", order, indices: order, count }, [order.buffer]];
        } finally { if (select) ex.dealloc(outPtr, select * 4); }
      }
      const n = msg.scores.length; // bitmask variant
      for (const name of ["owner", "lang", "topicLo", "topicHi", "novelty", "rand"]) {
        if (!msg[name] || msg[name].length !== n) throw new Error(`mmr: ${name} length != scores`);
      }
      const outCount = Math.min(msg.outCount ?? n, n);
      const outPtr = allocOut(ex, outCount * 4);
      try {
        const count = withBuffers(ex,
          [msg.scores, msg.owner, msg.lang, msg.topicLo, msg.topicHi, msg.novelty, msg.rand],
          ([s, o, l, tl, th, nv, rd]) => ex.mmr_window(s, o, l, tl, th, nv, rd, n,
            msg.window >>> 0, outCount, msg.exploreEvery >>> 0, outPtr));
        const order = readOut(ex, outPtr, Uint32Array, count);
        return [{ id: msg.id, type: "mmr", order, indices: order, count }, [order.buffer]];
      } finally { if (outCount) ex.dealloc(outPtr, outCount * 4); }
    }

    case "rank":
    case "search": {
      const tier = msg.tiers || msg.tier;
      const score = msg.scores || msg.score;
      if (!tier || !score || tier.length !== score.length) {
        throw new Error("rank: tier/score length mismatch");
      }
      const n = tier.length;
      const outPtr = allocOut(ex, n * 4);
      try {
        withBuffers(ex, [tier, score], ([t, s]) => {
          if (score instanceof Float64Array) ex.search_rank_f64(t, s, n, outPtr);
          else ex.search_rank(t, s, n, outPtr);
        });
        const order = readOut(ex, outPtr, Uint32Array, n);
        return [{ id: msg.id, type: msg.type, order, indices: order, count: n }, [order.buffer]];
      } finally { if (n) ex.dealloc(outPtr, n * 4); }
    }

    case "score": {
      const n = msg.base.length;
      const jitter = msg.jitter || hashStrings(ex, msg.jitterNames || [], msg.jitterPrefix);
      const exploreRand = msg.exploreRand ||
        (msg.exploreNames ? hashStrings(ex, msg.exploreNames, msg.explorePrefix)
          : new Float64Array(n));
      const wPtr = allocOut(ex, n * 8);
      const ePtr = allocOut(ex, n * 8);
      try {
        withBuffers(ex,
          [msg.base, jitter, msg.stars, msg.createdAge, msg.pushedAge,
           msg.mediaN, msg.hasMedia, msg.langPref, msg.topicPrefAvg,
           msg.authorPref, msg.seen, msg.novelty, exploreRand],
          (p) => ex.score_batch(...p, n, msg.chanToday ? 1 : 0,
            msg.personalScale ?? 1, msg.freshScale ?? 1, wPtr, ePtr));
        const weights = readOut(ex, wPtr, Float64Array, n);
        const explore = readOut(ex, ePtr, Float64Array, n);
        return [{ id: msg.id, type: "score", weights, explore },
          [weights.buffer, explore.buffer]];
      } finally {
        if (n) { ex.dealloc(wPtr, n * 8); ex.dealloc(ePtr, n * 8); }
      }
    }

    case "taste": {
      if (msg.op === "learn") {
        const maps = [msg.langMap, msg.topicMap, msg.authorMap];
        withBuffers(ex, [...maps, msg.topicIds || new Uint32Array(0)],
          ([lm, tm, am, ti]) => {
            ex.taste_learn(lm, msg.langMap.length, msg.langId ?? -1,
              tm, msg.topicMap.length, ti, (msg.topicIds || []).length,
              am, msg.authorMap.length, msg.authorId ?? -1, msg.weight);
            // copy back into the (transferred-in) arrays before freeing
            [lm, tm, am].forEach((ptr, i) => {
              if (maps[i].length) maps[i].set(new Float64Array(ex.memory.buffer, ptr, maps[i].length));
            });
          });
        return [{ id: msg.id, type: "taste", langMap: msg.langMap,
          topicMap: msg.topicMap, authorMap: msg.authorMap },
          maps.map((m) => m.buffer)];
      }
      if (msg.op === "decay" || msg.op === "trim") {
        const results = msg.maps.map((map, i) => withBuffers(ex, [map], ([ptr]) => {
          const r = msg.op === "decay"
            ? ex.taste_decay(ptr, map.length, msg.factor)
            : ex.taste_trim(ptr, map.length, msg.caps[i] >>> 0);
          if (map.length) map.set(new Float64Array(ex.memory.buffer, ptr, map.length));
          return r;
        }));
        const key = msg.op === "decay" ? "alive" : "evicted";
        return [{ id: msg.id, type: "taste", maps: msg.maps, [key]: results },
          msg.maps.map((m) => m.buffer)];
      }
      throw new Error(`taste: unknown op ${msg.op}`);
    }

    case "hash": {
      const values = hashStrings(ex, msg.strings || [], msg.prefix);
      return [{ id: msg.id, type: "hash", values }, [values.buffer]];
    }

    case "velocity": {
      const velocity = withBuffers(ex, [msg.times, msg.positions],
        ([t, p]) => ex.velocity_estimate(t, p, msg.times.length,
          msg.now ?? NaN, msg.windowMs ?? 0));
      return [{ id: msg.id, type: "velocity", velocity }, []];
    }

    case "spring": {
      if (!msg.state || msg.state.length % 5 !== 0) {
        throw new Error("spring: state length must be n*5");
      }
      const state = withBuffers(ex, [msg.state], ([ptr]) => {
        ex.spring_batch(ptr, msg.state.length / 5, msg.dt);
        return readOut(ex, ptr, Float32Array, msg.state.length);
      });
      return [{ id: msg.id, type: "spring", state }, [state.buffer]];
    }

    case "spring-curve": {
      const dt = msg.dt || 0.004;
      const steps = Math.round((msg.duration || 2) / dt);
      const outPtr = allocOut(ex, (steps + 1) * 32);
      try {
        ex.spring_curve(msg.k, msg.c, dt, steps, outPtr);
        const raw = readOut(ex, outPtr, Float64Array, (steps + 1) * 4);
        const [ax, av, bx, bv] = [0, 1, 2, 3].map((lane) => {
          const a = new Float64Array(steps + 1);
          for (let i = 0; i <= steps; i++) a[i] = raw[i * 4 + lane];
          return a;
        });
        return [{ id: msg.id, type: "spring-curve", name: msg.name, dt, ax, av, bx, bv },
          [ax.buffer, av.buffer, bx.buffer, bv.buffer]];
      } finally { ex.dealloc(outPtr, (steps + 1) * 32); }
    }

    default:
      throw new Error(`unknown type ${msg.type}`);
  }
}

let chain = Promise.resolve();
self.onmessage = (e) => {
  const msg = e.data || {};
  chain = chain.then(async () => {
    try {
      const [reply, transfer] = await handle(msg);
      self.postMessage(reply, transfer);
    } catch (err) {
      self.postMessage({ id: msg.id, error: String((err && err.message) || err) });
    }
  });
};

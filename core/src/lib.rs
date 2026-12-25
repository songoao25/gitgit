//! gitgit core — bare C ABI, zero dependencies.
//!
//! Exports: `alloc`, `dealloc`, `mmr_window`, `mmr_csr`, `search_rank`,
//! `score_batch`, taste/hash/velocity/spring helpers, the resident pool
//! (`pool_load` once + taste/seen/seed deltas + `pool_score`/`pool_mmr`),
//! plus the wasm linear `memory`. All pointers are byte offsets into
//! memory; the caller owns every transient buffer and must pair
//! alloc/dealloc with equal sizes. The resident pool is the one exception:
//! `pool_load` copies the static SoA lanes in once and owns them until the
//! next load or `pool_clear`, so per-job calls pass only small deltas
//! (taste map entries, seen indices, seed prefixes, scalars) instead of
//! re-encoding and re-copying every lane on every job.
//!
//! Semantics mirror site/app.js `orderLocal`/`scoreLocalItems` (MMR and
//! scoring) and `springAnimate` (semi-implicit Euler, 4ms substeps). The
//! legacy per-job exports keep their exact semantics for the JS fallback
//! path and for callers that have not adopted the resident pool.

use std::alloc::{alloc as sys_alloc, dealloc as sys_dealloc, Layout};
use std::slice;

/// Allocate `size` bytes, 8-byte aligned. Returns null on failure.
/// size 0 returns a non-null dangling pointer (safe to dealloc with size 0).
#[no_mangle]
pub extern "C" fn alloc(size: u32) -> *mut u8 {
    if size == 0 {
        return 8 as *mut u8;
    }
    match Layout::from_size_align(size as usize, 8) {
        Ok(layout) => unsafe { sys_alloc(layout) },
        Err(_) => std::ptr::null_mut(),
    }
}

/// Free a pointer from `alloc` with the same `size`.
#[no_mangle]
pub extern "C" fn dealloc(ptr: *mut u8, size: u32) {
    if size == 0 || ptr.is_null() {
        return;
    }
    if let Ok(layout) = Layout::from_size_align(size as usize, 8) {
        unsafe { sys_dealloc(ptr, layout) }
    }
}

#[inline]
fn finite_or_neg_inf(x: f32) -> f32 {
    if x.is_finite() { x } else { f32::NEG_INFINITY }
}

/// MMR re-ranking, aligned with app.js `orderLocal`:
///
/// - Input arrays are parallel, length `n`, expected pre-sorted by score desc
///   (ties and the explore gate assume pool order = score order, as in JS).
/// - `owner` / `lang`: interned ids; 0 means "none" (never blocks/penalises,
///   matching JS truthiness checks on missing owner/language).
/// - `topic_lo` / `topic_hi`: 64-bit topic bitmask; overlap = popcount(AND).
/// - `novelty`, `rand`: per-item f32 in [0,1] (JS computes novelty from
///   topicPref and rand from hashRand(seed:explore:name); caller precomputes).
/// - `window`: candidates scanned per slot, taken from the head of the
///   remaining pool. 0 or >= n = full scan = exact JS semantics O(n^2).
///   A small window (e.g. 64) makes it O(out_count * window); quality impact
///   is bounded because the pool is score-sorted and penalties are <= 1,
///   so a candidate beyond the window can only win via explore boost.
/// - `out_count`: max indices to emit (clamped to n). `explore_every`:
///   every Nth slot (pos % N == N-1) boosts candidates with
///   score >= top_remaining * 0.55 by `1 + novelty * 0.9 * rand`;
///   0 or 1 disables exploration (JS minimum is 3).
/// - Rules per slot: same owner as previous pick is skipped (if every
///   scanned candidate is skipped, the pool head is taken — same fallback
///   as JS `bestIdx = 0`); each of the last 3 picks sharing the language
///   multiplies 0.86; topic overlap with each of the last 3 multiplies
///   max(0.7, 1 - overlap * 0.08). Strict `>` keeps the earliest on ties.
///
/// Writes chosen indices to `out` (capacity >= min(out_count, n)),
/// returns how many were written. Null pointers with n > 0 return 0.
#[no_mangle]
pub extern "C" fn mmr_window(
    scores: *const f32,
    owner: *const u32,
    lang: *const u32,
    topic_lo: *const u32,
    topic_hi: *const u32,
    novelty: *const f32,
    rand: *const f32,
    n: u32,
    window: u32,
    out_count: u32,
    explore_every: u32,
    out: *mut u32,
) -> u32 {
    let n = n as usize;
    if n == 0 || out_count == 0 {
        return 0;
    }
    if scores.is_null()
        || owner.is_null()
        || lang.is_null()
        || topic_lo.is_null()
        || topic_hi.is_null()
        || novelty.is_null()
        || rand.is_null()
        || out.is_null()
    {
        return 0;
    }
    let scores = unsafe { slice::from_raw_parts(scores, n) };
    let owner = unsafe { slice::from_raw_parts(owner, n) };
    let lang = unsafe { slice::from_raw_parts(lang, n) };
    let topic_lo = unsafe { slice::from_raw_parts(topic_lo, n) };
    let topic_hi = unsafe { slice::from_raw_parts(topic_hi, n) };
    let novelty = unsafe { slice::from_raw_parts(novelty, n) };
    let rand = unsafe { slice::from_raw_parts(rand, n) };
    let out = unsafe { slice::from_raw_parts_mut(out, n) };

    let want = (out_count as usize).min(n);
    let window = if window == 0 { n } else { (window as usize).min(n) };

    // Doubly-linked list over pool order: O(window) scan, O(1) removal,
    // tie order identical to JS array splice.
    let mut next: Vec<i32> = (0..n).map(|i| if i + 1 < n { (i + 1) as i32 } else { -1 }).collect();
    let mut prev: Vec<i32> = (0..n).map(|i| i as i32 - 1).collect();
    let mut head: i32 = 0;

    let mut picked = 0usize;
    while picked < want && head >= 0 {
        let pos = picked;
        let explore = explore_every >= 2 && pos % (explore_every as usize) == (explore_every as usize) - 1;

        // topW = best remaining score inside the window (JS: pool[0].w,
        // valid because the pool stays score-sorted; max is the robust form).
        let mut top_w = f32::NEG_INFINITY;
        if explore {
            let mut cur = head;
            let mut scanned = 0usize;
            while cur >= 0 && scanned < window {
                let s = finite_or_neg_inf(scores[cur as usize]);
                if s > top_w {
                    top_w = s;
                }
                cur = next[cur as usize];
                scanned += 1;
            }
            if !top_w.is_finite() {
                top_w = 1.0; // JS: pool[0].w || 1
            }
        }

        let prev_pick: i32 = if pos > 0 { out[pos - 1] as i32 } else { -1 };
        let mut best: i32 = -1;
        let mut best_val = f32::NEG_INFINITY;
        let mut cur = head;
        let mut scanned = 0usize;
        while cur >= 0 && scanned < window {
            let i = cur as usize;
            cur = next[i];
            scanned += 1;
            if prev_pick >= 0 && owner[i] != 0 && owner[i] == owner[prev_pick as usize] {
                continue; // no same author adjacent
            }
            let mut penalty = 1.0f32;
            let recent_from = pos.saturating_sub(3);
            for r in recent_from..pos {
                let j = out[r] as usize;
                if lang[i] != 0 && lang[i] == lang[j] {
                    penalty *= 0.86;
                }
                let overlap = (topic_lo[i] & topic_lo[j]).count_ones()
                    + (topic_hi[i] & topic_hi[j]).count_ones();
                if overlap > 0 {
                    penalty *= (1.0 - overlap as f32 * 0.08).max(0.7);
                }
            }
            let mut val = finite_or_neg_inf(scores[i]) * penalty;
            if explore && scores[i] >= top_w * 0.55 {
                let nov = if novelty[i].is_finite() { novelty[i] } else { 0.5 };
                let rnd = if rand[i].is_finite() { rand[i] } else { 0.0 };
                val *= 1.0 + nov * 0.9 * rnd;
            }
            if val > best_val {
                best_val = val;
                best = i as i32;
            }
        }
        if best < 0 {
            best = head; // all scanned blocked by owner rule: JS bestIdx=0
        }
        // unlink best
        let b = best as usize;
        let (p, nx) = (prev[b], next[b]);
        if p >= 0 {
            next[p as usize] = nx;
        } else {
            head = nx;
        }
        if nx >= 0 {
            prev[nx as usize] = p;
        }
        out[picked] = best as u32;
        picked += 1;
    }
    picked as u32
}

/// Stable ranking by (tier desc, score desc); equal keys keep input order.
/// Writes n indices to `out`. Non-finite scores sort last within their tier.
/// Iterative merge sort: O(n log n), one scratch buffer.
#[no_mangle]
pub extern "C" fn search_rank(tier: *const i32, score: *const f32, n: u32, out: *mut u32) {
    let n = n as usize;
    if n == 0 || tier.is_null() || score.is_null() || out.is_null() {
        return;
    }
    let tier = unsafe { slice::from_raw_parts(tier, n) };
    let score = unsafe { slice::from_raw_parts(score, n) };
    let out = unsafe { slice::from_raw_parts_mut(out, n) };
    for (i, slot) in out.iter_mut().enumerate() {
        *slot = i as u32;
    }
    if n < 2 {
        return;
    }
    // a strictly before b?
    let before = |a: u32, b: u32| -> bool {
        let (a, b) = (a as usize, b as usize);
        if tier[a] != tier[b] {
            return tier[a] > tier[b];
        }
        finite_or_neg_inf(score[a]) > finite_or_neg_inf(score[b])
    };
    let mut scratch: Vec<u32> = vec![0; n];
    let mut width = 1usize;
    while width < n {
        let mut lo = 0usize;
        while lo < n {
            let mid = (lo + width).min(n);
            let hi = (lo + 2 * width).min(n);
            let (mut i, mut j, mut k) = (lo, mid, lo);
            while i < mid && j < hi {
                if before(out[j], out[i]) {
                    scratch[k] = out[j];
                    j += 1;
                } else {
                    scratch[k] = out[i]; // left wins ties: stable
                    i += 1;
                }
                k += 1;
            }
            while i < mid {
                scratch[k] = out[i];
                i += 1;
                k += 1;
            }
            while j < hi {
                scratch[k] = out[j];
                j += 1;
                k += 1;
            }
            lo += 2 * width;
        }
        out.copy_from_slice(&scratch);
        width *= 2;
    }
}

/// Batch springs, in place. `state` holds n bodies x 5 f32:
/// [x, v, target, k, c]. Semi-implicit Euler with 4ms substeps, exactly
/// like app.js springAnimate: steps = max(1, round(dt/0.004)), h = dt/steps,
/// a = -k*(x-target) - c*v; v += a*h; x += v*h.
/// dt is clamped to [0, 0.25]s as a stability guard (JS callers already cap
/// frame dt at 0.032); non-finite dt or bodies are left untouched per-body.
#[no_mangle]
pub extern "C" fn spring_batch(state: *mut f32, n: u32, dt: f32) {
    let n = n as usize;
    if n == 0 || state.is_null() || !dt.is_finite() || dt <= 0.0 {
        return;
    }
    let dt = dt.min(0.25);
    let steps = ((dt / 0.004).round() as u32).max(1);
    let h = dt / steps as f32;
    let state = unsafe { slice::from_raw_parts_mut(state, n * 5) };
    for body in state.chunks_exact_mut(5) {
        let (mut x, mut v, target, k, c) = (body[0], body[1], body[2], body[3], body[4]);
        if !x.is_finite() || !v.is_finite() || !target.is_finite() || !k.is_finite() || !c.is_finite() {
            continue;
        }
        for _ in 0..steps {
            let a = -k * (x - target) - c * v;
            v += a * h;
            x += v * h;
        }
        body[0] = x;
        body[1] = v;
    }
}

/// Shared CSR MMR core for `mmr_csr` (preselect window) and the resident
/// pool (sliding window, app.js `orderLocal` semantics). `sorted` holds
/// pool indices in score order and is the candidate sequence; all lanes
/// are indexed by pool index. `window` caps how many head-of-remaining
/// candidates compete per slot (0 = all remaining); a preselect caller
/// instead truncates `sorted` and passes window 0. Owner equality is
/// unconditional (a shared missing-owner id blocks adjacency, matching JS
/// `undefined === undefined`); lang 0 = none. Writes up to `select` pool
/// indices to `out`, returns how many.
/// Reusable MMR scratch (linked list + recent-topic marks). The resident
/// pool keeps one across jobs so pool_mmr allocates nothing per job;
/// legacy mmr_csr passes a fresh one.
#[derive(Default)]
struct MmrScratch {
    next: Vec<i32>,
    prev: Vec<i32>,
    mark: Vec<u8>,
    touched: Vec<u32>,
}

#[allow(clippy::too_many_arguments)]
fn mmr_pick(
    weights: &[f64],
    explore: &[f64],
    owner: &[u32],
    lang: &[u32],
    topic_offsets: &[u32],
    topic_ids: &[u32],
    sorted: &[u32],
    window: usize,
    select: usize,
    explore_every: u32,
    out: &mut [u32],
    scratch: &mut MmrScratch,
) -> usize {
    let m = sorted.len();
    let want = select.min(m).min(out.len());
    if want == 0 {
        return 0;
    }
    let topics_of = |i: usize| -> &[u32] {
        if i + 1 >= topic_offsets.len() {
            return &[];
        }
        let (a, b) = (topic_offsets[i] as usize, topic_offsets[i + 1] as usize);
        if a <= b && b <= topic_ids.len() { &topic_ids[a..b] } else { &[] }
    };
    // Doubly-linked list over candidate positions: O(window) scan per
    // slot, O(1) removal, tie order identical to JS array splice.
    let MmrScratch { next, prev, mark, touched } = scratch;
    next.clear();
    next.extend((0..m).map(|i| if i + 1 < m { (i + 1) as i32 } else { -1 }));
    prev.clear();
    prev.extend((0..m).map(|i| i as i32 - 1));
    // Recent-topic marks: mark[t] bit r set iff recent pick r has topic
    // t, so a candidate's per-pick overlaps cost one lookup per own
    // topic instead of a nested set intersection per recent pick.
    // Falls back to nested scans when topic ids are too sparse to index.
    let vocab = topic_ids.iter().max().map_or(0, |&t| t as usize + 1);
    let use_marks = vocab > 0 && vocab <= 65_536;
    if use_marks && mark.len() < vocab {
        mark.resize(vocab, 0);
    }
    let mut head: i32 = 0;
    let mut picked = 0usize;
    while picked < want && head >= 0 {
        let pos = picked;
        let explore_slot = explore_every >= 2
            && pos % (explore_every as usize) == (explore_every as usize) - 1;
        // JS: topW = pool[0].w || 1 (0 and NaN both fall back to 1).
        let head_w = weights[sorted[head as usize] as usize];
        let top_w = if head_w == 0.0 || head_w.is_nan() { 1.0 } else { head_w };
        let prev_pick: i32 = if pos > 0 { out[pos - 1] as i32 } else { -1 };
        let recent_from = pos.saturating_sub(3);
        if use_marks {
            touched.clear();
            for (slot, r) in (recent_from..pos).enumerate() {
                for &t in topics_of(out[r] as usize) {
                    if mark[t as usize] == 0 {
                        touched.push(t);
                    }
                    mark[t as usize] |= 1 << slot;
                }
            }
        }
        let mut best_pos: i32 = -1;
        let mut best_val = f64::NEG_INFINITY;
        let mut cur = head;
        let mut scanned = 0usize;
        while cur >= 0 && (window == 0 || scanned < window) {
            let p = cur as usize;
            cur = next[p];
            scanned += 1;
            let i = sorted[p] as usize;
            if prev_pick >= 0 && owner[i] == owner[prev_pick as usize] {
                continue; // no same author adjacent
            }
            // Per-recent-pick topic overlaps (integers first, then the
            // penalty multiplications in the original per-pick order).
            let mut overlaps = [0u32; 3];
            if use_marks {
                for &t in topics_of(i) {
                    let bits = mark[t as usize];
                    if bits != 0 {
                        overlaps[0] += (bits & 1) as u32;
                        overlaps[1] += ((bits >> 1) & 1) as u32;
                        overlaps[2] += ((bits >> 2) & 1) as u32;
                    }
                }
            } else {
                for (slot, r) in (recent_from..pos).enumerate() {
                    let (a, b) = (topics_of(i), topics_of(out[r] as usize));
                    if !a.is_empty() && !b.is_empty() {
                        overlaps[slot] =
                            a.iter().filter(|t| b.contains(t)).count() as u32;
                    }
                }
            }
            let mut penalty = 1.0f64;
            for (slot, r) in (recent_from..pos).enumerate() {
                let j = out[r] as usize;
                if lang[i] != 0 && lang[i] == lang[j] {
                    penalty *= 0.86;
                }
                if overlaps[slot] > 0 {
                    penalty *= (1.0 - overlaps[slot] as f64 * 0.08).max(0.7);
                }
            }
            let mut val = weights[i] * penalty;
            if explore_slot && weights[i] >= top_w * 0.55 {
                val *= explore[i];
            }
            if val > best_val {
                best_val = val;
                best_pos = p as i32;
            }
        }
        if use_marks {
            for &t in touched.iter() {
                mark[t as usize] = 0;
            }
        }
        if best_pos < 0 {
            best_pos = head; // all scanned blocked by owner rule: JS bestIdx=0
        }
        let b = best_pos as usize;
        let (p, nx) = (prev[b], next[b]);
        if p >= 0 { next[p as usize] = nx; } else { head = nx; }
        if nx >= 0 { prev[nx as usize] = p; }
        out[picked] = sorted[b];
        picked += 1;
    }
    picked
}

/// MMR over CSR topic lists with f64 weights — exact app.js v306 semantics:
/// only the first `window` pool entries compete (0 = all), `select` slots
/// are filled, explore factor is precomputed per item
/// (1 + novelty*0.9*hashRand) and applied on explore slots to candidates
/// with w >= head_w * 0.55. Owner equality is unconditional (caller encodes
/// missing owner as one shared id, preserving JS undefined===undefined);
/// lang 0 = none. Topic overlap counts shared ids in the CSR slices
/// (each slice is a set). Returns indices written to `out`.
#[no_mangle]
pub extern "C" fn mmr_csr(
    weights: *const f64,
    explore: *const f64,
    owner: *const u32,
    lang: *const u32,
    topic_offsets: *const u32,
    topic_ids: *const u32,
    n: u32,
    window: u32,
    select: u32,
    explore_every: u32,
    out: *mut u32,
) -> u32 {
    let n = n as usize;
    if n == 0 || select == 0 {
        return 0;
    }
    if weights.is_null() || explore.is_null() || owner.is_null() || lang.is_null()
        || topic_offsets.is_null() || out.is_null()
    {
        return 0;
    }
    let weights = unsafe { slice::from_raw_parts(weights, n) };
    let explore = unsafe { slice::from_raw_parts(explore, n) };
    let owner = unsafe { slice::from_raw_parts(owner, n) };
    let lang = unsafe { slice::from_raw_parts(lang, n) };
    let offsets = unsafe { slice::from_raw_parts(topic_offsets, n + 1) };
    let total_topics = offsets[n] as usize;
    if total_topics > 0 && topic_ids.is_null() {
        return 0;
    }
    let topic_ids: &[u32] = if total_topics == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(topic_ids, total_topics) }
    };
    // Preselect window: only the first `win` entries compete, tail keeps
    // score order in the caller. Identity candidate sequence.
    let win = if window == 0 { n } else { (window as usize).min(n) };
    let want = (select as usize).min(win);
    let out = unsafe { slice::from_raw_parts_mut(out, want) };
    let sorted: Vec<u32> = (0..win as u32).collect();
    mmr_pick(weights, explore, owner, lang, offsets, topic_ids,
        &sorted, 0, want, explore_every, out, &mut MmrScratch::default()) as u32
}

/// f64 twin of `search_rank` (stable, tier desc then score desc).
#[no_mangle]
pub extern "C" fn search_rank_f64(tier: *const i32, score: *const f64, n: u32, out: *mut u32) {
    let n = n as usize;
    if n == 0 || tier.is_null() || score.is_null() || out.is_null() {
        return;
    }
    let tier = unsafe { slice::from_raw_parts(tier, n) };
    let score = unsafe { slice::from_raw_parts(score, n) };
    let out = unsafe { slice::from_raw_parts_mut(out, n) };
    for (i, slot) in out.iter_mut().enumerate() {
        *slot = i as u32;
    }
    if n < 2 {
        return;
    }
    let key = |i: u32| -> f64 {
        let s = score[i as usize];
        if s.is_finite() { s } else { f64::NEG_INFINITY }
    };
    let mut scratch: Vec<u32> = vec![0; n];
    let mut width = 1usize;
    while width < n {
        let mut lo = 0usize;
        while lo < n {
            let mid = (lo + width).min(n);
            let hi = (lo + 2 * width).min(n);
            let (mut i, mut j, mut k) = (lo, mid, lo);
            while i < mid && j < hi {
                let (a, b) = (out[i], out[j]);
                let b_first = tier[b as usize] > tier[a as usize]
                    || (tier[b as usize] == tier[a as usize] && key(b) > key(a));
                if b_first {
                    scratch[k] = b;
                    j += 1;
                } else {
                    scratch[k] = a;
                    i += 1;
                }
                k += 1;
            }
            while i < mid { scratch[k] = out[i]; i += 1; k += 1; }
            while j < hi { scratch[k] = out[j]; j += 1; k += 1; }
            lo += 2 * width;
        }
        out.copy_from_slice(&scratch);
        width *= 2;
    }
}

/// Exact app.js hashNum over UTF-16 code units (JS iterates code points
/// but reads charCodeAt(0), i.e. the first unit of each point; for the
/// ASCII names/seeds/topics gitgit hashes this is identical either way).
/// Caller passes the string as u16 units.
const HASH_SEED: u32 = 2166136261;

/// Fold units into a running hashNum state (no finalisation). Lets the
/// resident pool pre-fold a seed prefix once per job and then hash each
/// resident name without materialising `prefix + name` strings.
#[inline]
fn hash_fold(mut h: u32, units: &[u16]) -> u32 {
    for &c in units {
        h ^= c as u32;
        h = h.wrapping_mul(16777619);
    }
    h
}

#[inline]
fn hash_finalize(mut h: u32) -> u32 {
    h ^= h >> 13;
    h = h.wrapping_mul(2246822519);
    h ^= h >> 16;
    h
}

#[inline]
fn hash_rand_from_state(h: u32) -> f64 {
    (hash_finalize(h) % 10000) as f64 / 10000.0
}

#[no_mangle]
pub extern "C" fn hash_num(units: *const u16, len: u32) -> u32 {
    if len == 0 || units.is_null() {
        return hash_finalize(HASH_SEED);
    }
    let units = unsafe { slice::from_raw_parts(units, len as usize) };
    hash_finalize(hash_fold(HASH_SEED, units))
}

/// hashRand = (hashNum % 10000) / 10000, in [0, 1).
#[no_mangle]
pub extern "C" fn hash_rand(units: *const u16, len: u32) -> f64 {
    (hash_num(units, len) % 10000) as f64 / 10000.0
}

/// Batch hash_rand over CSR-packed strings: offsets[count+1] into units.
#[no_mangle]
pub extern "C" fn hash_rand_batch(
    offsets: *const u32,
    units: *const u16,
    count: u32,
    out: *mut f64,
) {
    let count = count as usize;
    if count == 0 || offsets.is_null() || out.is_null() {
        return;
    }
    let offsets = unsafe { slice::from_raw_parts(offsets, count + 1) };
    let out = unsafe { slice::from_raw_parts_mut(out, count) };
    for i in 0..count {
        let (a, b) = (offsets[i], offsets[i + 1]);
        out[i] = if b > a && !units.is_null() {
            hash_rand(unsafe { units.add(a as usize) }, b - a)
        } else {
            hash_rand(std::ptr::null(), 0)
        };
    }
}

/// One item's weight + explore factor, exact app.js `scoreLocalItems`
/// operation order. NaN marks "absent" where JS branches (see
/// `score_batch`). Shared by `score_batch` and the resident pool so the
/// two lanes cannot drift.
#[allow(clippy::too_many_arguments)]
#[inline]
fn score_one(
    base: f64,
    jitter: f64,
    stars: f64,
    created_age_days: f64,
    pushed_age_days: f64,
    media_n: u32,
    has_media: u32,
    lang_pref: f64,
    topic_pref_avg: f64,
    author_pref: f64,
    seen: u32,
    novelty: f64,
    explore_rand: f64,
    chan_today: u32,
    personal_scale: f64,
    fresh_scale: f64,
) -> (f64, f64) {
    let mut w = base * (0.82 + 0.36 * jitter);
    if chan_today != 0 && created_age_days.is_finite() {
        let age = created_age_days.max(1.0);
        let s = if stars.is_finite() { stars } else { 0.0 };
        w += ((s / age + 1.0).log10() * 18.0).min(40.0);
    }
    if pushed_age_days.is_finite() {
        let age_d = pushed_age_days.max(0.0);
        w *= 1.0 + 0.12 * fresh_scale * 0.5f64.powf(age_d / 14.0);
    }
    if media_n >= 2 {
        w *= 1.06;
    } else if media_n == 1 || has_media != 0 {
        w *= 1.03;
    } else {
        w *= 0.94;
    }
    if lang_pref.is_finite() {
        w *= (1.0 + lang_pref * 0.06 * personal_scale).clamp(0.4, 1.5);
    }
    if topic_pref_avg.is_finite() {
        w *= (1.0 + topic_pref_avg * 0.07 * personal_scale).clamp(0.5, 1.45);
    }
    if author_pref.is_finite() {
        w *= (1.0 + author_pref * 0.05 * personal_scale).clamp(0.5, 1.4);
    }
    if seen != 0 {
        w *= 0.35;
    }
    let nov = if novelty.is_finite() { novelty } else { 0.5 };
    let rnd = if explore_rand.is_finite() { explore_rand } else { 0.0 };
    (w, 1.0 + nov * 0.9 * rnd)
}

/// Feed scoring, exact app.js orderLocal weight computation.
/// Parallel f64 arrays length n; NaN marks "absent" where JS branches:
/// - base: it.score || it.rank_score || 50 (caller applies || semantics)
/// - jitter: hashRand(`${seed}:${chan}:${full_name}`)
/// - stars, created_age_days: today-channel bonus, NaN age = no created_at
/// - pushed_age_days: NaN = no pushed_at/updated_at
/// - media_n, has_media (u32): media_list length / media presence
/// - lang_pref / topic_pref_avg / author_pref: NaN = no language /
///   no topics / no owner (JS skips the factor entirely)
/// - seen (u32): 1 => w *= 0.35
/// - novelty + explore_rand + out_explore (nullable): explore factor
///   1 + novelty*0.9*explore_rand, written only if out_explore non-null
/// chan_today: 1 for the "today" channel. Writes weights to out_w.
#[no_mangle]
pub extern "C" fn score_batch(
    base: *const f64,
    jitter: *const f64,
    stars: *const f64,
    created_age_days: *const f64,
    pushed_age_days: *const f64,
    media_n: *const u32,
    has_media: *const u32,
    lang_pref: *const f64,
    topic_pref_avg: *const f64,
    author_pref: *const f64,
    seen: *const u32,
    novelty: *const f64,
    explore_rand: *const f64,
    n: u32,
    chan_today: u32,
    personal_scale: f64,
    fresh_scale: f64,
    out_w: *mut f64,
    out_explore: *mut f64,
) {
    let n = n as usize;
    if n == 0 || base.is_null() || jitter.is_null() || out_w.is_null() {
        return;
    }
    let get = |p: *const f64| -> &[f64] {
        if p.is_null() { &[] } else { unsafe { slice::from_raw_parts(p, n) } }
    };
    let get_u = |p: *const u32| -> &[u32] {
        if p.is_null() { &[] } else { unsafe { slice::from_raw_parts(p, n) } }
    };
    let (base, jitter, stars, created, pushed) =
        (get(base), get(jitter), get(stars), get(created_age_days), get(pushed_age_days));
    let (media_n, has_media, seen) = (get_u(media_n), get_u(has_media), get_u(seen));
    let (lang_pref, topic_pref, author_pref) = (get(lang_pref), get(topic_pref_avg), get(author_pref));
    let (novelty, explore_rand) = (get(novelty), get(explore_rand));
    let out_w = unsafe { slice::from_raw_parts_mut(out_w, n) };
    let out_explore: &mut [f64] = if out_explore.is_null() {
        &mut []
    } else {
        unsafe { slice::from_raw_parts_mut(out_explore, n) }
    };
    let at = |s: &[f64], i: usize| -> f64 { if s.is_empty() { f64::NAN } else { s[i] } };
    let at_u = |s: &[u32], i: usize| -> u32 { if s.is_empty() { 0 } else { s[i] } };

    for i in 0..n {
        let (w, explore) = score_one(
            base[i], jitter[i], at(stars, i), at(created, i), at(pushed, i),
            at_u(media_n, i), at_u(has_media, i), at(lang_pref, i),
            at(topic_pref, i), at(author_pref, i), at_u(seen, i),
            at(novelty, i), at(explore_rand, i),
            chan_today, personal_scale, fresh_scale,
        );
        out_w[i] = w;
        if !out_explore.is_empty() {
            out_explore[i] = explore;
        }
    }
}

#[inline]
fn clamp_taste(v: f64) -> f64 {
    v.clamp(-5.0, 8.0)
}

/// learnTaste over id-indexed maps (JS shell owns the string->id
/// dictionaries and persistence; maps are dense f64 arrays, 0 = absent).
/// lang_id / author_id < 0 = absent. topic_ids: up to 6 (JS slices).
/// lang += weight, topics += weight*0.7, author += weight*0.8,
/// each clamped to [-5, 8]. Out-of-range ids are ignored, never trap.
#[no_mangle]
pub extern "C" fn taste_learn(
    lang_map: *mut f64,
    lang_map_len: u32,
    lang_id: i32,
    topic_map: *mut f64,
    topic_map_len: u32,
    topic_ids: *const u32,
    topic_count: u32,
    author_map: *mut f64,
    author_map_len: u32,
    author_id: i32,
    weight: f64,
) {
    if !weight.is_finite() || weight == 0.0 {
        return;
    }
    let bump = |map: *mut f64, len: u32, id: i64, delta: f64| {
        if map.is_null() || id < 0 || id >= len as i64 {
            return;
        }
        let slot = unsafe { &mut *map.add(id as usize) };
        let cur = if slot.is_finite() { *slot } else { 0.0 };
        *slot = clamp_taste(cur + delta);
    };
    bump(lang_map, lang_map_len, lang_id as i64, weight);
    if !topic_ids.is_null() {
        let ids = unsafe { slice::from_raw_parts(topic_ids, (topic_count as usize).min(6)) };
        for &id in ids {
            bump(topic_map, topic_map_len, id as i64, weight * 0.7);
        }
    }
    bump(author_map, author_map_len, author_id as i64, weight * 0.8);
}

/// Taste decay (v296): values *= factor; |v| < 0.05 becomes 0 (absent).
/// Returns the number of surviving non-zero entries.
#[no_mangle]
pub extern "C" fn taste_decay(values: *mut f64, n: u32, factor: f64) -> u32 {
    if n == 0 || values.is_null() || !factor.is_finite() {
        return 0;
    }
    let values = unsafe { slice::from_raw_parts_mut(values, n as usize) };
    let mut alive = 0u32;
    for v in values.iter_mut() {
        *v = if v.is_finite() { *v * factor } else { 0.0 };
        if v.abs() < 0.05 {
            *v = 0.0;
        } else {
            alive += 1;
        }
    }
    alive
}

/// trimTasteMap: if non-zero entries exceed cap, zero the smallest-|v|
/// ones (stable by index on ties, matching JS stable sort over key order
/// when ids are assigned in insertion order). Returns evicted count.
#[no_mangle]
pub extern "C" fn taste_trim(values: *mut f64, n: u32, cap: u32) -> u32 {
    let n = n as usize;
    if n == 0 || values.is_null() {
        return 0;
    }
    let values = unsafe { slice::from_raw_parts_mut(values, n) };
    let mut alive: Vec<u32> = (0..n as u32)
        .filter(|&i| values[i as usize].is_finite() && values[i as usize] != 0.0)
        .collect();
    if alive.len() <= cap as usize {
        return 0;
    }
    alive.sort_by(|&a, &b| {
        values[a as usize]
            .abs()
            .partial_cmp(&values[b as usize].abs())
            .unwrap_or(std::cmp::Ordering::Equal)
            .then(a.cmp(&b))
    });
    let evict = alive.len() - cap as usize;
    for &i in &alive[..evict] {
        values[i as usize] = 0.0;
    }
    evict as u32
}

/// Gesture velocity, exact GestureArbiter.velocity: px/s from first to
/// last sample, 0 if fewer than 2 samples or the last sample is stale
/// (>80ms before now_ms — held-still release is not a fling).
/// window_ms > 0 restricts the first sample to the trailing window
/// (earliest sample with t >= last_t - window_ms); 0 = JS behaviour.
/// times in ms, positions in px, both length n, times ascending.
#[no_mangle]
pub extern "C" fn velocity_estimate(
    times: *const f64,
    positions: *const f64,
    n: u32,
    now_ms: f64,
    window_ms: f64,
) -> f64 {
    let n = n as usize;
    if n < 2 || times.is_null() || positions.is_null() {
        return 0.0;
    }
    let times = unsafe { slice::from_raw_parts(times, n) };
    let positions = unsafe { slice::from_raw_parts(positions, n) };
    let last = n - 1;
    if !times[last].is_finite() || !positions[last].is_finite() {
        return 0.0;
    }
    if now_ms.is_finite() && now_ms - times[last] > 80.0 {
        return 0.0;
    }
    let mut first = 0usize;
    if window_ms > 0.0 && window_ms.is_finite() {
        let cutoff = times[last] - window_ms;
        while first < last && times[first] < cutoff {
            first += 1;
        }
    }
    if first == last || !times[first].is_finite() || !positions[first].is_finite() {
        return 0.0;
    }
    (positions[last] - positions[first]) / (times[last] - times[first]).max(1.0) * 1000.0
}

/// Unit spring response curves for synchronous Hermite sampling on the
/// main thread (per-frame worker round-trips lose to postMessage latency;
/// the worker pre-integrates once at idle). Writes (steps+1)*4 f64:
/// interleaved [ax, av, bx, bv] where A: x0=1,v0=0 and B: x0=0,v0=1,
/// target 0, semi-implicit Euler with step dt (use dt=0.004 to match the
/// JS integrator's substep exactly at sample points). Linearity gives
/// x(t) = to + (from-to)*ax + v0*bx.
#[no_mangle]
pub extern "C" fn spring_curve(k: f64, c: f64, dt: f64, steps: u32, out: *mut f64) {
    if out.is_null() || !k.is_finite() || !c.is_finite() || !dt.is_finite() || dt <= 0.0 {
        return;
    }
    let steps = steps.min(100_000) as usize;
    let out = unsafe { slice::from_raw_parts_mut(out, (steps + 1) * 4) };
    let (mut ax, mut av) = (1.0f64, 0.0f64);
    let (mut bx, mut bv) = (0.0f64, 1.0f64);
    for i in 0..=steps {
        out[i * 4] = ax;
        out[i * 4 + 1] = av;
        out[i * 4 + 2] = bx;
        out[i * 4 + 3] = bv;
        av += (-k * ax - c * av) * dt;
        ax += av * dt;
        bv += (-k * bx - c * bv) * dt;
        bx += bv * dt;
    }
}

/* ---------------- resident pool (SoA, load once + deltas) ----------------
 *
 * The encode tax this removes: every legacy job re-encoded all lanes in
 * JS (dictionaries, topic masks/CSR, per-name hashes, taste lookups),
 * allocated wasm buffers, copied ~13 lanes in, and freed them. Here the
 * static lanes cross once in `pool_load` and stay resident as
 * struct-of-arrays; a job then sends only what actually changed:
 * taste map entries (`pool_taste_set`/`pool_taste_delta`), seen indices
 * (`pool_seen_delta`), and the seed prefixes + scalars passed to
 * `pool_score`/`pool_mmr` (jitter/explore hashes are recomputed inside
 * from the resident names, prefix state folded once per job).
 *
 * Lane semantics (caller encodes once, JS shell owns string->id dicts):
 * - base: score || rank_score || 50 (caller applies || semantics)
 * - stars / created_ms / pushed_ms: epoch ms, NaN = absent; ages are
 *   derived per job from now_ms, so a resident pool never goes stale
 * - media_n / has_media: as in score_batch
 * - owner: 0 = missing. For scoring that skips author taste; for MMR it
 *   is one shared id, so two missing owners block adjacency exactly like
 *   JS undefined === undefined (the exact lane; mmr_window's 0=never-
 *   blocks is the bounded bitmask-lane delta)
 * - lang: 0 = none (no taste factor, no MMR language penalty)
 * - topics: CSR ids, each slice a deduped set (JS topicSet); topic taste
 *   average and novelty are derived from the resident topic map per job
 * - names: CSR UTF-16 units, one unit per code point (charCodeAt(0)
 *   semantics, as hash_num); full_name, used for jitter/explore hashes
 * - seen: 0/1 flags, delta-updated by pool index
 * Taste maps are dense f64 arrays indexed by lang/topic/owner id
 * (slot 0 unused for lang/owner); absent entries read as 0, matching
 * JS `pref[key] || 0`. Non-finite map values are sanitised to 0 on the
 * way in. A failed load (bad offsets, oversize) leaves the previous
 * pool untouched and returns 0.
 */

struct Pool {
    generation: u32,
    base: Vec<f64>,
    stars: Vec<f64>,
    created_ms: Vec<f64>,
    pushed_ms: Vec<f64>,
    media_n: Vec<u32>,
    has_media: Vec<u32>,
    owner: Vec<u32>,
    lang: Vec<u32>,
    topic_offsets: Vec<u32>,
    topic_ids: Vec<u32>,
    name_offsets: Vec<u32>,
    name_units: Vec<u16>,
    seen: Vec<u32>,
    lang_map: Vec<f64>,
    topic_map: Vec<f64>,
    author_map: Vec<f64>,
    // Job scratch, reused across pool_mmr calls (grow-only): a resident
    // job allocates nothing after the first one at a given pool size.
    scratch_weights: Vec<f64>,
    scratch_explore: Vec<f64>,
    scratch_sorted: Vec<u32>,
    scratch_sort_tmp: Vec<u32>,
    scratch_order: Vec<u32>,
    scratch_picked: Vec<bool>,
    mmr_scratch: MmrScratch,
}

impl Pool {
    fn n(&self) -> usize {
        self.base.len()
    }
    fn topics_of(&self, i: usize) -> &[u32] {
        let (a, b) = (self.topic_offsets[i] as usize, self.topic_offsets[i + 1] as usize);
        &self.topic_ids[a..b]
    }
    fn name_of(&self, i: usize) -> &[u16] {
        let (a, b) = (self.name_offsets[i] as usize, self.name_offsets[i + 1] as usize);
        &self.name_units[a..b]
    }
}

// Single-threaded contract: the wasm worker runs messages serially and
// no pool export re-enters another, so an UnsafeCell suffices and keeps
// std::sync (futex machinery) out of the wasm. Native callers must
// uphold the same serial-access contract as for alloc/dealloc buffers.
struct PoolCell(std::cell::UnsafeCell<Option<Pool>>);
// SAFETY: serial access per the contract above.
unsafe impl Sync for PoolCell {}
static POOL: PoolCell = PoolCell(std::cell::UnsafeCell::new(None));

fn pool_ref() -> Option<&'static Pool> {
    unsafe { (*POOL.0.get()).as_ref() }
}
fn pool_mut() -> Option<&'static mut Pool> {
    unsafe { (*POOL.0.get()).as_mut() }
}
fn pool_replace(pool: Option<Pool>) {
    unsafe { *POOL.0.get() = pool }
}

const POOL_MAX_N: usize = 1_000_000;
const POOL_MAX_CSR: usize = 16_000_000;
const POOL_MAX_MAP_ID: usize = 1_000_000;

/// Copy a nullable lane in, or fill with `default` when null.
fn copy_lane<T: Copy>(ptr: *const T, n: usize, default: T) -> Vec<T> {
    if ptr.is_null() {
        vec![default; n]
    } else {
        unsafe { slice::from_raw_parts(ptr, n) }.to_vec()
    }
}

/// Validate + copy a CSR lane pair. Null offsets = all slices empty.
/// Returns None on non-monotonic offsets or offsets past `total`.
fn copy_csr<T: Copy>(
    offsets: *const u32,
    values: *const T,
    total: u32,
    n: usize,
) -> Option<(Vec<u32>, Vec<T>)> {
    let total = total as usize;
    if total > POOL_MAX_CSR || (total > 0 && values.is_null()) {
        return None;
    }
    if offsets.is_null() {
        if total != 0 {
            return None;
        }
        return Some((vec![0; n + 1], Vec::new()));
    }
    let offsets = unsafe { slice::from_raw_parts(offsets, n + 1) }.to_vec();
    if offsets.windows(2).any(|w| w[0] > w[1]) || offsets[n] as usize > total {
        return None;
    }
    let used = offsets[n] as usize;
    let values = if used == 0 {
        Vec::new()
    } else {
        unsafe { slice::from_raw_parts(values, used) }.to_vec()
    };
    Some((offsets, values))
}

/// Load (or replace) the resident pool. Returns n on success, 0 on
/// invalid input (previous pool kept). n = 0 clears the pool.
/// Taste maps reset to empty; follow with `pool_taste_set` if needed.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn pool_load(
    base: *const f64,
    stars: *const f64,
    created_ms: *const f64,
    pushed_ms: *const f64,
    media_n: *const u32,
    has_media: *const u32,
    owner: *const u32,
    lang: *const u32,
    topic_offsets: *const u32,
    topic_ids: *const u32,
    topic_total: u32,
    name_offsets: *const u32,
    name_units: *const u16,
    name_total: u32,
    seen: *const u32,
    n: u32,
) -> u32 {
    let n = n as usize;
    if n == 0 {
        pool_replace(None);
        return 0;
    }
    if n > POOL_MAX_N || base.is_null() {
        return 0;
    }
    let Some((topic_offsets, topic_ids)) = copy_csr(topic_offsets, topic_ids, topic_total, n)
    else {
        return 0;
    };
    let Some((name_offsets, name_units)) = copy_csr(name_offsets, name_units, name_total, n)
    else {
        return 0;
    };
    let generation = pool_ref().map_or(1, |p| p.generation.wrapping_add(1).max(1));
    pool_replace(Some(Pool {
        generation,
        base: copy_lane(base, n, 0.0),
        stars: copy_lane(stars, n, f64::NAN),
        created_ms: copy_lane(created_ms, n, f64::NAN),
        pushed_ms: copy_lane(pushed_ms, n, f64::NAN),
        media_n: copy_lane(media_n, n, 0),
        has_media: copy_lane(has_media, n, 0),
        owner: copy_lane(owner, n, 0),
        lang: copy_lane(lang, n, 0),
        topic_offsets,
        topic_ids,
        name_offsets,
        name_units,
        seen: copy_lane(seen, n, 0).iter().map(|&v| (v != 0) as u32).collect(),
        lang_map: Vec::new(),
        topic_map: Vec::new(),
        author_map: Vec::new(),
        scratch_weights: Vec::new(),
        scratch_explore: Vec::new(),
        scratch_sorted: Vec::new(),
        scratch_sort_tmp: Vec::new(),
        scratch_order: Vec::new(),
        scratch_picked: Vec::new(),
        mmr_scratch: MmrScratch::default(),
    }));
    n as u32
}

/// Drop the resident pool (frees its lanes). Legacy exports unaffected.
#[no_mangle]
pub extern "C" fn pool_clear() {
    pool_replace(None);
}

/// Resident pool size, 0 when nothing is loaded.
#[no_mangle]
pub extern "C" fn pool_len() -> u32 {
    pool_ref().map_or(0, |p| p.n() as u32)
}

/// Load generation (increments per successful load), 0 when empty.
/// Callers echo it in deltas/jobs so a stale pool is never silently used.
#[no_mangle]
pub extern "C" fn pool_generation() -> u32 {
    pool_ref().map_or(0, |p| p.generation)
}

fn copy_taste_map(ptr: *const f64, len: u32) -> Option<Vec<f64>> {
    let len = len as usize;
    if len > POOL_MAX_MAP_ID || (len > 0 && ptr.is_null()) {
        return None;
    }
    if len == 0 {
        return Some(Vec::new());
    }
    Some(
        unsafe { slice::from_raw_parts(ptr, len) }
            .iter()
            .map(|&v| if v.is_finite() { v } else { 0.0 })
            .collect(),
    )
}

/// Replace all three taste maps at once (vocab-sized, still far smaller
/// than the pool lanes). Null + len 0 clears that map. Returns 1 on
/// success, 0 when no pool is loaded or a map is invalid (maps kept).
#[no_mangle]
pub extern "C" fn pool_taste_set(
    lang_map: *const f64,
    lang_len: u32,
    topic_map: *const f64,
    topic_len: u32,
    author_map: *const f64,
    author_len: u32,
) -> u32 {
    let (Some(lang_map), Some(topic_map), Some(author_map)) = (
        copy_taste_map(lang_map, lang_len),
        copy_taste_map(topic_map, topic_len),
        copy_taste_map(author_map, author_len),
    ) else {
        return 0;
    };
    let Some(pool) = pool_mut() else { return 0 };
    pool.lang_map = lang_map;
    pool.topic_map = topic_map;
    pool.author_map = author_map;
    1
}

/// Sparse taste update: set `values[k]` at `ids[k]` in one map
/// (which: 0 lang, 1 topic, 2 author), growing it with zeros as needed.
/// This is the per-interaction delta — a learnTaste touches <= 8 entries.
/// Returns entries applied (out-of-range ids skipped, never traps).
#[no_mangle]
pub extern "C" fn pool_taste_delta(
    which: u32,
    ids: *const u32,
    values: *const f64,
    count: u32,
) -> u32 {
    if count == 0 || ids.is_null() || values.is_null() || which > 2 {
        return 0;
    }
    let ids = unsafe { slice::from_raw_parts(ids, count as usize) };
    let values = unsafe { slice::from_raw_parts(values, count as usize) };
    let Some(pool) = pool_mut() else { return 0 };
    let map = match which {
        0 => &mut pool.lang_map,
        1 => &mut pool.topic_map,
        _ => &mut pool.author_map,
    };
    let mut applied = 0u32;
    for (&id, &v) in ids.iter().zip(values) {
        let id = id as usize;
        if id >= POOL_MAX_MAP_ID {
            continue;
        }
        if id >= map.len() {
            map.resize(id + 1, 0.0);
        }
        map[id] = if v.is_finite() { v } else { 0.0 };
        applied += 1;
    }
    applied
}

/// Seen delta by pool index: value != 0 marks seen (w *= 0.35), 0 clears.
/// Returns entries applied.
#[no_mangle]
pub extern "C" fn pool_seen_delta(indices: *const u32, count: u32, value: u32) -> u32 {
    if count == 0 || indices.is_null() {
        return 0;
    }
    let indices = unsafe { slice::from_raw_parts(indices, count as usize) };
    let Some(pool) = pool_mut() else { return 0 };
    let mut applied = 0u32;
    for &i in indices {
        if (i as usize) < pool.n() {
            pool.seen[i as usize] = (value != 0) as u32;
            applied += 1;
        }
    }
    applied
}

/// Clear every seen flag. Returns 1 when a pool is loaded.
#[no_mangle]
pub extern "C" fn pool_seen_clear() -> u32 {
    let Some(pool) = pool_mut() else { return 0 };
    pool.seen.iter_mut().for_each(|v| *v = 0);
    1
}

/// Score the resident pool in pool order. Seed delta arrives as the two
/// hash prefixes (`{seed}:{chan}:` and `{seed}:explore:` as u16 units,
/// one per code point); jitter/explore hashes fold prefix state once,
/// then each resident name. now_ms derives created/pushed ages.
#[allow(clippy::too_many_arguments)]
fn pool_weights(
    pool: &Pool,
    jitter_prefix: &[u16],
    explore_prefix: &[u16],
    chan_today: u32,
    personal_scale: f64,
    fresh_scale: f64,
    now_ms: f64,
    out_w: &mut [f64],
    out_explore: &mut [f64],
) {
    let jitter_state = hash_fold(HASH_SEED, jitter_prefix);
    let explore_state = hash_fold(HASH_SEED, explore_prefix);
    let map_at = |map: &[f64], id: u32| -> f64 {
        map.get(id as usize).copied().unwrap_or(0.0)
    };
    for i in 0..pool.n() {
        let name = pool.name_of(i);
        let jitter = hash_rand_from_state(hash_fold(jitter_state, name));
        let explore_rand = hash_rand_from_state(hash_fold(explore_state, name));
        let topics = pool.topics_of(i);
        let (topic_pref_avg, novelty) = if topics.is_empty() {
            (f64::NAN, 0.5)
        } else {
            let mut sum = 0.0f64;
            let mut known = 0usize;
            for &t in topics {
                let v = map_at(&pool.topic_map, t);
                sum += v;
                if v != 0.0 {
                    known += 1; // JS: topicPref[t] truthy
                }
            }
            (sum / topics.len() as f64, 1.0 - known as f64 / topics.len() as f64)
        };
        let lang_pref = if pool.lang[i] != 0 {
            map_at(&pool.lang_map, pool.lang[i])
        } else {
            f64::NAN
        };
        let author_pref = if pool.owner[i] != 0 {
            map_at(&pool.author_map, pool.owner[i])
        } else {
            f64::NAN
        };
        let age_days = |ms: f64| -> f64 {
            if ms.is_finite() && now_ms.is_finite() {
                (now_ms - ms) / 86_400_000.0
            } else {
                f64::NAN
            }
        };
        let (w, explore) = score_one(
            pool.base[i], jitter, pool.stars[i],
            age_days(pool.created_ms[i]), age_days(pool.pushed_ms[i]),
            pool.media_n[i], pool.has_media[i],
            lang_pref, topic_pref_avg, author_pref, pool.seen[i],
            novelty, explore_rand, chan_today, personal_scale, fresh_scale,
        );
        out_w[i] = w;
        if !out_explore.is_empty() {
            out_explore[i] = explore;
        }
    }
}

fn prefix_slice<'a>(ptr: *const u16, len: u32) -> &'a [u16] {
    if len == 0 || ptr.is_null() {
        &[]
    } else {
        unsafe { slice::from_raw_parts(ptr, len as usize) }
    }
}

/// `pool_weights` over the resident pool; writes n weights (pool order)
/// and, when non-null, n explore factors. Returns n, 0 with no pool.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn pool_score(
    jitter_prefix: *const u16,
    jitter_len: u32,
    explore_prefix: *const u16,
    explore_len: u32,
    chan_today: u32,
    personal_scale: f64,
    fresh_scale: f64,
    now_ms: f64,
    out_w: *mut f64,
    out_explore: *mut f64,
) -> u32 {
    if out_w.is_null() {
        return 0;
    }
    let Some(pool) = pool_ref() else { return 0 };
    let n = pool.n();
    let out_w = unsafe { slice::from_raw_parts_mut(out_w, n) };
    let out_explore: &mut [f64] = if out_explore.is_null() {
        &mut []
    } else {
        unsafe { slice::from_raw_parts_mut(out_explore, n) }
    };
    pool_weights(
        pool, prefix_slice(jitter_prefix, jitter_len),
        prefix_slice(explore_prefix, explore_len),
        chan_today, personal_scale, fresh_scale, now_ms, out_w, out_explore,
    );
    n as u32
}

/// Score + stable sort + sliding-window MMR over the resident pool in
/// one job — the resident twin of JS `orderLocal` (window = head of the
/// remaining score-sorted pool scanned per slot, 0 = full scan; select
/// slots MMR-picked, the rest follow in score order). Writes the full
/// permutation of pool indices (truncated to out_cap) to `out`, and
/// pool-order weights to `out_w` when non-null. Returns indices written,
/// 0 with no pool. Sort is stable with NaN weights comparing equal,
/// mirroring JS `sort((a, b) => b.w - a.w)`.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn pool_mmr(
    jitter_prefix: *const u16,
    jitter_len: u32,
    explore_prefix: *const u16,
    explore_len: u32,
    chan_today: u32,
    personal_scale: f64,
    fresh_scale: f64,
    now_ms: f64,
    window: u32,
    select: u32,
    explore_every: u32,
    out: *mut u32,
    out_cap: u32,
    out_w: *mut f64,
) -> u32 {
    if out.is_null() || out_cap == 0 {
        return 0;
    }
    let Some(pool) = pool_mut() else { return 0 };
    let n = pool.n();
    // Take the reusable scratch out (restored below) so pool_weights can
    // borrow the pool while writing into its own buffers.
    let mut weights = std::mem::take(&mut pool.scratch_weights);
    let mut explore = std::mem::take(&mut pool.scratch_explore);
    let mut sorted = std::mem::take(&mut pool.scratch_sorted);
    let mut sort_tmp = std::mem::take(&mut pool.scratch_sort_tmp);
    let mut order = std::mem::take(&mut pool.scratch_order);
    let mut is_picked = std::mem::take(&mut pool.scratch_picked);
    let mut mmr_scratch = std::mem::take(&mut pool.mmr_scratch);
    weights.resize(n, 0.0);
    explore.resize(n, 0.0);
    pool_weights(
        pool, prefix_slice(jitter_prefix, jitter_len),
        prefix_slice(explore_prefix, explore_len),
        chan_today, personal_scale, fresh_scale, now_ms,
        &mut weights, &mut explore,
    );
    if !out_w.is_null() {
        unsafe { slice::from_raw_parts_mut(out_w, n) }.copy_from_slice(&weights);
    }
    // Stable merge sort by weight desc (NaN compares equal, as in JS);
    // hand-rolled like search_rank to keep std sort out of the wasm.
    sorted.clear();
    sorted.extend(0..n as u32);
    if n >= 2 {
        sort_tmp.resize(n, 0);
        let scratch = &mut sort_tmp;
        let mut width = 1usize;
        while width < n {
            let mut lo = 0usize;
            while lo < n {
                let mid = (lo + width).min(n);
                let hi = (lo + 2 * width).min(n);
                let (mut i, mut j, mut k) = (lo, mid, lo);
                while i < mid && j < hi {
                    let (a, b) = (sorted[i], sorted[j]);
                    // b strictly before a only on a real greater weight;
                    // NaN comparisons are false, so ties/NaN keep order.
                    if weights[b as usize] > weights[a as usize] {
                        scratch[k] = b;
                        j += 1;
                    } else {
                        scratch[k] = a;
                        i += 1;
                    }
                    k += 1;
                }
                while i < mid { scratch[k] = sorted[i]; i += 1; k += 1; }
                while j < hi { scratch[k] = sorted[j]; j += 1; k += 1; }
                lo += 2 * width;
            }
            sorted.copy_from_slice(&scratch);
            width *= 2;
        }
    }
    let want = (select as usize).min(n);
    order.resize(n, 0);
    let picked = mmr_pick(
        &weights, &explore, &pool.owner, &pool.lang,
        &pool.topic_offsets, &pool.topic_ids, &sorted,
        window as usize, want, explore_every, &mut order, &mut mmr_scratch,
    );
    // Rest keeps score order (JS: picked head + scored.filter(!picked)).
    is_picked.clear();
    is_picked.resize(n, false);
    for &i in &order[..picked] {
        is_picked[i as usize] = true;
    }
    let mut pos = picked;
    for &i in &sorted {
        if !is_picked[i as usize] {
            order[pos] = i;
            pos += 1;
        }
    }
    let written = (out_cap as usize).min(n);
    unsafe { slice::from_raw_parts_mut(out, written) }.copy_from_slice(&order[..written]);
    pool.scratch_weights = weights;
    pool.scratch_explore = explore;
    pool.scratch_sorted = sorted;
    pool.scratch_sort_tmp = sort_tmp;
    pool.scratch_order = order;
    pool.scratch_picked = is_picked;
    pool.mmr_scratch = mmr_scratch;
    written as u32
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mmr(scores: &[f32], owner: &[u32], lang: &[u32], window: u32, explore: u32) -> Vec<u32> {
        let n = scores.len();
        let zeros_u = vec![0u32; n];
        let half = vec![0.5f32; n];
        let mut out = vec![0u32; n];
        let count = mmr_window(
            scores.as_ptr(), owner.as_ptr(), lang.as_ptr(),
            zeros_u.as_ptr(), zeros_u.as_ptr(), half.as_ptr(), half.as_ptr(),
            n as u32, window, n as u32, explore, out.as_mut_ptr(),
        );
        out.truncate(count as usize);
        out
    }

    #[test]
    fn no_same_owner_adjacent() {
        // owners 1,1,2 with descending scores: 0, then 2 (1 blocked), then 1
        assert_eq!(mmr(&[10.0, 9.0, 8.0], &[1, 1, 2], &[0, 0, 0], 0, 0), vec![0, 2, 1]);
    }

    #[test]
    fn all_same_owner_falls_back_to_head() {
        assert_eq!(mmr(&[10.0, 9.0, 8.0], &[1, 1, 1], &[0, 0, 0], 0, 0), vec![0, 1, 2]);
    }

    #[test]
    fn language_penalty_reorders() {
        // pick 0 (lang1). cand1: 9*0.86=7.74 < cand2: 8 -> order 0,2,1
        assert_eq!(mmr(&[10.0, 9.0, 8.0], &[1, 2, 3], &[1, 1, 2], 0, 0), vec![0, 2, 1]);
    }

    #[test]
    fn search_rank_stable() {
        let tier = [1, 2, 1, 2];
        let score = [5.0, 5.0, 9.0, 5.0];
        let mut out = [0u32; 4];
        search_rank(tier.as_ptr(), score.as_ptr(), 4, out.as_mut_ptr());
        assert_eq!(out, [1, 3, 2, 0]);
    }

    #[test]
    fn spring_converges_like_js() {
        // smooth spring k=157.9 c=25.13, 0 -> 100, 60fps frames
        let mut state = [0.0f32, 0.0, 100.0, 157.9, 25.13];
        for _ in 0..240 {
            spring_batch(state.as_mut_ptr(), 1, 1.0 / 60.0);
        }
        assert!((state[0] - 100.0).abs() < 0.001, "x={}", state[0]);
    }

    #[test]
    fn hash_matches_js() {
        // JS: hashNum("1:recommend:torvalds/linux"), hashRand of it
        let s: Vec<u16> = "1:recommend:torvalds/linux".encode_utf16().collect();
        assert_eq!(hash_num(s.as_ptr(), s.len() as u32), 2858048826);
        let r = hash_rand(s.as_ptr(), s.len() as u32);
        assert!((r - 0.8826).abs() < 1e-9, "r={r}");
    }

    #[test]
    fn score_batch_matches_js_formula() {
        // base 50, jitter 0.5, pushed 14d ago, media 2, langPref 1,
        // topicAvg 2, authorPref -1, seen, personal 1, fresh 1
        let (base, jit, stars, created, pushed) = ([50.0], [0.5], [0.0], [f64::NAN], [14.0]);
        let (mn, hm, seen) = ([2u32], [0u32], [1u32]);
        let (lp, tp, ap) = ([1.0], [2.0], [-1.0]);
        let (nov, er) = ([0.5], [0.5]);
        let (mut w, mut ex) = ([0.0], [0.0]);
        score_batch(
            base.as_ptr(), jit.as_ptr(), stars.as_ptr(), created.as_ptr(), pushed.as_ptr(),
            mn.as_ptr(), hm.as_ptr(), lp.as_ptr(), tp.as_ptr(), ap.as_ptr(), seen.as_ptr(),
            nov.as_ptr(), er.as_ptr(), 1, 0, 1.0, 1.0, w.as_mut_ptr(), ex.as_mut_ptr(),
        );
        let expect = 50.0 * (0.82 + 0.36 * 0.5)
            * (1.0 + 0.12 * 0.5f64.powf(1.0)) * 1.06
            * (1.0 + 0.06) * (1.0 + 0.14) * (1.0 - 0.05) * 0.35;
        assert!((w[0] - expect).abs() < 1e-12, "{} vs {}", w[0], expect);
        assert!((ex[0] - (1.0 + 0.5 * 0.9 * 0.5)).abs() < 1e-12);
    }

    #[test]
    fn taste_learn_decay_trim() {
        let mut lang = [0.0f64; 4];
        let mut topic = [0.0f64; 8];
        let mut author = [7.9f64; 4];
        taste_learn(lang.as_mut_ptr(), 4, 1, topic.as_mut_ptr(), 8,
            [2u32, 3].as_ptr(), 2, author.as_mut_ptr(), 4, 0, 2.0);
        assert_eq!(lang[1], 2.0);
        assert!((topic[2] - 1.4).abs() < 1e-12);
        assert_eq!(author[0], 8.0); // clamped
        let mut vals = [1.0, 0.06, -3.0];
        assert_eq!(taste_decay(vals.as_mut_ptr(), 3, 0.5), 2);
        assert_eq!(vals, [0.5, 0.0, -1.5]);
        let mut vals = [0.1, -5.0, 0.2, 3.0];
        assert_eq!(taste_trim(vals.as_mut_ptr(), 4, 2), 2);
        assert_eq!(vals, [0.0, -5.0, 0.0, 3.0]);
    }

    #[test]
    fn velocity_exact_and_stale() {
        let t = [0.0, 50.0, 100.0];
        let y = [0.0, 30.0, 80.0];
        assert_eq!(velocity_estimate(t.as_ptr(), y.as_ptr(), 3, 110.0, 0.0), 800.0);
        assert_eq!(velocity_estimate(t.as_ptr(), y.as_ptr(), 3, 300.0, 0.0), 0.0); // stale
        assert_eq!(velocity_estimate(t.as_ptr(), y.as_ptr(), 3, 110.0, 60.0), 1000.0);
    }

    #[test]
    fn mmr_csr_window_select() {
        let w = [10.0, 9.0, 8.0, 7.0];
        let ex = [1.0; 4];
        let owner = [1u32, 1, 2, 3];
        let lang = [0u32; 4];
        let off = [0u32; 5];
        let mut out = [0u32; 2];
        let c = mmr_csr(w.as_ptr(), ex.as_ptr(), owner.as_ptr(), lang.as_ptr(),
            off.as_ptr(), std::ptr::null(), 4, 3, 2, 0, out.as_mut_ptr());
        assert_eq!(c, 2);
        assert_eq!(out, [0, 2]); // window 3, owner block skips 1
    }

    #[test]
    fn spring_curve_unit_response() {
        let mut out = vec![0.0f64; 501 * 4];
        spring_curve(157.9, 25.13, 0.004, 500, out.as_mut_ptr());
        assert_eq!(&out[0..4], &[1.0, 0.0, 0.0, 1.0]);
        assert!(out[500 * 4].abs() < 0.001, "ax(2s)={}", out[500 * 4]);
    }

    #[test]
    fn mmr_pick_sliding_window_admits_beyond_preselect() {
        // Sliding window 2: slot 1 scans remaining head [1, 2], owner
        // block on 1 admits 2. Preselect window 2 could only fall back
        // to 1. This is the orderLocal vs mmr_csr window distinction.
        let w = [10.0, 9.0, 8.0];
        let ex = [1.0; 3];
        let owner = [1u32, 1, 2];
        let lang = [0u32; 3];
        let off = [0u32; 4];
        let sorted = [0u32, 1, 2];
        let mut out = [0u32; 2];
        let c = mmr_pick(&w, &ex, &owner, &lang, &off, &[], &sorted, 2, 2, 0,
            &mut out, &mut MmrScratch::default());
        assert_eq!((c, out), (2, [0, 2]));
    }

    /* Resident pool: one sequential test (the pool is a process-wide
       singleton; parallel tests must not interleave loads). */
    #[test]
    fn pool_resident_score_mmr_and_deltas() {
        pool_clear();
        assert_eq!(pool_len(), 0);
        let names = ["alice/alpha", "bob/beta", "carol/gamma", "dan/delta"];
        let mut name_offsets = vec![0u32];
        let mut name_units: Vec<u16> = Vec::new();
        for name in names {
            name_units.extend(name.encode_utf16());
            name_offsets.push(name_units.len() as u32);
        }
        // topics: [1,2] [2] [] [1,2,3]; owners 1,1,0,0 (missing shared);
        // langs 1,1,2,0
        let base = [120.0, 110.0, 100.0, 90.0];
        let stars = [5000.0, 100.0, f64::NAN, 10.0];
        let now_ms = 1_800_000_000_000.0f64;
        let created = [now_ms - 10.0 * 86_400_000.0, f64::NAN, f64::NAN, now_ms];
        let pushed = [now_ms - 14.0 * 86_400_000.0, now_ms, f64::NAN, f64::NAN];
        let media_n = [2u32, 1, 0, 0];
        let has_media = [0u32, 0, 0, 1];
        let owner = [1u32, 1, 0, 0];
        let lang = [1u32, 1, 2, 0];
        let topic_offsets = [0u32, 2, 3, 3, 6];
        let topic_ids = [1u32, 2, 2, 1, 2, 3];
        let seen = [0u32, 0, 1, 0];
        let load = |topic_offsets: &[u32]| {
            pool_load(
                base.as_ptr(), stars.as_ptr(), created.as_ptr(), pushed.as_ptr(),
                media_n.as_ptr(), has_media.as_ptr(), owner.as_ptr(), lang.as_ptr(),
                topic_offsets.as_ptr(), topic_ids.as_ptr(), topic_ids.len() as u32,
                name_offsets.as_ptr(), name_units.as_ptr(), name_units.len() as u32,
                seen.as_ptr(), 4,
            )
        };
        assert_eq!(load(&topic_offsets), 4);
        assert_eq!((pool_len(), pool_generation()), (4, 1));
        // Invalid reload (non-monotonic offsets) keeps the old pool.
        assert_eq!(load(&[0, 3, 2, 3, 6]), 0);
        assert_eq!((pool_len(), pool_generation()), (4, 1));

        let lang_map = [0.0, 2.0, -1.0];
        let topic_map = [0.0, 1.0, 0.0, -2.0];
        let author_map = [0.0, 3.0];
        assert_eq!(pool_taste_set(
            lang_map.as_ptr(), 3, topic_map.as_ptr(), 4, author_map.as_ptr(), 2), 1);

        let jitter_prefix: Vec<u16> = "7:recommend:".encode_utf16().collect();
        let explore_prefix: Vec<u16> = "7:explore:".encode_utf16().collect();
        let (mut w, mut ex) = ([0.0f64; 4], [0.0f64; 4]);
        assert_eq!(pool_score(
            jitter_prefix.as_ptr(), jitter_prefix.len() as u32,
            explore_prefix.as_ptr(), explore_prefix.len() as u32,
            1, 1.0, 1.0, now_ms, w.as_mut_ptr(), ex.as_mut_ptr()), 4);

        // Equivalence with the legacy per-job lane on identical inputs.
        let hash_of = |prefix: &str, name: &str| {
            let units: Vec<u16> = format!("{prefix}{name}").encode_utf16().collect();
            hash_rand(units.as_ptr(), units.len() as u32)
        };
        let jitter: Vec<f64> = names.iter().map(|n| hash_of("7:recommend:", n)).collect();
        let explore_rand: Vec<f64> = names.iter().map(|n| hash_of("7:explore:", n)).collect();
        let created_age = [10.0, f64::NAN, f64::NAN, 0.0];
        let pushed_age = [14.0, 0.0, f64::NAN, f64::NAN];
        // lang pref [2,2,-1,NaN]; topic avg [.5,0,NaN,-1/3];
        // author pref [3,3,NaN,NaN]; novelty [.5,1,.5,1/3]
        let (mut w2, mut ex2) = ([0.0f64; 4], [0.0f64; 4]);
        score_batch(
            base.as_ptr(), jitter.as_ptr(), stars.as_ptr(),
            created_age.as_ptr(), pushed_age.as_ptr(),
            media_n.as_ptr(), has_media.as_ptr(),
            [2.0, 2.0, -1.0, f64::NAN].as_ptr(),
            [0.5, 0.0, f64::NAN, -1.0 / 3.0].as_ptr(),
            [3.0, 3.0, f64::NAN, f64::NAN].as_ptr(),
            seen.as_ptr(), [0.5, 1.0, 0.5, 1.0 / 3.0].as_ptr(),
            explore_rand.as_ptr(), 4, 1, 1.0, 1.0,
            w2.as_mut_ptr(), ex2.as_mut_ptr(),
        );
        for i in 0..4 {
            assert!((w[i] - w2[i]).abs() < 1e-12, "w[{i}] {} vs {}", w[i], w2[i]);
            assert!((ex[i] - ex2[i]).abs() < 1e-12, "ex[{i}] {} vs {}", ex[i], ex2[i]);
        }

        // pool_mmr full window == mmr_csr over the score-sorted lanes,
        // mapped back to pool indices; result is a full permutation.
        let mut sorted: Vec<u32> = (0..4).collect();
        sorted.sort_by(|&a, &b| w[b as usize].partial_cmp(&w[a as usize]).unwrap());
        let pick = |lane: &[f64]| -> Vec<f64> {
            sorted.iter().map(|&i| lane[i as usize]).collect()
        };
        let (sw, sex) = (pick(&w), pick(&ex));
        let sowner: Vec<u32> = sorted.iter().map(|&i| owner[i as usize]).collect();
        let slang: Vec<u32> = sorted.iter().map(|&i| lang[i as usize]).collect();
        let mut soff = vec![0u32];
        let mut sids: Vec<u32> = Vec::new();
        for &i in &sorted {
            let (a, b) = (topic_offsets[i as usize] as usize,
                          topic_offsets[i as usize + 1] as usize);
            sids.extend_from_slice(&topic_ids[a..b]);
            soff.push(sids.len() as u32);
        }
        let mut csr_out = [0u32; 4];
        assert_eq!(mmr_csr(sw.as_ptr(), sex.as_ptr(), sowner.as_ptr(), slang.as_ptr(),
            soff.as_ptr(), sids.as_ptr(), 4, 0, 4, 6, csr_out.as_mut_ptr()), 4);
        let expect: Vec<u32> = csr_out.iter().map(|&p| sorted[p as usize]).collect();
        let mut order = [0u32; 4];
        assert_eq!(pool_mmr(
            jitter_prefix.as_ptr(), jitter_prefix.len() as u32,
            explore_prefix.as_ptr(), explore_prefix.len() as u32,
            1, 1.0, 1.0, now_ms, 0, 4, 6, order.as_mut_ptr(), 4,
            std::ptr::null_mut()), 4);
        assert_eq!(order.to_vec(), expect);

        // Deltas: seen marks item 0 (w x0.35 exactly), taste delta on
        // lang 1 changes only lang-1 items, seed prefix re-jitters.
        assert_eq!(pool_seen_delta([0u32].as_ptr(), 1, 1), 1);
        let mut w3 = [0.0f64; 4];
        pool_score(jitter_prefix.as_ptr(), jitter_prefix.len() as u32,
            explore_prefix.as_ptr(), explore_prefix.len() as u32,
            1, 1.0, 1.0, now_ms, w3.as_mut_ptr(), std::ptr::null_mut());
        assert!((w3[0] - w[0] * 0.35).abs() < 1e-12);
        assert_eq!(pool_seen_delta([0u32].as_ptr(), 1, 0), 1);
        assert_eq!(pool_taste_delta(0, [1u32].as_ptr(), [5.0].as_ptr(), 1), 1);
        let mut w4 = [0.0f64; 4];
        pool_score(jitter_prefix.as_ptr(), jitter_prefix.len() as u32,
            explore_prefix.as_ptr(), explore_prefix.len() as u32,
            1, 1.0, 1.0, now_ms, w4.as_mut_ptr(), std::ptr::null_mut());
        // lang factor clamp: 1+2*.06=1.12 -> 1+5*.06=1.30 for items 0,1
        assert!((w4[0] / w[0] - 1.30 / 1.12).abs() < 1e-12);
        assert!((w4[2] - w[2]).abs() < 1e-12);
        let other_prefix: Vec<u16> = "8:recommend:".encode_utf16().collect();
        let mut w5 = [0.0f64; 4];
        pool_score(other_prefix.as_ptr(), other_prefix.len() as u32,
            explore_prefix.as_ptr(), explore_prefix.len() as u32,
            1, 1.0, 1.0, now_ms, w5.as_mut_ptr(), std::ptr::null_mut());
        assert!(w5.iter().zip(&w4).any(|(a, b)| (a - b).abs() > 1e-9));

        // Reload replaces + bumps generation; clear empties.
        assert_eq!(load(&topic_offsets), 4);
        assert_eq!(pool_generation(), 2);
        pool_clear();
        assert_eq!((pool_len(), pool_generation()), (0, 0));
        assert_eq!(pool_mmr(
            jitter_prefix.as_ptr(), jitter_prefix.len() as u32,
            explore_prefix.as_ptr(), explore_prefix.len() as u32,
            1, 1.0, 1.0, now_ms, 160, 120, 6, order.as_mut_ptr(), 4,
            std::ptr::null_mut()), 0);
    }
}

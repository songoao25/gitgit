/* v196 pool logic module: the pure decision layer of build-feed
   (merge / select / probe / enrich candidates / slim / trim),
   extracted so it is behavior-tested (tests/feed-logic.mjs)
   instead of only substring-guarded. build-feed.mjs keeps all
   network + publish side effects; everything here is deterministic
   given (items, now). */
export const DAY = 86400000;

/* v196 rename lower dedupe: GitHub full_name is case-insensitive.
   Keying byName on the exact string let "Foo/Bar" and "foo/bar"
   coexist as duplicate cards, and the id-rename sweep deleted the
   old entry on a case-only rename, throwing away its enrich state.
   Every byName key is nameKey(full_name) from now on. */
export const nameKey = (fullName) => String(fullName || "").toLowerCase();

const richness = (it) => (it.id ? 2 : 0) + (it.summary ? 2 : 0) +
  ((it.media_list || []).length ? 1 : 0) + (it.enriched_at ? 1 : 0);
/* Prev-pool load: collapse case-variant duplicates, keep the richer
   record (enrich state wins), union candidate-channel evidence. */
export function dedupeByName(items) {
  const byName = new Map();
  for (const it of items || []) {
    if (!it || typeof it.full_name !== "string") continue;
    const key = nameKey(it.full_name);
    const prev = byName.get(key);
    if (!prev) { byName.set(key, it); continue; }
    const winner = richness(it) > richness(prev) ||
      (richness(it) === richness(prev) && (it.last_seen || 0) > (prev.last_seen || 0))
      ? it : prev;
    const loser = winner === it ? prev : it;
    winner._candidate_channels = [...new Set([
      ...(winner._candidate_channels || []), ...(loser._candidate_channels || [])])];
    byName.set(key, winner);
  }
  return byName;
}

/* v196 channel candidate metadata: search-channel evidence used to
   die in selectPool, where channels were recomputed from
   topics/language/dates only — a repo the fun/ai/tools query just
   returned could lose that lane before quota selection if its
   topic list did not re-derive it. Candidate channels are
   build-internal evidence from THIS build's search (seen items
   only): applyChannels unions them over the derived tags, and
   slimPool strips the metadata before publish, so unseen stock
   still expires by derivation next build (v179 anti-sticky). */
export function applyChannels(it, channelTags) {
  it.channels = [...new Set([...channelTags(it),
    ...(it._candidate_channels || []).filter(Boolean)])];
  return it.channels;
}

/* v183 merge: fresh search data wins for identity/topics; enrich
   state is kept from the old item only when actually present. */
export function mergeFresh(old, fresh, channel) {
  const prevChannels = old._candidate_channels || [];
  /* v193 no-id identity guard: legacy stock without id merges by
     NAME only — if the name was deleted and re-registered by a
     different repo, old enrich would transfer to a stranger.
     created_at is the identity witness. */
  const identityOk = old.id && fresh.id ? old.id === fresh.id
    : !!(old.created_at && fresh.created_at && old.created_at === fresh.created_at);
  const keep = {};
  if (identityOk) {
    for (const k of ["hook", "media", "media_list", "install", "summary",
                     "summary_zh", "deploy", "enriched_at", "zh_checked_at",
                     "verified_at"])
      if (old[k] !== undefined) keep[k] = old[k];
  } else {
    for (const k of ["hook", "media", "media_list", "install", "summary",
                     "summary_zh", "deploy", "enriched_at", "zh_checked_at",
                     "verified_at", "topics_all"])
      delete old[k];
  }
  Object.assign(old, fresh, keep);
  old.id = identityOk ? (fresh.id || old.id || null) : (fresh.id || null);
  if (fresh.topics?.length > 6) old.topics_all = fresh.topics;
  else if (fresh.topics) delete old.topics_all;
  old._candidate_channels = [...new Set([...prevChannels, channel].filter(Boolean))];
  return old;
}

/* v125 pool slimming. v176: enriched_at/last_seen are NOT derivable
   — they are the next build's refresh/eviction state; keep both.
   v196: _candidate_channels is build-internal evidence, stripped
   here (published channels were already materialized). */
export function slimPool(items) {
  for (const it of items) {
    if (it.summary && it.summary.length > 420) it.summary = it.summary.slice(0, 420);
    if (it.summary_zh && it.summary_zh.length > 420) it.summary_zh = it.summary_zh.slice(0, 420);
    if (it.topics?.length > 6 && !it.topics_all) it.topics_all = it.topics;
    if (it.topics) it.topics = it.topics.slice(0, 6);
    if (it.media_list) it.media_list = it.media_list.slice(0, 5);
    if (it.media && (it.media_list || []).some((m) => m.u === it.media)) delete it.media;
    const pre = `https://raw.githubusercontent.com/${it.full_name}/${it.default_branch || "main"}/`;
    for (const m of it.media_list || []) if (m.u?.startsWith(pre)) m.u = "@" + m.u.slice(pre.length);
    if (it.media?.startsWith(pre)) it.media = "@" + it.media.slice(pre.length);
    if (it.avatar) it.avatar = it.avatar.replace(/\?v=\d+$/, "");
    if (it.description && it.description === it.hook) delete it.description;
    delete it.url; /* v176 keep enriched_at/last_seen: next-build state */
    delete it._candidate_channels; /* v196 build-internal only */
    for (const k of Object.keys(it))
      if (it[k] === null || it[k] === "" || (Array.isArray(it[k]) && !it[k].length)) delete it[k];
  }
}

const byteLen = (s) => new TextEncoder().encode(s).length;
/* v183 byte-budget trim: shed bulkiest optional fields until the
   serialized pool fits the soft budget. State fields are never
   trimmed (v176 lesson). */
export function trimToBudget(feed, softBytes) {
  let text = JSON.stringify(feed);
  let bytes = byteLen(text);
  const steps = [
    () => { for (const it of feed.items) {
      if (it.summary?.length > 300) it.summary = it.summary.slice(0, 300);
      if (it.summary_zh?.length > 300) it.summary_zh = it.summary_zh.slice(0, 300);
    } },
    () => { for (const it of feed.items) if (it.media_list?.length > 3) it.media_list = it.media_list.slice(0, 3); },
    () => { for (const it of feed.items) {
      if (it.summary?.length > 180) it.summary = it.summary.slice(0, 180);
      if (it.summary_zh?.length > 180) it.summary_zh = it.summary_zh.slice(0, 180);
      delete it.deploy;
    } },
    () => { for (const it of feed.items) if (it.media_list?.length > 2) it.media_list = it.media_list.slice(0, 2); },
    /* v198 trim ladder must actually reach the hard line: topics_all
       alone was ~10% and never shed; then description/homepage,
       media->1, summary->120, finally fewer items (count follows). */
    () => { for (const it of feed.items) delete it.topics_all; },
    () => { for (const it of feed.items) { delete it.description; delete it.homepage; } },
    () => { for (const it of feed.items) if (it.media_list?.length > 1) it.media_list = it.media_list.slice(0, 1); },
    () => { for (const it of feed.items) {
      if (it.summary?.length > 120) it.summary = it.summary.slice(0, 120);
      if (it.summary_zh?.length > 120) it.summary_zh = it.summary_zh.slice(0, 120);
    } },
    () => { feed.items = feed.items.slice(0, 360); feed.count = feed.items.length; },
    () => { feed.items = feed.items.slice(0, 300); feed.count = feed.items.length; },
  ];
  for (const step of steps) {
    if (bytes <= softBytes) break;
    step();
    text = JSON.stringify(feed);
    bytes = byteLen(text);
  }
  return { text, bytes };
}

export const QUOTA = { today: 40, new: 30, ai: 40, selfhosted: 25, tools: 25, fun: 20,
  python: 20, typescript: 20, rust: 15, go: 15 };

export function selectPool(allItems, now, { scoreRepo, channelTags }) {
  const all = [...allItems].filter((it) => now - (it.last_seen || now) < 14 * DAY);
  for (const it of all) { it.score = scoreRepo(it, now); applyChannels(it, channelTags); }
  all.sort((a, b) => b.score - a.score);
  const picked = new Set();
  for (const [chan, quota] of Object.entries(QUOTA)) {
    let n = 0;
    for (const it of all) {
      if (n >= quota) break;
      if ((it.channels || []).includes(chan)) { picked.add(it); n++; }
    }
  }
  /* v193 quota was a ceiling in practice: new/fun landed EXACTLY
     on quota because remaining seats filled by global score.
     Quota is a floor; reserve the last 60 seats for channel round-robin
     diversity so small channels can exceed quota. */
  for (const it of all) {
    if (picked.size >= 360) break;
    picked.add(it);
  }
  const lanes = Object.keys(QUOTA);
  let progressed = true;
  while (picked.size < 420 && progressed) {
    progressed = false;
    for (const chan of lanes) {
      if (picked.size >= 420) break;
      const next = all.find((it) => !picked.has(it) &&
        (it.channels || []).includes(chan));
      if (next) { picked.add(next); progressed = true; }
    }
  }
  for (const it of all) {
    if (picked.size >= 420) break;
    picked.add(it);
  }
  return [...picked].sort((a, b) => b.score - a.score).slice(0, 420);
}

/* v188/v189/v193 probe candidate selection: retained unseen stock,
   no-id first, 3d verified_at gate, oldest first, bounded. */
export function probeCandidates(provisional, now, budget) {
  return [...provisional]
    .filter((it) => (it.last_seen || now) < now &&
      /* v193 no-id stock probes first regardless of verified_at:
         identity is unwitnessed until a probe adopts the id */
      (!it.id || now - (Date.parse(it.verified_at || "") || 0) > 3 * DAY))
    .sort((a, b) =>
      (a.id ? 1 : 0) - (b.id ? 1 : 0) ||
      (Date.parse(a.verified_at || "") || 0) - (Date.parse(b.verified_at || "") || 0) ||
      (a.last_seen || 0) - (b.last_seen || 0))
    .slice(0, budget);
}

/* v196 probe 403 stop queue: a rate-limit verdict (403/429) is
   about the TOKEN, not the repo. The old loop stamped that item
   "retry in ~1d" and kept 8 workers hammering the remaining
   queue — every probe 403'd, every item got back-dated, and the
   secondary-rate-limit hole got deeper. Stop the whole queue on
   the first 403/429 and leave unprobed items unstamped so the
   next build retries them. */
export const probeStopStatus = (status) => status === 403 || status === 429;

/* Enrich candidate selection: stale first, zh-only capped.
   v192 zh stampede guard: legacy items lacking zh_checked_at
   flooded the cap and starved stale enrich. */
export function enrichCandidates(items, now, cap, skipZh = false) {
  /* v198 unparseable stamps fail OPEN (refresh), never NaN-skip:
     enriched_at="garbage" used to make an item never stale again. */
  const stampAge = (v) => { const t = Date.parse(v || ""); return Number.isFinite(t) ? now - t : Infinity; };
  const stale = (it) => stampAge(it.enriched_at) > 7 * DAY;
  const zhDueItem = (it) => {
    if (skipZh) return false;
    const age = stampAge(it.zh_checked_at);
    return !it.summary_zh ? age > 30 * DAY : age > 7 * DAY;
  };
  const staleItems = items.filter(stale);
  const zhOnlyItems = items.filter((it) => !stale(it) && zhDueItem(it)).slice(0, 60);
  const candidates = [...staleItems, ...zhOnlyItems].slice(0, cap);
  return { candidates, zhOnlySet: new Set(zhOnlyItems), staleItems, zhOnlyItems };
}

/* v198 pool schema + publish decision: ONE source for build,
   checker and (field set) the app. Before this, checker absolute
   gates (300..420, channel floors, ratios) silently repealed
   build's stale-escape/best-effort anti-freeze design — a rotted
   small channel froze the pool hourly — while checker never
   validated the item schema the app rejects the WHOLE pool for
   (owner/name mismatch, stars="many", channels="ai" string,
   media_list with javascript: URLs all passed checker green).
   validatePool = hard invariants (always block). publishDecision
   = quality gates relative to prev (block only when materially
   worse and not in stale-escape). */
export const POOL_SCHEMA_VERSION = 1;
const FULL_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9._-]{1,100}$/;
export function poolStats(items) {
  const chan = new Map(); let enriched = 0, media = 0, demo = 0, noId = 0;
  for (const it of items || []) {
    if (!it || typeof it !== "object") continue;
    if (it.summary || (Array.isArray(it.media_list) && it.media_list.length)) enriched++;
    if (Array.isArray(it.media_list) && it.media_list.length) media++;
    if (Array.isArray(it.media_list) && it.media_list.some((m) => m && m.t !== "img")) demo++;
    if (it.id == null) noId++;
    for (const c of Array.isArray(it.channels) ? it.channels : [])
      chan.set(c, (chan.get(c) || 0) + 1);
  }
  return { chan, enriched, media, demo, noId };
}
export function validatePool(feed, { now = Date.now(), bytes = null } = {}) {
  const fail = [], warn = [];
  if (!feed || typeof feed !== "object" || Array.isArray(feed))
    return { fail: ["feed is not an object"], warn, stats: poolStats([]) };
  const items = Array.isArray(feed.items) ? feed.items : null;
  if (!items) fail.push("items missing/not array");
  const list = items || [];
  if (feed.count !== list.length) fail.push(`count ${feed.count} != items ${list.length}`);
  if (list.length < 50 || list.length > 420) fail.push(`pool size ${list.length} outside 50..420`);
  else if (list.length < 300) warn.push(`pool size ${list.length} below 300 (best-effort)`);
  const gen = Date.parse(feed.generated_at || "");
  if (!Number.isFinite(gen)) fail.push("generated_at unparseable");
  else if (gen - now > 5 * 60000) fail.push("generated_at in the future");
  if (!Array.isArray(feed.errors) || feed.errors.some((e) => typeof e !== "string"))
    fail.push("errors not string array");
  if (feed.warnings != null && (!Array.isArray(feed.warnings) ||
      feed.warnings.some((e) => typeof e !== "string"))) fail.push("warnings not string array");
  if (bytes != null && bytes > 900000) fail.push(`pool ${bytes}B over hard budget 900000B`);
  const names = new Set(), ids = new Set();
  const strFields = ["owner", "name", "description", "hook", "summary", "summary_zh",
    "language", "license", "homepage", "avatar", "default_branch", "install", "media"];
  for (const it of list) {
    if (!it || typeof it !== "object" || Array.isArray(it)) { fail.push("non-object item"); continue; }
    const fn = it.full_name;
    if (typeof fn !== "string" || !FULL_NAME.test(fn) || fn.includes("..") ||
        fn.split("/")[1] === "." ) { fail.push(`bad full_name ${fn}`); continue; }
    const [owner, name] = fn.split("/");
    if (it.owner !== owner || it.name !== name) fail.push(`owner/name mismatch ${fn}`);
    const key = fn.toLowerCase();
    if (names.has(key)) fail.push(`duplicate full_name ${fn}`); names.add(key);
    if (it.id != null) {
      if (!Number.isInteger(it.id) || it.id <= 0) fail.push(`bad id ${fn}:${it.id}`);
      else if (ids.has(it.id)) fail.push(`duplicate id ${it.id} (${fn})`); else ids.add(it.id);
    }
    for (const f of ["stars", "forks"])
      if (!Number.isFinite(it[f]) || it[f] < 0) fail.push(`bad ${f} ${fn}:${it[f]}`);
    if (it.score != null && !Number.isFinite(it.score)) fail.push(`bad score ${fn}`);
    for (const f of strFields)
      if (it[f] != null && typeof it[f] !== "string") fail.push(`bad ${f} type ${fn}`);
    for (const f of ["topics", "topics_all", "channels"])
      if (it[f] != null && (!Array.isArray(it[f]) ||
          it[f].some((x) => typeof x !== "string" || !x || x.length > 80)))
        fail.push(`bad ${f} ${fn}`);
    if (it.media_list != null) {
      if (!Array.isArray(it.media_list)) fail.push(`bad media_list ${fn}`);
      else for (const m of it.media_list) {
        if (!m || typeof m !== "object" || !["img", "gif", "video"].includes(m.t) ||
            typeof m.u !== "string" || !(/^(https:\/\/|@)/.test(m.u)) ||
            (m.k != null && !["demo", "shot", "arch", "image", "og", "info"].includes(m.k)) ||
            (m.w != null && !(Number.isFinite(m.w) && m.w > 0)) ||
            (m.h != null && !(Number.isFinite(m.h) && m.h > 0)))
          fail.push(`bad media entry ${fn}`);
      }
    }
    if (!Number.isFinite(it.last_seen) || it.last_seen <= 0 || it.last_seen > now + 5 * 60000)
      fail.push(`bad last_seen ${fn}:${it.last_seen}`);
    for (const f of ["enriched_at", "verified_at", "zh_checked_at", "created_at", "pushed_at"])
      if (it[f] != null) { const t = Date.parse(it[f]);
        if (!Number.isFinite(t) || t > now + 5 * 60000) fail.push(`bad ${f} ${fn}`); }
    if (it.archived || it.disabled || it.private || it.fork)
      fail.push(`dead-state item in pool ${fn}`);
  }
  const stats = poolStats(list);
  for (const [field, actual] of [["enriched_count", stats.enriched],
      ["with_media", stats.media], ["with_demo", stats.demo]])
    if (feed[field] != null && feed[field] !== actual)
      fail.push(`${field} ${feed[field]} != actual ${actual}`);
  if (stats.noId > 40) warn.push(`no-id items ${stats.noId} > 40 (identity blind spot)`);
  return { fail, warn, stats };
}
export function publishDecision(candidate, prev, prevAgeMs) {
  const items = candidate?.items || [], prevItems = prev?.items || [];
  const stats = poolStats(items), prevStats = poolStats(prevItems);
  const staleEscape = prevAgeMs > 6 * 3600000 || !prevItems.length;
  const minViable = prevAgeMs > 24 * 3600000 ? 50 : 100;
  const warn = [], block = [];
  const ratio = (n, d) => (d ? n / d : 0);
  const chanN = (s, c) => s.chan.get(c) || 0;
  for (const [chan, quota] of Object.entries(QUOTA)) {
    const n = chanN(stats, chan);
    if (n < Math.ceil(quota / 2)) warn.push(`channel ${chan} ${n}/${quota} quota`);
  }
  const absoluteBad = ratio(stats.enriched, items.length) < 0.7 ||
    ratio(stats.media, items.length) < 0.35 ||
    ["today", "new", "ai", "fun"].some((c) => chanN(stats, c) < 5);
  const worse = prevItems.length >= 200 && (
    ratio(stats.enriched, items.length) < ratio(prevStats.enriched, prevItems.length) - 0.15 ||
    ratio(stats.media, items.length) < ratio(prevStats.media, prevItems.length) - 0.15 ||
    ["today", "new", "ai", "fun"].some((c) =>
      chanN(stats, c) < 5 && chanN(prevStats, c) >= 10));
  if (items.length < minViable && prevItems.length >= 200 && !staleEscape)
    block.push(`pool collapsed to ${items.length}`);
  if (items.length < minViable && staleEscape && prevItems.length)
    warn.push(`pool shrank to ${items.length}, publishing best-effort (stale prev)`);
  if (absoluteBad && worse && !staleEscape)
    block.push(`quality materially worse than prev (enriched=${stats.enriched}/${items.length} media=${stats.media})`);
  else if (absoluteBad)
    warn.push(`quality below absolute bar (enriched=${stats.enriched}/${items.length} media=${stats.media}); publishing: ${staleEscape ? "stale prev" : "not worse than prev"}`);
  return { block, warn, staleEscape, minViable, stats };
}

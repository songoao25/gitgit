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
  const stale = (it) => !it.enriched_at || now - Date.parse(it.enriched_at) > 7 * DAY;
  const zhDueItem = (it) => {
    if (skipZh) return false;
    const age = it.zh_checked_at ? now - Date.parse(it.zh_checked_at) : Infinity;
    return !it.summary_zh ? age > 30 * DAY : age > 7 * DAY;
  };
  const staleItems = items.filter(stale);
  const zhOnlyItems = items.filter((it) => !stale(it) && zhDueItem(it)).slice(0, 60);
  const candidates = [...staleItems, ...zhOnlyItems].slice(0, cap);
  return { candidates, zhOnlySet: new Set(zhOnlyItems), staleItems, zhOnlyItems };
}

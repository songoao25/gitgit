/* v196 pool logic module: the pure decision layer of build-feed
   (merge / select / probe / enrich candidates / slim / trim),
   extracted so it is behavior-tested (tests/feed-logic.mjs)
   instead of only substring-guarded. build-feed.mjs keeps all
   network + publish side effects; everything here is deterministic
   given (items, now). */
import { sensitiveItemDropped } from "../site/functions/_lib/sensitive.js";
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
                     "summary_zh", "hook_zh", "deploy", "enriched_at", "zh_checked_at",
                     "verified_at"])
      if (old[k] !== undefined) keep[k] = old[k];
  } else {
    for (const k of ["hook", "media", "media_list", "install", "summary",
                     "summary_zh", "hook_zh", "deploy", "enriched_at", "zh_checked_at",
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
  recountFeed(feed); /* v200 counters true even when no trim needed */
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
    () => { feed.items = feed.items.slice(0, 360); },
    () => { feed.items = feed.items.slice(0, 300); },
    /* v200 ladder reaches the 900k hard line unconditionally:
       hook/install were never shed and 300 fat items could stay
       >2MB — build stale-escaped it out, checker then refused
       the commit, pool froze. Shed text, then items to 60. */
    () => { for (const it of feed.items) {
      if (it.hook?.length > 120) it.hook = it.hook.slice(0, 120);
      delete it.install;
    } },
    () => { for (const it of feed.items) { delete it.summary; delete it.summary_zh; } },
    () => { feed.items = feed.items.slice(0, 240); },
    () => { feed.items = feed.items.slice(0, 180); },
    () => { feed.items = feed.items.slice(0, 120); },
    () => { feed.items = feed.items.slice(0, 60); },
  ];
  for (const step of steps) {
    if (bytes <= softBytes) break;
    step();
    recountFeed(feed); /* v200 counts follow every trim step */
    text = JSON.stringify(feed);
    bytes = byteLen(text);
  }
  recountFeed(feed);
  text = JSON.stringify(feed);
  return { text, bytes: byteLen(text) };
}

/* v200 ONE counter for build/checkpoint/enrich-only/trim: trim
   used to update only count, leaving enriched/with_media/
   with_demo stale — checker then rejected the candidate build
   had just written, hourly, forever. */
export function recountFeed(feed) {
  const stats = poolStats(feed.items || []);
  feed.count = (feed.items || []).length;
  feed.enriched_count = stats.enriched;
  feed.with_media = stats.media;
  feed.with_demo = stats.demo;
  return feed;
}

export const QUOTA = { today: 40, new: 30, ai: 40, selfhosted: 25, tools: 25, fun: 20,
  python: 20, typescript: 20, rust: 15, go: 15 };

export function selectPool(allItems, now, { scoreRepo, channelTags }) {
  /* v218 sensitive guard: pool build never selects a sensitive
     item (per-field, tiered — see sensitive.js) */
  const all = [...allItems].filter((it) =>
    now - (it.last_seen || now) < 14 * DAY && !sensitiveItemDropped(it));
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
/* Pool top-level field set, ONE source for validatePool, the
   enrich-only writer and checkpoint snapshots. enriched_only_at
   belongs here: enrich-only stamps it, and when it was missing
   from this set every enrich-only final gate failed on its own
   stamp (after unvalidated checkpoints had already landed). */
export const POOL_TOP_FIELDS = new Set(["schema_version", "build_kind",
  "generated_at", "enriched_only_at", "source", "count",
  "enriched_count", "with_media", "with_demo", "search_ok",
  "search_incomplete", "search_evicted", "verified_probed",
  "verified_probe_stopped", "verified_retained", "verified_removed",
  "enrich_stopped", "errors", "warnings", "items"]);
export function pickPoolTopFields(feed) {
  const out = {};
  for (const k of POOL_TOP_FIELDS)
    if (k !== "items" && feed?.[k] !== undefined) out[k] = feed[k];
  return out;
}
const FULL_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9._-]{1,100}$/;
/* v200 pool URL contract, same host rules as client safeMedia /
   server gates: checker used to pass javascript: homepage,
   data: avatar, credential/IP media and @../ traversal — then
   the client rejected the WHOLE pool for one bad media entry. */
function badHost(host) {
  return !host.includes(".") || host === "localhost" ||
    host.endsWith(".localhost") || host.endsWith(".local") ||
    host.endsWith(".internal") || host === "metadata.google.internal" ||
    host === "songsong.win" || host.endsWith(".songsong.win") ||
    host.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
}
export function poolMediaUrlOk(u) {
  if (typeof u !== "string" || !u || u.length > 2048 ||
      /[\u0000-\u0020\u007f]/.test(u)) return false;
  if (u.startsWith("@")) {
    const rel = u.slice(1);
    /* v204 encoded traversal / query / fragment never valid
       (plain %20 filenames are legit and stay) */
    return !!rel && !rel.startsWith("/") && !/\\/.test(rel) &&
      (!rel.includes("?") || /\?(?:raw=true|v=\d+)$/.test(rel)) &&
      (!rel.includes("#") || /#gh-(?:light|dark)-mode-only$/.test(rel)) &&
      !/%(?:2e|2f|5c)/i.test(rel) &&
      !rel.split("/").some((p) => p === ".." || p === ".");
  }
  let url;
  try { url = new URL(u); } catch { return false; }
  return url.protocol === "https:" && !url.username && !url.password &&
    (!url.port || url.port === "443") &&
    !badHost(url.hostname.toLowerCase().replace(/\.$/, ""));
}
export function poolHomepageOk(u) {
  if (typeof u !== "string" || !u || u.length > 2048 ||
      /[\u0000-\u0020\u007f]/.test(u)) return false;
  const withScheme = /^https?:\/\//i.test(u) ? u
    : /^[a-z][a-z0-9+.-]*:/i.test(u) || u.startsWith("//") ? null
    : "https://" + u; /* legacy bare domains in older pools */
  if (!withScheme) return false;
  let url;
  try { url = new URL(withScheme); } catch { return false; }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  return /^https?:$/.test(url.protocol) && !url.username && !url.password &&
    (!url.port || url.port === "80" || url.port === "443") && /* v204 */
    host.includes(".") && host !== "localhost" &&
    !host.endsWith(".localhost") && !host.endsWith(".local") &&
    !host.endsWith(".internal") && !host.includes(":") &&
    !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
}
const DEPLOY_HOSTS = new Set(["vercel.com", "app.netlify.com", "deploy.workers.cloudflare.com"]);
export function poolStats(items) {
  const chan = new Map(); let enriched = 0, media = 0, demo = 0, noId = 0;
  let zh = 0; const stars = [];
  for (const it of items || []) {
    if (!it || typeof it !== "object") continue;
    if (it.summary || (Array.isArray(it.media_list) && it.media_list.length)) enriched++;
    if (Array.isArray(it.media_list) && it.media_list.length) media++;
    if (Array.isArray(it.media_list) && it.media_list.some((m) => m && m.t !== "img")) demo++;
    if (it.id == null) noId++;
    if (it.summary_zh) zh++;
    if (Number.isFinite(it.stars)) stars.push(it.stars);
    for (const c of Array.isArray(it.channels) ? it.channels : [])
      chan.set(c, (chan.get(c) || 0) + 1);
  }
  stars.sort((a, b) => a - b);
  const medianStars = stars.length
    ? stars[Math.floor(stars.length / 2)] : 0;
  return { chan, enriched, media, demo, noId, zh, medianStars };
}
export function validatePool(feed, { now = Date.now(), bytes = null } = {}) {
  const fail = [], warn = [];
  if (!feed || typeof feed !== "object" || Array.isArray(feed))
    return { fail: ["feed is not an object"], warn, stats: poolStats([]) };
  const items = Array.isArray(feed.items) ? feed.items : null;
  if (!items) fail.push("items missing/not array");
  const list = items || [];
  if (feed.count !== list.length) fail.push(`count ${feed.count} != items ${list.length}`);
  /* v200 schema_version: missing = legacy warn (first v198 pool
     not yet landed when written), present-but-wrong = fail */
  if (feed.schema_version == null) warn.push("schema_version missing (legacy pool)");
  else if (feed.schema_version !== POOL_SCHEMA_VERSION)
    fail.push(`schema_version ${feed.schema_version} != ${POOL_SCHEMA_VERSION}`);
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
  /* v203 strong schema: unknown fields / wrong meta types used to
     sail through (poisoned prev re-entered hourly, client rejects
     whole pool for shapes checker never looked at) */
  for (const k of Object.keys(feed))
    if (!POOL_TOP_FIELDS.has(k)) fail.push(`unknown top field ${k}`);
  if (feed.build_kind != null && !["full", "enrich-only"].includes(feed.build_kind))
    fail.push(`bad build_kind ${feed.build_kind}`);
  if (feed.enriched_only_at != null) {
    const t = typeof feed.enriched_only_at === "string"
      ? Date.parse(feed.enriched_only_at) : NaN;
    if (!Number.isFinite(t) || t > now + 5 * 60000)
      fail.push("bad enriched_only_at");
  }
  for (const f of ["enriched_count", "with_media", "with_demo", "search_ok",
      "search_incomplete", "search_evicted", "verified_probed",
      "verified_retained", "verified_removed"])
    if (feed[f] != null && (!Number.isInteger(feed[f]) || feed[f] < 0))
      fail.push(`bad meta ${f}`);
  if (Array.isArray(feed.errors) && feed.errors.length > 50)
    fail.push("errors array unbounded");
  const sensitiveN = list.filter((it) => sensitiveItemDropped(it)).length;
  if (sensitiveN) fail.push(`sensitive items in pool: ${sensitiveN}`);
  const names = new Set(), ids = new Set();
  const strFields = ["owner", "name", "description", "hook", "summary", "summary_zh", "hook_zh",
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
    const ITEM_FIELDS = new Set(["full_name", "name", "owner", "avatar",
      "description", "stars", "forks", "language", "topics", "license",
      "created_at", "pushed_at", "default_branch", "homepage", "channels",
      "hook", "install", "summary", "summary_zh", "hook_zh", "score", "media",
      "media_list", "last_seen", "enriched_at", "verified_at",
      "zh_checked_at", "id", "topics_all", "deploy", "url",
      "archived", "disabled", "private", "fork"]);
    for (const k of Object.keys(it))
      if (!ITEM_FIELDS.has(k)) fail.push(`unknown item field ${k} ${fn}`);
    for (const f of ["stars", "forks"])
      if (!Number.isInteger(it[f]) || it[f] < 0) fail.push(`bad ${f} ${fn}:${it[f]}`);
    if (it.score != null && (!Number.isFinite(it.score) || it.score < 0 || it.score > 1000))
      fail.push(`bad score ${fn}`);
    const STR_CAPS = { description: 600, hook: 300, summary: 600,
      summary_zh: 600, hook_zh: 300, install: 400, language: 40, license: 60,
      default_branch: 200, homepage: 2048, avatar: 2048, media: 2048 };
    for (const f of strFields)
      if (it[f] != null && (typeof it[f] !== "string" ||
          it[f].length > (STR_CAPS[f] || 2048)))
        fail.push(`bad ${f} type/length ${fn}`);
    for (const f of ["topics", "topics_all", "channels"]) {
      if (it[f] == null) continue;
      if (!Array.isArray(it[f]) || it[f].length > 40 ||
          it[f].some((x) => typeof x !== "string" || !x || x.length > 80) ||
          new Set(it[f].map((x) => String(x).toLowerCase())).size !== it[f].length)
        fail.push(`bad ${f} ${fn}`); /* v203 dup channels inflated floors */
    }
    if (Array.isArray(it.channels) &&
        it.channels.some((c) => !/^[\w#+ .-]+$/.test(c) || c !== c.toLowerCase()))
      fail.push(`bad channel name ${fn}`);
    if (it.default_branch != null &&
        !/^(?!.*\.\.)(?!\/)(?!.*\/$)[\w./-]+$/.test(it.default_branch))
      fail.push(`bad default_branch ${fn}`); /* v204 traversal shape */
    if (it.homepage != null && !poolHomepageOk(it.homepage))
      fail.push(`bad homepage ${fn}`);
    if (it.avatar != null && !poolMediaUrlOk(it.avatar))
      fail.push(`bad avatar ${fn}`);
    if (it.media != null && !poolMediaUrlOk(it.media))
      fail.push(`bad media ${fn}`);
    if (it.url != null && it.url !== `https://github.com/${fn}`)
      fail.push(`bad url ${fn}`);
    if (it.deploy != null) {
      if (!Array.isArray(it.deploy) || it.deploy.length > 4) fail.push(`bad deploy ${fn}`);
      else for (const d of it.deploy) {
        let ok = d && typeof d === "object" && typeof d.label === "string" &&
          typeof d.url === "string";
        if (ok) { try { const du = new URL(d.url);
          ok = du.protocol === "https:" && !du.username && !du.password &&
            (!du.port || du.port === "443") && /* v204 */
            DEPLOY_HOSTS.has(du.hostname.toLowerCase());
        } catch { ok = false; } }
        if (!ok) fail.push(`bad deploy entry ${fn}`);
      }
    }
    if (it.media_list != null) {
      if (!Array.isArray(it.media_list) || it.media_list.length > 12) fail.push(`bad media_list ${fn}`);
      else for (const m of it.media_list) {
        if (!m || typeof m !== "object" || !["img", "gif", "video"].includes(m.t) ||
            !poolMediaUrlOk(m.u) ||
            (m.k != null && !["demo", "shot", "arch", "image", "og", "info"].includes(m.k)) ||
            (m.w != null && !(Number.isFinite(m.w) && m.w > 0)) ||
            (m.h != null && !(Number.isFinite(m.h) && m.h > 0)))
          fail.push(`bad media entry ${fn}`);
      }
    }
    if (!Number.isFinite(it.last_seen) || it.last_seen <= 0 || it.last_seen > now + 5 * 60000)
      fail.push(`bad last_seen ${fn}:${it.last_seen}`);
    for (const f of ["enriched_at", "verified_at", "zh_checked_at", "created_at", "pushed_at"])
      if (it[f] != null) { const t = typeof it[f] === "string" ? Date.parse(it[f]) : NaN;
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
/* v205 candidate quarantine: ONE fresh poison item (bad homepage
   from search, unknown field, dead-state) failed validatePool for
   the WHOLE candidate hourly — stale-escape cannot help because
   the poison re-enters every build. Drop items named in item-level
   schema fails and re-validate; pool-level fails (size/meta/bytes)
   still block. Bounded rounds, dropped names returned for warning. */
export function quarantineCandidateItems(feed, { now = Date.now() } = {}) {
  const dropped = [];
  if (!feed || !Array.isArray(feed.items)) return dropped;
  for (let round = 0; round < 4; round++) {
    const { fail } = validatePool(feed, { now });
    if (!fail.length) break;
    const bad = new Set();
    for (const f of fail) {
      for (const it of feed.items) {
        const fn = it?.full_name;
        if (typeof fn === "string" && (f.endsWith(" " + fn) ||
            f.includes(" " + fn + ":") || f.includes(`(${fn})`) ||
            f === `bad full_name ${fn}`)) bad.add(fn);
      }
      if (f === "non-object item") bad.add(null);
    /* v219: sensitive fail is pool-level with no name; drop the
       sensitive items themselves or one enrich-injected summary
       freezes the pool every hour forever */
    if (f.startsWith("sensitive items"))
      for (const it of feed.items)
        if (it && sensitiveItemDropped(it)) bad.add(it.full_name);
    }
    if (!bad.size) break; /* pool-level fail: gate still blocks */
    const before = feed.items.length;
    feed.items = feed.items.filter((it) =>
      it && typeof it === "object" && !bad.has(it.full_name));
    for (const fn of bad) if (fn) dropped.push(fn);
    if (feed.items.length === before) break;
    recountFeed(feed);
  }
  return dropped;
}
/* v200 prev quarantine: one poisoned stock item (future
   last_seen never expires, owner mismatch, string stars, string
   channels, media_list:"x" crashing slim) used to re-enter every
   candidate and fail validatePool hourly — permanent freeze,
   fresh-skip included. Deterministically repair what is
   repairable, drop what is not, count both. */
export function sanitizePrevItems(items, now = Date.now()) {
  const out = [], seenIds = new Set();
  let quarantined = 0;
  const reasons = {};
  const drop = (why) => { quarantined++; reasons[why] = (reasons[why] || 0) + 1; };
  for (const raw of items || []) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) ||
        typeof raw.full_name !== "string" || !FULL_NAME.test(raw.full_name) ||
        raw.full_name.includes("..")) { drop("bad full_name"); continue; }
    const it = { ...raw };
    if (sensitiveItemDropped(it)) { drop("sensitive"); continue; }
    const [owner, name] = it.full_name.split("/");
    it.owner = owner; it.name = name; /* derived, always */
    if (!Number.isFinite(it.stars) || it.stars < 0 ||
        !Number.isFinite(it.forks) || it.forks < 0) { drop("bad stars/forks"); continue; }
    if (it.id != null) {
      if (!Number.isInteger(it.id) || it.id <= 0) delete it.id;
      else if (seenIds.has(it.id)) { drop("duplicate id"); continue; }
      else seenIds.add(it.id);
    }
    if (!Number.isFinite(it.last_seen) || it.last_seen <= 0 ||
        it.last_seen > now + 5 * 60000) delete it.last_seen; /* build re-seeds */
    for (const f of ["enriched_at", "verified_at", "zh_checked_at", "created_at", "pushed_at"])
      if (it[f] != null) { const t = Date.parse(it[f]);
        if (!Number.isFinite(t) || t > now + 5 * 60000) delete it[f]; }
    for (const f of ["topics", "topics_all", "channels"])
      if (it[f] != null && (!Array.isArray(it[f]) ||
          it[f].some((x) => typeof x !== "string" || !x || x.length > 80)))
        delete it[f];
    if (it.media_list != null) {
      if (!Array.isArray(it.media_list)) delete it.media_list;
      else it.media_list = it.media_list.filter((m) => m &&
        typeof m === "object" && ["img", "gif", "video"].includes(m.t) &&
        poolMediaUrlOk(m.u));
    }
    if (typeof it.default_branch === "string" &&
        !/^(?!.*\.\.)(?!\/)(?!.*\/$)[\w./-]+$/.test(it.default_branch))
      delete it.default_branch; /* v204 */
    if (it.homepage != null && !poolHomepageOk(it.homepage)) delete it.homepage;
    if (it.avatar != null && !poolMediaUrlOk(it.avatar)) delete it.avatar;
    if (it.media != null && !poolMediaUrlOk(it.media)) delete it.media;
    if (it.url != null && it.url !== `https://github.com/${it.full_name}`) delete it.url;
    if (it.deploy != null && !Array.isArray(it.deploy)) delete it.deploy;
    /* v202 sanitize remainder: string/deploy-entry/media kwh poison
       survived quarantine and froze the pool hourly */
    for (const f of ["description", "hook", "summary", "summary_zh", "hook_zh",
        "language", "license", "default_branch", "install"])
      if (it[f] != null && typeof it[f] !== "string") delete it[f];
    if (Array.isArray(it.deploy))
      it.deploy = it.deploy.filter((d) => { if (!d || typeof d !== "object" ||
          typeof d.label !== "string" || typeof d.url !== "string") return false;
        try { const du = new URL(d.url);
          return du.protocol === "https:" && DEPLOY_HOSTS.has(du.hostname.toLowerCase());
        } catch { return false; } });
    if (Array.isArray(it.media_list))
      for (const m of it.media_list) {
        if (m.k != null && !["demo", "shot", "arch", "image", "og", "info"].includes(m.k)) delete m.k;
        if (m.w != null && !(Number.isFinite(m.w) && m.w > 0)) delete m.w;
        if (m.h != null && !(Number.isFinite(m.h) && m.h > 0)) delete m.h;
      }
    /* v203 sanitize strong-schema remainder: unknown fields,
       dup channels, over-cap strings/lists, float stars */
    const KNOWN = new Set(["full_name", "name", "owner", "avatar",
      "description", "stars", "forks", "language", "topics", "license",
      "created_at", "pushed_at", "default_branch", "homepage", "channels",
      "hook", "install", "summary", "summary_zh", "hook_zh", "score", "media",
      "media_list", "last_seen", "enriched_at", "verified_at",
      "zh_checked_at", "id", "topics_all", "deploy", "url"]);
    for (const k of Object.keys(it)) if (!KNOWN.has(k)) delete it[k];
    it.stars = Math.floor(it.stars); it.forks = Math.floor(it.forks);
    if (it.score != null && (!Number.isFinite(it.score) || it.score < 0 || it.score > 1000))
      delete it.score;
    for (const [f, cap] of [["description", 600], ["hook", 300],
        ["summary", 600], ["summary_zh", 600], ["hook_zh", 300], ["install", 400],
        ["language", 40], ["license", 60], ["default_branch", 200]])
      if (typeof it[f] === "string" && it[f].length > cap)
        it[f] = it[f].slice(0, cap);
    for (const f of ["topics", "topics_all", "channels"])
      if (Array.isArray(it[f])) {
        const seen = new Set();
        it[f] = it[f].filter((x) => {
          const k = String(x).toLowerCase();
          if (seen.has(k)) return false;
          seen.add(k); return true;
        }).slice(0, 40);
        if (f === "channels")
          it[f] = it[f].map((c) => c.toLowerCase())
            .filter((c) => /^[\w#+ .-]+$/.test(c));
      }
    if (Array.isArray(it.media_list)) it.media_list = it.media_list.slice(0, 12);
    if (Array.isArray(it.deploy)) it.deploy = it.deploy.slice(0, 4);
    if (raw.archived || raw.disabled || raw.private || raw.fork) { drop("dead state"); continue; }
    out.push(it);
  }
  return { items: out, quarantined, reasons };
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
  /* v204 relative collapse: prev under 200 could still halve away */
  if (prevItems.length >= 100 &&
      items.length < prevItems.length * 0.5) /* v211 stale prev items still healthy: collapse gate stays */
    block.push(`pool collapsed ${prevItems.length} -> ${items.length}`);
  if (items.length < minViable && staleEscape && prevItems.length)
    warn.push(`pool shrank to ${items.length}, publishing best-effort (stale prev)`);
  /* v202 absolute hard floor: relative gate alone let quality
     ratchet down 14%/hour to near zero without ever blocking.
     The floor is size-independent: gating it on candidate>=100
     and a non-empty prev let a prev<200 / candidate<100 pool
     (or a first build with no prev at all) publish zero-enriched
     and become the new baseline. Small/stale pools still publish
     best-effort above the floor; below it they never publish. */
  const hardFloor =
    (!staleEscape && (ratio(stats.enriched, items.length) < 0.3 ||
      ratio(stats.media, items.length) < 0.15)) ||
    /* v204 stale-escape still has an absolute floor */
    (staleEscape &&
      (ratio(stats.enriched, items.length) < 0.15 ||
       ratio(stats.media, items.length) < 0.05));
  if (hardFloor)
    block.push(`quality below hard floor (enriched=${stats.enriched}/${items.length} media=${stats.media})`);
  if (absoluteBad && worse && !staleEscape)
    block.push(`quality materially worse than prev (enriched=${stats.enriched}/${items.length} media=${stats.media})`);
  else if (absoluteBad)
    warn.push(`quality below absolute bar (enriched=${stats.enriched}/${items.length} media=${stats.media}); publishing: ${staleEscape ? "stale prev" : "not worse than prev"}`);
  /* v218 feed composition gate: channel share / star median /
     new+fun hard floors / zh coverage. Hard floors block even
     in stale-escape (a pool with no new/fun lane or no zh is
     not the product); share/median/zh warn first, block only
     at egregious levels so hourly drift cannot freeze the pool. */
  if (items.length >= 100) {
    if (chanN(stats, "new") < 10)
      block.push(`composition: new lane ${chanN(stats, "new")} below hard floor 10`);
    if (chanN(stats, "fun") < 8)
      block.push(`composition: fun lane ${chanN(stats, "fun")} below hard floor 8`);
    for (const chan of ["today", "ai", "tools", "selfhosted"]) {
      const share = ratio(chanN(stats, chan), items.length);
      if (share > 0.75)
        block.push(`composition: ${chan} share ${(share * 100).toFixed(0)}% over 75%`);
      else if (share > 0.6)
        warn.push(`composition: ${chan} share ${(share * 100).toFixed(0)}% over 60%`);
    }
    if (stats.medianStars > 200000)
      block.push(`composition: median stars ${stats.medianStars} over 200k (mega-repo monoculture)`);
    else if (stats.medianStars > 100000)
      warn.push(`composition: median stars ${stats.medianStars} over 100k`);
    const zhShare = ratio(stats.zh, items.length);
    if (zhShare < 0.05)
      block.push(`composition: zh coverage ${(zhShare * 100).toFixed(1)}% below 5%`);
    else if (zhShare < 0.2)
      warn.push(`composition: zh coverage ${(zhShare * 100).toFixed(1)}% below 20%`);
  }
  return { block, warn, staleEscape, minViable, stats };
}

/* Cleaned-prev caliber, ONE source for build and checker: the
   checker used to run publishDecision against the RAW prev
   snapshot (duplicate channels inflating lane counts, dead and
   duplicate-name stock padding the baseline) while build ran it
   against sanitizePrevItems output, so the two gates could
   disagree on the same candidate. Cleaning = sanitize +
   name dedupe (build's byName caliber); a prev that loses
   >25% to quarantine is untrusted and ages into stale-escape;
   a future generated_at is a frozen pool, never fresh. */
export function cleanPrevPool(prev, now = Date.now()) {
  const rawItems = Array.isArray(prev?.items) ? prev.items : [];
  const clean = sanitizePrevItems(rawItems, now);
  const items = [...dedupeByName(clean.items).values()];
  const duplicates = clean.items.length - items.length;
  const reasons = { ...clean.reasons };
  if (duplicates) reasons["duplicate name"] = duplicates;
  const quarantined = clean.quarantined + duplicates;
  const untrusted = rawItems.length > 0 && quarantined / rawItems.length > 0.25;
  let prevAgeMs = now - (Date.parse(prev?.generated_at || "") || 0);
  if (prevAgeMs < 0) prevAgeMs = 24 * 3600000 + 1;
  if (untrusted) prevAgeMs = Math.max(prevAgeMs, 6 * 3600000 + 1);
  return { items, rawCount: rawItems.length, quarantined, reasons,
    untrusted, prevAgeMs };
}

/* Checker prev resolution: a damaged/missing prev snapshot must
   degrade to no-prev candidate review (schema + absolute floor),
   never fail the gate outright — one corrupt snapshot file froze
   every hourly refresh behind it. Returns prev=null plus the
   degrade reason; the caller warns loudly and still reviews the
   candidate. A usable prev comes back cleaned (cleanPrevPool),
   the same caliber build's publishDecision sees. */
export function parsePrevPool(raw, now = Date.now()) {
  if (raw == null) return { prev: null, prevAgeMs: Infinity,
    reason: "prev snapshot missing/unreadable" };
  let parsed;
  try { parsed = JSON.parse(raw); }
  catch (e) { return { prev: null, prevAgeMs: Infinity,
    reason: `prev snapshot invalid JSON: ${e.message}` }; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
      !Array.isArray(parsed.items) || !parsed.items.length)
    return { prev: null, prevAgeMs: Infinity,
      reason: "prev snapshot bad shape/empty items" };
  const cleaned = cleanPrevPool(parsed, now);
  if (!cleaned.items.length)
    return { prev: null, prevAgeMs: Infinity,
      reason: `prev snapshot all ${cleaned.rawCount} items quarantined` };
  return { prev: { generated_at: parsed.generated_at, items: cleaned.items },
    prevAgeMs: cleaned.prevAgeMs, reason: null, cleaned };
}

/* Enrich-only checkpoint snapshot, validated BEFORE it may land:
   checkpoints used to write the raw in-flight pool (duplicate
   names, unknown top fields inherited from prev, poison items,
   stale counters) straight over feed.json, so a kill mid-enrich
   left a pool the app/checker reject, and the final gate then
   failed on damage already on disk. Dedupe by name, strip to
   known top fields, slim, recount, quarantine poison items,
   then require schema + absolute quality floor; on any fail the
   caller keeps the previous pool and writes nothing. */
export function checkpointFeed(prev, items, now = Date.now(),
    { enrichStopped = null } = {}) {
  const snapItems = structuredClone(
    [...dedupeByName(items || []).values()]);
  const prevGen = Date.parse(prev?.generated_at || "") || now;
  for (const it of snapItems) if (!it.last_seen) it.last_seen = prevGen;
  slimPool(snapItems);
  const feed = { ...structuredClone(pickPoolTopFields(prev)),
    schema_version: POOL_SCHEMA_VERSION, build_kind: "enrich-only",
    enriched_only_at: new Date(now).toISOString(),
    /* stale full-build observations must not pose as current */
    search_ok: null, search_incomplete: null, search_evicted: null,
    verified_probed: null, verified_probe_stopped: null,
    verified_retained: null, verified_removed: null,
    enrich_stopped: enrichStopped, items: snapItems };
  if (!Array.isArray(feed.errors) ||
      feed.errors.some((e) => typeof e !== "string")) feed.errors = [];
  if (feed.warnings != null && (!Array.isArray(feed.warnings) ||
      feed.warnings.some((e) => typeof e !== "string"))) delete feed.warnings;
  recountFeed(feed);
  const dropped = quarantineCandidateItems(feed, { now });
  const text = JSON.stringify(feed);
  const schema = validatePool(feed, { now, bytes: byteLen(text) });
  const floor = publishDecision(feed, { items: [] }, Infinity);
  const fail = [...schema.fail, ...floor.block];
  return { feed: fail.length ? null : feed,
    text: fail.length ? null : text, fail, dropped, warn: floor.warn };
}

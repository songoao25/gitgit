/* gitgit-feed Worker — real-time public feed (Feed v1) + static pool.

   Endpoints (same origin gitgit.songsong.win):
   - GET /feed.json      legacy pool (KV mirror of main site/feed.json, raw fallback)
   - GET /api/fresh      legacy fresh supplement (KV fresh snapshot; no per-colo GitHub fanout)
   - GET /api/feed/v1    public revisioned feed (snapshot + ?since= delta)

   A 1-minute Cron Trigger refreshes the fresh snapshot from two public GitHub
   searches (only when content changes are written), and mirrors the main
   site/feed.json pool into KV whenever raw main is newer. D1 holds revision
   metadata + fresh-only rows + tombstones; KV holds the response payloads.

   Quota notes: Workers Free 100k req/day + 10ms CPU/invocation. The fresh
   pipeline reuses previously checked items and only runs the sensitive filter
   on changed/new ones; pool parsing happens only when raw's ETag changes. */
import { cleanDescription, scoreRepo, channelTags, normalizeRepo } from "../../site/functions/_lib/enrich.js";
import { filterSensitiveItems } from "../../site/functions/_lib/sensitive.js";

const RAW_FEED = "https://raw.githubusercontent.com/songoao25/gitgit/main/site/feed.json";
const SITE_HOST = "gitgit.songsong.win";
const DELTA_RETENTION = 300;
const TOMBSTONE_RETENTION = 600;
const FRESH_PER_PAGE = 10;
const FRESH_MAX = 24;
const POOL_MIN_ITEMS = 50;
const UPSTREAM_TIMEOUT_MS = 8000;

const FEED_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "public, max-age=60, stale-while-revalidate=300, stale-if-error=86400",
  "access-control-allow-origin": "*",
  "vary": "Accept-Encoding",
};

/* ---------- small pure helpers ---------- */
export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
export function parseSince(url) {
  const keys = [...url.searchParams.keys()];
  if (!keys.length) return { ok: true, since: null };
  if (keys.length !== 1 || keys[0] !== "since") return { ok: false };
  const raw = url.searchParams.get("since") || "";
  if (!/^\d{1,12}$/.test(raw)) return { ok: false };
  const n = Number(raw);
  if (!Number.isSafeInteger(n)) return { ok: false };
  return { ok: true, since: n };
}
function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });
}
function freshTextKey(it) {
  return [it.full_name || "", it.description || "", (it.topics || []).join(","),
    it.homepage || "", it.name || "", it.owner || "", it.language || "", it.license || ""].join("\u0001");
}
function rawTextKey(repo) {
  return freshTextKey({
    full_name: repo.full_name || "", description: repo.description || "",
    topics: repo.topics || [], homepage: repo.homepage || "",
    name: repo.name || "", owner: repo.owner?.login || "",
    language: repo.language || "",
    license: repo.license?.spdx_id && repo.license.spdx_id !== "NOASSERTION" ? repo.license.spdx_id : "",
  });
}
function freshContentHash(items) {
  return hashStr(JSON.stringify(items.map((it) => [
    it.id, it.full_name, it.description, it.hook, it.topics, it.channels,
    it.language, it.created_at, it.media_list || null, it.install || null,
  ])));
}
function buildFreshItem(repo, prev) {
  let it = null;
  if (prev && freshTextKey(prev) === rawTextKey(repo)) {
    it = { ...prev };
    it.stars = repo.stargazers_count ?? prev.stars ?? 0;
    it.forks = repo.forks_count ?? prev.forks ?? 0;
    it.pushed_at = repo.pushed_at || prev.pushed_at || null;
    it.created_at = repo.created_at || prev.created_at || null;
    it.channels = channelTags(it);
    it.rank_score = scoreRepo(it);
  } else {
    const norm = normalizeRepo(repo);
    norm.hook = cleanDescription(norm.description);
    norm.rank_score = scoreRepo(norm);
    norm.channels = channelTags(norm);
    norm.source_label = "fresh";
    if (filterSensitiveItems([norm]).length !== 1) return null;
    it = norm;
  }
  if (!it || it.id == null || !it.full_name) return null;
  return it;
}
/* Build the fresh-only list from raw GitHub search payloads.
   prevItems: previously stored fresh-only normalized items (for cheap reuse).
   poolIds: Set of string repo ids already present in the pool. */
export function makeFreshItems(rawLists, prevItems, poolIds) {
  const rawSeen = new Map();
  for (const list of rawLists) {
    for (const repo of list || []) {
      if (!repo?.id || !repo.full_name) continue;
      const key = String(repo.id);
      if (!rawSeen.has(key)) rawSeen.set(key, repo);
    }
  }
  const prevById = new Map((prevItems || []).map((it) => [String(it.id), it]));
  const byId = new Map();
  for (const [key, repo] of rawSeen) {
    const it = buildFreshItem(repo, prevById.get(key));
    if (it) byId.set(key, it);
  }
  const items = [...byId.values()].filter((it) => !poolIds.has(String(it.id))).slice(0, FRESH_MAX);
  return { items, hash: freshContentHash(items) };
}

/* ---------- D1 / KV helpers ---------- */
async function loadMeta(env) {
  try {
    const row = await env.DB.prepare("SELECT * FROM feed_v1_meta WHERE id = 1").first();
    return row || null;
  } catch (e) {
    console.error("feed-v1 loadMeta failed:", String(e));
    return null;
  }
}
async function loadFreshRows(env) {
  try {
    const { results } = await env.DB.prepare("SELECT id, full_name, changed_revision, body FROM feed_v1_fresh").all();
    return results || [];
  } catch {
    return [];
  }
}
function metaParams(m) {
  return [m.revision, m.generated_at, m.checked_at, m.stale ? 1 : 0, m.min_delta_since ?? 0,
    m.pool_etag || null, m.pool_hash || null, m.pool_generated_at || null, m.pool_ids || "[]",
    m.pool_checked_at || null, m.fresh_hash || null, m.fresh_generated_at || null,
    m.fresh_checked_at || null, m.last_error || null];
}
async function saveMeta(env, m) {
  await env.DB.prepare(
    "INSERT INTO feed_v1_meta (id, revision, generated_at, checked_at, stale, min_delta_since, " +
    "pool_etag, pool_hash, pool_generated_at, pool_ids, pool_checked_at, fresh_hash, " +
    "fresh_generated_at, fresh_checked_at, last_error) VALUES (1,?,?,?,?,?,?,?,?,?,?,?,?,?,?) " +
    "ON CONFLICT(id) DO UPDATE SET revision=excluded.revision, generated_at=excluded.generated_at, " +
    "checked_at=excluded.checked_at, stale=excluded.stale, min_delta_since=excluded.min_delta_since, " +
    "pool_etag=excluded.pool_etag, pool_hash=excluded.pool_hash, pool_generated_at=excluded.pool_generated_at, " +
    "pool_ids=excluded.pool_ids, pool_checked_at=excluded.pool_checked_at, fresh_hash=excluded.fresh_hash, " +
    "fresh_generated_at=excluded.fresh_generated_at, fresh_checked_at=excluded.fresh_checked_at, " +
    "last_error=excluded.last_error"
  ).bind(...metaParams(m)).run();
}

/* ---------- upstream fetches ---------- */
async function fetchRawPool(headers) {
  return fetch(RAW_FEED, {
    headers: { "User-Agent": "gitgit-feed/1.0", ...headers },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
}
async function fetchFreshRaw(env) {
  const iso = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
  const queries = ["created:>" + iso(3) + " stars:>50", "pushed:>" + iso(1) + " stars:>500"];
  const headers = {};
  if (env.GITHUB_TOKEN) headers.Authorization = "Bearer " + env.GITHUB_TOKEN;
  const out = [];
  let ok = 0;
  for (const q of queries) {
    try {
      const params = new URLSearchParams({ q, sort: "stars", order: "desc", per_page: String(FRESH_PER_PAGE) });
      const res = await fetch("https://api.github.com/search/repositories?" + params, {
        headers: { "User-Agent": "gitgit-feed/1.0", "Accept": "application/vnd.github+json", ...headers },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      if (!Array.isArray(data?.items)) continue;
      ok++;
      out.push(data.items);
    } catch { /* this query failed; partial must not delete */ }
  }
  if (ok !== queries.length) return null;
  return out;
}

/* Mirror raw main's pool into KV. Returns { ok, changed, pool } info.
   Conditional GET avoids parsing the 640KB pool unless raw actually changed. */
async function syncPool(env, meta) {
  const headers = {};
  if (meta?.pool_etag) headers["If-None-Match"] = meta.pool_etag;
  let res;
  try {
    res = await fetchRawPool(headers);
  } catch (e) {
    return { ok: false, changed: false, error: "pool fetch: " + String(e).slice(0, 120) };
  }
  if (res.status === 304) return { ok: true, changed: false };
  if (!res.ok) return { ok: false, changed: false, error: "pool status " + res.status };
  let text;
  try { text = await res.text(); } catch { return { ok: false, changed: false, error: "pool body" }; }
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, changed: false, error: "pool bad json" }; }
  if (!data || typeof data !== "object" || !Array.isArray(data.items) || data.items.length < POOL_MIN_ITEMS) {
    return { ok: false, changed: false, error: "pool invalid" };
  }
  const gen = Date.parse(data.generated_at || "");
  if (!Number.isFinite(gen)) return { ok: false, changed: false, error: "pool bad generated_at" };
  const etag = res.headers.get("etag") || null;
  const hash = hashStr(String(data.generated_at) + ":" + data.items.length + ":" + text.length);
  if (meta && meta.pool_hash === hash && meta.pool_generated_at === data.generated_at) {
    return { ok: true, changed: false, etag, pool: data, text };
  }
  return { ok: true, changed: true, etag, hash, pool: data, text };
}

/* Apply a changed fresh-only set: upsert rows, delete gone rows, tombstone only
   fresh-only removals (pool-backed ids are never tombstoned). */
async function applyFreshRows(env, prevRows, newItems, rev, poolIds) {
  const prevById = new Map(prevRows.map((r) => [String(r.id), r]));
  const newById = new Map(newItems.map((it) => [String(it.id), it]));
  const stmts = [];
  for (const it of newItems) {
    stmts.push(env.DB.prepare(
      "INSERT INTO feed_v1_fresh (id, full_name, changed_revision, body) VALUES (?,?,?,?) " +
      "ON CONFLICT(id) DO UPDATE SET full_name=excluded.full_name, " +
      "changed_revision=excluded.changed_revision, body=excluded.body"
    ).bind(String(it.id), it.full_name, rev, JSON.stringify(it)));
  }
  for (const [key, row] of prevById) {
    if (newById.has(key)) continue;
    stmts.push(env.DB.prepare("DELETE FROM feed_v1_fresh WHERE id = ?").bind(key));
    if (!poolIds.has(key)) {
      stmts.push(env.DB.prepare(
        "INSERT INTO feed_v1_tombstones (id, full_name, revision) VALUES (?,?,?) " +
        "ON CONFLICT(id) DO UPDATE SET full_name=excluded.full_name, revision=excluded.revision"
      ).bind(key, row.full_name || "", rev));
    }
  }
  if (rev > TOMBSTONE_RETENTION) {
    stmts.push(env.DB.prepare("DELETE FROM feed_v1_tombstones WHERE revision <= ?").bind(rev - TOMBSTONE_RETENTION));
  }
  if (stmts.length) await env.DB.batch(stmts);
}

/* Main scheduled sync. Returns a small summary for tests/logs. */
export async function sync(env, opts = {}) {
  const now = opts.now ?? Date.now();
  const nowIso = new Date(now).toISOString();
  let meta = await loadMeta(env);
  const prevRows = await loadFreshRows(env);
  const prevFresh = [];
  for (const r of prevRows) {
    try { prevFresh.push(JSON.parse(r.body)); } catch { /* skip corrupt */ }
  }
  const pool = await syncPool(env, meta);
  let kvPoolExists = false;
  if (!pool.ok) {
    try { kvPoolExists = !!(await env.FEED_KV.get("feed.json")); } catch { kvPoolExists = false; }
  }
  let freshItems = null;
  let freshHash = null;
  let freshOk = false;
  try {
    const rawLists = await fetchFreshRaw(env);
    if (rawLists) {
      const poolIds = meta ? new Set(JSON.parse(meta.pool_ids || "[]")) : new Set();
      const built = makeFreshItems(rawLists, prevFresh, poolIds);
      freshItems = built.items; freshHash = built.hash; freshOk = true;
    }
  } catch (e) { freshOk = false; }

  /* ---- bootstrap (no state yet) ---- */
  if (!meta) {
    let poolData = pool.ok && pool.pool ? pool.pool : null;
    let poolText = pool.ok && pool.changed ? pool.text : null;
    let poolEtag = pool.etag || null;
    let poolHash = pool.hash || null;
    if (!poolData) {
      try {
        const t = await env.FEED_KV.get("feed.json");
        if (t) { poolData = JSON.parse(t); poolText = t; }
      } catch { /* ignore */ }
    }
    if (!poolData) return { ok: false, error: "bootstrap: no pool" };
    if (!poolHash) poolHash = hashStr(String(poolData.generated_at) + ":" + poolData.items.length + ":" + (poolText || "").length);
    const poolIds = new Set(poolData.items.map((it) => String(it.id)));
    const revision = 1;
    if (poolText) {
      await env.FEED_KV.put("feed.json", poolText);
      await env.FEED_KV.put("feed-meta.json", JSON.stringify({
        generated_at: poolData.generated_at, etag: poolEtag, count: poolData.items.length,
      }));
    }
    let items = [];
    if (freshOk) {
      items = (freshItems || []).filter((it) => !poolIds.has(String(it.id)));
      freshHash = freshContentHash(items);
      await env.FEED_KV.put("fresh.json", JSON.stringify({ source: "fresh", generated_at: nowIso, items }));
      await applyFreshRows(env, [], items, revision, poolIds);
    }
    meta = {
      revision,
      generated_at: nowIso,
      checked_at: freshOk && pool.ok ? nowIso : null,
      stale: !(freshOk && pool.ok),
      min_delta_since: revision,
      pool_etag: poolEtag,
      pool_hash: poolHash,
      pool_generated_at: poolData.generated_at,
      pool_ids: JSON.stringify([...poolIds]),
      pool_checked_at: pool.ok ? nowIso : null,
      fresh_hash: freshOk ? freshHash : null,
      fresh_generated_at: freshOk ? nowIso : null,
      fresh_checked_at: freshOk ? nowIso : null,
      last_error: pool.ok ? (freshOk ? null : "fresh failed") : (pool.error || "pool failed"),
    };
    await saveMeta(env, meta);
    return { ok: true, revision, initialized: true, poolChanged: true, freshChanged: freshOk, stale: meta.stale };
  }

  /* ---- steady state ---- */
  let revision = meta.revision;
  let generatedAt = meta.generated_at;
  let poolChanged = false;
  let freshChanged = false;
  let poolIds = new Set(JSON.parse(meta.pool_ids || "[]"));
  let poolEtag = meta.pool_etag;
  let poolHash = meta.pool_hash;
  let poolGen = meta.pool_generated_at;
  let freshGeneratedAt = meta.fresh_generated_at;
  let poolCheckedAt = meta.pool_checked_at;
  let freshCheckedAt = meta.fresh_checked_at;
  let freshHashNow = meta.fresh_hash;

  if (pool.ok && pool.changed) {
    revision += 1;
    generatedAt = nowIso;
    poolChanged = true;
    poolEtag = pool.etag || null;
    poolHash = pool.hash;
    poolGen = pool.pool.generated_at;
    poolIds = new Set(pool.pool.items.map((it) => String(it.id)));
    await env.FEED_KV.put("feed.json", pool.text);
    await env.FEED_KV.put("feed-meta.json", JSON.stringify({
      generated_at: pool.pool.generated_at, etag: poolEtag, count: pool.pool.items.length,
    }));
    meta.min_delta_since = revision;
  } else if (pool.ok && !pool.changed && pool.pool) {
    poolEtag = pool.etag || meta.pool_etag;
    poolHash = meta.pool_hash || pool.hash;
    poolGen = pool.pool.generated_at || meta.pool_generated_at;
  }
  if (pool.ok) poolCheckedAt = nowIso;

  if (poolChanged) {
    for (const r of prevRows) {
      const key = String(r.id);
      if (poolIds.has(key)) {
        try { await env.DB.prepare("DELETE FROM feed_v1_fresh WHERE id = ?").bind(key).run(); } catch { /* later */ }
      }
    }
  }

  if (freshOk) {
    freshCheckedAt = nowIso;
    const currentItems = (freshItems || []).filter((it) => !poolIds.has(String(it.id)));
    const currentHash = freshContentHash(currentItems);
    if (currentHash !== meta.fresh_hash || !meta.fresh_hash) {
      revision += 1;
      generatedAt = nowIso;
      freshChanged = true;
      freshGeneratedAt = nowIso;
      await applyFreshRows(env, prevRows, currentItems, revision, poolIds);
      await env.FEED_KV.put("fresh.json", JSON.stringify({ source: "fresh", generated_at: nowIso, items: currentItems }));
      freshHashNow = currentHash;
    }
  }

  const freshStale = !freshOk;
  const poolStale = !(pool.ok || kvPoolExists);
  const stale = freshStale || poolStale;
  const checkedAt = stale ? meta.checked_at : nowIso;
  meta = {
    ...meta,
    revision,
    generated_at: generatedAt || nowIso,
    checked_at: checkedAt || nowIso,
    stale,
    min_delta_since: Math.max(meta.min_delta_since ?? 0, revision - DELTA_RETENTION),
    pool_etag: poolEtag,
    pool_hash: poolHash,
    pool_generated_at: poolGen,
    pool_ids: JSON.stringify([...poolIds]),
    pool_checked_at: poolCheckedAt,
    fresh_hash: freshHashNow || freshHash,
    fresh_generated_at: freshGeneratedAt,
    fresh_checked_at: freshCheckedAt,
    last_error: stale ? (freshStale ? "fresh failed" : (pool.error || "pool failed")) : null,
  };
  await saveMeta(env, meta);
  return { ok: true, revision, poolChanged, freshChanged, stale };
}

/* ---------- HTTP handlers ---------- */
function sameOriginish(request) {
  const sfs = request.headers.get("Sec-Fetch-Site");
  if (sfs === "same-origin" || sfs === "same-site") return true;
  if (request.headers.get("x-gitgit-fetch") === "1") return true;
  const origin = request.headers.get("Origin") || "";
  if (origin) { try { return new URL(origin).hostname === SITE_HOST; } catch { return false; } }
  return true; /* curl/probes/older WebViews; response is public data */
}

async function handleFeed(request, env) {
  try {
    let body = await env.FEED_KV.get("feed.json");
    let source = "kv";
    if (!body) {
      const raw = await fetchRawPool({});
      if (!raw.ok) return json({ error: "feed unavailable", generated_at: null }, 503);
      body = await raw.text();
      source = "raw-fallback";
    }
    let meta = null;
    try { meta = JSON.parse((await env.FEED_KV.get("feed-meta.json")) || "null"); } catch { meta = null; }
    let etag = meta?.etag || null;
    if (!etag) {
      try { const g = JSON.parse(body); etag = g?.generated_at ? '"g-' + Date.parse(g.generated_at) + '"' : null; } catch { /* ignore */ }
    }
    if (etag && request.headers.get("If-None-Match") === etag) {
      return new Response(null, { status: 304, headers: { etag, "cache-control": FEED_HEADERS["cache-control"], "x-feed-source": source } });
    }
    const headers = { ...FEED_HEADERS, "x-feed-source": source };
    if (etag) headers.etag = etag;
    return new Response(request.method === "HEAD" ? null : body, { status: 200, headers });
  } catch (e) {
    console.error("feed handler:", String(e));
    return json({ error: "feed unavailable", generated_at: null }, 503);
  }
}

async function handleFresh(request, env) {
  try {
    const body = await env.FEED_KV.get("fresh.json");
    if (body) {
      return new Response(body, { headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "access-control-allow-origin": "*",
        "x-feed-source": "fresh-kv",
      } });
    }
    return json({ source: "fresh", generated_at: new Date().toISOString(), items: [], partial: true }, 200);
  } catch (e) {
    return json({ source: "fresh", generated_at: new Date().toISOString(), items: [], partial: true }, 200);
  }
}

function publicItem(it) {
  if (!it || it.id == null || !it.full_name) return null;
  const { changed_revision, ...rest } = it;
  return rest;
}

async function handleV1(request, env) {
  const url = new URL(request.url);
  if (!sameOriginish(request)) return json({ error: "cross-origin" }, 403);
  const parsed = parseSince(url);
  if (!parsed.ok) return json({ error: "bad param" }, 400);
  const since = parsed.since;
  let meta;
  try { meta = await loadMeta(env); } catch { meta = null; }
  if (!meta || !meta.revision) return json({ error: "feed unavailable" }, 503);
  const revision = meta.revision;
  const base = {
    schema: 1,
    revision,
    generated_at: meta.generated_at,
    checked_at: meta.checked_at,
    stale: !!meta.stale,
  };
  const wantSnapshot = since === null || since > revision || since < (meta.min_delta_since ?? 0);
  if (wantSnapshot) {
    let poolText;
    try { poolText = await env.FEED_KV.get("feed.json"); } catch { poolText = null; }
    let poolData = null;
    if (poolText) { try { poolData = JSON.parse(poolText); } catch { poolData = null; } }
    if (!poolData || !Array.isArray(poolData.items)) return json({ error: "feed unavailable" }, 503);
    let fresh = [];
    try {
      const rawF = await env.FEED_KV.get("fresh.json");
      if (rawF) { const d = JSON.parse(rawF); if (Array.isArray(d?.items)) fresh = d.items; }
    } catch { fresh = []; }
    const poolIds = new Set(poolData.items.map((it) => String(it.id)));
    const merged = [...poolData.items];
    for (const it of fresh) if (it && it.id != null && !poolIds.has(String(it.id))) merged.push(publicItem(it));
    const body = { ...base, base_revision: null, items: merged, removed_ids: [] };
    return new Response(JSON.stringify(body), { headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=5",
      "access-control-allow-origin": "*",
      "vary": "Accept-Encoding",
    } });
  }
  let rows = [], tombs = [];
  try {
    const r = await env.DB.prepare("SELECT body FROM feed_v1_fresh WHERE changed_revision > ? ORDER BY changed_revision, id").bind(since).all();
    rows = r.results || [];
    const t = await env.DB.prepare("SELECT id FROM feed_v1_tombstones WHERE revision > ?").bind(since).all();
    tombs = t.results || [];
  } catch (e) {
    return json({ error: "feed unavailable" }, 503);
  }
  const items = [];
  for (const row of rows) {
    try { const it = publicItem(JSON.parse(row.body)); if (it) items.push(it); } catch { /* skip corrupt */ }
  }
  const removed = [];
  for (const t of tombs) {
    const n = Number(t.id);
    if (Number.isSafeInteger(n)) removed.push(n);
  }
  const body = { ...base, base_revision: since, items, removed_ids: removed };
  return new Response(JSON.stringify(body), { headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "public, max-age=0, s-maxage=5",
    "access-control-allow-origin": "*",
  } });
}

async function handleRefresh(request, env) {
  /* Operator-triggered sync (secret header). Used for first boot / catch-up
     after a deploy; the cron trigger remains the normal automatic path. */
  const want = env.FEED_ADMIN_KEY || "";
  const got = request.headers.get("x-feed-admin") || "";
  if (!want || got.length !== want.length || got !== want) return json({ error: "not found" }, 404);
  try {
    const r = await sync(env);
    return json({ ok: true, ...r });
  } catch (e) {
    return json({ ok: false, error: String(e).slice(0, 300) }, 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/api/feed/v1/refresh") {
      return handleRefresh(request, env);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "method not allowed" }, 405, { allow: "GET, HEAD" });
    }
    if (url.pathname === "/feed.json") return handleFeed(request, env);
    if (url.pathname === "/api/fresh") return handleFresh(request, env);
    if (url.pathname === "/api/feed/v1") return handleV1(request, env);
    return json({ error: "not found" }, 404);
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil((async () => {
      try {
        const r = await sync(env);
        console.log("feed-v1 sync", JSON.stringify(r));
      } catch (e) {
        console.error("feed-v1 sync failed", String(e));
      }
    })());
  },
};

/* gitgit /api/feed — realtime-first hybrid recommendation.
   Every batch draws live from GitHub Search: a per-channel query pool,
   seeded-random query + GitHub page (1-5) + sort rotation, so different
   users/moments/batches get different combinations — never a fixed daily
   list. Identical query draws are merged through a 90s KV cache
   (stale-while-revalidate to 5min) to respect GitHub Search rate limits
   (10/min unauthenticated, 30/min with GITHUB_SEARCH_TOKEN secret if set).
   Enrichment (hook/demo media) is on-demand: KV/snapshot hit used inline,
   misses fall back to the description and are enriched async via
   waitUntil without blocking the feed. The 6h snapshot is ONLY a fallback
   when GitHub is unreachable/rate-limited. Response labels source
   (live/cache/snapshot/seed) + generated_at honestly. */
import { getSession, getStarred, json, GH_HEADERS } from "../_lib/session.js";
import { cleanDescription, scoreRepo, channelTags, normalizeRepo, parseReadme } from "../_lib/enrich.js";

const DAY = 86400000;
const iso = (d) => new Date(Date.now() - d * DAY).toISOString().slice(0, 10);
const PAGE_SIZE = 12;
const CACHE_FRESH_MS = 90 * 1000;
const CACHE_STALE_MS = 5 * 60 * 1000;

const CHANNELS = ["recommend", "today", "new", "ai", "selfhosted", "tools", "fun", "python", "typescript", "rust", "go", "hot"];

/* Query pools: [query, sort] — sort "" means best match. */
const POOLS = {
  recommend: () => [
    [`stars:>500 pushed:>${iso(14)}`, "stars"],
    [`created:>${iso(60)} stars:>100`, "stars"],
    [`topic:ai-agent stars:>100 pushed:>${iso(30)}`, "updated"],
    [`topic:self-hosted stars:>300 pushed:>${iso(60)}`, "stars"],
    [`topic:developer-tools stars:>300 pushed:>${iso(30)}`, "updated"],
    [`stars:>2000 pushed:>${iso(7)}`, "updated"],
    [`topic:cli stars:>200 pushed:>${iso(30)}`, "stars"],
    [`created:>${iso(21)} stars:>50`, ""],
    [`topic:llm stars:>200 pushed:>${iso(30)}`, "stars"],
    [`topic:game stars:>300 pushed:>${iso(60)}`, "stars"],
  ],
  today: () => [
    [`pushed:>${iso(7)} stars:>200 created:>${iso(365)}`, "updated"],
    [`created:>${iso(30)} stars:>50`, "stars"],
    [`pushed:>${iso(3)} stars:>500`, "stars"],
    [`created:>${iso(14)} stars:>30`, "updated"],
  ],
  new: () => [
    [`created:>${iso(30)} stars:>20`, "stars"],
    [`created:>${iso(14)} stars:>10`, "updated"],
    [`created:>${iso(60)} stars:>100`, "stars"],
    [`created:>${iso(7)} stars:>5`, ""],
  ],
  ai: () => [
    [`topic:llm stars:>100 pushed:>${iso(60)}`, "stars"],
    [`topic:ai-agent stars:>50 pushed:>${iso(30)}`, "updated"],
    [`topic:machine-learning stars:>300 pushed:>${iso(60)}`, "stars"],
    [`topic:rag stars:>50 pushed:>${iso(60)}`, "updated"],
    [`topic:mcp stars:>50 pushed:>${iso(30)}`, "stars"],
  ],
  selfhosted: () => [
    [`topic:self-hosted stars:>100 pushed:>${iso(90)}`, "stars"],
    [`topic:homelab stars:>50 pushed:>${iso(90)}`, "updated"],
    [`topic:selfhosted stars:>50`, "stars"],
  ],
  tools: () => [
    [`topic:developer-tools stars:>100 pushed:>${iso(60)}`, "stars"],
    [`topic:cli stars:>200 pushed:>${iso(60)}`, "updated"],
    [`topic:terminal stars:>100 pushed:>${iso(60)}`, "stars"],
    [`topic:productivity stars:>100 pushed:>${iso(90)}`, "updated"],
  ],
  fun: () => [
    [`topic:game stars:>200 pushed:>${iso(90)}`, "stars"],
    [`topic:creative-coding stars:>50`, "updated"],
    [`topic:generative-art stars:>50`, "stars"],
    [`topic:emulator stars:>100 pushed:>${iso(90)}`, "stars"],
  ],
  python: () => [
    [`language:Python stars:>300 pushed:>${iso(30)}`, "stars"],
    [`language:Python created:>${iso(90)} stars:>50`, "updated"],
  ],
  typescript: () => [
    [`language:TypeScript stars:>300 pushed:>${iso(30)}`, "stars"],
    [`language:TypeScript created:>${iso(90)} stars:>50`, "updated"],
  ],
  rust: () => [
    [`language:Rust stars:>200 pushed:>${iso(30)}`, "stars"],
    [`language:Rust created:>${iso(90)} stars:>30`, "updated"],
  ],
  go: () => [
    [`language:Go stars:>200 pushed:>${iso(30)}`, "stars"],
    [`language:Go created:>${iso(90)} stars:>30`, "updated"],
  ],
};
POOLS.hot = POOLS.recommend;

const SEED = [
  ["facebook/react", "The library for web and native user interfaces.", 228000, 46000, "JavaScript"],
  ["microsoft/vscode", "Visual Studio Code", 164000, 29000, "TypeScript"],
  ["ollama/ollama", "Get up and running with large language models.", 130000, 10000, "Go"],
  ["immich-app/immich", "High performance self-hosted photo and video management solution.", 60000, 4000, "TypeScript"],
].map(([full, description, stars, forks, language]) => ({
  full_name: full, name: full.split("/")[1], owner: full.split("/")[0],
  avatar: `https://github.com/${full.split("/")[0]}.png?size=80`,
  description, hook: description, media: null, stars, forks, language,
  topics: [], license: null, created_at: null, pushed_at: null,
  url: `https://github.com/${full}`, channels: ["recommend"], score: 50,
}));

function hashNum(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 2246822519); h ^= h >>> 16;
  return h >>> 0;
}
const hashRand = (str) => (hashNum(str) % 10000) / 10000;

async function ghSearch(env, q, sort, ghPage) {
  const params = new URLSearchParams({ q, per_page: "30", page: String(ghPage) });
  if (sort) { params.set("sort", sort); params.set("order", "desc"); }
  const headers = { ...GH_HEADERS };
  if (env.GITHUB_SEARCH_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_SEARCH_TOKEN}`;
  const res = await fetch(`https://api.github.com/search/repositories?${params}`, { headers });
  if (!res.ok) return { ok: false, status: res.status, items: [] };
  const data = await res.json();
  return { ok: true, status: 200, items: data.items || [] };
}

function shapeAll(repos, channel) {
  return repos.map((r) => {
    const it = normalizeRepo(r, channel);
    it.hook = cleanDescription(it.description);
    it.score = scoreRepo(it);
    it.channels = channelTags(it);
    return it;
  });
}

/* One seeded draw: pick query + GitHub page from the pool. KV merges
   identical draws for 90s (fresh) / 5min (stale-while-revalidate). */
async function drawBatch(env, channel, seed, page, waitUntil) {
  const pool = POOLS[channel]();
  const pick = hashNum(`${seed}:${channel}:${page}`);
  const [q, sort] = pool[pick % pool.length];
  const ghPage = 1 + (Math.floor(pick / pool.length) % 5);
  const cacheKey = `feedcache:${hashNum(`${channel}|${q}|${sort}|${ghPage}`).toString(36)}`;

  let cached = null;
  if (env.GITGIT_KV) {
    try {
      const raw = await env.GITGIT_KV.get(cacheKey);
      if (raw) cached = JSON.parse(raw);
    } catch { /* live below */ }
  }
  const refresh = async () => {
    const r = await ghSearch(env, q, sort, ghPage);
    if (!r.ok || !r.items.length) return null;
    const payload = { items: shapeAll(r.items, channel), generated_at: new Date().toISOString() };
    if (env.GITGIT_KV) {
      try { await env.GITGIT_KV.put(cacheKey, JSON.stringify(payload), { expirationTtl: 3600 }); } catch { /* quota */ }
    }
    return payload;
  };

  if (cached) {
    const age = Date.now() - Date.parse(cached.generated_at);
    if (age < CACHE_FRESH_MS) return { ...cached, source: "cache" };
    if (age < CACHE_STALE_MS) {
      if (waitUntil) waitUntil(refresh().catch(() => {}));
      return { ...cached, source: "cache" };
    }
  }
  const live = await refresh().catch(() => null);
  if (live) return { ...live, source: "live" };
  if (cached) return { ...cached, source: "cache" }; // rate-limited: stale beats blank
  return null;
}

async function snapshotFallback(env, channel) {
  if (!env.GITGIT_KV) return null;
  try {
    const raw = await env.GITGIT_KV.get("snapshot:v2");
    if (!raw) return null;
    const snap = JSON.parse(raw);
    let items = snap.items || [];
    if (channel !== "recommend" && channel !== "hot") {
      const filtered = items.filter((it) => (it.channels || []).includes(channel));
      if (filtered.length >= 8) items = filtered;
    }
    if (!items.length) return null;
    return { items, source: "snapshot", generated_at: snap.generated_at };
  } catch { return null; }
}

/* On-demand enrichment: KV enrich cache + snapshot media inline; misses
   enriched async (README fetch) and written back, never blocking. */
async function enrichPage(env, items, waitUntil) {
  if (!env.GITGIT_KV) return;
  let snapIndex = null;
  const misses = [];
  for (const it of items) {
    try {
      const raw = await env.GITGIT_KV.get(`enrich:${it.full_name}`);
      if (raw) {
        const e = JSON.parse(raw);
        if (e.media) it.media = e.media;
        if (e.hook) it.hook = e.hook;
        if (e.install) it.install = e.install;
        continue;
      }
    } catch { /* miss */ }
    misses.push(it);
  }
  if (misses.length) {
    try {
      const raw = await env.GITGIT_KV.get("snapshot:v2");
      if (raw) snapIndex = new Map((JSON.parse(raw).items || []).map((i) => [i.full_name, i]));
    } catch { /* no snapshot */ }
    for (const it of misses) {
      const hit = snapIndex?.get(it.full_name);
      if (hit?.media) it.media = hit.media;
      if (hit?.hook) it.hook = hit.hook;
    }
  }
  const todo = misses.filter((it) => !it.media).slice(0, 6);
  if (todo.length && waitUntil) {
    waitUntil((async () => {
      for (const it of todo) {
        try {
          const branch = it.default_branch || "main";
          const res = await fetch(`https://raw.githubusercontent.com/${it.full_name}/${branch}/README.md`,
            { headers: { "User-Agent": GH_HEADERS["User-Agent"] } });
          if (!res.ok) continue;
          const parsed = parseReadme((await res.text()).slice(0, 200000), it.full_name, branch);
          await env.GITGIT_KV.put(`enrich:${it.full_name}`, JSON.stringify({
            media: parsed.media, hook: parsed.hook, install: parsed.install,
            enriched_at: new Date().toISOString(),
          }), { expirationTtl: 7 * 86400 });
        } catch { /* next batch retries */ }
      }
    })());
  }
}

function orderItems(items, channel, seed, personal, langPref) {
  const now = Date.now();
  const scored = items.map((it) => {
    let w = (it.score || scoreRepo(it, now)) * (0.55 + 0.9 * hashRand(`${seed}:${channel}:${it.full_name}`));
    if (channel === "today" && it.created_at) {
      const age = Math.max(1, (now - Date.parse(it.created_at)) / DAY);
      w += Math.min(40, Math.log10(it.stars / age + 1) * 18);
    }
    if (personal) {
      const langW = it.language ? (personal.langs[it.language.toLowerCase()] || 0) : 0;
      const topicW = (it.topics || []).reduce((n, t) => n + (personal.topics[t] || 0), 0);
      w *= 1 + Math.min(0.5, langW * 0.04) + Math.min(0.3, topicW * 0.02);
    }
    if (langPref && it.language) {
      const lp = langPref[it.language.toLowerCase()] || 0;
      w *= Math.max(0.4, 1 + lp * 0.08);
    }
    if (!it.media) w *= 0.94;
    return { it, w };
  }).sort((a, b) => b.w - a.w);

  const out = [];
  const pool = scored.map((s) => s.it);
  while (pool.length) {
    let idx = pool.findIndex((it) => {
      const prev = out[out.length - 1];
      const prev2 = out[out.length - 2];
      if (prev && it.owner === prev.owner) return false;
      if (prev && prev2 && it.language && it.language === prev.language && it.language === prev2.language) return false;
      return true;
    });
    if (idx < 0) idx = 0;
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

function slim(it) {
  const { summary, last_seen, default_branch, ...rest } = it;
  return rest;
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const waitUntil = context.waitUntil?.bind(context);
  const url = new URL(request.url);
  let channel = url.searchParams.get("channel") || "recommend";
  if (!CHANNELS.includes(channel)) channel = "recommend";
  const page = Math.min(Math.max(parseInt(url.searchParams.get("page") || "1", 10) || 1, 1), 50);
  const seed = (url.searchParams.get("seed") || `${Date.now()}-${Math.random()}`).slice(0, 64);
  const exclude = new Set((url.searchParams.get("exclude") || "").split(",").filter(Boolean).slice(0, 120));
  let langPref = null;
  try { langPref = JSON.parse(url.searchParams.get("lp") || "null"); } catch { langPref = null; }

  /* Two independent draws merged: richer mix, still ≤2 search calls,
     usually KV-cache hits after the first user of the minute. */
  let batch = null;
  try {
    const draws = await Promise.all([
      drawBatch(env, channel, seed, page, waitUntil),
      drawBatch(env, channel, `${seed}#b`, page, waitUntil),
    ]);
    const ok = draws.filter(Boolean);
    if (ok.length) {
      const seenNames = new Set();
      const items = [];
      for (const d of ok) for (const it of d.items) {
        if (!seenNames.has(it.full_name)) { seenNames.add(it.full_name); items.push(it); }
      }
      batch = {
        items,
        source: ok.some((d) => d.source === "live") ? "live" : "cache",
        generated_at: ok.map((d) => d.generated_at).sort().pop(),
      };
    }
  } catch { batch = null; }

  if (!batch || batch.items.length < 6) {
    const snap = await snapshotFallback(env, channel);
    if (snap && (!batch || snap.items.length > batch.items.length)) batch = snap;
  }
  if (!batch || !batch.items.length) {
    batch = { items: SEED, source: "seed", generated_at: null };
  }

  let items = batch.items.filter((it) => !exclude.has(it.full_name));
  if (items.length < 6) items = batch.items; // exclusion exhausted the draw; reshuffle instead of blank

  let personal = null;
  const sess = await getSession(env, request);
  if (sess) {
    try {
      personal = await getStarred(env, sess);
      const starredSet = new Set(personal.names);
      const unstarred = items.filter((it) => !starredSet.has(it.full_name));
      if (unstarred.length >= 6) items = unstarred;
    } catch { personal = null; }
  }

  const ordered = orderItems(items, channel, `${seed}:${page}`, personal, langPref);
  const pageItems = ordered.slice(0, PAGE_SIZE);
  await enrichPage(env, pageItems, waitUntil).catch(() => {});

  return json({
    channel, page, seed,
    source: batch.source,
    generated_at: batch.generated_at,
    personalized: !!personal,
    total: ordered.length,
    has_more: batch.source !== "seed",
    items: pageItems.map(slim),
  }, 200, { "Cache-Control": "private, no-store" });
}

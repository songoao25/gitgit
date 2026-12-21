/* GET /api/topic?topic=llm&seed= — realtime vertical feed for one topic
   (or language: prefix lang:Python). Seeded page draw + 90s KV cache. */
import { json, GH_HEADERS } from "../_lib/session.js";
import { cleanDescription, scoreRepo, channelTags, normalizeRepo } from "../_lib/enrich.js";

function hashNum(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const topic = (url.searchParams.get("topic") || "").trim().slice(0, 60);
  if (!/^[\w:+-]+$/.test(topic)) return json({ error: "bad topic" }, 400);
  const seed = (url.searchParams.get("seed") || "1").slice(0, 64);
  const ghPage = 1 + (hashNum(`${seed}:${topic}`) % 4);
  const sort = ["stars", "updated", "stars"][hashNum(seed + topic) % 3];

  const cacheKey = `topic:${topic.toLowerCase()}:${sort}:${ghPage}`;
  if (env.GITGIT_KV) {
    try {
      const cached = await env.GITGIT_KV.get(cacheKey);
      if (cached) return json({ ...JSON.parse(cached), source: "cache" });
    } catch { /* live */ }
  }
  const q = topic.startsWith("lang:")
    ? `language:${topic.slice(5)} stars:>50`
    : `topic:${topic.toLowerCase()} stars:>20`;
  const headers = { ...GH_HEADERS };
  if (env.GITHUB_SEARCH_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_SEARCH_TOKEN}`;
  const params = new URLSearchParams({ q, sort, order: "desc", per_page: "30", page: String(ghPage) });
  let res;
  try {
    res = await fetch(`https://api.github.com/search/repositories?${params}`, { headers });
  } catch {
    return json({ error: "network", message: "GitHub 暂时连不上" }, 502);
  }
  if (res.status === 403 || res.status === 429) {
    return json({ error: "rate_limited", message: "刷得太快被 GitHub 限流了，等一分钟" }, 429);
  }
  if (!res.ok) return json({ error: `github ${res.status}` }, 502);
  const data = await res.json();
  let snapIndex = new Map();
  if (env.GITGIT_KV) {
    try {
      const raw = await env.GITGIT_KV.get("snapshot:v2");
      if (raw) snapIndex = new Map((JSON.parse(raw).items || []).map((i) => [i.full_name, i]));
    } catch { /* none */ }
  }
  const payload = {
    topic,
    generated_at: new Date().toISOString(),
    items: (data.items || []).map((r) => {
      const it = normalizeRepo(r);
      const hit = snapIndex.get(it.full_name);
      it.media = hit?.media || null;
      it.hook = hit?.hook || cleanDescription(it.description);
      it.score = scoreRepo(it);
      it.channels = channelTags(it);
      return it;
    }),
  };
  if (env.GITGIT_KV) {
    try { await env.GITGIT_KV.put(cacheKey, JSON.stringify(payload), { expirationTtl: 90 }); } catch { /* quota */ }
  }
  return json({ ...payload, source: "live" });
}

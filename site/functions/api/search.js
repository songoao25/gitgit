/* GET /api/search?q=&type=repos|users|topics — realtime GitHub Search,
   2-min KV cache merges identical queries; rate limit -> 429 human error. */
import { json, GH_HEADERS } from "../_lib/session.js";
import { cleanDescription, scoreRepo, channelTags, normalizeRepo } from "../_lib/enrich.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 80);
  const type = ["repos", "users", "topics"].includes(url.searchParams.get("type"))
    ? url.searchParams.get("type") : "repos";
  if (!q) return json({ error: "empty_query" }, 400);

  const cacheKey = `search:${type}:${q.toLowerCase()}`;
  if (env.GITGIT_KV) {
    try {
      const cached = await env.GITGIT_KV.get(cacheKey);
      if (cached) return json({ ...JSON.parse(cached), source: "cache" });
    } catch { /* live */ }
  }

  const headers = { ...GH_HEADERS };
  if (env.GITHUB_SEARCH_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_SEARCH_TOKEN}`;
  const ghQ = type === "topics" ? `topic:${q.replace(/\s+/g, "-").toLowerCase()}` : q;
  const endpoint = type === "users" ? "users" : "repositories";
  const params = new URLSearchParams({ q: ghQ, per_page: "30" });
  if (type !== "users") { params.set("sort", "stars"); params.set("order", "desc"); }

  let res;
  try {
    res = await fetch(`https://api.github.com/search/${endpoint}?${params}`, { headers });
  } catch {
    return json({ error: "network", message: "GitHub 暂时连不上，稍后再搜" }, 502);
  }
  if (res.status === 403 || res.status === 429) {
    return json({ error: "rate_limited", message: "搜得太快被 GitHub 限流了，等一分钟再试" }, 429);
  }
  if (!res.ok) return json({ error: `github ${res.status}`, message: "搜索没成功，换个词试试" }, 502);
  const data = await res.json();

  let payload;
  if (type === "users") {
    payload = {
      type, q,
      users: (data.items || []).map((u) => ({
        login: u.login, avatar: u.avatar_url, type: u.type, url: u.html_url,
      })),
    };
  } else {
    payload = {
      type, q,
      items: (data.items || []).map((r) => {
        const it = normalizeRepo(r);
        it.hook = cleanDescription(it.description);
        it.score = scoreRepo(it);
        it.channels = channelTags(it);
        return it;
      }),
    };
  }
  payload.generated_at = new Date().toISOString();
  if (env.GITGIT_KV) {
    try { await env.GITGIT_KV.put(cacheKey, JSON.stringify(payload), { expirationTtl: 120 }); } catch { /* quota */ }
  }
  return json({ ...payload, source: "live" });
}

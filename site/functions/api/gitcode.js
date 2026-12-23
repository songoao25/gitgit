/* v216 GitCode partition: anonymous public search API
   (api.gitcode.com/api/v5/search?type=repo, docs allow anonymous).
   Server proxy: sensitive guard + rate brake + edge cache +
   normalize. Read-only public data, attribution via web_url. */
import { json, strictQuery, privateGetAllowed, chargeIp, rateLimitedResponse } from "../_lib/session.js";
import { sensitiveHit, filterSensitiveItems } from "../_lib/search-guard.js";

export async function onRequestGet({ request }) {
  if (!privateGetAllowed(request)) return json({ error: "cross-origin" }, 403);
  const q = strictQuery(request, { q: {} });
  const kw = (q?.get("q") || "").trim().slice(0, 60);
  if (!q || !kw) return json({ error: "bad q" }, 400);
  const retry = chargeIp(request, "light", 4);
  if (retry !== null) return rateLimitedResponse(retry);
  if (sensitiveHit(kw)) return json({ items: [] }, 200, [["Cache-Control", "no-store"]]);
  const url = "https://api.gitcode.com/api/v5/search?type=repo&s=star&o=desc&p=1&pp=20&q="
    + encodeURIComponent(kw);
  let data = null;
  for (let i = 0; i < 2 && !data; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8000) });
      if (r.ok) data = await r.json().catch(() => null);
    } catch { /* retry once */ }
  }
  if (!data) return json({ error: "gitcode_unreachable" }, 502);
  const items = filterSensitiveItems((data.content || []).map((c) => ({
    full_name: c.path_with_namespace || "",
    name: c.name || c.path || "",
    owner: c.namespace || "",
    description: c.description || "",
    language: c.main_language || c.language || "",
    stars: c.star_count || 0,
    forks: c.forks_count || 0,
    url: c.web_url || "",
    avatar: c.avatar_url || "",
    topics: [],
    source: "gitcode",
  })).filter((it) => it.full_name && it.url.startsWith("https://gitcode.com/")));
  return json({ items }, 200, [["Cache-Control",
    "public, max-age=300, s-maxage=1800, stale-while-revalidate=3600"]]);
}

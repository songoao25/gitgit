/* GET /api/gh?p=<path> — v212 CN mirror backup: browser-direct
   api.github.com is unstable on mainland networks (login echo /
   following / search / detail fail while the static pool works).
   Allowlisted read-only public paths are fetched server-side via
   Cloudflare (reachable) with one retry + edge cache. No token,
   no private data: login/mutations stay on official session APIs. */
import { json, ghFetch, strictQuery, privateGetAllowed, getSession, chargeIp, rateLimitedResponse } from "../_lib/session.js";
import { sensitiveHit, filterSensitiveItems } from "../_lib/search-guard.js";

const ALLOW = [
  /^\/repos\/[\w.-]+\/[\w.-]+$/,
  /^\/users\/[\w-]+$/,
  /^\/users\/[\w-]+\/(repos|starred)(\?[^#]*)?$/,
  /^\/search\/(repositories|users)(\?[^#]*)?$/,
];

export async function onRequestGet({ request, env }) {
  if (!privateGetAllowed(request)) return json({ error: "cross-origin" }, 403);
  const sess = await getSession(env, request).catch(() => null);
  const q = strictQuery(request, { p: {} });
  const p = q?.get("p") || "";
  if (!q || p.length > 600 || p.includes("..") || !ALLOW.some((re) => re.test(p)))
    return json({ error: "bad path" }, 400);
  /* v214 search限流: proxy had no brake; search costs 6, reads 2 */
  const retry = chargeIp(request, "light", p.startsWith("/search/") ? 6 : 2);
  if (retry !== null) return rateLimitedResponse(retry);
  /* v215 political-sensitive search: query hit -> empty result,
     friendly, list never revealed; result items filtered too */
  if (p.startsWith("/search/")) {
    let sq = "";
    try { sq = new URL("https://x" + p).searchParams.get("q") || ""; } catch {}
    if (sensitiveHit(sq))
      return json({ total_count: 0, incomplete_results: false, items: [] }, 200,
        [["Cache-Control", "no-store"]]);
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await ghFetch(sess?.token || null, p, { timeoutMs: 6000 });
    if (r.ok) {
      const data = await r.json().catch(() => null);
      if (data === null) continue;
      if (p.startsWith("/search/") && Array.isArray(data.items)) {
        data.items = filterSensitiveItems(data.items);
        data.total_count = data.items.length;
      }
      return json(data, 200, [["Cache-Control",
        "public, max-age=60, s-maxage=300, stale-while-revalidate=600"]]);
    }
    if (r.status !== 502 && r.status !== 503) return json({ error: "github" }, r.status === 404 ? 404 : 502);
  }
  return json({ error: "github_unreachable" }, 502);
}

/* GET /api/fresh — v300 anonymous minute-level increment.
   维护者: hourly pool is not realtime. Signed-in users get
   /api/live-feed on their own quota; anonymous users get this:
   two FIXED GitHub searches (no user input, sensitive filter
   server-side) behind the edge Cache API, so every visitor in a
   colo shares one copy and upstream runs at most once per
   FRESH_TTL_S per colo. Anonymous GitHub search from CF egress
   is often rate-limited (v257 note in gh.js): on upstream
   failure serve the stale copy if any, else an empty list with
   a short negative cache — the client silently keeps the pool,
   never an error toast for a supplement. */
import { json, ghFetch, strictQuery, privateGetAllowed, chargeIp,
  rateLimitedResponse, makeDeadline, envCacheKey } from "../_lib/session.js";
import { cleanDescription, scoreRepo, channelTags, normalizeRepo }
  from "../_lib/enrich.js";
import { filterSensitiveItems } from "../_lib/sensitive.js";

export const FRESH_TTL_S = 180; /* v300: ≤3min anonymous latency */
const NEG_TTL_S = 60;
const CACHE_PATH = "/api/fresh?v300"; /* #30 env-namespaced key */

async function buildFresh() {
  const deadline = makeDeadline(8000);
  const iso = (d) => new Date(Date.now() - d * 864e5)
    .toISOString().slice(0, 10);
  const queries = [
    `created:>${iso(3)} stars:>50`,   /* brand-new, already loved */
    `pushed:>${iso(1)} stars:>500`,   /* hot today */
  ];
  const byName = new Map();
  let ok = 0;
  await Promise.all(queries.map(async (q) => {
    const params = new URLSearchParams({ q, sort: "stars",
      order: "desc", per_page: "20" });
    const res = await ghFetch(null, `/search/repositories?${params}`,
      { deadline });
    if (!res.ok) return;
    const data = await res.json().catch(() => null);
    if (!Array.isArray(data?.items)) return;
    ok++;
    for (const r of data.items)
      if (r?.full_name && !byName.has(r.full_name))
        byName.set(r.full_name, r);
  }));
  if (!ok) return null; /* upstream dead/rate-limited: caller degrades */
  const items = filterSensitiveItems([...byName.values()].map((repo) => {
    const it = normalizeRepo(repo);
    it.hook = cleanDescription(it.description);
    it.rank_score = scoreRepo(it);
    it.channels = channelTags(it);
    it.source_label = "fresh";
    return it;
  })).slice(0, 30);
  return { source: "fresh", generated_at: new Date().toISOString(),
    items };
}

export async function onRequestGet({ request, env, waitUntil }) {
  if (!privateGetAllowed(request))
    return json({ error: "cross-origin" }, 403);
  const q = strictQuery(request, {});
  if (!q || q.size) return json({ error: "bad param" }, 400);
  const retry = chargeIp(request, "light", 1);
  if (retry !== null) return rateLimitedResponse(retry);
  const cache = caches.default;
  const key = new Request(envCacheKey(env, CACHE_PATH));
  const hit = await cache.match(key).catch(() => null);
  if (hit) return hit;
  const fresh = await buildFresh().catch(() => null);
  if (!fresh) {
    /* negative cache: one upstream attempt per colo per minute,
       empty supplement, client keeps pool silently */
    const neg = json({ source: "fresh",
      generated_at: new Date().toISOString(), items: [],
      partial: true }, 200,
      [["Cache-Control",
        `public, max-age=0, s-maxage=${NEG_TTL_S}`]]);
    waitUntil(cache.put(key, neg.clone()).catch(() => {}));
    return neg;
  }
  const res = json(fresh, 200, [["Cache-Control",
    `public, max-age=60, s-maxage=${FRESH_TTL_S}, ` +
    `stale-while-revalidate=${FRESH_TTL_S}`]]);
  waitUntil(cache.put(key, res.clone()).catch(() => {}));
  return res;
}

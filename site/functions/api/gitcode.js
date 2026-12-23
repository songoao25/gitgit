/* v216 GitCode partition: anonymous public search API.
   v218 hardening: ONE total budget shared by retries (was
   2x8s serial = 16s against a 10s client), status-aware retry
   (429/5xx retry once, other 4xx fail fast, 429 surfaces as
   rate_limited), strict upstream shape validation (content must
   be an array of objects with typed fields — a maintenance-page
   JSON used to map into garbage items), URL host allowlist for
   web_url/avatar (https gitcode.com / *.gitcode.com only), and
   pagination (p=1..5, has_more) so search can page this source. */
import { json, strictQuery, privateGetAllowed, chargeIp, rateLimitedResponse, makeDeadline } from "../_lib/session.js";
import { sensitiveHit, filterSensitiveItems } from "../_lib/sensitive.js";

const str = (v, max = 300) => typeof v === "string" ? v.slice(0, max) : "";
const num = (v) => Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
function gitcodeUrl(v) {
  try {
    const u = new URL(str(v, 600));
    if (u.protocol !== "https:") return "";
    if (u.hostname !== "gitcode.com" && !u.hostname.endsWith(".gitcode.com"))
      return "";
    if (u.username || u.password) return "";
    return u.href;
  } catch { return ""; }
}
export function normalizeGitcode(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  if (!Array.isArray(data.content)) return null;
  const items = [];
  for (const c of data.content) {
    if (!c || typeof c !== "object" || Array.isArray(c)) continue;
    const url = gitcodeUrl(c.web_url);
    const full = str(c.path_with_namespace, 160);
    if (!url || !/^[\w.-]+\/[\w.-]+$/.test(full)) continue;
    items.push({
      full_name: full,
      name: str(c.name || c.path, 120),
      owner: str(c.namespace, 80) || full.split("/")[0],
      description: str(c.description, 400),
      language: str(c.main_language || c.language, 40),
      stars: num(c.star_count), forks: num(c.forks_count),
      url, avatar: gitcodeUrl(c.avatar_url),
      topics: [], source: "gitcode",
    });
  }
  return items;
}

export async function onRequestGet({ request }) {
  if (!privateGetAllowed(request)) return json({ error: "cross-origin" }, 403);
  const q = strictQuery(request, { q: {}, p: "plain" });
  const kw = [...(q?.get("q") || "").trim()].slice(0, 60).join(""); /* v219 codepoints */
  const page = q?.has("p") ? Number(q.get("p")) : 1;
  if (!q || !kw || !Number.isInteger(page) || page < 1 || page > 5)
    return json({ error: "bad q" }, 400);
  const retry = chargeIp(request, "light", 4);
  if (retry !== null) return rateLimitedResponse(retry);
  if (sensitiveHit(kw))
    return json({ items: [], page, has_more: false, source: "gitcode" },
      200, [["Cache-Control", "private, no-store"], ["Vary", "Cookie"]]);
  const url = "https://api.gitcode.com/api/v5/search?type=repo&s=star&o=desc&pp=20&p="
    + page + "&q=" + encodeURIComponent(kw);
  const deadline = makeDeadline(7000); /* client timeout 10s */
  let lastStatus = 502;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (deadline.remaining() <= 300) break;
    try {
      const r = await fetch(url, { headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(Math.max(50,
          Math.min(4500, deadline.remaining()))) });
      lastStatus = r.status;
      if (r.ok) {
        const data = await r.json().catch(() => null);
        const items = normalizeGitcode(data);
        if (items === null) { lastStatus = 502; continue; }
        const seenNames = new Set();
        const deduped = items.filter((i) =>
          !seenNames.has(i.full_name) && seenNames.add(i.full_name));
        /* v219 relevance: exact name > prefix > name contains >
           description contains, stars only tiebreak (搜啥出啥) */
        const needle = kw.toLowerCase();
        const rank = (i) => {
          const n = i.name.toLowerCase(), f = i.full_name.toLowerCase();
          if (n === needle || f === needle) return 0;
          if (n.startsWith(needle)) return 1;
          if (n.includes(needle) || f.includes(needle)) return 2;
          if ((i.description || "").toLowerCase().includes(needle)) return 3;
          return 4;
        };
        const filtered = filterSensitiveItems(deduped)
          .sort((a, b) => rank(a) - rank(b) || b.stars - a.stars);
        return json({ items: filtered, page,
          has_more: (Array.isArray(data.content) &&
            data.content.length >= 20) && page < 5, source: "gitcode" },
          200, [["Cache-Control",
            "public, max-age=300, s-maxage=1800, stale-while-revalidate=3600"]]);
      }
      if (r.status !== 429 && r.status < 500) break; /* 4xx: no retry */
    } catch { lastStatus = 502; }
  }
  if (lastStatus === 429) return rateLimitedResponse(60);
  return json({ error: "gitcode_unreachable" }, 502,
    [["Cache-Control", "private, no-store"]]);
}

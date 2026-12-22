/* GET /api/profile?login=x — signed-in profile data on the user's own
   GitHub quota (5000/hr) via the thin session proxy, instead of the
   visitor-IP unauthenticated 60/hr that rate-limits profile pages.
   Returns raw GitHub shapes; client shaping stays single-source. */
import { json, getSession, ghFetch } from "../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const login = new URL(request.url).searchParams.get("login") || "";
  /* v160: real GitHub login charset (no underscore, no edge hyphen),
     same rule as /api/follow — one login system site-wide */
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(login)) {
    return json({ error: "bad login" }, 400);
  }
  /* v137 profile calibre: repos/starred paginate to 300, counts in UI
     use public_repos, not loaded-page length. */
  const pages = async (path) => {
    const out = [];
    for (let n = 1; n <= 3; n++) {
      const r = await ghFetch(sess.token, `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${n}`);
      if (!r.ok) { if (n === 1) throw Object.assign(new Error(`github ${r.status}`), { status: r.status }); break; }
      const batch = await r.json().catch(() => null);
      if (!Array.isArray(batch)) { if (n === 1) throw Object.assign(new Error("github shape"), { status: 502 }); break; }
      out.push(...batch);
      if (batch.length < 100) break;
    }
    return out;
  };
  const [uR, reposR, starredR, followR] = await Promise.allSettled([
    ghFetch(sess.token, `/users/${login}`),
    pages(`/users/${login}/repos?sort=pushed`),
    pages(`/users/${login}/starred`),
    ghFetch(sess.token, `/user/following/${login}`),
  ]);
  const body = async (r) => {
    if (r.status !== "fulfilled") return null;
    if (Array.isArray(r.value)) return r.value;
    if (!r.value.ok) return null;
    return r.value.json().catch(() => null); /* v158: bad JSON = partial, not 500 */
  };
  const [user, repos, starred] = await Promise.all([body(uR), body(reposR), body(starredR)]);
  const statusOf = (r) => (r.status === "fulfilled" ? (r.value.status || 200) : (r.reason?.status || 0));
  const rateLimited = [uR, reposR, starredR].some((r) => [403, 429].includes(statusOf(r)));
  if (!user && !repos && !starred) {
    const status = statusOf(uR) || 502;
    return json({ error: `github ${status}`, rate_limited: rateLimited },
      status === 404 ? 404 : 502);
  }
  /* Per-section ok flags: a failed repos/starred call must NOT be
     masked as an empty list, or the client overwrites cached
     forks/starred with [] and the tabs look empty/rate-limited. */
  return json({
    user, repos: repos || [], starred: starred || [],
    user_ok: !!user, repos_ok: !!repos, starred_ok: !!starred,
    rate_limited: rateLimited,
    is_following: followR.status === "fulfilled" && followR.value.status === 204,
    partial: !user || !repos || !starred,
  });
}

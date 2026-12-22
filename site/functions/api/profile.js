/* GET /api/profile?login=x — signed-in profile data on the user's own
   GitHub quota (5000/hr) via the thin session proxy, instead of the
   visitor-IP unauthenticated 60/hr that rate-limits profile pages.
   Returns raw GitHub shapes; client shaping stays single-source. */
import { json, getSession, ghFetch, validLogin } from "../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const login = new URL(request.url).searchParams.get("login") || "";
  /* v167: one login system site-wide (session.js validLogin) */
  if (!validLogin(login)) {
    return json({ error: "bad login" }, 400);
  }
  /* v137 profile calibre: repos/starred paginate to 300, counts in UI
     use public_repos, not loaded-page length. */
  const pages = async (path) => {
    const url = (n) => `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${n}`;
    const first = await ghFetch(sess.token, url(1));
    if (!first.ok) throw Object.assign(new Error(`github ${first.status}`), { status: first.status });
    const batch1 = await first.json().catch(() => null);
    if (!Array.isArray(batch1)) throw Object.assign(new Error("github shape"), { status: 502 });
    if (batch1.length < 100) return { items: batch1, partial: false };
    /* v179: page count from the Link header (getStarred v177 system),
       remaining pages in parallel — serial 3-page chains could run
       ~24s past the client timeout and burn quota on dead results.
       A failed later page keeps earlier pages (partial), never []. */
    const last = Number(/<[^>]*[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(
      first.headers.get("link") || "")?.[1] || 1);
    let partial = last > 3;
    const rest = await Promise.all(
      Array.from({ length: Math.min(last, 3) - 1 }, (_, i) => i + 2).map(async (n) => {
        const r = await ghFetch(sess.token, url(n));
        if (!r.ok) { partial = true; return []; } /* v181 later-page failure is partial, not complete */
        const b = await r.json().catch(() => null);
        if (!Array.isArray(b)) { partial = true; return []; }
        return b;
      }));
    return { items: batch1.concat(...rest), partial };
  };
  const [uR, reposR, starredR, followR] = await Promise.allSettled([
    ghFetch(sess.token, `/users/${login}`),
    pages(`/users/${login}/repos?sort=pushed`),
    pages(`/users/${login}/starred`),
    ghFetch(sess.token, `/user/following/${login}`),
  ]);
  const body = async (r) => {
    if (r.status !== "fulfilled") return null;
    if (r.value && Array.isArray(r.value.items)) return r.value;
    if (!r.value.ok) return null;
    return r.value.json().catch(() => null); /* v158: bad JSON = partial, not 500 */
  };
  const [user, reposP, starredP] = await Promise.all([body(uR), body(reposR), body(starredR)]);
  const repos = reposP?.items || null, starred = starredP?.items || null;
  const pagesPartial = !!(reposP?.partial || starredP?.partial);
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
    follow_unknown: !(followR.status === "fulfilled" && [204, 404].includes(followR.value.status)),
    partial: !user || !repos || !starred || pagesPartial,
  });
}

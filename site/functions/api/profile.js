/* GET /api/profile?login=x — signed-in profile data on the user's own
   GitHub quota (5000/hr) via the thin session proxy, instead of the
   visitor-IP unauthenticated 60/hr that rate-limits profile pages.
   Returns raw GitHub shapes; client shaping stays single-source. */
import { json, getSession, ghFetch } from "../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const login = new URL(request.url).searchParams.get("login") || "";
  if (!/^[\w-]{1,39}$/.test(login)) return json({ error: "bad login" }, 400);
  const [uR, reposR, starredR, followR] = await Promise.allSettled([
    ghFetch(sess.token, `/users/${login}`),
    ghFetch(sess.token, `/users/${login}/repos?per_page=100&sort=pushed`),
    ghFetch(sess.token, `/users/${login}/starred?per_page=60`),
    ghFetch(sess.token, `/user/following/${login}`),
  ]);
  const body = async (r) => (r.status === "fulfilled" && r.value.ok ? r.value.json() : null);
  const [user, repos, starred] = await Promise.all([body(uR), body(reposR), body(starredR)]);
  const statusOf = (r) => (r.status === "fulfilled" ? r.value.status : 0);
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

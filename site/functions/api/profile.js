/* GET /api/profile?login=x — signed-in profile data on the user's own
   GitHub quota (5000/hr) via the thin session proxy, instead of the
   visitor-IP unauthenticated 60/hr that rate-limits profile pages.
   v183: private expensive GET (same-origin proof, single-flight +
   30s uid-keyed cache), unified GitHub error contract (dead token
   is 401, never a 502/empty profile), and slimmed payloads — raw
   GitHub repo objects are ~5-10KB each and 600 of them made a
   multi-MB response; only the fields the client shaping reads
   survive, in the same shape it already consumes. */
import {
  json, ghFetch, validLogin, strictQuery, sessionGate, coalescePrivate, tokenSlot,
  githubError, githubFailure, isRateLimited, retryAfterSeconds,
} from "../_lib/session.js";

function slimUser(u) {
  if (!u || typeof u !== "object") return null;
  return {
    id: u.id ?? null, login: u.login, name: u.name ?? null,
    avatar_url: u.avatar_url || "", bio: typeof u.bio === "string" ? u.bio.slice(0, 500) : null,
    followers: u.followers || 0, following: u.following || 0,
    public_repos: u.public_repos || 0, html_url: u.html_url || "",
    created_at: u.created_at || null, type: u.type || "User",
  };
}
function slimRepo(r) {
  if (!r?.full_name) return null;
  const homepage = typeof r.homepage === "string" &&
    /^https?:\/\//.test(r.homepage) && r.homepage.length <= 2048
    ? r.homepage : null;
  return {
    id: r.id ?? null, full_name: r.full_name, name: r.name,
    owner: { login: r.owner?.login || r.full_name.split("/")[0],
      avatar_url: r.owner?.avatar_url || "" },
    description: typeof r.description === "string" ? r.description.slice(0, 500) : null,
    stargazers_count: r.stargazers_count || 0, forks_count: r.forks_count || 0,
    language: r.language || null,
    topics: Array.isArray(r.topics) ? r.topics.filter((t) => typeof t === "string").slice(0, 20) : [],
    license: r.license?.spdx_id ? { spdx_id: r.license.spdx_id } : null,
    created_at: r.created_at || null, pushed_at: r.pushed_at || null,
    default_branch: r.default_branch || "main",
    html_url: r.html_url || `https://github.com/${r.full_name}`,
    homepage, fork: !!r.fork,
  };
}

export async function onRequestGet({ request, env }) {
  const q = strictQuery(request, { login: "plain" });
  if (!q || q.size !== 1 || !validLogin(q.get("login")))
    return json({ error: "bad login" }, 400);
  const gate = await sessionGate(env, request, { privateGet: true });
  if (gate.response) return gate.response;
  const login = q.get("login");
  return coalescePrivate(`profile:${await tokenSlot(gate.sess)}:${login.toLowerCase()}`, 0 /* v185 single-flight only: cross-isolate replay after logout */,
    () => profile(gate.sess, login));
}

async function profile(sess, login) {
  /* v137 profile calibre: repos/starred paginate to 300, counts in UI
     use public_repos, not loaded-page length. */
  const pages = async (path) => {
    const url = (n) => `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${n}`;
    const first = await ghFetch(sess.token, url(1));
    if (!first.ok) throw githubFailure(first);
    const batch1 = await first.json().catch(() => null);
    if (!Array.isArray(batch1)) throw Object.assign(new Error("github shape"), { status: 502 });
    if (batch1.length < 100) return { items: batch1, partial: false };
    /* v179: page count from the Link header, remaining pages in
       parallel. A failed later page keeps earlier pages (partial);
       a 401 later page is a dead token and propagates. */
    const last = Number(/<[^>]*[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(
      first.headers.get("link") || "")?.[1] || 1);
    let partial = last > 3;
    let rateFailure = null;
    const rest = await Promise.all(
      Array.from({ length: Math.min(last, 3) - 1 }, (_, i) => i + 2).map(async (n) => {
        const r = await ghFetch(sess.token, url(n));
        if (!r.ok) {
          if (r.status === 401) throw githubFailure(r);
          partial = true;
          if (isRateLimited(r)) rateFailure = r;
          return [];
        }
        const b = await r.json().catch(() => null);
        if (!Array.isArray(b)) { partial = true; return []; }
        return b;
      }));
    return { items: batch1.concat(...rest), partial, rateFailure };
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
    return r.value.json().catch(() => null);
  };
  const [userRaw, reposP, starredP] = await Promise.all([body(uR), body(reposR), body(starredR)]);
  const user = slimUser(userRaw);
  const repos = reposP ? reposP.items.map(slimRepo).filter(Boolean) : null;
  const starred = starredP ? starredP.items.map(slimRepo).filter(Boolean) : null;
  const pagesPartial = !!(reposP?.partial || starredP?.partial);
  /* Failure evidence from every section, for the contract. */
  const failures = [];
  if (uR.status === "fulfilled" && !uR.value.ok) failures.push(uR.value);
  for (const r of [reposR, starredR]) {
    if (r.status === "rejected" && r.reason?.status) failures.push(r.reason);
    if (r.status === "fulfilled" && r.value?.rateFailure) failures.push(r.value.rateFailure);
  }
  const dead = failures.find((f) => f.status === 401);
  if (dead) return githubError(dead); /* dead token, never partial-empty */
  const rate = failures.find((f) => isRateLimited(f) || f.rateLimited);
  const rateLimited = !!rate;
  const retryAfter = rate
    ? (rate.headers ? retryAfterSeconds(rate.headers) : rate.retryAfter ?? null)
    : null;
  if (!user && !repos && !starred) {
    /* 404 user / 429 / 422 / 502 — the contract, not blanket 502.
       Client keys its not-found state off the status. */
    const primary = failures.find((f) => f.status === 404) || rate || failures[0] || 502;
    return githubError(primary, { rate_limited: rateLimited, retry_after: retryAfter });
  }
  /* Per-section ok flags: a failed repos/starred call must NOT be
     masked as an empty list. */
  return json({
    user, repos: repos || [], starred: starred || [],
    user_ok: !!user, repos_ok: !!repos, starred_ok: !!starred,
    rate_limited: rateLimited, retry_after: retryAfter,
    is_following: followR.status === "fulfilled" && followR.value.status === 204,
    follow_unknown: !(followR.status === "fulfilled" && [204, 404].includes(followR.value.status)),
    partial: !user || !repos || !starred || pagesPartial,
  });
}

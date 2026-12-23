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
  json, ghFetch, validLogin, strictQuery, sessionGate, attachGate, coalescePrivate, tokenSlot,
  githubError, githubFailure, isRateLimited, maxRetryAfter, retryAfterSeconds,
  makeDeadline, HANDLER_BUDGET_MS,
} from "../_lib/session.js";
import { safeHomepage, safeAvatar } from "../_lib/enrich.js"; /* v200 one URL gate */
import { filterSensitiveItems } from "../_lib/sensitive.js";

function slimUser(u) {
  if (!u || typeof u !== "object") return null;
  return {
    id: u.id ?? null, login: u.login, name: u.name ?? null,
    avatar_url: safeAvatar(u.avatar_url, u.login), bio: typeof u.bio === "string" ? u.bio.slice(0, 500) : null,
    followers: Number.isFinite(u.followers) ? u.followers : null,
    following: Number.isFinite(u.following) ? u.following : null,
    public_repos: Number.isFinite(u.public_repos) ? u.public_repos : null,
    html_url: `https://github.com/${u.login}`,
    created_at: u.created_at || null, type: u.type || "User",
  };
}
function slimRepo(r) {
  if (!r?.full_name) return null;
  const ownerLogin = r.owner?.login || r.full_name.split("/")[0];
  return {
    id: r.id ?? null, full_name: r.full_name, name: r.name,
    owner: { login: ownerLogin,
      avatar_url: safeAvatar(r.owner?.avatar_url, ownerLogin) },
    description: typeof r.description === "string" ? r.description.slice(0, 500) : null,
    stargazers_count: Number.isFinite(r.stargazers_count) ? r.stargazers_count : null,
    forks_count: Number.isFinite(r.forks_count) ? r.forks_count : null,
    language: r.language || null,
    topics: Array.isArray(r.topics) ? r.topics.filter((t) => typeof t === "string").slice(0, 20) : [],
    license: r.license?.spdx_id ? { spdx_id: r.license.spdx_id } : null,
    created_at: r.created_at || null, pushed_at: r.pushed_at || null,
    default_branch: r.default_branch || "main",
    html_url: `https://github.com/${r.full_name}`,
    homepage: safeHomepage(r.homepage), fork: !!r.fork,
  };
}

export async function onRequestGet({ request, env }) {
  const q = strictQuery(request, { login: "plain" });
  if (!q || q.size !== 1 || !validLogin(q.get("login")))
    return json({ error: "bad login" }, 400);
  const gate = await sessionGate(env, request, { privateGet: true });
  if (gate.response) return gate.response;
  const login = q.get("login");
  return attachGate(await coalescePrivate(`profile:${await tokenSlot(gate.sess)}:${login.toLowerCase()}`, 0 /* v185 single-flight only: cross-isolate replay after logout */,
    () => profile(gate.sess, login),
    { uid: gate.sess.uid, charges: [["read", 10]] /* v200 worst-case upstream 10 */ }), gate);
}

async function profile(sess, login) {
  const deadline = makeDeadline(HANDLER_BUDGET_MS.profile); /* v191 */
  /* v137 profile calibre: repos/starred paginate to 300, counts in UI
     use public_repos, not loaded-page length. */
  const pages = async (path) => {
    const url = (n) => `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${n}`;
    const first = await ghFetch(sess.token, url(1), { deadline });
    if (!first.ok) throw githubFailure(first);
    const batch1 = await first.json().catch(() => null);
    if (!Array.isArray(batch1)) throw Object.assign(new Error("github shape"), { status: 502 });
    if (batch1.length < 100)
      return { items: batch1, partial: false, truncated: false };
    /* v179: page count from the Link header, remaining pages in
       parallel. A failed later page keeps earlier pages (partial);
       a 401 later page is a dead token and propagates. */
    let last = Number(/<[^>]*[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(
      first.headers.get("link") || "")?.[1] || 0);
    /* v187: a full first page with no Link header is NOT proof of
       exactly 100 — probe like getStarred instead of silently
       truncating (the two pagers disagreed). */
    if (!last) last = 4; /* probe to cap+1 to learn truncation */
    let partial = false;
    let truncated = last > 3;
    let rateFailure = null;
    const rest = await Promise.all(
      Array.from({ length: Math.min(last, 3) - 1 }, (_, i) => i + 2).map(async (n) => {
        const r = await ghFetch(sess.token, url(n), { deadline });
        if (!r.ok) {
          if (r.status === 401) throw githubFailure(r);
          partial = true;
          if (isRateLimited(r) && (!rateFailure || (retryAfterSeconds(r.headers) ?? 0) > (retryAfterSeconds(rateFailure.headers) ?? 0))) rateFailure = r; /* v211 max retry */
          return [];
        }
        const b = await r.json().catch(() => null);
        if (!Array.isArray(b)) { partial = true; return []; }
        return b;
      }));
    const all = batch1.concat(...rest);
    /* v187 page drift (push/star mid-pagination) duplicates rows;
       dedupe by full_name, first occurrence wins. A probe page 4
       (no-Link path) only proves truncation, never ships items. */
    const seen = new Set(); const items = [];
    for (const r of all) {
      const k = String(r?.full_name || "").toLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k); items.push(r);
      if (items.length >= 300) break;
    }
    if (all.length > 300) truncated = true;
    /* v190 no-Link probe path preset truncated=true; a short total
       (<300, not partial) proves not truncated — 150 repos reported
       shown=total yet truncated. */
    if (!partial && all.length < 300) truncated = false;
    if (truncated && last === 4 && all.length === 300) {
      /* exactly-300 vs >300 with no Link: one 1-item probe decides,
         never misreport truncation (same class as exactly-500). */
      try {
        const probe = await ghFetch(sess.token,
          `${path}${path.includes("?") ? "&" : "?"}per_page=1&page=301`, { deadline });
        if (probe.ok) {
          const b = await probe.json().catch(() => null);
          if (Array.isArray(b)) truncated = b.length > 0;
        }
      } catch { /* keep truncated=true, honest upper bound */ }
    }
    return { items, partial, truncated, rateFailure };
  };
  const [uR, reposR, starredR, followR] = await Promise.allSettled([
    ghFetch(sess.token, `/users/${login}`, { deadline }),
    pages(`/users/${login}/repos?sort=pushed`),
    pages(`/users/${login}/starred`),
    ghFetch(sess.token, `/user/following/${login}`, { deadline }),
  ]);
  const body = async (r) => {
    if (r.status !== "fulfilled") return null;
    if (r.value && Array.isArray(r.value.items)) return r.value;
    if (!r.value.ok) return null;
    return r.value.json().catch(() => null);
  };
  const [userRaw, reposP, starredP] = await Promise.all([body(uR), body(reposR), body(starredR)]);
  const user = slimUser(userRaw);
  const repos = reposP ? filterSensitiveItems(reposP.items.map(slimRepo).filter(Boolean)) : null; /* v218 */
  const starred = starredP ? filterSensitiveItems(starredP.items.map(slimRepo).filter(Boolean)) : null;
  const pagesPartial = !!(reposP?.partial || starredP?.partial);
  const pagesTruncated = !!(reposP?.truncated || starredP?.truncated); /* v187 */
  /* Failure evidence from every section, for the contract. */
  const failures = [];
  if (uR.status === "fulfilled" && !uR.value.ok) failures.push(uR.value);
  /* v200 follow check joins the same contract: its 401 is a dead
     token, its 429 is rate_limited, its failure is partial —
     it used to vanish, leaving follow_state:null beside a fake
     is_following:false and partial:false. 404 = not following. */
  const followKnown = followR.status === "fulfilled" &&
    [204, 404].includes(followR.value.status);
  if (followR.status === "fulfilled" && !followKnown) failures.push(followR.value);
  if (followR.status === "rejected" && followR.reason?.status) failures.push(followR.reason);
  for (const r of [reposR, starredR]) {
    if (r.status === "rejected" && r.reason?.status) failures.push(r.reason);
    if (r.status === "fulfilled" && r.value?.rateFailure) failures.push(r.value.rateFailure);
  }
  const dead = failures.find((f) => f.status === 401);
  if (dead) return githubError(dead); /* dead token, never partial-empty */
  const rate = failures.find((f) => isRateLimited(f) || f.rateLimited);
  const rateLimited = !!rate;
  const retryAfter = maxRetryAfter(failures); /* v203 */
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
    is_following: followKnown ? followR.value.status === 204 : null,
    follow_unknown: !followKnown,
    /* v187 section contract: partial (failure) and truncated (cap)
       are different facts; the client must not conflate or drop
       them. follow_state is tri-state, unknown is never false. */
    follow_state: followR.status === "fulfilled" && followR.value.status === 204 ? true
      : followR.status === "fulfilled" && followR.value.status === 404 ? false : null,
    sections: {
      user: { ok: !!user },
      repos: { ok: !!repos, partial: !!reposP?.partial,
        truncated: !!reposP?.truncated, shown: repos?.length || 0,
        total: user?.public_repos ?? null },
      starred: { ok: !!starred, partial: !!starredP?.partial,
        truncated: !!starredP?.truncated, shown: starred?.length || 0 },
      follow: { ok: followKnown,
        state: followKnown ? followR.value.status === 204 : null },
    },
    truncated: pagesTruncated,
    partial: !user || !repos || !starred || pagesPartial || !followKnown,
  });
}

/* GET /api/following-feed — latest works from authors the signed-in user
   follows on GitHub, queried live (following list + repository search). */
import {
  json, ghFetch, strictQuery, sessionGate, attachGate, coalescePrivate, tokenSlot,
  githubError, isRateLimited, maxRetryAfter,
  makeDeadline, HANDLER_BUDGET_MS,
} from "../_lib/session.js";
import { isPublicRepository, cleanDescription, scoreRepo, channelTags, normalizeRepo } from "../_lib/enrich.js";
import { filterSensitiveItems } from "../_lib/sensitive.js";

/* v183 private expensive GET: same-origin proof, single-flight +
   20s uid-keyed cache, unified GitHub error contract. */
export async function onRequestGet({ request, env }) {
  const q = strictQuery(request, {});
  if (!q || q.size) return json({ error: "bad param" }, 400);
  const gate = await sessionGate(env, request, { privateGet: true });
  if (gate.response) return gate.response;
  return attachGate(await coalescePrivate(`following:${await tokenSlot(gate.sess)}`, 0 /* v185 single-flight only: cross-isolate replay after logout */,
    () => followingFeed(gate.sess),
    { uid: gate.sess.uid, charges: [["read", 1], ["search", 6]] }), gate); /* v203 core=1 list call, was overcharged 4 */
}

async function followingFeed(sess) {
  const deadline = makeDeadline(HANDLER_BUDGET_MS.following); /* v191 */
  const followingRes = await ghFetch(sess.token, "/user/following?per_page=50", { deadline });
  if (!followingRes.ok) return githubError(followingRes);
  const rawFollowing = await followingRes.json().catch(() => null); /* v159 shape guard */
  if (!Array.isArray(rawFollowing)) return json({ error: "github shape" }, 502); /* v181 */
  const following = rawFollowing
    .map((u) => u?.login).filter((l) => /^[\w-]+$/.test(l || ""));
  if (!following.length) {
    /* audit: same contract as the populated path — the empty
       shape used to omit partial/truncated/rate_limited/
       retry_after, so clients could not tell "follows nobody"
       from a truncated/rate-limited read. */
    return json({ source: "live", generated_at: new Date().toISOString(),
      items: [], has_following: false, partial: false, truncated: false,
      rate_limited: false, retry_after: null });
  }

  /* Five 39-character logins fit GitHub search. Repeated user qualifiers form a union. */
  const chunks = [];
  for (let i = 0; i < Math.min(following.length, 30); i += 5) {
    chunks.push(following.slice(i, i + 5));
  }
  const byName = new Map();
  /* v179: chunks in parallel — serial 1+6 upstream calls could take
     ~32s worst case, past the client's 9s timeout, burning search
     quota on results nobody receives. */
  let chunksOk = 0; let incomplete = false; /* v186 */
  const failures = [];
  await Promise.all(chunks.map(async (chunk) => {
    const q = chunk.map((login) => `user:${login}`).join(" ");
    const params = new URLSearchParams({ q, sort: "updated", order: "desc", per_page: "30" });
    /* v161: search goes through ghFetch too — one upstream system,
       network failure is a 502 branch, never a throw */
    const res = await ghFetch(sess.token, `/search/repositories?${params}`, { deadline });
    if (!res.ok) { failures.push(res); return; }
    const data = await res.json().catch(() => null); /* v159 shape guard */
    if (Array.isArray(data?.items) && !data.incomplete_results) chunksOk++; /* v185 */
    else if (Array.isArray(data?.items)) { incomplete = true; chunksOk++; /* v186 keep items, partial — was discarded as 502 */ }
    else failures.push(new Response(null,{status:502}));
    for (const r of Array.isArray(data?.items) ? data.items : []) {
      if (isPublicRepository(r) && r.full_name && !byName.has(r.full_name)) byName.set(r.full_name, r);
    }
  }));

  /* Client borrows demo media/hooks from the static feed pool. */
  const items = filterSensitiveItems([...byName.values()]
    .sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at))
    .map((r) => {
      const it = normalizeRepo(r);
      it.hook = cleanDescription(it.description);
      it.rank_score = scoreRepo(it); /* v200 internal rank */
      it.channels = channelTags(it);
      return it;
    })).slice(0, 40); /* v219 filter before truncate */
  /* v183: dead token in a search chunk is 401, rate limit is 429
     with retry_after — not a generic 502 */
  const dead = failures.find((r) => r.status === 401);
  if (dead) return githubError(dead);
  if (!chunksOk) {
    const rate = failures.find(isRateLimited);
    return githubError(rate || failures[0] || 502);
  }
  const rate = failures.find(isRateLimited);
  return json({
    source: "live", generated_at: new Date().toISOString(),
    /* v200 following count removed: per_page=50 sample reported as
       total; truncated is the true signal */
    items, has_following: true,
    partial: incomplete || chunksOk < chunks.length, truncated: following.length > 30,
    rate_limited: !!rate,
    retry_after: maxRetryAfter(failures), /* v203 */
  });
}

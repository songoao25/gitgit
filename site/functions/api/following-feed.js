/* GET /api/following-feed — latest works from authors the signed-in user
   follows on GitHub, queried live (following list + repository search). */
import { json, getSession, ghFetch } from "../_lib/session.js";
import { cleanDescription, scoreRepo, channelTags, normalizeRepo } from "../_lib/enrich.js";

export async function onRequestGet({ request, env }) {
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);

  const followingRes = await ghFetch(sess.token, "/user/following?per_page=50");
  if (followingRes.status === 401) return json({ error: "unauthorized" }, 401);
  if (!followingRes.ok) return json({ error: `github ${followingRes.status}` }, 502);
  const rawFollowing = await followingRes.json().catch(() => null); /* v159 shape guard */
  if (!Array.isArray(rawFollowing)) return json({ error: "github shape" }, 502); /* v181 */
  const following = rawFollowing
    .map((u) => u?.login).filter((l) => /^[\w-]+$/.test(l || ""));
  if (!following.length) {
    return json({ source: "live", generated_at: new Date().toISOString(), following: 0, items: [] });
  }

  const chunks = [];
  for (let i = 0; i < Math.min(following.length, 30); i += 10) {
    chunks.push(following.slice(i, i + 10));
  }
  const byName = new Map();
  /* v179: chunks in parallel — serial 1+3 upstream calls could take
     ~32s worst case, past the client's 9s timeout, burning search
     quota on results nobody receives. */
  let chunksOk = 0;
  await Promise.all(chunks.map(async (chunk) => {
    const q = chunk.map((login) => `user:${login}`).join(" OR ");
    const params = new URLSearchParams({ q, sort: "updated", order: "desc", per_page: "30" });
    /* v161: search goes through ghFetch too — one upstream system,
       network failure is a 502 branch, never a throw */
    const res = await ghFetch(sess.token, `/search/repositories?${params}`);
    if (!res.ok) return;
    const data = await res.json().catch(() => null); /* v159 shape guard */
    if (Array.isArray(data?.items)) chunksOk++;
    for (const r of Array.isArray(data?.items) ? data.items : []) {
      if (r?.full_name && !byName.has(r.full_name)) byName.set(r.full_name, r);
    }
  }));

  /* Client borrows demo media/hooks from the static feed pool. */
  const items = [...byName.values()]
    .sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at))
    .slice(0, 40)
    .map((r) => {
      const it = normalizeRepo(r);
      it.hook = cleanDescription(it.description);
      it.score = scoreRepo(it);
      it.channels = channelTags(it);
      return it;
    });
  if (!chunksOk) return json({ error: "github search failed" }, 502); /* v181 not "follows nobody" */
  return json({
    source: "live", generated_at: new Date().toISOString(),
    following: following.length, items,
    partial: chunksOk < chunks.length, truncated: following.length > 30,
  });
}

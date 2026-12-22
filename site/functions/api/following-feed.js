/* GET /api/following-feed — latest works from authors the signed-in user
   follows on GitHub, queried live (following list + repository search). */
import { json, getSession, ghFetch, GH_HEADERS } from "../_lib/session.js";
import { cleanDescription, scoreRepo, channelTags, normalizeRepo } from "../_lib/enrich.js";

export async function onRequestGet({ request, env }) {
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);

  const followingRes = await ghFetch(sess.token, "/user/following?per_page=50");
  if (followingRes.status === 401) return json({ error: "unauthorized" }, 401);
  if (!followingRes.ok) return json({ error: `github ${followingRes.status}` }, 502);
  const rawFollowing = await followingRes.json().catch(() => null); /* v159 shape guard */
  const following = (Array.isArray(rawFollowing) ? rawFollowing : [])
    .map((u) => u?.login).filter((l) => /^[\w-]+$/.test(l || ""));
  if (!following.length) {
    return json({ source: "live", generated_at: new Date().toISOString(), following: 0, items: [] });
  }

  const headers = { ...GH_HEADERS, Authorization: `Bearer ${sess.token}` };
  const chunks = [];
  for (let i = 0; i < Math.min(following.length, 30); i += 10) {
    chunks.push(following.slice(i, i + 10));
  }
  const byName = new Map();
  for (const chunk of chunks) {
    const q = chunk.map((login) => `user:${login}`).join(" OR ");
    const params = new URLSearchParams({ q, sort: "updated", order: "desc", per_page: "30" });
    try {
      const res = await fetch(`https://api.github.com/search/repositories?${params}`, { headers, signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null); /* v159 shape guard */
      for (const r of Array.isArray(data?.items) ? data.items : []) {
        if (r?.full_name && !byName.has(r.full_name)) byName.set(r.full_name, r);
      }
    } catch { /* partial is fine */ }
  }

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
  return json({
    source: "live", generated_at: new Date().toISOString(),
    following: following.length, items,
  });
}

/* GET /api/following-feed — latest works from authors the signed-in user
   follows on GitHub, queried live (following list + repository search). */
import { json, getSession, ghFetch, GH_HEADERS } from "../_lib/session.js";
import { cleanDescription, scoreRepo, channelTags, normalizeRepo } from "../_lib/enrich.js";

export async function onRequestGet({ request, env }) {
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);

  const followingRes = await ghFetch(sess.token, "/user/following?per_page=50");
  if (!followingRes.ok) return json({ error: `github ${followingRes.status}` }, 502);
  const following = (await followingRes.json()).map((u) => u.login);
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
      const res = await fetch(`https://api.github.com/search/repositories?${params}`, { headers });
      if (!res.ok) continue;
      const data = await res.json();
      for (const r of data.items || []) {
        if (!byName.has(r.full_name)) byName.set(r.full_name, r);
      }
    } catch { /* partial is fine */ }
  }

  /* Borrow demo media/hooks from the snapshot when available. */
  let snapIndex = new Map();
  if (env.GITGIT_KV) {
    try {
      const raw = await env.GITGIT_KV.get("snapshot:v2");
      if (raw) snapIndex = new Map((JSON.parse(raw).items || []).map((i) => [i.full_name, i]));
    } catch { /* no snapshot */ }
  }
  const items = [...byName.values()]
    .sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at))
    .slice(0, 40)
    .map((r) => {
      const it = normalizeRepo(r);
      const hit = snapIndex.get(it.full_name);
      it.media = hit?.media || null;
      it.hook = hit?.hook || cleanDescription(it.description);
      it.score = scoreRepo(it);
      it.channels = channelTags(it);
      return it;
    });
  return json({
    source: "live", generated_at: new Date().toISOString(),
    following: following.length, items,
  });
}

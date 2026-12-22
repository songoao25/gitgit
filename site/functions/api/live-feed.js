/* GET /api/live-feed — realtime supplement for signed-in users, on
   THEIR GitHub quota via the thin session proxy (no CF KV, no pool
   cost). Four live sources merged + source-labeled:
   - mentioned: notifications inbox repositories (needs the
     notifications OAuth scope; silently skipped without it)
   - following: recently updated repos from followed authors
   - related: fresh repos in the user's starred languages/topics
   - live_new: brand-new high-star projects from GitHub Search
   Any source failing or rate-limited is skipped silently; the client
   falls back to the static pool. */
import { json, getSession, ghFetch } from "../_lib/session.js";
import { cleanDescription, scoreRepo, channelTags, normalizeRepo } from "../_lib/enrich.js";

const PRIORITY = { mentioned: 0, following: 1, related: 2, live_new: 3 };

export async function onRequestGet({ request, env }) {
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const search = async (q, sort = "updated", per = 20) => {
    const params = new URLSearchParams({ q, sort, order: "desc", per_page: String(per) });
    /* v161: one upstream system — ghFetch never throws (502 branch) */
    const res = await ghFetch(sess.token, `/search/repositories?${params}`);
    if (!res.ok) return [];
    const data = await res.json().catch(() => null); /* v159 shape guard */
    return Array.isArray(data?.items) ? data.items : [];
  };
  const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const byName = new Map();
  const add = (repos, source) => {
    for (const r of repos || []) {
      if (!r?.full_name) continue;
      const cur = byName.get(r.full_name);
      if (!cur || PRIORITY[source] < PRIORITY[cur.source]) {
        byName.set(r.full_name, { repo: r, source });
      }
    }
  };

  const jobs = [
    // realtime new projects
    search(`created:>${since} stars:>80`, "stars", 20)
      .then((rs) => add(rs, "live_new")).catch(() => {}),
    // following authors' recent updates (first 20 follows, 2 chunks)
    (async () => {
      const res = await ghFetch(sess.token, "/user/following?per_page=20");
      if (!res.ok) return;
      const rawFollowing = await res.json().catch(() => null); /* v159 shape guard */
      const logins = (Array.isArray(rawFollowing) ? rawFollowing : [])
        .map((u) => u?.login).filter((l) => /^[\w-]+$/.test(l || ""));
      /* v179 parallel chunks, same deadline system as following-feed */
      const chunks = [];
      for (let i = 0; i < logins.length; i += 10) chunks.push(logins.slice(i, i + 10));
      await Promise.all(chunks.map(async (c) =>
        add(await search(c.map((l) => `user:${l}`).join(" OR "), "updated", 20), "following")));
    })().catch(() => {}),
    // starred-related: top language/topic from recent stars
    (async () => {
      const res = await ghFetch(sess.token, "/user/starred?per_page=30");
      if (!res.ok) return;
      const rawStarred = await res.json().catch(() => null); /* v159 shape guard */
      const starred = Array.isArray(rawStarred) ? rawStarred : [];
      const langs = {}, topics = {};
      for (const r of starred) {
        if (r.language) langs[r.language] = (langs[r.language] || 0) + 1;
        for (const t of Array.isArray(r.topics) ? r.topics : []) topics[t] = (topics[t] || 0) + 1;
      }
      const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0]?.[0];
      const lang = top(langs), topic = top(topics);
      const q = [topic && /^[\w-]+$/.test(topic) && `topic:${topic}`,
        lang && `language:"${String(lang).replace(/"/g, "")}"`, /* v159 quote C++/C# */
        `pushed:>${since}`, "stars:>50"].filter(Boolean).join(" ");
      if (q) add(await search(q, "updated", 20), "related");
    })().catch(() => {}),
    // notifications inbox repositories (scope-gated, silent skip)
    (async () => {
      const res = await ghFetch(sess.token, "/notifications?per_page=30");
      if (!res.ok) return;
      const rawNotes = await res.json().catch(() => null); /* v159 shape guard */
      const notes = Array.isArray(rawNotes) ? rawNotes : [];
      const names = [...new Set(notes.map((n) => n.repository?.full_name).filter(Boolean))].slice(0, 8);
      const repos = await Promise.all(names.map(async (full) => {
        const r = await ghFetch(sess.token, `/repos/${full}`);
        return r.ok ? r.json().catch(() => null) : null; /* v159 */
      }));
      add(repos.filter(Boolean), "mentioned");
    })().catch(() => {}),
  ];
  await Promise.allSettled(jobs);

  const items = [...byName.values()]
    .sort((a, b) => PRIORITY[a.source] - PRIORITY[b.source] ||
      Date.parse(b.repo.pushed_at || 0) - Date.parse(a.repo.pushed_at || 0))
    .slice(0, 36)
    .map(({ repo, source }) => {
      const it = normalizeRepo(repo);
      it.hook = cleanDescription(it.description);
      it.score = scoreRepo(it);
      it.channels = channelTags(it);
      it.source_label = source;
      return it;
    });
  const counts = {};
  for (const it of items) counts[it.source_label] = (counts[it.source_label] || 0) + 1;
  return json({ source: "live", generated_at: new Date().toISOString(), counts, items });
}

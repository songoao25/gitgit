/* GET /api/live-feed — realtime supplement for signed-in users, on
   THEIR GitHub quota via the thin session proxy (no CF KV, no pool
   cost). Four live sources merged + source-labeled:
   - mentioned: notifications inbox repositories (needs the
     notifications OAuth scope; silently skipped without it)
   - following: recently updated repos from followed authors
   - related: fresh repos in the user's starred languages/topics
   - live_new: brand-new high-star projects from GitHub Search
   A failing source is skipped, but v183: a dead token is 401 and
   an all-sources failure is the unified GitHub error — never an
   empty 200 masquerading as "nothing new". Private expensive GET:
   same-origin proof required, isolate single-flight only (ttl=0,
   no result cache — v185), v191 handler deadline + per-uid buckets
   keyed by uid. */
import {
  json, ghFetch, strictQuery, sessionGate, attachGate, coalescePrivate, tokenSlot,
  githubError, isRateLimited, maxRetryAfter,
  makeDeadline, HANDLER_BUDGET_MS,
} from "../_lib/session.js";
import { isPublicRepository, cleanDescription, scoreRepo, channelTags, normalizeRepo } from "../_lib/enrich.js";
import { filterSensitiveItems } from "../_lib/sensitive.js";

const PRIORITY = { mentioned: 0, following: 1, related: 2, live_new: 3 };

export async function onRequestGet({ request, env }) {
  const q = strictQuery(request, {});
  if (!q || q.size) return json({ error: "bad param" }, 400);
  const gate = await sessionGate(env, request, { privateGet: true });
  if (gate.response) return gate.response;
  return attachGate(await coalescePrivate(`live:${await tokenSlot(gate.sess)}`, 0 /* v185 single-flight only: cross-isolate replay after logout */,
    () => liveFeed(gate.sess),
    { uid: gate.sess.uid, charges: [["read", 11], ["search", 6]] /* v200 worst-case core 11 */ }), gate);
}

async function liveFeed(sess) {
  const deadline = makeDeadline(HANDLER_BUDGET_MS.live); /* v191 client 6s */
  const failures = [];
  let sourcesOk = 0;
  const note = (res) => { if (!res.ok) failures.push(res); };
  const search = async (q, sort = "updated", per = 20) => {
    const params = new URLSearchParams({ q, sort, order: "desc", per_page: String(per) });
    /* v161: one upstream system — ghFetch never throws (502 branch) */
    const res = await ghFetch(sess.token, `/search/repositories?${params}`, { deadline });
    if (!res.ok) { note(res); return []; }
    const data = await res.json().catch(() => null); /* v159 shape guard */
    if (!Array.isArray(data?.items)) { failures.push(new Response(null,{status:502})); return []; } /* v185 */
    sourcesOk++;
    if (data.incomplete_results) failures.push(new Response(null,{status:502})); /* v185 partial */
    return data.items;
  };
  const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const byName = new Map();
  const add = (repos, source) => {
    for (const r of repos || []) {
      if (!isPublicRepository(r) || !r.full_name) continue;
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
    // following authors' recent updates (first 20 follows, 4 chunks)
    (async () => {
      const res = await ghFetch(sess.token, "/user/following?per_page=20", { deadline });
      if (!res.ok) { note(res); return; } /* v186 direct source counts -> v190 aux list is not content */
      const rawFollowing = await res.json().catch(() => null); /* v159 shape guard */
      if (!Array.isArray(rawFollowing)) { failures.push(new Response(null,{status:502})); return; } const logins = rawFollowing
        .map((u) => u?.login).filter((l) => /^[\w-]+$/.test(l || ""));
      /* v179 parallel chunks, same deadline system as following-feed */
      const chunks = [];
      for (let i = 0; i < logins.length; i += 5) chunks.push(logins.slice(i, i + 5));
      await Promise.all(chunks.map(async (c) =>
        add(await search(c.map((l) => `user:${l}`).join(" "), "updated", 20), "following")));
    })().catch(() => {}),
    // starred-related: top language/topic from recent stars
    (async () => {
      const res = await ghFetch(sess.token, "/user/starred?per_page=30", { deadline });
      if (!res.ok) { note(res); return; } /* v190 aux */
      const rawStarred = await res.json().catch(() => null); /* v159 shape guard */
      if (!Array.isArray(rawStarred)) { failures.push(new Response(null,{status:502})); return; } const starred = rawStarred;
      const langs = {}, topics = {};
      for (const r of starred) {
        if (!isPublicRepository(r)) continue;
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
      const res = await ghFetch(sess.token, "/notifications?per_page=30", { deadline });
      /* v186 scope missing = silent skip, not permanent partial */
      /* v190 403 rate-limit is not scope-missing: note it; only non-rate 403/404 scope missing = silent skip. Aux success no count. */
      if (!res.ok) { if (isRateLimited(res) || (res.status !== 403 && res.status !== 404)) note(res); return; }
      const rawNotes = await res.json().catch(() => null); /* v159 shape guard */
      if (!Array.isArray(rawNotes)) { failures.push(new Response(null,{status:502})); return; } const notes = rawNotes;
      const names = [...new Set(notes.filter((n) => isPublicRepository(n?.repository)).map((n) => n.repository.full_name).filter(Boolean))].slice(0, 8);
      const repos = await Promise.all(names.map(async (full) => {
        const r = await ghFetch(sess.token, `/repos/${full}`, { deadline });
        if (!r.ok && r.status !== 404) note(r); /* deleted repo: skip */
        return r.ok ? r.json().catch(() => null) : null; /* v159 */
      }));
      if (names.length) sourcesOk++; /* v190 content fetch ran */
      add(repos.filter(Boolean), "mentioned");
    })().catch(() => {}),
  ];
  await Promise.allSettled(jobs);

  const items = filterSensitiveItems([...byName.values()]
    .sort((a, b) => PRIORITY[a.source] - PRIORITY[b.source] ||
      Date.parse(b.repo.pushed_at || 0) - Date.parse(a.repo.pushed_at || 0))
    .map(({ repo, source }) => {
      const it = normalizeRepo(repo);
      it.hook = cleanDescription(it.description);
      it.rank_score = scoreRepo(it); /* v200 internal rank, no media yet — not pool score */
      it.channels = channelTags(it);
      it.source_label = source;
      return it;
    })).slice(0, 36); /* v219 filter before truncate: backfill */
  /* v200 counts removed: post-truncation sample counts with no
     consumer, precise-looking under partial */
  /* v183 dead token / total failure is an error, not empty feed.
     Notifications scope missing (403/404 on that one source) with
     other sources alive stays a silent partial, as before. */
  const dead = failures.find((r) => r.status === 401);
  if (dead) return githubError(dead);
  if (!items.length && failures.length && !sourcesOk) {
    const rate = failures.find(isRateLimited);
    return githubError(rate || failures[0]);
  }
  const rate = failures.find(isRateLimited);
  return json({ source: "live", generated_at: new Date().toISOString(), items,
    partial: failures.length > 0,
    rate_limited: !!rate,
    retry_after: maxRetryAfter(failures) }); /* v203 */
}

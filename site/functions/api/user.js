/* GET /api/user?login=xxx — author profile: bio, counts, works (own repos
   sorted by stars), liked (starred repos). KV-cached 30 min; demo media and
   hooks are borrowed from the daily snapshot when available. */
import { json, getSession, ghFetch } from "../_lib/session.js";
import { normalizeRepo, cleanDescription } from "../_lib/enrich.js";

const LOGIN_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

async function snapshotIndex(env) {
  if (!env.GITGIT_KV) return new Map();
  try {
    const raw = await env.GITGIT_KV.get("snapshot:v2");
    if (!raw) return new Map();
    const snap = JSON.parse(raw);
    return new Map((snap.items || []).map((i) => [i.full_name, i]));
  } catch { return new Map(); }
}

function shape(r, snap) {
  const item = normalizeRepo(r);
  const hit = snap.get(item.full_name);
  if (hit) { item.media = hit.media || null; item.hook = hit.hook || null; }
  if (!item.hook) item.hook = cleanDescription(item.description);
  return item;
}

export async function onRequestGet({ request, env }) {
  const login = new URL(request.url).searchParams.get("login") || "";
  if (!LOGIN_RE.test(login)) return json({ error: "bad login" }, 400);
  const sess = await getSession(env, request).catch(() => null);
  const token = sess?.token || env.GITHUB_SEARCH_TOKEN || null;

  let payload = null;
  const cacheKey = `user:${login.toLowerCase()}`;
  if (env.GITGIT_KV) {
    try {
      const cached = await env.GITGIT_KV.get(cacheKey);
      if (cached) { try { payload = JSON.parse(cached); } catch { /* refetch */ } }
    } catch { /* KV hiccup: fall through to live fetch */ }
  }

  if (!payload) {
    try {
      const [userRes, reposRes, starredRes, snap] = await Promise.all([
        ghFetch(token, `/users/${login}`),
        ghFetch(token, `/users/${login}/repos?per_page=100&sort=pushed`),
        ghFetch(token, `/users/${login}/starred?per_page=60`),
        snapshotIndex(env),
      ]);
      if (userRes.status === 404) return json({ error: "not_found" }, 404);
      if (!userRes.ok) return json({ error: `github ${userRes.status}` }, 502);
      const u = await userRes.json();
      const repos = reposRes.ok ? await reposRes.json() : [];
      const starred = starredRes.ok ? await starredRes.json() : [];
      const works = repos.filter((r) => !r.fork)
        .map((r) => shape(r, snap))
        .sort((a, b) => b.stars - a.stars || Date.parse(b.pushed_at || 0) - Date.parse(a.pushed_at || 0));
      payload = {
        user: {
          login: u.login, name: u.name || u.login, avatar: u.avatar_url,
          bio: u.bio || "", followers: u.followers || 0, following: u.following || 0,
          public_repos: u.public_repos || 0, html_url: u.html_url,
          created_at: u.created_at,
        },
        works,
        liked: starred.map((r) => shape(r, snap)),
        fetched_at: new Date().toISOString(),
      };
      if (env.GITGIT_KV) await env.GITGIT_KV.put(cacheKey, JSON.stringify(payload), { expirationTtl: 1800 });
    } catch {
      return json({ error: "fetch failed" }, 502);
    }
  }

  let isFollowing = false;
  const isSelf = !!sess && sess.login.toLowerCase() === login.toLowerCase();
  if (sess && !isSelf) {
    try {
      const r = await ghFetch(sess.token, `/user/following/${login}`);
      isFollowing = r.status === 204;
    } catch { /* leave false */ }
  }
  return json({ ...payload, is_following: isFollowing, is_self: isSelf });
}

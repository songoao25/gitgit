/* gitgit session + GitHub API helpers. The GitHub access token lives only
   in KV (server-side); the browser holds an opaque httpOnly session id. */

export const GH_HEADERS = {
  Accept: "application/vnd.github+json",
  "User-Agent": "gitgit (gitgit.songsong.win)",
};

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders },
  });
}

export function parseCookies(request) {
  const out = {};
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function sessionCookie(id, maxAge) {
  return `gg_session=${encodeURIComponent(id)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export async function getSession(env, request) {
  if (!env.GITGIT_KV) return null;
  const id = parseCookies(request).gg_session;
  if (!id) return null;
  const raw = await env.GITGIT_KV.get(`sess:${id}`);
  if (!raw) return null;
  try {
    const sess = JSON.parse(raw);
    if (!sess.token || !sess.login) return null;
    return { id, ...sess };
  } catch {
    return null;
  }
}

export async function ghFetch(token, path, init = {}) {
  return fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      ...GH_HEADERS,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {}),
    },
  });
}

/* User's starred repo names, KV-cached 10 min. Also returns language/topic
   weights for personalized ranking. */
export async function getStarred(env, sess) {
  const cacheKey = `starred:${sess.login}`;
  if (env.GITGIT_KV) {
    const cached = await env.GITGIT_KV.get(cacheKey);
    if (cached) {
      try { return JSON.parse(cached); } catch { /* refetch */ }
    }
  }
  const names = [];
  const langs = {};
  const topics = {};
  for (let page = 1; page <= 3; page++) {
    const res = await ghFetch(sess.token, `/user/starred?per_page=100&page=${page}`);
    if (!res.ok) break;
    const repos = await res.json();
    if (!repos.length) break;
    for (const r of repos) {
      names.push(r.full_name);
      if (r.language) langs[r.language.toLowerCase()] = (langs[r.language.toLowerCase()] || 0) + 1;
      for (const t of r.topics || []) topics[t] = (topics[t] || 0) + 1;
    }
    if (repos.length < 100) break;
  }
  const data = { names, langs, topics };
  if (env.GITGIT_KV) await env.GITGIT_KV.put(cacheKey, JSON.stringify(data), { expirationTtl: 600 });
  return data;
}

export function validFullName(s) {
  return typeof s === "string" && /^[\w.-]+\/[\w.-]+$/.test(s) && !s.includes("..");
}

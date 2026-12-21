/* gitgit session + GitHub API helpers.
   Auth follows OAuth 2.0 security best practice:
   - Authorization Code + PKCE (S256) + state, exact registered redirect_uri
   - state + PKCE verifier travel in a short-lived AES-GCM encrypted
     httpOnly cookie (NOT KV: KV eventual consistency made callbacks
     randomly fail to find the state — the original login bug)
   - the session itself is a stateless AES-GCM encrypted httpOnly cookie
     holding the GitHub token server-side-encrypted; JS cannot read it,
     and login is visible immediately (no KV read-after-write race)
   - encryption keys are derived from the OAuth client secret via SHA-256
     with domain labels; secret/token/code never logged or sent to client */

export const GH_HEADERS = {
  Accept: "application/vnd.github+json",
  "User-Agent": "gitgit (gitgit.songsong.win)",
};

/* Exact value registered on the GitHub OAuth App — never built from the
   request origin, so preview/host-header tricks cannot alter it. */
export const REDIRECT_URI = "https://gitgit.songsong.win/api/auth/callback";
export const OAUTH_SCOPE = "public_repo read:user user:follow";
export const SESSION_MAX_AGE = 30 * 86400;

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
    if (i > 0) {
      try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
      catch { out[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
    }
  }
  return out;
}

export function sessionCookie(value, maxAge) {
  return `gg_session=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
export function oauthCookie(value, maxAge) {
  return `gg_oauth=${encodeURIComponent(value)}; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

/* ---------- crypto helpers ---------- */
const enc = new TextEncoder();
const dec = new TextDecoder();
function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(s) {
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function deriveKey(env, label) {
  const material = env.SESSION_SECRET || env.GITHUB_CLIENT_SECRET || "";
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(`${label}:${material}`));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function sealJSON(env, label, obj) {
  const key = await deriveKey(env, label);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(obj)));
  return `${b64url(iv)}.${b64url(new Uint8Array(ct))}`;
}
export async function unsealJSON(env, label, value) {
  try {
    const [ivPart, ctPart] = String(value || "").split(".");
    if (!ivPart || !ctPart) return null;
    const key = await deriveKey(env, label);
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: unb64url(ivPart) }, key, unb64url(ctPart));
    return JSON.parse(dec.decode(pt));
  } catch { return null; }
}
export function randomToken(bytes = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}
export async function pkceChallenge(verifier) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(verifier));
  return b64url(new Uint8Array(digest));
}

/* ---------- session ---------- */
export async function makeSessionCookie(env, { token, login, avatar, uid }) {
  const now = Math.floor(Date.now() / 1000);
  const sealed = await sealJSON(env, "gitgit-session-v1", {
    token, login, avatar, uid, iat: now, exp: now + SESSION_MAX_AGE,
  });
  return sessionCookie(sealed, SESSION_MAX_AGE);
}

export async function getSession(env, request) {
  const value = parseCookies(request).gg_session;
  if (!value) return null;
  const sess = await unsealJSON(env, "gitgit-session-v1", value);
  if (sess?.token && sess?.login) {
    if (sess.exp && sess.exp < Math.floor(Date.now() / 1000)) return null;
    return sess;
  }
  /* Legacy KV sessions (pre-fix logins): best-effort read. */
  if (env.GITGIT_KV && /^[a-f0-9]{32,}$/.test(value)) {
    try {
      const raw = await env.GITGIT_KV.get(`sess:${value}`);
      if (raw) {
        const legacy = JSON.parse(raw);
        if (legacy.token && legacy.login) return legacy;
      }
    } catch { /* anonymous */ }
  }
  return null;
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
  if (env.GITGIT_KV) {
    try { await env.GITGIT_KV.put(cacheKey, JSON.stringify(data), { expirationTtl: 600 }); } catch { /* quota */ }
  }
  return data;
}

export function validFullName(s) {
  return typeof s === "string" && /^[\w.-]+\/[\w.-]+$/.test(s) && !s.includes("..");
}

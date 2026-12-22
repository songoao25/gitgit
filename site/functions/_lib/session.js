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
export const OAUTH_SCOPE = "public_repo read:user user:follow notifications";
export const SESSION_MAX_AGE = 90 * 86400; /* sliding: renewed on use, see auth/me */

/* v163 identity-by-uid system: GitHub logins are renameable and a freed
   login can be re-registered by someone else, so authority (owner review
   queue) is keyed to the immutable numeric account id, never the login
   string. Login remains display/routing only. */
export const OWNER_UID = 269614376; /* songoao25 */
export function isOwner(sess) { return !!sess && sess.uid === OWNER_UID; }

export function json(data, status = 200, extraHeaders = {}) {
  /* v162: extraHeaders may be [name, value] pairs so a response can
     carry several Set-Cookie headers (new __Host- name + legacy clear).
     v166 cache-header system: only Set-Cookie appends; every other
     header REPLACES. Appending Cache-Control produced the contradictory
     "no-store, public, max-age=60, s-maxage=300" live (no-store wins),
     so the intended public caching of news/comments never happened and
     every request hit RSS/D1. Private endpoints keep the no-store
     default; public ones pass one explicit Cache-Control that wins. */
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
  });
  const pairs = Array.isArray(extraHeaders) ? extraHeaders : Object.entries(extraHeaders);
  for (const [k, v] of pairs) {
    if (k.toLowerCase() === "set-cookie") headers.append(k, v);
    else headers.set(k, v);
  }
  return new Response(JSON.stringify(data), { status, headers });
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

/* v162 cookie system: __Host- prefix (Secure + Path=/ + no Domain is
   enforced by the browser), so a sibling subdomain can never plant a
   gg_session/gg_oauth cookie for this host (cookie tossing). Legacy
   names are still READ once for migration and cleared on every write;
   they are never written again. */
export function sessionCookie(value, maxAge) {
  return `__Host-gg_session=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
export function legacySessionCookieClear() {
  return "gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
}
export function oauthCookie(value, maxAge) {
  return `__Host-gg_oauth=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
export function legacyOauthCookieClear() {
  return "gg_oauth=; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
}
/* v179: legacy names are NO LONGER READ. The fallback defeated the
   __Host- anti-tossing design: any sibling subdomain could plant
   gg_session=<attacker's sealed value> with Domain=songsong.win and
   a logged-out victim would be session-fixed as the attacker.
   Migration window (v162) has passed; legacy cookies are only
   cleared on write. */
export function readSessionCookie(request) {
  return parseCookies(request)["__Host-gg_session"] || "";
}
export function readOauthCookie(request) {
  return parseCookies(request)["__Host-gg_oauth"] || "";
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
  /* v162 fail-closed: with no secret configured the old code derived a
     key from the empty string — a publicly computable key anyone could
     seal a forged session with (spoofed login/uid for comments/owner
     checks). No material = no seal, no unseal, no session. */
  if (typeof material !== "string" || material.length < 16) {
    throw new Error("session secret not configured");
  }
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
  const value = readSessionCookie(request);
  if (!value) return null;
  const sess = await unsealJSON(env, "gitgit-session-v1", value);
  /* v162 session shape: every field validated, expiry mandatory.
     The old check accepted a missing exp (never expires) and any
     truthy token/login/uid shapes. */
  const now = Math.floor(Date.now() / 1000);
  if (!sess || typeof sess !== "object") return null;
  if (typeof sess.token !== "string" || sess.token.length < 10 || sess.token.length > 512) return null;
  if (typeof sess.login !== "string" ||
      !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(sess.login)) return null;
  if (!Number.isSafeInteger(sess.uid) || sess.uid <= 0) return null;
  if (!Number.isSafeInteger(sess.exp) || sess.exp <= now) return null;
  if (!Number.isSafeInteger(sess.iat) || sess.iat > now + 300 ||
      sess.exp - sess.iat > SESSION_MAX_AGE + 300) return null;
  return { ...sess, avatar: typeof sess.avatar === "string" ? sess.avatar : "" };
}

/* v161 upstream-failure system: ghFetch NEVER throws. A GitHub
   timeout / DNS / connection reset used to propagate out of
   star/fork/follow/notifications/following-feed handlers as an
   unhandled 500 HTML page (frontend JSON parse then failed too).
   Network failure is now a synthetic 502 Response, so every caller
   takes its existing !ok / status branch: mutations report a clean
   github error, profile degrades partial, auth/me keeps the session
   (502 is not 401), live sources skip silently. */
export async function ghFetch(token, path, init = {}) {
  const { timeoutMs = 8000, ...rest } = init; /* v181 caller deadline budget */
  try {
    return await fetch(`https://api.github.com${path}`, {
      signal: AbortSignal.timeout(Math.max(500, timeoutMs)),
      ...rest,
      headers: {
        ...GH_HEADERS,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(rest.headers || {}),
      },
    });
  } catch {
    return new Response(JSON.stringify({ error: "github_unreachable" }), {
      status: 502,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
}

/* User's starred repo names + language/topic weights. Once per page
   load from /api/auth/me; no KV, no server cache. */
export async function getStarred(env, sess) {
  /* v137 starred beyond 300, up to 1000 names for star-state echo.
     v177 paging system: page 1's Link header says how many pages
     exist, so only those are fetched (the old code fired pages
     2-10 unconditionally — a 150-star user burned 8 empty requests
     of their own GitHub quota on every page load). A later page
     failing keeps the pages already eaten and reports partial,
     instead of discarding everything; a non-array body is a
     failure, never an empty page masquerading as zero stars. */
  const names = [], langs = {}, topics = {};
  const eat = (batch) => { for (const r of batch) {
    if (!r?.full_name) continue; /* v159 shape guard */
    names.push(r.full_name);
    if (r.language) langs[r.language.toLowerCase()] = (langs[r.language.toLowerCase()] || 0) + 1;
    for (const t of Array.isArray(r.topics) ? r.topics : []) topics[t] = (topics[t] || 0) + 1;
  } };
  const page = async (n) => {
    const res = await ghFetch(sess.token,
      `/user/starred?per_page=100&page=${n}&sort=created&direction=desc`);
    if (!res.ok) { const e = new Error(`github ${res.status}`); e.status = res.status; throw e; }
    const batch = await res.json().catch(() => null); /* v159 shape guard */
    if (!Array.isArray(batch)) {
      const e = new Error("github shape"); e.status = 502; throw e;
    }
    return { batch, link: res.headers.get("link") || "" };
  };
  const first = await page(1); eat(first.batch);
  let partial = false;
  if (first.batch.length === 100) {
    const last = Number((first.link.match(/[?&]page=(\d+)>;\s*rel="last"/) || [])[1] || 0);
    const want = [];
    if (last > 1) {
      for (let n = 2; n <= Math.min(last, 10); n++) want.push(n);
    } else {
      /* no Link header to trust: probe sequentially, stop at the
         first short page instead of firing all nine blind */
      for (let n = 2; n <= 10; n++) {
        try {
          const { batch } = await page(n);
          eat(batch);
          if (batch.length < 100) break;
        } catch (e) {
          if (e?.status === 401) throw e; /* dead token: caller clears session */
          partial = true; break;
        }
      }
    }
    if (want.length) {
      const settled = await Promise.allSettled(want.map(page));
      for (const r of settled) {
        if (r.status === "fulfilled") eat(r.value.batch);
        else if (r.reason?.status === 401) throw r.reason;
        else partial = true;
      }
    }
  }
  return { names, langs, topics, partial,
    truncated: names.length >= 1000 };
}

/* v158 mutation origin system: cookie-authenticated POST/PATCH must be
   same-origin. SameSite=Lax already withholds the cookie cross-site,
   but same-site subdomains and older browsers are not covered; an
   explicit Origin / Sec-Fetch-Site check closes both. Requests with
   neither header (non-browser clients) pass — they carry no ambient
   cookie authority to abuse. */
export function sameOrigin(request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

/* v167 strict identity/type system: one login rule, one repo rule,
   one comment-key rule, one boolean rule — shared by every handler.
   The old validFullName accepted underscore/edge-hyphen owners and
   unbounded segment lengths. */
export function validLogin(s) {
  return typeof s === "string" &&
    /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(s);
}

export function validFullName(s) {
  /* GitHub calibre: owner is a real login (<=39, no underscore, no
     edge hyphen); repo is 1-100 of [A-Za-z0-9._-] (".github" valid).
     v157 dot segments stay rejected — "."/".." would be normalized
     away by URL parsing and could retarget the GitHub path. */
  if (typeof s !== "string" || s.length > 140) return false;
  const slash = s.indexOf("/");
  if (slash < 0 || slash !== s.lastIndexOf("/")) return false;
  const owner = s.slice(0, slash), repo = s.slice(slash + 1);
  return validLogin(owner) &&
    /^[A-Za-z0-9._-]{1,100}$/.test(repo) && repo !== "." && repo !== "..";
}

export function validCommentKey(s) {
  /* v167: news articles key comments as news:<base36 hash> — colon
     form, because the old news/<hash> is indistinguishable from a
     real GitHub repo owned by user "news" (their comments collided).
     Legacy news/<hash> rows are read-aliased in comments.js. */
  return validFullName(s) ||
    (typeof s === "string" && /^news:[a-z0-9]{1,16}$/.test(s));
}

export function boolField(body, key) {
  /* v167: mutation booleans are strict. Truthiness turned the string
     "false" into approve/star/follow, and a missing field silently
     defaulted to the destructive direction. Non-boolean = null,
     and every caller answers a clean 400. */
  return body && typeof body[key] === "boolean" ? body[key] : null;
}

/* v157 request-body system: every POST/PATCH handler reads its JSON
   through here. Bounded bytes (no multi-MB parse), result must be a
   plain object — JSON `null`/array/string used to crash handlers that
   dereferenced body.xxx with a 500 instead of a clean 400. */
export async function readJsonBody(request, maxBytes = 8192) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > maxBytes) return null;
  let text;
  try {
    if (!request.body) return null;
    const reader = request.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { try { await reader.cancel(); } catch { /* noop */ } return null; }
      chunks.push(value);
    }
    const buf = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
    text = new TextDecoder().decode(buf);
  } catch { return null; }
  let body;
  try { body = JSON.parse(text); } catch { return null; }
  return body && typeof body === "object" && !Array.isArray(body) ? body : null;
}

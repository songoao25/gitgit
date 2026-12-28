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
/* OAuth scopes: cover most third-party-client operations without
   asking for especially sensitive access. Requested:
   public_repo (star/fork/issues/PRs/comments on public repos),
   read:user (profile), user:follow, notifications, gist,
   read:org (org/team membership, read-only), repo:invite
   (accept/decline collaboration invites), project (project
   boards), write:discussion (team discussions), read:packages.
   Deliberately NOT requested: repo (private repos), user /
   user:email (profile write + email), delete_repo, workflow,
   codespace, security_events, read:audit_log, write/delete
   packages, and every admin:* scope (org, hooks, SSH/GPG keys).
   Private-repo or admin features, if ever added, must re-consent
   separately instead of being bundled into login. */
export const OAUTH_SCOPES = [
  "public_repo", "read:user", "user:follow", "notifications",
  "gist", "read:org", "repo:invite", "project",
  "write:discussion", "read:packages",
];
export const OAUTH_SCOPE = OAUTH_SCOPES.join(" ");
/* v416 star lists: GraphQL list writes need the broad `user` scope.
   It is never bundled into plain login and never accepted from a
   plain-login grant: only an incremental ?lists=1 authorization,
   whose intent is sealed into that login's state slot, may carry
   it. A session already sealed with it (vetted at that callback)
   stays valid, and refresh may keep it but never gain it. */
export const LISTS_SCOPE = "user";
/* Grant policy: the ACTUAL grant GitHub returns must stay inside
   the requested allowlist. A pre-narrowing authorization can
   still hand back legacy broad scopes (repo, user, admin:*);
   accepting them would keep private-repo access alive while
   the UI claims otherwise, so callback/device/refresh reject
   any excess scope and the user re-authorizes after revoking
   the old grant in GitHub settings. Core = star/fork + follow;
   optional scopes may be absent without blocking login. */
export function parseGrantScopes(value) {
  if (Array.isArray(value))
    return [...new Set(value.filter((s) =>
      typeof s === "string" && /^[a-z][a-z0-9:_-]*$/i.test(s)))];
  return [...new Set((typeof value === "string" ? value : "")
    .split(/[,\s]+/).filter(Boolean))];
}
export function grantPolicy(value, { allowListsScope = false } = {}) {
  const scopes = parseGrantScopes(value);
  const excess = scopes.filter((s) => !OAUTH_SCOPES.includes(s) &&
    !(allowListsScope && s === LISTS_SCOPE));
  const core = scopes.includes("public_repo") &&
    scopes.includes("user:follow");
  return { scopes, excess, core, ok: core && excess.length === 0 };
}
/* Legacy sessions sealed before scopes were recorded, or sealed
   with excess scopes, must re-authorize; unknown is not current. */
export function sessionNeedsReauthorize(sess) {
  if (!sess || !Array.isArray(sess.scopes)) return true;
  /* Sealed scopes were vetted when sealed: `user` only enters a
     session through the intent-bound lists callback, so its
     presence here is continuity, not a fresh excess grant. Any
     other excess (repo, admin:*) still forces re-authorize. */
  return !grantPolicy(sess.scopes, { allowListsScope: true }).ok;
}
export const SESSION_MAX_AGE = 90 * 86400; /* sliding: renewed on use, see auth/me */
export const SESSION_ABSOLUTE_MAX = 180 * 86400; /* v189 orig_iat cap: stolen cookie cannot renew forever */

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
/* v218 multi-slot OAuth: one sealed cookie held ONE state, so
   starting login in a second tab (or a retry) overwrote the
   first tab's state and its callback failed verification.
   Slots are keyed by state, capped at 5, expired pruned on
   every read/write; legacy single-slot payloads migrate. */
export async function readOauthSlots(env, request) {
  const sealed = readOauthCookie(request);
  const data = sealed ? await unsealJSON(env, "gitgit-oauth-v1", sealed) : null;
  const now = Math.floor(Date.now() / 1000);
  const slots = {};
  const eat = (state, verifier, exp, intent) => {
    if (typeof state === "string" && state.length >= 8 && /* sealed=authenticated */
        typeof verifier === "string" && verifier.length >= 43 &&
        Number.isSafeInteger(exp) && exp > now)
      /* v416: scope intent rides the state slot it was minted
         for; only the exact lists intent survives the round trip */
      slots[state] = { verifier, exp,
        ...(intent === "lists" ? { intent } : {}) };
  };
  if (data && typeof data === "object") {
    if (data.slots && typeof data.slots === "object")
      for (const [state, s] of Object.entries(data.slots))
        eat(state, s?.verifier, s?.exp, s?.intent);
    else eat(data.state, data.verifier, data.exp); /* legacy */
  }
  return slots;
}
export async function sealOauthSlots(env, slots) {
  const now = Math.floor(Date.now() / 1000);
  const live = Object.entries(slots)
    .filter(([, s]) => s.exp > now)
    .sort((a, b) => b[1].exp - a[1].exp).slice(0, 5);
  if (!live.length) return null;
  const sealed = await sealJSON(env, "gitgit-oauth-v1",
    { slots: Object.fromEntries(live) });
  return oauthCookie(sealed, Math.max(1,
    Math.max(...live.map(([, s]) => s.exp)) - now));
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
export async function makeSessionCookie(env,
  { token, login, avatar, uid, orig_iat, refresh, token_exp, scopes }) {
  const now = Math.floor(Date.now() / 1000);
  const orig = Number.isSafeInteger(orig_iat) && orig_iat <= now ? orig_iat : now;
  const exp = Math.min(now + SESSION_MAX_AGE, orig + SESSION_ABSOLUTE_MAX);
  const sealed = await sealJSON(env, "gitgit-session-v1", {
    token, login, avatar, uid, iat: now, orig_iat: orig, exp,
    /* v218 refresh_token (expiring-token OAuth apps): sealed with
       the session, never exposed; token_exp drives proactive
       refresh in auth/me before the access token dies. */
    ...(typeof refresh === "string" && refresh.length >= 10 &&
        refresh.length <= 512 ? { refresh } : {}),
    /* v253: preserve a PAST token_exp too — dropping it on a
       transient-failure re-seal erased the only signal that a
       refresh is due, so the session died at access expiry. */
    ...(Number.isSafeInteger(token_exp) && token_exp > now - 180 * 86400
        ? { token_exp } : {}),
    /* Actual granted scopes, sealed so auth/me can tell a current
       minimal grant from a legacy broad one. Re-seals pass the
       session object through, preserving the record. */
    ...(Array.isArray(scopes) && scopes.length <= 32
        ? { scopes: parseGrantScopes(scopes) } : {}),
  });
  return sessionCookie(sealed, Math.max(0, exp - now));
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
  /* v189 absolute cap from first login (old cookies: iat is origin) */
  const orig = Number.isSafeInteger(sess.orig_iat) ? sess.orig_iat : sess.iat;
  if (orig > now + 300 || now - orig > SESSION_ABSOLUTE_MAX) return null;
  return { ...sess, orig_iat: orig,
    avatar: typeof sess.avatar === "string" ? sess.avatar : "",
    refresh: typeof sess.refresh === "string" &&
      sess.refresh.length >= 10 && sess.refresh.length <= 512
      ? sess.refresh : undefined,
    token_exp: Number.isSafeInteger(sess.token_exp) ? sess.token_exp : undefined,
    scopes: Array.isArray(sess.scopes) && sess.scopes.length <= 32
      ? parseGrantScopes(sess.scopes) : undefined };
}

/* v161 upstream-failure system: ghFetch NEVER throws. A GitHub
   timeout / DNS / connection reset used to propagate out of
   star/fork/follow/notifications/following-feed handlers as an
   unhandled 500 HTML page (frontend JSON parse then failed too).
   Network failure is now a synthetic 502 Response, so every caller
   takes its existing !ok / status branch: mutations report a clean
   github error, profile degrades partial, auth/me keeps the session
   (502 is not 401), live sources skip silently. */
/* v191 handler deadline system: ONE budget per handler, shared by
   every upstream hop. Per-request timeouts alone let serial chains
   (me: starred paging -> renewal -> following paging) run 20-52s
   against an 8s client timeout — quota burned on results nobody
   receives. Budgets = client fetchTimeout (app.js) minus ~1.5s
   RTT/parse/serialize headroom; guards assert both sides agree. */
export const HANDLER_BUDGET_MS = {
  me: 4500, live: 4500, following: 7500, profile: 7500, /* v252 echo legs capped, identity separate */
  notifications: 7500, comments: 7500, newsList: 8500,
  newsArticle: 7000, callback: 10000,
};
export function makeDeadline(ms) {
  const end = Date.now() + ms;
  return { end, remaining: () => end - Date.now(),
    budget: (cap) => Math.min(cap, end - Date.now()) };
}

export async function ghFetch(token, path, init = {}) {
  const { timeoutMs = 4000, deadline = null, ...rest } = init;
  /* v191: remaining budget caps the hop; <=100ms left = do not fire
     at all (synthetic 502, callers take their partial branch). The
     old 500ms floor resurrected every expired budget per page. */
  const remain = deadline ? deadline.remaining() : Infinity;
  if (remain <= 100) {
    return new Response(JSON.stringify({ error: "github_unreachable" }), {
      status: 502, headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }
  try {
    return await fetch(`https://api.github.com${path}`, {
      signal: AbortSignal.timeout(Math.max(50, Math.min(timeoutMs, remain))),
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
export async function getStarred(env, sess, deadline = null) {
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
      `/user/starred?per_page=100&page=${n}&sort=created&direction=desc`, { deadline });
    if (!res.ok) throw githubFailure(res); /* v183 error contract */
    const batch = await res.json().catch(() => null); /* v159 shape guard */
    if (!Array.isArray(batch)) {
      const e = new Error("github shape"); e.status = 502; throw e;
    }
    return { batch, link: res.headers.get("link") || "" };
  };
  const first = await page(1); eat(first.batch);
  let partial = false; let starredLast = 0; /* v187 */
  if (first.batch.length === 100) {
    const last = Number((first.link.match(/[?&]page=(\d+)>;\s*rel="last"/) || [])[1] || 0);
    starredLast = last;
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
    /* v187 exactly-1000 with Link last<=10 is complete, not truncated;
       no-Link full 10 pages keeps the honest upper-bound report. */
    truncated: starredLast ? starredLast > 10 : names.length >= 1000 };
}

/* v158 mutation origin system: cookie-authenticated POST/PATCH must be
   same-origin. SameSite=Lax already withholds the cookie cross-site,
   but same-site subdomains and older browsers are not covered; an
   explicit Origin / Sec-Fetch-Site check closes both. Positive
   proof required (v202): no Origin, no Sec-Fetch-Site and no
   x-gitgit-fetch = refuse. */
/* auditB P0-2 origin proof (v202 positive proof, order fixed),
   ONE matrix for mutations and private
   GETs. Order is the fix: a present Origin is verified FIRST and
   decides alone — the old code returned true on x-gitgit-fetch
   before ever looking at Origin, so any same-site subdomain
   (cookie scope songsong.win, CORS preflight notwithstanding for
   credentialed fetch it controls) could attach the custom header
   and CSRF past the check. The custom header is now ONLY the
   fallback for clients sending neither Origin nor Sec-Fetch-Site
   (older Android WebViews, v210): a cross-site simple request
   cannot set it without a preflight we never grant, but a
   same-site subdomain CAN set it — hence it must never override
   a present Origin/Sec-Fetch-Site verdict. */
function originProof(request) {
  const origin = request.headers.get("origin");
  const site = (request.headers.get("sec-fetch-site") || "").toLowerCase();
  if (origin) {
    /* contradictory Sec-Fetch (same-site/cross-site) vetoes even a
       matching Origin; "none" (user-entered) keeps v158 behaviour */
    if (site && site !== "same-origin" && site !== "none") return false;
    try { return new URL(origin).origin === new URL(request.url).origin; }
    catch { return false; }
  }
  if (site) return site === "same-origin";
  return request.headers.get("x-gitgit-fetch") === "1";
}
export function sameOrigin(request) {
  return originProof(request);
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

/* ---------- v183 server batch systems ---------- */

/* Secret configuration, ONE reading: fully absent = feature off
   (login says not_configured, anonymous pages keep working);
   HALF-configured (id without secret, secret without id, or a
   present-but-too-short secret/session secret) is a server fault
   and every auth-dependent endpoint answers the same 503 instead
   of pretending the visitor is anonymous / the token is dead. */
export function secretConfig(env) {
  const id = typeof env?.GITHUB_CLIENT_ID === "string" ? env.GITHUB_CLIENT_ID : "";
  const secret = typeof env?.GITHUB_CLIENT_SECRET === "string" ? env.GITHUB_CLIENT_SECRET : "";
  const sess = typeof env?.SESSION_SECRET === "string" ? env.SESSION_SECRET : "";
  return {
    oauthConfigured: !!id && secret.length >= 16,
    halfBroken: (!!id !== !!secret) ||
      (!!secret && secret.length < 16) || (!!sess && sess.length < 16),
    sessionMaterialOk: sess.length >= 16 || secret.length >= 16,
  };
}
export function notConfigured(extra = {}) {
  return json({ error: "not_configured", ...extra }, 503);
}

/* Strict query normalisation: unknown keys, duplicate keys, empty
   values, empty segments and non-canonical percent-encoding are
   all 400. Encoding variants of the same logical query
   (?repo=%61%2Fb vs ?repo=a%2Fb) otherwise mint unbounded edge
   cache keys and burn D1/RSS per random variant. spec maps key ->
   "encode" (raw must be encodeURIComponent(decoded), the client's
   form), "counts" (comma-joined encodeURIComponent entries) or
   "plain" (unreserved characters only). Returns Map or null. */
export function strictQuery(request, spec) {
  const url = new URL(request.url);
  const raw = url.search.startsWith("?") ? url.search.slice(1) : "";
  const out = new Map();
  if (!raw) return out;
  if (raw.length > 4096) return null;
  for (const pair of raw.split("&")) {
    const eq = pair.indexOf("=");
    if (eq <= 0) return null; /* bare key / empty segment */
    const key = pair.slice(0, eq), rawVal = pair.slice(eq + 1);
    if (!Object.hasOwn(spec, key) /* v185 prototype keys */ || out.has(key) || !rawVal) return null;
    let val;
    try { val = decodeURIComponent(rawVal.replace(/\+/g, "%20")); }
    catch { return null; }
    const kind = spec[key];
    const canonical = kind === "counts"
      ? val.split(",").map(encodeURIComponent).join(",")
      : kind === "plain" ? val : encodeURIComponent(val);
    if (rawVal !== canonical) return null;
    if (kind === "plain" && !/^[A-Za-z0-9._~-]+$/.test(val)) return null;
    out.set(key, val);
  }
  return out;
}

/* Private expensive GET same-origin matrix. These endpoints spend
   the signed-in user's GitHub quota / read private data, so a
   cross-site <img>/<script> trigger (which cannot read the reply
   but still burns quota) must not run them. Positive proof is
   required: Sec-Fetch-Site: same-origin, or a matching Origin.
   same-site (sibling subdomain), cross-site, a mismatching Origin,
   "none" alone (typed URL / bookmark) and no proof at all (older
   browser subresource, curl) are all refused. The site's own fetch
   always carries at least one proof. */
export function privateGetAllowed(request) {
  /* auditB P0-2: same originProof matrix as mutations — Origin
     first, custom header only with neither Origin nor
     Sec-Fetch-Site (v210 WebView fallback). */
  return originProof(request);
}

/* GitHub error contract, ONE mapping site-wide:
   401 -> 401 unauthorized (dead token, never disguised)
   403/429 rate limit -> 429 rate_limited + retry_after (+ header)
   403 other -> 403 forbidden; 404 -> 404 not_found;
   422 -> 422 unprocessable; anything else -> 502. */
export function retryAfterSeconds(headers) {
  const ra = headers?.get?.("retry-after");
  if (ra && /^\d+$/.test(ra.trim())) return Math.min(86400, Number(ra.trim()));
  if (ra) {
    const t = Date.parse(ra);
    if (Number.isFinite(t)) return Math.max(0, Math.min(86400, Math.ceil((t - Date.now()) / 1000)));
  }
  const reset = Number(headers?.get?.("x-ratelimit-reset") || 0);
  if (reset > 0) return Math.max(0, Math.min(86400, Math.ceil(reset - Date.now() / 1000)));
  return null;
}
/* v203 partial retry = MAX across rate-limited failures (first
   found reported early; client retried into the later reset).
   null retry_after = upstream gave no reset; client must apply
   its own default backoff. Local buckets always give >=1. */
export function maxRetryAfter(failures) {
  let best = null;
  for (const f of failures || []) {
    if (!f || !(isRateLimited(f) || f.rateLimited)) continue;
    const r = f.headers ? retryAfterSeconds(f.headers) : f.retryAfter ?? null;
    if (r !== null) best = best === null ? r : Math.max(best, r);
  }
  return best;
}
export function isRateLimited(res) {
  return res?.status === 429 || (res?.status === 403 &&
    (!!res.headers?.get?.("retry-after") ||
     res.headers?.get?.("x-ratelimit-remaining") === "0"));
}
/* Error object carrying the contract fields (for paging helpers). */
export function githubFailure(res) {
  const e = new Error(`github ${res.status}`);
  e.status = res.status;
  e.rateLimited = isRateLimited(res);
  e.retryAfter = e.rateLimited ? retryAfterSeconds(res.headers) : null;
  return e;
}
export function githubError(resOrErr, extra = {}) {
  const status = typeof resOrErr === "number" ? resOrErr : resOrErr?.status;
  const rate = typeof resOrErr === "object" && resOrErr !== null &&
    ("headers" in resOrErr ? isRateLimited(resOrErr) : !!resOrErr.rateLimited);
  const retry = rate
    ? ("headers" in (resOrErr || {}) ? retryAfterSeconds(resOrErr.headers)
       : resOrErr.retryAfter ?? null)
    : null;
  if (status === 401) return json({ error: "unauthorized", status: 401, ...extra }, 401);
  if (rate || status === 429) {
    const headers = retry !== null ? { "Retry-After": String(retry) } : {};
    /* v394: forward the rate window so the client gate can back off
       to reset instead of guessing (validated numeric shapes only) */
    for (const name of ["x-ratelimit-remaining", "x-ratelimit-limit",
        "x-ratelimit-reset"]) {
      const v = resOrErr?.headers?.get?.(name) || "";
      if (/^\d{1,12}$/.test(v)) headers[name] = v;
    }
    return json({ error: "rate_limited", status: 429, rate_limited: true,
      retry_after: retry, ...extra }, 429, headers);
  }
  if (status === 403) return json({ error: "forbidden", status: 403, ...extra }, 403);
  if (status === 404) return json({ error: "not_found", status: 404, ...extra }, 404);
  if (status === 422) return json({ error: "unprocessable", status: 422, ...extra }, 422);
  return json({ error: "github_unavailable", status: status || 502, ...extra }, 502);
}

/* Live token proof for writes / owner queue: the sealed session
   alone is not authority — the GitHub token must still be valid
   AND belong to the session uid. Returns {ok, login, avatar} or
   {ok:false, response} with the unified error contract. */
export async function verifyGitHubToken(sess, deadline = null) {
  const res = await ghFetch(sess.token, "/user", { timeoutMs: 5000, deadline });
  if (!res.ok) return { ok: false, response: githubError(res) };
  const me = await res.json().catch(() => null);
  if (!me || me.id !== sess.uid || !validLogin(me.login)) {
    return { ok: false, response: json({ error: "unauthorized", status: 401 }, 401) };
  }
  return { ok: true, login: me.login,
    avatar: typeof me.avatar_url === "string" ? me.avatar_url : sess.avatar || "" };
}

/* Isolate single-flight + optional short cache for private GETs.
   Key MUST include uid (callers do), so users never share a slot.
   ttlMs=0 coalesces only while in flight; a positive ttl replays
   the stored status/body/headers briefly. Error responses are
   never replayed past the in-flight window. Bounded map. */
const privateSlots = new Map();

/* v191 per-uid rate buckets: same-origin proof stops cross-site
   triggers and single-flight merges concurrent twins, but neither
   brakes a signed-in loop (me ~17 upstream calls/request, live 4
   searches, fork unbounded) burning the user's GitHub quota, the
   shared Pages Functions pool and the OAuth App's reputation.
   Isolate-local token buckets, zero KV/D1: honest limit is
   per-isolate counting (distributed loops multiply by colo count)
   — this brakes loops/misfires/single-point abuse, it is not a
   hard security boundary. Costs are upstream-weighted and buckets
   are shared across endpoints so switching routes cannot dodge.
   Keyed by uid (sealed cookie, unforgeable), never tokenSlot, so
   re-login does not reset the allowance. */
/* v200 shared upstream pool: read+mutation drew on SEPARATE
   buckets while both spend GitHub core quota (5000/h), and read
   refilled 2/s = 7200/h — over quota by construction, endpoint
   switching stacked further. One core bucket refills 1.1/s
   (~3960/h, headroom kept); search 0.33/s (~1188/h under the
   1800/h search cap). Costs are worst-case upstream counts.
   Isolate-local: colo count multiplies the ceiling (OPS note);
   hard limit is a CF WAF rate rule. */
const BUCKETS = {
  core: { capacity: 240, refillPerSec: 1.1 },
  search: { capacity: 20, refillPerSec: 0.33 },
  fork: { capacity: 10, refillPerSec: 1 / 60 }, /* v257: 3/10min locked legit forks */
  social: { capacity: 30, refillPerSec: 1 / 6 }, /* v202 star/follow farm brake */
};
const BUCKET_ALIAS = { read: "core", mutation: "core" };
const uidBuckets = new Map(); /* `${bucket}:${uid}` -> {tokens, at} */
/* v205 eviction honesty: the old hard cap with oldest-first eviction let a key-minting
   flood evict a DRAINED bucket, silently resetting its allowance.
   Only near-refilled buckets (>=90% of capacity, reset is a
   rounding error) may be evicted; if the map is full of drained
   buckets the NEW key fails closed with a retry instead of
   stealing someone else's debt. Returns true when room exists. */
function makeBucketRoom(map, cap, specs, now) {
  if (map.size < cap) return true;
  let evict = 128;
  for (const [k, b] of map) {
    const spec = specs[k.slice(0, k.indexOf(":"))];
    if (!spec) { map.delete(k); if (--evict <= 0) break; continue; }
    const tokens = Math.min(spec.capacity,
      b.tokens + ((now - b.at) / 1000) * spec.refillPerSec);
    if (tokens >= spec.capacity * 0.9) {
      map.delete(k);
      if (--evict <= 0) break;
    }
  }
  return map.size < cap;
}
/* v205 clock injection (nowMs) so refill/eviction are behavior-
   tested deterministically instead of sleeping in tests. */
export function chargeUid(uid, charges, nowMs = Date.now()) {
  /* charges: [[bucket, cost], ...] — all-or-nothing: a rejected
     charge deducts nothing. Returns null when allowed, else
     retry_after seconds. */
  const now = nowMs;
  const plan = [];
  /* v202 aggregate same-bucket charges first: read+mutation both
     alias core and each checked the undeducted balance (overspend) */
  const merged = new Map();
  for (const [rawName, cost] of charges || []) {
    const alias = BUCKET_ALIAS[rawName] || rawName;
    merged.set(alias, (merged.get(alias) || 0) + cost);
  }
  let retryMax = null; /* v203 retry = longest wait, not first */
  for (const [rawName, cost] of merged) {
    const name = BUCKET_ALIAS[rawName] || rawName;
    const spec = BUCKETS[name];
    /* v203 unknown bucket / bad cost fail closed, never silently
       unbraked (typo'd bucket name = no limit, no alarm) */
    if (!spec || !Number.isFinite(cost) || cost <= 0 || cost > spec.capacity)
      return 3600;
    const key = `${name}:${uid}`;
    let b = uidBuckets.get(key);
    if (b) { uidBuckets.delete(key); uidBuckets.set(key, b); } /* v203 LRU touch */
    if (!b) {
      /* v205 full of drained buckets: new uid waits, drained
         buckets keep their debt (see makeBucketRoom). */
      if (!makeBucketRoom(uidBuckets, 2048, BUCKETS, now)) return 60;
      b = { tokens: spec.capacity, at: now };
      uidBuckets.set(key, b);
    }
    const tokens = Math.min(spec.capacity,
      b.tokens + ((now - b.at) / 1000) * spec.refillPerSec);
    if (tokens < cost) {
      retryMax = Math.max(retryMax || 0,
        Math.max(1, Math.ceil((cost - tokens) / spec.refillPerSec)));
      continue; /* v203 check every bucket, deduct none */
    }
    plan.push([b, tokens - cost]);
  }
  if (retryMax !== null) return retryMax;
  for (const [b, tokens] of plan) { b.tokens = tokens; b.at = now; }
  return null;
}
/* v200 per-IP brake for PUBLIC reads (comments/news): canonical
   keys stopped variant-minting, but distinct legal keys still
   reached D1/RSS unbounded. Only cf-connecting-ip is trusted
   (XFF is attacker-controlled); missing header shares one
   conservative bucket instead of bypassing. Isolate-local brake,
   not a hard boundary. Returns null=allowed, else retry_after. */
const ipBuckets = new Map();
/* v203 IP cost tiers: one shared bucket priced a stats beacon
   (near-free, deduped) the same as a news-list producer (7 RSS +
   48 cover fetches) and let endpoints starve each other behind
   one NAT. Separate buckets, producer-priced costs at call sites:
   light=invalid/counts, write=stats, d1=comment thread,
   rss=news article/list, auth=OAuth login/callback. */
const IP_BUCKETS = {
  light: { capacity: 120, refillPerSec: 2 },
  write: { capacity: 30, refillPerSec: 0.5 },
  d1: { capacity: 60, refillPerSec: 1 },
  rss: { capacity: 40, refillPerSec: 0.5 },
  auth: { capacity: 240, refillPerSec: 2 }, /* v228 shared NAT + v238 device poll */
  media: { capacity: 600, refillPerSec: 20 }, /* v257 CN fallback: one screen = dozens of images, own bucket */
};
/* Audit IPv6 expansion: the old split-and-slice /64 key read
   compressed forms literally, so 2001:db8::1 and
   2001:0db8:0000:0000:ffff::1 — the same /64 — minted separate
   buckets, and host bits leaked into the key of short forms.
   Expand to eight hextets first (embedded IPv4 tail and zone id
   handled), then aggregate the first 64 bits numerically, so
   spelling variants (compression, leading zeros, case) share
   one bucket. A malformed address is "unknown", never a fresh
   bucket per garbage spelling. */
function expandIpv6(ip) {
  let s = ip.toLowerCase();
  const zone = s.indexOf("%");
  if (zone >= 0) s = s.slice(0, zone);
  if (s.includes(".")) {
    const cut = s.lastIndexOf(":");
    if (cut < 0) return null;
    const octets = s.slice(cut + 1).split(".");
    if (octets.length !== 4 ||
        !octets.every((o) => /^\d{1,3}$/.test(o) && Number(o) <= 255))
      return null;
    const [a, b, c, d] = octets.map(Number);
    s = s.slice(0, cut + 1) +
      ((a << 8) | b).toString(16) + ":" + ((c << 8) | d).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const parse = (part) => part === "" ? []
    : part.split(":").map((h) =>
        /^[0-9a-f]{1,4}$/.test(h) ? parseInt(h, 16) : NaN);
  const head = parse(halves[0]);
  const tail = halves.length === 2 ? parse(halves[1]) : null;
  if (tail !== null && head.length + tail.length > 7) return null;
  const groups = tail === null ? head
    : [...head, ...Array(8 - head.length - tail.length).fill(0), ...tail];
  if (groups.length !== 8 || groups.some((g) => !Number.isInteger(g)))
    return null;
  return groups;
}
function ipKey(request) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  /* v203 IPv6 /64 aggregation: rotating host bits minted buckets */
  if (ip.includes(":")) {
    const groups = expandIpv6(ip);
    if (!groups) return "unknown";
    return groups.slice(0, 4).map((g) => g.toString(16)).join(":") + "::/64";
  }
  return ip;
}
export function chargeIp(request, bucket = "light", cost = 1, nowMs = Date.now()) {
  if (typeof bucket === "number") { cost = bucket; bucket = "light"; }
  const base = IP_BUCKETS[bucket];
  if (!base || !Number.isFinite(cost) || cost <= 0 || cost > base.capacity)
    return 3600; /* v203 fail closed */
  const who = ipKey(request);
  /* v205 missing cf-connecting-ip: real traffic always carries it;
     headerless callers share ONE quarter-size bucket, so stripping
     the header is self-limiting and cannot DoS identified users. */
  const spec = who === "unknown"
    ? { capacity: Math.max(1, Math.floor(base.capacity / 4)),
        refillPerSec: base.refillPerSec / 4 }
    : base;
  /* cost scales with the bucket, else a 20-cost news list could
     never fit a 10-capacity unknown rss bucket (permanent 429) */
  if (who === "unknown") cost = Math.max(1, Math.ceil(cost / 4));
  if (cost > spec.capacity) return 3600;
  const key = `${bucket}:${who}`;
  const now = nowMs;
  let b = ipBuckets.get(key);
  if (b) { ipBuckets.delete(key); ipBuckets.set(key, b); } /* v203 LRU */
  if (!b) {
    if (!makeBucketRoom(ipBuckets, 4096, IP_BUCKETS, now)) return 60;
    b = { tokens: spec.capacity, at: now };
    ipBuckets.set(key, b);
  }
  const tokens = Math.min(spec.capacity,
    b.tokens + ((now - b.at) / 1000) * spec.refillPerSec);
  if (tokens < cost) { b.tokens = tokens; b.at = now;
    return Math.max(1, Math.ceil((cost - tokens) / spec.refillPerSec)); }
  b.tokens = tokens - cost; b.at = now;
  return null;
}
export function rateLimitedResponse(retryAfter) {
  return json({ error: "rate_limited", status: 429, rate_limited: true,
    retry_after: retryAfter }, 429, { "Retry-After": String(retryAfter) });
}

export async function coalescePrivate(key, ttlMs, producer, charge = null) {
  /* v189 invalidation generation: an invalidated in-flight entry is
     never joined by new callers (they wait it out, then rerun) and
     producer throws become the unified 502 JSON contract, never a
     bare 500 HTML page breaking client JSON parsing. */
  for (;;) {
  const now = Date.now();
  let entry = privateSlots.get(key);
  /* v198 entry state machine: inflight (exp=Infinity, never
     expires mid-flight — ttl runs from COMPLETION) -> cached
     (exp=done+ttl) -> dead. Dead+settled must be deleted by the
     waiter or ttl>0+invalidate microtask-loops forever. */
  if (entry && entry.done && entry.exp <= now) { privateSlots.delete(key); entry = null; }
  if (entry?.dead) {
    await entry.promise.catch(() => {});
    if (privateSlots.get(key) === entry) privateSlots.delete(key);
    continue;
  }
  let creator = false;
  if (!entry) {
    creator = true;
    /* v191 charge only the caller that actually runs the producer;
       joiners ride free. Rejected = unified 429, no entry, no
       upstream call. v218: the charge lives OUTSIDE the producer
       (here, before it starts) — a producer that charged itself
       billed whichever twin created the flight and poisoned
       joiners with its 429. */
    if (charge) {
      const retry = chargeUid(charge.uid, charge.charges);
      if (retry !== null) return rateLimitedResponse(retry);
    }
    const promise = (async () => {
      let res;
      try { res = await producer(); }
      catch { res = json({ error: "github_unavailable" }, 502); }
      const headers = [...res.headers.entries()]
        .filter(([k]) => k.toLowerCase() !== "set-cookie");
      /* v218 creator-only Set-Cookie, never replays from the coalesce cache:
         auth/me renewal/clear cookies stored in the slot were
         re-sent to every joiner/replay for the TTL (stale
         re-seal, repeated clear). Only the creator receives
         them; joiners get the body and renew on their next
         uncached request. */
      const cookies = typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie() : [];
      return { status: res.status, text: await res.text(), headers, cookies };
    })();
    entry = { exp: Infinity, done: false, promise };
    privateSlots.set(key, entry);
    const drop = () => {
      if (privateSlots.get(key) === entry) privateSlots.delete(key);
    };
    promise.then((r) => {
      entry.done = true;
      entry.exp = Date.now() + Math.max(0, ttlMs);
      /* v214 coalesce429: a 200 body carrying rate_limited (auth/me
         legs) must not replay from TTL cache with stale retry_after */
      if (ttlMs <= 0 || r.status >= 400 || entry.dead ||
          r.text.includes('"rate_limited":true')) drop();
    }, () => { entry.done = true; drop(); });
    if (privateSlots.size > 512) {
      /* v192 evict only completed+expired entries: deleting an
         in-flight/dead entry breaks single-flight + wait-out
         (joiner reruns producer, old result can land late).
         Over-limit flights stay; map shrinks as they settle. */
      for (const [k, v] of privateSlots)
        if (k !== key && !v.dead && v.done && v.exp <= now) privateSlots.delete(k);
    }
  }
  const r = await entry.promise;
  const headers = creator
    ? [...r.headers, ...r.cookies.map((c) => ["set-cookie", c])]
    : r.headers;
  return new Response(r.text, { status: r.status, headers });
  }
}
export function invalidatePrivate(prefix) {
  for (const [k, v] of privateSlots)
    if (k.startsWith(prefix)) { v.dead = true; /* v189 wait-out, no join */ }
}
/* Cache-slot identity: uid + a fingerprint of the current token.
   Keying by uid alone would replay private data for the cache TTL
   after the token was revoked / the user re-logged in. The raw
   token never enters the key. */
export async function tokenSlot(sess) {
  const digest = await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode(sess.token));
  const hex = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${sess.uid}:${hex.slice(0, 16)}`;
}

/* v253 account-system专题: refresh lives in the GATE, not only
   auth/me. Before, a user returning after the ~8h access-token
   expiry whose first action was star/fork/follow/comment/profile
   hit GitHub with a dead token -> 401 -> "没生效/掉线", even
   though a valid refresh token sat sealed in the cookie.
   Single-flight per refresh-token fingerprint inside the isolate:
   concurrent tabs/requests share ONE exchange (rotation makes a
   second use of the same refresh token invalid; see
   AUTH-LEDGER.json). Window 10min skew (research: >=60s, 5min
   reasonable) shrinks the cross-isolate race vs the old 7d/30m.
   Transient failure keeps the session; only invalid_grant after
   expiry proves death. */
const refreshFlights = new Map();
export async function refreshSessionToken(env, sess) {
  const now = Math.floor(Date.now() / 1000);
  if (!sess.refresh || !sess.token_exp || sess.token_exp - now > 600)
    return { state: "none", headers: [] };
  const digest = await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode(sess.refresh));
  const key = `${sess.uid}:` + [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
  if (!refreshFlights.has(key)) {
    const flight = (async () => {
      const payload = { client_id: env.GITHUB_CLIENT_ID,
        grant_type: "refresh_token", refresh_token: sess.refresh };
      payload["client_" + "secret"] = env.GITHUB_CLIENT_SECRET;
      /* v257: one retry on network/5xx (CN jitter at the 8h expiry
         boundary must not read as 掉线); invalid_grant never retries.
         v419 #121: that retry reuses the same refresh token. If the
         first attempt rotated at GitHub but its response was lost
         (network throw / 5xx), the retry's invalid_grant only proves
         the token was already spent -- possibly by our own first
         attempt -- not that the grant is revoked. Track the
         ambiguous first failure so invalid_grant after it reads as
         race/retryable ("kept" + race), never dead. A first-attempt
         invalid_grant (no ambiguity) still proves death below. */
      let ambiguous = false;
      for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await fetch("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: { Accept: "application/json",
            "Content-Type": "application/json",
            "User-Agent": "gitgit (gitgit.songsong.win)" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(4000),
        });
        const data = await r.json().catch(() => null);
        if (r.status >= 500 && attempt === 0) { ambiguous = true; continue; }
        /* A refreshed grant must satisfy the FULL policy (core +
           allowlist), not just have no excess: a read:user-only
           refresh is not a usable grant. Missing/empty scope field
           keeps the previously sealed record ONLY when that record
           is known-safe; an unknown or excess sealed grant cannot
           be laundered through a scope-less refresh. Dead here ->
           re-authorize after revoking the old grant. Transient
           failures below stay "kept", never re-labelled no-access. */
        const allowListsScope = Array.isArray(sess.scopes) &&
          sess.scopes.includes(LISTS_SCOPE);
        if (r.ok && typeof data?.scope === "string" && data.scope.trim()
            ? !grantPolicy(data.scope, { allowListsScope }).ok
            : r.ok && !grantPolicy(sess.scopes,
                { allowListsScope: true }).ok) {
          console.log("oauth refresh grant outside scope policy");
          return { state: "dead" };
        }
        if (r.ok && typeof data?.access_token === "string" &&
            data.access_token.length >= 10 && data.access_token.length <= 512) {
          return { state: "refreshed", token: data.access_token,
            refresh: typeof data.refresh_token === "string" &&
              data.refresh_token.length >= 10 &&
              data.refresh_token.length <= 512
              ? data.refresh_token : sess.refresh,
            token_exp: Number.isSafeInteger(data.expires_in) &&
              data.expires_in > 0
              ? Math.floor(Date.now() / 1000) + data.expires_in : undefined,
            scopes: typeof data.scope === "string" && data.scope
              ? parseGrantScopes(data.scope) : undefined };
        }
        console.log("oauth refresh failed:", r.status,
          String(data?.error || "").slice(0, 64).replace(/[^\w.-]/g, ""));
        if (data?.error === "invalid_grant" && ambiguous)
          return { state: "kept", race: true };
        if (data?.error === "invalid_grant" && sess.token_exp <= now)
          return { state: "dead" };
        return { state: "kept" };
      } catch (e) {
        console.log("oauth refresh network error:", String(e).slice(0, 80));
        if (attempt === 0) { ambiguous = true; continue; }
        return { state: "kept" };
      }
      }
      return { state: "kept" };
    })();
    refreshFlights.set(key, flight);
    flight.finally(() => refreshFlights.delete(key));
  }
  const got = await refreshFlights.get(key);
  if (got.state === "refreshed") {
    sess.token = got.token; sess.refresh = got.refresh;
    sess.token_exp = got.token_exp;
    if (got.scopes) sess.scopes = got.scopes;
    return { state: "refreshed", headers: [
      ["Set-Cookie", await makeSessionCookie(env, sess)],
      ["Set-Cookie", legacySessionCookieClear()]] };
  }
  return { state: got.state, race: !!got.race, headers: [] };
}
/* Attach gate cookie headers (refreshed session) to any response. */
export function attachGate(response, gate) {
  if (!gate?.headers?.length) return response;
  const headers = new Headers(response.headers);
  for (const [k, v] of gate.headers) headers.append(k, v);
  return new Response(response.body, { status: response.status, headers });
}

/* Auth gate for private endpoints: same-origin proof (GETs),
   half-broken secret config -> 503, no session -> 401.
   v253: gate also refreshes an expiring access token; callers
   MUST attachGate() their final response so the rotated cookie
   reaches the browser (guards assert every gate caller does). */
export async function sessionGate(env, request, { privateGet = false } = {}) {
  if (privateGet && !privateGetAllowed(request))
    return { response: json({ error: "cross-origin" }, 403) };
  if (secretConfig(env).halfBroken) return { response: notConfigured() };
  const sess = await getSession(env, request);
  if (!sess) return { response: json({ error: "unauthorized" }, 401) };
  const refreshed = await refreshSessionToken(env, sess);
  if (refreshed.state === "dead")
    /* v254 #12 P0: invalid_grant may be the concurrent-rotation
       LOSER; clearing here can wipe the winner's fresh cookie.
       401 without clear — re-login overwrites if truly dead.
       v257: retryable marker so client re-checks me before
       flipping to logged-out UI (winner cookie may land next). */
    return { response: json({ error: "unauthorized", status: 401,
      refresh_race: true, retryable: true }, 401) };
  if (refreshed.state === "kept" && sess.token_exp &&
      sess.token_exp <= Math.floor(Date.now() / 1000))
    /* v257 P0: transient refresh failure + expired access — same
       contract as me (v254): 503 retryable, never spend a dead
       token on star/fork/follow/comment (401 read as 没生效/掉线). */
    return { response: json({ error: "refresh_unavailable",
      retryable: true, ...(refreshed.race ? { refresh_race: true } : {}) },
      503) };
  /* Migration gate: a session sealed before scopes were recorded,
     or with excess/missing-core grant, is identity-only. It must
     never read or mutate private resources with the old grant;
     re-authorize first. Checked AFTER refresh so a compliant
     refreshed grant heals the session, and after dead/kept above
     so transient refresh semantics are unchanged. Identity
     endpoints (auth/me identity, logout) do not pass this gate. */
  if (sessionNeedsReauthorize(sess))
    return { response: json({ error: "reauthorize_required",
      reauthorize_required: true }, 403) };
  return { sess, headers: refreshed.headers };
}

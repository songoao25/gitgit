/* GET /api/auth/callback — verify state from the sealed cookie (one-time:
   cookie cleared on every outcome), exchange code + PKCE verifier, fetch
   the GitHub identity (numeric id is the stable key), set the encrypted
   stateless session cookie. Failures carry a distinguishable reason;
   only GitHub's error field is logged — never code/token/secret values. */
import {
  ghFetch, makeSessionCookie,
  oauthCookie, legacyOauthCookieClear, legacySessionCookieClear,
  oauthRedirectUri, authLandingOrigin,
  secretConfig, makeDeadline, HANDLER_BUDGET_MS, chargeIp,
  readOauthSlots, sealOauthSlots,
} from "../../_lib/session.js";
import { countEventOnce } from "../../_lib/stats.js";

export async function onRequestGet(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);
  const fail = (reason, retryAfter = null) => {
    /* audit soon/rate contract: the client keys the "coming
       soon" toast off ?auth=soon, so reason=soon under
       auth=error never reached it; rate keeps its own reason
       and now carries the bucket's Retry-After instead of
       discarding it. */
    const headers = new Headers({
      Location: reason === "soon"
        ? `${(authLandingOrigin(env, request) || "")}/?auth=soon`
        : `${(authLandingOrigin(env, request) || "")}/?auth=error&reason=${reason}`,
      "Cache-Control": "no-store",
      ...(retryAfter !== null ? { "Retry-After": String(retryAfter) } : {}),
    });
    /* v218 multi-slot: only THIS state is consumed; other tabs'
       pending logins survive this callback's outcome */
    headers.append("Set-Cookie", remainingCookie);
    headers.append("Set-Cookie", legacyOauthCookieClear()); /* v162 migration */
    return new Response(null, { status: 302, headers });
  };
  let remainingCookie = oauthCookie("", 0);
  /* v183 half-broken secret config fails the same way as absent */
  const cfg = secretConfig(env);
  const redirectUri = oauthRedirectUri(env);
  if (!cfg.oauthConfigured || cfg.halfBroken || !redirectUri)
    return fail("soon");
  /* duplicate query keys are never a real GitHub redirect */
  const seenKeys = new Set();
  for (const k of url.searchParams.keys()) {
    if (seenKeys.has(k)) return fail("state");
    seenKeys.add(k);
  }

  if (url.searchParams.get("error")) {
    console.log("oauth authorize error:", String(url.searchParams.get("error")).slice(0, 64).replace(/[^\w.-]/g, "")); /* v181 log injection */
    return fail("denied");
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return fail("state");

  const slots = await readOauthSlots(env, request).catch(() => ({}));
  const pending = slots[state] || null;
  delete slots[state]; /* one-time: consumed whatever happens next */
  remainingCookie = await sealOauthSlots(env, slots).catch(() => null)
    || oauthCookie("", 0);
  if (!pending || typeof pending.verifier !== "string" ||
      pending.verifier.length < 43 ||
      !Number.isSafeInteger(pending.exp) ||
      pending.exp < Math.floor(Date.now() / 1000)) {
    /* v238 log the flavour: no-cookie = webview hop / blocked
       cookies (in-app browsers), no-slot = expired or replayed */
    console.log("oauth state verification failed:",
      !request.headers.get("cookie")?.includes("__Host-gg_oauth=")
        ? "no-cookie" : !pending ? "no-slot" : "expired");
    return fail("state");
  }
  /* v203 fake-code loops burned token-exchange upstream unbounded;
     v228 cost 1 (shared carrier/campus NAT: cost 2 + cap 30 made
     whole NATs fail login as reason=rate) */
  const authRetry = chargeIp(request, "auth", 1);
  if (authRetry !== null) return fail("rate", authRetry);

  const payload = {
    client_id: env.GITHUB_CLIENT_ID,
    code,
    redirect_uri: redirectUri,
    code_verifier: pending.verifier,
  };
  payload["client_" + "secret"] = env.GITHUB_CLIENT_SECRET;

  const deadline = makeDeadline(HANDLER_BUDGET_MS.callback); /* v191 shared */
  let tokenData;
  try {
    /* v228 token exchange retry: one retry on network throw / 5xx
       (CN->github.com path + GitHub blips killed whole logins as
       reason=token). A definitive 4xx/error body never retries —
       the code is single-use and already judged. */
    let tokenRes = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        tokenRes = await fetch("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "User-Agent": "gitgit (gitgit.songsong.win)",
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(Math.max(50, Math.min(8000, deadline.remaining()))),
        });
      } catch (e) {
        if (attempt === 1 || deadline.remaining() < 1500) throw e;
        continue;
      }
      if (tokenRes.status < 500 || attempt === 1) break;
      await tokenRes.text().catch(() => {});
    }
    tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenData || typeof tokenData !== "object") tokenData = {};
    /* Audit token contract: the sealed session is only as good
       as this response. Token length/charset must satisfy the
       same bounds getSession enforces (10-512, printable) or
       login "succeeds" into an instantly-invalid cookie;
       token_type must be bearer; and the GRANTED scope must
       cover every required scope (repo implies public_repo,
       user implies read:user + user:follow) or star/fork/
       follow/notifications fail later as unexplained 403s.
       Checked before the /user fetch so a bad grant burns no
       further upstream. */
    const granted = new Set(
      (typeof tokenData.scope === "string" ? tokenData.scope : "")
        .split(/[,\s]+/).filter(Boolean));
    /* v228 notifications is NOT login-critical: requiring it killed
       whole logins (reason=token) for grants GitHub issued without
       it; notification centre degrades/re-prompts on its own.
       Core = star/fork (public_repo) + follow (user:follow). */
    const scopeOk =
      (granted.has("public_repo") || granted.has("repo")) &&
      (granted.has("user:follow") || granted.has("user"));
    if (!granted.has("notifications") && !granted.has("repo"))
      console.log("oauth grant without notifications scope (login continues)");
    const tokenOk = typeof tokenData.access_token === "string" &&
      tokenData.access_token.length >= 10 &&
      tokenData.access_token.length <= 512 &&
      /^[!-~]+$/.test(tokenData.access_token) &&
      (tokenData.token_type === undefined ||
        String(tokenData.token_type).toLowerCase() === "bearer");
    if (!tokenRes.ok || !tokenOk || !scopeOk) {
      console.log("oauth token exchange failed:", String(tokenData.error || tokenRes.status).slice(0, 64).replace(/[^\w.-]/g, ""));
      /* v228 failure reasons the user can act on, not one token blob:
         expired/reused code -> state (relogin), missing core scope
         -> scope (re-consent), bad secret -> secret. */
      if (tokenData.error === "incorrect_client_credentials") return fail("secret");
      if (tokenData.error === "bad_verification_code" ||
          tokenData.error === "incorrect_code_verifier") return fail("state");
      if (tokenOk && !scopeOk) return fail("scope");
      return fail("token");
    }
  } catch (e) {
    console.log("oauth token exchange network error:", String(e).slice(0, 120));
    return fail("token");
  }

  let meRes;
  try { meRes = await ghFetch(tokenData.access_token, "/user", { deadline }); }
  catch { return fail("user"); }
  if (!meRes.ok) {
    console.log("oauth user fetch failed:", meRes.status);
    return fail("user");
  }
  const me = await meRes.json().catch(() => null); /* v159 shape guard */
  if (typeof me?.login !== "string" ||
      !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(me.login) ||
      !Number.isSafeInteger(me.id) || me.id <= 0) return fail("user");

  /* v218 expiring-token OAuth apps return refresh_token +
     expires_in; the old code dropped both, so the session died
     silently at token expiry with no refresh path. Seal them;
     an expiring token WITHOUT a refresh token is an operator
     misconfiguration worth a loud log (never the values). */
  const refresh = typeof tokenData.refresh_token === "string" &&
    tokenData.refresh_token.length >= 10 &&
    tokenData.refresh_token.length <= 512 &&
    /^[!-~]+$/.test(tokenData.refresh_token)
    ? tokenData.refresh_token : undefined;
  const expiresIn = Number.isSafeInteger(tokenData.expires_in) &&
    tokenData.expires_in > 0 ? tokenData.expires_in : null;
  if (expiresIn && !refresh)
    console.log("oauth expiring token without refresh_token: check OAuth app token expiration settings");
  countEventOnce(env, "login", String(me.id), ctx); /* v183 waitUntil: redirect never waits on stats */
  const headers = new Headers({
    Location: `${(authLandingOrigin(env, request) || "")}/?auth=ok`,
    "Cache-Control": "no-store",
  });
  headers.append("Set-Cookie", await makeSessionCookie(env, {
    token: tokenData.access_token,
    login: me.login,
    /* audit: avatar is sealed into the cookie — an unbounded
       avatar_url bloats every request's Cookie header (and can
       push it past browser limits, silently dropping the
       session). Over-long avatars drop to "" (client falls
       back to github.com/<login>.png); login never fails on it. */
    avatar: typeof me.avatar_url === "string" && me.avatar_url.length <= 512
      ? me.avatar_url : "",
    uid: me.id,
    refresh,
    token_exp: expiresIn
      ? Math.floor(Date.now() / 1000) + expiresIn : undefined,
  }));
  headers.append("Set-Cookie", legacySessionCookieClear()); /* v162 migration */
  headers.append("Set-Cookie", remainingCookie); /* v218 other slots live */
  headers.append("Set-Cookie", legacyOauthCookieClear());
  return new Response(null, { status: 302, headers });
}

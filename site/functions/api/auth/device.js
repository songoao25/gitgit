/* POST /api/auth/device — GitHub OAuth device flow (v238).
   Why: in-app browsers (Douyin/WeChat/QQ) lose the state cookie
   when the authorize page hops webviews, so the classic redirect
   flow fails as reason=state and the session lands in a context
   the user never returns to. Device flow needs no redirect and
   no cookie round-trip: the user enters a short code on
   github.com/login/device in ANY browser, this page polls, and
   the session cookie is set on this origin directly.
   Requires "Enable Device Flow" in the OAuth App settings;
   until then GitHub answers device_flow_disabled and the client
   falls back to the redirect flow with honest copy. */
import {
  json, OAUTH_SCOPE, ghFetch, makeSessionCookie,
  legacySessionCookieClear, secretConfig, chargeIp, appEnvironment,
  rateLimitedResponse, sameOrigin, readJsonBody,
} from "../../_lib/session.js";
import { countEventOnce } from "../../_lib/stats.js";

const GH = {
  Accept: "application/json",
  "Content-Type": "application/json",
  "User-Agent": "gitgit (gitgit.songsong.win)",
};

async function ghPost(url, payload) {
  const r = await fetch(url, {
    method: "POST", headers: GH, body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data: data && typeof data === "object" ? data : {} };
}

export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const cfg = secretConfig(env);
  /* #30: device flow has no redirect to isolate, so preview may
     only run it with its own OAuth app (OAUTH_REDIRECT_URI set
     as the marker of a separate preview app). */
  if (!cfg.oauthConfigured || cfg.halfBroken ||
      (appEnvironment(env) !== "production" &&
       !env.OAUTH_REDIRECT_URI))
    return json({ error: "not_configured" }, 503);
  const body = await readJsonBody(request, 4096);
  const action = body?.action;
  if (action !== "start" && action !== "poll")
    return json({ error: "bad request" }, 400);
  const retry = chargeIp(request, "auth", 1);
  if (retry !== null) return rateLimitedResponse(retry);

  if (action === "start") {
    let out;
    try {
      out = await ghPost("https://github.com/login/device/code", {
        client_id: env.GITHUB_CLIENT_ID, scope: OAUTH_SCOPE,
      });
    } catch { return json({ error: "github_unreachable" }, 502); }
    if (out.data.error === "device_flow_disabled") {
      console.log("oauth device flow disabled in app settings");
      return json({ error: "device_flow_disabled" }, 409);
    }
    const d = out.data;
    if (!out.ok || typeof d.device_code !== "string" ||
        typeof d.user_code !== "string" ||
        typeof d.verification_uri !== "string")
      return json({ error: "device_start_failed" }, 502);
    return json({
      device_code: d.device_code,
      user_code: d.user_code,
      verification_uri: d.verification_uri,
      expires_in: Number.isSafeInteger(d.expires_in) ? d.expires_in : 900,
      interval: Number.isSafeInteger(d.interval) && d.interval >= 5
        ? d.interval : 5,
    });
  }

  /* poll */
  const deviceCode = typeof body.device_code === "string"
    ? body.device_code : "";
  if (deviceCode.length < 10 || deviceCode.length > 512 ||
      !/^[!-~]+$/.test(deviceCode))
    return json({ error: "bad request" }, 400);
  const payload = {
    client_id: env.GITHUB_CLIENT_ID,
    device_code: deviceCode,
    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
  };
  payload["client_" + "secret"] = env.GITHUB_CLIENT_SECRET;
  let out;
  try {
    out = await ghPost("https://github.com/login/oauth/access_token", payload);
  } catch { return json({ error: "github_unreachable" }, 502); }
  const d = out.data;
  if (d.error === "authorization_pending")
    return json({ pending: true });
  if (d.error === "slow_down")
    return json({ pending: true,
      interval: Number.isSafeInteger(d.interval) ? d.interval : 10 });
  if (d.error === "expired_token" || d.error === "access_denied" ||
      d.error === "device_flow_disabled")
    return json({ error: d.error }, 409);
  /* same token/scope contract as callback.js (v228 core scopes) */
  const granted = new Set(
    (typeof d.scope === "string" ? d.scope : "").split(/[,\s]+/).filter(Boolean));
  const scopeOk =
    (granted.has("public_repo") || granted.has("repo")) &&
    (granted.has("user:follow") || granted.has("user"));
  const tokenOk = typeof d.access_token === "string" &&
    d.access_token.length >= 10 && d.access_token.length <= 512 &&
    /^[!-~]+$/.test(d.access_token) &&
    (d.token_type === undefined ||
      String(d.token_type).toLowerCase() === "bearer");
  if (!out.ok || !tokenOk || !scopeOk) {
    console.log("oauth device token failed:",
      String(d.error || out.status).slice(0, 64).replace(/[^\w.-]/g, ""));
    return json({ error: tokenOk && !scopeOk ? "scope" : "token" }, 502);
  }
  const meRes = await ghFetch(d.access_token, "/user", { timeoutMs: 5000 });
  if (!meRes.ok) return json({ error: "user" }, 502);
  const me = await meRes.json().catch(() => null);
  if (typeof me?.login !== "string" ||
      !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(me.login) ||
      !Number.isSafeInteger(me.id) || me.id <= 0)
    return json({ error: "user" }, 502);
  const refresh = typeof d.refresh_token === "string" &&
    d.refresh_token.length >= 10 && d.refresh_token.length <= 512 &&
    /^[!-~]+$/.test(d.refresh_token) ? d.refresh_token : undefined;
  const expiresIn = Number.isSafeInteger(d.expires_in) &&
    d.expires_in > 0 ? d.expires_in : null;
  countEventOnce(env, "login", String(me.id), ctx);
  return json({ ok: true, user: { id: me.id, login: me.login } }, 200, [
    ["Set-Cookie", await makeSessionCookie(env, {
      token: d.access_token, login: me.login,
      avatar: typeof me.avatar_url === "string" &&
        me.avatar_url.length <= 512 ? me.avatar_url : "",
      uid: me.id, refresh,
      token_exp: expiresIn ? Math.floor(Date.now() / 1000) + expiresIn : undefined,
    })],
    ["Set-Cookie", legacySessionCookieClear()],
  ]);
}

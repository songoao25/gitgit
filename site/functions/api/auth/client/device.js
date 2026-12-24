/* POST /api/auth/client/device — #18 device flow for the DSH Host.
   Same GitHub device flow as /api/auth/device, but poll success
   mints a client grant for the Host instead of setting a cookie
   in a webview whose storage dies with the DSH process. The
   grant_token is returned exactly once; the Host stores it in
   ctx.credentials and never exposes it to page JS. */
import {
  json, OAUTH_SCOPE, ghFetch, secretConfig, chargeIp,
  rateLimitedResponse, readJsonBody,
} from "../../../_lib/session.js";
import { createClientGrant } from "../../../_lib/client-grant.js";
import { countEventOnce } from "../../../_lib/stats.js";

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
  return { ok: r.ok, status: r.status,
    data: data && typeof data === "object" ? data : {} };
}

export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  /* Host-to-server call: no cookie authority, so no same-origin
     proof exists to check. Abuse is braked by the IP bucket and
     by GitHub's own device-flow interval. */
  const cfg = secretConfig(env);
  if (!cfg.oauthConfigured || cfg.halfBroken || !env.DB)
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
    if (out.data.error === "device_flow_disabled")
      return json({ error: "device_flow_disabled" }, 409);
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
  if (!out.ok || !tokenOk || !scopeOk)
    return json({ error: tokenOk && !scopeOk ? "scope" : "token" }, 502);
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
  let grant;
  try {
    grant = await createClientGrant(env, {
      token: d.access_token, login: me.login, uid: me.id,
      avatar: typeof me.avatar_url === "string" &&
        me.avatar_url.length <= 512 ? me.avatar_url : "",
      refresh,
      token_exp: expiresIn ? Math.floor(Date.now() / 1000) + expiresIn : undefined,
    });
  } catch { return json({ error: "grant_store_unavailable" }, 503); }
  countEventOnce(env, "login", String(me.id), ctx);
  return json({
    ok: true,
    grant_token: grant.grant_token,
    user: { id: me.id, login: me.login },
  });
}

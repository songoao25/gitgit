/* POST /api/auth/client/revoke — #18 Host-side logout.
   Revokes the grant and best-effort revokes the GitHub grant so
   the sealed token stops working everywhere. Idempotent from
   the Host's point of view: an unknown grant is already logged
   out, so it answers ok without distinguishing. */
import {
  json, secretConfig, chargeIp, rateLimitedResponse,
} from "../../../_lib/session.js";
import {
  revokeClientGrantByToken, bearerToken,
} from "../../../_lib/client-grant.js";

export async function onRequestPost({ request, env }) {
  const cfg = secretConfig(env);
  if (cfg.halfBroken || !env.DB)
    return json({ error: "not_configured" }, 503);
  const grantToken = bearerToken(request);
  if (!grantToken) return json({ error: "unauthorized" }, 401);
  const retry = chargeIp(request, "auth", 1);
  if (retry !== null) return rateLimitedResponse(retry);
  let payload = null;
  try { payload = await revokeClientGrantByToken(env, grantToken); }
  catch { return json({ error: "grant_store_unavailable" }, 503); }
  let revoked = !payload; /* unknown grant: already terminal */
  if (payload?.token && cfg.oauthConfigured) {
    try {
      const basic = btoa(env.GITHUB_CLIENT_ID + ":" + env.GITHUB_CLIENT_SECRET);
      const res = await fetch(
        "https://api.github.com/applications/" +
          env.GITHUB_CLIENT_ID + "/grant", {
          method: "DELETE",
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: "Basic " + basic,
            "Content-Type": "application/json",
            "User-Agent": "gitgit (gitgit.songsong.win)",
          },
          body: JSON.stringify({ access_token: payload.token }),
          signal: AbortSignal.timeout(5000),
        });
      revoked = res.status === 204 || res.status === 404;
    } catch { revoked = false; }
  }
  return json({ ok: true, revoked, revoke_failed: !revoked });
}

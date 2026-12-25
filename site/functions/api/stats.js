/* POST /api/stats — anonymous visit counter. Body is ignored except
   the fixed event name; nothing identifying is read or stored.
   v160: same-origin only, with positive proof (Origin or
   Sec-Fetch-Site) — cross-site beacons/forms must not inflate the
   counter or burn Analytics Engine writes. The site's own
   sendBeacon/fetch always carries at least one of those headers.
   v183: counting runs in waitUntil with a timeout and fails
   closed; the beacon response never waits on it. */
import { json, sameOrigin, chargeIp, rateLimitedResponse } from "../_lib/session.js";
import { countEventOnce } from "../_lib/stats.js";

export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  const proof = request.headers.get("origin") ||
    request.headers.get("sec-fetch-site");
  if (!proof || !sameOrigin(request)) {
    return json({ error: "cross-origin" }, 403);
  }
  /* v182: once per IP per day (HMAC dedupe) — forged-Origin curl
     loops must not inflate visits or burn AE writes */
  /* v200 cf-connecting-ip ONLY: XFF is attacker-controlled and
     rotating it bypassed the per-IP dedupe; absent header fails
     closed downstream (no key, no count) */
  const ip = request.headers.get("cf-connecting-ip") || "";
  const retry = chargeIp(request, "write", 1); /* v203 own bucket: news cannot starve beacon */
  if (retry !== null) return rateLimitedResponse(retry);
  countEventOnce(env, "visit", ip, ctx);
  return json({ ok: true });
}

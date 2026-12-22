/* POST /api/stats — anonymous visit counter. Body is ignored except
   the fixed event name; nothing identifying is read or stored.
   v160: same-origin only, with positive proof (Origin or
   Sec-Fetch-Site) — cross-site beacons/forms must not inflate the
   counter or burn Analytics Engine writes. The site's own
   sendBeacon/fetch always carries at least one of those headers. */
import { json, sameOrigin } from "../_lib/session.js";
import { countEventOnce } from "../_lib/stats.js";

export async function onRequestPost({ request, env }) {
  const proof = request.headers.get("origin") ||
    request.headers.get("sec-fetch-site");
  if (!proof || !sameOrigin(request)) {
    return json({ error: "cross-origin" }, 403);
  }
  /* v182: once per IP per day (HMAC dedupe) — forged-Origin curl
     loops must not inflate visits or burn AE writes */
  const ip = request.headers.get("cf-connecting-ip") ||
    (request.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  await countEventOnce(env, "visit", ip);
  return json({ ok: true });
}

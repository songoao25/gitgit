/* /api/follow — GET ?login= follow state; POST {login, following}
   real GitHub follow/unfollow with the user's own token. Thin proxy:
   the token lives in an httpOnly cookie JS must never read.
   v183: GET is a private expensive GET (same-origin proof,
   single-flight); both directions use the unified GitHub error
   contract; a follow change invalidates cached profile/following. */
import {
  json, ghFetch, validLogin, boolField, readJsonBody, sameOrigin,
  strictQuery, sessionGate, attachGate, coalescePrivate, invalidatePrivate, githubError, tokenSlot,
  chargeUid, rateLimitedResponse,
} from "../_lib/session.js";

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const gate = await sessionGate(env, request);
  if (gate.response) return gate.response;
  const sess = gate.sess;
  const body = await readJsonBody(request);
  if (!body) return attachGate(json({ error: "bad json" }, 400), gate);
  if (Object.keys(body).some((k) => !["login", "following"].includes(k)))
    return attachGate(json({ error: "bad field" }, 400), gate);
  if (!validLogin(body.login)) return attachGate(json({ error: "bad login" }, 400), gate);
  if (body.login.toLowerCase() === sess.login.toLowerCase()) return attachGate(json({ error: "self" }, 400), gate);
  const want = boolField(body, "following"); /* v167 strict boolean */
  if (want === null) return attachGate(json({ error: "bad following" }, 400), gate);
  const retry = chargeUid(sess.uid, [["mutation", 1], ["social", 1]]) /* v202 */; /* v191 */
  if (retry !== null) return attachGate(rateLimitedResponse(retry), gate);
  const res = await ghFetch(sess.token, `/user/following/${body.login}`, {
    method: want ? "PUT" : "DELETE",
    headers: { "Content-Length": "0" },
  });
  if (res.status !== 204) return attachGate(githubError(res), gate);
  invalidatePrivate(`profile:${sess.uid}:`);
  invalidatePrivate(`following:${sess.uid}:`);
  invalidatePrivate(`live:${sess.uid}:`);
  invalidatePrivate(`follow:${sess.uid}:`); /* v189 */
  invalidatePrivate(`me:${sess.uid}:`); /* v189 following echo */
  return attachGate(json({ ok: true, login: body.login, following: want }), gate);
}

export async function onRequestGet({ request, env }) {
  const q = strictQuery(request, { login: "plain" });
  if (!q || q.size !== 1 || !validLogin(q.get("login")))
    return json({ error: "bad login" }, 400); /* v257 TDZ: gate not yet declared */
  const gate = await sessionGate(env, request, { privateGet: true });
  if (gate.response) return gate.response;
  const sess = gate.sess;
  const login = q.get("login");
  if (login.toLowerCase() === sess.login.toLowerCase())
    return attachGate(json({ following: false, is_self: true }), gate);
  return attachGate(await coalescePrivate(`follow:${await tokenSlot(sess)}:${login.toLowerCase()}`, 0, async () => {
    const res = await ghFetch(sess.token, `/user/following/${login}`);
    /* v160: 204 = following, 404 = not following; anything else
       (401 revoked, 403/429 rate limit, 5xx) is unknown, never
       silently reported as "not following" */
    if (res.status !== 204 && res.status !== 404) return githubError(res);
    return json({ following: res.status === 204 });
  }, { uid: sess.uid, charges: [["read", 1]] }), gate); /* v191 */
}

/* POST /api/star {full_name, starred} — real GitHub star/unstar with the
   user's own token (server-side session).
   v183: unified GitHub error contract; stats via waitUntil so the
   action never waits on the counter. */
import {
  json, ghFetch, validFullName, boolField, readJsonBody, sameOrigin,
  sessionGate, attachGate, githubError, invalidatePrivate,
  chargeUid, rateLimitedResponse, strictQuery, coalescePrivate, tokenSlot,
} from "../_lib/session.js";

/* v200 GET ?full_name= single star check (mirrors /api/follow):
   when the starred echo is truncated/partial, absence from the
   set means UNKNOWN — the client asks here before toggling, so
   counts never increment on an already-starred repo. */
export async function onRequestGet({ request, env }) {
  const q = strictQuery(request, { full_name: "encode" });
  if (!q || q.size !== 1 || !validFullName(q.get("full_name")))
    return json({ error: "bad full_name" }, 400);
  const gate = await sessionGate(env, request, { privateGet: true });
  if (gate.response) return gate.response;
  const sess = gate.sess;
  const full = q.get("full_name");
  return attachGate(await coalescePrivate(`star:${await tokenSlot(sess)}:${full.toLowerCase()}`, 0, async () => {
    const res = await ghFetch(sess.token, `/user/starred/${full}`);
    if (res.status !== 204 && res.status !== 404) return githubError(res);
    return json({ starred: res.status === 204 });
  }, { uid: sess.uid, charges: [["read", 1]] }), gate);
}
import { countEventOnce } from "../_lib/stats.js";

export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const gate = await sessionGate(env, request);
  if (gate.response) return gate.response;
  const sess = gate.sess;
  const body = await readJsonBody(request);
  if (!body) return attachGate(json({ error: "bad json" }, 400), gate);
  if (Object.keys(body).some((k) => !["full_name", "starred"].includes(k)))
    return attachGate(json({ error: "bad field" }, 400), gate);
  if (!validFullName(body.full_name)) return attachGate(json({ error: "bad full_name" }, 400), gate);
  const want = boolField(body, "starred"); /* v167 strict boolean */
  if (want === null) return attachGate(json({ error: "bad starred" }, 400), gate);
  const retry = chargeUid(sess.uid, [["mutation", 1], ["social", 1]]) /* v202 */; /* v191 */
  if (retry !== null) return attachGate(rateLimitedResponse(retry), gate);
  const res = await ghFetch(sess.token, `/user/starred/${body.full_name}`, {
    method: want ? "PUT" : "DELETE",
    headers: { "Content-Length": "0" },
  });
  if (res.status !== 204) return attachGate(githubError(res), gate);
  invalidatePrivate(`profile:${sess.uid}:`);
  invalidatePrivate(`me:${sess.uid}:`); /* v189 starred echo */
  /* audit: narrowed to own uid — bare `star:` killed every
     user's in-flight star check on any one user's write. The
     GET key is star:${uid}:${tokenFingerprint}:${repo}. */
  invalidatePrivate(`star:${sess.uid}:`);
  if (want) countEventOnce(env, "star", `${sess.uid}:${body.full_name.toLowerCase()}`, ctx);
  return attachGate(json({ ok: true, full_name: body.full_name, starred: want }), gate);
}

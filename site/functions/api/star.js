/* POST /api/star {full_name, starred} — real GitHub star/unstar with the
   user's own token (server-side session).
   v183: unified GitHub error contract; stats via waitUntil so the
   action never waits on the counter. */
import {
  json, ghFetch, validFullName, boolField, readJsonBody, sameOrigin,
  sessionGate, githubError, invalidatePrivate,
  chargeUid, rateLimitedResponse,
} from "../_lib/session.js";
import { countEventOnce } from "../_lib/stats.js";

export async function onRequestPost(ctx) {
  const { request, env } = ctx;
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const gate = await sessionGate(env, request);
  if (gate.response) return gate.response;
  const sess = gate.sess;
  const body = await readJsonBody(request);
  if (!body) return json({ error: "bad json" }, 400);
  if (Object.keys(body).some((k) => !["full_name", "starred"].includes(k)))
    return json({ error: "bad field" }, 400);
  if (!validFullName(body.full_name)) return json({ error: "bad full_name" }, 400);
  const want = boolField(body, "starred"); /* v167 strict boolean */
  if (want === null) return json({ error: "bad starred" }, 400);
  const retry = chargeUid(sess.uid, [["mutation", 1]]); /* v191 */
  if (retry !== null) return rateLimitedResponse(retry);
  const res = await ghFetch(sess.token, `/user/starred/${body.full_name}`, {
    method: want ? "PUT" : "DELETE",
    headers: { "Content-Length": "0" },
  });
  if (res.status !== 204) return githubError(res);
  invalidatePrivate(`profile:${sess.uid}:`);
  invalidatePrivate(`me:${sess.uid}:`); /* v189 starred echo */
  if (want) countEventOnce(env, "star", `${sess.uid}:${body.full_name.toLowerCase()}`, ctx);
  return json({ ok: true, full_name: body.full_name, starred: want });
}

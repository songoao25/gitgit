/* POST /api/fork {full_name} — real GitHub fork with the user's token.
   UI asks for confirmation first; this endpoint just executes.
   v183: unified GitHub error contract (422 stays 422); stats via
   waitUntil. */
import {
  json, ghFetch, validFullName, readJsonBody, sameOrigin,
  sessionGate, attachGate, githubError, invalidatePrivate,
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
  if (!body) return attachGate(json({ error: "bad json" }, 400), gate);
  if (Object.keys(body).some((k) => k !== "full_name"))
    return attachGate(json({ error: "bad field" }, 400), gate);
  if (!validFullName(body.full_name)) return attachGate(json({ error: "bad full_name" }, 400), gate);
  if (body.full_name.split("/")[0].toLowerCase() === sess.login.toLowerCase()) {
    return attachGate(json({ error: "own_repo", message: "这是你自己的仓库" }, 400), gate);
  }
  const retry = chargeUid(sess.uid, [["fork", 1], ["mutation", 1]]); /* v203 core pool too */
  if (retry !== null) return attachGate(rateLimitedResponse(retry), gate);
  const res = await ghFetch(sess.token, `/repos/${body.full_name}/forks`, { method: "POST", body: "{}" });
  if (res.status !== 202 && res.status !== 201) return attachGate(githubError(res), gate);
  invalidatePrivate(`profile:${sess.uid}:`);
  const fork = await res.json().catch(() => ({}));
  /* v203 GitHub returns the EXISTING fork on re-fork; created_at
     far in the past = already forked, client must not +1 again */
  const created = Date.parse(fork.created_at || "");
  const already = Number.isFinite(created) && Date.now() - created > 120000;
  if (!already)
    countEventOnce(env, "fork", `${sess.uid}:${body.full_name.toLowerCase()}`, ctx);
  return attachGate(json({ ok: true, already_forked: already, full_name: body.full_name, fork_url: fork.html_url || `https://github.com/${sess.login}/${body.full_name.split("/")[1]}` }), gate);
}

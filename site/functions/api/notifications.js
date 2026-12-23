/* Notifications center proxy: user's own GitHub quota + notifications
   scope. GET list (all=1 includes read), PATCH mark thread/all read.
   v183: private expensive GET (same-origin proof, single-flight +
   10s uid-keyed cache, invalidated by PATCH), strict query,
   unified GitHub error contract, unread_capped marker. */
import {
  json, ghFetch, readJsonBody, sameOrigin, strictQuery, sessionGate, attachGate,
  coalescePrivate, invalidatePrivate, githubError, tokenSlot,
  makeDeadline, HANDLER_BUDGET_MS, chargeUid, rateLimitedResponse,
} from "../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const q = strictQuery(request, { all: "plain", page: "plain" });
  const page = q?.has("page") ? Number(q.get("page")) : 1;
  if (!q || q.size > 2 || (q.has("all") && q.get("all") !== "1") ||
      !Number.isSafeInteger(page) || page < 1 || page > 20)
    return json({ error: "bad param" }, 400);
  const gate = await sessionGate(env, request, { privateGet: true });
  if (gate.response) return gate.response;
  const all = q.has("all");
  return attachGate(await coalescePrivate(`notifications:${await tokenSlot(gate.sess)}:${all ? 1 : 0}:${page}`, 0,
    () => listNotifications(gate.sess, all, page),
    { uid: gate.sess.uid, charges: [["read", 1]] }), gate); /* v191 */
}

async function listNotifications(sess, all, page = 1) {
  const deadline = makeDeadline(HANDLER_BUDGET_MS.notifications); /* v191 */
  const res = await ghFetch(sess.token,
    `/notifications?all=${all}&per_page=50&page=${page}`, { deadline });
  if (!res.ok) return githubError(res);
  const raw = await res.json().catch(() => null);
  if (!Array.isArray(raw)) return json({ error: "github shape" }, 502);
  const items = raw.filter((n) => n && typeof n === "object").map((n) => ({ /* v189 shape */
    id: n.id, unread: n.unread, reason: n.reason,
    updated_at: n.updated_at,
    title: typeof n.subject?.title === "string" ? n.subject.title.slice(0, 300) : "",
    type: n.subject?.type || "",
    repo: n.repository?.full_name || "",
    avatar: n.repository?.owner?.avatar_url || "",
    url: n.subject?.url || "",
    /* v198 subject-first click target (issue/PR/discussion page) */
    html_url: (() => {
      const m = String(n.subject?.url || "").match(
        /^https:\/\/api\.github\.com\/repos\/([\w.-]+\/[\w.-]+)\/(issues|pulls|discussions|commits)\/([\w.-]+)$/);
      if (!m) return "";
      const seg = m[2] === "pulls" ? "pull" : m[2] === "commits" ? "commit" : m[2];
      return `https://github.com/${m[1]}/${seg}/${m[3]}`;
    })(),
  }));
  const unread = items.filter((i) => i.unread).length;
  /* v183: unread counts only this 50-item page; when GitHub says
     another page exists the true unread total may be higher —
     say so instead of presenting a capped number as exact. */
  const hasMore = /rel="next"/.test(res.headers.get("link") || "");
  return json({ items, unread, unread_capped: hasMore, has_more: hasMore, page });
}

export async function onRequestPatch({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const gate = await sessionGate(env, request);
  if (gate.response) return gate.response;
  const sess = gate.sess;
  const body = await readJsonBody(request);
  if (!body) return attachGate(json({ error: "bad json" }, 400), gate);
  if (Object.keys(body).some((k) => !["id", "last_read_at"].includes(k)))
    return attachGate(json({ error: "bad field" }, 400), gate);
  /* v158: {} means mark-all; a present-but-invalid id is a 400, never
     silently upgraded to mark-all-read. v183: id type is strict —
     string digits or a safe-integer number, nothing coerced. */
  const hasId = Object.prototype.hasOwnProperty.call(body, "id");
  const threadId = typeof body.id === "string" && /^\d{1,20}$/.test(body.id)
    ? body.id
    : typeof body.id === "number" && Number.isSafeInteger(body.id) && body.id > 0
      ? String(body.id) : "";
  if (hasId && !threadId) return attachGate(json({ error: "bad id" }, 400), gate);
  const retry = chargeUid(sess.uid, [["mutation", 1]]); /* v191 */
  if (retry !== null) return attachGate(rateLimitedResponse(retry), gate);
  const path = hasId ? `/notifications/threads/${threadId}` : "/notifications";
  /* v178: GitHub mark-all-read is PUT /notifications; PATCH is only
     for a single thread. PUT may answer 202 (async) — res.ok covers. */
  /* v257 mark-all carries last_read_at so notifications that
     arrived after the list was read are not silently marked. */
  const lra = typeof body.last_read_at === "string" &&
    /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(body.last_read_at) ? body.last_read_at : null;
  const res = await ghFetch(sess.token, path, { method: hasId ? "PATCH" : "PUT",
    ...(!hasId && lra ? { body: JSON.stringify({ last_read_at: lra }),
      headers: { "Content-Type": "application/json" } } : {}) });
  if (!res.ok && res.status !== 205) return attachGate(githubError(res), gate);
  invalidatePrivate(`notifications:${sess.uid}:`);
  return attachGate(json({ ok: true }), gate);
}

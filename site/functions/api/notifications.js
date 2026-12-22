/* Notifications center proxy: user's own GitHub quota + notifications
   scope. GET list (all=1 includes read), PATCH mark thread/all read. */
import { json, getSession, ghFetch, readJsonBody, sameOrigin } from "../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const url = new URL(request.url);
  const all = url.searchParams.get("all") === "1";
  const res = await ghFetch(sess.token,
    `/notifications?all=${all}&per_page=50`);
  if (res.status === 401) return json({ error: "unauthorized" }, 401);
  if (!res.ok) return json({ error: "github", status: res.status }, 502);
  const raw = await res.json().catch(() => null);
  if (!Array.isArray(raw)) return json({ error: "github shape" }, 502);
  const items = raw.map((n) => ({
    id: n.id, unread: n.unread, reason: n.reason,
    updated_at: n.updated_at,
    title: n.subject?.title || "",
    type: n.subject?.type || "",
    repo: n.repository?.full_name || "",
    avatar: n.repository?.owner?.avatar_url || "",
    url: n.subject?.url || "",
  }));
  return json({ items, unread: items.filter((i) => i.unread).length });
}

export async function onRequestPatch({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const body = await readJsonBody(request);
  if (!body) return json({ error: "bad json" }, 400);
  /* v158: {} means mark-all; a present-but-invalid id is a 400, never
     silently upgraded to mark-all-read. */
  const hasId = Object.prototype.hasOwnProperty.call(body, "id");
  const threadId = typeof body.id === "string" || typeof body.id === "number" ? String(body.id) : "";
  if (hasId && !/^\d+$/.test(threadId)) return json({ error: "bad id" }, 400);
  const path = hasId ? `/notifications/threads/${threadId}` : "/notifications";
  /* v178: GitHub mark-all-read is PUT /notifications; PATCH is only
     for a single thread. The old shared PATCH made 全部已读 fail
     with 502 every time. PUT may answer 202 (async) — res.ok covers. */
  const res = await ghFetch(sess.token, path, { method: hasId ? "PATCH" : "PUT" });
  if (res.status === 401) return json({ error: "unauthorized" }, 401);
  if (!res.ok && res.status !== 205) return json({ error: "github" }, 502);
  return json({ ok: true });
}

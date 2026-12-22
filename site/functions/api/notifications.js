/* Notifications center proxy: user's own GitHub quota + notifications
   scope. GET list (all=1 includes read), PATCH mark thread/all read. */
import { json, getSession, ghFetch, readJsonBody } from "../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const url = new URL(request.url);
  const all = url.searchParams.get("all") === "1";
  const res = await ghFetch(sess.token,
    `/notifications?all=${all}&per_page=50`);
  if (res.status === 401) return json({ error: "unauthorized" }, 401);
  if (!res.ok) return json({ error: "github", status: res.status }, 502);
  const items = (await res.json()).map((n) => ({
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
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const body = await readJsonBody(request);
  if (!body) return json({ error: "bad json" }, 400);
  const threadId = typeof body.id === "string" || typeof body.id === "number" ? String(body.id) : "";
  const path = /^\d+$/.test(threadId)
    ? `/notifications/threads/${threadId}`
    : "/notifications";
  const res = await ghFetch(sess.token, path, { method: "PATCH" });
  if (res.status === 401) return json({ error: "unauthorized" }, 401);
  if (!res.ok && res.status !== 205) return json({ error: "github" }, 502);
  return json({ ok: true });
}

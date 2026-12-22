/* Self-hosted comments on Cloudflare D1 (free tier: 5M row reads /
   100k row writes per day — orders of magnitude above current use).
   GET  /api/comments?repo=owner/name        visible tree + count
   GET  /api/comments?counts=a/b,c/d         batch counts (<=30, cached)
   POST /api/comments {repo, body, parent_id?}  login, rate-limited,
        sensitive hits are HELD for review, never shown
   POST /api/comments {action:"report", id}  login, 3 reports -> held
   POST /api/comments {action:"delete", id}  own comment only
   POST /api/comments {action:"review", id, approve}  owner only
   GET  /api/comments?held=1                 owner review queue */
import { json, getSession, validCommentKey, boolField, readJsonBody, sameOrigin, isOwner } from "../_lib/session.js";
import { moderationVerdict } from "../_lib/moderation.js";

/* v157: comment ids are positive integers; anything else is a clean
   400, never a NaN bind or an orphan report row. */
function commentId(v) {
  const id = Number(v);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

/* v167: pre-v167 news comments live under news/<hash>, which collides
   with a real repo owned by user "news". New writes use news:<hash>;
   reads alias the legacy key in so old threads stay visible. */
function legacyNewsKey(key) {
  return key.startsWith("news:") ? "news/" + key.slice(5) : null;
}

function rowOut(r) {
  return {
    id: r.id, parent_id: r.parent_id, uid: r.uid, login: r.login, avatar: r.avatar,
    body: r.body, created_at: r.created_at, replies: [],
  };
}

/* v161: D1 failure is a clean 503 JSON, never an unhandled 500 HTML
   page the client's res.json() chokes on (same upstream-failure
   system as ghFetch). */
export async function onRequestGet(ctx) {
  try { return await commentsGet(ctx); }
  catch { return json({ error: "comments unavailable" }, 503); }
}
export async function onRequestPost(ctx) {
  try { return await commentsPost(ctx); }
  catch { return json({ error: "comments unavailable" }, 503); }
}

async function commentsGet({ request, env }) {
  if (!env.DB) return json({ error: "comments unavailable" }, 503);
  const url = new URL(request.url);
  /* v180 unknown query params must not bust the public edge cache
     into per-request D1 reads (random ?x= burn) */
  for (const k of url.searchParams.keys())
    if (!["held", "counts", "repo"].includes(k))
      return json({ error: "bad param" }, 400);

  if (url.searchParams.get("held")) {
    const sess = await getSession(env, request);
    if (!isOwner(sess)) return json({ error: "forbidden" }, 403); /* v163 uid, not login */
    const { results } = await env.DB.prepare(
      "SELECT * FROM comments WHERE status='held' ORDER BY created_at ASC LIMIT 100 /* v181 oldest first, no starvation */").all();
    return json({ held: results.map((r) => ({ ...rowOut(r), repo: r.repo, reports: r.reports })) });
  }

  const countsParam = url.searchParams.get("counts");
  if (countsParam) {
    const repos = [...new Set(countsParam.split(","))].filter(validCommentKey).slice(0, 30); /* v167 dedupe + comment keys */
    const counts = {};
    if (repos.length) {
      const expanded = repos.flatMap((r) => [r, legacyNewsKey(r)].filter(Boolean));
      const marks = expanded.map(() => "?").join(",");
      const { results } = await env.DB.prepare(
        `SELECT repo, COUNT(*) AS n FROM comments
         WHERE status='visible' AND repo IN (${marks}) GROUP BY repo`)
        .bind(...expanded).all();
      const byKey = {};
      for (const r of results) byKey[r.repo] = r.n;
      for (const r of repos) counts[r] = (byKey[r] || 0) + (byKey[legacyNewsKey(r)] || 0);
    }
    for (const r of repos) counts[r] = counts[r] || 0;
    return json({ counts }, 200, {
      "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60", /* v182 takedown: counts must not lag 15min at edge */
    });
  }

  const repo = url.searchParams.get("repo") || "";
  if (!validCommentKey(repo)) return json({ error: "bad repo" }, 400);
  const keys = [repo, legacyNewsKey(repo)].filter(Boolean); /* v167 alias */
  const keyMarks = keys.map(() => "?").join(",");
  const { results } = await env.DB.prepare(
    `SELECT * FROM (SELECT * FROM comments WHERE repo IN (${keyMarks}) AND status='visible' ORDER BY created_at DESC LIMIT 300) ORDER BY created_at ASC`).bind(...keys).all();
  const byId = new Map(results.map((r) => [r.id, rowOut(r)]));
  const roots = [];
  for (const r of results) {
    const node = byId.get(r.id);
    const parent = r.parent_id && byId.get(r.parent_id);
    if (parent) parent.replies.push(node);
    else { if (r.parent_id) node.orphan = true; roots.push(node); } /* v181 orphan reply: reply btn must not target it */
  }
  roots.reverse(); /* newest threads first, replies chronological */
  /* v157: count is the real visible total, not the 300-row page size */
  const total = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM comments WHERE repo IN (${keyMarks}) AND status='visible'`)
    .bind(...keys).first();
  return json({ repo, count: total?.n ?? results.length, comments: roots }, 200, {
    "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=30", /* v182 takedown: deleted/held comment leaves edge in ~45s worst case */
  });
}

async function commentsPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  if (!env.DB) return json({ error: "comments unavailable" }, 503);
  const sess = await getSession(env, request);
  if (!sess) return json({ error: "unauthorized" }, 401);
  const body = await readJsonBody(request, 16384);
  if (!body) return json({ error: "bad json" }, 400);
  const now = Date.now();

  if (body.action === "report") {
    const id = commentId(body.id);
    if (!id) return json({ error: "bad id" }, 400);
    /* v157: only visible comments by someone else can be reported —
       no orphan report rows for nonexistent/deleted/own comments */
    const target = await env.DB.prepare(
      "SELECT uid FROM comments WHERE id=? AND status='visible'").bind(id).first();
    if (!target) return json({ error: "not found" }, 404);
    if (target.uid === sess.uid) return json({ error: "own comment" }, 400);
    /* v179: report is rate-limited like create (atomic conditional
       insert: 10/min, 60/hour) — unbounded report/delete loops could
       burn the D1 daily write quota and kill comments for everyone. */
    const ins = await env.DB.prepare(
      `INSERT OR IGNORE INTO comment_reports (comment_id, uid, created_at)
       SELECT ?,?,?
       WHERE (SELECT COUNT(*) FROM comment_reports WHERE uid=? AND created_at > ?) < 10
         AND (SELECT COUNT(*) FROM comment_reports WHERE uid=? AND created_at > ?) < 60`)
      .bind(id, sess.uid, now, sess.uid, now - 60000, sess.uid, now - 3600000).run();
    if (ins.meta.changes) {
      /* v179 status guard: never resurrect a comment deleted/held
         between the visible check and this update */
      await env.DB.prepare(
        `UPDATE comments SET reports = reports + 1,
           status = CASE WHEN reports + 1 >= 3 THEN 'held' ELSE status END
         WHERE id = ? AND status='visible'`).bind(id).run();
    }
    /* v181 purge report rows past the 1h rate window + honest receipt */
    await env.DB.prepare("DELETE FROM comment_reports WHERE created_at < ?")
      .bind(now - 3600000).run().catch(() => {});
    return json({ ok: !!ins.meta.changes, counted: !!ins.meta.changes });
  }

  if (body.action === "delete") {
    const id = commentId(body.id);
    if (!id) return json({ error: "bad id" }, 400);
    /* v179: already-deleted rows must match zero rows (zero D1 row
       writes) — the old WHERE matched forever, so looping delete on
       one own comment burned a write per request indefinitely. */
    const res = await env.DB.prepare(
      "UPDATE comments SET status='deleted', body='', avatar='' WHERE id=? AND uid=? AND status<>'deleted'") /* v181 purge content */
      .bind(id, sess.uid).run();
    return json({ ok: !!res.meta.changes });
  }

  if (body.action === "review") {
    if (!isOwner(sess)) return json({ error: "forbidden" }, 403); /* v163 uid, not login */
    const id = commentId(body.id);
    if (!id) return json({ error: "bad id" }, 400);
    const approve = boolField(body, "approve"); /* v167: "false" string must never approve */
    if (approve === null) return json({ error: "bad approve" }, 400);
    /* v179: status flip + report-row cleanup in ONE D1 batch — the
       two-step version let a fresh report land between them and be
       deleted while its count stayed, enabling repeat counting. */
    const stmts = [env.DB.prepare(
      "UPDATE comments SET status=?, reports=0 WHERE id=? AND status='held'")
      .bind(approve ? "visible" : "deleted", id)];
    /* v181 cleanup only when the flip actually happened (reports=0
       is set by the flip); non-held comments keep their report rows */
    stmts.push(env.DB.prepare(
      `DELETE FROM comment_reports WHERE comment_id=? AND EXISTS
       (SELECT 1 FROM comments WHERE id=? AND reports=0 AND status IN ('visible','deleted'))`)
      .bind(id, id));
    const [res] = await env.DB.batch(stmts);
    return json({ ok: !!res.meta.changes });
  }

  /* create */
  const repo = body.repo || "";
  const text = typeof body.body === "string" ? body.body.trim() : "";
  if (!validCommentKey(repo)) return json({ error: "bad repo" }, 400);
  if (!text || text.length > 500) return json({ error: "bad body" }, 400);
  const parentId = body.parent_id ? commentId(body.parent_id) : null;
  if (body.parent_id && !parentId) return json({ error: "bad parent" }, 400);
  if (parentId) {
    /* v163 two-level tree: replies attach to root threads only, so the
       tree can never grow unbounded nesting depth via the API */
    const parentKeys = [repo, legacyNewsKey(repo)].filter(Boolean);
    const parent = await env.DB.prepare(
      `SELECT id FROM comments WHERE id=? AND repo IN (${parentKeys.map(() => "?").join(",")}) AND status='visible' AND parent_id IS NULL`)
      .bind(parentId, ...parentKeys).first();
    if (!parent) return json({ error: "bad parent" }, 400);
  }
  const verdict = moderationVerdict(text);
  const status = verdict.held ? "held" : "visible";
  /* v162 atomic rate limit: 3/min, 20/hour per account enforced inside
     the INSERT itself. The old count-then-insert let parallel requests
     all pass the count check before any of them inserted. */
  const ins = await env.DB.prepare(
    `INSERT INTO comments (repo, parent_id, uid, login, avatar, body, status, created_at)
     SELECT ?,?,?,?,?,?,?,?
     WHERE (SELECT COUNT(*) FROM comments WHERE uid=? AND created_at > ?) < 3
       AND (SELECT COUNT(*) FROM comments WHERE uid=? AND created_at > ?) < 20`)
    .bind(repo, parentId, sess.uid, sess.login, sess.avatar || "", text, status, now,
      sess.uid, now - 60000, sess.uid, now - 3600000).run();
  if (!ins.meta.changes) return json({ error: "rate_limited" }, 429);
  return json({
    ok: true, held: verdict.held,
    comment: verdict.held ? null : {
      id: ins.meta.last_row_id, parent_id: parentId, uid: sess.uid, login: sess.login,
      avatar: sess.avatar || "", body: text, created_at: now, replies: [],
    },
  });
}

/* Self-hosted comments on Cloudflare D1 (free tier: 5M row reads /
   100k row writes per day — orders of magnitude above current use).
   GET  /api/comments?repo=owner/name        visible tree + count
   GET  /api/comments?counts=a/b,c/d         batch counts (<=30, cached)
   POST /api/comments {repo, body, parent_id?}  login, rate-limited,
        sensitive hits are HELD for review, never shown
   POST /api/comments {action:"report", id}  login, 3 reports -> held
   POST /api/comments {action:"delete", id}  own comment only
   POST /api/comments {action:"review", id, approve}  owner only
   GET  /api/comments?held=1                 owner review queue

   v183: query modes are mutually exclusive and canonical (strict
   query system); report insert + recount + takedown are ONE D1
   batch and report rows are never time-purged (the old 1h purge
   let one uid report, wait, and report again until 3 = held);
   every write and the owner queue first prove the GitHub token
   is still valid for the session uid; a reply is visible only
   under a visible root. */
import {
  json, validCommentKey, boolField, readJsonBody, sameOrigin, isOwner,
  strictQuery, sessionGate, attachGate, verifyGitHubToken,
  sessionCookie, legacySessionCookieClear,
  makeDeadline, HANDLER_BUDGET_MS, chargeUid, rateLimitedResponse, chargeIp,
} from "../_lib/session.js";
import { moderationVerdict } from "../_lib/moderation.js";

/* v183 strict id type: JSON number, safe positive integer only.
   "1" / true / 1.5 / null are 400, never coerced. */
function commentId(v) {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : 0;
}

/* v167: pre-v167 news comments live under news/<hash>, which collides
   with a real repo owned by user "news". New writes use news:<hash>;
   reads alias the legacy key in so old threads stay visible. */
function legacyNewsKey(key) {
  return key.startsWith("news:") ? "news/" + key.slice(5) : null;
}
/* v187 canonical public cache key: one logical thread = one public
   URL. Case/order variants used to mint unbounded CDN keys (2^n
   case permutations, 30! counts orders) straight through s-maxage
   to D1; the client also stored counts under the server's lower
   key but painted by original case, so 32% of pool repos (any
   uppercase) never showed a count and re-fetched on every settle.
   Public GETs must already be canonical: lower-case, counts
   sorted, news only in colon form. The hash-shaped news/<hash>
   namespace stays reserved for the legacy alias (v167 collision
   decision); it is read-aliased internally, never a public form. */
const LEGACY_NEWS_RE = /^news\/[a-z0-9]{6,7}$/;
function canonicalCommentKey(k) {
  return typeof k === "string" && k === k.toLowerCase() &&
    !LEGACY_NEWS_RE.test(k) && validCommentKey(k);
}

/* v203 sliding-window retry truth: hardcoded 60 lied both ways
   (hour window waits up to 3600s; fake 60 made clients retry
   every minute, each retry burning chargeUid + token verify).
   retry = when the Nth-newest row leaves its window, max of
   the windows actually hit, >=1s. */
async function windowRetry(env, table, uid, windows, now) {
  let retry = 1;
  for (const [limit, spanMs] of windows) {
    const row = await env.DB.prepare(
      `SELECT created_at FROM ${table} WHERE uid=? AND created_at > ?
       ORDER BY created_at DESC LIMIT 1 OFFSET ?`)
      .bind(uid, now - spanMs, limit - 1).first();
    if (row) retry = Math.max(retry,
      Math.ceil((row.created_at + spanMs - now) / 1000));
  }
  return Math.max(1, retry);
}

function rowOut(r) {
  return {
    id: r.id, parent_id: r.parent_id, uid: r.uid, login: r.login, avatar: r.avatar,
    body: r.body, created_at: r.created_at, replies: [],
  };
}

/* Visible = visible root, or visible reply under a visible root.
   A held/deleted root hides its whole thread (counts included). */
const VISIBLE_RULE = (marks) =>
  `(c.parent_id IS NULL OR EXISTS (SELECT 1 FROM comments p
     WHERE p.id = c.parent_id AND p.status='visible'
       AND p.parent_id IS NULL AND lower(p.repo) IN (${marks})))`;

/* v161: D1 failure is a clean 503 JSON, never an unhandled 500. */
export async function onRequestGet(ctx) {
  try { return await commentsGet(ctx); }
  catch { return json({ error: "comments unavailable" }, 503); }
}
export async function onRequestPost(ctx) {
  try { return await commentsPost(ctx); }
  catch { return json({ error: "comments unavailable" }, 503); }
}

/* v200 public-read single-flight: concurrent twins of one key
   share one D1 read; distinct-key enumeration is braked by the
   per-IP bucket. Thread bodies are no-store (below) so a held/
   deleted comment can never linger in a CDN copy — the old
   s-maxage+SWR kept removed text public ~45s per colo. */
const publicFlights = new Map();
function coalescePublic(key, producer) {
  let p = publicFlights.get(key);
  if (!p) {
    p = (async () => producer())().finally(() => {
      if (publicFlights.get(key) === p) publicFlights.delete(key);
    });
    /* audit: never evict an in-flight entry to cap the map —
       every entry here IS in flight (deleted on settle), so
       the old oldest-first eviction broke single-flight under
       exactly the distinct-key flood it capped for: a twin of
       the evicted key reran the D1 producer. Over-limit
       flights stay and the map shrinks as they settle, same
       rule as coalescePrivate. */
    publicFlights.set(key, p);
  }
  return p.then((r) => r.clone());
}

async function commentsGet(ctx) {
  const url = new URL(ctx.request.url);
  if (url.searchParams.has("held")) return commentsGetInner(ctx); /* private */
  /* v218 rate charge OUTSIDE the coalesce producer: charging
     inside billed only the flight creator's IP and handed its
     429 to every joiner from other IPs, while joiners rode
     free. Cheap validation + tiered charge now run per
     request BEFORE joining the flight; the producer only reads. */
  const { request } = ctx;
  const q = strictQuery(request, { held: "plain", counts: "counts", repo: "encode", before: "plain" }); /* v260 */
  let bucket = "light", cost = 1;
  if (q && q.size === 1 && q.has("counts")) {
    const repos = q.get("counts").split(",");
    const valid = repos.length <= 30 &&
      new Set(repos).size === repos.length &&
      repos.every(canonicalCommentKey) &&
      !repos.some((r, i) => i && repos[i - 1] >= r);
    if (valid) cost = 2;
  } else if (q && q.has("repo") && q.size <= 2 &&
      canonicalCommentKey(q.get("repo"))) {
    bucket = "d1"; cost = 3;
  }
  const retry = chargeIp(request, bucket, cost);
  if (retry !== null) return rateLimitedResponse(retry);
  return coalescePublic(url.search,
    () => commentsGetInner(ctx, { precharged: true }));
}
async function commentsGetInner({ request, env }, { precharged = false } = {}) {
  const q = strictQuery(request, { held: "plain", counts: "counts", repo: "encode", before: "plain" }); /* v260 */
  if (!q || q.size > 2 || (q.has("before") && !q.has("repo"))) return json({ error: "bad param" }, 400);
  if (!env.DB) return json({ error: "comments unavailable" }, 503);
  /* v203 producer-priced tiers after cheap validation: counts
     light/2 (edge-cached), thread d1/3 (no-store, 2-3 D1 reads),
     invalid light/1. Joiners ride the coalesce free. */
  /* v191: the v190 cheap-validation block was pasted HERE, where
     action/body do not exist — every comments GET threw
     ReferenceError into the 503 catch. It now lives in
     commentsPost before verifyGitHubToken, as intended. */

  if (q.has("held")) {
    if (q.get("held") !== "1") return json({ error: "bad param" }, 400);
    const gate = await sessionGate(env, request, { privateGet: true });
    if (gate.response) return gate.response;
    if (!isOwner(gate.sess)) return attachGate(json({ error: "forbidden" }, 403), gate); /* v257 cookie */
    const heldRetry = chargeUid(gate.sess.uid, [["read", 2]]); /* v203 verify+2 D1 */
    if (heldRetry !== null) return attachGate(rateLimitedResponse(heldRetry), gate);
    /* v183: owner queue needs a live token for the owner uid,
       not just a sealed cookie minted up to 90 days ago */
    const deadline = makeDeadline(HANDLER_BUDGET_MS.comments); /* v191 */
    const proof = await verifyGitHubToken(gate.sess, deadline);
    if (!proof.ok) return attachGate(proof.response, gate);
    const [{ results }, total] = await Promise.all([
      env.DB.prepare(
        "SELECT * FROM comments WHERE status='held' ORDER BY created_at ASC, id ASC LIMIT 100").all(),
      env.DB.prepare(
        "SELECT COUNT(*) AS n FROM comments WHERE status='held'").first(),
    ]); /* v191 parallel, was serial after verify */
    return attachGate(json({ held: results.map((r) => ({ ...rowOut(r), repo: r.repo, reports: r.reports })),
      held_total: total?.n ?? results.length }), gate); /* v189 queue never silently capped */
  }

  if (q.has("counts")) {
    const repos = q.get("counts").split(",");
    /* v183/v187: every entry legal + canonical, no duplicates,
       sorted, <=30 — variants are rejected before any D1 read */
    if (repos.length > 30 || new Set(repos).size !== repos.length ||
        !repos.every(canonicalCommentKey) ||
        repos.some((r, i) => i && repos[i - 1] >= r)) {
      if (!precharged) {
        const badRetry = chargeIp(request, "light", 1);
        if (badRetry !== null) return rateLimitedResponse(badRetry);
      }
      return json({ error: "bad counts" }, 400);
    }
    if (!precharged) {
      const countsRetry = chargeIp(request, "light", 2);
      if (countsRetry !== null) return rateLimitedResponse(countsRetry);
    }
    /* v205 D1 bind limit is 100: 30 repos x legacy alias x2 binds
       = 120 overflowed. Chunk repos 10 at a time (<=40 binds). */
    const byKey = {};
    for (let i = 0; i < repos.length; i += 10) {
      const expanded = repos.slice(i, i + 10)
        .flatMap((r) => [r, legacyNewsKey(r)].filter(Boolean));
      const marks = expanded.map(() => "?").join(",");
      const { results } = await env.DB.prepare(
        `SELECT lower(c.repo) AS repo, COUNT(*) AS n FROM comments c
         WHERE c.status='visible' AND lower(c.repo) IN (${marks})
           AND ${VISIBLE_RULE(marks)} GROUP BY lower(c.repo)`)
        .bind(...expanded, ...expanded).all();
      for (const r of results) byKey[r.repo] = r.n;
    }
    const counts = {};
    for (const r of repos) counts[r] = (byKey[r] || 0) + (byKey[legacyNewsKey(r)] || 0);
    return json({ counts }, 200, {
      /* v200 counts: short edge cache, NO SWR — a takedown must
         stop counting within seconds, not ~90s */
      "Cache-Control": "public, max-age=0, s-maxage=5, must-revalidate",
    });
  }

  const repo = q.get("repo");
  if (!canonicalCommentKey(repo)) { /* v187 */
    if (!precharged) {
      const badRetry = chargeIp(request, "light", 1);
      if (badRetry !== null) return rateLimitedResponse(badRetry);
    }
    return json({ error: "bad repo" }, 400);
  }
  if (!precharged) {
    const threadRetry = chargeIp(request, "d1", 3);
    if (threadRetry !== null) return rateLimitedResponse(threadRetry);
  }
  const keys = [repo, legacyNewsKey(repo)].filter(Boolean);
  const marks = keys.map(() => "?").join(",");
  /* Roots first (newest 120), then their replies (<=480): a reply
     can never surface without its visible root, and one giant
     thread cannot blow up the payload. */
  /* v260 cursor pagination: before=<created_at>:<id>, page 60 roots */
  let cursorSql = "", cursorBinds = [];
  const beforeRaw = q.get("before");
  if (beforeRaw) {
    const m = /^(\d{1,16}):(\d{1,16})$/.exec(beforeRaw);
    if (!m) return json({ error: "bad cursor" }, 400);
    cursorSql = " AND (created_at < ? OR (created_at = ? AND id < ?))";
    cursorBinds = [Number(m[1]), Number(m[1]), Number(m[2])];
  }
  const { results: rootRows } = await env.DB.prepare(
    `SELECT * FROM comments WHERE lower(repo) IN (${marks}) AND status='visible'
       AND parent_id IS NULL${cursorSql} ORDER BY created_at DESC, id DESC LIMIT 61`)
    .bind(...keys, ...cursorBinds).all();
  const hasMoreRoots = rootRows.length > 60;
  if (hasMoreRoots) rootRows.length = 60;
  const roots = rootRows.map(rowOut);
  const byId = new Map(roots.map((r) => [r.id, r]));
  let shown = roots.length;
  if (roots.length) {
    /* v205 120 root ids overflowed D1's 100-bind limit on hot
       threads; chunk 50, global reply cap 480 preserved. */
    const replyRows = [];
    for (let i = 0; i < roots.length && replyRows.length < 480; i += 50) {
      const chunk = roots.slice(i, i + 50);
      const idMarks = chunk.map(() => "?").join(",");
      const { results } = await env.DB.prepare(
        `SELECT * FROM comments WHERE parent_id IN (${idMarks})
           AND status='visible' ORDER BY created_at ASC, id ASC LIMIT ${480 - replyRows.length}`)
        .bind(...chunk.map((r) => r.id)).all();
      replyRows.push(...results);
    }
    for (const r of replyRows) {
      const parent = byId.get(r.parent_id);
      if (parent) { parent.replies.push(rowOut(r)); shown++; }
    }
  }
  const total = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM comments c
     WHERE lower(c.repo) IN (${marks}) AND c.status='visible' AND ${VISIBLE_RULE(marks)}`)
    .bind(...keys, ...keys).first();
  const count = total?.n ?? shown;
  const lastRoot = roots[roots.length - 1];
  return json({ repo, count, comments: roots, truncated: count > shown, next_cursor: hasMoreRoots && lastRoot ? `${lastRoot.created_at}:${lastRoot.id}` : null }, 200, {
    /* v200 body text never enters a public cache: held/deleted
       must vanish immediately, and no purge API exists here */
    "Cache-Control": "no-store",
  });
}

const ACTION_FIELDS = {
  create: ["action", "repo", "body", "parent_id"],
  report: ["action", "id"],
  delete: ["action", "id"],
  review: ["action", "id", "approve"],
};

async function commentsPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "cross-origin" }, 403);
  const gate = await sessionGate(env, request);
  if (gate.response) return gate.response;
  const sess = gate.sess;
  const body = await readJsonBody(request, 16384);
  if (!body) return attachGate(json({ error: "bad json" }, 400), gate);
  /* v183 action whitelist + per-action field whitelist: an unknown
     action used to fall through into create. */
  const action = body.action === undefined ? "create" : body.action;
  if (typeof action !== "string" || !Object.hasOwn(ACTION_FIELDS, action) /* v185 */)
    return attachGate(json({ error: "bad action" }, 400), gate);
  if (Object.keys(body).some((k) => !ACTION_FIELDS[action].includes(k)))
    return attachGate(json({ error: "bad field" }, 400), gate);
  if (action === "review" && !isOwner(sess))
    return attachGate(json({ error: "forbidden" }, 403), gate);
  if (!env.DB) return attachGate(json({ error: "comments unavailable" }, 503), gate);
  /* v191 cheap field validation BEFORE verifyGitHubToken (the v190
     block landed in commentsGet and killed every GET): invalid
     requests must burn zero GitHub /user calls. */
  if (action !== "create" && !commentId(body.id))
    return attachGate(json({ error: "bad id" }, 400), gate);
  if (action === "review" && boolField(body, "approve") === null)
    return attachGate(json({ error: "bad approve" }, 400), gate);
  if (action === "create") {
    const r0 = typeof body.repo === "string" ? body.repo.toLowerCase() : body.repo;
    const t0 = typeof body.body === "string" ? body.body.trim() : "";
    if (!validCommentKey(LEGACY_NEWS_RE.test(r0 || "") ? "news:" + r0.slice(5) : r0))
      return attachGate(json({ error: "bad repo" }, 400), gate);
    if (!t0 || t0.length > 500) return attachGate(json({ error: "bad body" }, 400), gate);
    if (body.parent_id != null && !commentId(body.parent_id))
      return attachGate(json({ error: "bad parent" }, 400), gate);
  }
  const retry = chargeUid(sess.uid, [["mutation", 2]]); /* v200 verify /user + write, worst-case priced */
  if (retry !== null) return attachGate(rateLimitedResponse(retry), gate);
  /* v183: every comment write proves the token is still valid and
     belongs to this uid (revoked token / renamed account cannot
     keep writing or reviewing on a 90-day sealed cookie). */
  const proof = await verifyGitHubToken(sess, makeDeadline(HANDLER_BUDGET_MS.comments));
  if (!proof.ok) {
    if (proof.response.status === 401)
      /* v219: expired access token may still refresh via /me;
         clearing here destroys the only refresh_token copy. */
      return attachGate(json({ error: "unauthorized", status: 401,
        refreshable: !!sess.refresh }, 401,
        sess.refresh ? [] :
        [["Set-Cookie", sessionCookie("", 0)],
         ["Set-Cookie", legacySessionCookieClear()]]), gate);
    return attachGate(proof.response, gate);
  }
  const now = Date.now();

  if (action === "report") {
    const id = commentId(body.id);
    if (!id) return attachGate(json({ error: "bad id" }, 400), gate);
    const target = await env.DB.prepare(
      "SELECT uid FROM comments WHERE id=? AND status='visible'").bind(id).first();
    if (!target) return attachGate(json({ error: "not found" }, 404), gate);
    if (target.uid === sess.uid) return attachGate(json({ error: "own comment" }, 400), gate);
    /* v183 atomic report: insert (unique per uid, rate-limited,
       target still visible and not own — all inside the INSERT)
       + recount from the report rows + takedown at 3, in ONE D1
       batch transaction. Report rows are NEVER time-purged; they
       are deleted only when the comment is disposed of (review /
       author delete), so one uid can never count twice toward
       the 3-report takedown, however long they wait. The recount
       UPDATE is guarded so a duplicate report writes zero rows. */
    const countReports =
      "(SELECT COUNT(*) FROM comment_reports WHERE comment_id=?)";
    const [ins] = await env.DB.batch([
      env.DB.prepare(
        `INSERT OR IGNORE INTO comment_reports (comment_id, uid, created_at)
         SELECT ?,?,?
         WHERE EXISTS (SELECT 1 FROM comments
                 WHERE id=? AND status='visible' AND uid<>? AND reports>=0)
           AND (SELECT COUNT(*) FROM comment_reports
                  WHERE uid=? AND created_at > ?) < 10
           AND (SELECT COUNT(*) FROM comment_reports
                  WHERE uid=? AND created_at > ?) < 60`)
        .bind(id, sess.uid, now, id, sess.uid,
          sess.uid, now - 60000, sess.uid, now - 3600000),
      env.DB.prepare(
        `UPDATE comments SET reports = ${countReports},
           status = CASE WHEN ${countReports} >= 3 THEN 'held' ELSE status END
         WHERE id = ? AND status='visible' AND reports>=0
           AND (reports <> ${countReports} OR ${countReports} >= 3)`) /* v190 sentinel: recount must not flip approved back to held */
        .bind(id, id, id, id, id),
    ]);
    if (ins.meta.changes) return attachGate(json({ ok: true, counted: true }), gate);
    const state = await env.DB.prepare(
      `SELECT EXISTS (SELECT 1 FROM comment_reports
                WHERE comment_id=? AND uid=?) AS dup,
              (SELECT status FROM comments WHERE id=?) AS status,
              (SELECT COUNT(*) FROM comment_reports
                WHERE uid=? AND created_at > ?) AS recent_min,
              (SELECT COUNT(*) FROM comment_reports
                WHERE uid=? AND created_at > ?) AS recent_hour`)
      .bind(id, sess.uid, id, sess.uid, now - 60000, sess.uid, now - 3600000)
      .first();
    if (state?.dup) return attachGate(json({ ok: true, counted: false, duplicate: true }), gate);
    if (state?.status !== "visible")
      return attachGate(json({ ok: false, counted: false, error: "not_visible" }), gate);
    if ((state?.recent_min ?? 0) >= 10 || (state?.recent_hour ?? 0) >= 60)
      return attachGate(rateLimitedResponse(await windowRetry(
        env, "comment_reports", sess.uid, [[10, 60000], [60, 3600000]], now)), gate);
    return attachGate(json({ ok: false, counted: false, error: "not_counted" }), gate); /* v203 */
  }

  if (action === "delete") {
    const id = commentId(body.id);
    if (!id) return attachGate(json({ error: "bad id" }, 400), gate);
    /* Own comment in any non-deleted state (held included, so the
       author can withdraw a held comment by the id create gave
       back). Content purged; report rows disposed of with it. */
    const [res] = await env.DB.batch([
      env.DB.prepare(
        `UPDATE comments SET status='deleted', body='', avatar='', reports=0
         WHERE id=? AND uid=? AND status<>'deleted'`).bind(id, sess.uid),
      env.DB.prepare(
        `DELETE FROM comment_reports WHERE comment_id=? AND EXISTS
         (SELECT 1 FROM comments WHERE id=? AND uid=? AND status='deleted')`)
        .bind(id, id, sess.uid),
      /* v214 orphan cascade: deleting a root purges its replies in
         the same batch — no invisible orphan rows left counting */
      env.DB.prepare(
        `UPDATE comments SET status='deleted', body='', avatar='', reports=0
         WHERE parent_id=? AND status<>'deleted' AND EXISTS
         (SELECT 1 FROM comments WHERE id=? AND uid=? AND status='deleted' AND parent_id IS NULL)`)
        .bind(id, id, sess.uid),
    ]);
    return attachGate(json({ ok: !!res.meta.changes }), gate);
  }

  if (action === "review") {
    const id = commentId(body.id);
    if (!id) return attachGate(json({ error: "bad id" }, 400), gate);
    const approve = boolField(body, "approve");
    if (approve === null) return attachGate(json({ error: "bad approve" }, 400), gate);
    /* Reject purges body/avatar like author delete. v189 approve
       keeps report rows + reports=-1 owner-approved sentinel: the
       same 3 reporters used to re-held an approved comment forever
       (rows were cleared on approve). Approved = final; report
       INSERT requires reports>=0. Reject clears rows with flip. */
    const [res] = await env.DB.batch([
      env.DB.prepare(
        `UPDATE comments SET status=?, reports=?,
           body = CASE WHEN ? THEN body ELSE '' END,
           avatar = CASE WHEN ? THEN avatar ELSE '' END
         WHERE id=? AND status='held'`)
        .bind(approve ? "visible" : "deleted", approve ? -1 : 0,
          approve ? 1 : 0, approve ? 1 : 0, id),
      env.DB.prepare(
        `DELETE FROM comment_reports WHERE comment_id=? AND EXISTS
         (SELECT 1 FROM comments WHERE id=? AND reports=0
            AND status='deleted')`).bind(id, id),
    ]);
    return attachGate(json({ ok: !!res.meta.changes }), gate);
  }

  /* create */
  let repo = typeof body.repo === "string" ? body.repo.toLowerCase() : body.repo; /* v185 */
  if (typeof repo === "string" && LEGACY_NEWS_RE.test(repo))
    repo = "news:" + repo.slice(5); /* v187 old clients cannot revive legacy key */
  const text = typeof body.body === "string" ? body.body.trim() : "";
  if (!validCommentKey(repo)) return attachGate(json({ error: "bad repo" }, 400), gate);
  if (!text || text.length > 500) return attachGate(json({ error: "bad body" }, 400), gate);
  const parentId = body.parent_id === undefined || body.parent_id === null
    ? null : commentId(body.parent_id);
  if (parentId === 0) return attachGate(json({ error: "bad parent" }, 400), gate);
  const parentKeys = [repo, legacyNewsKey(repo)].filter(Boolean);
  const parentMarks = parentKeys.map(() => "?").join(",");
  const parentOk = async () => !parentId || !!(await env.DB.prepare(
    `SELECT id FROM comments WHERE id=? AND lower(repo) IN (${parentMarks})
       AND status='visible' AND parent_id IS NULL`)
    .bind(parentId, ...parentKeys).first());
  if (!(await parentOk())) return attachGate(json({ error: "bad parent" }, 400), gate);
  /* v221 idempotent create: a retry after a dropped response used
     to double-post. Same uid+repo+parent+body inside 120s returns
     the existing row; the INSERT re-checks atomically below. */
  const dup = await env.DB.prepare(
    `SELECT id, status, created_at FROM comments
     WHERE uid=? AND lower(repo)=? AND body=? AND status<>'deleted'
       AND ((parent_id IS NULL AND ? IS NULL) OR parent_id=?)
       AND created_at > ? ORDER BY id DESC LIMIT 1`)
    .bind(sess.uid, repo, text, parentId, parentId, now - 120000).first();
  if (dup) return attachGate(json({ ok: true, duplicate: true,
    held: dup.status === "held", id: dup.id,
    comment: dup.status === "held" ? null : {
      id: dup.id, parent_id: parentId, uid: sess.uid,
      login: proof.login, avatar: proof.avatar, body: text,
      created_at: dup.created_at, replies: [] } }), gate);
  const verdict = moderationVerdict(text);
  const status = verdict.held ? "held" : "visible";
  /* Atomic insert: rate limit AND parent still a visible root at
     insert time (EXISTS inside the INSERT — a root held/deleted
     between the check above and here cannot collect a reply). */
  const ins = await env.DB.prepare(
    `INSERT INTO comments (repo, parent_id, uid, login, avatar, body, status, created_at)
     SELECT ?,?,?,?,?,?,?,?
     WHERE (SELECT COUNT(*) FROM comments WHERE uid=? AND created_at > ?) < 3
       AND (SELECT COUNT(*) FROM comments WHERE uid=? AND created_at > ?) < 20
       AND NOT EXISTS (SELECT 1 FROM comments WHERE uid=? AND lower(repo)=?
             AND body=? AND status<>'deleted' AND created_at > ?
             AND ((parent_id IS NULL AND ? IS NULL) OR parent_id=?))
       AND (? IS NULL OR EXISTS (SELECT 1 FROM comments
             WHERE id=? AND lower(repo) IN (${parentMarks})
               AND status='visible' AND parent_id IS NULL))`)
    .bind(repo, parentId, sess.uid, proof.login, proof.avatar, text, status, now,
      sess.uid, now - 60000, sess.uid, now - 3600000,
      sess.uid, repo, text, now - 120000, parentId, parentId,
      parentId, parentId, ...parentKeys).run();
  if (!ins.meta.changes) {
    const raced = await env.DB.prepare(
      `SELECT id, status, created_at FROM comments
       WHERE uid=? AND lower(repo)=? AND body=? AND status<>'deleted'
         AND ((parent_id IS NULL AND ? IS NULL) OR parent_id=?)
         AND created_at > ? ORDER BY id DESC LIMIT 1`)
      .bind(sess.uid, repo, text, parentId, parentId, now - 120000).first();
    if (raced) return attachGate(json({ ok: true, duplicate: true,
      held: raced.status === "held", id: raced.id, comment: null }), gate);
    if (!(await parentOk())) return attachGate(json({ error: "bad parent" }, 400), gate);
    return attachGate(rateLimitedResponse(await windowRetry(
      env, "comments", sess.uid, [[3, 60000], [20, 3600000]], now)), gate); /* v203 */
  }
  const id = ins.meta.last_row_id;
  return attachGate(json({
    ok: true, held: verdict.held, id,
    /* held: comment stays null so the client never renders it,
       but id is returned so the author can delete it */
    comment: verdict.held ? null : {
      id, parent_id: parentId, uid: sess.uid, login: proof.login,
      avatar: proof.avatar, body: text, created_at: now, replies: [],
    },
  }), gate);
}

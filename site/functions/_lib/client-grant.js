/* #18 client grant + one-time handoff (DSH native/sidebar login).
   DSH guest storage is process memory: cookies die with the host
   process and the two webviews do not share a jar. The durable
   credential therefore lives in the DSH Host (ctx.credentials) as
   an opaque grant_token; GitHub tokens never leave the server.
   - grant_token: 256-bit random, shown to the Host exactly once,
     stored only as SHA-256. The sealed payload (access/refresh
     token) sits in D1 under the same AES-GCM discipline as the
     session cookie (label gitgit-client-grant-v1).
   - ticket: 256-bit random, stored only as SHA-256, 45s TTL,
     single-use via one atomic UPDATE ... WHERE used_at IS NULL.
   - logout from any webview minted by a grant revokes the grant
     (session cookie carries grant_id), so handoff cannot silently
     resurrect a logged-out client. */
import {
  sealJSON, unsealJSON, randomToken, refreshSessionToken,
} from "./session.js";

export const TICKET_TTL_SECONDS = 45;
export const GRANT_ABSOLUTE_MAX = 180 * 86400; /* same cap as session */

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS client_grants (
     id TEXT PRIMARY KEY,
     token_hash TEXT NOT NULL UNIQUE,
     uid INTEGER NOT NULL,
     sealed TEXT NOT NULL,
     version INTEGER NOT NULL DEFAULT 1,
     created_at INTEGER NOT NULL,
     last_used_at INTEGER NOT NULL,
     revoked_at INTEGER
   )`,
  `CREATE TABLE IF NOT EXISTS client_tickets (
     ticket_hash TEXT PRIMARY KEY,
     grant_id TEXT NOT NULL,
     next_path TEXT NOT NULL DEFAULT '/',
     expires_at INTEGER NOT NULL,
     used_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS idx_client_tickets_exp
     ON client_tickets (expires_at)`,
];

let schemaReady = null;
export function ensureClientSchema(db) {
  if (!schemaReady) {
    schemaReady = (async () => {
      for (const sql of SCHEMA) await db.prepare(sql).run();
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}
/* tests only: a fresh fake DB must re-run schema creation */
export function _resetClientSchemaForTests() { schemaReady = null; }

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}

function validNextPath(next) {
  if (typeof next !== "string" || !next.startsWith("/") ||
      next.startsWith("//") || next.includes("\\") ||
      /[\u0000-\u001f\u007f]/.test(next) || next.length > 512)
    return "/";
  return next;
}
export { validNextPath };

async function sealGrant(env, payload) {
  return sealJSON(env, "gitgit-client-grant-v1", payload);
}
async function unsealGrant(env, sealed) {
  const p = await unsealJSON(env, "gitgit-client-grant-v1", sealed);
  if (!p || typeof p !== "object") return null;
  if (typeof p.token !== "string" || p.token.length < 10 ||
      p.token.length > 512) return null;
  if (typeof p.login !== "string" ||
      !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(p.login))
    return null;
  if (!Number.isSafeInteger(p.uid) || p.uid <= 0) return null;
  if (!Number.isSafeInteger(p.orig_iat)) return null;
  return {
    token: p.token, login: p.login, uid: p.uid,
    avatar: typeof p.avatar === "string" ? p.avatar : "",
    orig_iat: p.orig_iat,
    refresh: typeof p.refresh === "string" &&
      p.refresh.length >= 10 && p.refresh.length <= 512
      ? p.refresh : undefined,
    token_exp: Number.isSafeInteger(p.token_exp) ? p.token_exp : undefined,
  };
}

/* Mint a grant after a completed GitHub device flow. Returns the
   one-time grant_token for the Host; only its hash is stored. */
export async function createClientGrant(env, identity) {
  const db = env.DB;
  if (!db) throw new Error("client grant store not configured");
  await ensureClientSchema(db);
  const now = Math.floor(Date.now() / 1000);
  const id = randomToken(16);
  const grantToken = randomToken(32);
  const sealed = await sealGrant(env, {
    token: identity.token, login: identity.login, uid: identity.uid,
    avatar: identity.avatar || "", orig_iat: now,
    ...(identity.refresh ? { refresh: identity.refresh } : {}),
    ...(identity.token_exp ? { token_exp: identity.token_exp } : {}),
  });
  await db.prepare(
    `INSERT INTO client_grants
       (id, token_hash, uid, sealed, version, created_at, last_used_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`,
  ).bind(id, await sha256Hex(grantToken), identity.uid, sealed, now, now).run();
  return { grant_id: id, grant_token: grantToken };
}

async function loadGrantByToken(env, grantToken) {
  if (typeof grantToken !== "string" || grantToken.length < 32 ||
      grantToken.length > 128 || !/^[A-Za-z0-9_-]+$/.test(grantToken))
    return null;
  const db = env.DB;
  if (!db) return null;
  await ensureClientSchema(db);
  const row = await db.prepare(
    `SELECT id, uid, sealed, version, created_at, revoked_at
       FROM client_grants WHERE token_hash = ?`,
  ).bind(await sha256Hex(grantToken)).first();
  if (!row || row.revoked_at) return null;
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(row.created_at) ||
      now - row.created_at > GRANT_ABSOLUTE_MAX) return null;
  const payload = await unsealGrant(env, row.sealed);
  if (!payload || payload.uid !== row.uid) return null;
  return { row, payload };
}

/* Bearer grant_token -> one-time ticket. Refreshes the GitHub
   access token first when it is inside the same 10-minute window
   the session gate uses; a rotated refresh token is persisted
   with a version CAS so two concurrent handoffs cannot both
   spend the old refresh token and kill the grant. Transient
   refresh failure with a still-valid access token still mints;
   expired + unrefreshable answers retryable, never a dead ticket.
   Returns {ticket, expires_in, user} or {error, status}. */
export async function mintClientTicket(env, grantToken, next) {
  const loaded = await loadGrantByToken(env, grantToken);
  if (!loaded) return { error: "unauthorized", status: 401 };
  const { row, payload } = loaded;
  const now = Math.floor(Date.now() / 1000);
  const sess = { ...payload };
  const refreshed = await refreshSessionToken(env, sess);
  if (refreshed.state === "dead")
    return { error: "unauthorized", status: 401, refresh_race: true, retryable: true };
  if (refreshed.state === "kept" && sess.token_exp && sess.token_exp <= now)
    return { error: "refresh_unavailable", status: 503, retryable: true };
  if (refreshed.state === "refreshed") {
    const sealed = await sealGrant(env, {
      token: sess.token, login: sess.login, uid: sess.uid,
      avatar: sess.avatar, orig_iat: sess.orig_iat,
      ...(sess.refresh ? { refresh: sess.refresh } : {}),
      ...(sess.token_exp ? { token_exp: sess.token_exp } : {}),
    });
    const cas = await env.DB.prepare(
      `UPDATE client_grants
          SET sealed = ?, version = version + 1, last_used_at = ?
        WHERE id = ? AND version = ? AND revoked_at IS NULL`,
    ).bind(sealed, now, row.id, row.version).run();
    if (!cas?.meta?.changes) {
      /* Another handoff rotated first and won; its payload is the
         live one. Re-load once and mint from that, never replay
         the spent refresh token. */
      const again = await loadGrantByToken(env, grantToken);
      if (!again) return { error: "unauthorized", status: 401 };
      Object.assign(sess, again.payload);
    }
  } else {
    await env.DB.prepare(
      `UPDATE client_grants SET last_used_at = ?
        WHERE id = ? AND revoked_at IS NULL`,
    ).bind(now, row.id).run();
  }
  const ticket = randomToken(32);
  await env.DB.prepare(
    `INSERT INTO client_tickets (ticket_hash, grant_id, next_path, expires_at)
     VALUES (?, ?, ?, ?)`,
  ).bind(await sha256Hex(ticket), row.id, validNextPath(next),
    now + TICKET_TTL_SECONDS).run();
  /* Opportunistic sweep: expired tickets are worthless rows.
     Bounded by the expires index; runs only on mint. */
  await env.DB.prepare(
    `DELETE FROM client_tickets WHERE expires_at < ?`,
  ).bind(now - 3600).run().catch(() => {});
  return {
    ticket, expires_in: TICKET_TTL_SECONDS,
    user: { id: sess.uid, login: sess.login },
  };
}

/* Consume a ticket exactly once and return the session identity
   (with grant_id, so webview logout can revoke the grant).
   Replay, expiry and unknown tickets are indistinguishable. */
export async function consumeClientTicket(env, ticket) {
  if (typeof ticket !== "string" || ticket.length < 32 ||
      ticket.length > 128 || !/^[A-Za-z0-9_-]+$/.test(ticket))
    return null;
  const db = env.DB;
  if (!db) return null;
  await ensureClientSchema(db);
  const now = Math.floor(Date.now() / 1000);
  const hash = await sha256Hex(ticket);
  const claim = await db.prepare(
    `UPDATE client_tickets SET used_at = ?
      WHERE ticket_hash = ? AND used_at IS NULL AND expires_at > ?`,
  ).bind(now, hash, now).run();
  if (!claim?.meta?.changes) return null;
  const t = await db.prepare(
    `SELECT grant_id, next_path FROM client_tickets WHERE ticket_hash = ?`,
  ).bind(hash).first();
  if (!t) return null;
  const row = await db.prepare(
    `SELECT id, uid, sealed, created_at, revoked_at
       FROM client_grants WHERE id = ?`,
  ).bind(t.grant_id).first();
  if (!row || row.revoked_at) return null;
  if (!Number.isSafeInteger(row.created_at) ||
      now - row.created_at > GRANT_ABSOLUTE_MAX) return null;
  const payload = await unsealGrant(env, row.sealed);
  if (!payload || payload.uid !== row.uid) return null;
  return { ...payload, grant_id: row.id, next_path: validNextPath(t.next_path) };
}

export async function revokeClientGrantByToken(env, grantToken) {
  const loaded = await loadGrantByToken(env, grantToken);
  if (!loaded) return null;
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    `UPDATE client_grants SET revoked_at = ?
      WHERE id = ? AND revoked_at IS NULL`,
  ).bind(now, loaded.row.id).run();
  await env.DB.prepare(
    `DELETE FROM client_tickets WHERE grant_id = ?`,
  ).bind(loaded.row.id).run().catch(() => {});
  return loaded.payload;
}

/* Webview logout path: the session cookie carries grant_id. */
export async function revokeClientGrantById(env, grantId) {
  if (typeof grantId !== "string" || !/^[A-Za-z0-9_-]{16,64}$/.test(grantId))
    return false;
  const db = env.DB;
  if (!db) return false;
  try {
    await ensureClientSchema(db);
    const now = Math.floor(Date.now() / 1000);
    const out = await db.prepare(
      `UPDATE client_grants SET revoked_at = ?
        WHERE id = ? AND revoked_at IS NULL`,
    ).bind(now, grantId).run();
    await db.prepare(
      `DELETE FROM client_tickets WHERE grant_id = ?`,
    ).bind(grantId).run().catch(() => {});
    return !!out?.meta?.changes;
  } catch { return false; }
}

export function bearerToken(request) {
  const auth = request.headers.get("authorization") || "";
  const m = /^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(auth.trim());
  return m ? m[1] : "";
}

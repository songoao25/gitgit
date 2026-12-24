/* #18 client grant + handoff contract tests (offline, fake D1).
   Covers: grant mint stores only a hash, ticket single-use,
   replay/expiry rejection, revoke by token and by session
   grant_id, next-path validation, refresh rotation CAS. */
import assert from "node:assert/strict";
import {
  createClientGrant, mintClientTicket, consumeClientTicket,
  revokeClientGrantByToken, revokeClientGrantById,
  validNextPath, sha256Hex, _resetClientSchemaForTests,
} from "../site/functions/_lib/client-grant.js";
import {
  makeSessionCookie, getSession,
} from "../site/functions/_lib/session.js";
import { onRequestPost as ticketPost } from "../site/functions/api/auth/client/ticket.js";
import { onRequestGet as enterGet } from "../site/functions/api/auth/client/enter.js";

/* Minimal D1 fake: understands exactly the statements
   client-grant.js issues, with real row state so single-use
   and CAS semantics are exercised, not mocked away. */
function fakeDb() {
  const grants = new Map(); /* id -> row */
  const tickets = new Map(); /* hash -> row */
  const norm = (sql) => sql.replace(/\s+/g, " ").trim();
  return {
    grants, tickets,
    prepare(sql) {
      const q = norm(sql);
      let args = [];
      const stmt = {
        bind(...a) { args = a; return stmt; },
        async run() {
          if (q.startsWith("CREATE")) return { meta: { changes: 0 } };
          if (q.startsWith("INSERT INTO client_grants")) {
            const [id, token_hash, uid, sealed, created_at, last_used_at] = args;
            grants.set(id, { id, token_hash, uid, sealed, version: 1,
              created_at, last_used_at, revoked_at: null });
            return { meta: { changes: 1 } };
          }
          if (q.startsWith("INSERT INTO client_tickets")) {
            const [ticket_hash, grant_id, next_path, expires_at] = args;
            tickets.set(ticket_hash, { ticket_hash, grant_id, next_path,
              expires_at, used_at: null });
            return { meta: { changes: 1 } };
          }
          if (q.startsWith("UPDATE client_grants SET sealed")) {
            const [sealed, last_used_at, id, version] = args;
            const r = grants.get(id);
            if (!r || r.version !== version || r.revoked_at)
              return { meta: { changes: 0 } };
            r.sealed = sealed; r.version += 1; r.last_used_at = last_used_at;
            return { meta: { changes: 1 } };
          }
          if (q.startsWith("UPDATE client_grants SET last_used_at")) {
            const [last_used_at, id] = args;
            const r = grants.get(id);
            if (!r || r.revoked_at) return { meta: { changes: 0 } };
            r.last_used_at = last_used_at;
            return { meta: { changes: 1 } };
          }
          if (q.startsWith("UPDATE client_grants SET revoked_at")) {
            const [revoked_at, id] = args;
            const r = grants.get(id);
            if (!r || r.revoked_at) return { meta: { changes: 0 } };
            r.revoked_at = revoked_at;
            return { meta: { changes: 1 } };
          }
          if (q.startsWith("UPDATE client_tickets SET used_at")) {
            const [used_at, hash, now] = args;
            const t = tickets.get(hash);
            if (!t || t.used_at !== null || t.expires_at <= now)
              return { meta: { changes: 0 } };
            t.used_at = used_at;
            return { meta: { changes: 1 } };
          }
          if (q.startsWith("DELETE FROM client_tickets WHERE expires_at")) {
            let n = 0;
            for (const [h, t] of tickets)
              if (t.expires_at < args[0]) { tickets.delete(h); n++; }
            return { meta: { changes: n } };
          }
          if (q.startsWith("DELETE FROM client_tickets WHERE grant_id")) {
            let n = 0;
            for (const [h, t] of tickets)
              if (t.grant_id === args[0]) { tickets.delete(h); n++; }
            return { meta: { changes: n } };
          }
          throw new Error("fakeDb: unhandled run: " + q);
        },
        async first() {
          if (q.includes("FROM client_grants WHERE token_hash")) {
            for (const r of grants.values())
              if (r.token_hash === args[0]) return { ...r };
            return null;
          }
          if (q.includes("FROM client_tickets WHERE ticket_hash"))
            return tickets.get(args[0]) ? { ...tickets.get(args[0]) } : null;
          if (q.includes("FROM client_grants WHERE id"))
            return grants.get(args[0]) ? { ...grants.get(args[0]) } : null;
          throw new Error("fakeDb: unhandled first: " + q);
        },
      };
      return stmt;
    },
  };
}

let fails = 0;
async function check(name, fn) {
  try { await fn(); console.log("ok - " + name); }
  catch (e) { fails++; console.error("FAIL - " + name + ": " + e.message); }
}

const env = {
  DB: fakeDb(),
  GITHUB_CLIENT_ID: "test-client-id",
  GITHUB_CLIENT_SECRET: "test-client-secret-0123456789",
};
_resetClientSchemaForTests();
const now = Math.floor(Date.now() / 1000);
let grant;

await check("grant mint: token shown once, only hash stored", async () => {
  grant = await createClientGrant(env, {
    token: "gho_testtoken123456", login: "someone", uid: 4242,
    avatar: "", refresh: "refresh-token-123456",
    token_exp: now + 8 * 3600,
  });
  assert.ok(grant.grant_token.length >= 32);
  const row = env.DB.grants.get(grant.grant_id);
  assert.equal(row.token_hash, await sha256Hex(grant.grant_token));
  assert.ok(!row.sealed.includes("gho_testtoken123456"),
    "sealed payload must not contain the raw GitHub token");
  assert.ok(!JSON.stringify(row).includes(grant.grant_token));
});

await check("ticket mint + consume once; replay rejected", async () => {
  const minted = await mintClientTicket(env, grant.grant_token, "/?tab=hot");
  assert.ok(minted.ticket && minted.expires_in === 45);
  assert.equal(minted.user.login, "someone");
  const identity = await consumeClientTicket(env, minted.ticket);
  assert.equal(identity.login, "someone");
  assert.equal(identity.grant_id, grant.grant_id);
  assert.equal(identity.next_path, "/?tab=hot");
  assert.equal(await consumeClientTicket(env, minted.ticket), null,
    "replay must be rejected");
});

await check("expired and unknown tickets rejected", async () => {
  const minted = await mintClientTicket(env, grant.grant_token, "/");
  const hash = await sha256Hex(minted.ticket);
  env.DB.tickets.get(hash).expires_at = now - 1;
  assert.equal(await consumeClientTicket(env, minted.ticket), null);
  assert.equal(await consumeClientTicket(env, "A".repeat(43)), null);
  assert.equal(await consumeClientTicket(env, "not a ticket!!"), null);
});

await check("next path cannot leave the site", async () => {
  assert.equal(validNextPath("https://evil.example/"), "/");
  assert.equal(validNextPath("//evil.example/"), "/");
  assert.equal(validNextPath("/\\evil"), "/");
  assert.equal(validNextPath("/repo/a/b?x=1"), "/repo/a/b?x=1");
  const minted = await mintClientTicket(env, grant.grant_token,
    "https://evil.example/");
  const identity = await consumeClientTicket(env, minted.ticket);
  assert.equal(identity.next_path, "/");
});

await check("wrong grant token cannot mint", async () => {
  const out = await mintClientTicket(env, "B".repeat(43), "/");
  assert.equal(out.status, 401);
});

await check("session cookie carries grant_id through getSession", async () => {
  const cookie = await makeSessionCookie(env, {
    token: "gho_testtoken123456", login: "someone", avatar: "",
    uid: 4242, orig_iat: now, grant_id: grant.grant_id,
  });
  const value = cookie.split(";")[0].split("=").slice(1).join("=");
  const req = new Request("https://gitgit.songsong.win/api/auth/me", {
    headers: { cookie: "__Host-gg_session=" + value },
  });
  const sess = await getSession(env, req);
  assert.equal(sess.grant_id, grant.grant_id);
});

await check("ticket endpoint: bearer required, enter sets cookie + 303", async () => {
  const noAuth = await ticketPost({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/client/ticket",
    { method: "POST", body: "{}",
      headers: { "content-type": "application/json",
        "cf-connecting-ip": "203.0.113.9" } }) });
  assert.equal(noAuth.status, 401);
  const ok = await ticketPost({ env, request: new Request(
    "https://gitgit.songsong.win/api/auth/client/ticket",
    { method: "POST", body: JSON.stringify({ next: "/" }),
      headers: { "content-type": "application/json",
        authorization: "Bearer " + grant.grant_token,
        "cf-connecting-ip": "203.0.113.10" } }) });
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.ok(body.enter_path.startsWith("/api/auth/client/enter?ticket="));
  const enter = await enterGet({ env, request: new Request(
    "https://gitgit.songsong.win" + body.enter_path) });
  assert.equal(enter.status, 303);
  assert.equal(enter.headers.get("location"), "/");
  assert.ok((enter.headers.get("set-cookie") || "")
    .includes("__Host-gg_session="));
  const replay = await enterGet({ env, request: new Request(
    "https://gitgit.songsong.win" + body.enter_path) });
  assert.equal(replay.status, 303);
  assert.ok(!(replay.headers.get("set-cookie") || "")
    .includes("__Host-gg_session="), "replay must not set a session");
});

await check("revoke by grant_id (webview logout) stops handoff", async () => {
  assert.equal(await revokeClientGrantById(env, grant.grant_id), true);
  const out = await mintClientTicket(env, grant.grant_token, "/");
  assert.equal(out.status, 401);
});

await check("revoke by token is terminal and idempotent-ish", async () => {
  const g2 = await createClientGrant(env, {
    token: "gho_testtoken654321", login: "other", uid: 777,
    avatar: "", token_exp: now + 3600,
  });
  const payload = await revokeClientGrantByToken(env, g2.grant_token);
  assert.equal(payload.login, "other");
  assert.equal(await revokeClientGrantByToken(env, g2.grant_token), null);
  const out = await mintClientTicket(env, g2.grant_token, "/");
  assert.equal(out.status, 401);
});

await check("refresh rotation persists via CAS", async () => {
  const g3 = await createClientGrant(env, {
    token: "gho_oldtoken1234567", login: "rotator", uid: 888,
    avatar: "", refresh: "refresh-old-1234567",
    token_exp: now + 60, /* inside 10-min window */
  });
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({
      access_token: "gho_newtoken1234567", token_type: "bearer",
      refresh_token: "refresh-new-1234567", expires_in: 28800,
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const minted = await mintClientTicket(env, g3.grant_token, "/");
    assert.ok(minted.ticket, JSON.stringify(minted));
    assert.equal(calls, 1);
    const row = env.DB.grants.get(g3.grant_id);
    assert.equal(row.version, 2, "rotated payload persisted with CAS");
    const identity = await consumeClientTicket(env, minted.ticket);
    assert.equal(identity.token, "gho_newtoken1234567");
    assert.equal(identity.refresh, "refresh-new-1234567");
  } finally { globalThis.fetch = realFetch; }
});

if (fails) { console.error(fails + " client-grant check(s) failed"); process.exit(1); }
console.log("client grant checks passed");

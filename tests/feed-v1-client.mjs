// Feed v1 client tests — pure transitions + polling/lifecycle with fake fetch/storage/timers.
// Run: node tests/feed-v1-client.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const v1 = require("../site/feed-v1.js");

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => {
  console.log((ok ? "PASS " : "FAIL ") + name + (ok || !extra ? "" : "  [" + extra + "]"));
  if (ok) pass++; else fail++;
};
const iso = (s) => new Date(s).toISOString();
function item(id, name = "repo" + id, extra = {}) {
  return { id, full_name: "owner" + id + "/" + name, name, owner: "owner" + id, description: "desc " + id,
    stars: 100 + id, forks: 1, language: "Go", topics: ["tools"], channels: ["recommend"], ...extra };
}
function snap(rev, items, extra = {}) {
  return { schema: 1, revision: rev, base_revision: null, generated_at: iso(1790000000000 + rev * 1000),
    checked_at: iso(1790000000000 + rev * 1000 + 500), stale: false, items, removed_ids: [], ...extra };
}
function delta(rev, base, items, removed = [], extra = {}) {
  return { schema: 1, revision: rev, base_revision: base, generated_at: iso(1790000000000 + rev * 1000),
    checked_at: iso(1790000000000 + rev * 1000 + 500), stale: false, items, removed_ids: removed, ...extra };
}
function jsonRes(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}
function memStorage() {
  const s = { data: null, writes: 0 };
  s.read = async () => s.data ? JSON.parse(JSON.stringify(s.data)) : null;
  s.write = async (state) => { s.writes++; s.data = JSON.parse(JSON.stringify(state)); };
  return s;
}
function makeTimers() {
  let seq = 0; const list = [];
  return {
    list,
    setTimeout(fn, ms) { const id = ++seq; list.push({ id, fn, ms, cleared: false, ran: false }); return id; },
    clearTimeout(id) { const t = list.find((x) => x.id === id); if (t) t.cleared = true; },
    pending() { return list.filter((x) => !x.cleared && !x.ran); },
    async runNext() {
      const t = list.find((x) => !x.cleared && !x.ran);
      if (!t) return false;
      t.ran = true; t.fn();
      for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
      return true;
    },
  };
}
function makeFetch(responder) {
  const calls = [];
  const f = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    const r = await responder(String(url), opts, calls.length);
    if (r instanceof Response) return r;
    return jsonRes(r.body, r.status || 200, r.headers || {});
  };
  f.calls = calls;
  return f;
}

/* ---- 1. pure transitions ---- */
const baseSnap = snap(5, [item(1), item(2), item(3), item(4), item(5)]);
let env = v1.validateEnvelope(baseSnap);
check("validateEnvelope accepts valid snapshot", !!env && env.revision === 5);
check("validateEnvelope rejects wrong schema/rev/since", !v1.validateEnvelope({ ...baseSnap, schema: 2 }) && !v1.validateEnvelope({ ...baseSnap, revision: "5" }) && !v1.validateEnvelope({ ...baseSnap, base_revision: "x" }));
check("validateEnvelope rejects bad items/removed_ids", !v1.validateEnvelope({ ...baseSnap, items: [{ id: null, full_name: "a/b" }] }) && !v1.validateEnvelope({ ...baseSnap, removed_ids: ["x"] }));
let r = v1.applyEnvelope({ revision: 0, items: [] }, env, new Set(["1", "2", "3"]));
check("first snapshot: known ids excluded from newItems", r.newItems.length === 2 && r.newItems.map((x) => x.id).join(",") === "4,5", JSON.stringify(r.newItems.map((x) => x.id)));
check("first snapshot: all items retained", r.items.length === 5 && r.revision === 5);
let env2 = v1.validateEnvelope(delta(6, 5, [item(2, "repo2", { stars: 999 }), item(6)], [4]));
let r2 = v1.applyEnvelope({ revision: 5, items: baseSnap.items }, env2, new Set(["1", "2", "3", "4", "5"]));
check("delta merges changed item and appends new by id", r2.items.length === 5 && r2.items.find((x) => x.id === 2).stars === 999 && r2.items.find((x) => x.id === 6), JSON.stringify(r2.items.map((x) => x.id)));
check("delta removes tombstoned item", !r2.items.some((x) => x.id === 4));
let r2known = v1.applyEnvelope({ revision: 5, items: baseSnap.items }, env2, new Set(["6"]));
check("delta knownIds suppress newItems", r2known.newItems.length === 0, JSON.stringify(r2known.newItems.map((x) => x.id)));
let r3 = v1.applyEnvelope({ revision: 5, items: baseSnap.items }, env2, new Set(["1", "2", "3"]));
check("delta reports genuinely new ids", r3.newItems.map((x) => x.id).join(",") === "6", JSON.stringify(r3.newItems.map((x) => x.id)));
let badBase = v1.validateEnvelope(delta(7, 3, [item(7)]));
check("delta with mismatched base => needSnapshot", v1.applyEnvelope({ revision: 5, items: baseSnap.items }, badBase).needSnapshot === true);
let low = v1.validateEnvelope(snap(4, [item(9)]));
check("lower revision ignored", v1.applyEnvelope({ revision: 5, items: baseSnap.items }, low).ignored === true);
let same = v1.validateEnvelope(delta(5, 5, []));
let rsame = v1.applyEnvelope({ revision: 5, items: baseSnap.items }, same);
check("same revision delta is a no-op", !rsame.ignored && rsame.newItems.length === 0 && rsame.changed === false && rsame.items.length === 5);
check("snapshot same revision keeps order and reports no new", (() => {
  const x = v1.applyEnvelope({ revision: 5, items: baseSnap.items }, v1.validateEnvelope(snap(5, [item(5), item(4), item(3), item(2), item(1)])));
  return x.newItems.length === 0 && x.items[0].id === 5;
})());

/* ---- 2. client polling / auto merge N -> N+1 ---- */
let nowMs = 1790000000000;
const fetch1 = makeFetch((url, opts, n) => {
  if (n === 1) return { body: snap(5, [item(1), item(2), item(3), item(4), item(5)]) };
  if (n === 2) return { body: delta(6, 5, [item(2, "repo2", { stars: 1002 }), item(6)], [4]) };
  if (n === 3) return { status: 429, headers: { "retry-after": "30" }, body: { error: "rate" } };
  if (n === 4) return { status: 429, body: { error: "rate" } };
  if (n === 5) return { body: delta(7, 6, [item(7)]) };
  if (n === 6) return { body: delta(8, 7, [item(8)]) };
  if (n === 7) return { body: delta(9, 8, [item(9)]) };
  return { body: delta(9, 8, []) };
});
const store = memStorage();
const timers = makeTimers();
const got = [];
const statuses = [];
const c = v1.createFeedV1({ fetch: fetch1, storage: store, onNew: (items) => got.push(...items), onStatus: (s) => statuses.push(s),
  setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout, now: () => nowMs, pollMs: 20000, initialDelayMs: 100, alwaysVisible: true, alwaysOnline: true });
await c.boot();
check("boot schedules first check", timers.pending().length === 1 && timers.pending()[0].ms === 100, JSON.stringify(timers.pending().map((x) => x.ms)));
await timers.runNext();
check("auto first snapshot calls v1 without since", fetch1.calls[0].url === "/api/feed/v1", fetch1.calls[0].url);
check("auto first snapshot delivers all items (no known ids)", got.length === 5 && c.getState().revision === 5);
check("auto first snapshot persisted healthy locally", store.data && store.data.revision === 5 && store.data.items.length === 5);
check("next poll scheduled ~pollMs", (() => { const p = timers.pending()[0]; return p && p.ms > 17000 && p.ms < 23000; })(), JSON.stringify(timers.pending().map((x) => x.ms)));
nowMs += 20000;
await timers.runNext();
check("next poll sends ?since=5", fetch1.calls[1].url === "/api/feed/v1?since=5", fetch1.calls[1].url);
check("delta N->N+1 delivers only new id 6", got.slice(5).map((x) => x.id).join(",") === "6", JSON.stringify(got.slice(5).map((x) => x.id)));
check("state revision 6 + updated existing item + 5 items", c.getState().revision === 6 && c.getState().items.length === 5 && c.getState().items.find((x) => x.id === 2).stars === 1002, JSON.stringify({rev:c.getState().revision, len:c.getState().items.length, stars:c.getState().items.find((x)=>x.id===2)?.stars, ids:c.getState().items.map(x=>x.id), calls:fetch1.calls.map(x=>x.url)}));
const saved6 = JSON.parse(JSON.stringify(store.data));
nowMs += 20000;
await timers.runNext();
check("429 keeps healthy state and revision", c.getState().revision === 6 && c.getState().items.length === 5 && got.length === 6);
check("429 persisted state untouched", store.data.revision === saved6.revision && store.data.items.length === saved6.items.length);
check("429 schedules backoff (>=4s)", timers.pending()[0] && timers.pending()[0].ms >= 4000, JSON.stringify(timers.pending().map((x) => x.ms)));
nowMs += 30000;
await timers.runNext();
nowMs += 60000;
await timers.runNext();
check("recovery after failures applies delta 7", c.getState().revision === 7 && c.getState().items.length === 6 && got.some((x) => x.id === 7), "rev=" + c.getState().revision);
nowMs += 20000;
await timers.runNext();
check("next tick applies delta 8", c.getState().revision === 8 && c.getState().items.length === 7 && got.some((x) => x.id === 8), "rev=" + c.getState().revision);

/* manual refresh returns new items without duplicate onNew */
nowMs += 20000;
const gotBefore = got.length;
const man = await c.refreshNow({ timeoutMs: 2000 });
check("manual refresh returns new item and does not onNew-deliver", man.ok && man.newItems.some((x) => x.id === 9) && got.length === gotBefore, JSON.stringify({ n: man.newItems?.map((x) => x.id), got: got.length - gotBefore }));
check("delta items carry stable id + channels", c.getState().items.some((x) => x.id === 9 && Array.isArray(x.channels)));
check("manual refresh advances state to 9 (8 items)", c.getState().revision === 9 && c.getState().items.length === 8);

/* ---- 3. cached local healthy seed + first delta ---- */
const timers2 = makeTimers();
let snapCalls = 0;
const fetch2 = makeFetch((url) => {
  if (!url.includes("since=")) { snapCalls++; return { body: snap(9, [item(1), item(2), item(3)]) }; }
  return { body: delta(10, 9, [item(10)]) };
});
const c2 = v1.createFeedV1({ fetch: fetch2, storage: store, setTimeout: timers2.setTimeout, clearTimeout: timers2.clearTimeout, now: () => nowMs, pollMs: 5000, initialDelayMs: 0, alwaysVisible: true, alwaysOnline: true });
const cached = await c2.boot();
check("init reads cached healthy snapshot", cached && cached.revision === 9 && cached.items.length === 8, JSON.stringify(cached && cached.revision));
await timers2.runNext();
check("cached client asks delta since local revision", fetch2.calls[0].url === "/api/feed/v1?since=9", fetch2.calls[0].url);
check("cached client applies delta 10 on top of cache", c2.getState().revision === 10 && c2.getState().items.length === 9 && snapCalls === 0, JSON.stringify({rev:c2.getState().revision, items:c2.getState().items.length, calls: fetch2.calls.map(x=>x.url)}));

/* ---- 4. failures never overwrite healthy state; bad payload ---- */
const timers3 = makeTimers();
const statuses3 = [];
const fetch3 = makeFetch((url, opts, n) => {
  if (n === 1) return { body: snap(3, [item(1), item(2)]) };
  if (n === 2) return { body: { schema: 1, revision: 4, base_revision: 3, items: [{ bad: true }] } };
  if (n === 3) return { body: delta(4, 3, [item(4)]) };
  return { body: delta(4, 3, []) };
});
const c3 = v1.createFeedV1({ fetch: fetch3, storage: memStorage(), onStatus: (s) => statuses3.push(s), setTimeout: timers3.setTimeout, clearTimeout: timers3.clearTimeout, now: () => nowMs, pollMs: 5000, initialDelayMs: 0, alwaysVisible: true, alwaysOnline: true });
await c3.boot();
await timers3.runNext();
check("initial healthy state rev 3", c3.getState().revision === 3);
await timers3.runNext();
check("bad payload keeps healthy state", c3.getState().revision === 3 && c3.getState().items.length === 2);
check("bad payload marks error status", statuses3.some((s) => s.ok === false && s.error === "bad_payload") && c3.getState().healthy === true);
await timers3.runNext();
check("recovers to rev 4 after bad payload", c3.getState().revision === 4 && c3.getState().items.length === 3, JSON.stringify({rev:c3.getState().revision,items:c3.getState().items.length,calls:fetch3.calls.map(x=>x.url)}));

/* ---- 5. 404 marks unavailable for app fallback ---- */
const fetch4 = makeFetch(() => ({ body: { error: "not found" }, status: 404 }));
const c4 = v1.createFeedV1({ fetch: fetch4, storage: null, alwaysVisible: true, alwaysOnline: true });
const u = await c4.refreshNow({ timeoutMs: 1000 });
check("404 -> unavailable for old-chain fallback", u.ok === false && u.unavailable === true && c4.getState().supported === false);

/* ---- 6. network timeout keeps state ---- */
const timers6 = makeTimers();
const fetch6 = makeFetch((url, opts, n) => {
  if (n === 1) return { body: snap(1, [item(1)]) };
  return new Promise((_, reject) => setTimeout(() => reject(new Error("network")), 20));
});
const c6 = v1.createFeedV1({ fetch: fetch6, storage: memStorage(), setTimeout: timers6.setTimeout, clearTimeout: timers6.clearTimeout, now: () => nowMs, pollMs: 5000, initialDelayMs: 0, alwaysVisible: true, alwaysOnline: true, timeoutMs: 200 });
await c6.boot();
await timers6.runNext();
const before6 = c6.getState().revision;
await timers6.runNext();
await new Promise((r) => setTimeout(r, 80));
check("network failure keeps healthy state", before6 === 1 && c6.getState().revision === 1 && c6.getState().items.length === 1);

/* ---- 7. pull-to-refresh discovery page (fetchMore) ---- */
const fetchM = makeFetch((url) => {
  if (url.includes("before=45")) return { body: { schema: 1, revision: 5, generated_at: iso(1790000000000), checked_at: iso(1790000000000), stale: false, channel: "recommend", items: [item(11)], next_before: null } };
  if (url.includes("more=1")) return { body: { schema: 1, revision: 5, generated_at: iso(1790000000000), checked_at: iso(1790000000000), stale: false, channel: "recommend", items: [item(10), item(11)], next_before: 45 } };
  return { body: snap(5, [item(1)]) };
});
const cM = v1.createFeedV1({ fetch: fetchM, storage: null, alwaysVisible: true, alwaysOnline: true });
const m1 = await cM.fetchMore({ channel: "recommend", limit: 7, timeoutMs: 1000 });
check("fetchMore asks discovery page with channel/limit", m1.ok && fetchM.calls[0].url === "/api/feed/v1?more=1&channel=recommend&limit=7", fetchM.calls[0]?.url);
check("fetchMore returns items + next cursor", m1.items.length === 2 && m1.items[0].id === 10 && m1.next_before === 45, JSON.stringify(m1));
const m2 = await cM.fetchMore({ channel: "recommend", limit: 7, before: 45, timeoutMs: 1000 });
check("fetchMore passes before cursor", m2.ok && fetchM.calls[1].url.includes("before=45") && m2.items.length === 1 && m2.next_before === null, fetchM.calls[1]?.url);
const fetchBad = makeFetch(() => ({ body: { schema: 1, revision: 2, items: [{ id: "x", full_name: "bad" }] }, status: 200 }));
const cBad = v1.createFeedV1({ fetch: fetchBad, storage: null, alwaysVisible: true, alwaysOnline: true });
const mBad = await cBad.fetchMore({ channel: "recommend", limit: 3, timeoutMs: 1000 });
check("fetchMore drops invalid items", mBad.ok && mBad.items.length === 0, JSON.stringify(mBad));
const fetch429 = makeFetch(() => ({ body: { error: "rate" }, status: 429 }));
const c429 = v1.createFeedV1({ fetch: fetch429, storage: null, alwaysVisible: true, alwaysOnline: true });
const m429 = await c429.fetchMore({ channel: "recommend", limit: 3, timeoutMs: 1000 });
check("fetchMore reports rate limit without throwing", m429.ok === false && m429.error === "rate_limited" && Array.isArray(m429.items), JSON.stringify(m429));

console.log((fail ? "feed-v1-client: " + fail + " FAIL, " : "feed-v1-client: ") + pass + " PASS");
process.exit(fail ? 1 : 0);

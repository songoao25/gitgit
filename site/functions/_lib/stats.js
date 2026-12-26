/* Anonymous aggregate counters only: event name + count, nothing
   else. No user id, login, repo, IP, UA or timestamp per person is
   stored by us; Cloudflare Analytics Engine aggregates by event.
   Binding AE (dataset gitgit_events) declared in site/wrangler.toml.
   Free tier write quota is far above gitgit traffic; no KV writes.

   v182 anti-brush dedupe: countEventOnce writes at most once per
   (event, key, UTC day). The key (visitor IP for visits, uid+repo
   for star/fork, uid for login) is HMAC-SHA256'd with server secret
   material before it touches the edge Cache API, so the cache only
   ever holds an opaque hash that expires within a day — the raw
   IP/uid/repo is never stored. Same-origin proof alone (v160) did
   not stop a curl loop with a forged Origin header from inflating
   visits and burning AE writes; now a loop from one IP counts once
   a day per colo. Parallel races may double-count once; sequential
   brushing cannot.

   v183: stats never block the main action and fail CLOSED. The
   dedupe work is handed to ctx.waitUntil when the caller passes
   ctx (login redirect / star / fork / visit beacon all return
   immediately), is bounded by a 1.5s timeout, and any failure —
   no secret material, no Cache API, no key, timeout, cache error —
   drops the event instead of counting it. The old fail-open
   fallback let a broken dedupe path be brushed without limit. */
import { envCacheKey } from "./session.js";

export function countEvent(env, event) {
  try {
    env.AE?.writeDataPoint({ indexes: [event], blobs: [event], doubles: [1] });
  } catch { /* stats must never break the action */ }
}

const statsInflight = new Map(); /* v185 parallel brush coalesce (per isolate) */
async function dedupeAndCount(env, event, key) {
  const slot = event + ":" + key;
  if (statsInflight.has(slot)) return statsInflight.get(slot);
  const work = dedupeInner(env, event, key).finally(() => statsInflight.delete(slot));
  statsInflight.set(slot, work);
  return work;
}
async function dedupeInner(env, event, key) {
  const material = env.SESSION_SECRET || env.GITHUB_CLIENT_SECRET || "";
  const cache = globalThis.caches?.default;
  if (typeof material !== "string" || material.length < 16 || !cache || !key) return;
  const day = new Date().toISOString().slice(0, 10);
  const enc = new TextEncoder();
  const hmacKey = await crypto.subtle.importKey(
    "raw", enc.encode(`gitgit-stats-dedupe:${material}`),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", hmacKey,
    enc.encode(`${event}:${day}:${key}`));
  const hex = [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  const cacheKey = new Request(
    envCacheKey(env, `/__stats-dedupe/${event}/${hex}`));
  if (await cache.match(cacheKey)) return; /* already counted today */
  await cache.put(cacheKey, new Response("1", {
    headers: { "Cache-Control": "public, max-age=86400" },
  }));
  countEvent(env, event);
}

export function countEventOnce(env, event, key, ctx) {
  const work = Promise.race([
    dedupeAndCount(env, event, key),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]).catch(() => { /* fail closed: drop, never count, never throw */ });
  if (ctx && typeof ctx.waitUntil === "function") {
    try { ctx.waitUntil(work); return work; } catch { /* fall through */ }
  }
  return work;
}

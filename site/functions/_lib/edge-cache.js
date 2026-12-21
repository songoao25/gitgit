/* Edge Cache API helpers — replaces KV for all short-lived caches.
   KV free plan allows only 1,000 writes/day; Cache API writes are free
   and unlimited. KV is now reserved for the low-frequency snapshot
   (Worker writes it 4x/day) and legacy sessions. */
const BASE = "https://gitgit-cache.internal/";

function cacheRequest(key) {
  return new Request(BASE + encodeURIComponent(key));
}

export async function edgeGet(key) {
  try {
    const res = await caches.default.match(cacheRequest(key));
    if (!res) return null;
    return await res.json();
  } catch { return null; }
}

export async function edgePut(key, value, ttlSeconds) {
  try {
    const res = new Response(JSON.stringify(value), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": `public, max-age=${ttlSeconds}`,
      },
    });
    await caches.default.put(cacheRequest(key), res);
  } catch { /* cache is best-effort */ }
}

export async function edgeDelete(key) {
  try { await caches.default.delete(cacheRequest(key)); } catch { /* ignore */ }
}

/* Snapshot read-through: KV read at most once per edge per 5 minutes. */
export async function getSnapshot(env) {
  const cached = await edgeGet("snapshot:v2");
  if (cached) return cached;
  if (!env.GITGIT_KV) return null;
  try {
    const raw = await env.GITGIT_KV.get("snapshot:v2");
    if (!raw) return null;
    const snap = JSON.parse(raw);
    await edgePut("snapshot:v2", snap, 300);
    return snap;
  } catch { return null; }
}

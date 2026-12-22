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
   brushing cannot. If dedupe infrastructure is unavailable the
   event still counts (stats are decoration, never break the action). */
export function countEvent(env, event) {
  try {
    env.AE?.writeDataPoint({ indexes: [event], blobs: [event], doubles: [1] });
  } catch { /* stats must never break the action */ }
}

export async function countEventOnce(env, event, key) {
  try {
    const material = env.SESSION_SECRET || env.GITHUB_CLIENT_SECRET || "";
    const cache = globalThis.caches?.default;
    if (!material || !cache || !key) { countEvent(env, event); return; }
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
      `https://gitgit.songsong.win/__stats-dedupe/${event}/${hex}`);
    if (await cache.match(cacheKey)) return; /* already counted today */
    await cache.put(cacheKey, new Response("1", {
      headers: { "Cache-Control": "public, max-age=86400" },
    }));
    countEvent(env, event);
  } catch { countEvent(env, event); }
}

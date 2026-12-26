/* gitgit-feed Worker: serves the same-origin /feed.json from KV.

   Why a Worker route and not a whole-site redeploy: site/feed.json is
   built every 15 minutes in GitHub Actions and committed to git, but
   the live copy only refreshed when the whole Cloudflare Pages site was
   redeployed (deploy-serial.py). When that manual deploy pauses, the
   production /feed.json sits on the old snapshot (issue #28 2026-12-26:
   7h25m stale while main was fresh). This Worker answers exactly the
   /feed.json path on gitgit.songsong.win, so the pool can publish
   independently of a full site deploy.

   Quota: this is NOT the retired v183 "gitgit-feed" worker (which built
   and enriched the pool inside the Worker, burning compute/subrequests).
   Here the heavy build/enrich stays in GitHub Actions (free); this
   Worker is a single KV read + respond, and the response's Cache-Control
   (max-age=300) lets Cloudflare serve repeats from edge cache without
   invoking the Worker at all. KV writes are 96/day (well under quota).

   Fallback: if KV is empty (before the first publish, or a publish
   gap), serve the git-committed pool from raw.githubusercontent.com —
   the same bytes the Pages static asset would have served — so enabling
   this route can never regress /feed.json to an error card. */
const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  // mirror site/_headers /feed.json: public pool, bounded freshness
  "cache-control": "public, max-age=300, stale-while-revalidate=86400, stale-if-error=86400",
  "access-control-allow-origin": "*",
  "vary": "Accept-Encoding",
};
const RAW_FEED =
  "https://raw.githubusercontent.com/songoao25/gitgit/main/site/feed.json";

export default {
  async fetch(_request, env) {
    const body = await env.FEED_KV.get("feed.json");
    if (body) {
      return new Response(body, {
        headers: { ...HEADERS, "x-feed-source": "kv" },
      });
    }
    const raw = await fetch(RAW_FEED, { cf: { cacheTtl: 300 } });
    if (raw.ok) {
      return new Response(raw.body, {
        headers: { ...HEADERS, "x-feed-source": "raw-fallback" },
      });
    }
    return new Response(
      JSON.stringify({ error: "feed unavailable", generated_at: null }),
      { status: 503, headers: { ...HEADERS, "x-feed-source": "error" } },
    );
  },
};

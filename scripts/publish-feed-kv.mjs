#!/usr/bin/env node
/* Publish site/feed.json to the gitgit-feed KV namespace. The
   same-origin /feed.json on gitgit.songsong.win is served by the
   gitgit-feed Worker from KV (key "feed.json"); this script PUTs the
   freshly built + quality-gated pool there so the live feed updates
   without a whole-site Pages redeploy.

   Called by .github/workflows/feed.yml AFTER "Validate pool quality"
   and the git commit succeed — a failed push must not publish (git
   stays the source of truth; KV is a mirror). Idempotent: the same
   validated bytes are PUT every run, so a run with an unchanged
   feed.json also re-heals a prior KV write that never landed.

   Usage:  node scripts/publish-feed-kv.mjs [feedPath]
   Env:    CF_API_TOKEN             (Workers KV Storage:Edit, account-scoped)
           CF_ACCOUNT_ID            (Cloudflare account id)
           CF_FEED_KV_NAMESPACE_ID  (KV namespace id from wrangler kv create)

   All three env vars unset = no production same-origin configured yet;
   the step is a no-op (exit 0) so the workflow keeps working before the
   maintainer creates the token/namespace and wires the secrets. */
import { readFile } from "node:fs/promises";

const feedPath = process.argv[2] || "site/feed.json";
const token = process.env.CF_API_TOKEN;
// Account id is not secret (already public in scripts/cf-quota-monitor.py);
// CF_ACCOUNT_ID overrides it for a different account.
const account = process.env.CF_ACCOUNT_ID || "e21f389344caa38ff8027ebd794865a0";
const namespace = process.env.CF_FEED_KV_NAMESPACE_ID;

if (!token || !account || !namespace) {
  console.log(
    "CF_API_TOKEN / CF_ACCOUNT_ID / CF_FEED_KV_NAMESPACE_ID unset; " +
      "same-origin KV publish not configured, skipping (no-op)",
  );
  process.exit(0);
}

const raw = await readFile(feedPath);
let feed;
try {
  feed = JSON.parse(raw.toString("utf8"));
} catch (e) {
  console.error("feed publish: invalid JSON", e.message);
  process.exit(1);
}
const gen = Date.parse(feed.generated_at || "");
if (!Number.isFinite(gen)) {
  console.error("feed publish: missing generated_at");
  process.exit(1);
}
if (!Array.isArray(feed.items) || feed.items.length < 50) {
  console.error(`feed publish: items missing/tiny (${feed.items?.length ?? 0})`);
  process.exit(1);
}

const url =
  `https://api.cloudflare.com/client/v4/accounts/${account}/` +
  `storage/kv/namespaces/${namespace}/values/feed.json`;
const res = await fetch(url, {
  method: "PUT",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  },
  body: raw,
});
if (!res.ok) {
  const text = await res.text();
  console.error(`feed publish: KV PUT ${res.status}: ${text.slice(0, 300)}`);
  process.exit(1);
}
console.log(
  `feed published to KV: ${feed.items.length} items, ` +
    `generated_at ${feed.generated_at}`,
);

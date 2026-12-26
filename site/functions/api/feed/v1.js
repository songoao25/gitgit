/* GET /api/feed/v1 — public incremental feed (schema=1).
   First read returns a snapshot; ?since=<revision> returns the
   delta from that revision when the base is still known, else a
   full snapshot to re-base on. The upstream is the same pair of
   fixed anonymous searches as /api/fresh (normalization and the
   sensitive filter are shared, never duplicated); concurrent
   readers coalesce into one build per isolate. Storage: a bound
   FEED_KV namespace when present, otherwise per-isolate memory —
   memory is NOT cross-instance consistent and must not be
   described as such. Personal /api/live-feed and writes stay on
   their own routes and never enter this public cache. */
import { json, strictQuery, privateGetAllowed, chargeIp,
  rateLimitedResponse } from "../../_lib/session.js";
import { createFeedV1, memoryFeedV1Store, kvFeedV1Store }
  from "../../_lib/feed-v1.js";
import { buildFresh } from "../fresh.js";

const memory = memoryFeedV1Store();
let feed = null;
let feedKv = undefined; /* identity of the bound namespace, if any */

function feedFor(env) {
  const kv = env?.FEED_KV || null;
  if (!feed || feedKv !== kv) {
    feedKv = kv;
    feed = createFeedV1({ build: buildFresh,
      ...(kv ? kvFeedV1Store(kv) : memory) });
  }
  return feed;
}

export async function onRequestGet({ request, env }) {
  if (!privateGetAllowed(request))
    return json({ error: "cross-origin" }, 403);
  const q = strictQuery(request, { since: "plain" });
  if (!q) return json({ error: "bad param" }, 400);
  let since = null;
  if (q.has("since")) {
    if (!/^(0|[1-9]\d*)$/.test(q.get("since")))
      return json({ error: "bad since" }, 400);
    since = Number(q.get("since"));
    if (!Number.isSafeInteger(since))
      return json({ error: "bad since" }, 400);
  }
  const retry = chargeIp(request, "light", 1);
  if (retry !== null) return rateLimitedResponse(retry);
  const got = await feedFor(env).current();
  if (!got) {
    /* no healthy snapshot and upstream down: explicit, uncacheable */
    return json({ schema: 1, error: "feed-unavailable", stale: true },
      503, [["Cache-Control", "no-store"]]);
  }
  const body = feedFor(env).view(got.state, since);
  return json(body, 200, [["Cache-Control", got.fresh
    ? "public, max-age=60, s-maxage=180, stale-while-revalidate=180"
    : "public, max-age=0, s-maxage=60"]]);
}

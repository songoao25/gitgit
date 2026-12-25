#!/usr/bin/env node
/* v198 pool checker aligned with build: hard schema invariants
   (validatePool) always block; quality gates are publishDecision
   relative to prev — the old absolute floors repealed build's
   stale-escape anti-freeze design and froze the pool hourly,
   while the item schema the app rejects the WHOLE pool for went
   unchecked. Usage: check-feed-pool.mjs [candidate] [prev]
   feed.yml passes the pre-build pool as prev; guards (committed
   pool, no prev) enforces schema + absolute quality floor and
   prints quality warnings. A prev snapshot that is missing or
   damaged degrades to that same no-prev candidate review with a
   loud warning — it must never fail the gate by itself, or one
   corrupt snapshot freezes every refresh behind it. The prev
   baseline is the CLEANED pool (parsePrevPool/cleanPrevPool),
   the same caliber build's publishDecision sees, never raw.
   Age is not checked: freshness is patrol/Muse cron's job. */
import { readFile } from "node:fs/promises";
import { validatePool, publishDecision, parsePrevPool } from "./feed-logic.mjs";

const candPath = process.argv[2] || new URL("../site/feed.json", import.meta.url);
const prevPath = process.argv[3] || null;
const raw = await readFile(candPath, "utf8");
let feed;
try { feed = JSON.parse(raw); } catch (e) {
  console.error("feed pool: invalid JSON", e.message); process.exit(1);
}
const bytes = new TextEncoder().encode(raw).length; /* v198 bytes, not UTF-16 units */
const { fail, warn, stats } = validatePool(feed, { bytes });
let prev = null, prevAge = Infinity;
if (prevPath) {
  let prevRaw = null, readErr = null;
  try { prevRaw = await readFile(prevPath, "utf8"); }
  catch (e) { readErr = e; }
  const resolved = parsePrevPool(prevRaw);
  if (resolved.prev) {
    prev = resolved.prev;
    prevAge = resolved.prevAgeMs;
    if (resolved.cleaned.quarantined)
      warn.push(`prev cleaned: ${resolved.cleaned.quarantined}/` +
        `${resolved.cleaned.rawCount} quarantined before comparison` +
        `${resolved.cleaned.untrusted ? " (prev untrusted, stale-escape)" : ""}`);
  } else {
    warn.push(`prev unreadable (${readErr ? readErr.message : resolved.reason}); ` +
      "degrading to no-prev candidate review (schema + absolute floor)");
  }
}
if (prev) {
  /* cleaned prev + build's prevAge correction (future stamp and
     untrusted prev age into stale-escape, inside parsePrevPool);
     candidate==prev still runs absolute gates, never skipped */
  const decision = publishDecision(feed, prev, prevAge);
  fail.push(...decision.block);
  warn.push(...decision.warn);
} else {
  /* no usable prev (guards on committed pool, or degraded
     snapshot): relative gates are advisory, but the absolute
     quality floor still blocks a zero-enrich collapse */
  const d = publishDecision(feed, { items: [] }, Infinity);
  fail.push(...d.block);
  warn.push(...d.warn.filter((w) => !w.includes("best-effort")));
}
for (const w of warn) console.log("WARNING", w);
if (fail.length) {
  console.error(`feed pool quality FAIL (${fail.length}):`);
  for (const f of fail.slice(0, 30)) console.error(" -", f);
  process.exit(1);
}
console.log(`feed pool quality OK: ${feed.items.length} items, enriched ${stats.enriched}, ` +
  `media ${stats.media}, no-id ${stats.noId}, ${bytes}B, channels ` +
  [...stats.chan.entries()].filter(([c]) =>
    ["today", "new", "ai", "selfhosted", "tools", "fun", "python", "typescript", "rust", "go"].includes(c))
    .map(([c, n]) => `${c}=${n}`).join(" "));

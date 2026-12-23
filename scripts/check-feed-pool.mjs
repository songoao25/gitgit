#!/usr/bin/env node
/* v198 pool checker aligned with build: hard schema invariants
   (validatePool) always block; quality gates are publishDecision
   relative to prev — the old absolute floors repealed build's
   stale-escape anti-freeze design and froze the pool hourly,
   while the item schema the app rejects the whole pool for went
   unchecked. Usage: check-feed-pool.mjs [candidate] [prev]
   feed.yml passes the pre-build pool as prev; guards (committed
   pool, no prev) enforces schema and prints quality warnings.
   Age is not checked: freshness is patrol/Muse cron's job. */
import { readFile } from "node:fs/promises";
import { validatePool, publishDecision } from "./feed-logic.mjs";

const candPath = process.argv[2] || new URL("../site/feed.json", import.meta.url);
const prevPath = process.argv[3] || null;
const raw = await readFile(candPath, "utf8");
let feed;
try { feed = JSON.parse(raw); } catch (e) {
  console.error("feed pool: invalid JSON", e.message); process.exit(1);
}
const bytes = new TextEncoder().encode(raw).length; /* v198 bytes, not UTF-16 units */
const { fail, warn, stats } = validatePool(feed, { bytes });
let prev = null;
if (prevPath) {
  /* v204 prev snapshot given but unreadable = fail, not advisory */
  try { prev = JSON.parse(await readFile(prevPath, "utf8")); }
  catch (e) { console.error("feed pool: prev unreadable", e.message); process.exit(1); }
}
if (prev && Array.isArray(prev.items) && prev.items.length) {
  /* v204 same prevAge correction as build (future stamp = stale);
     candidate==prev still runs absolute gates, never skipped */
  let prevAge = Date.now() - (Date.parse(prev.generated_at || "") || 0);
  if (prevAge < 0) prevAge = 24 * 3600000 + 1;
  const decision = publishDecision(feed, prev, prevAge);
  fail.push(...decision.block);
  warn.push(...decision.warn);
} else {
  /* no prev (guards on committed pool): quality is advisory */
  const d = publishDecision(feed, { items: [] }, Infinity);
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

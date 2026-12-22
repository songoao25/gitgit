#!/usr/bin/env node
/* v193 pool CI quality gate.
   build-feed has publish gates, but nothing in CI ever READ the
   committed pool: a degraded/poisoned feed.json (duplicate names,
   starved channels, lost state fields, id collisions) could land
   green and serve for an hour. This checker asserts the invariants
   the rest of the system assumes, on the candidate pool in feed.yml
   (before commit) and on the committed pool in guards.yml.
   Age is NOT checked here: guards runs on old pushes too; freshness
   is patrol/Muse cron's job. */
import { readFile } from "node:fs/promises";

const path = process.argv[2] || new URL("../site/feed.json", import.meta.url);
const raw = await readFile(path, "utf8");
const fail = [];
let feed;
try { feed = JSON.parse(raw); } catch (e) { console.error("feed pool: invalid JSON", e.message); process.exit(1); }
if (!feed || typeof feed !== "object" || Array.isArray(feed)) fail.push("feed is not an object");
const items = Array.isArray(feed?.items) ? feed.items : [];
if (!items.length) fail.push("items missing/empty");
if (feed.count !== items.length) fail.push(`count ${feed.count} != items ${items.length}`);
if (items.length < 300 || items.length > 420) fail.push(`pool size ${items.length} outside 300..420`);
const gen = Date.parse(feed.generated_at || "");
if (!gen) fail.push("generated_at unparseable");
else if (gen - Date.now() > 5 * 60000) fail.push("generated_at in the future");
if (!Array.isArray(feed.errors)) fail.push("errors not an array");
if (raw.length > 900000) fail.push(`pool ${raw.length}B over hard budget 900000B`);

const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9._-]{1,100}$/;
const names = new Set(), ids = new Set();
let enriched = 0, media = 0, noId = 0;
const chan = new Map();
for (const it of items) {
  if (!it || typeof it !== "object") { fail.push("non-object item"); continue; }
  if (!NAME.test(it.full_name || "") || /\.\./.test(it.full_name))
    fail.push(`bad full_name ${it.full_name}`);
  const key = (it.full_name || "").toLowerCase();
  if (names.has(key)) fail.push(`duplicate full_name ${it.full_name}`);
  names.add(key);
  if (it.id == null) noId++;
  else if (!Number.isInteger(it.id) || it.id <= 0) fail.push(`bad id ${it.full_name}:${it.id}`);
  else if (ids.has(it.id)) fail.push(`duplicate id ${it.id} (${it.full_name})`);
  else ids.add(it.id);
  if (it.archived || it.disabled || it.private || it.fork)
    fail.push(`dead-state item in pool ${it.full_name}`);
  if (!it.last_seen) fail.push(`missing last_seen state ${it.full_name}`);
  if (it.summary || (it.media_list || []).length) enriched++;
  if ((it.media_list || []).length) media++;
  for (const c of it.channels || []) chan.set(c, (chan.get(c) || 0) + 1);
}
/* Channel floors = half the build quotas (build warns below quota;
   CI fails below half — query rot must not ship silently). */
const FLOOR = { today: 20, new: 15, ai: 20, selfhosted: 12, tools: 12,
  fun: 10, python: 10, typescript: 10, rust: 7, go: 7 };
for (const [c, floor] of Object.entries(FLOOR))
  if ((chan.get(c) || 0) < floor) fail.push(`channel ${c} ${chan.get(c) || 0} < floor ${floor}`);
if (items.length && enriched / items.length < 0.7)
  fail.push(`enriched ratio ${(enriched / items.length).toFixed(2)} < 0.70`);
if (items.length && media / items.length < 0.35)
  fail.push(`media ratio ${(media / items.length).toFixed(2)} < 0.35`);
/* no-id stock is the identity blind spot (v193): tolerate legacy
   residue, fail if it grows — new search items always carry id. */
if (noId > 40) fail.push(`no-id items ${noId} > 40 (identity blind spot growing)`);

if (fail.length) {
  console.error(`feed pool quality FAIL (${fail.length}):`);
  for (const f of fail.slice(0, 30)) console.error(" -", f);
  process.exit(1);
}
console.log(`feed pool quality OK: ${items.length} items, enriched ${enriched}, ` +
  `media ${media}, no-id ${noId}, channels ` +
  Object.keys(FLOOR).map((c) => `${c}=${chan.get(c) || 0}`).join(" "));

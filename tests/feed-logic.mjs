/* v196 pool logic behavior tests: merge/select/probe/enrich/slim
   decisions were substring-guarded only; a logic regression could
   ship green. Run: node tests/feed-logic.mjs (also in guards CI). */
import assert from "node:assert/strict";
import { DAY, nameKey, dedupeByName, applyChannels, mergeFresh,
  slimPool, trimToBudget, selectPool, probeCandidates,
  probeStopStatus, enrichCandidates, validatePool, publishDecision }
  from "../scripts/feed-logic.mjs";

const now = Date.parse("2026-12-23T00:00:00Z");
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("PASS", name); };

ok("nameKey lower dedupe keeps richer record", () => {
  assert.equal(nameKey("Foo/Bar"), "foo/bar");
  const bare = { full_name: "foo/bar", last_seen: now };
  const rich = { full_name: "Foo/Bar", id: 7, summary: "s",
    enriched_at: "2026-12-20T00:00:00Z", last_seen: now - DAY,
    _candidate_channels: ["fun"] };
  const byName = dedupeByName([bare, rich]);
  assert.equal(byName.size, 1);
  assert.equal(byName.get("foo/bar").summary, "s");
  assert.deepEqual(byName.get("foo/bar")._candidate_channels, ["fun"]);
});

ok("mergeFresh case-only rename preserves enrich + candidate union", () => {
  const old = { full_name: "Foo/Bar", id: 7, created_at: "2020-01-01T00:00:00Z",
    summary: "keep", enriched_at: "2026-12-20T00:00:00Z",
    _candidate_channels: ["fun"] };
  const fresh = { full_name: "foo/bar", id: 7, created_at: "2020-01-01T00:00:00Z",
    topics: ["game"], stars: 10 };
  mergeFresh(old, fresh, "ai");
  assert.equal(old.full_name, "foo/bar");
  assert.equal(old.summary, "keep");
  assert.deepEqual(old._candidate_channels.sort(), ["ai", "fun"]);
});

ok("mergeFresh identity mismatch strips enrich", () => {
  const old = { full_name: "a/b", id: null, created_at: "2019-01-01T00:00:00Z",
    summary: "stranger", media_list: [{ u: "x" }] };
  mergeFresh(old, { full_name: "a/b", id: 9,
    created_at: "2025-01-01T00:00:00Z", topics: [] }, "new");
  assert.equal(old.summary, undefined);
  assert.equal(old.id, 9);
});

ok("candidate channel metadata survives recompute, stripped on slim", () => {
  const it = { full_name: "a/b", topics: [], language: null,
    _candidate_channels: ["fun"], enriched_at: "2026-12-20T00:00:00Z",
    last_seen: now, summary: "s" };
  applyChannels(it, () => ["recommend"]);
  assert.deepEqual(it.channels.sort(), ["fun", "recommend"]);
  slimPool([it]);
  assert.equal(it._candidate_channels, undefined);
  assert.ok(it.channels.includes("fun"));
  assert.ok(it.enriched_at && it.last_seen); /* state fields kept */
});

ok("selectPool candidate lane fills quota, unseen expiry applies", () => {
  const mk = (i, extra = {}) => ({ full_name: `o/r${i}`, stars: 1000 - i,
    last_seen: now, topics: [], ...extra });
  const items = Array.from({ length: 430 }, (_, i) => mk(i));
  items[429]._candidate_channels = ["fun"]; /* lowest score, fun lane */
  items.push(mk(999, { last_seen: now - 15 * DAY })); /* expired stock */
  const picked = selectPool(items, now, {
    scoreRepo: (it) => it.stars, channelTags: () => ["recommend"] });
  assert.equal(picked.length, 420);
  assert.ok(picked.some((it) => it.full_name === "o/r429"));
  assert.ok(picked.find((it) => it.full_name === "o/r429").channels.includes("fun"));
  assert.ok(!picked.some((it) => it.full_name === "o/r999"));
});

ok("probeCandidates: unseen only, no-id first, 3d gate, budget", () => {
  const seen = { full_name: "a/seen", id: 1, last_seen: now };
  const freshVerified = { full_name: "a/fresh", id: 2, last_seen: now - DAY,
    verified_at: new Date(now - DAY).toISOString() };
  const noId = { full_name: "a/noid", id: null, last_seen: now - DAY,
    verified_at: new Date(now - DAY).toISOString() };
  const old = { full_name: "a/old", id: 3, last_seen: now - 2 * DAY };
  const probe = probeCandidates([seen, freshVerified, old, noId], now, 80);
  assert.deepEqual(probe.map((i) => i.full_name), ["a/noid", "a/old"]);
  assert.equal(probeCandidates([old, noId], now, 1).length, 1);
});

ok("probeStopStatus: 403/429 stop, others do not", () => {
  assert.ok(probeStopStatus(403) && probeStopStatus(429));
  assert.ok(!probeStopStatus(404) && !probeStopStatus(500) && !probeStopStatus(200));
});

ok("enrichCandidates: stale first, zh-only capped at 60", () => {
  const stale = { full_name: "a/stale", enriched_at: null };
  const zhDue = Array.from({ length: 100 }, (_, i) => ({
    full_name: `a/zh${i}`, enriched_at: new Date(now - DAY).toISOString() }));
  const { candidates, zhOnlySet } = enrichCandidates([stale, ...zhDue], now, 360);
  assert.equal(candidates[0].full_name, "a/stale");
  assert.equal(zhOnlySet.size, 60);
  assert.equal(candidates.length, 61);
  assert.equal(enrichCandidates([stale, ...zhDue], now, 10).candidates.length, 10);
});

ok("trimToBudget sheds summary, never state fields", () => {
  const feed = { items: [{ full_name: "a/b", summary: "x".repeat(500),
    enriched_at: "2026-12-20T00:00:00Z", last_seen: now,
    media_list: [{ u: "1" }, { u: "2" }, { u: "3" }, { u: "4" }] }] };
  const { bytes } = trimToBudget(feed, 300);
  assert.ok(bytes <= 300 || feed.items[0].summary.length <= 180);
  assert.ok(feed.items[0].enriched_at && feed.items[0].last_seen);
});

ok("v198 validatePool rejects app-poison schema", () => {
  const base = { generated_at: new Date(now).toISOString(), errors: [],
    count: 60, items: Array.from({ length: 60 }, (_, i) => ({
      full_name: `o/r${i}`, owner: "o", name: `r${i}`, id: i + 1,
      stars: 1, forks: 0, topics: [], channels: ["ai"],
      media_list: [], last_seen: now })) };
  assert.equal(validatePool(base, { now }).fail.length, 0);
  const poison = structuredClone(base);
  poison.items[0].owner = "evil"; poison.items[1].stars = "many";
  poison.items[2].channels = "ai";
  poison.items[3].media_list = [{ t: "evil", u: "javascript:x" }];
  poison.items[4].topics = "ai"; poison.enriched_count = 999;
  poison.items[5].enriched_at = "garbage"; poison.items[6].last_seen = "yes";
  assert.ok(validatePool(poison, { now }).fail.length >= 7);
  assert.ok(validatePool(base, { now, bytes: 1000000 }).fail.length >= 1);
});

ok("v198 publishDecision stale-escape warns, fresh worse blocks", () => {
  const mk = (n, enriched) => ({ items: Array.from({ length: n }, (_, i) => ({
    full_name: `o/r${i}`, channels: ["ai"],
    summary: i < enriched ? "s" : null, media_list: [] })) });
  const prev = mk(420, 400);
  const degraded = mk(150, 90); /* enriched .6, rust=0 */
  const stale = publishDecision(degraded, prev, 7 * 3600000);
  assert.equal(stale.block.length, 0); assert.ok(stale.warn.length);
  const fresh = publishDecision(degraded, prev, 3600000);
  assert.ok(fresh.block.length >= 1);
  const notWorse = publishDecision(mk(420, 250), mk(420, 240), 3600000);
  assert.equal(notWorse.block.length, 0);
});

ok("v198 invalid stamps fail open in enrichCandidates", () => {
  const it = { full_name: "a/b", enriched_at: "garbage",
    zh_checked_at: "garbage", summary_zh: "x" };
  const { candidates } = enrichCandidates([it], now, 10);
  assert.equal(candidates.length, 1);
});

console.log(`feed-logic: ${n} PASS`);

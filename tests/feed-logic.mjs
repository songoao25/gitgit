/* v196 pool logic behavior tests: merge/select/probe/enrich/slim
   decisions were substring-guarded only; a logic regression could
   ship green. Run: node tests/feed-logic.mjs (also in guards CI). */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DAY, nameKey, dedupeByName, applyChannels, mergeFresh,
  slimPool, trimToBudget, selectPool, probeCandidates,
  probeStopStatus, enrichCandidates, validatePool, publishDecision,
  sanitizePrevItems, recountFeed, quarantineCandidateItems,
  cleanPrevPool, parsePrevPool, checkpointFeed, POOL_TOP_FIELDS }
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
  /* v218 realistic composition: composition gate would (rightly)
     block an all-ai, no-new/fun, no-zh synthetic pool */
  const LANES = ["ai", "today", "tools", "new", "fun", "selfhosted"];
  const mk = (n, enriched) => ({ items: Array.from({ length: n }, (_, i) => ({
    full_name: `o/r${i}`, channels: [LANES[i % LANES.length]], stars: 1000 + i,
    summary: i < enriched ? "s" : null,
    summary_zh: i % 3 === 0 ? "中文摘要" : null,
    media_list: i < enriched ? [{ t: "img", u: "https://x/y.png" }] : [] })) });
  const prev = mk(420, 400);
  const degraded = mk(150, 90); /* enriched .6, rust=0 */
  const stale = publishDecision(mk(250, 150), prev, 7 * 3600000);
  assert.equal(stale.block.length, 0); assert.ok(stale.warn.length);
  /* v211 stale prev healthy items: 420->150 collapse still blocks */
  assert.ok(publishDecision(degraded, prev, 7 * 3600000).block.length >= 1);
  const fresh = publishDecision(degraded, prev, 3600000);
  assert.ok(fresh.block.length >= 1);
  const notWorse = publishDecision(mk(420, 250), mk(420, 240), 3600000);
  assert.equal(notWorse.block.length, 0);
  /* v202 hard floor: ratcheted-to-death pool blocks even when
     prev was equally bad (relative gate alone never fired) */
  const dead = publishDecision(mk(420, 60), mk(420, 70), 3600000);
  assert.ok(dead.block.some((b) => b.includes("hard floor")));
});

ok("v198 invalid stamps fail open in enrichCandidates", () => {
  const it = { full_name: "a/b", enriched_at: "garbage",
    zh_checked_at: "garbage", summary_zh: "x" };
  const { candidates } = enrichCandidates([it], now, 10);
  assert.equal(candidates.length, 1);
});


ok("v200 trim recounts all counters", () => {
  const items = Array.from({length: 300}, (_, i) => ({
    full_name: `o${i}/r${i}`, owner: `o${i}`, name: `r${i}`, stars: 100,
    forks: 1, hook: "x".repeat(400), install: "y".repeat(400),
    summary: "z".repeat(400), enriched_at: "2026-12-20T00:00:00Z",
    media: "https://cdn.example.com/a.png",
    media_list: [{ u: "https://cdn.example.com/a.png", k: "shot" }],
    channels: ["ai"], last_seen: now }));
  const feed = { generated_at: new Date(now).toISOString(), items,
    count: 999, enriched_count: 999, with_media: 999, with_demo: 999 };
  const out = trimToBudget(feed, 900000);
  assert.ok(out.bytes <= 900000, "fat hook/install reaches hard line");
  assert.equal(feed.count, feed.items.length);
  assert.equal(feed.enriched_count, feed.items.length);
  assert.equal(feed.with_media, feed.items.length);
});
ok("v200 validatePool schema + URL contract", () => {
  const base = () => ({ generated_at: new Date(now).toISOString(),
    schema_version: 1, errors: [], count: 60,
    items: Array.from({ length: 60 }, (_, i) => ({
      full_name: `o${i}/r${i}`, owner: `o${i}`, name: `r${i}`,
      stars: 1, forks: 0, channels: ["ai"], last_seen: now })) });
  assert.deepEqual(validatePool(base(), { now }).fail, []);
  const badSchema = base(); badSchema.schema_version = 99;
  assert.ok(validatePool(badSchema, { now }).fail.length);
  const badHome = base(); badHome.items[0].homepage = "javascript:alert(1)";
  assert.ok(validatePool(badHome, { now }).fail.length);
  const badMedia = base(); badMedia.items[0].media = "https://127.0.0.1/x.png";
  assert.ok(validatePool(badMedia, { now }).fail.length);
  const legacy = base(); delete legacy.schema_version;
  const lv = validatePool(legacy, { now });
  assert.ok(!lv.fail.length && lv.warn.some((w) => w.includes("schema_version")));
});
ok("v200 sanitizePrevItems quarantines poison", () => {
  const { items, quarantined } = sanitizePrevItems([
    { full_name: "a/b", stars: 10, forks: 1, last_seen: now + 10 * DAY,
      channels: "ai", media_list: "nope", homepage: "javascript:x" },
    { full_name: "c/d", stars: "lots", forks: 1 },
    { full_name: "e/f", id: 5, stars: 1, forks: 0 },
    { full_name: "g/h", id: 5, stars: 1, forks: 0 },
  ], now);
  assert.equal(items.length, 2);
  assert.ok(quarantined >= 2);
  const ab = items.find((x) => x.full_name === "a/b");
  assert.equal(ab.last_seen, undefined);
  assert.equal(ab.channels, undefined);
  assert.equal(ab.homepage, undefined);
});
ok("v200 recountFeed single counter", () => {
  const feed = { items: [
    { enriched_at: "x", media: "https://cdn.example.com/a.png",
      media_list: [{ k: "demo", u: "https://cdn.example.com/v.mp4" }] },
    {} ] };
  recountFeed(feed);
  assert.deepEqual([feed.count, feed.enriched_count, feed.with_media, feed.with_demo],
    [2, 1, 1, 1]);
});

ok("v203 validatePool strong schema", () => {
  const base = () => ({ generated_at: new Date(now).toISOString(),
    schema_version: 1, build_kind: "full", errors: [], count: 60,
    items: Array.from({ length: 60 }, (_, i) => ({
      full_name: `o${i}/r${i}`, owner: `o${i}`, name: `r${i}`,
      stars: 1, forks: 0, channels: ["ai"], last_seen: now })) });
  assert.deepEqual(validatePool(base(), { now }).fail, []);
  const unknown = base(); unknown.items[0].evil = 1;
  assert.ok(validatePool(unknown, { now }).fail.some((f) => f.includes("unknown item")));
  const dupChan = base(); dupChan.items[0].channels = ["ai", "ai"];
  assert.ok(validatePool(dupChan, { now }).fail.length);
  const floatStars = base(); floatStars.items[0].stars = 1.5;
  assert.ok(validatePool(floatStars, { now }).fail.length);
  const fatHook = base(); fatHook.items[0].hook = "x".repeat(301);
  assert.ok(validatePool(fatHook, { now }).fail.length);
  const badKind = base(); badKind.build_kind = "weird";
  assert.ok(validatePool(badKind, { now }).fail.length);
  const { items } = sanitizePrevItems([
    { full_name: "a/b", stars: 3.7, forks: 1, evil: 1,
      channels: ["AI", "ai", "fun"], hook: "x".repeat(400) }], now);
  assert.equal(items[0].evil, undefined);
  assert.equal(items[0].stars, 3);
  assert.deepEqual(items[0].channels, ["ai", "fun"]);
  assert.equal(items[0].hook.length, 300);
});

ok("v205 quarantine drops poison item, pool survives", () => {
  const feed = { generated_at: new Date(now).toISOString(),
    schema_version: 1, build_kind: "full", errors: [], count: 60,
    items: Array.from({ length: 60 }, (_, i) => ({
      full_name: `o${i}/r${i}`, owner: `o${i}`, name: `r${i}`,
      stars: 1, forks: 0, channels: ["ai"], last_seen: now })) };
  feed.items[3].homepage = "javascript:alert(1)";
  feed.items[7].evil = 1;
  const dropped = quarantineCandidateItems(feed, { now });
  assert.deepEqual(dropped.sort(), ["o3/r3", "o7/r7"]);
  assert.equal(feed.items.length, 58);
  assert.deepEqual(validatePool(feed, { now }).fail, []);
});

/* ---- pool audit batch: prev degrade / enrich-only stamp +
   checkpoint / small-pool floor / cleaned-prev caliber ---- */
const poolOf = (count, enriched, extra = {}) => ({
  generated_at: new Date(now).toISOString(), schema_version: 1,
  build_kind: "full", errors: [], count,
  enriched_count: enriched, with_media: enriched, with_demo: 0,
  items: Array.from({ length: count }, (_, i) => ({
    full_name: `o${i}/r${i}`, owner: `o${i}`, name: `r${i}`, id: i + 1,
    stars: 10, forks: 1, channels: ["today", "new", "ai", "fun"],
    last_seen: now,
    ...(i < enriched ? { summary: "s",
      media_list: [{ t: "img", u: "https://cdn.example.com/x.png" }] } : {}),
  })), ...extra });

ok("audit P1-1 enriched_only_at is a declared, validated top field", () => {
  assert.ok(POOL_TOP_FIELDS.has("enriched_only_at"));
  const feed = poolOf(60, 60, { build_kind: "enrich-only",
    enriched_only_at: new Date(now).toISOString() });
  assert.deepEqual(validatePool(feed, { now }).fail, []);
  const bad = poolOf(60, 60, { enriched_only_at: "garbage" });
  assert.ok(validatePool(bad, { now }).fail
    .some((f) => f.includes("enriched_only_at")));
  const unknown = poolOf(60, 60, { evil_top: 1 });
  assert.ok(validatePool(unknown, { now }).fail
    .some((f) => f.includes("unknown top field")));
});

ok("audit P1-2 floor blocks zero-enrich prev<200/candidate<100/no-prev", () => {
  const zero = (count) => poolOf(count, 0);
  /* prev 150, candidate 60, fresh: relative collapse alone was
     the only gate and stale-escape disarmed even that */
  assert.ok(publishDecision(zero(60), poolOf(150, 150), 3600000)
    .block.some((b) => b.includes("hard floor")));
  assert.ok(publishDecision(zero(60), poolOf(150, 150), 7 * 3600000)
    .block.some((b) => b.includes("hard floor")));
  /* prev 90, candidate 95: no collapse, prev under the worse gate */
  assert.ok(publishDecision(zero(95), poolOf(90, 90), 3600000)
    .block.some((b) => b.includes("hard floor")));
  /* no prev at all (first build / degraded checker review) */
  assert.ok(publishDecision(zero(60), { items: [] }, Infinity)
    .block.some((b) => b.includes("hard floor")));
  assert.ok(publishDecision(zero(420), { items: [] }, Infinity)
    .block.some((b) => b.includes("hard floor")));
  /* small but genuinely enriched stale pool still publishes */
  const bestEffort = publishDecision(poolOf(60, 45), poolOf(110, 110),
    7 * 3600000);
  assert.equal(bestEffort.block.length, 0);
  assert.ok(bestEffort.warn.length);
});

ok("audit P1-7 cleaned prev is one caliber (sanitize+dedupe+age)", () => {
  const prev = { generated_at: new Date(now + DAY).toISOString(), items: [
    { full_name: "Foo/Bar", owner: "evil", name: "x", id: 1, stars: 5,
      forks: 0, channels: ["AI", "ai", "ai"], summary: "s", last_seen: now },
    { full_name: "foo/bar", id: 2, stars: 5, forks: 0, last_seen: now },
    { full_name: "dead/repo", id: 3, stars: 5, forks: 0,
      archived: true, summary: "s", last_seen: now },
    { full_name: "bad/stars", id: 4, stars: "many", forks: 0, last_seen: now },
    ...Array.from({ length: 8 }, (_, i) => ({
      full_name: `o${i}/r${i}`, id: 10 + i, stars: 5, forks: 0,
      channels: ["ai"], summary: "s", last_seen: now })),
  ] };
  const cleaned = cleanPrevPool(prev, now);
  assert.equal(cleaned.items.length, 9); /* dup name + dead + bad stars out */
  const foo = cleaned.items.find((i) => i.full_name === "Foo/Bar");
  assert.deepEqual([foo.owner, foo.name, foo.channels],
    ["Foo", "Bar", ["ai"]]); /* dup channels no longer inflate lanes */
  assert.equal(cleaned.quarantined, 3);
  assert.equal(cleaned.prevAgeMs, 24 * 3600000 + 1); /* future stamp */
  const untrusted = cleanPrevPool({ generated_at: new Date(now).toISOString(),
    items: [...prev.items.slice(0, 4)] }, now);
  assert.ok(untrusted.untrusted);
  assert.ok(untrusted.prevAgeMs > 6 * 3600000); /* ages into stale-escape */
});

ok("audit P0-2 parsePrevPool degrades damaged/missing prev, never throws", () => {
  for (const raw of [null, "{corrupt", "[]", "{}", '{"items":[]}',
      '{"items":[{"full_name":"bad"}]}']) {
    const r = parsePrevPool(raw, now);
    assert.equal(r.prev, null, String(raw));
    assert.ok(r.reason, String(raw));
  }
  const good = parsePrevPool(JSON.stringify(poolOf(60, 60)), now);
  assert.equal(good.prev.items.length, 60);
  assert.equal(good.reason, null);
});

ok("audit P1-1 checkpointFeed dedupes, strips, validates before write", () => {
  const prev = { ...poolOf(60, 60), evil_top: "poison", errors: "nope" };
  const items = structuredClone(prev.items);
  items.push({ ...structuredClone(items[0]),
    full_name: items[0].full_name.toUpperCase(), summary: undefined });
  items[1].homepage = "javascript:alert(1)"; /* poison item */
  const snap = checkpointFeed(prev, items, now);
  assert.ok(snap.text, snap.fail.join("; "));
  const written = JSON.parse(snap.text);
  assert.equal(written.evil_top, undefined);
  assert.deepEqual(written.errors, []);
  assert.equal(written.build_kind, "enrich-only");
  assert.ok(written.enriched_only_at);
  assert.equal(written.count, written.items.length);
  assert.equal(new Set(written.items.map((i) =>
    i.full_name.toLowerCase())).size, written.items.length);
  assert.deepEqual(snap.dropped, ["o1/r1"]);
  assert.deepEqual(validatePool(written, { now }).fail, []);
  /* zero-enrich snapshot must not land */
  const dead = checkpointFeed(poolOf(60, 0), poolOf(60, 0).items, now);
  assert.equal(dead.text, null);
  assert.ok(dead.fail.some((f) => f.includes("hard floor")));
  /* pool-level invalid (too small) must not land either */
  const tiny = checkpointFeed(poolOf(10, 10), poolOf(10, 10).items, now);
  assert.equal(tiny.text, null);
  assert.ok(tiny.fail.length);
});

ok("audit P0-2 checker degrades corrupt/missing prev, floor still blocks", () => {
  const dir = mkdtempSync(join(tmpdir(), "gitgit-checker-"));
  const realNow = Date.now();
  const live = (count, enriched) => {
    const f = poolOf(count, enriched);
    f.generated_at = new Date(realNow).toISOString();
    for (const it of f.items) it.last_seen = realNow;
    return f;
  };
  const cand = join(dir, "cand.json");
  writeFileSync(cand, JSON.stringify(live(60, 60)));
  const corrupt = join(dir, "prev.json");
  writeFileSync(corrupt, "{not json");
  const checker = new URL("../scripts/check-feed-pool.mjs", import.meta.url).pathname;
  for (const prevArg of [corrupt, join(dir, "missing.json")]) {
    const r = spawnSync(process.execPath, [checker, cand, prevArg],
      { encoding: "utf8" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /WARNING prev unreadable/);
    assert.match(r.stdout, /degrading to no-prev/);
  }
  /* degraded review is not a free pass: zero-enrich still fails */
  writeFileSync(cand, JSON.stringify(live(60, 0)));
  const r = spawnSync(process.execPath, [checker, cand, corrupt],
    { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /WARNING prev unreadable/);
  assert.match(r.stderr, /hard floor/);
  /* healthy prev still compares relative to cleaned prev */
  writeFileSync(cand, JSON.stringify(live(60, 60)));
  writeFileSync(corrupt, JSON.stringify(live(60, 60)));
  const okRun = spawnSync(process.execPath, [checker, cand, corrupt],
    { encoding: "utf8" });
  assert.equal(okRun.status, 0, okRun.stdout + okRun.stderr);
  assert.doesNotMatch(okRun.stdout, /prev unreadable/);
});

ok("v218 composition gate: lane floors, share, median, zh", () => {
  const LANES = ["ai", "today", "tools", "new", "fun", "selfhosted"];
  const base = (mut) => {
    const items = Array.from({ length: 420 }, (_, i) => ({
      full_name: `o/r${i}`, channels: [LANES[i % 6]], stars: 5000,
      summary: "s", summary_zh: i % 3 === 0 ? "中文" : null,
      media_list: [{ t: "img", u: "https://x/y.png" }] }));
    if (mut) mut(items);
    return { items };
  };
  assert.equal(publishDecision(base(), base(), 3600000).block.length, 0);
  const noNew = publishDecision(
    base((its) => its.forEach((it) => {
      if (it.channels[0] === "new") it.channels = ["ai"]; })),
    base(), 7 * 3600000); /* hard floor beats stale-escape */
  assert.ok(noNew.block.some((b) => b.includes("new lane")));
  const noFun = publishDecision(
    base((its) => its.forEach((it) => {
      if (it.channels[0] === "fun") it.channels = ["ai"]; })),
    base(), 3600000);
  assert.ok(noFun.block.some((b) => b.includes("fun lane")));
  const mono = publishDecision(
    base((its) => its.forEach((it, i) => {
      if (i % 10 !== 0) it.channels = ["ai"]; })),
    base(), 3600000);
  assert.ok(mono.block.some((b) => b.includes("share")));
  const mega = publishDecision(
    base((its) => its.forEach((it) => { it.stars = 500000; })),
    base(), 3600000);
  assert.ok(mega.block.some((b) => b.includes("median stars")));
  const noZh = publishDecision(
    base((its) => its.forEach((it) => { it.summary_zh = null; })),
    base(), 3600000);
  assert.ok(noZh.block.some((b) => b.includes("zh coverage")));
});
ok("v219 quarantine drops sensitive-summary item, pool survives", () => {
  const feed = { generated_at: new Date(now).toISOString(),
    schema_version: 1, build_kind: "full", errors: [], count: 60,
    items: Array.from({ length: 60 }, (_, i) => ({
      full_name: `o${i}/r${i}`, owner: `o${i}`, name: `r${i}`,
      stars: 1, forks: 0, channels: ["ai"], last_seen: now })) };
  feed.items[5].summary = "\u4e2d\u56fd\u5171\u4ea7\u515a";
  const dropped = quarantineCandidateItems(feed, { now });
  assert.deepEqual(dropped, ["o5/r5"]);
  assert.deepEqual(validatePool(feed, { now }).fail, []);
});
console.log(`feed-logic: ${n} PASS`);


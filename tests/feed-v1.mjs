/* Feed v1 behavior tests: real core + real client decision,
   fake clock/upstream/storage. No network, no production. */
import { readFileSync } from "node:fs";
import { createFeedV1, memoryFeedV1Store }
  from "../site/functions/_lib/feed-v1.js";

let fails = 0;
const check = (label, cond) => {
  console.log(label, cond ? "OK" : "FAIL");
  if (!cond) { fails++; process.exitCode = 1; }
};
const item = (id, stars = 100) => ({ id, full_name: `o/r${id}`,
  stars, pushed_at: "2026-12-26T00:00:00Z", description: "d" });

let clock = Date.parse("2026-12-26T00:00:00Z");
const now = () => clock;
let builds = 0;
let upstream = [item(1), item(2)];
let upstreamFails = false;
const build = async () => {
  builds++;
  await new Promise((r) => setTimeout(r, 5));
  if (upstreamFails) return null;
  return { generated_at: new Date(clock).toISOString(),
    items: upstream };
};
const feed = createFeedV1({ build, ...memoryFeedV1Store(), now,
  ttlMs: 60000 });

/* 100 concurrent cold reads coalesce into one build
   (the old per-visitor path would build 100 times) */
const cold = await Promise.all(
  Array.from({ length: 100 }, () => feed.current()));
check("100 concurrent cold reads = 1 build", builds === 1);
check("cold snapshot revision 1",
  cold.every((c) => c.state.revision === 1 && c.fresh));
const snap = feed.view(cold[0].state, null);
check("snapshot shape", snap.schema === 1 && snap.base_revision === null &&
  snap.items.length === 2 && snap.removed_ids.length === 0 &&
  snap.stale === false && !!snap.generated_at && !!snap.checked_at);

/* within TTL: no rebuild */
await feed.current();
check("within TTL no rebuild", builds === 1);

/* same content after TTL: revision holds, checked_at moves */
clock += 61000;
const again = await feed.current();
check("identical content keeps revision",
  again.state.revision === 1 && builds === 2);
check("checked_at advanced, generated_at kept",
  again.state.checked_at > snap.checked_at &&
  again.state.generated_at === snap.generated_at);

/* content change: revision advances, delta from previous base */
upstream = [item(2, 101), item(3)];
clock += 61000;
const v2 = await feed.current();
check("changed content advances revision", v2.state.revision === 2);
const delta = feed.view(v2.state, 1);
check("delta base + added/changed only",
  delta.base_revision === 1 &&
  delta.items.map((i) => i.id).sort().join() === "2,3");
check("delta removed_ids carries dropped id",
  delta.removed_ids.join() === "id:1");
const noop = feed.view(v2.state, 2);
check("since=current is empty delta",
  noop.base_revision === 2 && noop.items.length === 0);
const rebase = feed.view(v2.state, 99);
check("unknown cursor re-bases with full snapshot",
  rebase.base_revision === null && rebase.items.length === 2);

/* upstream failure after TTL: healthy snapshot served stale,
   timestamps not forged */
upstreamFails = true;
clock += 61000;
const stale = await feed.current();
check("failure serves stale snapshot",
  stale.fresh === false && stale.state.stale === true &&
  stale.state.revision === 2 && stale.state.items.length === 2);
check("stale keeps checked_at/generated_at",
  stale.state.checked_at === v2.state.checked_at &&
  stale.state.generated_at === v2.state.generated_at);

/* malformed upstream (empty/garbage) also keeps the snapshot */
upstreamFails = false;
upstream = [{ nope: true }];
clock += 61000;
const bad = await feed.current();
check("malformed upstream keeps snapshot",
  bad.state.revision === 2 && bad.state.stale === true);

/* recovery catches up with a new revision */
upstream = [item(2, 101), item(3), item(4)];
clock += 61000;
const v3 = await feed.current();
check("recovery advances revision", v3.state.revision === 3 &&
  v3.state.stale === false);

/* cold + upstream down: no snapshot to serve */
const dead = createFeedV1({ build: async () => null,
  ...memoryFeedV1Store(), now });
check("cold failure returns null", (await dead.current()) === null);

/* client decision, extracted from the real app.js */
const app = readFileSync(new URL("../site/app.js", import.meta.url),
  "utf8");
const m = app.match(/function feedV1Decision[\s\S]*?\n}\n/);
check("client decision present in app.js", !!m);
const feedV1Decision = new Function(`${m[0]}; return feedV1Decision;`)();
const payload = (revision, base, items = [item(9)], removed = []) =>
  ({ schema: 1, revision, base_revision: base, items,
     removed_ids: removed });
check("client: first snapshot applies",
  feedV1Decision(null, payload(1, null)).revision === 1);
check("client: same revision is a no-op",
  feedV1Decision(2, payload(2, 2)).items.length === 0);
check("client: lower revision never reorders",
  feedV1Decision(3, payload(2, null)).revision === 3);
check("client: matching delta applies",
  feedV1Decision(2, payload(3, 2)).items.length === 1);
check("client: base mismatch refused (fallback)",
  feedV1Decision(2, payload(4, 3)) === null);
check("client: garbage refused",
  feedV1Decision(2, { schema: 2 }) === null &&
  feedV1Decision(2, null) === null);
check("client: full snapshot re-bases",
  feedV1Decision(2, payload(5, null)).revision === 5);

console.log(fails ? `${fails} FAIL` : "feed-v1 all OK");

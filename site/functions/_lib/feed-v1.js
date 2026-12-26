/* Public feed v1 core: one monotonic revision over the anonymous
   fresh supplement. Pure and storage-agnostic so the same code
   runs in Pages Functions (KV adapter when bound, module memory
   otherwise) and in node tests with a fake clock and upstream.
   Rules from the feed-v1 architecture decision:
   - revision advances only when the item content actually changes;
     a re-check with identical content moves checked_at only.
   - a failed or malformed upstream never overwrites the healthy
     snapshot and never forges generated_at/checked_at; the old
     snapshot is served with stale=true.
   - ?since=<revision> returns a delta when the base is known
     (current or previous revision), otherwise a full snapshot.
   - concurrent cold reads coalesce into one upstream build. */

export const FEED_V1_SCHEMA = 1;
export const FEED_V1_TTL_MS = 180000; /* matches fresh edge TTL */

const itemKey = (it) =>
  it && (it.id != null ? `id:${it.id}` : `name:${it.full_name}`);

function validItems(items) {
  return Array.isArray(items) && items.length > 0 &&
    items.every((it) => it && typeof it.full_name === "string" &&
      it.full_name.includes("/"));
}

/* Content fingerprint: identity + the fields a reader can see
   change. Order matters (ranking is content). */
const itemPrint = (it) => [itemKey(it), it.stars ?? "",
  it.pushed_at ?? "", it.description ?? ""].join("|");
function fingerprint(items) {
  return items.map(itemPrint).join("\n");
}

export function createFeedV1({ build, load, save, now = Date.now,
    ttlMs = FEED_V1_TTL_MS }) {
  let inflight = null;

  async function refresh(state) {
    const built = await build().catch(() => null);
    if (!built || !validItems(built.items)) return null;
    const at = new Date(now()).toISOString();
    const fp = fingerprint(built.items);
    if (state && state.fingerprint === fp) {
      /* same content: version holds, only the check time moves */
      const next = { ...state, checked_at: at, stale: false };
      await save(next).catch(() => {});
      return next;
    }
    const prevIds = new Set((state?.items || []).map(itemKey));
    const nextIds = new Set(built.items.map(itemKey));
    const next = {
      schema: FEED_V1_SCHEMA,
      revision: (state?.revision || 0) + 1,
      generated_at: built.generated_at || at,
      checked_at: at,
      stale: false,
      fingerprint: fp,
      items: built.items,
      /* delta base for since=<previous revision> */
      prev: state ? {
        revision: state.revision,
        prints: Object.fromEntries(
          state.items.map((it) => [itemKey(it), itemPrint(it)])),
      } : null,
      removed_ids: state
        ? [...prevIds].filter((id) => !nextIds.has(id)) : [],
    };
    await save(next).catch(() => {});
    return next;
  }

  /* Returns { state, fresh } or null when there is no healthy
     snapshot and the upstream cannot build one. */
  async function current() {
    const state = await load().catch(() => null);
    const age = state ? now() - Date.parse(state.checked_at) : Infinity;
    if (state && age < ttlMs) return { state, fresh: true };
    if (!inflight) {
      inflight = refresh(state).finally(() => { inflight = null; });
    }
    const next = await inflight;
    if (next) return { state: next, fresh: true };
    if (state) return { state: { ...state, stale: true }, fresh: false };
    return null;
  }

  function view(state, since) {
    const base = {
      schema: FEED_V1_SCHEMA,
      revision: state.revision,
      generated_at: state.generated_at,
      checked_at: state.checked_at,
      stale: !!state.stale,
    };
    if (since == null) {
      return { ...base, base_revision: null,
        items: state.items, removed_ids: [] };
    }
    if (since === state.revision) {
      return { ...base, base_revision: since, items: [], removed_ids: [] };
    }
    if (state.prev && since === state.prev.revision) {
      const prints = state.prev.prints || {};
      return { ...base, base_revision: since,
        items: state.items.filter(
          (it) => prints[itemKey(it)] !== itemPrint(it)),
        removed_ids: state.removed_ids };
    }
    /* unknown/expired cursor: full snapshot, client re-bases */
    return { ...base, base_revision: null,
      items: state.items, removed_ids: [] };
  }

  return { current, view };
}

/* In-memory adapter: per-isolate only. Cross-instance consistency
   needs a bound KV/D1; callers must not claim otherwise. */
export function memoryFeedV1Store() {
  let state = null;
  return {
    load: async () => state,
    save: async (next) => { state = next; },
  };
}

export function kvFeedV1Store(kv, key = "feed-v1:snapshot") {
  return {
    load: async () => {
      const raw = await kv.get(key);
      return raw ? JSON.parse(raw) : null;
    },
    save: async (next) => { await kv.put(key, JSON.stringify(next)); },
  };
}

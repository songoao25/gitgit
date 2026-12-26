/* gitgit Feed v1 client — realtime public feed sync.
   Pure, DOM-free core (Node-testable) + browser singleton.

   Contract: GET /api/feed/v1 (snapshot) / ?since=<revision> (delta).
   - keeps a verified local healthy snapshot for first paint
   - polls only while visible/online: automatic catch-up on visible/pageshow/online
   - applies snapshot/delta by stable repo id; equal/lower revisions are ignored;
     a mismatched base forces one snapshot fetch; failed/partial payloads never
     overwrite the healthy local state
   - does not touch the DOM: the app receives newItems and merges them into the
     unread area (current card/scroll stay put). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GitGitFeedV1 = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  var API = "/api/feed/v1";
  var CACHE_NAME = "gitgit-feed-v1";
  var SNAPSHOT_KEY = "/snapshot";
  var DEFAULT_POLL_MS = 20000;
  var MIN_GAP_MS = 5000;
  var REQUEST_TIMEOUT_MS = 6000;
  var BACKOFF_MS = [5000, 15000, 30000, 60000, 120000, 180000];
  var JITTER = 0.1;

  function idOf(it) {
    if (!it || typeof it !== "object") return "";
    return it.id != null ? String(it.id) : (it.full_name || "");
  }
  function isIdSet(x) {
    return x && typeof x.has === "function";
  }
  function validItem(it) {
    if (!it || typeof it !== "object" || Array.isArray(it)) return false;
    if (it.id == null || !/^\d+$/.test(String(it.id))) return false;
    if (typeof it.full_name !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(it.full_name)) return false;
    if (it.name != null && typeof it.name !== "string") return false;
    if (it.owner != null && typeof it.owner !== "string") return false;
    if (it.channels != null && !Array.isArray(it.channels)) return false;
    return true;
  }
  function validateEnvelope(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    if (data.schema !== 1) return null;
    if (!Number.isSafeInteger(data.revision) || data.revision < 0) return null;
    if (data.base_revision !== null && !Number.isSafeInteger(data.base_revision)) return null;
    if (typeof data.generated_at !== "string" || !Number.isFinite(Date.parse(data.generated_at))) return null;
    if (data.checked_at !== null && data.checked_at !== undefined &&
        (typeof data.checked_at !== "string" || !Number.isFinite(Date.parse(data.checked_at)))) return null;
    if (typeof data.stale !== "boolean") return null;
    if (!Array.isArray(data.items) || !Array.isArray(data.removed_ids)) return null;
    for (var i = 0; i < data.items.length; i++) if (!validItem(data.items[i])) return null;
    for (var j = 0; j < data.removed_ids.length; j++) {
      if (!/^\d+$/.test(String(data.removed_ids[j]))) return null;
    }
    return {
      schema: 1,
      revision: data.revision,
      base_revision: data.base_revision,
      generated_at: data.generated_at,
      checked_at: data.checked_at || data.generated_at,
      stale: data.stale,
      items: data.items,
      removed_ids: data.removed_ids,
    };
  }

  /* Pure state transition. state: {revision, items}. knownIds: ids that must not
     be reported as new (e.g. pool items already on screen during first hydration). */
  function applyEnvelope(state, env, knownIds) {
    var known = isIdSet(knownIds) ? knownIds : null;
    var prevRev = state && Number.isSafeInteger(state.revision) ? state.revision : 0;
    var prevItems = state && Array.isArray(state.items) ? state.items : [];
    if (env.revision < prevRev) {
      return { ignored: true, changed: false, needSnapshot: false, revision: prevRev, items: prevItems, newItems: [] };
    }
    if (env.base_revision !== null) {
      if (prevRev === 0 || env.base_revision !== prevRev) {
        return { ignored: false, changed: false, needSnapshot: true, revision: prevRev, items: prevItems, newItems: [] };
      }
      if (env.revision === prevRev) {
        return { ignored: false, changed: false, needSnapshot: false, revision: prevRev, items: prevItems, newItems: [] };
      }
      var byId = new Map();
      for (var a = 0; a < prevItems.length; a++) { var pa = prevItems[a]; if (pa) byId.set(idOf(pa), pa); }
      var had = new Set(byId.keys());
      var added = [];
      for (var b = 0; b < env.items.length; b++) {
        var it = env.items[b];
        var key = idOf(it);
        if (!had.has(key) && !(known && known.has(key))) added.push(it);
        byId.set(key, it);
      }
      for (var r = 0; r < env.removed_ids.length; r++) byId.delete(String(env.removed_ids[r]));
      var merged = Array.from(byId.values());
      return { ignored: false, changed: env.revision !== prevRev || env.items.length > 0 || env.removed_ids.length > 0,
        needSnapshot: false, revision: env.revision, items: merged, newItems: added };
    }
    /* snapshot */
    var oldIds = new Set();
    for (var c = 0; c < prevItems.length; c++) oldIds.add(idOf(prevItems[c]));
    var snapIds = new Set();
    var fresh = [];
    for (var d = 0; d < env.items.length; d++) {
      var sIt = env.items[d];
      var sKey = idOf(sIt);
      if (snapIds.has(sKey)) continue;
      snapIds.add(sKey);
      if (!oldIds.has(sKey) && !(known && known.has(sKey))) fresh.push(sIt);
    }
    return { ignored: false, changed: env.revision !== prevRev || fresh.length > 0 || snapIds.size !== oldIds.size,
      needSnapshot: false, revision: env.revision, items: env.items.slice(), newItems: fresh };
  }

  function normalizeState(data) {
    if (!data || typeof data !== "object") return null;
    if (!Number.isSafeInteger(data.revision) || data.revision <= 0) return null;
    if (!Array.isArray(data.items) || data.items.length < 1) return null;
    for (var i = 0; i < data.items.length; i++) if (!validItem(data.items[i])) return null;
    return {
      revision: data.revision,
      items: data.items,
      generated_at: typeof data.generated_at === "string" ? data.generated_at : new Date(0).toISOString(),
      checked_at: typeof data.checked_at === "string" ? data.checked_at : null,
      stale: !!data.stale,
    };
  }

  function cacheStorage(cachesImpl) {
    if (!cachesImpl || typeof cachesImpl.open !== "function") return null;
    return {
      async read() {
        try {
          var cache = await cachesImpl.open(CACHE_NAME);
          var res = await cache.match(SNAPSHOT_KEY);
          if (!res) return null;
          return await res.json();
        } catch (e) { return null; }
      },
      async write(state) {
        try {
          var cache = await cachesImpl.open(CACHE_NAME);
          await cache.put(SNAPSHOT_KEY, new Response(JSON.stringify({
            revision: state.revision, generated_at: state.generated_at,
            checked_at: state.checked_at, stale: state.stale, items: state.items,
          }), { headers: { "content-type": "application/json" } }));
        } catch (e) { /* storage is best-effort; never fails a refresh */ }
      },
    };
  }

  function createFeedV1(options) {
    options = options || {};
    var fetchImpl = options.fetch || (typeof fetch === "function" ? fetch.bind(typeof globalThis !== "undefined" ? globalThis : undefined) : null);
    var now = options.now || function () { return Date.now(); };
    var setTimer = options.setTimeout || setTimeout;
    var clearTimer = options.clearTimeout || clearTimeout;
    var apiBase = options.apiBase || API;
    var pollMs = typeof options.pollMs === "number" ? options.pollMs : DEFAULT_POLL_MS;
    var storage = options.storage !== undefined ? options.storage : cacheStorage(options.caches || (typeof caches !== "undefined" ? caches : null));
    var onNew = typeof options.onNew === "function" ? options.onNew : function () {};
    var onStatus = typeof options.onStatus === "function" ? options.onStatus : function () {};
    var getKnownIds = typeof options.getKnownIds === "function" ? options.getKnownIds : null;

    var state = { revision: 0, items: [], generated_at: null, checked_at: null, stale: true, healthy: false };
    var inited = null;
    var inflight = null;
    var timer = 0;
    var failures = 0;
    var lastCheckAt = 0;
    var started = false;
    var stopped = false;
    var supported = true; /* set false on 404: app can fall back to old chain */
    var listeners = [];

    async function init() {
      if (inited) return inited;
      inited = (async function () {
        if (!storage) return null;
        var cached = await storage.read();
        var st = normalizeState(cached);
        if (st) {
          state = { ...st, healthy: true };
        }
        return state.healthy ? snapshotOf() : null;
      })();
      return inited;
    }
    function snapshotOf() {
      if (!state.healthy) return null;
      return { revision: state.revision, generated_at: state.generated_at, checked_at: state.checked_at,
        stale: state.stale, items: state.items };
    }
    function idSetFrom(items) {
      var s = new Set();
      for (var i = 0; i < (items || []).length; i++) { var id = idOf(items[i]); if (id) s.add(id); }
      return s;
    }
    function getState() {
      return { revision: state.revision, healthy: state.healthy, stale: state.stale,
        generated_at: state.generated_at, checked_at: state.checked_at,
        items: state.items.slice(), supported: supported };
    }
    function getItems() { return state.items.slice(); }

    async function fetchEnvelope(since, timeoutMs, outerSignal) {
      if (!fetchImpl) throw Object.assign(new Error("no fetch"), { code: "unavailable", unavailable: true });
      var ctl = new AbortController();
      var timedOut = false;
      var timerId = setTimer(function () { timedOut = true; try { ctl.abort(); } catch (e) {} }, Math.max(500, timeoutMs || REQUEST_TIMEOUT_MS));
      var onAbort = function () { try { ctl.abort(); } catch (e) {} };
      if (outerSignal) {
        if (outerSignal.aborted) { clearTimer(timerId); throw Object.assign(new Error("aborted"), { code: "aborted" }); }
        outerSignal.addEventListener("abort", onAbort, { once: true });
      }
      var url = apiBase + (since == null ? "" : "?since=" + encodeURIComponent(String(since)));
      try {
        var res = await fetchImpl(url, {
          method: "GET", cache: "no-store", credentials: "omit",
          headers: { "x-gitgit-fetch": "1", "Accept": "application/json" },
          signal: ctl.signal,
        });
        if (!res.ok) {
          var err = Object.assign(new Error("http " + res.status), { status: res.status });
          if (res.status === 404) { err.code = "unavailable"; err.unavailable = true; }
          else if (res.status === 503) { err.code = "unavailable"; err.unavailable = true; }
          else if (res.status === 429) { err.code = "rate_limited"; err.retryAfter = res.headers && res.headers.get ? res.headers.get("retry-after") : null; }
          else err.code = "http_" + res.status;
          try { await res.json(); } catch (e2) {}
          throw err;
        }
        var raw;
        try { raw = await res.json(); } catch (e3) { throw Object.assign(new Error("bad json"), { code: "bad_payload" }); }
        var env = validateEnvelope(raw);
        if (!env) throw Object.assign(new Error("bad payload"), { code: "bad_payload" });
        return env;
      } catch (e) {
        if (timedOut) throw Object.assign(new Error("timeout"), { code: "timeout" });
        throw e;
      } finally {
        clearTimer(timerId);
        if (outerSignal && outerSignal.removeEventListener) outerSignal.removeEventListener("abort", onAbort);
      }
    }

    /* Pull-to-refresh / infinite-scroll discovery page. Stateless: the
       caller owns the cursor (before = oldest seq already consumed). */
    async function fetchMore(opts) {
      opts = opts || {};
      if (!fetchImpl) return { ok: false, unavailable: true, error: "unavailable", items: [] };
      var channel = String(opts.channel || "recommend");
      if (!/^[a-z0-9+#.-]{1,24}$/.test(channel)) return { ok: false, error: "bad_channel", items: [] };
      var limit = Math.max(1, Math.min(24, Number(opts.limit) || 12));
      var before = opts.before;
      if (before != null && before !== "") before = Number(before); else before = null;
      if (before != null && (!Number.isSafeInteger(before) || before <= 0)) before = null;
      var timeoutMs = opts.timeoutMs || REQUEST_TIMEOUT_MS;
      var outerSignal = opts.signal;
      var url = apiBase + "?more=1&channel=" + encodeURIComponent(channel) + "&limit=" + limit +
        (before != null ? "&before=" + encodeURIComponent(String(before)) : "");
      var ctl = new AbortController();
      var timedOut = false;
      var timerId = setTimer(function () { timedOut = true; try { ctl.abort(); } catch (e) {} }, Math.max(500, timeoutMs));
      var onAbort = function () { try { ctl.abort(); } catch (e) {} };
      if (outerSignal) {
        if (outerSignal.aborted) { clearTimer(timerId); return { ok: false, error: "aborted", items: [] }; }
        if (outerSignal.addEventListener) outerSignal.addEventListener("abort", onAbort, { once: true });
      }
      try {
        var res = await fetchImpl(url, {
          method: "GET", cache: "no-store", credentials: "omit",
          headers: { "x-gitgit-fetch": "1", "Accept": "application/json" },
          signal: ctl.signal,
        });
        if (!res.ok) {
          try { await res.json(); } catch (e1) {}
          return { ok: false, status: res.status, error: res.status === 429 ? "rate_limited" : (res.status === 404 || res.status === 503 ? "unavailable" : "http_" + res.status), unavailable: res.status === 404 || res.status === 503, items: [] };
        }
        var raw = null;
        try { raw = await res.json(); } catch (e2) { return { ok: false, error: "bad_payload", items: [] }; }
        if (!raw || raw.schema !== 1 || !Array.isArray(raw.items)) return { ok: false, error: "bad_payload", items: [] };
        var items = [];
        for (var i = 0; i < raw.items.length; i++) if (validItem(raw.items[i])) items.push(raw.items[i]);
        var nb = raw.next_before;
        if (nb != null && (!Number.isSafeInteger(Number(nb)) || Number(nb) <= 0)) nb = null;
        return { ok: true, items: items, next_before: nb == null ? null : Number(nb), revision: raw.revision, stale: !!raw.stale, channel: channel };
      } catch (e) {
        return { ok: false, error: timedOut ? "timeout" : ((e && e.code) || "network"), items: [] };
      } finally {
        clearTimer(timerId);
        if (outerSignal && outerSignal.removeEventListener) outerSignal.removeEventListener("abort", onAbort);
      }
    }

    async function runCheck(opts) {
      opts = opts || {};
      var manual = !!opts.manual;
      var knownIds = opts.knownIds || (getKnownIds ? getKnownIds() : null);
      var timeoutMs = opts.timeoutMs || REQUEST_TIMEOUT_MS;
      var deliver = opts.deliver !== false && !manual;
      if (!supported && !manual) return { ok: false, unavailable: true, error: "unavailable", newItems: [] };
      try {
        var since = state.revision > 0 ? state.revision : null;
        var env;
        try {
          env = await fetchEnvelope(since, timeoutMs, opts.signal);
        } catch (e) {
          throw e;
        }
        if (env.base_revision !== null && (state.revision === 0 || env.base_revision !== state.revision)) {
          env = await fetchEnvelope(null, timeoutMs, opts.signal);
        }
        var result = applyEnvelope({ revision: state.revision, items: state.items }, env, knownIds);
        if (result.needSnapshot) {
          env = await fetchEnvelope(null, timeoutMs, opts.signal);
          result = applyEnvelope({ revision: state.revision, items: state.items }, env, knownIds);
        }
        if (result.needSnapshot) throw Object.assign(new Error("bad snapshot"), { code: "bad_payload" });
        if (result.ignored) {
          lastCheckAt = now();
          return { ok: true, unavailable: false, ignored: true, revision: state.revision, newItems: [], items: state.items.slice(), stale: env.stale };
        }
        var nextState = {
          revision: result.revision,
          items: result.items,
          generated_at: env.generated_at,
          checked_at: env.checked_at,
          stale: env.stale,
          healthy: true,
        };
        state = nextState;
        failures = 0;
        lastCheckAt = now();
        supported = true;
        await storage && storage.write(nextState);
        var summary = {
          ok: true, unavailable: false, ignored: false, revision: state.revision,
          newItems: result.newItems, items: result.items.slice(),
          stale: env.stale, generated_at: env.generated_at, checked_at: env.checked_at,
          changed: result.changed,
        };
        if (deliver) onNew(result.newItems, summary);
        onStatus({ ok: true, revision: state.revision, stale: env.stale, newItems: result.newItems.length });
        return summary;
      } catch (e) {
        failures++;
        if (e && (e.code === "unavailable" || e.unavailable)) {
          supported = e.status === 404 ? false : supported;
        }
        var err = { ok: false, unavailable: !!(e && e.unavailable), error: (e && e.code) || "network", status: e && e.status || 0, newItems: [] };
        onStatus({ ok: false, error: err.error, status: err.status, failures: failures });
        return err;
      }
    }

    function check(opts) {
      opts = opts || {};
      if (inflight) {
        if (opts.manual) inflight.deliver = false; /* manual caller owns delivery */
        return inflight.promise;
      }
      var entry = { deliver: opts.deliver !== false && !opts.manual, promise: null };
      entry.promise = (async function () {
        try { return await runCheck({ ...opts, deliver: entry.deliver }); }
        finally { if (inflight === entry) inflight = null; }
      })();
      inflight = entry;
      return entry.promise;
    }

    function refreshNow(opts) {
      opts = opts || {};
      return check({ ...opts, manual: true, deliver: false });
    }

    function nextDelay() {
      if (failures > 0) {
        var b = BACKOFF_MS[Math.min(BACKOFF_MS.length - 1, failures - 1)];
        return Math.round(b * (1 + (Math.random() * 2 - 1) * JITTER));
      }
      if (!supported) return 300000;
      var base = state.stale ? Math.min(pollMs, 15000) : pollMs;
      return Math.round(base * (1 + (Math.random() * 2 - 1) * JITTER));
    }
    function visible() {
      if (options.alwaysVisible) return true;
      return typeof document === "undefined" || !document.hidden;
    }
    function online() {
      if (options.alwaysOnline) return true;
      return typeof navigator === "undefined" || navigator.onLine !== false;
    }
    function clear() { if (timer) { clearTimer(timer); timer = 0; } }
    function schedule(delay) {
      clear();
      if (!started || stopped) return;
      if (!visible() || !online()) return;
      timer = setTimer(tick, Math.max(0, delay == null ? nextDelay() : delay));
    }
    async function tick() {
      timer = 0;
      if (!started || stopped || !visible() || !online()) return;
      if (!supported) { /* retry gently; refreshNow can still probe */ }
      await check({ deliver: true, timeoutMs: options.timeoutMs || REQUEST_TIMEOUT_MS });
      schedule();
    }
    function kick(delay) {
      if (!started || stopped) return;
      if (!visible() || !online()) { clear(); return; }
      var sinceLast = now() - lastCheckAt;
      var wait = delay != null ? delay : Math.max(MIN_GAP_MS, Math.min(pollMs, pollMs));
      if (sinceLast < MIN_GAP_MS) wait = Math.max(wait, MIN_GAP_MS - sinceLast);
      clear();
      timer = setTimer(tick, wait);
    }
    function onLifecycle() {
      if (!started || stopped) return;
      if (!visible() || !online()) { clear(); return; }
      /* visible/online/pageshow: catch up promptly unless just checked */
      if (now() - lastCheckAt >= MIN_GAP_MS) {
        clear();
        timer = setTimer(tick, 150);
      } else {
        schedule();
      }
    }
    function start() {
      if (started || stopped) return;
      started = true;
      if (typeof document !== "undefined" && document.addEventListener) {
        var vis = function () { onLifecycle(); };
        document.addEventListener("visibilitychange", vis);
        listeners.push(["visibilitychange", vis, document]);
      }
      if (typeof window !== "undefined" && window.addEventListener) {
        var onOn = function () { onLifecycle(); };
        var onPage = function () { onLifecycle(); };
        window.addEventListener("online", onOn);
        window.addEventListener("pageshow", onPage);
        listeners.push(["online", onOn, window]);
        listeners.push(["pageshow", onPage, window]);
      }
      var initial = options.initialDelayMs != null ? options.initialDelayMs : 1200;
      schedule(initial);
    }
    function stop() {
      stopped = true; started = false; clear();
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i][2].removeEventListener(listeners[i][0], listeners[i][1]); } catch (e) {}
      }
      listeners = [];
    }
    async function boot() {
      await init();
      start();
      return snapshotOf();
    }
    return {
      init: init, boot: boot, start: start, stop: stop, check: check, refreshNow: refreshNow,
      fetchMore: fetchMore,
      getState: getState, getItems: getItems,
      /* test hooks */
      _scheduleNow: function (ms) { clear(); timer = setTimer(tick, ms == null ? 0 : ms); },
    };
  }

  var defaultInstance = null;
  function getDefault() {
    if (!defaultInstance) {
      defaultInstance = createFeedV1({
        onNew: function (items, summary) {
          try { if (typeof window !== "undefined" && typeof window.__gitgitV1OnNew === "function") window.__gitgitV1OnNew(items, summary); } catch (e) {}
        },
        getKnownIds: function () {
          try {
            if (typeof window !== "undefined" && typeof window.__gitgitV1KnownIds === "function") return window.__gitgitV1KnownIds();
          } catch (e) {}
          return null;
        },
      });
    }
    return defaultInstance;
  }
  return {
    createFeedV1: createFeedV1,
    validateEnvelope: validateEnvelope,
    applyEnvelope: applyEnvelope,
    normalizeState: normalizeState,
    idOf: idOf,
    DEFAULT_POLL_MS: DEFAULT_POLL_MS,
    get defaultInstance() { return getDefault(); },
    /* convenience for app.js */
    init: function () { return getDefault().init(); },
    boot: function () { return getDefault().boot(); },
    start: function () { return getDefault().start(); },
    stop: function () { return getDefault().stop(); },
    check: function (o) { return getDefault().check(o); },
    refreshNow: function (o) { return getDefault().refreshNow(o); },
    fetchMore: function (o) { return getDefault().fetchMore(o); },
    getState: function () { return getDefault().getState(); },
    getItems: function () { return getDefault().getItems(); },
  };
});

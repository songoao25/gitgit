/* gitgit live feed — per-user, on-demand GitHub search pulls.

   Internet mode: nothing is pre-stocked. Each user refresh / next batch asks
   GitHub's repository search live (with a rotating query/page cursor), so the
   stream is unbounded and reflects GitHub's current state. The user's own
   browser/IP owns the direct GitHub quota; if direct fails or is limited, the
   same query is retried through the gitgit Worker's live proxy. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GitGitLiveFeed = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DIRECT = "https://api.github.com/search/repositories";
  var PROXY = "/api/feed/v1/live";
  var PAGE_SIZE = 100;
  var QUEUE_CAP = 300;
  var SEEN_CAP = 6000;
  var SEEN_KEY = "gitgit:liveSeenV1";
  var CURSOR_KEY = "gitgit:liveCursorV2";
  var QUEUE_KEY = "gitgit:liveQueueV1";
  var CHANNEL_CAP = 32;
  var DEFAULT_TIMEOUT = 5000;

  var AI_TOPICS = new Set(["ai", "llm", "llms", "machine-learning", "deep-learning", "artificial-intelligence", "ai-agent", "ai-agents", "agents", "chatgpt", "openai", "generative-ai", "nlp", "computer-vision", "stable-diffusion", "rag", "mcp", "ollama", "transformers", "neural-network"]);
  var SELFHOST_TOPICS = new Set(["self-hosted", "selfhosted", "homelab", "docker", "home-server", "self-hosting", "nas", "media-server"]);
  var TOOL_TOPICS = new Set(["developer-tools", "devtools", "cli", "command-line", "terminal", "productivity", "tool", "tools", "devops", "editor", "ide", "git", "automation", "workflow"]);
  var FUN_TOPICS = new Set(["game", "games", "gaming", "fun", "creative-coding", "generative-art", "music", "retro", "emulator", "minecraft", "animation", "visualization"]);

  var LANGS = { python: "Python", typescript: "TypeScript", rust: "Rust", go: "Go", "c++": "C++", c: "C", "c#": "C#", java: "Java", swift: "Swift", kotlin: "Kotlin", ruby: "Ruby", javascript: "JavaScript", shell: "Shell", html: "HTML", php: "PHP", dart: "Dart", scala: "Scala", elixir: "Elixir", haskell: "Haskell", lua: "Lua", zig: "Zig", julia: "Julia", r: "R", vue: "Vue", svelte: "Svelte", docker: "Dockerfile" };

  var CHANNEL_SPECS = {
    recommend: { quals: ["", "topic:ai-agent", "topic:cli", "topic:self-hosted", "topic:developer-tools", "language:Python", "language:TypeScript", "language:Rust", "language:Go", "topic:game", "topic:productivity", "topic:automation"], mode: "mixed" },
    ai: { quals: ["topic:llm", "topic:ai-agent", "topic:mcp", "topic:rag", "topic:ollama", "topic:machine-learning", "topic:generative-ai"], mode: "mixed" },
    selfhosted: { quals: ["topic:self-hosted", "topic:homelab", "topic:docker", "topic:nas"], mode: "mixed" },
    tools: { quals: ["topic:cli", "topic:developer-tools", "topic:productivity", "topic:devops", "topic:automation", "topic:terminal"], mode: "mixed" },
    fun: { quals: ["topic:game", "topic:emulator", "topic:creative-coding", "topic:generative-art"], mode: "mixed" },
    new: { quals: [""], mode: "new" },
    today: { quals: [""], mode: "today" }
  };

  function cleanText(s) {
    return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  }
  function safeHttps(raw, kind) {
    if (typeof raw !== "string" || !raw || raw.length > 2048) return null;
    var s = raw.trim();
    if (!s) return null;
    var u;
    try { u = new URL(s); } catch (e) { return null; }
    if (u.protocol !== "https:" || u.username || u.password) return null;
    if (u.port && u.port !== "443") return null;
    var host = u.hostname.toLowerCase().replace(/\.$/, "");
    if (!host || !host.includes(".") || host === "localhost" || host.endsWith(".local") ||
        host.endsWith(".internal") || host === "songsong.win" || host.endsWith(".songsong.win") ||
        /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":")) return null;
    return u.href;
  }
  function validFullName(s) {
    return typeof s === "string" && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(s) && s.length <= 160;
  }
  function deriveChannels(item, chan) {
    var tags = new Set(["recommend"]);
    if (chan && chan !== "recommend") tags.add(chan);
    var topics = new Set((item.topics || []).map(function (t) { return String(t).toLowerCase(); }));
    function has(set) { for (var t of topics) if (set.has(t)) return true; return false; }
    if (has(AI_TOPICS)) tags.add("ai");
    if (has(SELFHOST_TOPICS)) tags.add("selfhosted");
    if (has(TOOL_TOPICS)) tags.add("tools");
    if (has(FUN_TOPICS)) tags.add("fun");
    if (item.language) tags.add(String(item.language).toLowerCase());
    var now = Date.now();
    var created = Date.parse(item.created_at || "");
    var pushed = Date.parse(item.pushed_at || item.created_at || "");
    var ageDays = Number.isFinite(created) ? (now - created) / 86400000 : 9999;
    var pushedDays = Number.isFinite(pushed) ? (now - pushed) / 86400000 : 9999;
    if (ageDays <= 30) tags.add("new");
    if ((pushedDays <= 7 && (item.stars || 0) > 200 && ageDays <= 365) ||
        (ageDays <= 30 && (item.stars || 0) > 50)) tags.add("today");
    return Array.from(tags);
  }
  function normalizeLiveRepo(repo, chan, nowMs) {
    if (!repo || typeof repo !== "object" || Array.isArray(repo)) return null;
    if (repo.id == null || !/^\d+$/.test(String(repo.id))) return null;
    if (!validFullName(repo.full_name)) return null;
    if (repo.fork || repo.archived || repo.disabled) return null;
    if (repo.private) return null;
    var full = repo.full_name;
    var name = repo.name || full.split("/")[1];
    var owner = (repo.owner && repo.owner.login) || full.split("/")[0];
    if (!owner || !name) return null;
    var desc = cleanText(repo.description);
    if (!desc) return null;
    /* quality: GitHub search surfaces list/data/job-board repos under broad
       queries; users pull projects, not link farms */
    var nameLower = full.toLowerCase();
    if (/^(news|awesome|lists?|topics?)\//.test(nameLower)) return null;
    if (/(free[-_ ]?prox|proxy[-_ ]?list|new[-_ ]?grad|internships?|study[-_ ]?material|cheat[-_ ]?sheet|interview[-_ ]?questions?)/.test(nameLower)) return null;
    if (/^(an? |the )?(curated )?(awesome )?(list|collection) of /i.test(desc)) return null;
    var av = safeHttps(repo.owner && repo.owner.avatar_url, "avatar");
    if (!av) av = "https://github.com/" + encodeURIComponent(owner) + ".png?size=80";
    var lic = repo.license && repo.license.spdx_id && repo.license.spdx_id !== "NOASSERTION" ? repo.license.spdx_id : null;
    var created = typeof repo.created_at === "string" ? repo.created_at : null;
    var pushed = typeof repo.pushed_at === "string" ? repo.pushed_at : null;
    var topics = Array.isArray(repo.topics) ? repo.topics.filter(function (t) { return typeof t === "string"; }).slice(0, 20) : [];
    var stars = Number(repo.stargazers_count) || 0;
    var forks = Number(repo.forks_count) || 0;
    var item = {
      id: Number(repo.id) || repo.id,
      full_name: full, name: name, owner: owner,
      avatar: av,
      description: desc,
      stars: stars, forks: forks,
      language: repo.language || null,
      topics: topics,
      license: lic,
      created_at: created, pushed_at: pushed,
      default_branch: repo.default_branch || "main",
      url: "https://github.com/" + full,
      homepage: safeHttps(repo.homepage, "home"),
      channels: [],
      hook: desc.length > 140 ? desc.slice(0, 138).replace(/\s+\S*$/, "") + "…" : desc,
      media: null, media_list: [], install: null, summary: null,
      source_label: "fresh",
      rank_score: Math.round((Math.log10(stars + 1) * 18 + Math.log10(forks + 1) * 6) * 10) / 10
    };
    item.channels = deriveChannels(item, chan);
    return item;
  }

  function isoDaysAgo(nowMs, days) {
    return new Date(nowMs - days * 86400000).toISOString().slice(0, 10);
  }
  function specBase(channel) {
    var key = String(channel || "recommend");
    if (CHANNEL_SPECS[key]) return CHANNEL_SPECS[key];
    if (LANGS[key]) return { quals: ["language:" + LANGS[key]], mode: "mixed" };
    var safe = key.replace(/[^a-z0-9+#.-]/g, "");
    return { quals: [safe ? "topic:" + safe : "topic:llm"], mode: "mixed" };
  }
  /* Deterministic rotating query/page cursor. A step is one search query; its
     pages 1..10 walk up to 1,000 live GitHub results. After 4 phases the date
     window moves further back, so the sequence keeps producing unseen slices. */
  function windowQualifier(field, width, round, anchor) {
    if (!round) return field + ":>" + isoDaysAgo(anchor, width);
    /* Closed, non-overlapping historical windows for each query phase. */
    return field + ":" + isoDaysAgo(anchor, (round + 1) * width - 1) + ".." + isoDaysAgo(anchor, round * width);
  }
  function buildQuerySpec(channel, st, nowMs) {
    nowMs = (st && st.anchor) || nowMs || Date.now();
    var base = specBase(channel);
    var quals = base.quals;
    var qn = quals.length;
    var step = (st && st.step) || 0;
    var page = (st && st.page) || 1;
    var qual = quals[step % qn];
    var phase = Math.floor(step / qn) % 4;
    var round = Math.floor(step / (qn * 4));
    var q, sort;
    /* Sort by stars inside a recent-pushed/created window: the result is still
       GitHub's current live state, but pages 1..10 stay worthy projects
       instead of freshly-pushed link farms (sort=updated on low floors). */
    if (base.mode === "new") {
      var nw = [1, 3, 7, 14][phase], ns = [30, 50, 100, 50][phase];
      q = qual + " " + windowQualifier("created", nw, round, nowMs) + " stars:>" + ns;
      sort = "stars";
    } else if (base.mode === "today") {
      var tw = [1, 2, 3, 7][phase], ts = [100, 200, 300, 100][phase];
      q = qual + " " + windowQualifier("pushed", tw, round, nowMs) + " stars:>" + ts;
      sort = "stars";
    } else {
      if (phase === 1 || phase === 3) {
        var cw = phase === 1 ? 3 : 14, cs = phase === 1 ? 30 : 50;
        q = qual + " " + windowQualifier("created", cw, round, nowMs) + " stars:>" + cs;
      } else {
        var pw = phase === 0 ? 1 : 7, ps = phase === 0 ? 100 : 300;
        q = qual + " " + windowQualifier("pushed", pw, round, nowMs) + " stars:>" + ps;
      }
      sort = "stars";
    }
    q = q.replace(/^\s+/, "");
    return { q: q, sort: sort, order: "desc", per_page: PAGE_SIZE, page: page, qual: qual, phase: phase, round: round, step: step };
  }
  function specQueryString(spec) {
    return new URLSearchParams({
      q: spec.q, sort: spec.sort || "stars", order: "desc",
      per_page: String(PAGE_SIZE), page: String(spec.page || 1)
    }).toString();
  }

  function createLiveFeed(options) {
    options = options || {};
    var now = options.now || function () { return Date.now(); };
    var fetchImpl = options.fetch || (typeof fetch === "function" ? fetch.bind(typeof globalThis !== "undefined" ? globalThis : undefined) : null);
    var proxyBase = options.proxyBase != null ? options.proxyBase : "";
    var store = options.storage !== undefined ? options.storage : (typeof localStorage !== "undefined" ? localStorage : null);
    var defaultProxyFirst = !!options.proxyFirst;
    var state = { channels: Object.create(null), seen: [], seenSet: new Set(), buffers: new Map(), cooldownUntil: 0 };

    function loadSeen() {
      if (!store || typeof store.getItem !== "function") return [];
      try {
        var raw = store.getItem(SEEN_KEY);
        var arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr.filter(function (x) { return typeof x === "string"; }).slice(-SEEN_CAP) : [];
      } catch (e) { return []; }
    }
    (function initSeen() {
      state.seen = loadSeen();
      state.seenSet = new Set(state.seen);
    })();
    function persistSeen() {
      if (!store || typeof store.setItem !== "function") return true;
      try {
        while (state.seen.length > SEEN_CAP) {
          var drop = state.seen.shift();
          state.seenSet.delete(drop);
        }
        store.setItem(SEEN_KEY, JSON.stringify(state.seen));
        return true;
      } catch (e) { return false; /* private mode / quota: in-memory only */ }
    }
    function validCursor(v) {
      return v && Number.isSafeInteger(v.step) && v.step >= 0 && v.step < 1000000 &&
        Number.isInteger(v.page) && v.page >= 1 && v.page <= 10 &&
        Number.isFinite(v.anchor) && v.anchor > 0 && v.anchor <= now() + 60000;
    }
    (function loadCursors() {
      if (store && typeof store.getItem === "function") {
        try {
          var data = JSON.parse(store.getItem(CURSOR_KEY) || "{}");
          for (var k of Object.keys(data).slice(-CHANNEL_CAP)) {
            if (validCursor(data[k])) state.channels[k] = data[k];
          }
        } catch (e) { /* private mode or invalid cursor */ }
      }
      /* Last cursor JSON known durable; a failed queue write rolls the
         persisted cursor back to exactly this snapshot. */
      state.persistedCursors = JSON.stringify(state.channels);
    })();
    (function loadQueues() {
      if (!store || typeof store.getItem !== "function") return;
      try {
        var data = JSON.parse(store.getItem(QUEUE_KEY) || "{}");
        for (var k of Object.keys(data).slice(-CHANNEL_CAP)) {
          var arr = Array.isArray(data[k]) ? data[k].filter(function (x) { return x && validFullName(x.full_name) && !state.seenSet.has(x.full_name); }).slice(0, QUEUE_CAP) : [];
          if (arr.length) state.buffers.set(k, { queue: arr, names: new Set(arr.map(function (x) { return x.full_name; })) });
        }
      } catch (e) { /* invalid persisted queue */ }
    })();
    function persistQueues() {
      if (!store || typeof store.setItem !== "function") return true;
      try {
        var out = {};
        state.buffers.forEach(function (buf, k) { if (buf.queue.length) out[k] = buf.queue.slice(0, QUEUE_CAP); });
        store.setItem(QUEUE_KEY, JSON.stringify(out));
        return true;
      } catch (e) { return false; /* quota: caller must not commit the cursor */ }
    }
    function persistCursors() {
      if (!store || typeof store.setItem !== "function") return true;
      try {
        var keys = Object.keys(state.channels);
        while (keys.length > CHANNEL_CAP) delete state.channels[keys.shift()];
        var json = JSON.stringify(state.channels);
        store.setItem(CURSOR_KEY, json);
        state.persistedCursors = json;
        return true;
      } catch (e) { return false; /* in-memory fallback; reload re-checks the page */ }
    }
    function rollbackPersistedCursors(snapshot) {
      state.persistedCursors = snapshot;
      if (!store || typeof store.setItem !== "function") return;
      try { store.setItem(CURSOR_KEY, snapshot || "{}"); } catch (e) { /* already the durable value */ }
    }
    function channelState(chan) {
      var st = state.channels[chan];
      if (!validCursor(st)) {
        st = state.channels[chan] = { step: 0, page: 1, anchor: now() };
      }
      return st;
    }
    function channelBuffer(chan) {
      var buf = state.buffers.get(chan);
      if (buf) { state.buffers.delete(chan); state.buffers.set(chan, buf); return buf; }
      buf = { queue: [], names: new Set() };
      state.buffers.set(chan, buf);
      while (state.buffers.size > CHANNEL_CAP) state.buffers.delete(state.buffers.keys().next().value);
      return buf;
    }
    /* Explicit refresh walks its own cursor over the current latest
       (round-0, open) windows only, anchored today. It never reads or
       moves the scroll cursor, which may be deep in closed historical
       windows; repeated refreshes advance this cursor incrementally
       and wrap back to the latest window instead of entering history. */
    function refreshState(chan) {
      var st = channelState(chan);
      var qn = specBase(chan).quals.length;
      var ok = Number.isSafeInteger(st.rStep) && st.rStep >= 0 && st.rStep < qn * 4 &&
        Number.isInteger(st.rPage) && st.rPage >= 1 && st.rPage <= 10 &&
        Number.isFinite(st.rAnchor) && st.rAnchor > 0 &&
        isoDaysAgo(st.rAnchor, 0) === isoDaysAgo(now(), 0);
      if (!ok) { st.rStep = 0; st.rPage = 1; }
      st.rAnchor = now();
      return st;
    }
    function advance(chan, gotCount, refresh) {
      var st = channelState(chan);
      if (refresh) {
        st.rPage = (st.rPage || 1) + 1;
        if (st.rPage > 10 || gotCount < PAGE_SIZE) {
          st.rPage = 1;
          st.rStep = (st.rStep || 0) + 1;
          if (st.rStep >= specBase(chan).quals.length * 4) st.rStep = 0;
        }
        return;
      }
      st.page = (st.page || 1) + 1;
      if (st.page > 10 || gotCount < PAGE_SIZE) { st.page = 1; st.step = (st.step || 0) + 1; }
    }
    function ingest(rawItems, chan) {
      var buf = channelBuffer(chan);
      var incoming = [];
      var localNames = new Set();
      for (var i = 0; i < (rawItems || []).length; i++) {
        var it = normalizeLiveRepo(rawItems[i], chan, now());
        if (!it) continue;
        if (state.seenSet.has(it.full_name) || buf.names.has(it.full_name) || localNames.has(it.full_name)) continue;
        localNames.add(it.full_name);
        incoming.push(it);
      }
      if (!incoming.length) return [];
      var next = incoming.concat(buf.queue);
      var nextNames = new Set();
      for (var j = 0; j < incoming.length; j++) nextNames.add(incoming[j].full_name);
      for (var k = 0; k < buf.queue.length && next.length < QUEUE_CAP; k++) {
        var q = buf.queue[k];
        if (nextNames.has(q.full_name)) continue;
        nextNames.add(q.full_name);
        next.push(q);
      }
      buf.queue = next.slice(0, QUEUE_CAP);
      buf.names = new Set(buf.queue.map(function (x) { return x.full_name; }));
      /* Queue is persisted once, at pull commit, before the cursor. */
      return incoming.map(function (x) { return x.full_name; });
    }
    function fetchWithTimeout(url, headers, timeoutMs) {
      if (!fetchImpl) return Promise.reject(Object.assign(new Error("no fetch"), { code: "unavailable" }));
      var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctl) { try { ctl.abort(); } catch (e) {} } }, Math.max(300, timeoutMs || DEFAULT_TIMEOUT));
      var opts = { method: "GET", cache: "no-store", credentials: "omit", headers: headers || {} };
      if (ctl) opts.signal = ctl.signal;
      return Promise.resolve().then(function () { return fetchImpl(url, opts); }).then(function (res) {
        clearTimeout(timer); return res;
      }, function (err) {
        clearTimeout(timer); throw err;
      });
    }
    async function fetchSpec(spec, timeoutMs, proxyFirst) {
      var qs = specQueryString(spec);
      var sources = proxyFirst
        ? [{ source: "proxy", url: proxyBase + PROXY + "?" + qs, headers: { "Accept": "application/json", "x-gitgit-fetch": "1" } },
           { source: "direct", url: DIRECT + "?" + qs, headers: { "Accept": "application/vnd.github+json" } }]
        : [{ source: "direct", url: DIRECT + "?" + qs, headers: { "Accept": "application/vnd.github+json" } },
           { source: "proxy", url: proxyBase + PROXY + "?" + qs, headers: { "Accept": "application/json", "x-gitgit-fetch": "1" } }];
      var rate = null, err = null;
      for (var i = 0; i < sources.length; i++) {
        var s = sources[i];
        var to = s.source === "proxy" ? timeoutMs : Math.min(timeoutMs || DEFAULT_TIMEOUT, 2800);
        try {
          var res = await fetchWithTimeout(s.url, s.headers, to);
          var data = null;
          try { data = await res.json(); } catch (e1) { data = null; }
          if (res.ok && data && Array.isArray(data.items)) {
            return { ok: true, items: data.items, source: s.source };
          }
          if (res.status === 403 || res.status === 429) {
            var rem = res.headers && res.headers.get ? res.headers.get("x-ratelimit-remaining") : null;
            var reset = Number(res.headers && res.headers.get ? res.headers.get("x-ratelimit-reset") : 0);
            var retryAfter = Number(res.headers && res.headers.get ? res.headers.get("retry-after") : 0);
            var wait = 30;
            if (retryAfter > 0) wait = retryAfter;
            else if (rem === "0" && Number.isFinite(reset) && reset > 0) wait = Math.max(5, Math.ceil(reset - now() / 1000) + 1);
            rate = { ok: false, rateLimited: true, retryAfterSec: Math.min(120, Math.max(5, wait)), source: s.source, status: res.status };
            continue;
          }
          err = { ok: false, error: "http_" + res.status, status: res.status, source: s.source };
        } catch (e) {
          err = { ok: false, error: "network", source: s.source };
        }
      }
      return rate || err || { ok: false, error: "network" };
    }

    /* Pull one batch of new, unseen projects. Network-first: every explicit
       pull asks GitHub live unless GitHub is in a cooldown; queueFirst lets
       infinite-scroll topping-up reuse already-fetched live leftovers. */
    async function pull(opts) {
      opts = opts || {};
      var channel = String(opts.channel || "recommend");
      var limit = Math.max(1, Math.min(24, Number(opts.limit) || 12));
      var timeoutMs = Math.max(800, Number(opts.timeoutMs) || DEFAULT_TIMEOUT);
      var proxyFirst = opts.proxyFirst != null ? !!opts.proxyFirst : defaultProxyFirst;
      var queueFirst = !!opts.queueFirst;
      var buf = channelBuffer(channel);
      var cursorSnapshot = state.persistedCursors;
      if (!queueFirst) refreshState(channel);
      var freshNames = new Set();
      var attempts = 0, hadLive = false, rateLimited = false, retryAfterSec = 0, lastSource = null, err = null, lastRate = null;
      var maxReq = opts.maxRequests || (queueFirst ? 1 : 3);
      if (queueFirst && buf.queue.length >= limit) { 
        if (now() < state.cooldownUntil) { rateLimited = true; retryAfterSec = Math.ceil((state.cooldownUntil - now()) / 1000); }
        // enough freshly fetched leftovers for topping up while swiping
      } else {
        while (attempts < maxReq) {
          if (now() < state.cooldownUntil) { rateLimited = true; retryAfterSec = Math.ceil((state.cooldownUntil - now()) / 1000); break; }
          attempts++;
          var st = channelState(channel);
          var spec = queueFirst
            ? buildQuerySpec(channel, st, now())
            : buildQuerySpec(channel, { step: st.rStep, page: st.rPage, anchor: st.rAnchor }, now());
          var r = await fetchSpec(spec, timeoutMs, proxyFirst);
          if (r && r.ok) {
            hadLive = true;
            lastSource = r.source;
            advance(channel, r.items.length, !queueFirst);
            ingest(r.items, channel).forEach(function (name) { freshNames.add(name); });
            if (queueFirst) break;
            if (freshNames.size >= limit) break;
            continue; // not enough unseen yet: next page / next live query
          }
          if (r && r.rateLimited) {
            rateLimited = true; lastRate = r; retryAfterSec = r.retryAfterSec || 30;
            state.cooldownUntil = now() + retryAfterSec * 1000;
            break;
          }
          err = (r && r.error) || "network";
          break;
        }
      }
      var items = [];
      var newlySeen = [];
      var kept = [];
      // A deliberate refresh may only report projects fetched during this pull.
      // Scroll-ahead may use that channel's previously fetched leftovers.
      for (var q of buf.queue) {
        if (state.seenSet.has(q.full_name)) continue;
        if (items.length >= limit || (!queueFirst && !freshNames.has(q.full_name))) {
          kept.push(q); continue;
        }
        state.seenSet.add(q.full_name);
        state.seen.push(q.full_name);
        newlySeen.push(q.full_name);
        items.push(q);
      }
      buf.queue = kept;
      buf.names = new Set(kept.map(function (x) { return x.full_name; }));
      /* Consistent commit: pending queue first, seen for shown items,
         cursor last. If the queue write fails, the durable cursor stays
         on the previous recoverable page, so a reload re-checks it and
         seen dedupes the shown items instead of skipping the rest. */
      var queueOk = persistQueues();
      if (newlySeen.length) persistSeen();
      if (queueOk) persistCursors();
      else rollbackPersistedCursors(cursorSnapshot);
      if (items.length) {
        return { ok: true, items: items, source: lastSource || "queue", rateLimited: !!rateLimited, retryAfterSec: rateLimited ? Math.max(5, Math.ceil((state.cooldownUntil - now()) / 1000)) : 0, attempts: attempts, seenSize: state.seenSet.size };
      }
      if (rateLimited) {
        return { ok: false, rateLimited: true, error: "rate_limited", retryAfterSec: Math.max(5, Math.ceil((state.cooldownUntil - now()) / 1000)), attempts: attempts, items: [] };
      }
      return { ok: false, rateLimited: false, error: err || (hadLive ? "no_unseen" : "empty"), attempts: attempts, items: [] };
    }
    function getStats() {
      return { seen: state.seenSet.size, queue: Array.from(state.buffers.values()).reduce(function (n,b) { return n+b.queue.length; }, 0), channels: JSON.parse(JSON.stringify(state.channels)), cooldownUntil: state.cooldownUntil };
    }
    function reset() {
      state.channels = Object.create(null); state.buffers.clear(); state.cooldownUntil = 0; persistQueues(); persistCursors();
    }
    return { pull: pull, getStats: getStats, _reset: reset };
  }

  var defaultInstance = null;
  function getDefault() {
    if (!defaultInstance) defaultInstance = createLiveFeed({});
    return defaultInstance;
  }
  return {
    createLiveFeed: createLiveFeed,
    normalizeLiveRepo: normalizeLiveRepo,
    buildQuerySpec: buildQuerySpec,
    getStats: function () { return getDefault().getStats(); },
    pull: function (o) { return getDefault().pull(o); },
    _reset: function () { return getDefault()._reset(); }
  };
});

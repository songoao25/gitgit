"use strict";
/* v418 self-tracking (#117): local-only review of what you viewed
   and did in gitgit. IndexedDB `gitgit-selftrack` (events / daily /
   prefs) on this device only. This module must never make a network
   request of any kind — tests/selftrack-guard.mjs scans for it.
   Records: viewed repo (owner/repo, language, channel, day only),
   own star/fork/comment/follow actions, search count (never the
   query). Default on, switchable in Settings; turning it off asks
   keep-vs-clear. Detail rows older than 13 months fold into a
   monthly aggregate row in `daily` and are deleted. */
(function () {
  /* Basic web edition: do not read or write tracking storage. Preserve existing records. */
  if (!window.GitgitAndroid) return;
  const DB_NAME = "gitgit-selftrack";
  const DB_VERSION = 1;
  const RETAIN_MONTHS = 13;
  const MIRROR_KEY = "gitgit:selftrackEnabled";
  const ACTIONS = ["star", "fork", "comment", "follow"];

  /* Synchronous gate: the localStorage mirror answers before
     IndexedDB opens, so "off" means zero writes from the first
     card. No mirror yet = default on (owner decision 2026-12-28).
     The prefs store is authoritative once read and re-syncs it. */
  let enabledCache = (() => {
    try {
      const v = localStorage.getItem(MIRROR_KEY);
      return v === null ? true : v === "1";
    } catch { return true; }
  })();
  let prefsLoaded = false;
  let dbPromise = null;
  let queue = Promise.resolve();
  const seenThisSession = new Set();

  const pad = (n) => String(n).padStart(2, "0");
  const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => dayOf(new Date());
  const monthOfDay = (day) => day.slice(0, 7);
  /* First day still kept as detail: 13 months back, month-aligned
     so a month is never half detail / half aggregate. */
  function retainFromDay(now = new Date()) {
    const d = new Date(now.getFullYear(), now.getMonth() - (RETAIN_MONTHS - 1), 1);
    return dayOf(d);
  }
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cleanRepo = (s) => {
    const v = String(s || "").trim();
    return /^[\w.-]+\/[\w.-]+$/.test(v) ? v.slice(0, 120) : "";
  };
  const cleanWord = (s, cap = 40) => String(s || "").trim().slice(0, cap);

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error("no indexedDB")); return; }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("events"))
          db.createObjectStore("events", { keyPath: "id" });
        if (!db.objectStoreNames.contains("daily"))
          db.createObjectStore("daily", { keyPath: "id" });
        if (!db.objectStoreNames.contains("prefs"))
          db.createObjectStore("prefs", { keyPath: "key" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("open failed"));
      req.onblocked = () => reject(new Error("open blocked"));
    }).catch((e) => { dbPromise = null; throw e; });
    return dbPromise;
  }
  const reqDone = (r) => new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  const txDone = (tx) => new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("tx aborted"));
  });
  async function readAll(store) {
    const db = await openDb();
    return reqDone(db.transaction(store, "readonly").objectStore(store).getAll());
  }
  async function readPref(key) {
    const db = await openDb();
    const row = await reqDone(
      db.transaction("prefs", "readonly").objectStore("prefs").get(key));
    return row ? row.value : undefined;
  }
  function mirror(v) {
    enabledCache = !!v;
    try { localStorage.setItem(MIRROR_KEY, v ? "1" : "0"); } catch { /* private mode */ }
  }

  /* Load authoritative prefs once; until then the mirror gates. */
  const ready = (async () => {
    try {
      const v = await readPref("enabled");
      if (typeof v === "boolean") mirror(v);
      prefsLoaded = true;
      prune().catch(() => {});
    } catch { prefsLoaded = true; /* storage unavailable: stay silent */ }
    return enabledCache;
  })();

  function blankAgg(id) {
    return { id, views: 0, searches: 0, activeDays: 0,
      star: 0, fork: 0, comment: 0, follow: 0,
      languages: {}, channels: {} };
  }
  function bumpAgg(agg, ev) {
    if (ev.type === "view") {
      agg.views += 1;
      if (ev.language) agg.languages[ev.language] = (agg.languages[ev.language] || 0) + 1;
      if (ev.channel) agg.channels[ev.channel] = (agg.channels[ev.channel] || 0) + 1;
    } else if (ev.type === "search") agg.searches += 1;
    else if (ACTIONS.includes(ev.type)) agg[ev.type] += 1;
  }

  /* One write path. Serialised so rapid swiping cannot race the
     daily aggregate. Off = return before touching IndexedDB. */
  function enqueue(fn) {
    queue = queue.then(fn, fn);
    return queue;
  }
  function record(ev) {
    if (!enabledCache) return Promise.resolve(false);
    const run = async () => {
      await ready;
      if (!enabledCache) return false;
      const db = await openDb();
      const tx = db.transaction(["events", "daily"], "readwrite");
      const events = tx.objectStore("events");
      const daily = tx.objectStore("daily");
      const existing = await reqDone(events.get(ev.id));
      if (existing) { await txDone(tx).catch(() => {}); return false; }
      events.put(ev);
      const dayId = "d:" + ev.day;
      const row = (await reqDone(daily.get(dayId))) || blankAgg(dayId);
      const wasActive = row.views + row.searches + row.star + row.fork +
        row.comment + row.follow > 0;
      bumpAgg(row, ev);
      if (!wasActive) row.activeDays = 1;
      daily.put(row);
      await txDone(tx);
      return true;
    };
    return enqueue(run).catch(() => false);
  }

  function recordView(item, channel) {
    if (!enabledCache || !item) return;
    const repo = cleanRepo(item.full_name);
    if (!repo) return;
    const day = today();
    const key = day + "|" + repo.toLowerCase();
    if (seenThisSession.has(key)) return;
    seenThisSession.add(key);
    record({ id: `view|${day}|${repo.toLowerCase()}`, type: "view", day,
      repo, language: cleanWord(item.language), channel: cleanWord(channel, 30) });
  }
  function recordAction(type, item, login) {
    if (!enabledCache || !ACTIONS.includes(type)) return;
    const day = today();
    const repo = cleanRepo(item?.full_name);
    const who = cleanWord(login || item?.owner, 60);
    /* Star/fork/follow are once-per-target-per-day; comments can
       repeat, so they carry a random suffix. No comment text. */
    const suffix = type === "comment"
      ? "|" + Math.random().toString(36).slice(2, 10) : "";
    record({ id: `${type}|${day}|${(repo || who).toLowerCase()}${suffix}`,
      type, day, repo, who,
      language: cleanWord(item?.language), channel: "" });
  }
  function recordSearch() {
    if (!enabledCache) return;
    const day = today();
    record({ id: `search|${day}|${Math.random().toString(36).slice(2, 10)}`,
      type: "search", day, repo: "", language: "", channel: "" });
  }

  /* 13-month retention: detail + day rows older than the window
     fold into one monthly aggregate row, then are deleted. The
     monthly row is built from the day rows (the same numbers the
     events produced), so totals never double-count. */
  async function prune(now = new Date()) {
    if (!enabledCache) return { folded: 0 }; /* off = zero writes */
    const from = retainFromDay(now);
    const [events, daily] = await Promise.all([readAll("events"), readAll("daily")]);
    const oldDays = daily.filter((r) => r.id.startsWith("d:") && r.id.slice(2) < from);
    const oldEvents = events.filter((e) => e.day < from);
    if (!oldDays.length && !oldEvents.length) return { folded: 0 };
    const byMonth = new Map();
    for (const r of oldDays) {
      const mid = "m:" + monthOfDay(r.id.slice(2));
      const agg = byMonth.get(mid) || blankAgg(mid);
      for (const k of ["views", "searches", "activeDays", ...ACTIONS])
        agg[k] += Number(r[k]) || 0;
      for (const map of ["languages", "channels"])
        for (const [k, v] of Object.entries(r[map] || {}))
          agg[map][k] = (agg[map][k] || 0) + (Number(v) || 0);
      byMonth.set(mid, agg);
    }
    const db = await openDb();
    const tx = db.transaction(["events", "daily"], "readwrite");
    const dailyStore = tx.objectStore("daily");
    for (const [mid, add] of byMonth) {
      const cur = (await reqDone(dailyStore.get(mid))) || blankAgg(mid);
      for (const k of ["views", "searches", "activeDays", ...ACTIONS])
        cur[k] = (Number(cur[k]) || 0) + add[k];
      for (const map of ["languages", "channels"]) {
        cur[map] = cur[map] || {};
        for (const [k, v] of Object.entries(add[map]))
          cur[map][k] = (cur[map][k] || 0) + v;
      }
      dailyStore.put(cur);
    }
    for (const r of oldDays) dailyStore.delete(r.id);
    const eventStore = tx.objectStore("events");
    for (const e of oldEvents) eventStore.delete(e.id);
    await txDone(tx);
    return { folded: oldEvents.length };
  }

  function setEnabled(on, clearData) {
    mirror(on); /* gate flips synchronously, before any queued write */
    return enqueue(() => setEnabledNow(on, clearData));
  }
  async function setEnabledNow(on, clearData) {
    const db = await openDb();
    const tx = db.transaction(["events", "daily", "prefs"], "readwrite");
    if (!on && clearData) {
      tx.objectStore("events").clear();
      tx.objectStore("daily").clear();
      seenThisSession.clear();
    }
    tx.objectStore("prefs").put({ key: "enabled", value: !!on });
    await txDone(tx);
    return enabledCache;
  }
  /* Full clear: events/daily/prefs all empty, switch back to the
     default (on). Verified by read-back before reporting done. */
  function clearAll() { return enqueue(clearAllNow); }
  async function clearAllNow() {
    const db = await openDb();
    const tx = db.transaction(["events", "daily", "prefs"], "readwrite");
    tx.objectStore("events").clear();
    tx.objectStore("daily").clear();
    tx.objectStore("prefs").clear();
    await txDone(tx);
    seenThisSession.clear();
    try { localStorage.removeItem(MIRROR_KEY); } catch { /* noop */ }
    enabledCache = true;
    const [e, d, p] = await Promise.all(
      [readAll("events"), readAll("daily"), readAll("prefs")]);
    return e.length === 0 && d.length === 0 && p.length === 0;
  }
  function deleteYear(year) { return enqueue(() => deleteYearNow(year)); }
  async function deleteYearNow(year) {
    const y = String(year);
    if (!/^\d{4}$/.test(y)) return false;
    const [events, daily] = await Promise.all([readAll("events"), readAll("daily")]);
    const db = await openDb();
    const tx = db.transaction(["events", "daily"], "readwrite");
    for (const e of events) if (e.day.startsWith(y + "-"))
      tx.objectStore("events").delete(e.id);
    for (const r of daily)
      if (r.id.startsWith("d:" + y + "-") || r.id.startsWith("m:" + y + "-"))
        tx.objectStore("daily").delete(r.id);
    await txDone(tx);
    for (const k of [...seenThisSession]) if (k.startsWith(y + "-"))
      seenThisSession.delete(k);
    return true;
  }
  async function exportData() {
    const [events, daily, prefs] = await Promise.all(
      [readAll("events"), readAll("daily"), readAll("prefs")]);
    return { app: "gitgit", kind: "selftrack", exportedDay: today(),
      note: "Local self-tracking export. Stored only on your device.",
      events, daily, prefs };
  }

  /* ---- stats ---- */
  function sumRows(rows) {
    const out = blankAgg("");
    for (const r of rows) {
      for (const k of ["views", "searches", "activeDays", ...ACTIONS])
        out[k] += Number(r[k]) || 0;
      for (const map of ["languages", "channels"]) {
        for (const [k, v] of Object.entries(r[map] || {}))
          out[map][k] = (out[map][k] || 0) + (Number(v) || 0);
      }
    }
    return out;
  }
  const topOf = (map, n = 5) => Object.entries(map || {})
    .sort((a, b) => b[1] - a[1]).slice(0, n);
  async function stats() {
    await ready;
    await prune().catch(() => {});
    const daily = await readAll("daily");
    const now = new Date();
    const t = today();
    const monday = new Date(now); /* week starts Monday */
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const weekFrom = dayOf(monday);
    const monthFrom = t.slice(0, 8) + "01";
    const dayRows = daily.filter((r) => r.id.startsWith("d:"));
    const inRange = (from) => dayRows.filter((r) => r.id.slice(2) >= from);
    const years = [...new Set(daily.map((r) => r.id.slice(2, 6))
      .filter((y) => /^\d{4}$/.test(y)))].sort().reverse();
    const yearRows = (y) => daily.filter((r) => r.id.slice(2, 6) === y);
    const byMonth = {};
    for (const r of yearRows(String(now.getFullYear()))) {
      const m = r.id.slice(2, 9);
      byMonth[m] = (byMonth[m] || 0) + (Number(r.views) || 0);
    }
    return {
      enabled: enabledCache,
      today: sumRows(inRange(t)),
      week: sumRows(inRange(weekFrom)),
      month: sumRows(inRange(monthFrom)),
      all: sumRows(daily),
      years,
      year: sumRows(yearRows(String(now.getFullYear()))),
      yearName: String(now.getFullYear()),
      activeMonth: topOf(byMonth, 1)[0] || null,
      hasData: daily.length > 0,
    };
  }

  /* ---- tracking page (mounted inside Settings) ---- */
  function mount(el, opts = {}) {
    const zh = opts.zh !== false;
    const L = zh ? {
      note: "只存在这台设备上，不上传、运营看不到。关掉就停记；清空浏览器数据也会清掉这里。搜索只记次数，不记搜了什么。",
      today: "今天", week: "本周", month: "本月", viewed: "看过的项目",
      activeDays: "活跃天数", searches: "搜索次数",
      langs: "常看语言", channels: "常看分区", actions: "我的动作",
      star: "星标", fork: "复刻", comment: "评论", follow: "关注",
      empty: "还没有记录。正常刷一会儿，这里就会有你的回顾。",
      off: "自我追踪已关掉，停记中。已有记录还在下面，可以导出或清空。",
      annual: "年度卡", annualNote: "本地生成，不上传。保存成图片后由你决定发不发。",
      saveCard: "保存年度卡图片", exportJson: "导出 JSON",
      clearYear: "按年删除", clearAll: "清空全部记录",
      confirmClear: "确定清空全部自我追踪记录？删掉不能恢复，开关会回到默认开。",
      confirmYear: (y) => `确定删除 ${y} 年的自我追踪记录？删掉不能恢复。`,
      done: "已清空", yearDone: (y) => `已删除 ${y} 年记录`,
      topLang: "最爱语言", topChannel: "最爱分区", activeMonth: "最活跃月份",
      yearViewed: "今年看过", none: "暂无",
    } : {
      note: "Stored only on this device. Never uploaded; the operator cannot see it. Turning it off stops recording; clearing browser data clears this too. Searches are counted, never stored.",
      today: "Today", week: "This week", month: "This month", viewed: "Repos viewed",
      activeDays: "Active days", searches: "Searches",
      langs: "Top languages", channels: "Top partitions", actions: "Your actions",
      star: "Stars", fork: "Forks", comment: "Comments", follow: "Follows",
      empty: "Nothing yet. Browse a little and your recap will appear here.",
      off: "Self-tracking is off and recording has stopped. Existing records are below; export or clear them anytime.",
      annual: "Year card", annualNote: "Generated locally, never uploaded. Save the image and share only if you choose.",
      saveCard: "Save year card image", exportJson: "Export JSON",
      clearYear: "Delete by year", clearAll: "Clear all records",
      confirmClear: "Clear all self-tracking records? This cannot be undone; the switch returns to default on.",
      confirmYear: (y) => `Delete self-tracking records for ${y}? This cannot be undone.`,
      done: "Cleared", yearDone: (y) => `Deleted ${y} records`,
      topLang: "Top language", topChannel: "Top partition", activeMonth: "Most active month",
      yearViewed: "Viewed this year", none: "—",
    };
    const channelLabel = (id) => (opts.channelLabels || {})[id] || id;
    const stat = (label, value) =>
      `<div class="st-stat"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;
    const rank = (title, pairs, labelFn) => `
      <div class="st-block"><h4>${esc(title)}</h4>${pairs.length ? pairs.map(([k, v]) => {
        const max = pairs[0][1] || 1;
        return `<div class="st-rank"><span class="st-rank-name">${esc(labelFn ? labelFn(k) : k)}</span>
          <span class="st-bar"><i style="width:${Math.max(6, Math.round(v / max * 100))}%"></i></span>
          <span class="st-rank-n">${esc(v)}</span></div>`;
      }).join("") : `<p class="legal rec-note">${esc(L.none)}</p>`}</div>`;

    el.innerHTML = `<p class="legal rec-note" aria-busy="true">${zh ? "正在读取本机记录…" : "Reading local records…"}</p>`;
    return stats().then((s) => {
      if (!el.isConnected) return s;
      const topLang = topOf(s.year.languages, 1)[0];
      const topChan = topOf(s.year.channels, 1)[0];
      el.innerHTML = `
        <p class="legal rec-note">${esc(L.note)}</p>
        ${s.enabled ? "" : `<p class="legal rec-note st-off">${esc(L.off)}</p>`}
        ${s.hasData ? "" : `<p class="legal rec-note">${esc(L.empty)}</p>`}
        <div class="st-grid">
          ${stat(L.today + " · " + L.viewed, s.today.views)}
          ${stat(L.week + " · " + L.viewed, s.week.views)}
          ${stat(L.month + " · " + L.viewed, s.month.views)}
          ${stat(L.month + " · " + L.activeDays, s.month.activeDays)}
          ${stat(zh ? "累计活跃天数" : "Active days total", s.all.activeDays)}
          ${stat(L.searches, s.all.searches)}
        </div>
        ${rank(L.langs, topOf(s.all.languages))}
        ${rank(L.channels, topOf(s.all.channels), channelLabel)}
        <div class="st-block"><h4>${esc(L.actions)}</h4>
          <div class="st-grid st-grid-4">
            ${stat(L.star, s.all.star)}${stat(L.fork, s.all.fork)}
            ${stat(L.comment, s.all.comment)}${stat(L.follow, s.all.follow)}
          </div></div>
        <div class="st-block"><h4>${esc(L.annual)} · ${esc(s.yearName)}</h4>
          <div class="st-year-card" id="stYearCard">
            <div class="st-year-brand">gitgit</div>
            <div class="st-year-big">${esc(s.year.views)}<span>${esc(L.yearViewed)}</span></div>
            <div class="st-year-rows">
              <div><span>${esc(L.topLang)}</span><strong>${esc(topLang ? topLang[0] : L.none)}</strong></div>
              <div><span>${esc(L.topChannel)}</span><strong>${esc(topChan ? channelLabel(topChan[0]) : L.none)}</strong></div>
              <div><span>${esc(L.activeDays)}</span><strong>${esc(s.year.activeDays)}</strong></div>
              <div><span>${esc(L.activeMonth)}</span><strong>${esc(s.activeMonth ? s.activeMonth[0] : L.none)}</strong></div>
              <div><span>${esc(L.star)} / ${esc(L.fork)} / ${esc(L.comment)}</span>
                <strong>${esc(s.year.star)} / ${esc(s.year.fork)} / ${esc(s.year.comment)}</strong></div>
            </div>
          </div>
          <p class="legal rec-note">${esc(L.annualNote)}</p>
          <button class="settings-row-btn" id="stSaveCard">${esc(L.saveCard)}</button>
        </div>
        <div class="st-block"><h4>${esc(zh ? "数据管理" : "Your data")}</h4>
          <button class="settings-row-btn" id="stExport">${esc(L.exportJson)}</button>
          ${s.years.length ? `<div class="st-year-del">
            <label>${esc(L.clearYear)}
              <select id="stYearSel">${s.years.map((y) =>
                `<option value="${esc(y)}">${esc(y)}</option>`).join("")}</select></label>
            <button class="copy-btn" id="stDeleteYear">${esc(zh ? "删除这一年" : "Delete year")}</button>
          </div>` : ""}
          <button class="settings-row-btn row-danger" id="stClearAll">${esc(L.clearAll)}</button>
        </div>`;
      const toast = opts.toast || (() => {});
      const ask = opts.confirmSheet ||
        ((title) => Promise.resolve(confirm(title)));
      el.querySelector("#stExport")?.addEventListener("click", async () => {
        const data = await exportData();
        const blob = new Blob([JSON.stringify(data, null, 2)],
          { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `gitgit-selftrack-${today()}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      });
      el.querySelector("#stClearAll")?.addEventListener("click", async () => {
        if (!await ask(L.confirmClear)) return;
        const ok = await clearAll();
        toast(ok ? L.done : (zh ? "没清干净，再试一次" : "Clear failed, try again"));
        if (opts.onChange) opts.onChange();
        mount(el, opts);
      });
      el.querySelector("#stDeleteYear")?.addEventListener("click", async () => {
        const y = el.querySelector("#stYearSel")?.value;
        if (!y || !await ask(L.confirmYear(y))) return;
        await deleteYear(y);
        toast(L.yearDone(y));
        mount(el, opts);
      });
      el.querySelector("#stSaveCard")?.addEventListener("click", () => {
        const c = document.createElement("canvas");
        c.width = 1080; c.height = 1350;
        const g = c.getContext("2d");
        const dark = document.documentElement.dataset.theme !== "light";
        g.fillStyle = dark ? "#000000" : "#ffffff";
        g.fillRect(0, 0, 1080, 1350);
        g.fillStyle = dark ? "#ffffff" : "#0a0a0a";
        g.font = "700 72px Georgia, serif";
        g.fillText("gitgit", 84, 150);
        g.font = "400 40px sans-serif";
        g.fillStyle = dark ? "#a3a3a3" : "#595959";
        g.fillText(`${s.yearName} · ${L.annual}`, 84, 220);
        g.fillStyle = dark ? "#ffffff" : "#0a0a0a";
        g.font = "800 220px sans-serif";
        g.fillText(String(s.year.views), 84, 500);
        g.font = "400 44px sans-serif";
        g.fillStyle = dark ? "#a3a3a3" : "#595959";
        g.fillText(L.yearViewed, 84, 575);
        const rows = [
          [L.topLang, topLang ? topLang[0] : L.none],
          [L.topChannel, topChan ? channelLabel(topChan[0]) : L.none],
          [L.activeDays, String(s.year.activeDays)],
          [L.activeMonth, s.activeMonth ? s.activeMonth[0] : L.none],
          [`${L.star} / ${L.fork} / ${L.comment}`,
            `${s.year.star} / ${s.year.fork} / ${s.year.comment}`],
        ];
        rows.forEach(([k, v], i) => {
          const y = 720 + i * 110;
          g.font = "400 40px sans-serif";
          g.fillStyle = dark ? "#a3a3a3" : "#595959";
          g.fillText(k, 84, y);
          g.font = "700 48px sans-serif";
          g.fillStyle = dark ? "#ffffff" : "#0a0a0a";
          g.fillText(String(v), 560, y);
        });
        c.toBlob((blob) => {
          if (!blob) return;
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `gitgit-${s.yearName}-card.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }, "image/png");
      });
      return s;
    }).catch((err) => {
      try { console.error("selftrack mount failed", err); } catch { /* noop */ }
      el.innerHTML = `<p class="legal rec-note">${zh
        ? "这台设备的浏览器存储不可用，自我追踪暂时记不了。"
        : "Browser storage is unavailable on this device, so self-tracking cannot record."}</p>`;
    });
  }

  window.GitGitSelfTrack = {
    ready,
    enabled: () => enabledCache,
    recordView, recordAction, recordSearch,
    setEnabled, clearAll, deleteYear, exportData, stats, mount,
    _internals: { DB_NAME, RETAIN_MONTHS, retainFromDay, dayOf },
  };
})();

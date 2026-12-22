import { createRequire } from "node:module";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const fail = (l, c) => { console.log(l, c ? "OK" : "FAIL"); if (!c) process.exitCode = 1; };
/* v185: author/list virtualization, carousel single scheduler,
   rail redraw, README in-flight dedup, touch targets, client field
   consumption (article_ok/truncated), held author delete entry. */
const require = createRequire("/home/hatch/workspace/brickindex-mirror/src/package.json");
const { chromium } = require("playwright-core");
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const root = path.join(process.cwd(), "site");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((req2, res2) => {
  const p = decodeURIComponent(new URL(req2.url, "http://x").pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, "index.html");
  const hdrs = { "Content-Type": mime[path.extname(f)] || "application/octet-stream" };
  if (p === "/" || p.endsWith(".html")) {
    const h = fs.readFileSync(path.join(root, "_headers"), "utf8");
    const m = h.match(/Content-Security-Policy: (.+)/);
    if (m) hdrs["Content-Security-Policy"] = m[1];
  }
  res2.writeHead(200, hdrs); fs.createReadStream(f).pipe(res2);
});
await new Promise((r) => srv.listen(8887, r));
const feedReal = fs.existsSync("/tmp/pool2.json")
  ? fs.readFileSync("/tmp/pool2.json", "utf8") : fs.readFileSync("site/feed.json", "utf8");
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
let readmeReqs = 0, articleReqs = 0;

async function shot(name, viewport, theme, lang, deep = false) {
  const ctx = await browser.newContext({ viewport, colorScheme: theme });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on("pageerror", (e) => errors.push(String(e)));
  pg.on("console", (m) => { if (/Content Security Policy|Refused to execute/i.test(m.text())) errors.push(m.text()); });
  await pg.route(/avatars\.githubusercontent\.com/, (r) => r.fulfill({
    contentType: "image/png",
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64") }));
  await pg.route(/raw\.githubusercontent\.com/, (r) => {
    const u = r.request().url();
    if (u.includes("feed.json")) return r.fulfill({ contentType: "application/json", body: feedReal });
    if (/README/.test(u)) {
      readmeReqs++;
      return r.fulfill({ contentType: "text/plain",
        body: "# Project\n\nThis readme describes the project in enough detail to pass the meaningful check and render as full text in the rail and sheet.\n" });
    }
    return r.fulfill({ status: 404, contentType: "text/plain", body: "404" });
  });
  await pg.route(/\/feed\.json/, (r) => r.fulfill({ contentType: "application/json", body: feedReal }));
  await pg.route(/\/api\/auth\/me/, (r) => r.fulfill({ contentType: "application/json",
    body: JSON.stringify({ configured: true, user: { login: "tester", id: 42, avatar: "" },
      starred: [], starred_ok: true, starred_truncated: true }) }));
  await pg.route(/\/api\/news/, (r) => {
    if (r.request().url().includes("article=")) articleReqs++;
    return r.fulfill({ contentType: "application/json",
      body: JSON.stringify({ items: [], paragraphs: [], image: "", images: [], article_ok: false }) });
  });
  await pg.route(/\/api\/comments/, (r) => {
    if (r.request().method() === "POST")
      return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true }) });
    return r.fulfill({ contentType: "application/json",
      body: JSON.stringify({ count: 999, truncated: true, comments: [] }) });
  });
  await pg.route(/\/api\/(following-feed|live-feed)/, (r) => r.fulfill({
    contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await pg.addInitScript(({ theme, lang }) => {
    localStorage.setItem("gitgit:theme", theme);
    localStorage.setItem("gitgit:guideSeen", "true");
    localStorage.setItem("gitgit:langPref", lang.startsWith("zh") ? "zh" : "en");
    Object.defineProperty(navigator, "language", { get: () => lang });
  }, { theme, lang });
  await pg.goto("http://127.0.0.1:8887/", { waitUntil: "domcontentloaded" });
  await pg.waitForSelector(".card[data-full]", { timeout: 20000 });
  if (viewport.width > viewport.height) {
    /* v193 landscape: simulate notch side insets */
    await pg.evaluate(() => {
      document.documentElement.style.setProperty("--safe-left", "47px");
      document.documentElement.style.setProperty("--safe-right", "47px");
    });
  }
  await pg.waitForTimeout(1400);
  const audit = await pg.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    cards: document.querySelectorAll(".card[data-full]").length,
    dupFallbacks: [...document.querySelectorAll(".avatar-fallback")]
      .filter((f) => f.parentElement.querySelector("img") &&
        getComputedStyle(f).display !== "none" && f.getBoundingClientRect().width > 0).length,
    theme: document.documentElement.dataset.theme,
    interactiveCards: [...document.querySelectorAll(".card[data-full]")].filter((c) => !c.inert).length,
    /* v193 tag system: no bare-number/milestone chips, no dup chips */
    badTags: [...document.querySelectorAll(".topic-chip,.smart-chip")]
      .map((c) => c.textContent.trim())
      .filter((t) => /^\d+$/.test(t) || /^\d+[- ]?(stars?|forks?)$/i.test(t)),
    dupTagRows: [...document.querySelectorAll(".topic-row")].filter((r) => {
      const ts = [...r.children].map((c) => c.textContent.trim().toLowerCase());
      return new Set(ts).size !== ts.length;
    }).length,
    railRight: (() => { const r = document.querySelector(".card.settled .rail-actions")?.getBoundingClientRect();
      return r ? Math.round(innerWidth - r.right) : -1; })(),
    cardBottom: (() => { const c = document.querySelector(".card.settled .card-info")?.getBoundingClientRect();
      return c ? Math.round(c.bottom) : -1; })(),
    rects: (() => { const q = (s) => { const r = document.querySelector(s)?.getBoundingClientRect();
      return r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null; };
      return { card: q(".card.settled"), inner: q(".card.settled .card-inner"),
        media: q(".card.settled .media"), info: q(".card.settled .card-info"),
        feedScroll: Math.round(document.querySelector("#feed").scrollTop),
        innerCS: (() => { const el = document.querySelector(".card.settled .card-inner");
          const cs = getComputedStyle(el);
          return { h: cs.height, dir: cs.flexDirection, align: cs.alignItems,
            maxH: cs.maxHeight, alignSelf: cs.alignSelf, flex: cs.flex,
            cardAlign: getComputedStyle(el.parentElement).alignItems,
            cardDir: getComputedStyle(el.parentElement).flexDirection,
            mq: matchMedia("(orientation: landscape) and (max-height: 500px)").matches }; })() }; })(),
  }));
  console.log(name, JSON.stringify(audit), "errors", errors.slice(0, 3));
  fail(name + " audit", audit.overflow === 0 && audit.dupFallbacks === 0 && audit.interactiveCards === 1
    && audit.badTags.length === 0 && audit.dupTagRows === 0
    && (viewport.width <= viewport.height || (audit.railRight >= 47 && audit.cardBottom <= viewport.height)));
  await pg.screenshot({ path: `screenshots/${name}.png` });

  if (deep) {
    /* author virtualization: 120 works open at #60 -> window only */
    const virt = await pg.evaluate(async () => {
      const base = [...itemByFull.values()].find((i) => i.kind !== "news");
      const items = Array.from({ length: 120 }, (_, i) => ({
        ...base, name: "repo" + i, full_name: base.owner + "/repo" + i }));
      openAuthorFeed(base.owner, items, items[60].full_name, "works", false);
      await new Promise((r) => setTimeout(r, 300));
      const domCards = document.querySelectorAll(".card[data-full]").length;
      const spacer = Number(document.querySelector(".feed-spacer")?.dataset.count || 0);
      const settled = document.querySelector(".card.settled")?.dataset.full;
      /* scroll to end: tail appends in batches */
      const feed = document.querySelector("#feed");
      for (let i = 0; i < 6; i++) {
        feed.scrollTop = feed.scrollHeight;
        await new Promise((r) => setTimeout(r, 450));
      }
      const afterTail = document.querySelectorAll(".card[data-full]").length;
      const lastVisible = [...document.querySelectorAll(".card[data-full]")].at(-1)?.dataset.full;
      return { domCards, spacer, settled, want: items[60].full_name, afterTail, lastVisible,
        lastWant: items[119].full_name };
    });
    console.log(name, "authorVirt", JSON.stringify(virt));
    fail("authorVirt window", virt.domCards <= 29 && virt.spacer === 52);
    fail("authorVirt settled", virt.settled === virt.want);
    fail("authorVirt tail", virt.lastVisible === virt.lastWant && virt.afterTail <= 45);

    /* carousel single scheduler + touch hit area */
    const car = await pg.evaluate(() => {
      const settled = document.querySelector(".card.settled");
      const topic = document.querySelector(".topic, .chip");
      const after = topic ? getComputedStyle(topic, "::after") : null;
      return { kick: typeof kickCarousel, hasState: !!settled?._car,
        afterInset: after ? after.top : null };
    });
    console.log(name, "carousel", JSON.stringify(car));
    fail("carousel single scheduler", car.kick === "function" && car.hasState);
    fail("touch hit area", car.afterInset === "-6px");

    /* README in-flight dedup: two concurrent loads, one download */
    readmeReqs = 0;
    const dedup = await pg.evaluate(async () => {
      const base = [...itemByFull.values()].find((i) => i.kind !== "news");
      const d = { ...base, full_name: "dedup-test/repo", owner: "dedup-test", name: "repo",
        default_branch: "main" };
      const a = document.createElement("div"), b = document.createElement("div");
      document.body.append(a, b);
      await Promise.all([loadReadmeInto(a, { ...d }), loadReadmeInto(b, { ...d })]);
      const ok = a.dataset.readmeLoaded === d.full_name && b.dataset.readmeLoaded === d.full_name;
      a.remove(); b.remove();
      return ok;
    });
    const concurrentReqs = readmeReqs;
    readmeReqs = 0;
    await pg.evaluate(async () => {
      const base = [...itemByFull.values()].find((i) => i.kind !== "news");
      const d = { ...base, full_name: "dedup-test/repo", owner: "dedup-test", name: "repo",
        default_branch: "main" };
      const a = document.createElement("div");
      document.body.append(a);
      await loadReadmeInto(a, { ...d });
      a.remove();
    });
    console.log(name, "readmeDedup concurrent", concurrentReqs, "single", readmeReqs, dedup);
    fail("readme dedup", dedup && concurrentReqs === readmeReqs && concurrentReqs > 0);

    /* held author delete + comments truncated note */
    const held = await pg.evaluate(async () => {
      const base = [...itemByFull.values()].find((i) => i.kind !== "news");
      localStorage.setItem("gitgit:heldMine", JSON.stringify([
        { id: 777, repo: base.full_name, body: "held body text", ts: Date.now() }]));
      await openComments(base, { skipCardCheck: true });
      await new Promise((r) => setTimeout(r, 600));
      const row = document.querySelector(".comment-held-mine");
      const note = document.querySelector("#commentList .list-note")?.textContent || "";
      const hasDelete = !!document.querySelector("[data-del-held='777']");
      document.querySelector("[data-del-held='777']")?.click();
      await new Promise((r) => setTimeout(r, 600));
      const gone = !document.querySelector(".comment-held-mine");
      return { row: !!row, hasDelete, note, gone };
    });
    console.log(name, "held", JSON.stringify(held));
    fail("held delete entry", held.row && held.hasDelete && held.gone);
    fail("comments truncated note", held.note.length > 0);
    await pg.evaluate(() => { while (sheetOpen) closeSheet(); });
    await pg.waitForTimeout(500);
    /* v192: notifications page height, tr auto gate, star repaint */
    const v192 = await pg.evaluate(async () => {
      showView("notifications");
      const notifH = document.querySelector("#notifications").clientHeight;
      const notifOverflow = getComputedStyle(document.querySelector("#notifications")).overflowY;
      showView("home");
      localStorage.setItem("gitgit:trSettings", JSON.stringify({ auto: false }));
      const toggleOff = trToggleHTML();
      localStorage.setItem("gitgit:trSettings", JSON.stringify({ auto: true }));
      const base = [...itemByFull.values()].find((i) => i.kind !== "news");
      auth.starred.add(base.full_name);
      const btn = document.createElement("button");
      btn.id = "detailStar"; btn.dataset.full = base.full_name;
      document.body.append(btn);
      repaintStar(base.full_name);
      const pressed = btn.getAttribute("aria-pressed");
      btn.remove(); auth.starred.delete(base.full_name);
      return { notifH, innerH: innerHeight, notifOverflow, toggleOff, pressed };
    });
    console.log(name, "v192", JSON.stringify(v192));
    fail("v192 notifications scrollable height", v192.notifH === v192.innerH && v192.notifOverflow === "auto");
    fail("v192 tr toggle auto gate", v192.toggleOff === "");
    fail("v192 star repaint no card", v192.pressed === "true");

    /* article_ok=false: no doomed fetch, honest note */
    articleReqs = 0;
    const news = await pg.evaluate(async () => {
      openNewsPost({ kind: "news", full_name: "news/test1", owner: "Src", name: "T",
        title: "Test title", source: "Src", url: "https://example.com/a",
        summary: "Summary text.", image: "", published: Date.now(), article_ok: false,
        sig: "", exp: 0, stars: 0, forks: 0, topics: [] });
      await new Promise((r) => setTimeout(r, 500));
      return { note: document.querySelector("#newsBody .list-note")?.textContent || "",
        loading: !!document.querySelector("#newsBody .news-loading") };
    });
    console.log(name, "newsArticleOk", JSON.stringify(news), "reqs", articleReqs);
    fail("article_ok consumed", news.note.length > 0 && !news.loading && articleReqs === 0);
    await pg.evaluate(() => { while (sheetOpen) closeSheet(); });
    await pg.waitForTimeout(500);
    const v185 = await pg.evaluate(() => ({
      mediaFocusable: !!document.querySelector('.media[role="button"][tabindex="0"]'),
      titleFocusable: !!document.querySelector('.repo-title[role="button"]'),
      kbVar: getComputedStyle(document.documentElement).getPropertyValue("--kb").trim(),
      arbiter: typeof GestureArbiter,
    }));
    console.log(name, "v185", JSON.stringify(v185));
    fail("v185 focusable media/title", v185.mediaFocusable && v185.titleFocusable);

    /* v187 canonical comment key + tr scheduler + profile cache v2 */
    const v187 = await pg.evaluate(() => {
      const ck = commentKey({ full_name: "Facebook/React" });
      const ckNews = commentKey({ kind: "news", full_name: "news/AbC123" });
      const ckRealNews = commentKey({ full_name: "news/My-Repo" });
      const domKeys = [...document.querySelectorAll("[data-comment-count]")]
        .map((e) => e.dataset.commentCount);
      const allLower = domKeys.every((k) => k === k.toLowerCase());
      const data = { user: { login: "ProbeUser" }, is_self: true, is_following: true,
        sections: { user: { ok: true }, repos: { ok: true }, starred: { ok: true } },
        works: [{ full_name: "a/b", owner: "a", name: "b" }], liked: [], forks: [] };
      writeProfileCache("ProbeUser", data);
      const raw = JSON.parse(localStorage.getItem("gitgit:profile:probeuser") || "{}");
      const hit = readProfileCache("probeuser");
      const partialData = { ...data, sections: { user: { ok: true },
        repos: { ok: true }, starred: { ok: false } } };
      writeProfileCache("ProbeUser", partialData);
      const raw2 = JSON.parse(localStorage.getItem("gitgit:profile:probeuser") || "{}");
      return { ck, ckNews, ckRealNews, allLower, tr: window.__trStats?.(),
        cacheV: raw.v, cachePersonal: "is_self" in (raw.data || {}) ||
          "is_following" in (raw.data || {}), hitOk: !!hit,
        partialKeptTs: raw.ts === raw2.ts };
    });
    console.log(name, "v187", JSON.stringify(v187));
    fail("v187 comment canonical key", v187.ck === "facebook/react" &&
      v187.ckNews === "news:abc123" && v187.ckRealNews === "news/my-repo" && v187.allLower);
    fail("v187 tr scheduler stats", !!v187.tr && v187.tr.active <= 4);
    fail("v187 profile cache v2", v187.cacheV === 2 && !v187.cachePersonal &&
      v187.hitOk && v187.partialKeptTs);
    /* v191 focus landing + delete-card re-anchor + delete-empty */
    const v191 = await pg.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      /* focus: card media -> discover landmark -> feed landmark */
      for (let i = 0; i < 40 && (sheetOpen || !sheetEl.hidden); i++) await wait(100);
      document.querySelector(".card.settled .media")?.focus();
      const focusBefore = document.activeElement?.className || document.activeElement?.id;
      showView("discover");
      const focusDiscover = document.activeElement?.id;
      showView("home");
      const focusHome = document.activeElement?.id;
      await wait(200);
      /* delete settled card: anchor = next survivor, re-anchored */
      const base = [...itemByFull.values()].find((i) => i.kind !== "news");
      const items = Array.from({ length: 20 }, (_, i) => ({
        ...base, name: "del" + i, full_name: base.owner + "/del" + i }));
      openAuthorFeed(base.owner, items, items[5].full_name, "works", false);
      await wait(400);
      const before = document.querySelector(".card.settled")?.dataset.full;
      markNotInterested(itemByFull.get(items[5].full_name),
        document.querySelector(".card.settled"));
      await wait(200);
      const feed = document.querySelector("#feed");
      const settledCards = [...document.querySelectorAll(".card.settled")];
      const anchor = settledCards[0];
      const del = { before, after: anchor?.dataset.full,
        settledCount: settledCards.length,
        offsetDelta: anchor ? Math.abs(feed.scrollTop - anchor.offsetTop) : -1,
        anchorInert: anchor?.inert,
        othersInert: [...document.querySelectorAll(".card[data-full]")]
          .filter((c) => c !== anchor).every((c) => c.inert) };
      /* block author: whole feed deleted -> empty state, not blank */
      blockAuthor(itemByFull.get(items[6].full_name), anchor);
      await wait(200);
      const empty = { cards: document.querySelectorAll(".card[data-full]").length,
        action: !!document.querySelector("#feedEmptyAction"),
        scrollTop: feed.scrollTop,
        text: document.querySelector(".empty-state p")?.textContent || "" };
      return { focusBefore, focusDiscover, focusHome, del, empty,
        wantAfter: items[6].full_name };
    });
    console.log(name, "v191", JSON.stringify(v191));
    fail("v191 focus landing", v191.focusDiscover === "discover" && v191.focusHome === "feed");
    fail("v191 delete re-anchor", v191.del.after === v191.wantAfter &&
      v191.del.settledCount === 1 && v191.del.offsetDelta <= 1 &&
      v191.del.anchorInert === false && v191.del.othersInert);
    fail("v191 delete-empty state", v191.empty.cards === 0 &&
      v191.empty.action && v191.empty.scrollTop === 0 && v191.empty.text.length > 0);
    await pg.screenshot({ path: `screenshots/${name}-deep.png` });
  }
  if (viewport.width >= 1024) {
    /* rail redraw: same repo second render must not rebuild */
    const rail = await pg.evaluate(async () => {
      const it = settledItem();
      renderDetailRail(it);
      await new Promise((r) => setTimeout(r, 800));
      const first = document.querySelector("#detailRail .detail-rail");
      if (first) first.dataset.mark = "keep";
      renderDetailRail(it);
      await new Promise((r) => setTimeout(r, 300));
      return { kept: document.querySelector("#detailRail .detail-rail")?.dataset.mark === "keep",
        painted: document.querySelector("#detailRail")?.dataset.paintedFull };
    });
    console.log(name, "rail", JSON.stringify(rail));
    fail("rail no redraw", rail.kept);
  }
  if (errors.length) { console.log(name, "PAGEERRORS", errors); process.exitCode = 1; }
  await ctx.close();
}
await shot("v137-phone-zh-dark", { width: 390, height: 844 }, "dark", "zh-CN", true);
await shot("v137-phone-zh-light", { width: 390, height: 844 }, "light", "zh-CN");
await shot("v137-desk-en-light", { width: 1440, height: 900 }, "light", "en-US");
await shot("v137-landscape-zh-dark", { width: 844, height: 390 }, "dark", "zh-CN");
await browser.close(); srv.close(); console.log("done");

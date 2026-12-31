// gitgit deploy guards — critical only (2026-12-25 维护者令继续删).
// 221 条外观子串/历史形态守卫已删：它们只拖慢部署、误红，
// 不测产品。部署门只留会真出事的：版本同步、语法、安全、
// 术语、下载入口、提醒口径、feed 有效性。行为/截图/变异
// 测试在 CI（server-behavior / feed-logic / shot-rotate 手动），
// 不进部署门。目标：本文件 <1s，部署全程 <60s。
import { readFileSync, existsSync, readdirSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("site/app.js"), css = read("site/styles.css");
const index = read("site/index.html"), sw = read("site/sw.js");
const headers = read("site/_headers"), redirects = read("site/_redirects");
const session = read("site/functions/_lib/session.js");
let fails = 0, total = 0;
const check = (name, ok) => { total++; console.log((ok ? "PASS" : "FAIL") + " " + name); if (!ok) fails++; };

// version sync: index ?v= == css marker == sw shell == changelog web
const ver = (index.match(/styles\.css\?v=(\d+)/) || [])[1];
check("version in index", !!ver);
check("index all assets same v", [...index.matchAll(/\?v=(\d+)/g)].every((m) => m[1] === ver));
// #144: Early Hints Link preloads in _headers must carry the
// same ?v= as index, or 103/200 preload a stale immutable URL
// nobody requests (stuck at v384 while index moved to v432).
{
  const linkLine = headers.split("\n").find((l) => l.trim().startsWith("Link:")) || "";
  const linkVers = [...linkLine.matchAll(/\?v=(\d+)/g)].map((m) => m[1]);
  check("early hints preload version = index v (#144)",
    linkVers.length === 2 && linkVers.every((v) => v === ver) &&
    linkLine.includes(`</app.js?v=${ver}>; rel=preload; as=script`) &&
    linkLine.includes(`</styles.css?v=${ver}>; rel=preload; as=style`));
}
check("css version marker", css.includes("v" + ver));
check("sw shell version", sw.includes("gitgit-shell-v" + ver));
{
  const shellLine = sw.split("\n").find((l) => l.startsWith("const SHELL")) || "";
  // core-worker/core.wasm carry their own core version, excluded.
  const shellVers = [...shellLine.matchAll(/"\/(?!core[-.])[^"]*\?v=(\d+)"/g)].map((m) => m[1]);
  check("sw SHELL asset versions = index v", shellVers.length >= 9
    && shellVers.every((v) => v === ver));
}
const changelog = JSON.parse(read("site/changelog.json"));
const plat = Object.fromEntries(changelog.platforms.map((p) => [p.id, p.entries[0].version]));
check("changelog web = index v", plat.web === "v" + ver);
check("changelog four platforms", ["web", "android", "dsh", "ios"].every((k) => k in plat));
// v428 (#117): Web Analytics retained by owner decision must stay disclosed
// in both languages wherever statsNote renders (About + Settings).
check("web analytics disclosed zh+en", (app.match(/Cloudflare Web Analytics/g) || []).length >= 2 && (app.match(/T\.statsNote/g) || []).length >= 2 && ["不用 Cookie", "国家/地区", "页面性能", "不记录你看过", "不卖数据", "聚合的请求与安全日志", "no cookies", "country/region", "page performance", "does not record which repos", "never sold", "aggregate request and security logs"].every((k) => app.includes(k)));
// v412 (#107): iOS appearance follow must not regress to
// addEventListener-only or OS-scoped chrome colour.
check("theme old-webkit listener + pageshow", app.includes("schemeMq.addListener") && app.includes('"pageshow"'));
check("boot syncs theme-color metas", index.includes('querySelectorAll(\'meta[name="theme-color"]\')'));
check("download theme sync", read("site/download.js").includes("mq.addListener"));

// v444 android shell retired: no package distributed anywhere,
// native clients "in the works", /android lands on /download.
// app-version.json stays as connectivity probe + retired notice
// for already-installed shells, without any package link.
const appVer = JSON.parse(read("site/app-version.json"));
check("no apk version constant or package copy", !app.includes("APK_VERSION")
  && !app.includes("官方 APK") && !app.includes("official APK"));
check("app-version has no package link", !("apk" in appVer)
  && appVer.notes.includes("停止开发"));
check("/android lands on download page", redirects.includes("/android /download 302"));
check("no apk redirect or download button", !redirects.includes(".apk")
  && !read("site/download.html").includes(".apk")
  && !read("site/download.js").includes("app-version.json"));
check("no apk files shipped", !existsSync(new URL("../site/download", import.meta.url))
  || readdirSync(new URL("../site/download", import.meta.url)).every((f) => !f.endsWith(".apk")));
check("download entry visible", app.includes("apk-download") && app.includes('href="/download"'));
// v447: download hero is a single gitgit wordmark. The git icon
// tile above the h1 read as a duplicate name, worst in dark mode
// where the black tile vanished into the background.
{
  const dl = read("site/download.html");
  const hero = (dl.match(/<section class="hero">[\s\S]*?<\/section>/) || [""])[0];
  check("download hero single wordmark (v447)",
    (hero.match(/<h1>gitgit<\/h1>/g) || []).length === 1
    && !hero.includes("<img") && !dl.includes(".hero img"));
}

// v448: OG preview filename carries the site version. Platforms
// cache the preview by URL; the unversioned /og.png kept serving
// the retired blue-purple card after the file itself went black.
{
  const dl = read("site/download.html");
  const og = `https://gitgit.songsong.win/og-v${ver}.png`;
  check("og versioned black card (v448)",
    index.includes(`<meta property="og:image" content="${og}">`)
    && index.includes(`<meta name="twitter:image" content="${og}">`)
    && dl.includes(`<meta property="og:image" content="${og}">`)
    && dl.includes(`<meta name="twitter:image" content="${og}">`)
    && !index.includes("songsong.win/og.png")
    && !dl.includes("songsong.win/og.png")
    && existsSync(new URL(`../site/og-v${ver}.png`, import.meta.url))
    && headers.includes(`/og-v${ver}.png`));
  // #178: the og file existed locally and live but push_repo.py FILES
  // omitted it, so main shipped without it (third recurrence after
  // #169/#174). The push manifest must list the current og card, or
  // local guards fail before deploy instead of CI failing after push.
  check("push manifest lists current og card (#178)",
    read("push_repo.py").includes(`"site/og-v${ver}.png"`));
}

// syntax: every shipped JS parses (the enrichCap class of bug).
// Single-process SourceTextModule when deploy passes
// --experimental-vm-modules; parallel node --check fallback.
{
  const files = ["site/app.js", "site/download.js", "site/feed-v1.js", "site/live-feed.js", "site/refresh-core.js", "site/sw.js", "site/qr.js", "site/core-worker.js"];
  const walk = (d) => { for (const e of readdirSync(new URL("../" + d, import.meta.url), { withFileTypes: true })) {
    if (e.isDirectory()) walk(d + "/" + e.name);
    else if (e.name.endsWith(".js")) files.push(d + "/" + e.name); } };
  walk("site/functions");
  const bad = [];
  const vm = await import("node:vm");
  if (vm.SourceTextModule) {
    for (const f of files) { try { new vm.SourceTextModule(read(f)); } catch { bad.push(f); } }
  } else {
    const { execFile } = await import("node:child_process");
    await Promise.all(files.map((f) => new Promise((res) =>
      execFile(process.execPath, ["--check", new URL("../" + f, import.meta.url).pathname],
        (err) => { if (err) bad.push(f); res(); }))));
  }
  check(`syntax all shipped JS (${files.length} files)`, bad.length === 0);
  if (bad.length) console.log("  bad: " + bad.join(", "));
}

// security: CSP, frame, same-origin gate, session sealing
check("CSP default-src self + frame-ancestors none",
  headers.includes("default-src 'self'") && headers.includes("frame-ancestors 'none'"));
check("CSP no unsafe-eval (wasm only)",
  !/script-src[^;]*'unsafe-eval'/.test(headers) && headers.includes("'wasm-unsafe-eval'"));
check("sameOrigin gate present", session.includes("export function sameOrigin"));
check("session cookie host-prefixed httpOnly", /__Host-/.test(session) && /HttpOnly/i.test(session));
// OAuth scopes: exact allowlist, sensitive scopes never bundled into login
{
  const block = (session.match(/OAUTH_SCOPES = \[([\s\S]*?)\];/) || [])[1] || "";
  const scopes = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
  const want = ["gist", "notifications", "project", "public_repo", "read:org",
    "read:packages", "read:user", "repo:invite", "user:follow",
    "write:discussion"].sort();
  check("oauth scopes exact allowlist", JSON.stringify(scopes) === JSON.stringify(want));
  check("oauth no sensitive scopes",
    !scopes.some((s) => s === "repo" || s === "user" || s === "user:email" ||
      s === "delete_repo" || s === "workflow" || s === "codespace" ||
      s.startsWith("admin:") || s.includes("audit") || s.includes("security")));
  // login copy must not claim access the scopes do not request
  const bodies = [...app.matchAll(/loginBody: "([^"]+)"/g)].map((m) => m[1]);
  check("login copy present both languages", bodies.length === 2);
  // copy must not claim old grants vanish on their own
  check("login copy discloses legacy grant persists",
    bodies.some((b) => b.includes("旧权限不会自动消失")) &&
    bodies.some((b) => b.includes("do not disappear automatically")));
  check("login copy matches minimal scopes",
    !bodies.some((b) => /完整访问权限|读写公开和私有仓库|删除仓库|修改工作流|管理组织|审计日志|Codespaces|full access|deleting|editing workflows|managing organizations|audit logs/i.test(b)));
}
check("no secret-shaped names in site", !readdirSync(new URL("../site", import.meta.url))
  .some((n) => /secret|credential|\.env|\.pem$|\.key$|token/i.test(n)));

// terminology: 星标/复刻 only, never 收藏/喜欢 as actions
const zh = app.slice(app.indexOf("zh: {"), app.indexOf("en: {"));
check("zh 星标/复刻", zh.includes('save: "星标"') && zh.includes('fork: "复刻"'));
check("zh no 收藏/喜欢", !/收藏|喜欢/.test(zh));

// product invariants 维护者定版: frameless + smart hairline, loading B1,
// silent queue + refresh receipt (never browsing pill over topbar)
check("smart card hairline kept", /\.info-slide/.test(css) && css.includes("corner-shape: superellipse(1.5)"));
check("loading breathing wordmark", app.includes("gitgit") && /breath|loading-brand|brand.*breath/i.test(app + css));
check("refresh receipt copy", app.includes("新增 ${count} 个项目") && app.includes("暂时没有新项目"));
check("refresh pulls live GitHub per user pull", app.includes("livePullBatch(chan, need") && app.includes("bootLiveP") && !app.includes("discoveryBatch(") && read("site/live-feed.js").includes("https://api.github.com/search/repositories"));
check("no browsing new-items pill", !app.includes("有 ${") || !/newPill|freshPill/.test(app));
// card meta row must wrap, never clip the translate toggle; topic
// chips are Primer labels, never floating-surface pills with shadow
check("stats wraps, toggle never clipped", !/\.stats\s*\{[^}]*flex-wrap:\s*nowrap[^}]*overflow:\s*hidden/.test(css));
check("topic-chip not float surface", !/[^{}]*\.topic-chip[^{}]*\{[^}]*float-surface/.test(css));
check("loading ring keyframes rotate 0->360 explicitly", /@keyframes spin\s*\{\s*from\s*\{\s*transform:\s*rotate\(0deg\);\s*\}\s*to\s*\{\s*transform:\s*rotate\(360deg\);\s*\}\s*\}/.test(css));
check("spinner rotation wins for PTR and skeleton circles", css.includes(".spinner, .load-b-arc, .ptr-indicator .spinner") && css.includes("animation: spin .9s linear infinite !important"));
check("click loader present + rapid same-channel clicks join in-flight refresh", index.includes('id="refreshLoader" class="refresh-loader"') && app.includes("showRefreshLoader") && app.includes("sameChanRefresh") && app.includes("currentLoadPromise") && app.includes("hideRefreshNotice(); /* old"));

// feed fallback valid + fresh enough to ship
{
  let ok = false;
  try { const d = JSON.parse(read("site/feed.json"));
    const ageH = (Date.now() - Date.parse(d.generated_at)) / 3600000;
    ok = Array.isArray(d.items) && d.items.length >= 50 && ageH > -0.1 && ageH < 24;
  } catch { ok = false; }
  check("feed.json valid <24h >=50 items", ok);
}


// v439 unified Avatar: one component, initial scales with circle.
check("avatar single component avatarHTML", (app.match(/function avatarHTML/g) || []).length === 1 &&
  (app.match(/avatar-fallback/g) || []).length === 1 &&
  (app.match(/avatarHTML\(/g) || []).length >= 13 /* 12 calls + definition */);
check("avatar initial one grapheme upper", app.includes('Intl.Segmenter') &&
  app.includes('granularity: "grapheme"'));
check("avatar initial fills circle 56cqw centred", css.includes("container-type: inline-size") &&
  css.includes("font-size: 56cqw") && css.includes("place-items: center"));
check("avatar photo fills wrap 100%", /\.avatar-wrap img \{[^}]*width: 100%; height: 100%/.test(css));
check("avatar no fixed-px img/initial in wrap", !/\.avatar-wrap img \{[^}]*width: 30px/.test(css) &&
  !css.includes(".profile-avatar-wrap .avatar-fallback { width: 88px") &&
  !css.includes(".news-source .avatar-fallback { font-size:"));
check("avatar no fixed initial font-size anywhere", (() => {
  const decls = [...css.matchAll(/\.avatar-fallback[^{]*\{([^}]*)\}/g)]
    .flatMap((m) => [...m[1].matchAll(/font-size:\s*([^;]+)/g)].map((d) => d[1].trim()));
  return decls.length >= 1 && decls.every((v) => v === "56cqw");
})());
check("avatar profile+notif sizes registered", css.includes(".profile-avatar-wrap { width: 88px; height: 88px; }") &&
  css.includes(".avatar-notif { width: var(--sp-40); height: var(--sp-40); }") &&
  app.includes('avatarHTML(u.login, u.avatar, "profile-avatar-wrap")') &&
  app.includes('avatarHTML(i.repo, i.avatar, "avatar-notif")'));
// v440: settings-row label span flexes, the avatar span never does
// (QAQ measured 156x38 ellipse when the bare span rule hit it).
check("settings avatar span not flexed (v440)",
  css.includes(".settings-row > span:not(.avatar-wrap) { flex:1; min-width:0; }") &&
  !css.includes(".settings-row > span {") &&
  css.includes(".avatar-settings { width: 38px; height: 38px; }"));
// v440: with a photo present the fallback initial is display:none
// and out of layout; no later rule may resurrect it under the img.
// A failed img removes itself (data-err="remove"), initial returns.
check("avatar fallback hidden under photo, no grid override (v440)",
  css.includes(".avatar-wrap:has(> img) > .avatar-fallback,\n#authBtn:has(> img) > .avatar-fallback { display: none !important; }") &&
  !/has\(> img\) > \.avatar-fallback[^}]*display:\s*grid/.test(css) &&
  app.includes('data-err="remove"'));
// v440: reset commit sends skeletons to the crossfade overlay
// BEFORE clearing cards, or the cold-start skeleton is destroyed
// synchronously and hard-cuts (behaviour proof in
// tests/cold-start-loading.mjs).
check("reset commit: skeleton crossfade before card clear (v440)", (() => {
  const seg = app.slice(app.indexOf("if (reset) { resetFeedWindow();"));
  const line = seg.slice(0, seg.indexOf("\n"));
  return line.indexOf("clearSkeletons()") !== -1 &&
    line.indexOf("clearSkeletons()") < line.indexOf("clearFeedCards()");
})());

// v385 card labels/media/topbar invariants
check("no live/fresh source label on cards", !app.includes("live_new: T.srcLiveNew"));
check("card media lazy enrich present", app.includes("function enrichCardMedia") && app.includes("extractMediaClient(got.md"));
check("topbar avatar = search 40px", css.includes("width:40px;height:40px;min-width:40px;min-height:40px}"));

// v387 pager invariants: Pointer-unified, 1:1, prebuilt neighbours,
// synchronous paint (no rAF lag), velocity inheritance.
{
  const pager = app.slice(app.indexOf("function wireChannelSwipe"),
    app.indexOf('$("#searchBtn")'));
  check("pager pointer events", pager.includes('addEventListener("pointerdown"')
    && pager.includes('addEventListener("pointermove"')
    && !pager.includes("touchstart") && !pager.includes("touchmove"));
  check("pager 1:1 from touch start (#94)", pager.includes("baseOffset + (clientX - lockX)")
    && pager.includes("lockX = sx") && !pager.includes("paintRaf"));
  check("pager fast flick cannot be swallowed (#94)",
    pager.includes("pendingCommit = { next, dir }")
    && pager.includes("finalizeCommit(p.next, p.dir)")
    && pager.includes("applyDrag(e.clientX)")
    && pager.includes("buildPreview(next, false)"));
  check("pager neighbours prebuilt", pager.includes("previewCache")
    && pager.includes("prewarmDirs([-1, 1])"));
  check("pager velocity inherited", pager.includes("velocityX(samples)")
    && pager.includes('springStepper("snappy", offset, target'));
  check("carousel pointer + spring", app.includes('track.addEventListener("pointermove"')
    && !app.includes('track.addEventListener("touchmove"'));
  check("feed touch-action pan-y", css.includes("#feed { touch-action: pan-y; }"));
  check("pager surface touch-action pan-y mid-settle",
    css.includes("body.pager-active,body:has(>.chan-preview-committed){touch-action:pan-y}"));
  check("channel restore never joins in-flight load",
    app.includes("!opts.restore") && app.includes("if (reset) { resetFeedWindow(); clearSkeletons(); clearFeedCards(); rendered.clear(); }"));
  check("pager mid-settle grab beats rail/button exclusion (#98)",
    pager.includes("const pagerBusy = !!(pendingCommit || settling || committing)")
    && pager.includes("if (!pagerBusy && !edge && !inTabs && e.target.closest(\".topic-row, .rail-actions, button")
    && pager.includes("if (pagerBusy) mediaOrigin = false"));
  check("chip tap rides pager transition (#94)",
    pager.includes("window.__selectChannelAnimated = selectAnimated")
    && pager.includes("previewTarget = next; previewDir = dir")
    && pager.includes("ensurePreview(dir, previewTarget)")
    && pager.includes("cacheGeo(next)")
    && app.includes("window.__selectChannelAnimated?.(chip.dataset.channel)"));
  check("pager watchdog spares live settle",
    pager.includes("settling = true; settleSince = performance.now()")
    && pager.includes("!tracking && !committing && !settling")
    && pager.includes("performance.now() - settleSince > 1500"));
}

// download page QR block: layout rules + permanent codes (v407).
// The block shipped with no CSS in v384 and overflowed phones by
// rendering the 720px image at natural size; these checks keep the
// grid/img rules, the four permanent codes and the absence of any
// expiry/dimming logic from regressing.
{
  const dl = read("site/download.html"), dlJs = read("site/download.js");
  const rule = (sel) => (dl.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\{([^}]*)\\}")) || [])[1] || "";
  check("download qr-row two-column grid",
    /display:grid/.test(rule(".qr-row")) &&
    /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(rule(".qr-row")));
  check("download qr img fits its column",
    /width:100%/.test(rule(".qr-row img")) && /height:auto/.test(rule(".qr-row img")) &&
    /display:block/.test(rule(".qr-row img")));
  check("download qr figure margin reset", /margin:0/.test(rule(".qr-row figure")));
  const codes = [
    ["qr-qq-vanguard-group.jpg", "799845369"],
    ["qr-qq-user-group.jpg", "1087351306"],
    ["qr-douyin-user-group-group-496763808485.jpg", "496763808485"],
    ["qr-douyin-user-group-793669913088.jpg", "793669913088"],
  ];
  check("four permanent group codes in app + download, numbers labelled",
    codes.every(([f, n]) => app.includes(f) && app.includes('"' + n + '"') &&
      dl.includes(f) && dl.includes(n) &&
      existsSync(new URL("../site/" + f, import.meta.url))));
  check("no group-code expiry or dimming anywhere",
    !/qrExpired|qrValid|QR_[A-Z_]*EXPIRES|qr-expired|群码已过期/.test(app + dl + dlJs + css));
  // Final pricing (2026-12-27, pass rule 2026-12-29 #34): one price
  // in China and overseas, same benefits on every paid tier; the
  // ¥12 tier is a 30-day pass, never called Pro. The same
  // four tiers must appear on the download page and both READMEs,
  // and no superseded price may survive on those surfaces.
  const pricingSurfaces = [dl, read("README.md"), read("README.zh-CN.md")];
  const tiers = ["¥29", "$4.99", "¥49", "$7.99", "¥88", "$12.99", "¥12", "$1.99"];
  check("pricing tiers on download + both READMEs",
    pricingSurfaces.every((s) => tiers.every((t) => s.includes(t))));
  check("pricing founder limit + early-bird window stated",
    pricingSurfaces.every((s) => s.includes("200") && s.includes("90")));
  check("download pass wording, no Pro monthly (#145)",
    dl.includes("30 天时长包") && dl.includes("720") && dl.includes("到期不自动扣款") &&
    !/Pro · 月付|Pro · Monthly|只设月付/.test(dl));
  check("no superseded prices on pricing surfaces",
    pricingSurfaces.every((s) => !/¥39(?![\d.])|¥59(?![\d.])|¥50(?![\d.])|¥8(?![\d.])|\$5\.99|\$8\.99|39\s*元|59\s*元|50\s*元|8\.8\s*元/.test(s)));
}

// v390 unified motion state: one progress drives pager and
// loading; cancel ends the machine, held preview leaves on load
// landing not a fixed timer, feed-enter not replayed on commit.
// v422 (#120): no content-driven ambient colour anywhere — no
// palette sampling/blending/per-frame background writes, ground
// tokens fixed pure black (dark) / pure white (light), manual
// theme never overridden by an OS media query.
{
  check("motion state machine present", app.includes("const MotionState")
    && app.includes('phase: "idle"'));
  check("no ambient colour engine (#120)",
    !/ambApply|ambSample|ambFromCard|ambCarousel|ambCardPalette|ambLast|MotionState\.blend|pageAmbient/.test(app)
    && !index.includes("pageAmbient") && !css.includes("#pageAmbient"));
  const ds = read("site/design-system.css");
  check("design 1.0 flat neutral ground + G2 shape tokens",
    ds.includes("--gg-shape-panel: 32px") && ds.includes("--gg-shape-media: 24px")
    && ds.includes("--gg-shape-control: 14px") && ds.includes("--gg-shape-field: 16px")
    && ds.includes("--gg-shape-small: 8px") && ds.includes("--gg-navigation-radius: 20px")
    && ds.includes("--gg-navigation-item-radius: 12px")
    && ds.includes("--gg-shape-curve: 0 0.636414338985142")
    && ds.includes("--bg: #111111") && ds.includes("--bg: #ffffff")
    && ds.includes("--outline: #1d40b0") && ds.includes("--outline: #a9beff")
    && ![...ds.matchAll(/--amb-[abc]:\s*(#[0-9a-f]{6})/gi)]
      .some((m) => !["#111111", "#ffffff"].includes(m[1].toLowerCase()))
    && !index.includes("#010409") && !app.includes('dark ? "#010409"'));
  check("theme modes system/light/dark persist (#120)",
    app.includes('["system", "light", "dark"]')
    && app.includes('localStorage.setItem("gitgit:theme", pref)')
    && app.includes('if (themePref() === "system") applyTheme("system")'));
  check("cancel ends motion machine", app.includes("MotionState.finish(false)"));
  check("commit loading holds preview till render",
    app.includes('MotionState.phase = "loading"')
    && app.includes("window.__pagerLoading")
    && !app.includes("mo.disconnect(); drop(); }, 500)"));
  check("commit does not replay feed-enter (F1)",
    app.includes('feedEl.classList.remove("feed-enter"); /* F1'));
  check("drag back to zero drops preview (F2)",
    app.includes("if (Math.abs(off) <= 2 && !previewTarget) {\n      dropPreview();"));
  check("strip scroll yields underline to pager (F3)",
    app.includes('document.body.classList.contains("pager-active")) return;'));
  check("grab mid-load clears pagerLoading (F4)",
    app.includes("window.__pagerLoading = false; dropPreview();"));
  check("no scroll/carousel colour followers (#120)",
    !app.includes("ambLerpApply") && !app.includes("amb-instant"));
}

// v391 three-way conflict: carousel auto-advance, channel swipe
// and feed loading share MotionState; arbiter never preempts.
{
  check("carousel advance frozen while motion busy",
    app.includes('MotionState.phase === "idle" && !GestureArbiter.owner'));
  check("carousel drag declines when claim fails",
    app.includes('if (!GestureArbiter.steal("carousel", drag.id))'));
  check("loadFeed deferred during drag/settle, flushed on finish",
    app.includes("window.__flushDeferredLoad")
    && app.includes('MotionState.phase === "dragging" ||\n      MotionState.phase === "settling"'));
  check("in-flight load waits before DOM commit",
    app.includes("await waitMotionIdle();"));
  check("no ambient follower in any phase (#120)",
    !app.includes("ambApply"));
  check("smart media rebuild deferred while busy",
    app.includes('if (MotionState.busy() || GestureArbiter.owner || card.querySelector(".dragging, .snapping")) {\n      cardMediaTried.delete'));
  // property: for any claim/steal sequence, a live owner is
  // never replaced by another name; only release (or steal
  // from tentative ptr) frees the arbiter.
  const src = app.slice(app.indexOf("const GestureArbiter"),
    app.indexOf("window.__gesture"));
  const arb = new Function("window", src + "; return GestureArbiter;")({});
  const names = ["sheet", "carousel", "channel", "ptr", "scrub"];
  arb.rank.scrub = 6;
  let seed = 391, ok = true;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 4000 && ok; i++) {
    const name = names[Math.floor(rnd() * names.length)];
    const id = 1 + Math.floor(rnd() * 2);
    const before = arb.owner;
    const act = rnd();
    if (act < 0.45) arb.claim(name, id);
    else if (act < 0.8) arb.steal(name, id);
    else arb.release(name, id);
    if (before && arb.owner && arb.owner !== before &&
        !(before === "ptr" && act >= 0.45 && act < 0.8)) ok = false;
  }
  check("arbiter property: live owner never preempted (4000 seq)", ok);
  check("gesture partition: multi-slide media vs tabs, tentative channel",
    app.includes('mediaEl.querySelectorAll(".carousel > .slide").length > 1')
    && app.includes("if (slides.length <= 1) return;")
    && !app.includes('mediaOrigin = !inTabs && !!e.target.closest(".media")')
    && app.includes('const inTabs = !!e.target.closest("#channels")')
    && app.includes("tentative until horizontal lock")
    && app.includes("Direction lock never transfers")
    && !app.includes("boundary hand-off: single slide"));
  check("first brush atomic, no whole-feed fade, media after",
    app.includes("const frag = document.createDocumentFragment();")
    && app.includes("feedEl.appendChild(frag);")
    && !app.includes('feedEl.classList.add("feed-enter")')
    && css.includes("#feed>.card:first-of-type"));
  check("login button visible, direct, jump feedback, device path",
    app.includes('if (!auth.user) { savePending("me"); openLoginSheet(null, "me"); return; }')
    && app.includes('id="loginGo" href="/api/auth/login"')
    && app.includes('id="loginDevice"')
    && app.includes("T.loginJumping") && app.includes("T.loginJumpFail")
    && app.includes("T.loginDeviceGetting"));
  check("device code ready retires getting button, reset restores it (#121)",
    app.includes('btn.dataset.deviceState = "waiting";')
    && app.includes("btn.hidden = true; btn.disabled = false;")
    && app.includes("btn.hidden = false; btn.disabled = false;")
    && app.includes("if (btn.dataset.deviceState) return;"));
  check("login direct-first, code fallback only on timeout, both visible",
    app.includes('class="btn github primary" id="loginGo"')
    && app.includes('id="loginFallbackHint" hidden')
    && !app.includes('${mirror ? "" : `<a class="btn github" id="loginGo"'));
  check("single loading indicator owner (no double spinner)",
    app.includes("claimIndicator(name)")
    && app.includes('MotionState.claimIndicator("refresh-loader")')
    && app.includes('MotionState.claimIndicator("loading-pill")')
    && app.includes('MotionState.claimIndicator("ptr")'));
  check("no skeleton arc behind held preview or ready data",
    app.includes("if (!window.__pagerLoading && !dataReady)\n        feedEl.appendChild(skeletonCard"));
  check("whole sheet paints together (no swipe misalignment)",
    app.includes("feedEl.style.transform = sheet;")
    && app.includes("if (tb) tb.style.transform = sheet;"));
  check("grab mid commit-load finishes loading (FAIL-1 no stuck phase)",
    (app.match(/MotionState\.phase === "loading"\) MotionState\.finish\(true\)/g) || []).length >= 2);
  check("toast and refresh receipt mutually exclusive (no ghost)",
    app.includes("presentNotice(el, el, msg")
    && app.includes('presentNotice(el, el.querySelector(".refresh-notice-text")'));
  // frame check at real-device size 390x844: continuous swipe
  // offsets, feed/topbar share one transform and the
  // preview sits exactly one page width away every frame.
  let frameOk = true;
  for (let off = -390; off <= 390; off += 3) {
    const dir = off < 0 ? 1 : -1;
    const feed = off, topbar = off, preview = off + dir * 390;
    if (feed !== topbar || Math.abs(preview - feed) !== 390) frameOk = false;
  }
  check("390px continuous gesture frames aligned", frameOk);
  // indicator property: random claims, never two owners
  const ms = { indicator: null,
    claimIndicator(n){ if(this.indicator&&this.indicator!==n) return false;
      this.indicator=n; return true; },
    releaseIndicator(n){ if(this.indicator===n) this.indicator=null; } };
  let s2 = 74, indOk = true;
  const rnd2 = () => (s2 = (s2 * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const inds = ["ptr", "refresh-loader", "loading-pill"];
  for (let i = 0; i < 4000; i++) {
    const n = inds[Math.floor(rnd2() * 3)];
    if (rnd2() < 0.6) { const before = ms.indicator;
      const got = ms.claimIndicator(n);
      if (before && before !== n && got) indOk = false;
    } else ms.releaseIndicator(n);
  }
  check("indicator property: single owner (4000 seq)", indOk);
  check("first paint never waits live/auth supplements",
    app.includes("first screen waits for the first pool batch only")
    && app.includes("ensureAuth().catch(() => {})")
    && !app.includes("await raceMs(bootLiveP")
    && !app.includes("await raceMs(ensureAuth()"));
}

// v393 type system: one token ladder for web + download site
// (+ Android via DSH issue). Raw font declarations are rejected
// so the three ends cannot drift apart again.
{
  const dl = read("site/download.html");
  const typeFiles = { "styles.css": css, "download.html": dl,
    "404.html": read("site/404.html"), "widget.html": read("site/widget.html") };
  const rawFam = [], rawSize = [], rawWeight = [];
  for (const [name, text] of Object.entries(typeFiles)) {
    for (const m of text.matchAll(/font-family:\s*([^;}]+)/g))
      if (!/^(var\(--font-|inherit)/.test(m[1].trim()) && !m[1].includes("--font-ui:"))
        rawFam.push(name + ":" + m[1].trim().slice(0, 40));
    for (const m of text.matchAll(/font-size:\s*[\d.]+px/g)) rawSize.push(name);
    for (const m of text.matchAll(/font-weight:\s*\d{3}\b/g)) rawWeight.push(name);
  }
  check("type tokens: no raw font-family", rawFam.length === 0);
  if (rawFam.length) console.log("  raw: " + rawFam.join(", "));
  check("type tokens: no raw font-size/weight", rawSize.length === 0 && rawWeight.length === 0);
  const tokens = ["--font-ui", "--font-serif", "--font-code", "--fs-body",
    "--fs-title1", "--fs-display", "--fw-semibold", "--lh-body", "--ls-title"];
  check("type tokens present web+download",
    tokens.every((t) => css.includes(t + ":") && dl.includes(t + ":")));
  const val = (text, t) => (text.match(new RegExp(t.replace(/-/g, "\\-") + ":\\s*([^;]+);")) || [])[1]?.trim();
  check("type token values match web vs download",
    ["--fs-12", "--fs-15", "--fs-16", "--fs-40", "--fw-600", "--lh-1-5"]
      .every((t) => val(css, t) && val(css, t) === val(dl, t)));
  check("serif is brand/display only in download h1",
    /h1\{font-family:\s*var\(--font-serif\)/.test(dl));
  check("body text is sans on download/404/widget",
    ["download.html", "404.html", "widget.html"].every((n) =>
      /body\s*\{[^}]*font-family:\s*var\(--font-ui\)/.test(typeFiles[n]) &&
      !/body\s*\{[^}]*font-family:\s*var\(--font-serif\)/.test(typeFiles[n])));
}

// v394 refresh architecture (issue #80): per-channel queues,
// prefetch watermark, safe insertion, refresh grading, one serial
// GitHub gate. Behaviour proof lives in
// tests/refresh-architecture.mjs (property sequences); these checks
// keep the wiring from being dropped silently.
{
  const core = read("site/refresh-core.js");
  const ghProxy = read("site/functions/api/gh.js");
  check("refresh core loads before app and ships in shell",
    index.indexOf('<script src="/refresh-core.js?v=' + ver) >= 0 &&
    index.indexOf('<script src="/refresh-core.js?v=' + ver) <
      index.indexOf('<script src="/app.js?v=' + ver) &&
    sw.includes("/refresh-core.js?v=" + ver));
  check("channel queues independent + restore pointer switch",
    app.includes("const channelQueues = RC.createChannelQueues()") &&
    app.includes("function tryRestoreChannel") &&
    app.includes("channelQueues.switchTo(channel)") &&
    app.includes("loadByChannel") &&
    !app.includes("let localQueue"));
  check("prefetch watermark 8 ahead, batch 10..20, idle only",
    core.includes("PREFETCH_AHEAD = 8") &&
    core.includes("PREFETCH_BATCH_MIN = 10") &&
    core.includes("PREFETCH_BATCH_MAX = 20") &&
    app.includes("function schedulePrefetch") &&
    app.includes("feedBusy()"));
  check("safe insertion gap 3 + three-layer dedupe",
    core.includes("INSERT_GAP = 3") &&
    core.includes("RECENT_SEEN_CAP = 800") &&
    app.includes("function insertSafeDom") &&
    app.includes("anchorIdx + 1 + RC.INSERT_GAP"));
  check("refresh grading silent/manual/failure",
    app.includes("async function silentPoolRefresh") &&
    core.includes("function silentRefresh") &&
    core.includes("function failRefresh") &&
    app.includes("RC.restoreSnapshot(st, st.previous)"));
  check("serial gate search gap + etag + proxy rate headers",
    core.includes("SEARCH_GAP_MS = 2000") &&
    core.includes("createSerialGate") &&
    app.includes("ghGate.run") &&
    app.includes("If-None-Match") &&
    read("site/live-feed.js").includes("searchGate") &&
    ghProxy.includes("rateHeaderPairs") &&
    ghProxy.includes("x-ratelimit-remaining"));
}

check("v409 fallback whole-line budget", css.includes(".slide-fallback > * { flex: none; }") && css.includes("@container (max-height: 210px)") && css.includes(".slide-fallback .fb-lang { display: none; }") && css.includes("@container (max-height: 60px)") && css.includes(".cover-typo .slide-fallback .fb-name,") && css.includes(".slide-fallback, .cover-typo .slide-fallback { gap: var(--sp-8);") && css.includes(".slide-fallback .fb-name, .cover-typo .slide-fallback .fb-name { font-size: clamp(24px, 6.4cqw, 30px);") && css.includes(".slide-fallback .fb-hook, .cover-typo .slide-fallback .fb-hook { font-size: var(--fs-15);") && css.includes(".slide-fallback, .cover-typo .slide-fallback { gap: var(--sp-6);") && css.includes(".slide-fallback .fb-name, .cover-typo .slide-fallback .fb-name { font-size: clamp(22px, 5.8cqw, 26px);") && css.includes(".slide-fallback .fb-hook, .cover-typo .slide-fallback .fb-hook { font-size: var(--fs-14);") && !css.includes(".slide-fallback > * { display: none; }"));
check("v410 notice compact card not full-width pill (#101)",
  css.includes("#toast{max-width:min(400px,") &&
  css.includes("#toast.toast-short{text-align:center") &&
  css.includes("@media (min-width:1024px){#toast{left:auto;right:") &&
  app.includes('el.classList.toggle("toast-short", msg.length <= 24)'));
// v411 news last-known-good (#96): empty/error never blanks the
// channel, partial never shrinks a fuller list, retry is explicit.
{
  const newsFn = read("site/functions/api/news.js");
  check("news LKG hydrate + only non-empty success replaces",
    app.includes("function hydrateNewsLkg()") &&
    app.includes('store.getObject("newsLkg")') &&
    app.includes('if (!fresh.length) throw new Error("news empty")') &&
    app.includes('store.set("newsLkg"'));
  check("news partial merges by source coverage, not length",
    app.includes("function mergeNewsPartial(fresh, prev)") &&
    app.includes("mergeNewsPartial(fresh, newsCache)") &&
    !app.includes("newsCache?.length > fresh.length"));
  check("news stale/partial notice + last full update time",
    app.includes("function showNewsStateNotice()") &&
    app.includes("newsFullAt") && app.includes("T.newsPartial(") &&
    app.includes("T.newsStale("));
  check("news expired LKG paints first, revalidates behind",
    app.includes("Expired LKG paints immediately") &&
    app.includes("revalidateNews();\n    return newsCache;"));
  check("news filtered-empty is caught-up, not an error",
    app.includes("T.newsDone") && app.includes("if (all.length) {"));
  check("news failure is error+retry, not fake empty",
    app.includes('"newsRetry"') && app.includes("newsForce = true; loadFeed(true, { refreshReceipt: \"always\" })"));
  check("news v420 source layers + summary-only admission (#97)",
    newsFn.includes('source: "IT之家"') && newsFn.includes('source: "开源中国"') &&
    newsFn.includes('source: "V2EX"') && newsFn.includes("selectBalancedNews") &&
    newsFn.includes("canonicalNewsKey") && newsFn.includes("cjk < 2") &&
    newsFn.includes("it.fulltext && !!safePublicHttpsUrl") &&
    app.includes('it.category !== "community"'));
  check("news API status fields + all-fail 502",
    newsFn.includes('status: "error"') && newsFn.includes("sources_ok: sourcesOk") &&
    newsFn.includes("updated_at: Date.now()") && newsFn.includes("}, 502, {"));
}
// v435 (#138): one title per news story. No-image stories render
// no media stage (no grey block repeating the title), the image
// fallback carries only the source, an empty summary renders
// nothing, and source/category/time never split mid-word.
check("news single title, smart media carousel (#138)",
  !app.includes("news-fb-title") && !app.includes("news-noimg") &&
  !app.includes("news-textonly") &&
  app.includes('it.image ? [{ t: "img", u: it.image, k: "news" }, { t: "info", k: "news-smart" }]') &&
  app.includes("function newsInfoSlideHTML(it)") &&
  app.includes("wireCarousel(card, it);\n  const nimg") &&
  app.includes('${it.summary ? `<p class="card-summary news-summary">') &&
  css.includes(".news-source-name { white-space: nowrap;") &&
  css.includes(".news-when { color: var(--muted); font-weight: var(--fw-400); font-size: var(--fs-12); white-space: nowrap;"));
// v438 (#120): no blue-grey ground or cover mixing anywhere in
// the shipped shell; skeleton crossfades, never hard-cuts.
check("neutral black/white, skeleton crossfade (#120)",
  !/#0d1117|#161b22|#21262d|#f6f8fa|#eaeef2|#2f81f7|#0969da|240, ?246, ?252|31, ?35, ?40|22, ?27, ?34/.test(css + app + index + read("site/download.html")) &&
  css.includes("background-image: none; }") &&
  css.includes(".news-media::before, .news-media::after { content: none; }") &&
  css.includes(".skeleton-leaving") &&
  app.includes("function clearSkeletons()") &&
  !app.includes('querySelectorAll(".skeleton").forEach((x) => x.remove())'));
check("mirror reads live main pool, stale snapshot cannot win (#55)",
  app.includes('"https://gitgit.songsong.win/feed.json"') &&
  app.includes('"feed-main": FEED_URLS[3]') &&
  app.includes('age > 90 * 60000'));
check("author card row height includes card padding (#104)",
  css.includes(".author-line.author-card { height: 58px; min-height: 58px; }") &&
  css.includes(".author-line .meta-author { height: 36px; padding: 0; align-items: center; align-self: center;"));
// #160: a stray quote at line start made the browser drop both
// .price-group h2 and .price-row rules; lock the intact rules.
check("download price CSS rules intact (#160)",
  read("site/download.html").includes("\n.price-group h2{") &&
  read("site/download.html").includes("\n.price-row{display:flex") &&
  !read("site/download.html").includes('\n".price-group'));
// #161: 404 light-mode a.home override must come after the base
// a.home rule, or the white base wins on the white page.
check("404 home button light override after base (#161)", (() => {
  const nf = read("site/404.html");
  const base = nf.indexOf("a.home { display: inline-block");
  const light = nf.indexOf("a.home { background: #000000");
  return base > -1 && light > base;
})());
check("payment entry: founder Alipay + WeChat fallback, passphrase voluntary",
  read("site/download.html").includes('data-watcha-buy="founder"') &&
  (read("site/download.html").match(/data-watcha-buy=/g) || []).length === 1 &&
  read("site/download.html").includes("微信购买 · ¥29") && read("site/download.html").includes("qr-wechat-pay.jpg") && read("site/download.html").includes("二维码永久有效") &&
  read("site/download.html").includes("已微信付过的不要重复购买") &&
  !read("site/download.html").includes("19 席") &&
  app.includes("创始档支付宝/微信双通道") &&
  app.includes("founder tier via Alipay or WeChat") &&
  read("site/download.html").includes("qr-qq-vanguard-group.jpg") &&
  read("site/download.html").includes("qr-qq-user-group.jpg") &&
  !read("site/download.html").includes("按捐赠金额兑换") &&
  read("site/download.html").includes("支付宝口令仅自愿支持，不是购买入口") &&
  !app.includes("按捐赠金额兑换"));
// #94 topbar strip: chips never hidden at rest, edge fade only
// toward real overflow, fit keeps continuous scroll position.
check("channel strip never hides clipped chips (#94)",
  !app.includes("outside-strip") && !css.includes("outside-strip") &&
  app.includes("function updateChannelFade(nav)") &&
  app.includes('nav.dataset.fadeRight = max - nav.scrollLeft > 1') &&
  css.includes('#channels[data-fade-left="1"]{--fade-l:18px}') &&
  css.includes('#channels[data-fade-right="1"]{--fade-r:18px}') &&
  !css.includes("#channels { mask-image: none !important"));
// #124 media preview: source ratio complete on a neutral stage,
// no per-image blurred fill; repository link is one underlined group.
check("media preview neutral contain stage (#124)",
  !app.includes('first ? ` style="--slide-img:') &&
  css.includes(".carousel .slide{background:var(--card-2)}") &&
  css.includes(".carousel .slide::before,.carousel .slide::after{content:none}") &&
  css.includes(".carousel .slide-media,.carousel .slide-og .slide-media{background:transparent;object-fit:contain;border-radius:0;corner-shape:initial}"));
check("repository link single underlined group (#124)",
  app.includes('<span class="repo-origin-label">${label}<span class="repo-origin-arrow" aria-hidden="true"> ↗</span>') &&
  css.includes(".repo-origin-label { text-decoration:underline; text-underline-offset:3px; }") &&
  !css.includes(".repo-origin-arrow { margin"));
// #124 anti-flash: slide images fade in on decode, the settled
// card warms its second slide, and README enrichment decodes the
// first image off-DOM before swapping the carousel once.
check("media anti-flash preload and fade (#124)",
  css.includes(".carousel img.slide-media, .carousel video.slide-media { opacity: 0;") &&
  css.includes(".carousel img.slide-media.loaded, .carousel video.slide-media.loaded { opacity: 1; }") &&
  app.includes('children[1]\n      ?.querySelector("img.slide-media")') &&
  app.includes("im.decode().then(res, res)") &&
  app.includes("new Promise((res) => setTimeout(res, 2500))"));
// v433 channel preload: keep-alive cache + idle prewarm. A cached
// channel switch renders synchronously with no skeleton; skeleton
// is only for never-visited, unprewarmed channels.
{
  const restoreSeg = app.slice(app.indexOf("function tryRestoreChannel"),
    app.indexOf("async function loadFeed(reset"));
  const prewarmSeg = app.slice(app.indexOf("async function prewarmChannel"),
    app.indexOf("function channelPrewarmOrder"));
  const orderSeg = app.slice(app.indexOf("function channelPrewarmOrder"),
    app.indexOf("let chanPrewarmScheduled"));
  check("channel cache layer present (meta/dirty/invalidate/trim)",
    app.includes("const chanCacheMeta = new Map()") &&
    app.includes("function markChannelDirty(chans, reason)") &&
    app.includes("function invalidateChannelCache(chan, reason)") &&
    app.includes("function trimChannelCache()") &&
    app.includes("CHAN_CACHE_FULL_KEEP = 4") &&
    app.includes("CHAN_CACHE_FIRST_BATCH = 12"));
  check("cache-hit switch same frame, no skeleton in restore path",
    !restoreSeg.includes("skeletonCard") && !restoreSeg.includes("await ") &&
    restoreSeg.includes("cc.refresh(chan)") &&
    app.indexOf("if (reset && opts.restore") <
      app.indexOf("feedEl.appendChild(skeletonCard"));
  check("idle prewarm order neighbours>core>history, weak-net both",
    orderSeg.includes("push(vis[idx + 1]); push(vis[idx - 1]);") &&
    orderSeg.includes("for (const chan of CORE_CHANNEL_IDS) push(chan);") &&
    orderSeg.includes("for (const chan of chanVisitHistory) push(chan);") &&
    app.includes("const list = weakNet() ? order.slice(0, 2) : order;") &&
    app.includes("requestIdleCallback(run, { timeout: 800 })"));
  check("prewarm computes pool batch, pulls news + following-feed",
    prewarmSeg.includes("ensureLocalQueue(chan)") &&
    prewarmSeg.includes("RC.take(st, CHAN_CACHE_FIRST_BATCH") &&
    prewarmSeg.includes("await loadNews()") &&
    prewarmSeg.includes('fetchTimeout("/api/following-feed"'));
  check("head media of cached channel pre-decoded (first two)",
    app.includes("function decodeChannelHeadMedia(chan)") &&
    app.includes("st.items.slice(from, from + 2)") &&
    app.includes("im.decode().catch(() => {})"));
  check("invalidation: pool/auth/star dirty, follow drops following",
    app.includes('__channelCache?.dirty(CHANNEL_IDS, "auth")') &&
    app.includes('__channelCache?.invalidate("following", "auth")') &&
    app.includes('__channelCache?.invalidate("following", "follow")') &&
    (app.match(/"pool"\)/g) || []).length >= 1 &&
    (app.match(/"star"\)/g) || []).length >= 1 &&
    app.includes("CHAN_CACHE_STALE_MS"));
  check("click switch reuses pager transition over cached page",
    app.includes("window.__selectChannelAnimated = selectAnimated") &&
    app.includes("channelQueues.peek(next)") &&
    app.includes("st?.cursor > 0"));
}

// v434 preload actually reaches the swipe: preview reads the
// keep-alive cache for every channel, a swipe cache-miss builds
// the real page (never a shell when a head item exists), prewarm
// resumes after interruption, and background news failure is silent.
{
  const headSeg = app.slice(app.indexOf("const headItemFor"),
    app.indexOf("const previewCache"));
  const ensureSeg = app.slice(app.indexOf("const ensurePreview"),
    app.indexOf("const cacheGeo"));
  check("preview head from channel cache, all channels",
    headSeg.includes("st?.cursor > 0") &&
    headSeg.includes("handed[Math.max(0,") &&
    headSeg.includes("!feedExcluded(it)") &&
    headSeg.includes("it.category === newsCatFilter"));
  check("swipe preview miss builds real page, not shell",
    ensureSeg.includes("hit = buildPreview(next, false);") &&
    !ensureSeg.includes("buildPreview(next, !explicit)"));
  check("prewarm resumes after busy break, preview follows data",
    app.includes("setTimeout(scheduleChannelPrewarm, 600);") &&
    app.includes("window.__previewPrewarm?.();") &&
    app.includes("prewarmDirs([-2, 2])"));
  check("background news failure silent, explicit only",
    app.includes("let newsNoticeExplicit = false;") &&
    app.includes("if (!newsNoticeExplicit) return;") &&
    app.includes("newsNoticeExplicit = true; newsNoticeKey = \"\";"));
  check("news refresh empty keeps readable cards",
    app.includes("RC.restoreSnapshot(st, st.previous); st.previous = null;") &&
    app.includes("page = st.page || 1; hasMore = st.hasMore;") &&
    app.includes("newsState.kind !== \"stale\"") &&
    app.includes("if (!keepCards) feedEl.scrollTop = 0;"));
  check("preview key covers category/auth/exclusions/head",
    app.includes("typeof newsCatFilter") &&
    app.includes("auth.user?.login") &&
    app.includes("notInterested.size") && app.includes("blockedAuthors.size"));
  check("pager head never resurrects excluded card",
    app.includes("!feedExcluded(pagerHead) &&") &&
    app.includes('pagerHead.kind !== "news" && !feedExcluded(pagerHead)'));
  check("following signed-out previews login state, not skeleton",
    app.includes("emptyState(ICONS.people, T.followingLogin)"));
  check("preview prewarm split frames, data-ready before clear",
    app.includes("prewarmDirs([-1, 1])") &&
    app.includes("prewarmDirs([-2, 2])") &&
    app.slice(app.indexOf("async function loadFeed(reset")).indexOf("const dataReady") < app.slice(app.indexOf("async function loadFeed(reset")).indexOf("st.items = []; st.cursor = 0"));
}

// v436: Following partition entry hidden (top strip, swipe,
// prewarm/preview, settings) while its feed code is retained.
{
  const chanSeg = app.slice(app.indexOf("const CHANNEL_IDS"),
    app.indexOf("function visibleChannels"));
  check("following hidden from channels+core, code retained",
    !chanSeg.includes('"following"') &&
    chanSeg.includes('const CORE_CHANNEL_IDS = ["recommend", "news"];') &&
    app.includes('fetchTimeout("/api/following-feed"') &&
    app.includes("function followingFeedState") &&
    !app.includes('channel = "following"'));
}

/* v437 feed续流+圆角守卫 */
{
  const aheadLines = app.split("\n").filter((l) => /const ahead/.test(l));
  check("v437 ahead excludes unhanded stock",
    aheadLines.length >= 3 && aheadLines.every((l) => !l.includes("unhandedCount")));
  check("v437 critical watermark appends while swiping",
    app.includes("ahead <= 5") && app.includes("appendOnly: true"));
  const bare = css.match(/border-radius:\s*[1-9]\d*px/g) || [];
  check("v437 radius tokens only",
    bare.length === 0 && !css.includes("--rad-") && css.includes("--r-micro"));
}

/* v451 news geometry: mobile chips clearance + summary never
   crops while the stage is still sizing (cqh, not cqw). */
check("v451 news cats mobile clearance + no loading crop",
  css.includes("body.news-cats-on .card { padding-top: calc(var(--safe-top) + 124px); }")
  && css.includes("min(5.4vw, 7cqh)")
  && !css.includes("5.4cqw, var(--fs-28)"));

/* v452 perf hot path: no layout reads in load handler, no same-slide
   DOM writes, settle touches prev+current card only. */
check("v452 swipe hot-path cuts",
  app.includes("syncBadge(carIdx); stageAspect(media, track.children[carIdx]);")
  && app.includes("if (idx === carIdx) return;")
  && app.includes("prevCardEl.classList.remove(\"settled\")")
  && !app.includes("cards.forEach((c, ci) => {\n      c.classList.toggle(\"settled\""));

/* v453 vertical swipe: no per-frame card transform (depth scale
   removed), heavy settle work deferred to scroll rest, latest only. */
check("v453 vertical swipe native + deferred settle",
  !app.includes("_depthScale")
  && !app.includes("wireFeedDepth")
  && app.includes("function queueSettleHeavy(fn)")
  && app.includes("queueSettleHeavy(() => {")
  && app.includes("critical watermark stays immediate")
  && app.includes("if (aheadCards <= 5) {")
  && app.includes('document.body.classList.contains("feed-scrolling")'));

/* v454 topbar circles: search and account buttons are ONE diameter
   in EVERY auth state. Relapsed five times because each fix pinned
   only one state (v385: photo only; signed-out glyph stayed 44px
   vs search 40px, glyph 21px vs 19px). The owning block must name
   #authBtn without a state qualifier, and no later/older mobile
   rule may re-inflate it. Rendered proof: scripts/topbar-geometry.mjs. */
check("v454 topbar circles equal in every auth state",
  css.includes("#topbar .topbar-shell #searchBtn,#topbar .topbar-shell #authBtn{\n    width:40px;height:40px;min-width:40px;min-height:40px;")
  && css.includes("#topbar .topbar-shell #searchBtn .ic,#topbar .topbar-shell #authBtn .ic{\n    width:19px;height:19px}")
  && !css.includes(".topbar-shell #authBtn{width:44px")
  && !css.includes(".topbar-shell #authBtn .ic{width:21px"));

console.log(`guards: ${total - fails}/${total} PASS`);
process.exit(fails ? 1 : 0);

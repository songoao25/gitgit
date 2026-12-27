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
check("css version marker", css.includes("v" + ver));
check("sw shell version", sw.includes("gitgit-shell-v" + ver));
const changelog = JSON.parse(read("site/changelog.json"));
const plat = Object.fromEntries(changelog.platforms.map((p) => [p.id, p.entries[0].version]));
check("changelog web = index v", plat.web === "v" + ver);
check("changelog four platforms", ["web", "android", "dsh", "ios"].every((k) => k in plat));

// android version sync: app.js == app-version.json == changelog == /android
const apk = (app.match(/APK_VERSION = "([\d.]+)"/) || [])[1];
const appVer = JSON.parse(read("site/app-version.json"));
check("apk version sync", !!apk && appVer.versionName === apk && plat.android === apk);
check("/android lands on download page", redirects.includes("/android /download 302"));
check("/download never auto-downloads apk", !/^\/download\s+\/download\/gitgit-[\d.]+\.apk\s/m.test(redirects)
  && existsSync(new URL("../site/download.html", import.meta.url))
  && read("site/download.js").includes("app-version.json"));
check("apk file exists", existsSync(new URL(`../site/download/gitgit-${apk}.apk`, import.meta.url)));
check("android download entry visible", app.includes("apk-download") && app.includes('href="/download"'));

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
check("smart card hairline kept", /\.info-slide/.test(css) && css.includes("corner-shape: squircle") || css.includes("corner-shape:squircle"));
check("loading breathing wordmark", app.includes("gitgit") && /breath|loading-brand|brand.*breath/i.test(app + css));
check("refresh receipt copy", app.includes("为你更新了") && app.includes("这次没拉到新项目"));
check("refresh pulls live GitHub per user pull", app.includes("livePullBatch(chan, need") && app.includes("bootLiveP") && !app.includes("discoveryBatch(") && read("site/live-feed.js").includes("https://api.github.com/search/repositories") && read("feed-worker/src/index.js").includes("/api/feed/v1/live"));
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
  check("pager 1:1 no slop debt", pager.includes("baseOffset + (e.clientX - lockX)")
    && !pager.includes("paintRaf"));
  check("pager neighbours prebuilt", pager.includes("previewCache")
    && pager.includes("requestIdleCallback"));
  check("pager velocity inherited", pager.includes("velocityX(samples)")
    && pager.includes('springStepper("snappy", offset, target'));
  check("carousel pointer + spring", app.includes('track.addEventListener("pointermove"')
    && !app.includes('track.addEventListener("touchmove"'));
  check("feed touch-action pan-y", css.includes("#feed { touch-action: pan-y; }"));
  check("pager watchdog spares live settle",
    pager.includes("settling = true; settleSince = performance.now()")
    && pager.includes("!tracking && !committing && !settling")
    && pager.includes("performance.now() - settleSince > 1500"));
}

// download page QR block: layout rules + per-code expiry (v388).
// The block shipped with no CSS in v384 and overflowed phones by
// rendering the 720px image at natural size; these checks keep the
// grid/img rules and the split expiry constants from regressing.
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
  check("download qr expired dimming", /opacity:/.test(rule(".qr-row .qr-expired img")));
  const wechat = (app.match(/QR_WECHAT_GROUP_EXPIRES = Date\.parse\("([^"]+)"\)/) || [])[1];
  const douyin = (app.match(/QR_DOUYIN_GROUP_EXPIRES = Date\.parse\("([^"]+)"\)/) || [])[1];
  check("group expiries split per code", !!wechat && !!douyin && wechat !== douyin &&
    app.includes("QR_DOUYIN_GROUP_EXPIRES)") && app.includes("QR_WECHAT_GROUP_EXPIRES)"));
  check("download expiry matches wechat constant",
    !!wechat && dlJs.includes('WECHAT_GROUP_EXPIRES = Date.parse("' + wechat + '")') &&
    dlJs.includes("qr-expired") && dlJs.includes("群码已过期，待更新"));
}

// v390 unified motion state: one progress drives pager, loading
// and ambient blend; blends never commit to ambLast (endpoint
// drift), cancel restores origin, held preview leaves on load
// landing not a fixed timer, feed-enter not replayed on commit.
{
  check("motion state machine present", app.includes("const MotionState")
    && app.includes('phase: "idle"')
    && app.includes("MotionState.blend(progress)"));
  check("blend never commits ambLast", app.includes("true, false);")
    && !app.includes("ambLerpApply(ambLast"));
  check("cancel restores ambient origin", app.includes("MotionState.finish(false)"));
  check("commit loading holds preview till render",
    app.includes('MotionState.phase = "loading"')
    && app.includes("window.__pagerLoading")
    && !app.includes("mo.disconnect(); drop(); }, 500)"));
  check("commit does not replay feed-enter (F1)",
    app.includes('feedEl.classList.remove("feed-enter"); /* F1'));
  check("drag back to zero restores ambient (F2)",
    app.includes("if (MotionState.ambTo) MotionState.blend(progress);"));
  check("strip scroll yields underline to pager (F3)",
    app.includes('document.body.classList.contains("pager-active")) return;'));
  check("grab mid-load clears pagerLoading (F4)",
    app.includes("window.__pagerLoading = false; dropPreview();"));
  check("scroll/carousel ambient yield to pager",
    app.includes('MotionState.phase === "idle" && p1 && p2')
    && app.includes('if (MotionState.phase !== "idle") return;'));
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
  check("ambient follower yields in loading phase too",
    app.includes("&& !MotionState.busy()) ambApply(colors);"));
  check("smart media rebuild deferred while busy",
    app.includes("if (MotionState.busy()) {\n      cardMediaTried.delete"));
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
  check("gesture partition: media vs tabs, tentative channel",
    app.includes('mediaOrigin = !inTabs && !!e.target.closest(".media")')
    && app.includes('const inTabs = !!e.target.closest("#channels")')
    && app.includes("tentative until horizontal lock")
    && app.includes("direction lock never transfers")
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
  check("login direct-first, code fallback only on timeout, both visible",
    app.includes('class="btn github primary" id="loginGo"')
    && app.includes('id="loginFallbackHint" hidden')
    && !app.includes('${mirror ? "" : `<a class="btn github" id="loginGo"'));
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

// v395 icon variants: mono default follows theme, brand alternate,
// persisted pref drives favicon/apple-touch/manifest + download site.
{
  const dl = read("site/download.html");
  check("icon pref default mono + persisted + settings picker",
    app.includes('const ICON_PREFS = ["mono", "light", "dark", "brand"]') &&
    app.includes('localStorage.setItem("gitgit:iconPref"') &&
    app.includes('data-iconpref=') && index.includes('gitgit:iconPref'));
  check("icon variant assets + manifests exist",
    ["site/icon-mono-light.svg","site/icon-mono-dark.svg","site/icon-brand.svg",
     "site/manifest-mono-dark.webmanifest","site/manifest-brand.webmanifest",
     "site/icon-ios-mono-light-1024.png","site/icon-ios-brand-1024.png",
     "android/res/drawable-night/ic_launcher_background.xml",
     "android/res/mipmap-anydpi-v26/ic_launcher_brand.xml"]
     .every((f) => { try { return read(f).length > 0; } catch { return false; } }));
  check("download site syncs icon pref", dl.includes("gitgit:iconPref") && dl.includes("heroIcon"));
}

console.log(`guards: ${total - fails}/${total} PASS`);
process.exit(fails ? 1 : 0);

// v385 card labels/media/topbar invariants
check("no live/fresh source label on cards", !app.includes("live_new: T.srcLiveNew"));
check("card media lazy enrich present", app.includes("function enrichCardMedia") && app.includes("extractMediaClient(got.md"));
check("topbar avatar = search 40px", css.includes(".topbar-shell #authBtn img,.topbar-shell #authBtn .avatar-fallback{\n    width:40px;height:40px"));

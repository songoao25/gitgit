// gitgit guards: terminology, empty states, alignment CSS, cover spec.
// Run: node tests/guards.mjs  (exit 1 on any failure)
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process"; /* v190 syntax preflight */ /* v179 CSP inline-script hash */
const app = readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../site/styles.css", import.meta.url), "utf8");
const manifest = readFileSync(new URL("../site/manifest.webmanifest", import.meta.url), "utf8");
const glass = ""; /* v112 dead glass.js removed */
const index = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
const session = readFileSync(new URL("../site/functions/_lib/session.js", import.meta.url), "utf8");
let fails = 0;
const check = (name, ok) => { console.log((ok ? "PASS" : "FAIL") + " " + name); if (!ok) fails++; };
// zh strings: 星标/复刻 unified (Star/Fork only as gloss after 星标/复刻)
const zh = app.slice(app.indexOf("zh: {"), app.indexOf("en: {"));
check("zh no 收藏 as action", !/save: "收藏"|已收藏/.test(zh));
check("zh 星标 present", zh.includes('save: "星标"'));
check("zh 复刻 present", zh.includes('fork: "复刻"'));
check("zh about uses 星标/复刻", zh.includes("星标或复刻"));
check("no heart icon refs", !/heart/i.test(app.replace(/const MD_EMOJI = \{[\s\S]*?\};/, ""))); // v154 :heart: emoji shortcode is content, not a UI icon
check("Octicons star path", app.includes("M8 .25a.75.75 0 0 1 .673.418"));
check("no bare dash empty state", !app.includes('page-msg">—'));
check("emptyState component used >=6", (app.match(/emptyState\(/g) || []).length >= 6);
check("rate limit silent no toast no banner", !app.includes("toast(T.profilePartial)") && !app.includes('class="profile-partial"'));
check("auto-translate default on", app.includes('auto: typeof raw.auto === "boolean" ? raw.auto : true'));
check("install prompt suppressed", app.includes('addEventListener("beforeinstallprompt"'));
check("alignment flex rows", /\.settings-row-btn[^{]*\{[^}]*align-items: center/.test(css) || css.includes(".settings-row-btn, .btn"));
check("cover 2:1 full width", css.includes(".card .media { width: 100%; aspect-ratio: 2 / 1;"));
check("glass tint contrast dark .84", css.includes("rgba(22,27,34,0.84)"));
check("channel layering padding 136", css.includes("padding-top: calc(var(--sp-136)"));

// v23 single-source contour + unified upper-left light
check("light source tokens", css.includes("--edge-hl") && css.includes("--hl-top"));
check("chip indicator fill only", /\.chip-indicator \{[^}]*border-color: transparent/.test(css.slice(css.indexOf("v23"))));
check("guide title centered no pad", css.includes("#sheetBody .guide-head h2 { padding-right: 0"));
check("cover 12px margins", css.includes(".card { padding-left: var(--sp-12); padding-right: var(--sp-12); }"));

check("no tr-btn trace in app", !app.includes("tr-btn"));
check("ambient bg vars", css.includes("@property --amb-a") && app.includes("ambFromCard"));
check("tags two-row clamp", css.includes("max-height: 80px; overflow: hidden"));
check("topbar mask", /mask-image: linear-gradient\(180deg, var\(--c-[0-9a-f]+\) 74%/.test(css));

check("default channel hot first", app.includes('CHANNEL_IDS = ["recommend", "following"'));
check("live supplement merge", app.includes("/api/live-feed") && app.includes("source_label"));
check("segmented groove track", css.includes("#channels {") && css.includes("inset 0 1px 3px"));

check("profile proxy when signed in", app.includes("/api/profile?login="));
check("no toast when content showing", !app.includes("toast(T.profilePartial)"));

check("no 喜欢/收藏 residue", !/喜欢|收藏/.test(app.slice(app.indexOf("zh: {"), app.indexOf("en: {"))));
check("rail buttons avatar star fork comment share, later in detail", app.includes("act-fork") && app.includes("railAuthorHTML") && app.includes("detailLater") && !app.includes("act-github"));
check("profile three tabs", app.includes('data-tab="forks"') && app.includes("starredGroups"));
check("sheet detent", app.includes("setSheetFull"));
check("notifications scope for inbox blend", session.includes("notifications"));
check("sheet head solid bg", css.includes("background: var(--sheet);") && /\.sheet-head \{[^}]*padding: var\(--sp-10\) var\(--sp-20\) var\(--sp-6\)/.test(css));

// v24 feed rebalance: slim track, v1 vertical rhythm, restrained wash
check("v24 slim channel track", css.includes("color-mix(in srgb, var(--card-2) 42%, transparent)"));
check("v24 track/slider/chip same capsule", (css.match(/corner-shape: squircle/g)||[]).length >= 3 && css.includes("#channels .chip {\n  min-height: 34px"));
check("v24 no channel mask crescent", css.includes("mask-image: none; -webkit-mask-image: none;\n}\n#channels .chip"));
check("v24 cover biased rhythm", css.includes("padding-top: clamp(var(--sp-20), 7svh, var(--sp-68))"));
check("v24 rail aligned bottom", css.includes(".rail-actions { right: var(--sp-14); bottom: calc(var(--sp-30)"));
check("v111 ambient tone system", app.includes("ambTone") && app.includes("ambCarouselFollow") && css.includes("var(--amb-c) 52%"));
check("v24 fine badge/dots", css.includes(".carousel-dots .dot { width: 5px") && css.includes("font-size: 11.5px"));

// HARD CONSTRAINT (松松 2026-12-21): component library is enforced, not
// documented. Radius/spacing/color may ONLY come from token variables;
// any literal outside a custom-property definition fails this guard,
// and deployment is forbidden while guards are red.
{
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const viol = [];
  for (const m of clean.matchAll(/(--[\w-]+|[a-zA-Z-]+)(\s*:\s*)([^;{}]+)(;)/g)) {
    const prop = m[1], val = m[3];
    if (prop.startsWith("--") || prop === "initial-value") continue; // token zone + @property initial (spec requires literal)
    if (/rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-fA-F]{3,8}\b/.test(val)) viol.push("color " + prop + ":" + val.trim());
    if (prop.includes("radius") && /\d+(?:\.\d+)?(?:px|%)/.test(val)) viol.push("radius " + prop + ":" + val.trim());
    if (/^(padding|margin|gap|row-gap|column-gap|top|right|bottom|left|inset)(-[a-z]+)?$/.test(prop)
        && /-?\d+(?:\.\d+)?px/.test(val)) viol.push("spacing " + prop + ":" + val.trim());
  }
  if (viol.length) console.log("  violations:\n   " + viol.slice(0, 12).join("\n   "));
  check("hard constraint: zero literal radius/spacing/color", viol.length === 0);
  // pages may only use library classes: every class in app templates
  // must be defined in styles.css (act-* are JS hooks styled via .rail-btn)
  const cssClasses = new Set([...clean.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((x) => x[1]));
  const hooks = new Set(["act-star", "act-fork", "act-share", "act-later", "act-comment", "info-", "md-align-"]); // md-align-{left,center,right} dynamic
  const used = new Set();
  for (const m of app.matchAll(/class="([^"$]+)"/g)) m[1].split(/\s+/).forEach((c) => c && used.add(c));
  for (const m of app.matchAll(/class="([^"]*)\$\{/g)) m[1].split(/\s+/).forEach((c) => c && used.add(c));
  const undef = [...used].filter((c) => !cssClasses.has(c) && !hooks.has(c));
  if (undef.length) console.log("  undefined classes: " + undef.join(", "));
  check("hard constraint: only library classes in templates", undef.length === 0);
}
// v25 first-frame theme: no white flash, ambient defaults themed
check("first-frame inline theme bg", index.includes('e.style.backgroundColor=d?"#010409":"#ffffff"') && index.includes("color-scheme:dark"));
check("ambient defaults dark+light", css.includes('--amb-a: #10151d') && css.includes('--amb-a: #eef2f7'));
check("html body theme base", css.includes("html, body { background-color: var(--bg-deep); color: var(--text); }"));
check("media placeholder themed not white", css.includes(".carousel .slide-og .slide-media { background: var(--card); }"));
check("v25 rail smaller below cover", css.includes(".rail-btn .circle { width: 46px; height: 46px; }") && css.includes(".rail-btn .ic { width: 22px; height: 22px; }"));
check("v25 rail touch >=44", css.includes(".rail-btn { min-width: 48px; min-height: 44px;"));
check("both themes first frame", index.includes('d?"dark":"light"') && index.includes('media="(prefers-color-scheme: light)"'));
check("appearance system/light/dark", app.includes('["light",T.themeLight]') && app.includes('["system",T.themeSystem]'));
check("dark only manifest", manifest.includes('"background_color":"#010409"'));
check("channel indicator no glass crescent", !glass.includes(".chip-indicator\")") && css.includes("clip-path: inset(0 round var(--r-pill))"));
check("sheet corners single silhouette", css.includes("#sheet {\n  border-radius: var(--r-sheet) var(--r-sheet) 0 0;") && css.includes(".sheet-close {\n  border-radius: var(--r-circle)"));
check("smart auto carousel", app.includes("pauseUntil = Date.now() + 7000") && app.includes("dwell system"));
check("no-image info slides", app.includes("smart info carousel") && css.includes(".info-slide {"));
check("v27 large radius ladder", css.includes("--r-lg: 24px") && css.includes("--r-sheet: 32px") && css.includes(".segmented { border-radius: var(--r-pill)"));

// v29 topbar redesign + single glass highlight + Octicons audit
check("v29 integrated glass shell", index.includes('class="topbar-shell"') && css.includes(".topbar-shell {"));
check("v29 no two-row topbar", !index.includes("topbar-row"));
check("v29 channels both-edge fade", css.includes("calc(100% - 12px), transparent"));
check("v29 indicator clipped pill", css.includes(".chip-indicator {\n  top: var(--sp-2); height: 40px;"));
check("v29 all icons octicons", (app.match(/_oct\(/g)||[]).length >= 21 && (app.match(/_ic\(/g)||[]).length <= 2);
check("v29 icon ladder", css.includes(".rail-btn .ic { width: 22px") && css.includes(".glass-btn .ic, .sheet-close .ic, .icon-btn .ic { width: 18px"));
check("v29 optical center grid", css.includes(".rail-btn .circle, .icon-btn, .sheet-close, .glass-btn.icon-only {\n  display: grid; place-items: center;"));
check("v30 topbar CSS glass no lens", !glass.includes('"#infoBtn, #authBtn') && css.includes("corner-shape: round"));
check("v30 concentric shell chip", css.includes(".topbar-shell {\n  height: 60px") && css.includes("#channels .chip {\n  min-height: 40px; height: 40px"));
check("v30 channel action isolation", css.includes("margin-right: var(--sp-10)") && css.includes("border-left: 1px solid var(--border)"));
check("v30 desktop column", css.includes("max-width: 1120px") && css.includes("width: min(760px, 100%)") && css.includes("right: calc(50% - var(--sp-452))"));
check("v31 no liquid glass lens loaded", !index.includes("glass.js") && !css.includes(".lg-surface-layer"));
check("v31 no specular highlight", css.includes("--edge-hl: 0 0 0 transparent"));
check("v31 breakpoints tablet desktop rail", css.includes("max-width: 780px") && css.includes("width: 248px") && css.includes("#rightRail {\n    display: block"));
check("v32 original skeleton no shell", css.includes(".topbar-shell {\n  background: transparent; border: none; box-shadow: none;"));
check("v32 big white primary", css.includes(".btn.primary { background: var(--text); color: var(--bg-deep);"));
// v33 audit fixes: no channel fade/shadow, group rhythm, dome, media gate
check("v33 channels no fade mask", css.includes("#channels {\n  mask-image: none; -webkit-mask-image: none;\n  gap: var(--sp-4);"));
check("v33 topbar no gradient shadow", css.includes("#topbar { background: none; }"));
check("v33 cover-info group centered", css.includes(".card-inner {\n  justify-content: center; gap: var(--sp-24);") && css.includes(".card-info { margin-top: 0; }"));
check("v33 indicator Y+height JS", app.includes("translate(${active.offsetLeft}px, ${active.offsetTop}px)") && app.includes("ind.style.height = active.offsetHeight"));
check("v33 desktop indicator round not squircle dome", css.includes(".chip-indicator { corner-shape: round; }"));
check("v33 media quality gate", app.includes("LOW_MEDIA") && app.includes("x.h <= 80") && app.includes("mediaQuality"));
check("v33 shot contain demo cover", css.includes(".carousel .slide-demo .slide-media { object-fit: cover; }") && css.includes(".carousel .slide-media { object-fit: contain; background: transparent; }"));
check("v33 rail icon optical translate", css.includes(".rail-btn.act-star .ic { transform: translate(1px, 1.5px); }") && css.includes(".rail-btn.act-share .ic { transform: translate(1.5px, 1px); }"));
check("v33 desktop channels no pill dome clip", css.includes("#channels { border-radius: var(--r-md); corner-shape: round; }"));
check("v34 desktop detail rail", index.includes('id="detailRail"') && css.includes("#detailRail {") && app.includes("renderDetailRail"));
check("v34 desktop keyboard", app.includes('e.key === "ArrowLeft"') && app.includes('k === "l"'));
check("v34 channel whole capsule", !index.includes('id="chanMore"') && app.includes("fitChannels") && css.includes("scroll-snap-type: x mandatory"));
check("v34 true circle avatars", css.includes(".avatar-wrap, .avatar-wrap img") && css.includes("corner-shape: round; clip-path: none;"));
check("v34 no undefined sp tokens", [...css.matchAll(/var\(--(sp-[0-9]+)\)/g)].every(m => css.includes("--" + m[1] + ":")));
check("v35 entity decode full map", app.includes("ENT_MAP") && app.includes("bull:") && app.includes("emsp:") && app.includes("fromCodePoint"));
check("v35 translate path decodes", app.includes("original = decodeEnt(original)") && app.includes("textEl.dataset.trTranslated = decodeEnt(out)"));
check("v35 enrich decodes entities", readFileSync(new URL("../site/functions/_lib/enrich.js", import.meta.url), "utf8").includes("decodeEnt(s)"));
check("v37 desk nav no kbd hints", !app.includes('["search", ICONS.search, T.search, "/"]') && app.includes("S 星标、F 复刻"));
check("v37 layout rhythm centered", css.includes(".card { justify-content: center; padding-top: var(--sp-24);") && css.includes(".card .media { aspect-ratio: 16 / 10; }"));
check("v37 column width ladder", css.includes("width: min(var(--sp-720), 100%)") && css.includes("width: min(var(--sp-880), 100%)"));
check("v38 stage flex fills height", css.includes(".card .media {\n  flex: 1 1 auto; min-height: 0; width: 100%;"));
check("v38 summary in info stack", app.includes("card-summary") && app.includes("function cardSummary"));
check("v38 title name only", app.includes('repo-title" data-act="detail" role="button" tabindex="0">${esc(it.name)}') /* v185 focusable, still name only */);
check("v38 chanMore gone", !css.includes("#chanMore") && !index.includes("chanMore"));
check("v38 fork stat octicon", app.includes('stat-fork">${ICONS.fork}'));
// v39 media fallback: per-slide typographic group under the media,
// never an empty gradient while loading / after failure
check("v39 per-slide fallback group", app.includes("function slideFallbackHTML") && app.includes('class="fb-hook"') && app.includes("slideHTML(x, i === 0, it)"));
check("v39 fallback embedded under img and video", app.includes("${slideFallbackHTML(it)}<video") && app.includes("${slideFallbackHTML(it)}<img"));
check("v39 no buried card-level fallback", !/class="media-fallback/.test(app));
check("v39 fallback hides when loaded", css.includes(".carousel .slide-loaded .slide-fallback { opacity: 0; visibility: hidden; }"));
check("v39 broken slide keeps slot (last rule wins)", [...css.matchAll(/\.carousel \.slide-broken \{ display: (\w+); \}/g)].at(-1)?.[1] === "block" && css.includes(".carousel .slide-broken .slide-media { display: none; }"));
check("v39 loaded-then-error fallback returns", css.indexOf(".carousel .slide-broken .slide-fallback { opacity: 1; visibility: visible; }") > css.indexOf(".carousel .slide-loaded .slide-fallback"));
check("v39 video gated on loadeddata, no dead poster", app.includes('addEventListener("loadeddata"') && !app.includes('poster="${') && css.includes(".carousel video.slide-media { opacity: 0;") && css.includes(".carousel video.slide-media.loaded { opacity: 1; }"));
check("v39 cached media settles fallback", app.includes('track.querySelectorAll("img.slide-media")') && app.includes('track.querySelectorAll("video.slide-media")') && app.includes("vid.readyState >= 2") && app.includes('slide.classList.add("slide-broken")'));
check("v39 fb-name clamped two lines", /\.slide-fallback \.fb-name \{[^}]*-webkit-line-clamp: 2/.test(css));
check("v39 phone hides fork stat", /\.stats \.stat-fork \{ display: none; \}/.test(css));
// v39 stats row: icon+number one inline-flex unit, never wraps apart
check("v39 stat units inline-flex nowrap", /\.stat-star, \.stat-fork \{\n  display: inline-flex; align-items: center; gap: var\(--sp-4\);\n  flex: none; white-space: nowrap;/.test(css));
check("v39 stats items inline-flex baseline", css.includes(".stats { align-items: center; }") && /\.stats > span \{\n  display: inline-flex; align-items: center;/.test(css));
check("v39 stats icon no stray margin", css.includes(".stats .ic { margin-right: 0; vertical-align: 0; flex: none; }"));
// v40 rail/media distance: info stack reserves rail height + 12
check("v40 phone info reserves rail height", css.includes(".card-info { min-height: var(--sp-298); }") && css.includes("--sp-298: 298px"));
check("v40 rail button fixed height", css.includes(".rail-btn { height: var(--sp-64); }"));
check("v40 landscape compact rail", css.includes("@media (max-height: 500px) and (max-width: 699px)") && css.includes(".card-info { min-height: var(--sp-190); }"));
// v40 profile tabs: signed-in/unknown auth always proxy, no direct leak
check("v40 profile proxy when unknown auth", app.includes('let useDirect = !auth.user && auth.state === "ready"') && app.includes("res.status === 401 && !auth.user"));
check("v40 profile sections not masked empty", app.includes("data.repos_ok") && app.includes("data.starred_ok"));
check("v40 profile server section flags", readFileSync(new URL("../site/functions/api/profile.js", import.meta.url), "utf8").includes("repos_ok: !!repos"));
check("v44 rate silent degrade", app.includes("rate-limit: silent degrade, never a toast"));
check("v40 topbar right group pinned", css.includes(".topbar-actions") && !css.includes("#chanMore"));
check("v40 authBtn fixed width no jitter", css.includes(".topbar-shell #authBtn { width: var(--sp-44); min-width: var(--sp-44); padding: 0; }"));
check("v40 chip weight stable on switch", css.includes("#channels .chip.active { font-weight: 700; }"));
check("v40 stats anonymous counters", app.includes('sendBeacon?.("/api/stats")') && app.includes("statsNote"));
check("v40 stats server events", readFileSync(new URL("../site/functions/_lib/stats.js", import.meta.url), "utf8").includes("writeDataPoint"));
check("v40 topbar solid no white blur", css.includes("#topbar { background: var(--bg-deep); backdrop-filter: none;"));
check("v42 channel text tabs scroll hint", app.includes("function chanHint") && app.includes("fullyVisible") && !app.includes("function chanPages"));
check("v40 avatar concentric 36 in 44", css.includes(".topbar-shell #authBtn img { width: var(--sp-36); height: var(--sp-36); margin: 0; display: block; align-self: center; justify-self: center; }"));
check("v40 optical centering grid", css.includes(".topbar-shell #authBtn { display: grid; place-items: center; }") && css.includes("align-self: center; justify-self: center;"));
check("v40 disclaimer human words", app.includes("gitgit 是独立小工具，和 GitHub 官方没关系") && !app.includes("Software Freedom Conservancy"));
check("v40 sheet single silhouette", css.includes("#sheet { border-top: none; corner-shape: squircle; }") && css.includes(".sheet-head { border-radius: 0; }"));
check("v40 detail meta one line", css.includes(".detail-meta { display: flex;") && css.includes("flex-wrap: nowrap; overflow: hidden;"));
check("v40 detail buttons uniform", css.includes(".sheet-actions .btn { height: var(--sp-48);") && app.includes('id="detailNotInterested">${ICONS.close}'));
check("v40 readme license filter", app.includes("function cleanSummary") && app.includes("SPDX-License-Identifier"));
check("v40 no static inline styles", !/style="(font|margin|color|padding)/.test(app));
{
  const defined = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((m) => m[1]));
  const jsInjected = new Set(["--lang", "--amb-a", "--amb-b", "--amb-c", "--sheet-p", "--px", "--py", "--stage-ar"]);
  const undef = [...new Set([...css.matchAll(/var\((--[a-z0-9-]+)/gi)].map((m) => m[1]))]
    .filter((v) => !defined.has(v) && !jsInjected.has(v));
  check("v40 no undefined css vars " + undef.join(","), undef.length === 0);
}
check("v40 audit loop mask+indicator", css.includes("#topbar { mask-image: none;") && css.includes(".chip-indicator { background: var(--card); }"));
check("v40 motion springs only", !/transition:[^;]*\dms ease[;,)]/.test(css) && !css.includes("cubic-bezier(0.32"));
// v41 Primer emphasis: accent-muted fill, no blue border/dot
check("v41 smart chip primer no blue border", css.includes(".smart-chip, .source-label {\n  background: var(--accent-muted);\n  border: 1px solid transparent;") && css.includes(".smart-chip::before { content: none; }"));
check("v41 accent-muted token", css.includes("--accent-muted: color-mix(in srgb, var(--accent) 15%, transparent)"));
check("v41 starred neutral border", css.includes(".rail-btn.starred .circle { border-color: var(--glass-border); }"));
// v41 profile topbar name centered regardless of side widths
check("v41 profile topbar grid center", css.includes("grid-template-columns: 1fr auto 1fr") && css.includes(".profile-top-name {\n  justify-self: center;"));
check("v42 topbar text tabs underline", css.includes("#channels .chip {\n    flex: none; height: 44px;") && css.includes("border-radius: 0; corner-shape: round;") && app.includes('ind.style.height = "3px"'));
check("v42 channel edge fade abolished", !css.includes("#channels.fade-r") && !css.includes("channels-fade"));
check("v42 detail four actions", app.includes("detail-actions4") && app.includes('id="detailStar"') && app.includes('id="detailShare"') && app.includes("detail-not-interested"));
check("v42 detail meta one line", css.includes(".detail-meta .detail-repo {\n  flex: 0 1 auto; min-width: 0; white-space: nowrap;"));
check("v42 readme three states", app.includes("readmeTranslated") && app.includes("markReadmeTranslated") && app.includes('data-readme-lang="original"'));
check("v42 copy terms unified", !app.includes("不感兴趣，减少同类") && !app.includes("会自动帮你 Star") && app.includes('save: "Star", saved: "Starred"') && app.includes('later: "稍后看"'));
check("v42 secondary page template", css.includes(".discover-title, .install-sub, .star-group-title") && css.includes("#sheetBody h2 { font-size: 22px;"));
check("v42 no sheet bottom close text", !app.includes('id="sheetLater">${T.close}'));
check("v42 hook fragment filter", app.includes("path/attachment fragments never read as a hook"));
check("v42 avatar info same size", css.includes(".topbar-shell #authBtn, .topbar-shell #infoBtn { width: var(--sp-44); height: var(--sp-44);"));
check("v42 search single thin focus", css.includes(".search-box input:focus {\n  border-color: var(--accent); box-shadow: none; outline: none;"));
check("v42 app overscroll locked", css.includes("html, body { overscroll-behavior: none; }"));
check("v42 session sliding renewal", readFileSync(new URL("../site/functions/api/auth/me.js", import.meta.url), "utf8").includes("Sliding renewal") && readFileSync(new URL("../site/functions/_lib/session.js", import.meta.url), "utf8").includes("90 * 86400"));
check("v42 star direct fork confirm", app.includes("function openForkSheet") && !app.includes("starConfirm"));
check("v42 logged-out star no optimistic", app.includes("No optimistic starred state before login succeeds") && app.includes("return !!auth.user && auth.starred.has(full)"));
check("v43 notifications center", app.includes("openNotifications") && app.includes("notifMarkAll"));
check("v44 fade kept underline clear", !css.includes("channels-fade") && css.includes(".chip-indicator"));
check("v44 no rate-limit toast", !app.includes("toast(T.profilePartial)") && !app.includes("T.profileRate :"));
check("v44 toast solid", css.includes("v44 toast solid opaque"));
check("v45 press unified + works meta icons", css.includes("v45 press states unified") && app.includes('class="stat-item">${ICONS.fork}'));
check("v46 swipe perf containment", css.includes("content-visibility: auto"));
// v47 topbar no-overlap system: zones not layers, no mask over
// controls, glyph breathing room. The v47 block is the last word
// on the topbar; scan it for the banned overlap mechanisms.
{
  const v47 = css.slice(css.indexOf("v47 topbar no-overlap"), css.indexOf("v48 topbar right scroll-edge"));
  check("v47 topbar grid zones", v47.includes('grid-template-areas: "brand channels more actions"') && v47.includes("grid-template-columns: auto minmax(0, 1fr) auto auto"));
  check("v47 strip itself mask-free (fade abolished)", !css.includes("fade-l") && !css.includes("channels-fade"));
  check("v47 brand glyph room", v47.includes(".topbar-shell .brand {\n    grid-area: brand; overflow: visible;") && v47.includes("padding: var(--sp-4) var(--sp-3) var(--sp-6)"));
  check("v47 shell overflow visible", v47.includes("overflow: visible"));
  check("v47 underline pill no clip", v47.includes("#channels .chip-indicator {\n    border-radius: var(--r-pill); corner-shape: round;\n    clip-path: none; overflow: visible;"));
  check("v47 no negative margin / absolute in topbar block", !/margin(-[a-z]+)?:\s*-\d/.test(v47) && !v47.includes("position: absolute"));
  check("v48 active chip safe zone clears fade", app.includes("v48 safe zone") && app.includes("chip.offsetLeft + chip.offsetWidth <= sl + vw - 60"));
  check("v47 strip scroll padding = inset", v47.includes("scroll-padding-inline: var(--sp-6)") && v47.includes("#channels .chip { scroll-margin-inline: var(--sp-6); }"));
}
// v48 right scroll-edge linear fade+blur (no elliptical outline,
// no hard cut), selected tab never eaten; GitHub topic tags.
{
  const v48 = css.slice(css.indexOf("v48 topbar right scroll-edge"));
  check("v48 fade linear no radius (fade abolished)", !css.includes("channels-fade"));
  check("v48 fade blur masked linear (fade abolished)", !css.includes("channels-fade-l"));
  check("v48 fade pointer-events none", v48.includes("pointer-events: none"));
  check("v48 fade absolute only inside channels column", v48.includes(".channels-wrap {\n    display: block; position: relative; grid-area: channels;") && !/margin(-[a-z]+)?:\s*-\d/.test(v48));
  check("v48 fade yields to active", !index.includes("channels-fade"));
  check("v48 no snap fighting safe zone", v48.includes("#channels { height: 100%; scroll-snap-type: none; }"));
  check("v48 underline pill round heads", v48.includes("#channels .chip-indicator {\n    border-radius: var(--r-pill); corner-shape: round;"));
  check("v48 topic tokens AA", css.includes("--topic-fg: #79c0ff") && css.includes("--topic-fg: #0550ae") && css.includes("--topic-bg: #ddf4ff"));
  check("v48 topic blue status neutral", v48.includes(".topic-chip, .topic-link[data-topic]") && v48.includes("background: var(--topic-bg); color: var(--topic-fg);") && v48.includes(".smart-chip {\n  background: var(--card-2); color: var(--text);"));
  check("v48 status dot distinguishes", v48.includes("background: var(--status-dot); margin-right: var(--sp-6);"));
  check("v48 topic no hash prefix", !app.includes('#${esc(t)}'));
}
// v48 rail labels unified + recommendation algorithm (behaviour
// weights, MMR diversity, exploration slot, reduced jitter,
// adjustable panel, ALGORITHM.md in repo).
{
  const v48 = css.slice(css.indexOf("v48 rail labels unified"));
  check("v48 rail label unified type", v48.includes(".rail-btn .label, .rail-btn .label.rail-count {") && v48.includes("font-size: 12px; line-height: 16px; height: 16px;"));
  check("v48 rail gaps unified", v48.includes(".rail-actions { gap: var(--sp-10); }") && v48.includes(".rail-btn { gap: var(--sp-4); }"));
  check("v48 behaviour weights", app.includes("learnTaste(it, 2.5)") && app.includes("learnTaste(it, want ? 2 : -1)") && app.includes("learnTaste(it, 1.2)") && app.includes("learnTaste(it, -1.5)"));
  check("v48 dwell signal", app.includes("dwell >= 6") && app.includes("dwell < 1.2"));
  check("v48 taste tables local", app.includes('cleanTasteMap("topicPref"') && app.includes('cleanTasteMap("authorPref"'));
  check("v48 reduced jitter", app.includes("0.82 + 0.36 * hashRand") && !app.includes("0.55 + 0.9 * hashRand"));
  check("v48 MMR diversity", app.includes("MMR re-ranking") && app.includes("penalty *= 0.86"));
  check("v48 exploration slot bounded", app.includes("exploreEvery") && app.includes("cand.w >= topW * 0.55"));
  check("v48 rec panel", app.includes('data-rec="${key}:${v}"') && app.includes("settingsRecReset") && app.includes('store.get("recPrefs"'));
  const fs = await import("node:fs");
  check("v48 ALGORITHM docs in repo", fs.existsSync(new URL("../ALGORITHM.md", import.meta.url)) && fs.existsSync(new URL("../ALGORITHM.zh-CN.md", import.meta.url)));
}
// v49 symmetric fades + self-hosted comments
{
  check("v49 left fade abolished", !css.includes("channels-fade"));
  check("v49 left fade yields to active", !index.includes("channels-fade-l"));
  check("v49 comment rail button", app.includes("act-comment") && app.includes("data-comment-count"));
  check("v49 comment counts batch cache", app.includes("/api/comments?counts=") && app.includes("300000"));
  check("v49 comment taste weight", app.includes("learnTaste(it, 1.5)") && app.includes("learnTaste(it, 0.4)"));
  const fs = await import("node:fs");
  const api = fs.readFileSync(new URL("../site/functions/api/comments.js", import.meta.url), "utf8");
  const mod = fs.readFileSync(new URL("../site/functions/_lib/moderation.js", import.meta.url), "utf8");
  check("v49 comments login+rate+report", api.includes("unauthorized") && api.includes("rate_limited") && api.includes(">= 3") && api.includes("comment_reports"));
  check("v49 sensitive held for review", api.includes('verdict.held ? "held"') && mod.includes("normalizeText"));
  check("v49 d1 binding", fs.readFileSync(new URL("../site/wrangler.toml", import.meta.url), "utf8").includes("gitgit-comments"));
}
// v50 three channels + news mix
{
  check("v50 three top channels", app.includes('const CHANNEL_IDS = ["recommend", "following", "news"];'));
  check("v50 news dwell ratio", app.includes("tuneNewsRatio(0.02)") && app.includes("tuneNewsRatio(-0.02)") && app.includes("newsRatio()"));
  check("v50 news mixed small share", app.includes("small news share mixed into Hot"));
  check("v50 news post sheet", app.includes("openNewsPost") && app.includes("readOriginal"));
  const fs = await import("node:fs");
  const api = fs.readFileSync(new URL("../site/functions/api/news.js", import.meta.url), "utf8");
  check("v50 news public sources cached", api.includes("hnrss.org") && api.includes("s-maxage=1800"));
}
// v51 rail rhythm + optical centering locked by measurement
{
  check("v51 optical corrections", css.includes(".rail-btn.act-comment .ic { transform: translate(1px, 1px); }") && css.includes(".rail-btn.act-star .ic { transform: translate(1px, 2px); }"));
  check("v51 comment label word not dot", app.includes('data-comment-count="${esc(commentKey(it))}">${T.comments}</span>'));
  const fs = await import("node:fs");
  const shot = fs.readFileSync(new URL("../shot-v51.mjs", import.meta.url), "utf8");
  check("v51 measurement guard asserts", shot.includes("Math.abs(r.iconDx) > 0.5") && shot.includes("process.exit(bad.length || rhythmBad ? 1 : 0)"));
}
// v52 news original images + honest media kinds + comments half sheet + Octicons/copy
{
  const fs = await import("node:fs");
  const news = fs.readFileSync(new URL("../site/functions/api/news.js", import.meta.url), "utf8");
  check("v52 news og:image fill", news.includes("fillArticleImages") && news.includes("og:image") && news.includes("twitter:image"));
  check("v52 news image bounded+filtered", news.includes("262144") && news.includes("BAD_NEWS_IMG"));
  const enrich = fs.readFileSync(new URL("../site/functions/_lib/enrich.js", import.meta.url), "utf8");
  check("v52 honest media kind", enrich.includes('return "image"') && app.includes('mediaImage: "配图"') && app.includes("mediaKindOf"));
  check("v52 info slide not demo", app.includes('x.t === "info" ? T.mediaInfo'));
  check("v52 no default shot label", !app.includes('k: isDemo || isVideo || isGif ? "demo" : isArch ? "arch" : "shot"'));
  check("v52 comments half sheet", app.includes('"comments"') && css.includes("#sheet.sheet-comments") && css.includes("height: 64dvh") && !app.includes("setSheetFull(true);\n  $(\"#commentLoginBtn\")"));
  check("v52 comments title concise", app.includes('id="commentsTitle">${T.comments}</h2>'));
  check("v52 comment empty compact", app.includes("comment-empty") && css.includes(".comment-empty"));
  check("v52 octicons menu+book+bell", app.includes("book: _oct(") && app.includes('id="infoGuide">${ICONS.book}') && app.includes('id="infoNotif">${ICONS.bell}'));
  check("v52 copy consistent", !app.includes("演示图") && !app.includes("还没有星标的项目") && app.includes("星标 ${s}"));
  check("v52 history single path", !app.includes("settingsHistory") && app.includes("libraryBackFn") && app.includes('"/library"'));
  check("v52 loading labeled primer spinner", app.includes("sk-loading") && app.includes("loadingShort") && css.includes("animation: spin 1s linear infinite"));
  check("v52 page system no top blank", css.includes('#discover, #settings, #search, #library {\n  padding-top: calc(var(--safe-top) + var(--sp-6))')
    && css.includes('body[data-view="notifications"] #topbar { display: none; }'));
  check("v52 history excludes news", app.includes('kind !== "news"') && app.includes('startsWith("news/")'));
  check("v52 badge only when loaded", app.includes("syncBadge") && css.includes(".media-badge.show"));
  check("v52 rail no circle disc", css.includes("rail Douyin-style") && css.includes(".rail-btn .ic {\n  width: 28px"));
  check("v52 author row follow everywhere", app.includes("authorRowHTML") && app.includes("data-follow") && css.includes(".follow-pill"));
  check("v52 rail avatar plus, no later", app.includes("railAuthorHTML") && app.includes("data-follow-plus") && !app.includes('class="rail-btn act-later"'));
  check("v52 share preview both types", app.includes("openNewsSharePreview") && app.includes("openPosterPreview") && css.includes(".share-card"));
  check("v54 media absorbs leftover", css.includes(".card .media {\n  flex: 1 1 0;") && css.includes(".card-info {\n  margin-top: 0; min-height: 0;"));
  check("v54 no info reserve void", !css.slice(css.indexOf("v54 content balance")).includes("min-height: min(var(--sp-354)"));
  check("v54 click hot zone", css.includes(".card, .card .media, .card-info, .repo-title, .hook { touch-action: manipulation; }")
    && app.includes("selAtDown") && app.includes("removeAllRanges"));
  check("v54 double-tap no zoom", app.includes('document.addEventListener("dblclick", (e) => e.preventDefault())')
    && css.includes(".repo-title { user-select: none;"));
  check("v54 ptr angle from distance", app.includes("rotate(${(px / 110) * 360}deg)")
    && css.includes(".ptr-indicator .spinner { animation: none; }")
    && !app.includes("prog * 270"));
  check("v54 news image quality gate", app.includes("naturalWidth >= 600"));
  check("v54 news card no read-original", !app.includes('class="news-read"') && app.includes('class="news-read-small"'));
  check("v54 news zh-only", app.includes("function wireNewsZh") && app.includes("正在翻译…")
    && (app.match(/wireNewsZh\(/g)||[]).length >= 6);
  check("v54 translate toggle original", app.includes("trShowOriginal") && app.includes("trToggleHTML") && (app.match(/trToggleHTML\(\)/g)||[]).length >= 4
    && css.includes(".tr-toggle {"));
  check("v54 translate engines race", app.includes("Promise.any(race)") && app.includes("TR_ENGINES.edge.coolUntil")
    && app.includes("TR_CODES"));
  check("v56 tags primer label restrained", css.includes("flex-wrap: wrap; overflow: visible; max-height: 52px") || css.includes(".topic-row { max-width: 100%; flex-wrap: wrap; overflow: visible; max-height: 52px; }")
    && css.includes("v56b Primer label") && app.includes("smart.slice(0, 1)")
    && app.includes("topics.filter((t)=>t.length<=22).slice(0, smart.length ? 2 : 3)"));
  check("v56 channel swipe zones follow interrupt", app.includes("screen edges")
    && app.includes("grab mid-animation: interruptible") && app.includes("dx * (atEdge ? 0.25 : 0.92)"));
  check("v56 titles unified", app.includes('history: "历史"') && !app.includes("观看历史")
    && app.includes('navMe: "个人主页"'));
  check("v56 tr pending small", css.includes(".tr-pending {\n  color: var(--muted); font-size: 14px !important;"));
  check("v54 smart carousel info joins media", app.includes("smart carousel: media first"));
  check("v54 sheet opens at top", css.includes("#sheetBody { overflow-anchor: none; }")
    && app.includes("every sheet opens at the first screen"));

check("v55 ptr retracts and cancels", app.includes("touchcancel") && app.includes("loadFeed(true, { keep: true })")
  && css.includes(".ptr-indicator.visible { visibility: visible; }")
  && !css.includes(".ptr-indicator.refreshing .spinner { animation: spin"));

check("v55 channel horizontal swipe", app.includes("wireChannelSwipe")
  && app.includes("Math.abs(dx) > Math.abs(dy) * 1.2"));

check("v111 image size by aspect", app.includes("stageAspect") && css.includes("aspect-ratio: var(--stage-ar, 1.6)") && css.includes("max-height: 46svh"));
check("v111 ambient hue-separated palette", app.includes(">= 30") && app.includes("chromaW / totalW < 0.16") && app.includes("ambLerpApply"));
check("v111 news ambient sampled", app.includes('querySelector(".news-img")') && css.includes('html[data-theme="light"] .carousel .slide::before'));
check("v55 octicons official semantic", app.includes("compass: _oct(")
  && app.includes("M8 16a2 2 0 0 0 1.985-1.75")
  && app.includes("M6.766 11.328")
  && !app.includes('github: _ic'));
check("v112 tags never truncated block", app.includes("whole tags within width budget") && css.includes("flex-wrap: wrap; overflow: visible; max-height: 52px") || css.includes(".topic-row { max-width: 100%; flex-wrap: wrap; overflow: visible; max-height: 52px; }") && css.includes("text-overflow: clip"));
check("v112 dead glass js removed", !css.includes("liquid-glass.js"));
}
// v114 systems batch: quota monitor / gesture arbiter / sheet single
// animation / HSL ambient lerp / translation state machine / pending registry
{
  const fs = await import("node:fs");
  const mon = fs.readFileSync(new URL("../scripts/cf-quota-monitor.py", import.meta.url), "utf8");
  check("v114 quota thresholds 10-90", mon.includes("THRESHOLDS = [10, 20, 30, 50, 70, 90]"));
  check("v114 quota all resources", ["kvOperationsAdaptiveGroups","d1AnalyticsAdaptiveGroups","workersInvocationsAdaptive","pagesFunctionsInvocationsAdaptiveGroups","analytics_engine/sql"].every((x)=>mon.includes(x)));
  check("v114 quota rapid+stop", mon.includes("rapid") && mon.includes(".quota-stop") && mon.includes("--clear-stop"));
  const push = fs.readFileSync(new URL("../push_repo.py", import.meta.url), "utf8");
  check("v114 push respects quota stop", push.includes("QUOTA STOP") && push.includes("scripts/cf-quota-monitor.py"));
  check("v114 gesture arbiter", app.includes("const GestureArbiter") && app.includes('GestureArbiter.claim("sheet"') && app.includes('GestureArbiter.steal("channel"') && app.includes('GestureArbiter.claim("ptr"'));
  check("v114 sheet single animation", app.includes('let sheetState = "closed"') && app.includes("wasClosing") && app.includes("grab live Y"));
  check("v114 ambient HSL lerp", app.includes("shortest hue arc") && app.includes("t * t * (3 - 2 * t)"));
  check("v114 translation state machine", app.includes("const TR_ENGINES") && app.includes("trInflight") && app.includes("dataset.trState") && !app.includes("__trCool"));
  check("v114 pending registry", app.includes("const PENDING_INTENTS") && app.includes("PENDING_RESUME[pending.type]") && (app.match(/store\.set\("pendingAction"/g)||[]).length >= 3);
  check("v115 single stage system", !css.includes("52svh") && !css.includes("height: min(52") && (css.match(/aspect-ratio: calc\(var\(--stage-ar/g)||[]).length === 1 && css.includes("tr-pending-quiet"));
}
check("v117 content density system", app.includes("function densityClass") && css.includes(".card.density-sparse") && css.includes(".card.density-dense") && css.includes("justify-content: flex-end") && css.includes("--d-sum-lines"));
check("v118 circle system 44 true circle", css.includes("v118 circle system") && css.includes(".topbar-shell #authBtn, .topbar-shell #infoBtn") && css.includes("width: 44px; height: 44px; min-width: 44px") && css.includes("aspect-ratio: 1;") && css.includes("flex-shrink: 0;"));
check("v118 no squircle on circles", !/\.sheet-close \{[^}]*corner-shape: squircle/.test(css) && !/r-circle\); corner-shape: squircle/.test(css));
check("v118b ambient restraint + stat fit", css.includes("v118b ambient restraint") && app.includes("s * 0.60") && css.includes("6.4cqw") && css.includes("grid-template-columns: auto auto minmax(0, 1fr)"));
check("v118c ambient prefetch no flash", app.includes("prefetch neighbour palettes") && app.includes("ambFromCard(near, true)") && app.includes("ambLerpApply(p1, p2, frac)"));
check("v119 gesture zones no ancestor veto", css.includes("#feed { touch-action: pan-x pan-y; }") && css.includes(".card .media, .carousel, .carousel .slide { touch-action: pan-x pan-y; }") && app.includes('GestureArbiter.steal("carousel", drag.id)') && !app.includes('GestureArbiter.claim("carousel"') /* v190 lock-only claim */ && app.includes('GestureArbiter.release("carousel",')); /* v189 id-scoped release */
check("v119 uniform ambient halo", css.includes("0 0 72px color-mix(in srgb, var(--amb-a) 30%") && css.includes("radial-gradient(120% 120% at 50% 50%"));
check("v120 topbar pair optical diameter", css.includes("v120 topbar pair optical diameter") && css.includes(".topbar-shell #authBtn { font-size: 11.5px; font-weight: 600") && css.includes(".topbar-shell #infoBtn .ic { width: 23px; height: 23px")); 
check("v121 typo-cover stage scoped shrink", css.includes(".card.cover-typo .media { flex: none; aspect-ratio: 1.6; max-height: 38svh; }") && app.includes('" cover-typo"') && app.includes("!mediaListOf(it).length") && !/\.card \.media \{ flex: none; aspect-ratio: 1\.6/.test(css));
check("v122 topbar fade initial complete", !index.includes("channels-fade") && !css.includes("channels-fade"));
check("v122 gesture priority enforced", app.includes("rank: { sheet: 5, carousel: 4, channel: 3, ptr: 2, feed: 1 }"));
check("v122 news cleaning", app.includes("function cleanNewsSummary") && app.includes("Article URL:"));
check("v122 light rail no disc", css.includes('html[data-theme="light"] .rail-btn .ic') && css.includes(".rail-btn .circle, .rail-btn.starred .circle"));
check("v122 swipe perf paint gate", app.includes("feed-scrolling") && css.includes("body.feed-scrolling .card .media"));
check("v123 ambient soft no hard band", css.includes("v123 ambient soft") && css.includes("transparent 72%") && css.includes("border: 1px solid transparent"));
check("v124 audit fixes", app.includes('GestureArbiter.heldBy("ptr")') && app.includes('querySelectorAll(".segmented")') && app.includes("searchQuery") && css.includes("background-image: none !important") && !css.includes("body.feed-scrolling .card { content-visibility: visible"));
check("v125 PageShell single source", app.includes("function pageShell") && (app.match(/pageShell\(\{/g)||[]).length>=6 && css.includes(".page-shell-head") && !app.includes('class="page-head"'));
check("v125 sheet return stack", app.includes("const sheetStack") && app.includes("sheetRestoring") && app.includes("pop back to previous sheet") && app.includes('!sheetEl.hidden && e.key === "Escape"'));
check("v125 state separation", app.includes('data-state="loading"') && app.includes('data-state="empty"') && app.includes('data-state="error"') && app.includes("errorState(T.loadFail") && !app.includes('box.innerHTML = `<div class="page-msg">${esc(T.searchEmpty)}'));
{ const bf = readFileSync(new URL("../scripts/build-feed.mjs", import.meta.url), "utf8");
  check("v125 pool slimming", bf.includes("function slimPool") && bf.includes("slice(0, 420)") && bf.includes('m.u = "@"') && app.includes('m.u?.startsWith("@")')); }
check("v126 desktop own product", css.includes("v126 desktop as its own product") && css.includes("body { background-attachment: scroll; }") && css.includes(".sheet-handle { display: none; }") && app.includes("Start browsing") && app.includes('loading="lazy" decoding="async"'));
check("v127 carousel manual drag + topbar plain", app.includes("v127 manual carousel drag") && app.includes("lock compensation") && css.includes(".carousel { touch-action: pan-y; }") && !css.includes("channels-fade") && !readFileSync(new URL("../site/index.html", import.meta.url),"utf8").includes("chanMore"));
check("v127 dwell + translation label", app.includes("dwell system") && app.includes("chars * 28") && app.includes('readmeTranslated: "已翻译"') && !app.includes("机器翻译") && !app.includes("Machine translated"));
check("v128 dots bare stats dense copy", css.includes("v128 dots bare") && app.includes("no repeated hook") && !app.includes("${T.history} / ${T.later}"));
check("v129 review fixes", css.includes("v129 review fixes") && app.includes("info-meta-row") && app.includes("never bare ellipsis") && !app.includes('btn.textContent = "…"') && css.includes(".detail-rail .gallery-item { background: transparent"));
check("v130 desktop one breakpoint system", css.includes("v130 desktop re-optimization") && css.includes(".gallery-item:not(.loaded) { display: none; }") && css.includes(".gallery-sec:not(:has(.gallery-item.loaded))") && css.includes("#detailRail { display: block; width: var(--sp-316); }") && app.includes("gallery-sec") && app.includes('["notifications", ICONS.bell'));
check("v131 independent card boundary one system", css.includes("v131 independent card boundary") && css.includes("--card-edge: color-mix(in srgb, var(--text) 20%, transparent)") && css.includes("border: 1px solid var(--card-edge)") && css.includes(".work-tile, .work-og, .author-card, .share-card") && css.includes("background-color: var(--card-face)") && css.indexOf("v131 independent card boundary") > css.indexOf("border: 1px solid transparent"));
check("v132 news/project kind split", app.includes("function renderNewsRail") && app.includes('if (it.kind === "news") return renderNewsRail') && app.includes("news-smart-cover") && app.includes('newsImage: "资讯配图"') && app.includes('newsImage: "News image"') && app.includes('it.kind === "news" ? safeHref(it.url)') && css.includes("v132 news/project kind split") && css.includes("v132 tag system ONE GitHub Primer topic style"));
check("v133 audit batch routes+states", readFileSync(new URL("../site/_redirects", import.meta.url),"utf8").includes("/notifications / 200") && app.includes('location.pathname === "/notifications"') && app.includes("toggleLater(it)") && app.includes("entry.news") && app.includes("searchToken") && app.includes("e.isComposing") && app.includes('cache: "no-store"') && css.includes('body:not([data-view="home"]) #detailRail'));
check("v133 motion no hard cut", css.includes("@keyframes rail-in") && css.includes("rail-enter") && app.includes("paintedFull") && css.includes("prefers-reduced-motion"));
check("v134 ptr home feed only", app.includes('feedMode === "home" /* v134 PTR'));
check("v135 audit batch2", app.includes("v135+v183 carousel pauses") && app.includes("x.k === \"og\"") && app.includes("no rewind replay") && app.includes("v135+v183 only current slide plays") && app.includes("PTR zone map") && css.includes("v135 audit batch 2") && css.includes("initial-value: #10151d"));
check("v136 swipe+smart+rail", app.includes("lock compensation") && app.includes("spring snap") && app.includes("no repeated hook") && app.includes("whole tags within width budget") && css.includes(".carousel.dragging, .carousel.snapping") && css.includes("NO disc, NO mask"));
check("v137 pending all entries", ["comment: { valid","notifications: { valid","settings: { valid",'savePending("comment", it)','savePending("notifications")','savePending("settings")'].every(x=>app.includes(x)));
check("v137 starred beyond 300", (()=>{const s=readFileSync(new URL("../site/functions/_lib/session.js",import.meta.url),"utf8");return s.includes("per_page=100") && s.includes("Math.min(last, 10)");})()); /* v177: Link-bounded paging to 1000, not blind 2-10 */
check("v137 history pagination clear", app.includes("libraryMore") && app.includes("libraryClear") && app.includes("shown + 30"));
check("v137 profile calibre", app.includes("u.public_repos ?? data.works.length") && readFileSync(new URL("../site/functions/api/profile.js",import.meta.url),"utf8").includes("Math.min(last, 3)")); /* v179 Link-header parallel pages */
check("v137 manual language", app.includes("gitgit:langPref") && app.includes("data-uilang"));
check("v137 discover refresh", app.includes("renderDiscover(force") && app.includes("discoverRefresh") && app.includes("loadFeedPool(force)"));
check("v137 feed virtualization", app.includes("function pruneFeedWindow") && app.includes("feed-spacer") && css.includes(".feed-spacer"));
check("v137 README elements", app.includes("function renderMarkdown") && app.includes("md-badge") && app.includes("md-alert") && app.includes("md-task") && app.includes("loadReadmeInto") && css.includes(".md-body"));
check("v139 accessibility shell", !index.includes("user-scalable=no") && !index.includes("maximum-scale") && (index.match(/<main\b/g)||[]).length===1 && index.includes('class="skip-link"') && !index.includes('id="feed" aria-live') && css.includes(".skip-link:focus-visible"));
check("v139 sheet focus management", app.includes("sheetReturnFocus") && app.includes("function sheetFocusable") && app.includes('e.key !== "Tab" || !sheetOpen') && app.includes("focusSheet();"));
check("v139 dead liquid glass filters gone", !index.includes("gg-refract") && !index.includes("gg-lens") && !css.includes("backdrop-filter: url(#gg-"));
check("v139 headers canonical manifest", index.includes('rel="canonical"') && readFileSync(new URL("../site/_headers", import.meta.url),"utf8").includes("X-Content-Type-Options: nosniff") && manifest.includes('"orientation":"any"') && !manifest.includes('"orientation":"portrait"'));
check("v139 critical fetch timeouts", ['fetchTimeout("/api/auth/me"','fetchTimeout("/api/star"','fetchTimeout("/api/fork"','fetchTimeout("/api/news"','fetchTimeout("/api/notifications?all=1"'].every(x=>app.includes(x)) && !app.includes('await fetch("/api/'));
check("resource version sync index/sw/css", (() => { const v = index.match(/styles\.css\?v=(\d+)/)?.[1]; return v && index.includes(`/app.js?v=${v}`) && readFileSync(new URL("../site/sw.js", import.meta.url),"utf8").includes(`gitgit-shell-v${v}`) && css.includes(`v${v} `); })());
check("v140 CSP whitelist no unsafe script", (() => { const h = readFileSync(new URL("../site/_headers", import.meta.url), "utf8"); return h.includes("Content-Security-Policy:") && h.includes("script-src 'self' 'sha256-") && !/script-src[^;]*unsafe-inline/.test(h) && h.includes("object-src 'none'") && h.includes("frame-ancestors 'none'") && h.includes("connect-src 'self' https://api.github.com https://raw.githubusercontent.com") && h.includes("https://translate.googleapis.com"); })());
check("v140 no inline handlers", !/\bon(load|error|loadeddata|click)=/.test(app) && app.includes('data-err="remove"') && app.includes('addEventListener("error"'));
check("v140 dead code gone", !css.includes("#bottomNav") && !css.includes(".lg-") && !css.includes("heart-particle") && !app.includes("function mediaSrc") && !app.includes("function followFromFeed"));
check("v141 typo stage density all sizes", css.includes("v141 audit batch") && css.indexOf("v141 audit batch") > css.indexOf(".card.cover-typo .media { flex: 1 1 auto; max-height: none; }") && css.includes(".card.cover-typo .media { flex: none; aspect-ratio: 1.6; max-height: 46svh; }"));
check("v141 pageshell action pill + segmented contrast", css.includes(".page-shell-head .profile-top-actions .btn") && css.includes("border-radius: var(--r-pill); font-size: 13.5px") && css.includes(".segmented button.active {\n  background: var(--text); color: var(--bg);"));
check("v141 translation label state", app.includes("v141 label = current state") && app.includes('LANG === "zh" ? "已翻译" : "Translated"') && !app.includes('LANG === "zh" ? "译文" : "Translated"'));
check("v141 discover topic chip primer color", css.includes('body[data-view="discover"] .discover-chip[data-topic]') && css.includes("color: var(--topic-fg); background: var(--topic-bg);"));
check("v143 serial deploy lock", (() => { const d = readFileSync(new URL("../scripts/deploy-serial.py", import.meta.url), "utf8"); const p = readFileSync(new URL("../push_repo.py", import.meta.url), "utf8"); return d.includes("flock") && d.includes('"--branch", "main"') && d.includes("stage_payload") /* v191 supersedes readback wording */ && p.includes("GITGIT_DEPLOY_LOCK_HELD") && p.includes("scripts/deploy-serial.py"); })());
check("v143 components superseded marked", (() => { const c = readFileSync(new URL("../COMPONENTS.md", import.meta.url), "utf8"); return (c.match(/superseded/g) || []).length >= 15 && c.includes("现行正本（v143 清理）") && !c.includes("| 收藏 | Save |"); })());
check("v143 version marker sync", css.includes("v143 docs superseded"));
check("v144 auth avatar no duplicate initial", css.includes("#authBtn:has(img) .avatar-fallback { display: none; }"));
check("v145 readme task list no raw text", app.includes("function plainMdText") && app.includes("md-task") && app.includes('data-depth="${it.depth}"') && app.includes("renderMarkdown(buf.join") && css.includes(".md-body .md-task input") && readFileSync(new URL("../site/functions/_lib/enrich.js", import.meta.url),"utf8").includes("\\[[ xX]\\]"));
check("v146 typo stage ratio + discover pill", css.includes("calc(38svh * 1.6)") && css.includes("calc(42svh * 1.6)") && css.includes(".discover-channels .chip {") && css.includes("corner-shape: round"));
check("v147 server fetch timeouts + auth single avatar", readFileSync(new URL("../site/functions/api/auth/logout.js",import.meta.url),"utf8").includes("AbortSignal.timeout(5000)") && readFileSync(new URL("../site/functions/api/following-feed.js",import.meta.url),"utf8").includes("ghFetch(sess.token") && session.includes("AbortSignal.timeout(Math.max(50, Math.min(timeoutMs, remain)))") /* v191 deadline cap supersedes 500ms floor */ && css.includes("#authBtn:has(img) .avatar-fallback { display: none !important; }") && css.includes(".page-shell-head .profile-top-actions .btn { corner-shape: round; }"));
check("v148 single avatar system", css.includes(".avatar-wrap:has(> img) > .avatar-fallback") && css.includes(".rail-avatar-btn:has(> img) > .avatar-fallback"));
check("v149 summary language consistent", app.includes("function summarySources") && app.includes('contentLang() === "zh"') && !app.includes("it.summary_zh || it.summary || it.description")); /* v173 supersedes UI-keyed selection */
check("v150 safe external urls", app.includes("function safeHref") && app.includes("esc(safeHref(d.homepage))") && app.includes("esc(safeHref(detail.homepage))") && app.includes("esc(safeHref(it.url))") && !app.includes('href="${esc(d.homepage)}"') && !app.includes('href="${esc(it.url)}"') && app.includes('if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return "";'));
check("v151 safe media urls + css seal", app.includes("function safeMedia") && app.includes("const mediaSrc") && app.includes("cssMediaUrl") && app.includes("JSON.stringify(v)") && !app.includes("url('${esc(") && !/src="\$\{esc\((?:x\.u|it\.(?:avatar|image)|auth\.user\.avatar|u\.avatar|i\.avatar|src)\)\}"/.test(app) && app.includes("safeMedia(it.media)") && app.includes("url = safeMedia(url)"));
check("v152 readme reference links + autolink seal", app.includes("_mdRefs") && app.includes("v152 reference links") && app.includes("sealed.push(html)") && !app.includes("'$1<a href=\"$2\""));
check("v153 readme GFM completeness", app.includes("v153 GFM completeness") && app.includes("_mdFootnotes") && app.includes("md-footnotes") && app.includes("function mdSlug") && app.includes('href="#md-h-') && app.includes("md-align-") && app.includes("safe inline HTML") && app.includes("www\\.") && app.includes("mailto:") && css.includes("v153 audit batch") && css.includes(".md-body .md-align-right"));
check("v154 readme github remainder", app.includes("v154 GitHub README remainder") && app.includes("MD_EMOJI") && app.includes("md-math-block") && app.includes("md-pic-dark") && app.includes("mdImgAttrs") && app.includes("sameLine") && app.includes("startNum") && css.includes("v154 audit batch") && css.includes(".md-body .md-video"));
check("v155 readme language follows UI not OS", app.includes("v155 README language system") && app.includes("function readmePreferredLang") && app.includes("readmeLocalizedCandidates(pref)") && app.includes('"README.md", "README.markdown"') && app.includes("function translateMarkdown") && app.includes("readmeTrState") && app.includes("detailCacheKey") && !app.includes('const lang = (navigator.language || "en").toLowerCase();\n  const base = lang.split("-")[0];') && css.includes("v155 audit batch"));
check("v156 local state self-healing", app.includes("v156 local-state self-healing") && app.includes("getArray(key)") && app.includes("getObject(key)") && app.includes("const cleanEntryList") && app.includes("function pruneTimedCache") && app.includes("let laterList = cleanEntryList") && !app.includes("const laterList") && app.includes("libraryRenderToken") && app.includes("Parallel resolve (order preserved)") && app.includes("function writeProfileCache") && app.includes('["langTaste", langPref]') /* v192 dirty-key entries supersede direct set */ && !app.includes('store.set("langPref", langPref)') && css.includes("v156 audit batch") && css.includes(".page-shell-head .profile-top-actions .btn { white-space: nowrap;"));
check("v156 news public https fetch", (() => { const n = readFileSync(new URL("../site/functions/api/news.js", import.meta.url), "utf8"); return n.includes("function safePublicHttpsUrl") && n.includes("async function fetchPublicHttps") && n.includes('redirect: "manual"') && n.includes("metadata.google.internal") && n.includes("readBoundedText(got.res, 2000000)") && n.includes("fetchPublicHttps(url") && n.includes("fetchPublicHttps(rawUrl") && n.includes("fetchPublicHttps(f.url") && !n.includes('redirect: "follow"') && n.includes("0x10ffff"); })());
check("v157 request body hardening", session.includes("export async function readJsonBody") && session.includes('repo !== "." && repo !== ".."') && ["star", "fork", "follow", "notifications", "comments"].every((f) => readFileSync(new URL(`../site/functions/api/${f}.js`, import.meta.url), "utf8").includes("readJsonBody(request")) && !["star", "fork", "follow", "notifications", "comments"].some((f) => readFileSync(new URL(`../site/functions/api/${f}.js`, import.meta.url), "utf8").includes("await request.json()")));
check("v157 comments integrity", (() => { const c = readFileSync(new URL("../site/functions/api/comments.js", import.meta.url), "utf8"); return c.includes("function commentId") && c.includes("own comment") && c.includes("SELECT COUNT(*) AS n FROM comments c") && c.includes("VISIBLE_RULE") && !c.includes("count: results.length") && c.includes('typeof body.body === "string"'); })());
check("v157 cross-tab sync", app.includes("v157 cross-tab sync") && app.includes('addEventListener("storage"') && css.includes("v157 audit batch"));
check("v158 mutation origin guard", session.includes("export function sameOrigin") && session.includes("sec-fetch-site") && ["star","fork","follow","comments","notifications"].every((f)=>readFileSync(new URL(`../site/functions/api/${f}.js`,import.meta.url),"utf8").includes("sameOrigin(request)")) && readFileSync(new URL("../site/functions/api/auth/logout.js",import.meta.url),"utf8").includes("sameOrigin(request)"));
check("v158 notifications bad id not mark-all", (()=>{const n=readFileSync(new URL("../site/functions/api/notifications.js",import.meta.url),"utf8");return n.includes("hasOwnProperty.call(body, \"id\")") && n.includes('json({ error: "bad id" }, 400)') && n.includes("Array.isArray(raw)");})());
check("v158 sw cache discipline", (()=>{const s=readFileSync(new URL("../site/sw.js",import.meta.url),"utf8");return s.includes("v158 cache discipline") && s.includes('startsWith("/download/")') && s.includes('headers.has("range")') && s.includes("res.status === 200") && s.includes("You are offline");})());
check("v158 profile shape guards", (()=>{const p=readFileSync(new URL("../site/functions/api/profile.js",import.meta.url),"utf8");return p.includes("Array.isArray(batch1)") && p.includes("github shape") && p.includes("pagesPartial");})());
check("v159 upstream shape guards + language quote", (()=>{const lf=readFileSync(new URL("../site/functions/api/live-feed.js",import.meta.url),"utf8");const ff=readFileSync(new URL("../site/functions/api/following-feed.js",import.meta.url),"utf8");const cb=readFileSync(new URL("../site/functions/api/auth/callback.js",import.meta.url),"utf8");return lf.includes("Array.isArray(data?.items)") && lf.includes('language:"${String(lang)') && ff.includes("Array.isArray(rawFollowing)") && ff.includes("r?.full_name && !byName.has") && cb.includes("Number.isSafeInteger(me.id)") && session.includes("if (!r?.full_name) continue; /* v159") && !lf.includes("(await res.json()).items") && !ff.includes("(await followingRes.json()).map");})());
check("v160 mutation single-flight + stats origin + follow truth", (()=>{const st=readFileSync(new URL("../site/functions/api/stats.js",import.meta.url),"utf8");const fo=readFileSync(new URL("../site/functions/api/follow.js",import.meta.url),"utf8");const pr=readFileSync(new URL("../site/functions/api/profile.js",import.meta.url),"utf8");return app.includes("v160 mutation single-flight system") && app.includes("function beginMutation") && app.includes('beginMutation(key)') && app.includes("setStarOnce") && app.includes("toggleFollowOnce") && app.includes('`comment:${it.full_name}`') && app.includes('`report:${b.dataset.reportComment}`') && app.includes('language:"${topic.slice(5)') && st.includes("sameOrigin(request)") && st.includes('headers.get("sec-fetch-site")') && fo.includes("res.status !== 204 && res.status !== 404") && pr.includes("validLogin(q.get(\"login\"))") && css.includes("v160 audit batch");})());
check("v161 upstream failure never 500", (()=>{const lf=readFileSync(new URL("../site/functions/api/live-feed.js",import.meta.url),"utf8");const ff=readFileSync(new URL("../site/functions/api/following-feed.js",import.meta.url),"utf8");const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const nw=readFileSync(new URL("../site/functions/api/news.js",import.meta.url),"utf8");return session.includes("v161 upstream-failure system") && session.includes("github_unreachable") && session.includes("status: 502") && lf.includes("ghFetch(sess.token, `/search/repositories?${params}`") && ff.includes("ghFetch(sess.token, `/search/repositories?${params}`") /* v191 deadline arg */ && !lf.includes("api.github.com/search") && !ff.includes("api.github.com/search") && cm.includes('comments unavailable" }, 503') && cm.includes("async function commentsGet") && nw.includes("catch { return null; }") && css.includes("v161 audit batch");})());
check("v162 session fail-closed + host cookies + sw sync + atomic rate limit", (()=>{const sw=readFileSync(new URL("../site/sw.js",import.meta.url),"utf8");const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const cb=readFileSync(new URL("../site/functions/api/auth/callback.js",import.meta.url),"utf8");const ver=(index.match(/styles\.css\?v=(\d+)/)||[])[1];return session.includes("v162 fail-closed") && session.includes("material.length < 16") && session.includes("__Host-gg_session") && session.includes("__Host-gg_oauth") && session.includes("legacySessionCookieClear") && session.includes("readSessionCookie") && session.includes("sess.exp - sess.iat > SESSION_MAX_AGE + 300") && !session.includes('`gg_session=') && !session.includes('`gg_oauth=') && cb.includes("readOauthCookie(request)") && cb.includes("pending.verifier.length < 43") && sw.includes(`gitgit-shell-v${ver}`) && sw.includes(`/styles.css?v=${ver}`) && sw.includes(`/app.js?v=${ver}`) && cm.includes("Atomic insert: rate limit") && cm.includes("SELECT ?,?,?,?,?,?,?,?") && cm.includes("parent_id IS NULL))") && !cm.includes("per_min") && css.includes("v162 audit batch");})());
check("v163 identity by uid + two-level comments", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const me=readFileSync(new URL("../site/functions/api/auth/me.js",import.meta.url),"utf8");return session.includes("export const OWNER_UID = 269614376") && session.includes("export function isOwner") && cm.includes("isOwner(sess)") && !cm.includes("OWNER_LOGIN") && cm.includes("uid: r.uid") && cm.includes("parent_id IS NULL") && me.includes("id: sess.uid") && app.includes("const OWNER_UID = 269614376") && app.includes("auth.user?.id === OWNER_UID") && app.includes("auth.user.id === c.uid") && !app.includes('auth.user?.login === "songoao25"') && !app.includes("auth.user.login === c.login") && css.includes("v163 audit batch");})());
check("v164 moderation normalisation", (()=>{const m=readFileSync(new URL("../site/functions/_lib/moderation.js",import.meta.url),"utf8");return m.includes("v164 moderation normalisation system") && m.includes("\\p{Cf}") && m.includes("\\p{Mn}") && m.includes('"賭": "赌"') && m.includes('"а": "a"') && m.includes("de-obfuscated") && m.includes("hxxps?") && css.includes("v164 audit batch");})());
check("v165 pinyin homophone moderation", (()=>{const m=readFileSync(new URL("../site/functions/_lib/moderation.js",import.meta.url),"utf8");return m.includes("v165 pinyin/homophone moderation system") && m.includes("export function phoneticStream") && m.includes("PHONETIC_BLOCKED") && m.includes("CONTACT_MONEY") && m.includes('"taidu"') && m.includes("Dubois") && !m.includes('du: "赌睹堵杜毒肚渡镀独"') && css.includes("v165 audit batch");})());
check("v166 cache-header system", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const nw=readFileSync(new URL("../site/functions/api/news.js",import.meta.url),"utf8");return session.includes("v166 cache-header system") && session.includes('k.toLowerCase() === "set-cookie"') && session.includes("headers.set(k, v)") && !session.includes("for (const [k, v] of pairs) headers.append(k, v);") && cm.includes("s-maxage=30, stale-while-revalidate=60") /* v182 takedown-tightened, was 300/600 */ && nw.includes("stale-while-revalidate=3600") && nw.includes("max-age=60, s-maxage=300") && css.includes("v166 audit batch");})());
check("v167 strict identity/type system", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const st=readFileSync(new URL("../site/functions/api/star.js",import.meta.url),"utf8");const fo=readFileSync(new URL("../site/functions/api/follow.js",import.meta.url),"utf8");const hd=readFileSync(new URL("../site/_headers",import.meta.url),"utf8");const ver=(index.match(/styles\.css\?v=(\d+)/)||[])[1];return session.includes("export function validLogin") && session.includes("export function validCommentKey") && session.includes("export function boolField") && session.includes("news:[a-z0-9]{1,16}") && app.includes("function commentKey") && cm.includes("legacyNewsKey") && st.includes('boolField(body, "starred")') && fo.includes('boolField(body, "following")') && fo.includes("validLogin(body.login)") && cm.includes('boolField(body, "approve")') && cm.includes("validCommentKey(repo)") && !cm.includes("body.approve ?") && !st.includes("!== false") && !fo.includes("!== false") && !/icon-(192|512)\.png\n  Cache-Control: public, max-age=31536000, immutable/.test(hd) && app.includes(`/qr.js?v=${ver}`) && css.includes("v167 audit batch");})());
check("v168 deep-link/history system", (()=>{const nf=readFileSync(new URL("../site/404.html",import.meta.url),"utf8");return app.includes("v168 deep-link/history system") && app.includes("function validLogin(s)") && app.includes("function validFullName(s)") && app.includes("validFullName(repoParam)") && !app.includes("[\\w.-]+\\/[\\w.-]+$/.test(repoParam)") && app.includes("if (!validFullName(full)) throw") && app.includes("bad repo shape") && app.includes("validFullName(row.dataset.repo)") && app.includes("openAuthorFeed(login, items, hit.full_name, tab, false)") && app.includes("ggSheet") && app.includes("sheetHistSuppress") && app.includes("landedElsewhere") && !app.includes("window.addEventListener(\"popstate\", () => { routeFromLocation(); });") && nf.includes("MITNC-1.0") && nf.includes("tdm-reservation") && css.includes("v168 audit batch");})());
check("v169 back pill in nav chrome never floats over card", index.indexOf('id="backPill"') > index.indexOf('class="topbar-shell"') && index.indexOf('id="backPill"') < index.indexOf('class="channels-wrap"') && (index.match(/id="backPill"/g)||[]).length===1 && css.includes("v169 audit batch") && css.includes("#backPill {\n  position: relative; z-index: 1;") && css.includes('body[data-feed-mode="author"] .channels-wrap { visibility: hidden; pointer-events: none; }') && css.includes("grid-area: channels; justify-self: start") && css.includes("@keyframes back-pill-in") && css.includes("#backPill[hidden] { display: none !important; }"));
check("v170 localized accessible chrome and named dialog", app.includes("v170 localized accessible chrome") && app.includes("function applyChromeLabels()") && app.includes("applyChromeLabels();") && app.includes('setLabel("#channels", T.channelsLabel)') && app.includes('setLabel("#infoBtn", T.menu)') && app.includes('setLabel("#detailRail", T.detailLabel)') && app.includes('setLabel("#deskNav", T.desktopNav)') && app.includes('setLabel("#sheetClose", T.close)') && app.includes('setLabel("#notifications", T.notifications)') && app.includes('aria-label="${T.back}"') && !app.includes('aria-label="Back"') && app.includes("T.footnote(n)") && !app.includes('aria-label="footnote ${n}"') && app.includes("T.taskDone") && app.includes("T.taskTodo") && app.includes("function syncSheetLabel") && app.includes('label: sheetEl.getAttribute("aria-label")') && app.includes("syncSheetLabel(prev.label)") && css.includes("v170 audit batch"));
check("v171 manual preference + shortcut guard", app.includes("v171 manual-preference system") && app.includes("function syncThemeColor()") && app.includes("syncThemeColor();") && app.includes('querySelectorAll(\'meta[name="theme-color"]\')') && app.includes("v171 chrome follows manual theme") && app.includes('toLocaleDateString(LANG === "zh" ? "zh-CN" : "en-US"); /* v171 UI locale') && !app.includes(".toLocaleDateString();") && app.includes("v171 shortcut guard") && app.includes("e.metaKey || e.ctrlKey || e.altKey || e.isComposing") && app.includes("ae?.isContentEditable") && css.includes("v171 audit batch"));
check("v172 copy/share system", app.includes("v172 copy/share system") && app.includes("async function copyText") && app.includes("async function shareOrCopy") && app.includes('document.execCommand("copy")') && app.includes("T.copyFail") && app.includes("T.savedImage") && (app.match(/navigator\.clipboard\.writeText/g)||[]).length===1 && !app.includes("catch { /* user cancelled */ }") && !app.includes("catch { toast(it.url); }") && css.includes("v172 audit batch"));
check("v173 content-language system", app.includes("v173 content-language system") && app.includes("function contentLang()") && app.includes("function summarySources") && app.includes("trFollowUi") && app.includes('gitgit:trSettings') && !app.includes('LANG === "zh" ? (it.summary_zh') && css.includes("v173 audit batch"));
check("v174 entity system", (()=>{const en=readFileSync(new URL("../site/functions/_lib/enrich.js",import.meta.url),"utf8");const nw=readFileSync(new URL("../site/functions/api/news.js",import.meta.url),"utf8");const mapOf=(s)=>s.slice(s.indexOf("const ENT_MAP"),s.indexOf("};",s.indexOf("const ENT_MAP")));return app.includes("v174 entity system") && mapOf(app)===mapOf(en) && mapOf(app)===mapOf(nw) && nw.includes("function decodeAll(s) { return decode(s); }") && !nw.includes("&rsquo;|&lsquo;") && css.includes("v174 audit batch");})());
check("v175 pool phase-lock + guards CI ships push script", (()=>{const patrol=readFileSync(new URL("../.github/workflows/feed-patrol.yml",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");return patrol.includes("age_min <= 55") && !patrol.includes("age_min <= 70") && patrol.includes("phase-lock") && push.includes('"shot-v119.mjs", "shot-v120.mjs"') && css.includes("v175 audit batch");})());
check("v176 pool state + prune + sw shell discipline", (()=>{const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const sw=readFileSync(new URL("../site/sw.js",import.meta.url),"utf8");const hd=readFileSync(new URL("../site/_headers",import.meta.url),"utf8");return bf.includes("v176: enriched_at/last_seen are NOT derivable") && !bf.includes("delete it.enriched_at") && !bf.includes("delete it.last_seen") && bf.includes("const stale = (it) => !it.enriched_at") && !bf.includes("!Array.isArray(it.media_list)") && bf.indexOf("searchOk < 12") < bf.indexOf("const candidates") && bf.includes("prevGen") && app.includes("v176: spacer replaces removed cards 1:1") && app.includes("calc(${n} * 100svh)") && !app.includes("feedEl.scrollTop = Math.max(0, feedEl.scrollTop - remove.length") && sw.includes('c.put("/", copy)') && sw.includes('url.pathname !== "/feed.json"') && !sw.includes("svg|png|json") && hd.includes("/feed.json\n  Cache-Control: no-cache") && css.includes("v176 audit batch") && css.includes("contain-intrinsic-size: auto 100svh") && !css.includes("contain-intrinsic-size: auto 100dvh");})());
check("v177 feed gen + detail scope + news linear + starred paging", (()=>{const nw=readFileSync(new URL("../site/functions/api/news.js",import.meta.url),"utf8");const me=readFileSync(new URL("../site/functions/api/auth/me.js",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const detail=app.slice(app.indexOf("function renderDetail("),app.indexOf("function markNotInterested"));return app.includes("v177 feed generation system") && app.includes("function invalidateFeedLoad()") && (app.match(/bailIfStale\(\)/g)||[]).length>=6 && app.includes("invalidateFeedLoad(); /* v177 in-flight home load must not land here */") && !detail.includes("document.querySelectorAll") && detail.includes('sheetBodyEl.querySelectorAll("[data-topic]")') && app.includes("v177: fallback index must subtract the virtualization spacer") && app.includes("data.starred_ok !== false") && nw.includes("function extractBlocks(") && nw.includes("function stripBlocks(") && !nw.includes("matchAll(/<article") && !nw.includes("<\\/\\1>") && !nw.includes("CDATA\\[([") && nw.includes("v177: all-sources-failed empty list") && session.includes('rel="last"') && session.includes("partial") && !session.includes("[2,3,4,5,6,7,8,9,10].map(page)") && me.includes("starred_ok") && me.includes("starred_partial") && push.includes('"shot-v121.mjs"') && css.includes("v177 audit batch");})());
check("v178 race/contract/signed-news/push-retry system", (()=>{const nw=readFileSync(new URL("../site/functions/api/news.js",import.meta.url),"utf8");const nt=readFileSync(new URL("../site/functions/api/notifications.js",import.meta.url),"utf8");const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const dep=readFileSync(new URL("../scripts/deploy-serial.py",import.meta.url),"utf8");return app.includes("v178 generation token") && app.includes("openComments._gen") && app.includes("listEl.querySelector(\"#commentRetry\")") && app.includes("searchToken++; $(\"#searchResults\")") && app.includes("posterUrls") && app.includes("URL.revokeObjectURL") && app.includes("openPosterPreview._gen") && app.includes("newsArticleUrl(it)") && (app.match(/api\/news\?article=/g)||[]).length===1 && nt.includes('method: hasId ? "PATCH" : "PUT"') && nw.includes("v178 total deadline") && nw.includes("budgetMs = 3500") && nw.includes("verifyArticleSig") && nw.includes("signNewsItems(env, capped)") && bf.includes("prevChannels") && push.includes("rebuilding on fresh parent") && push.includes("PUSH FAILED") && push.includes('"shot-v122.mjs"') && dep.includes("/app.js?v={ver}") && dep.includes("gitgit-shell-v{ver}") && css.includes("v178 audit batch");})());
/* v178: every file guards read must ship in push FILES, or guards CI
   crashes ENOENT while local runs pass (v175 class, now generic). */
check("v178 guards-read files all in push FILES", (()=>{const src=readFileSync(new URL("./guards.mjs",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const paths=[...src.matchAll(/new URL\("\.\.\/([^"$]+)"/g)].map((m)=>m[1]);return paths.length>20 && paths.every((p)=>push.includes(`"${p}"`));})());
check("v179 audit batch system", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const nw=readFileSync(new URL("../site/functions/api/news.js",import.meta.url),"utf8");const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const en=readFileSync(new URL("../site/functions/_lib/enrich.js",import.meta.url),"utf8");const sw=readFileSync(new URL("../site/sw.js",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const dep=readFileSync(new URL("../scripts/deploy-serial.py",import.meta.url),"utf8");const hd=readFileSync(new URL("../site/_headers",import.meta.url),"utf8");const inline=(index.match(/<script>([\s\S]*?)<\/script>/)||[])[1]||"";const hash=createHash("sha256").update(inline).digest("base64");return !app.includes("openNewsDetail") && app.includes("openNewsPost._t") && app.includes("fileLang !== pref") && !app.includes("contentLang !== pref") && app.includes("ro.unobserve(el)") && app.includes("topicGen++") && app.includes("notifMarkedAll") && app.includes("openNotifications(false)") && app.includes("prevScroll") && app.includes("stale-velocity decay") && app.includes("dx = 0; /* v179") && cm.includes("status<>'deleted'") && cm.includes("DELETE FROM comment_reports WHERE comment_id=?") && cm.includes("env.DB.batch([") && cm.includes("status='visible'") && !session.includes('c.gg_session') && !session.includes('c.gg_oauth') && nw.includes("v179: same host rules") && nw.includes("Math.floor(Date.now() / 86400000) * 86400") && en.includes("tags are RECOMPUTED") && bf.includes("small-channel quota") && bf.includes("quality gate") && bf.includes("zh_checked_at") && bf.includes("AbortSignal.timeout(20000)") && push.includes("concurrent source commit touched") && push.includes("unchanged skipped") && push.includes('"shot-v123.mjs"') && dep.includes("QUOTA STOP") && dep.includes("sha256") && sw.includes('CACHE.endsWith("-v" + ver)') && !sw.includes("ignoreSearch: true") && hd.includes(`'sha256-${hash}'`) && css.includes("v179 audit batch");})());
check("v180 audit batch system", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const nw=readFileSync(new URL("../site/functions/api/news.js",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");return app.includes("nodes: [...sheetBodyEl.childNodes]") && app.includes("replaceChildren(...(prev.nodes") && !app.includes("sheetBodyEl.innerHTML = prev.html") && (app.match(/e\.key === "Escape"/g)||[]).length===1 && app.includes("hasMore = remaining.length > items.length") && app.includes("keep-cards refresh failed") && app.includes("data-login-sheet") && app.includes("discoverGen") && app.includes("profileGen") && app.includes("feedDirty") && app.includes("cache-bust")===false && cm.includes("bad param") && nw.includes("bad param") && push.includes("fail closed") && push.includes('"shot-v124.mjs"') && css.includes("v180 audit batch");})());
check("v181 server/pool audit system", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const ff=readFileSync(new URL("../site/functions/api/following-feed.js",import.meta.url),"utf8");const pf=readFileSync(new URL("../site/functions/api/profile.js",import.meta.url),"utf8");const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const en=readFileSync(new URL("../site/functions/_lib/enrich.js",import.meta.url),"utf8");const patrol=readFileSync(new URL("../.github/workflows/feed-patrol.yml",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const schema=readFileSync(new URL("../comments/schema.sql",import.meta.url),"utf8");return schema.includes("idx_reports_uid") && cm.includes("counted") && cm.includes("VISIBLE_RULE") && ff.includes("chunksOk") && ff.includes("truncated") && pf.includes("follow_unknown") && pf.includes("pagesPartial") && bf.includes("skipping rebuild") && bf.includes("zhDefinitive") && bf.includes("topics_all") && bf.includes("readCapped") && en.includes("reference-style images") && en.includes("snake_case") && patrol.includes("already active") && push.includes("DELETED") && push.includes('"shot-v125.mjs"') && css.includes("v181 audit batch");})());
check("v182 residual stock/stats/takedown system", (()=>{const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const st=readFileSync(new URL("../site/functions/_lib/stats.js",import.meta.url),"utf8");const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");return bf.includes("stock verification") && bf.includes("verified_at") && bf.includes("verified_removed") && bf.includes("r.archived || r.disabled || r.private || r.fork") && st.includes("countEventOnce") && st.includes("HMAC") && st.includes("__stats-dedupe") && cm.includes("s-maxage=15, stale-while-revalidate=30") && cm.includes("s-maxage=30, stale-while-revalidate=60") && app.includes("counted) load()") && app.includes("data-review-repo") && push.includes('"shot-v126.mjs"') && css.includes("v182 residual batch");})());
check("v183 three-way audit system", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const nw=readFileSync(new URL("../site/functions/api/news.js",import.meta.url),"utf8");const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const en=readFileSync(new URL("../site/functions/_lib/enrich.js",import.meta.url),"utf8");const patrol=readFileSync(new URL("../.github/workflows/feed-patrol.yml",import.meta.url),"utf8");const feedWf=readFileSync(new URL("../.github/workflows/feed.yml",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const dep=readFileSync(new URL("../scripts/deploy-serial.py",import.meta.url),"utf8");const hd=readFileSync(new URL("../site/_headers",import.meta.url),"utf8");const inline=(index.match(/<script>([\s\S]*?)<\/script>/)||[])[1]||"";const hash=createHash("sha256").update(inline).digest("base64");return app.includes("sheetGen") && app.includes("captureAuthIntent") && app.includes("pauseAllVideos") && app.includes("newsFailAt") && app.includes("calc(${n} * 100svh)") && app.includes("syncCardInert") && app.includes("markFeedDirty") && !app.includes('addEventListener("gesturestart"') && index.includes("noscript-msg") && hd.includes(`'sha256-${hash}'`) && session.includes("strictQuery") && session.includes("privateGetAllowed") && session.includes("verifyGitHubToken") && session.includes("coalescePrivate") && cm.includes("v183 atomic report") && cm.includes("VISIBLE_RULE") && nw.includes("article_ok") && bf.includes("search_evicted") && bf.includes("enriched_only_at") && en.includes("rawRepoUrl") && patrol.includes("force") && feedWf.includes("--force") && dep.includes("--force-after-quota-review") && dep.includes("allow-downgrade") && push.includes('"shot-v127.mjs"') && push.includes('"worker/wrangler.toml"') && push.indexOf('"worker/wrangler.toml"') > push.indexOf("DELETED") && css.includes("v183 audit batch");})());
check("v184 author-virt/carousel-scheduler/rail/readme-dedup/touch/fields/held system", (()=>{const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");return app.includes("v184 author/list virtualization") && app.includes("function openWindowedFeed") && app.includes("function appendFeedTail") && app.includes("feedTailItems = []") && !app.includes('if (feedMode !== "home") return;\n  const cards') && app.includes("v184 carousel single scheduler") && app.includes("function kickCarousel") && app.includes("card._car = {") && (app.match(/carouselTimer = setTimeout/g)||[]).length===2 && !app.includes("const schedule = () =>") && app.includes("v184 rail redraw discipline") && app.includes("keepReadme") && app.includes("prevFocusId") && app.includes("v184 README/detail in-flight dedup") && app.includes("detailInflight") && app.includes("readmeInflight") && app.includes("function fetchReadmeMd") && app.includes("article_ok: n.article_ok !== false") && app.includes("it.article_ok === false") && app.includes("data.truncated") && app.includes("unread_capped") && app.includes("revoke_failed") && app.includes("starred_truncated") && app.includes("heldMineList") && app.includes("data-del-held") && css.includes("v184 audit batch") && css.includes(".topic::after") && push.includes('"shot-v128.mjs"');})());
check("v185 three-way audit system", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const nw=readFileSync(new URL("../site/functions/api/news.js",import.meta.url),"utf8");const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const feedWf=readFileSync(new URL("../.github/workflows/feed.yml",import.meta.url),"utf8");const gw=readFileSync(new URL("../.github/workflows/guards.yml",import.meta.url),"utf8");const dep=readFileSync(new URL("../scripts/deploy-serial.py",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const st=readFileSync(new URL("../site/functions/_lib/stats.js",import.meta.url),"utf8");return app.includes("v185 watchdog") && app.includes("settledItem()?.full_name !== it.full_name") && app.includes('role="button" tabindex="0"') && app.includes("visualViewport") && app.includes("trSlot") && app.includes("renderNotifList._t") && app.includes("keepFull: replace") && index.includes("interactive-widget=resizes-content") && css.includes("v185 audit batch") && css.includes("--kb") && session.includes("Object.hasOwn(spec, key)") && cm.includes("Object.hasOwn(ACTION_FIELDS, action)") && cm.includes("canonicalCommentKey") && cm.includes("lower(c.repo)") && nw.includes('it.source !== "Hacker News"') && st.includes("statsInflight") && feedWf.includes("ok=1; break") && !feedWf.includes("exit 0) ||") && dep.includes("start_new_session=True") && dep.includes("killpg") && dep.includes("LIVE BASELINE UNVERIFIED") && dep.includes("feed\\.json\\.tmp-") && bf.includes("v185 shape guard") && bf.includes("future stamp") && bf.includes("enrich-only pool") && gw.includes("permissions:") && gw.includes("find site/functions") && push.includes('"shot-v129.mjs"');})());
check("v185 push FILES drift (functions+workflows all ship)", (()=>{const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const walk=(d)=>readdirSync(new URL("../"+d,import.meta.url),{withFileTypes:true}).flatMap((e)=>e.isDirectory()?walk(d+"/"+e.name):[d+"/"+e.name]);const files=[...walk("site/functions"),...walk(".github/workflows")];return files.length>15 && files.every((f)=>push.includes(`"${f}"`));})());
check("v186 audit batch system", (()=>{const ff=readFileSync(new URL("../site/functions/api/following-feed.js",import.meta.url),"utf8");const lf=readFileSync(new URL("../site/functions/api/live-feed.js",import.meta.url),"utf8");const me=readFileSync(new URL("../site/functions/api/auth/me.js",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const dep=readFileSync(new URL("../scripts/deploy-serial.py",import.meta.url),"utf8");return app.includes("v186 body-aware timeout") && app.includes("authFailAt") && app.includes("data.following_ok") && app.includes("v186 recheck exclusions") && app.includes("malformed % anchor") && app.includes("toast(T.loadFail)") && !app.includes("T.loadFailed") && css.includes("v186 audit batch") && css.includes("#sheet.sheet-comments.full") && ff.includes("v186 keep items") && lf.includes("v186 direct source counts") && lf.includes("scope missing = silent skip") && me.includes("following_ok") && push.includes("running guards before direct push") && push.includes('"shot-v130.mjs"') && dep.includes("v186 snapshot covers push payload") && dep.includes("dev\\.vars");})());
check("v187 comments canonical + tr priority + profile contract", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const pf=readFileSync(new URL("../site/functions/api/profile.js",import.meta.url),"utf8");const me=readFileSync(new URL("../site/functions/api/auth/me.js",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");return cm.includes("canonicalCommentKey") && cm.includes("LEGACY_NEWS_RE") && cm.includes("repos[i - 1] >= r") && app.includes("v187 ONE canonical key") && app.includes(".sort().slice(0, 30)") && app.includes("v187 translation priority scheduler") && app.includes("trPromote") && app.includes("bumpTrEpoch") && app.includes("chunk-level slot") && app.includes("edgeTokenPromise") && app.includes("profile cache schema v2") && app.includes("follow_state") && app.includes("5min memory TTL") && app.includes("mutationEpoch") && app.includes("following_truncated") && pf.includes("sections:") && pf.includes("follow_state") && pf.includes("v187 page drift") && me.includes("exactly-500") && session.includes("exactly-1000") && css.includes("v187 audit batch") && push.includes('"shot-v131.mjs"') && (app.match(/translateText\(/g)||[]).length>=2 && !app.includes("let trActive = 0; const trQueue = [];\nfunction trSlot()");})());
check("v188 stock-verify gate reachable", (()=>{const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");return bf.includes("v188 trigger fix") && bf.includes("(it.last_seen || now) < now") && bf.includes("verified_probed: probe.length") && !bf.includes("now - (it.last_seen || now) > DAY") && css.includes("v188 audit batch") && push.includes('"shot-v132.mjs"');})());
check("v189 three-way audit system", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const me=readFileSync(new URL("../site/functions/api/auth/me.js",import.meta.url),"utf8");const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const dep=readFileSync(new URL("../scripts/deploy-serial.py",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const quota=readFileSync(new URL("../scripts/cf-quota-monitor.py",import.meta.url),"utf8");return app.includes("v189 pointerId isolation") && app.includes("pressId") && app.includes("chanId") && app.includes("ptrId") && !app.includes("GestureArbiter.release(GestureArbiter.owner);") && app.includes("feedReloadQueued = { opts:") && app.includes("loadFeed(true, q.opts)") && app.includes('ae?.getAttribute?.("role") === "button"') && app.includes("function flushPrefs()") && app.includes("function clearFeedCards()") && (app.match(/feedEl\.innerHTML = "";/g)||[]).length===1 && session.includes("SESSION_ABSOLUTE_MAX") && session.includes("orig_iat") && session.includes("v189 invalidation generation") && session.includes('json({ error: "github_unavailable" }, 502)') && cm.includes("approve ? -1 : 0") && cm.includes("held_total") && cm.includes("reports>=0") && me.includes("Link-parallel") && me.includes("makeDeadline(HANDLER_BUDGET_MS.me)") /* v191 budget single source */ && bf.includes("select first, probe retained") && bf.includes("verified_retained") && dep.includes("FEED PREFLIGHT FAILED") && dep.includes("ast.parse") && dep.includes("quota monitor state age") && quota.includes("rolling 60min") && push.includes("own_commits") && push.includes("lost PATCH response reconciled") && push.includes('"shot-v133.mjs"') && css.includes("v189 audit batch");})());
check("v190 three-way audit system", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const lf=readFileSync(new URL("../site/functions/api/live-feed.js",import.meta.url),"utf8");const pf=readFileSync(new URL("../site/functions/api/profile.js",import.meta.url),"utf8");const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const dep=readFileSync(new URL("../scripts/deploy-serial.py",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const quota=readFileSync(new URL("../scripts/cf-quota-monitor.py",import.meta.url),"utf8");return app.includes("v190 single auth repaint") && app.includes("epoch !== authEpoch") && app.includes("repaintAuthControls()") && !app.includes('GestureArbiter.claim("carousel"') && app.includes("topicGen++; /* v190 channel") && app.includes("forkSheetGen") && app.includes("ambInflight") && app.includes("ambTrim(ambCache, 240)") && css.includes(".card.settled .carousel { will-change: scroll-position; }") && cm.includes("AND reports>=0") && cm.includes("cheap field validation BEFORE verifyGitHubToken") && cm.indexOf("cheap field validation BEFORE") > cm.indexOf("async function commentsPost") /* v191: v190 block was in GET, killed every comments GET */ && lf.includes("v190 aux") && lf.includes("isRateLimited(res) ||") && pf.includes("v190 no-Link probe") && bf.includes("zhDueItem") && dep.includes("EQUAL-VERSION ASSET DRIFT") && quota.includes("v190 Pages Functions count against") && quota.includes("truncated at limit 1000") && !quota.includes('"pages_functions_requests": 100_000') && push.includes('"shot-v134.mjs"') && css.includes("v190 audit batch");})());
check("v191 delete-reanchor/focus/deadline/bucket/news-cache/staging system", (()=>{const cm=readFileSync(new URL("../site/functions/api/comments.js",import.meta.url),"utf8");const nw=readFileSync(new URL("../site/functions/api/news.js",import.meta.url),"utf8");const dep=readFileSync(new URL("../scripts/deploy-serial.py",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const ops=readFileSync(new URL("../OPS.md",import.meta.url),"utf8");const comp=readFileSync(new URL("../COMPONENTS.md",import.meta.url),"utf8");const gi=readFileSync(new URL("../.gitignore",import.meta.url),"utf8");const cb=readFileSync(new URL("../site/functions/api/auth/callback.js",import.meta.url),"utf8");return app.includes("function removeFeedCardsWhere") && (app.match(/removeFeedCardsWhere\(\(ci\)/g)||[]).length===2 && app.includes("pendingFeedAnchor") && app.includes("T.feedEmpty") && (app.match(/feedEmpty:/g)||[]).length===2 && app.includes("const VIEW_ELS") && app.includes("VIEW_ELS[name]?.focus({ preventScroll: true })") && app.includes("!sheetOpen && activeBefore") && app.includes('if (currentView === "search") $("#searchInput")?.focus()') && app.includes("res.status === 429 || res.status === 503") && app.includes("newsCachePartial") && !app.includes("AbortSignal.timeout(8000)") && (index.match(/tabindex="-1"/g)||[]).length>=7 && css.includes('section[tabindex="-1"]:focus') && css.includes("v191 view-switch focus") && session.includes("HANDLER_BUDGET_MS") && session.includes("function makeDeadline") && session.includes("function chargeUid") && session.includes("rateLimitedResponse") && cm.indexOf("cheap field validation BEFORE") > cm.indexOf("async function commentsPost") && nw.includes("rawBlocks") && nw.includes("partial, sources_ok") && !/cf: \{ cacheTtl:/.test(nw) && nw.includes("cacheTtlByStatus") && cb.includes("HANDLER_BUDGET_MS.callback") && dep.includes("def stage_payload") && dep.includes("O_NOFOLLOW") && dep.includes('cwd=os.path.join(staging, "site")') && !dep.includes('cwd=os.path.join(ROOT, "site")') && dep.includes("GITGIT_MANIFEST_SHA256") && dep.includes("clean_stale_staging") && push.includes('"a+")') && push.includes("_direct_snapshot") && push.includes("GITGIT_MANIFEST_SHA256") && push.includes('"shot-v135.mjs"') && push.includes('"tests/server-behavior.mjs"') && gi.includes(".deploy-staging-*/") && ops.includes("staging 封印") && comp.includes("v191 删卡重锚");})());
check("v192 three-way audit + zh stampede + icon defect", (()=>{const nw=readFileSync(new URL("../site/functions/api/news.js",import.meta.url),"utf8");const lo=readFileSync(new URL("../site/functions/api/auth/logout.js",import.meta.url),"utf8");const en=readFileSync(new URL("../site/functions/_lib/enrich.js",import.meta.url),"utf8");const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const schema=readFileSync(new URL("../comments/schema.sql",import.meta.url),"utf8");const icon=readFileSync(new URL("../ICON.md",import.meta.url),"utf8");return css.includes("#profile, #discover, #settings, #search, #library, #notifications {\n  height: 100svh") && app.includes('isDesktop() && currentView === "home"') && app.includes("prefSnapshot") && app.includes("function pushRoute") && app.includes("function repaintStar") && app.includes("v192 same auto gate") && app.includes("sentReplyTo") && session.includes("hard cap with oldest-first") && session.includes("v192 evict only completed+expired") && nw.includes("canonical cache key") && nw.includes('endsWith(".songsong.win")') && lo.includes("chargeUid(sess.uid") && en.includes("v192 same host gate") && bf.includes("zhOnlyItems") && bf.includes("zh stampede guard") && schema.includes("idx_comments_lower_repo") && icon.includes("未定版") && manifest.includes("icon-maskable-512") && push.includes('"shot-v136.mjs"') && push.includes('"ICON.md"') && css.includes("v192 unified secondary-page");})());
/* v190 syntax preflight: guards used to only substring-read build-feed
   / quota monitor, so a syntax error shipped to main green. Parse them. */
check("v190 syntax preflight build-feed+quota", (()=>{try{execFileSync(process.execPath,["--check",new URL("../scripts/build-feed.mjs",import.meta.url).pathname]);execFileSync("python3",["-c","import sys;compile(open(sys.argv[1]).read(),sys.argv[1],'exec')",new URL("../scripts/cf-quota-monitor.py",import.meta.url).pathname]);return true;}catch{return false;}})());
check("v193 pool-CI/small-channel/no-id/workflow-SHA/heartbeat/landscape/tag system", (()=>{const bf=readFileSync(new URL("../scripts/build-feed.mjs",import.meta.url),"utf8");const chk=readFileSync(new URL("../scripts/check-feed-pool.mjs",import.meta.url),"utf8");const feedWf=readFileSync(new URL("../.github/workflows/feed.yml",import.meta.url),"utf8");const patrol=readFileSync(new URL("../.github/workflows/feed-patrol.yml",import.meta.url),"utf8");const gw=readFileSync(new URL("../.github/workflows/guards.yml",import.meta.url),"utf8");const dep=readFileSync(new URL("../scripts/deploy-serial.py",import.meta.url),"utf8");const push=readFileSync(new URL("../push_repo.py",import.meta.url),"utf8");const uses=[feedWf,patrol,gw].join("\n").match(/uses: [^\n]+/g)||[];return uses.length===4 && uses.every((u)=>/@[0-9a-f]{40} # v\d/.test(u)) && patrol.includes("persist-credentials: false") && gw.includes("persist-credentials: false") && gw.includes("check-feed-pool.mjs") && feedWf.includes("Validate pool quality") && feedWf.includes("FEED_HEARTBEAT_URL") && patrol.includes("age_min > 120") && chk.includes("channel") && chk.includes("no-id items") && bf.includes("quota was a ceiling") && bf.includes("channel round-robin") && bf.includes("no-id identity guard") && bf.includes("identityOk") && bf.includes("no-id stock probes first") && dep.includes("LEFTOVER DEPLOY STATE") && dep.includes("write_state") && css.includes("v193 landscape safe-area system") && css.includes("orientation: landscape") && css.includes("var(--safe-right)") && app.includes("v193 tag system") && app.includes("function meaningfulTopic") && app.includes("function displayTopics") && app.includes("SMART_TOPIC_DUP") && !app.includes("${esc(t)} · ${n}") && app.includes("个项目") && push.includes('"shot-v137.mjs"') && push.includes('".github/dependabot.yml"') && push.includes('"scripts/check-feed-pool.mjs"');})());
check("v194 internal threshold never surfaces", !app.includes("toast(T.starredTruncated)") && app.includes("v194 internal echo cap") && css.includes("v194 internal thresholds"));
check("v195 safe-area remainder", css.includes("v195 safe-area remainder") && css.includes('html[lang="en"] .topbar-shell { padding-left: calc(var(--sp-10) + var(--safe-left))') && css.includes(".sheet-close { right: calc(var(--sp-10) + var(--safe-right))"));
process.exit(fails ? 1 : 0);


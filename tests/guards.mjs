// gitgit guards: terminology, empty states, alignment CSS, cover spec.
// Run: node tests/guards.mjs  (exit 1 on any failure)
import { readFileSync } from "node:fs";
const app = readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../site/styles.css", import.meta.url), "utf8");
const manifest = readFileSync(new URL("../site/manifest.webmanifest", import.meta.url), "utf8");
const glass = readFileSync(new URL("../site/glass.js", import.meta.url), "utf8");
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
check("no heart icon refs", !/heart/i.test(app));
check("Octicons star path", app.includes("M8 .25a.75.75 0 0 1 .673.418"));
check("no bare dash empty state", !app.includes('page-msg">—'));
check("emptyState component used >=6", (app.match(/emptyState\(/g) || []).length >= 6);
check("rate limit is toast not banner", app.includes("toast(T.profilePartial)") && !app.includes('class="profile-partial"'));
check("auto-translate default on", app.includes("auto: true"));
check("install prompt suppressed", app.includes('addEventListener("beforeinstallprompt"'));
check("alignment flex rows", /\.settings-row-btn[^{]*\{[^}]*align-items: center/.test(css) || css.includes(".settings-row-btn, .btn"));
check("cover 2:1 full width", css.includes(".card .media { width: 100%; aspect-ratio: 2 / 1;"));
check("glass tint contrast dark .84", css.includes("rgba(22,27,34,0.84)"));
check("channel layering padding 136", css.includes("padding-top: calc(var(--sp-136)"));

// v23 single-source contour + unified upper-left light
check("light source tokens", css.includes("--edge-hl") && css.includes("--hl-top") && glass.includes("lightAngle: -120"));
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
check("no toast when content showing", app.includes("data.partial && !data.works.length"));

check("no 喜欢/收藏 residue", !/喜欢|收藏/.test(app.slice(app.indexOf("zh: {"), app.indexOf("en: {"))));
check("rail four buttons", app.includes("act-fork") && app.includes("act-later") && !app.includes("act-github"));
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
check("v24 ambient restrained", css.includes("var(--amb-c) 34%") && app.includes("mix(r, 8, 0.70)"));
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
    if (prop.startsWith("--")) continue; // token definition zone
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
  const hooks = new Set(["act-star", "act-fork", "act-share", "act-later", "info-"]);
  const used = new Set();
  for (const m of app.matchAll(/class="([^"$]+)"/g)) m[1].split(/\s+/).forEach((c) => c && used.add(c));
  for (const m of app.matchAll(/class="([^"]*)\$\{/g)) m[1].split(/\s+/).forEach((c) => c && used.add(c));
  const undef = [...used].filter((c) => !cssClasses.has(c) && !hooks.has(c));
  if (undef.length) console.log("  undefined classes: " + undef.join(", "));
  check("hard constraint: only library classes in templates", undef.length === 0);
}
// v25 first-frame theme: no white flash, ambient defaults themed
check("first-frame inline theme bg", index.includes('e.style.backgroundColor="#010409"') && index.includes("color-scheme:dark"));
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
check("smart auto carousel", app.includes("pauseUntil = Date.now() + 7000") && app.includes("x.t === \"gif\" ? 4500 : 3500"));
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
check("v31 no liquid glass lens loaded", !index.includes("glass.js") && css.includes(".lg-surface-layer { display: none !important; }"));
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
check("v34 channel whole capsule", index.includes('id="chanMore"') && app.includes("fitChannels") && css.includes("scroll-snap-type: x mandatory"));
check("v34 true circle avatars", css.includes(".avatar-wrap, .avatar-wrap img") && css.includes("corner-shape: round; clip-path: none;"));
check("v34 no undefined sp tokens", [...css.matchAll(/var\(--(sp-[0-9]+)\)/g)].every(m => css.includes("--" + m[1] + ":")));
check("v35 entity decode full map", app.includes("ENT_MAP") && app.includes("bull:") && app.includes("emsp:") && app.includes("fromCodePoint"));
check("v35 translate path decodes", app.includes("original = decodeEnt(original)") && app.includes("textEl.textContent = decodeEnt(out)"));
check("v35 enrich decodes entities", readFileSync(new URL("../site/functions/_lib/enrich.js", import.meta.url), "utf8").includes("decodeEnt(s)"));
check("v37 desk nav no kbd hints", !app.includes('["search", ICONS.search, T.search, "/"]') && app.includes("S 星标、F 复刻"));
check("v37 layout rhythm centered", css.includes(".card { justify-content: center; padding-top: var(--sp-24);") && css.includes(".card .media { aspect-ratio: 16 / 10; }"));
check("v37 column width ladder", css.includes("width: min(var(--sp-720), 100%)") && css.includes("width: min(var(--sp-880), 100%)"));
check("v38 stage flex fills height", css.includes(".card .media {\n  flex: 1 1 auto; min-height: 0; width: 100%;"));
check("v38 summary in info stack", app.includes("card-summary") && app.includes("function cardSummary"));
check("v38 title name only", app.includes('repo-title" data-act="detail">${esc(it.name)}'));
check("v38 chanMore plain chevron", css.includes("#chanMore {\n  background: transparent; border: none;"));
check("v38 fork stat octicon", app.includes('stat-fork">${ICONS.fork}'));
process.exit(fails ? 1 : 0);

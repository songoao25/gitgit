// gitgit guards: terminology, empty states, alignment CSS, cover spec.
// Run: node tests/guards.mjs  (exit 1 on any failure)
import { readFileSync } from "node:fs";
const app = readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../site/styles.css", import.meta.url), "utf8");
const glass = readFileSync(new URL("../site/glass.js", import.meta.url), "utf8");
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
check("channel layering padding 136", css.includes("padding-top: calc(136px"));

// v23 single-source contour + unified upper-left light
check("glass lens radius from host", glass.includes("radius: radiusOf(el, cs)"));
check("glass no default radius 32 reliance", !/radius:\s*32/.test(glass));
check("glass skips transparent ghost", glass.includes("isTransparent(cs.backgroundColor)"));
check("surface covers border box", css.includes(".lg-surface-layer") && css.includes("inset: -1px"));
check("surface inherits radius+corner-shape", css.includes("border-radius: inherit") && css.includes("corner-shape: inherit"));
check("host border transparent when glass", css.includes(".lg-host") && /\.lg-host \{[^}]*border-color: transparent !important/.test(css));
check("light source tokens", css.includes("--edge-hl") && css.includes("--hl-top") && glass.includes("lightAngle: -120"));
check("chip indicator fill only", /\.chip-indicator \{[^}]*border-color: transparent/.test(css.slice(css.indexOf("v23"))));
check("guide title centered no pad", css.includes("#sheetBody .guide-head h2 { padding-right: 0"));
check("cover 12px margins", css.includes(".card { padding-left: 12px; padding-right: 12px; }"));

check("no tr-btn trace in app", !app.includes("tr-btn"));
check("ambient bg vars", css.includes("@property --amb-a") && app.includes("ambFromCard"));
check("tags two-row clamp", css.includes("max-height: 80px; overflow: hidden"));
check("topbar mask", css.includes("mask-image: linear-gradient(180deg, #000 74%"));

check("default channel hot first", app.includes('CHANNEL_IDS = ["recommend", "following"'));
check("live supplement merge", app.includes("/api/live-feed") && app.includes("source_label"));
check("segmented groove track", css.includes("#channels {") && css.includes("inset 0 1px 3px"));
check("glass only chrome", !glass.includes("#sheet .btn"));

check("profile proxy when signed in", app.includes("/api/profile?login="));
check("no toast when content showing", app.includes("data.partial && !data.works.length"));

check("no 喜欢/收藏 residue", !/喜欢|收藏/.test(app.slice(app.indexOf("zh: {"), app.indexOf("en: {"))));
check("rail four buttons", app.includes("act-fork") && app.includes("act-later") && !app.includes("act-github"));
check("profile three tabs", app.includes('data-tab="forks"') && app.includes("starredGroups"));
check("sheet detent", app.includes("setSheetFull"));
check("notifications scope for inbox blend", session.includes("notifications"));
check("sheet head solid bg", css.includes(".sheet-head {\n  flex: none; position: relative; padding: 10px 20px 6px;\n  background: var(--sheet);"));

// v24 feed rebalance: slim track, v1 vertical rhythm, restrained wash
check("v24 slim channel track", css.includes("color-mix(in srgb, var(--card-2) 42%, transparent)"));
check("v24 track/slider/chip same capsule", (css.match(/corner-shape: squircle/g)||[]).length >= 3 && css.includes("#channels .chip {\n  min-height: 34px"));
check("v24 no channel mask crescent", css.includes("mask-image: none; -webkit-mask-image: none;\n}\n#channels .chip"));
check("v24 cover biased rhythm", css.includes("padding-top: clamp(20px, 7svh, 68px)"));
check("v24 rail aligned bottom", css.includes(".rail-actions { right: 14px; bottom: calc(30px"));
check("v24 ambient restrained", css.includes("var(--amb-c) 34%") && app.includes("mix(r, 8, 0.70)"));
check("v24 fine badge/dots", css.includes(".carousel-dots .dot { width: 5px") && css.includes("font-size: 11.5px"));
process.exit(fails ? 1 : 0);

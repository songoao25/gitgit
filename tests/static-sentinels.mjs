// Static sentinels (source-pattern checks, NOT browser tests) for issue #28 first batch.
// No browser binary in CI yet: these assert the computed-style inputs
// (last winning rule per selector) and the JS caps that caused the
// real-device bugs. True Chromium/Firefox/WebKit matrix is listed as
// untested in the PR until a browser runner lands.
import { readFileSync } from "node:fs";
const css = readFileSync(new URL("../site/styles.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
const manifest = readFileSync(new URL("../android/AndroidManifest.xml", import.meta.url), "utf8");
let fail = 0;
const check = (name, ok) => { console.log((ok ? "PASS " : "FAIL ") + name); if (!ok) fail++; };
// last rule body for an exact selector fragment
const lastRule = (frag) => {
  const i = css.lastIndexOf(frag);
  if (i < 0) return "";
  const open = css.indexOf("{", i), close = css.indexOf("}", open);
  return css.slice(open + 1, close);
};
// 1 横滑双影: preview must be opaque + clipped
const pv = lastRule(".chan-preview{");
check("pager preview opaque", /background:var\(--bg/.test(pv));
check("pager preview clipped", /overflow:hidden/.test(pv) && /contain:strict/.test(pv));
// 2 头像比例: desktop auth button is a 40x40 true circle in every state.
// The v337-v347 patches only capped width (min/max-width 40!important)
// while min-height:44 still won -> 40x44 oval, and #authBtn>* blew the
// 19px glyph up to 40px. The rendered proof is scripts/avatar-geometry.mjs
// (headless Chromium: 40x40 box, 19px centred glyph, 34x14 pending bar,
// 38x38 avatar/fallback at 1024/1280/1440/1600 + mobile). This sentinel
// only keeps the v360 source contract from being dropped again.
const cssCode = css.replace(/\/\*[\s\S]*?\*\//g, "");
const v360 = cssCode.slice(cssCode.lastIndexOf("@media (min-width:1024px){"));
const box = v360.match(/#topbar \.topbar-shell #authBtn\{[^}]*\}/);
check("avatar desktop box 40x40: all four caps + aspect-ratio",
  !!box && /width:40px!important;height:40px!important/.test(box[0]) &&
  /min-width:40px!important;min-height:40px!important/.test(box[0]) &&
  /max-width:40px!important;max-height:40px!important/.test(box[0]) &&
  /aspect-ratio:1\/1!important/.test(box[0]));
check("avatar no blanket #authBtn>* sizes", !/#authBtn>\*\{/.test(cssCode));
check("avatar child img/fallback are 38x38 explicit px (WebKit-safe)",
  /#authBtn > img,[\s\S]{0,160}width:38px!important;height:38px!important;[\s\S]{0,140}min-width:38px!important;min-height:38px!important;[\s\S]{0,140}max-width:38px!important;max-height:38px!important/.test(v360));
check("avatar children never use percent width (WKWebView auto grid track)",
  !/#authBtn > \.avatar-fallback\{[^}]*width:100%/.test(cssCode));
check("avatar svg glyph stays 19px", /#authBtn > \.ic\{[^}]*width:19px!important;height:19px!important/.test(v360));
check("avatar name hidden on desktop", /#authBtn > \.auth-name\{display:none!important\}/.test(v360));
check("avatar pending bar stays a 34x14 pill", /#authBtn > \.auth-pending\{[^}]*width:34px!important;height:14px!important/.test(v360));

// v374: desktop bottom-left search circle = 40x40 account circle.
// Rendered proof in scripts/avatar-geometry.mjs (bottom-left pair checks:
// equal boxes, same baseline, 19px centred icon at 360-1600).
const searchBox = (css.match(/\n\.topbar-shell #searchBtn\{([^}]*)\}/) || [])[1] || "";
check("search desktop circle 40x40 caps",
  /width:40px;height:40px;min-width:40px;min-height:40px;/.test(searchBox) &&
  /max-width:40px;max-height:40px;/.test(searchBox));
const searchIc = (css.match(/\n\.topbar-shell #searchBtn \.ic\{([^}]*)\}/) || [])[1] || "";
check("search glyph stays 19px", /width:19px;height:19px;/.test(searchIc));
// v378: tablet topbar centring (700–1023px). v307/v309 margin:0 wiped the
// v31 margin:0 auto, leaving the fixed-760px shell flush left from 808px
// up (the DSH plugin main area is ~999px wide). Rendered proof in
// scripts/topbar-geometry.mjs (capsule centre == viewport/feed centre
// within 1px at 700–1023, phone symmetric, desktop sidebar intact).
// This sentinel only keeps the source contract from being dropped again.
const tabletRule = css.match(/@media \(min-width: 700px\) and \(max-width: 1023px\) \{\s*#topbar \{[^\n]*\}\s*\.topbar-shell \{[^\n]*\}/);
check("tablet topbar keeps its auto centring", !!tabletRule && /margin:\s*0 auto/.test(tabletRule[0]));
check("v307 float topbar shell sets no margin", !/backdrop-filter:var\(--float-blur\)!important;-webkit-backdrop-filter:var\(--float-blur\)!important;margin:/.test(css));
check("v309 topbar height rule sets no margin", !/\.topbar-shell\{height:54px;min-height:54px;margin:/.test(css));
// 3 加载动画: spinner animation wins over reduced-motion kill
check("spinner spins", /\.spinner,\.load-b-arc\{animation:spin [^}]*infinite!important\}/.test(css));
check("spin keyframes", /@keyframes spin/.test(css));
// 4 Firefox 空转: springs have hard time caps
check("springAnimate cap", /springAnimate\._t0 < 2500/.test(app));
check("springSheetTo cap", /springSheetTo\._t0/.test(app) || /2500/.test(app.slice(app.indexOf("springSheetTo"), app.indexOf("springSheetTo") + 2000)));
// 5 登录回调: deep links scoped to author pages, callback not hijacked
check("deep link scoped /@", (manifest.match(/pathPrefix="\/@"/g) || []).length >= 2);
check("no unscoped host deep link", !/android:host="gitgit\.songsong\.win" \/>/.test(manifest));
console.log(fail ? `static-sentinels: ${fail} FAIL` : "static-sentinels: all PASS");
process.exit(fail ? 1 : 0);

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
// 2 头像比例: desktop auth button hard-capped square
const auth = lastRule("#authBtn{flex:none");
check("avatar square cap", /min-width:40px/.test(auth) && /max-width:40px/.test(auth));
check("avatar child circle", /#authBtn>\*\{[^}]*border-radius:50%/.test(css.slice(css.lastIndexOf("#authBtn{flex:none"))));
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

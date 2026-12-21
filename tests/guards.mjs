// gitgit guards: terminology, empty states, alignment CSS, cover spec.
// Run: node tests/guards.mjs  (exit 1 on any failure)
import { readFileSync } from "node:fs";
const app = readFileSync(new URL("../site/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../site/styles.css", import.meta.url), "utf8");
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
process.exit(fails ? 1 : 0);

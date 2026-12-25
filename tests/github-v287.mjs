// v287 guard: android audit round (A04/A07/A09/A10/A13/A15/A16/
// A18/A21/A22/A23/A25/A26 + G-class fixes). Locks behaviour, not
// wording: back must return where you came from, notifications and
// gallery must stay in-app, discover sections derive from the one
// channel table, update logic exists exactly once, icons are
// official Octicons paths. Mutations re-break each class and must
// go red; comment mentions must stay green.
import { createHash } from "node:crypto";

const hash16 = (s) =>
  createHash("sha256").update(s).digest("hex").slice(0, 16);
// Official Octicons filenames for the icons this round added
// (@primer/octicons build/svg/<name>-16.svg). Path hashes lock the
// exact bytes in tree; upstream byte-compare was not re-fetched
// this round and is registered as such in the fixlog.
const NEW_ICONS = {
  people: "people-16.svg",
  external: "link-external-16.svg",
  copy: "copy-16.svg",
};

function fail(msg) { throw new Error("github-v287: " + msg); }
const count = (src, re) => (src.match(re) || []).length;
function sliceFn(src, startMark, endMark) {
  const a = src.indexOf(startMark);
  if (a < 0) return "";
  const b = endMark ? src.indexOf(endMark, a + startMark.length) : -1;
  return src.slice(a, b < 0 ? undefined : b);
}

export function checkGithubV287(inp) {
  const { app, css, gh, manifest, main, settings, update,
    styles, stylesNight, colorsNight, parity, fixlog } = inp;
  const appNC = app.replace(/\/\*[\s\S]*?\*\//g, "");

  // --- A07 back returns where you came from
  if (!/function goBackInApp\(\)/.test(app)) fail("A07 goBackInApp missing");
  const goBack = sliceFn(app, "function goBackInApp()", "\nfunction ");
  if (!/routeDepth > 0/.test(goBack) || !/history\.back\(\)/.test(goBack))
    fail("A07 depth>0 must history.back()");
  if (!/replaceState\(\{ ggDepth: 0 \}, "", "\/"\)/.test(goBack))
    fail("A07 deep-link entry must replace home, not bounce");
  if (!/history\.pushState\(\{ ggDepth: routeDepth \}/.test(app))
    fail("A07 pushRoute must carry depth");
  if (!/ggSheet: 1, ggDepth: routeDepth/.test(app))
    fail("A07 sheet marker must carry depth");
  if (!/routeDepth = Number\(history\.state\?\.ggDepth\) \|\| 0/.test(app))
    fail("A07 popstate must resync depth");
  // page-internal back buttons never hard-jump home
  for (const id of ["profileBack", "discoverBack", "settingsBack",
      "searchBack", "notifBack", "profileErrBack"]) {
    const re = new RegExp(`#${id}"\\)\\??\\.addEventListener\\("click", \\(\\) => ([^;]*)\\)`);
    const m = app.match(re);
    if (!m || !/goBackInApp\(\)/.test(m[1]))
      fail(`A07 #${id} must go through goBackInApp`);
  }
  if (/Back"\)\?\.addEventListener\("click", \(\) => showView\("home"\)\)/.test(app))
    fail("A07 back handler hard-jumps home");
  if (!/viewScroll\[currentView\]/.test(app) ||
      !/viewScroll\[name\] \|\| 0/.test(app))
    fail("A07 view scroll must save/restore");
  if (!/notifState === "ready"[\s\S]{0,200}renderNotifList\(\)/.test(app))
    fail("A07 ready notifications must not refetch on return");

  // --- A25 logged-out following empty state, no auto sheet
  const fle = sliceFn(app, "function followingLoginEmpty()", "\nfunction ");
  if (!/emptyState\(ICONS\.people, T\.followingLogin\)/.test(fle))
    fail("A25 empty state missing");
  if (count(app, /followingLoginEmpty\(\)/g) < 3)
    fail("A25 both paths must share followingLoginEmpty");
  if (!/sessionExpired\(null, "following", true\)/.test(app))
    fail("A25 quiet expiry path deleted");

  // --- A26 discover sections single-source
  if (/DISCOVER_CHANNEL_IDS/.test(appNC))
    fail("A26 hardcoded discover list is back");
  if (!/visibleChannels\(\)\.filter\(\(id\) =>\s*\n?\s*!CORE_CHANNEL_IDS\.includes\(id\) && id !== "gitcode"\)/.test(app))
    fail("A26 discover must derive non-core visible channels");
  const chanIds = (app.match(/const CHANNEL_IDS = \[([^\]]*)\]/) || [])[1] || "";
  const coreIds = (app.match(/const CORE_CHANNEL_IDS = \[([^\]]*)\]/) || [])[1] || "";
  const all = [...chanIds.matchAll(/"(\w+)"/g)].map((m) => m[1]);
  const core = [...coreIds.matchAll(/"(\w+)"/g)].map((m) => m[1]);
  const derived = all.filter((id) => !core.includes(id));
  if (!derived.includes("gitcode"))
    fail("A26 channel table must include gitcode");
  /* v288 P2: discover browse chips exclude gitcode (source chips
     above are the one GitCode entry); top bar keeps the channel. */
  if (!/id !== "gitcode"/.test(app) || !/data-gitcode=/.test(app))
    fail("A26 discover must have exactly one GitCode entry");
  if (/data-source="github"/.test(appNC)) fail("A26 dead GitHub chip is back");
  if (!/id="discoverChannels"/.test(app) || !/discoverChipsHTML\(\)/.test(app))
    fail("A26 discover chips must repaint from the derived list");

  // --- A13 notifications open in-app
  const ond = sliceFn(app, "async function openNotifDetail", "\nfunction renderNotifList");
  if (!ond) fail("A13 openNotifDetail missing");
  /* v288 B3: exactly ONE window.open, inside the no-repo
     fallback before the in-app path; a second one anywhere in
     the function is the main click jumping out. */
  if (count(ond, /window\.open/g) !== 1 ||
      ond.indexOf("window.open") > ond.indexOf("const pool"))
    fail("A13 main path must not jump out");
  if (!/notifBannerHTML\(item\)/.test(ond) || !/esc\(item\.title\)/.test(app))
    fail("A13 context banner with escaped title missing");
  if (!/class="notif-external"/.test(app) || !/ICONS\.external/.test(app))
    fail("A13 external-link icon missing");
  if (!/markNotifRead\(item, row\)/.test(app))
    fail("A13 mark-read must be kept");
  if (!/renderDetail\(en, true, true\)/.test(ond))
    fail("A13 must enrich in place after opening");

  // --- A18 device code copy + open authorization page
  if (!/id="loginDeviceCode"/.test(app) || !/class="device-code"/.test(app))
    fail("A18 big mono code missing");
  if (!/copyText\(d\.user_code, T\.loginDeviceCopied\)/.test(app))
    fail("A18 copy button must use copyText bilingual toast");
  if (!/GitgitAndroid\.openExternal\(deviceUrl\)/.test(app))
    fail("A18 shell must use native openExternal bridge");
  if (!/"\/login\/device"\.equals\(u\.getPath\(\)\)/.test(main) ||
      !/"github\.com"\.equals\(u\.getHost\(\)\)/.test(main))
    fail("A18 native whitelist must pin github.com/login/device");
  if (!/loginDeviceExpired/.test(app) || !/expireDevice\(\)/.test(app))
    fail("A18 expired state missing");
  const deviceBlock = sliceFn(app, "loginDeviceBox", "const deadline");
  if (/copyText\(d\.user_code/.test(deviceBlock.split("addEventListener")[0]))
    fail("A18 must never auto-copy");

  // --- A15 mirror deep link
  if (count(manifest, /android:autoVerify="true"/g) < 2)
    fail("A15 both hosts need autoVerify filters");
  if (!/android:host="gitgit\.pages\.dev"/.test(manifest) ||
      !/android:host="gitgit\.songsong\.win"/.test(manifest))
    fail("A15 manifest must claim both hosts");

  // --- A16+A10 shell theme/language
  if (!/values-night/.test(stylesNight) && !/SettingsTheme/.test(stylesNight))
    fail("A16 values-night styles missing");
  if (!/#0D1117/.test(stylesNight))
    fail("A16 SettingsTheme night window must match page bg");
  if (!/splash_bg/.test(colorsNight)) fail("A16 night splash colour missing");
  if (!/putBoolean\("shellDark", shellDark\)/.test(main) ||
      !/putString\("shellLang", shellLang\)/.test(main))
    fail("A16/A10 theme+language must persist in SharedPreferences");
  if (!/public void setLanguage/.test(main))
    fail("A10 setLanguage bridge missing");
  if (!/GitgitAndroid\?\.setLanguage/.test(app))
    fail("A10 web must report interface language");
  if (!/浏览器内核暂时不可用/.test(main) ||
      !/browser engine is unavailable/.test(main))
    fail("A10 kernel error must be bilingual");
  if (!/t\("打不开 gitgit/.test(main) || !/t\("开始下载 "/.test(main))
    fail("A10 error/download copy must be bilingual");

  // --- A04 followers/following lists
  if (!/data-people="following"/.test(app) || !/data-people="followers"/.test(app))
    fail("A04 counts must be tappable");
  if (!/\?list=\$\{b\.dataset\.people\}/.test(app) ||
      !/\["followers", "following"\]\.includes\(list\)/.test(app))
    fail("A04 ?list= route missing");
  if (!/followers\|following/.test(gh))
    fail("A04 gh.js whitelist must allow followers|following");
  if (!/per_page=30&page=\$\{page\}/.test(app) || !/peopleMore/.test(app))
    fail("A04 pagination missing");
  const people = sliceFn(app, "function peopleListHTML()", "\nfunction wirePeopleList");
  if (!/loadingState\(\)/.test(people) || !/errorState\(/.test(people) ||
      !/emptyState\(ICONS\.people/.test(people))
    fail("A04 three states missing");
  if (!/author-row-wrap/.test(people))
    fail("A04 row container must split buttons (no nesting)");
  if (!/const self = auth\.user/.test(people) || !/self \? "" :/.test(people))
    fail("A04 own row must have no follow button");
  if (!/data-follow="\$\{esc\(p\.login\)\}"/.test(people))
    fail("A04 in-list follow pill missing");

  // --- A23 lightbox
  if (!/function openLightbox\(srcs, start = 0\)/.test(app))
    fail("A23 openLightbox missing");
  if (/window\.open\(img/.test(appNC)) fail("A23 gallery must not window.open");
  if (!/scroll-snap-type: x mandatory/.test(css))
    fail("A23 snap track missing");
  if (!/lightboxCount/.test(app) || !/lightboxOriginal/.test(app))
    fail("A23 count + original link missing");
  if (count(app, /wireGalleryImages\(/g) < 5)
    fail("A23 detail/desktop/news/README must all wire the lightbox");
  if (!/wireGalleryImages\(full, "img\.md-img"\)/.test(app))
    fail("A23 README non-badge images must wire (badges excluded)");

  // --- A21 one update implementation
  for (const [name, src] of [["MainActivity", main], ["SettingsActivity", settings]]) {
    if (/fetchVersionJson|isOwnApkUrl/.test(src))
      fail(`A21 ${name} still carries its own update implementation`);
  }
  if (/DownloadManager/.test(settings))
    fail("A21 SettingsActivity still downloads updates itself");
  if (count(update, /static JSONObject fetchVersionJson/g) !== 1 ||
      count(update, /static boolean isOwnApkUrl/g) !== 1 ||
      count(update, /public static void download/g) !== 1)
    fail("A21 UpdateManager must hold exactly one implementation");
  if (!/UpdateManager\.check\(this, false, en,/.test(main) ||
      !/UpdateManager\.check\(this, true, en,/.test(settings))
    fail("A21 both entries must call UpdateManager.check");
  if (!/KEY_IGNORED|updateIgnoredCode/.test(update) ||
      !/KEY_LAST_CHECK|updateLastCheckMs/.test(update))
    fail("A21 ignored version + last check must persist");
  if (!/UpdateManager\.dismiss\(/.test(main) ||
      !/UpdateManager\.dismiss\(/.test(settings))
    fail("A21 Later must write the shared ignored version in both entries");
  if (!/if \(checkInFlight\) \{/.test(update) ||
      !/if \(downloadInFlight\) return;/.test(update))
    fail("A21 re-entry guards missing");

  // --- A09 settings parity
  if (!/isOwner: auth\.user\?\.id === OWNER_UID/.test(app))
    fail("A09 snapshot must carry isOwner");
  if (!/state\.optBoolean\("isOwner", false\)/.test(settings))
    fail("A09 review row must gate on isOwner");
  for (const a of ["qr", "review", "trTest"])
    if (!new RegExp(`actions\\.put\\("${a}"\\)`).test(settings))
      fail(`A09 native ${a} row missing`);
  if (!/a === "qr" \|\| a === "trTest" \|\| a === "blocked"/.test(app) ||
      !/a === "review" && auth\.user\?\.id === OWNER_UID/.test(app))
    fail("A09 web must re-check owner before opening review");
  /* v288 B2: sub-pages are real — section route, only-block
     render, auto-trigger; scrollIntoView theatre is banned. */
  if (!/renderSettings\(a\)/.test(app) ||
      !/"\/settings\?section=" \+ a/.test(app) ||
      !/el\.dataset\.sec !== sec\) el\.hidden = true/.test(app))
    fail("B2 settings sub-page must render only its block");
  if (/scrollIntoView\(\{ block: "center" \}\)/.test(appNC))
    fail("B2 scrollIntoView settings theatre is back");
  if (!/sec === "trTest" &&[\s\S]{0,220}\$\("#trCustomTest"\)\?\.click\(\)/.test(app) ||
      !/sec === "review"\)\s*\n?\s*\$\("#settingsReview"\)\?\.click\(\)/.test(app))
    fail("B2 trTest/review must auto-trigger on entry");
  if (!/反馈问题 \| 无/.test(parity) || !/下载 APK \| 无/.test(parity))
    fail("B2 parity rows: feedback/download must match reality");
  if (!/openNativeSettings\("settings"\)/.test(app))
    fail("A09 shell /settings must open native settings");
  if (!/window\.GitgitAndroid \? "" : `<button class="settings-row-btn" id="settingsInstall"/.test(app))
    fail("A09 shell must hide add-to-home-screen row");
  if (!parity || !/单一事实源|single source/i.test(parity))
    fail("A09 settings parity doc missing");

  // --- A22 group-code validity derived + expiry alarm
  if (!/T\.qrValid\(new Date\(QR_GROUP_EXPIRES - 1\)\)/.test(app))
    fail("A22 validity copy must derive from QR_GROUP_EXPIRES");
  const exp = app.match(/QR_GROUP_EXPIRES = Date\.parse\("([^"]+)"\)/);
  if (!exp) fail("A22 expiry constant missing");
  if (Date.now() >= Date.parse(exp[1]))
    fail("A22 ALARM: group codes expired " + exp[1] +
      " — new codes needed from 维护者 before this can ship green");

  // --- v288 B3 semantic pins (audit: 14 mutation classes stayed
  // green under substring guards; each locus is now pinned to
  // its exact behaviour and re-broken in the mutation set)
  // 返回死钮: no UNCONDITIONAL early return before history.back,
  // no dead handler. v305 added two guarded early returns (sheet
  // marker traversing / pending close): each must arm
  // sheetBackRequested so the traversal still lands as a back,
  // never swallow the press. Any other return; before
  // history.back() is the dead-button regression.
  {
    const head = goBack.slice(0, goBack.indexOf("history.back()"));
    for (const m of head.matchAll(/return;/g)) {
      const before = head.slice(Math.max(0, m.index - 260), m.index);
      if (!/if \(sheetMarker(?:Traversing|PendingClose)\) \{[^}]*sheetBackRequested = true;[^}]*$/.test(before))
        fail("B3 goBackInApp early-return makes every back button dead");
    }
    if (!/if \(sheetMarkerPendingClose\) \{[^}]*flushSheetMarkerClose\(\);/.test(head))
      fail("B3 pending sheet marker must flush its close on back");
  }
  if (/addEventListener\("click", \(\) => (?:false &&|void|0 &&)/.test(appNC))
    fail("B3 dead click handler");
  // 白名单 true||: the device whitelist is exactly scheme+host+path
  const wl = sliceFn(main, "public void openExternal(final String url)",
    "public void openSettings");
  if (!/"https"\.equals\(u\.getScheme\(\)\)\s*\n?\s*&& "github\.com"\.equals\(u\.getHost\(\)\)\s*\n?\s*&& "\/login\/device"\.equals\(u\.getPath\(\)\)/.test(wl) ||
      /true \|\|/.test(wl))
    fail("B3 openExternal whitelist must stay exact");
  // 更新忽略静默未来版: only the exact ignored code is silent
  if (!/if \(!manual && remote == ignoredCode\(activity\)\)/.test(update))
    fail("B3 ignored version must silence exactly that version");
  if (!/if \(remote <= localVersionCode\(activity\)\)/.test(update))
    fail("B3 up-to-date comparison flipped");
  // 设备码: copy/open carry the real code and the pinned URL
  if (!/const deviceUrl = "https:\/\/github\.com\/login\/device";/.test(app) ||
      !/esc\(d\.user_code\)/.test(app) ||
      !/copyText\(d\.user_code, T\.loginDeviceCopied\)/.test(app))
    fail("B3 device code payload drifted");
  // 深链 scheme: both filters https, never http/wildcard
  if (count(manifest, /android:scheme="https"/g) < 2 ||
      /android:scheme="http"/.test(manifest))
    fail("B3 deep-link scheme must stay https on both hosts");
  // 夜闪屏底色: exact night splash colour, not mere presence
  if (!/<color name="splash_bg">#010409<\/color>/.test(colorsNight))
    fail("B3 night splash background must stay #010409");
  // 分页第一页: first page is 1, more is page+1
  if (!/const page = more \? st\.page \+ 1 : 1;/.test(app))
    fail("B3 people pagination first page must be 1");
  // 大图下标: start clamps and scrolls to idx, count is idx+1
  const lb = sliceFn(app, "function openLightbox", "\nfunction wireGalleryImages");
  if (!/const idx = Math\.min\(list\.length - 1, Math\.max\(0, start\)\);/.test(lb) ||
      !/track\.scrollLeft = idx \* track\.clientWidth/.test(lb) ||
      !/T\.lightboxCount\(idx \+ 1, list\.length\)/.test(lb))
    fail("B3 lightbox start index drifted");
  // shellEn 恒中文: en/zh/system all three branches live
  const shellEn = sliceFn(main, "private boolean shellEn()", "private String t(");
  if (!/"en"\.equals\(shellLang\)\) return true;/.test(shellEn) ||
      !/"zh"\.equals\(shellLang\)\) return false;/.test(shellEn) ||
      !/getLocales\(\)\.get\(0\)\.getLanguage\(\)/.test(shellEn))
    fail("B3 shellEn must honour en/zh/system");
  // 群码常量改年: exact expiry pinned; renewing codes updates
  // this pin + fixlog in the same change, silently extending
  // the year to dodge the alarm goes red.
  if (!/QR_GROUP_EXPIRES = Date\.parse\("2027-01-01T00:00:00\+08:00"\)/.test(app))
    fail("B3 QR_GROUP_EXPIRES changed without renewing codes");
  // B1 关注粉丝假空: idle reads loading, retry loads directly
  const peopleHtml = sliceFn(app, "function peopleListHTML()", "\nfunction wirePeopleList");
  if (!/st\.state === "idle"\) && !st\.items\.length\)\s*\n?\s*body = loadingState\(\)/.test(peopleHtml))
    fail("B1 idle people list must paint loading, not empty");
  const loadPeople = sliceFn(app, "async function loadPeople", "\nfunction peopleListHTML");
  if (!/st\.state = "loading";[\s\S]{0,300}renderProfile\(\);/.test(loadPeople))
    fail("B1 loadPeople must repaint at load start");
  if (/people\.state = "idle"; renderProfile\(\)/.test(appNC))
    fail("B1 retry must not flash through idle");
  // G7 chevron 特异性: size/weight only on the base rule
  const chevRules = [...css.replace(/\/\*[\s\S]*?\*\//g, "")
    .matchAll(/([^{}]*\.chev[^{}]*)\{([^{}]*)\}/g)];
  for (const [, sel, body] of chevRules) {
    if (sel.trim() === ".chev") continue;
    if (/font-size|font-weight/.test(body))
      fail("G7 chevron size/weight outside base rule: " + sel.trim());
  }
  if (!/\.chev \{ font-size: 17px; font-weight: 600;/.test(css))
    fail("G7 chevron base must stay 17px/600");

  // --- icons: official paths, hashes locked
  for (const [name, file] of Object.entries(NEW_ICONS)) {
    const m = app.match(new RegExp(`${name}: _oct\\("([^"]+)"\\)`));
    if (!m) fail(`icon ${name} missing from ICONS`);
    if (!fixlog.includes(file))
      fail(`icon ${name} official filename ${file} not registered`);
    if (!fixlog.includes(hash16(m[1])))
      fail(`icon ${name} path hash not registered in fixlog`);
  }
  // settings share/external rows reuse app.js paths byte-for-byte
  for (const name of ["share", "external"]) {
    const web = app.match(new RegExp(`${name}: _oct\\("([^"]+)"\\)`))[1];
    const nat = settings.match(new RegExp(`OCT\\.put\\("${name}", "([^"]+)"\\)`));
    if (!nat || nat[1] !== web)
      fail(`settings ${name} icon must match app.js path exactly`);
  }

  // --- G-class fixes that landed
  if (!/\.btn \{ font-size: 16px; \}/.test(css)) fail("G11 btn 16px missing");
  if (!/input, textarea, select \{ font-size: 16px; \}/.test(css) &&
      !/button, input, textarea, select \{ font: inherit;/.test(css))
    fail("G6 form controls must inherit");
  if (!fixlog.includes("G10") || !fixlog.includes("G1"))
    fail("G-class register must name un-fixed items in fixlog");

  // --- no duplicate entries introduced
  if (count(app, /id="settingsInstall"/g) !== 1)
    fail("duplicate install entry");
  if (count(settings, /t\("检查更新", "Check for updates"\)/g) < 1 ||
      count(settings, /navRow\(ver, "download"/g) !== 1)
    fail("duplicate update entry in settings");
}

export function checkGithubV287Mutations(inp) {
  const cases = [
    ["A07 back hard-jumps home", { app: inp.app.replace(
      '$("#profileBack")?.addEventListener("click", () => goBackInApp())',
      '$("#profileBack")?.addEventListener("click", () => showView("home"))') }],
    ["A07 pushRoute drops depth", { app: inp.app.replace(
      "history.pushState({ ggDepth: routeDepth }", "history.pushState(null") }],
    ["A25 auto sheet returns", { app: inp.app.replaceAll(
      "followingLoginEmpty()", "openLoginSheet(null, \"following\")") }],
    ["A26 hardcoded discover list", { app: inp.app +
      "\nconst DISCOVER_CHANNEL_IDS = [\"ai\"];\n" }],
    ["A26 dead chip returns", { app: inp.app +
      '\nconst x = `<button data-source="github"></button>`;\n' }],
    ["A13 banner unescaped", { app: inp.app.replace(
      "esc(item.title)", "item.title") }],
    ["A13 external icon deleted", { app: inp.app.replaceAll(
      'class="notif-external"', 'class="notif-gone"') }],
    ["A18 copy deleted", { app: inp.app.replace(
      "copyText(d.user_code, T.loginDeviceCopied)", "void 0") }],
    ["A18 whitelist widened", { main: inp.main.replace(
      '"/login/device".equals(u.getPath())', "true") }],
    ["A15 mirror filter deleted", { manifest: inp.manifest.replace(
      'android:host="gitgit.pages.dev"', 'android:host="example.com"') }],
    ["A16 night styles deleted", { stylesNight: "<resources/>" }],
    ["A10 language bridge deleted", { main: inp.main.replace(
      "public void setLanguage", "public void setLangGone") }],
    ["A04 whitelist reverted", { gh: inp.gh.replace(
      "repos|starred|followers|following", "repos|starred") }],
    ["A04 own-row button", { app: inp.app.replace(
      '${self ? "" : `<button class="follow-pill${following ? " on" : following === null ? " unknown" : ""}" data-follow="${esc(p.login)}"',
      '${false ? "" : `<button class="follow-pill${following ? " on" : following === null ? " unknown" : ""}" data-follow="${esc(p.login)}"') }],
    ["A23 window.open returns", { app: inp.app +
      "\nconst y = () => window.open(img.src);\n" }],
    ["A21 second implementation", { settings: inp.settings +
      "\nclass X { boolean isOwnApkUrl(String a, String b) { return true; } }\n" }],
    ["A21 later not shared", { settings: inp.settings.replace(
      "UpdateManager.dismiss(", "voidDismiss(") }],
    ["A09 owner gate deleted", { settings: inp.settings.replace(
      'state.optBoolean("isOwner", false)', "true") }],
    ["A09 install row back in shell", { app: inp.app.replace(
      'window.GitgitAndroid ? "" : `<button class="settings-row-btn" id="settingsInstall"',
      '`<button class="settings-row-btn" id="settingsInstall"') }],
    ["A22 validity hardcoded", { app: inp.app.replace(
      "T.qrValid(new Date(QR_GROUP_EXPIRES - 1))", '"12月31日前有效"') }],
    ["icon path tampered", { app: inp.app.replace(
      /people: _oct\("M2 5\.5/, 'people: _oct("M2 5.6') }],
    // v288 B3 semantic mutations (each stayed green before)
    ["B3 back dead early return", { app: inp.app.replace(
      "function goBackInApp() {",
      "function goBackInApp() {\n  return;") }],
    ["B3 back guarded return disarmed", { app: inp.app.replace(
      "sheetBackRequested = true;\n    flushSheetMarkerClose();",
      "flushSheetMarkerClose();") }],
    ["B3 back handler dead", { app: inp.app.replace(
      '$("#profileBack")?.addEventListener("click", () => goBackInApp())',
      '$("#profileBack")?.addEventListener("click", () => false && goBackInApp())') }],
    ["B3 whitelist true||", { main: inp.main.replace(
      'if ("https".equals(u.getScheme())',
      'if (true || "https".equals(u.getScheme()))') }],
    ["B3 notif main click jumps out", { app: inp.app.replace(
      "const pool = itemByFull.get(item.repo)",
      "window.open(item.html_url); const pool = itemByFull.get(item.repo)") }],
    ["B3 ignored silences future", { update: inp.update.replace(
      "remote == ignoredCode(activity)", "ignoredCode(activity) != 0") }],
    ["B3 device url drift", { app: inp.app.replace(
      'const deviceUrl = "https://github.com/login/device";',
      'const deviceUrl = "https://github.com/login";') }],
    ["B3 deep link scheme http", { manifest: inp.manifest.replace(
      'android:scheme="https" android:host="gitgit.pages.dev"',
      'android:scheme="http" android:host="gitgit.pages.dev"') }],
    ["B3 night splash white", { colorsNight: inp.colorsNight.replace(
      "#010409", "#FFFFFF") }],
    ["B3 people first page zero", { app: inp.app.replace(
      "const page = more ? st.page + 1 : 1;",
      "const page = more ? st.page + 1 : 0;") }],
    ["B3 lightbox index off by one", { app: inp.app.replace(
      "track.scrollLeft = idx * track.clientWidth",
      "track.scrollLeft = (idx + 1) * track.clientWidth") }],
    ["B3 shellEn always zh", { main: inp.main.replace(
      'if ("en".equals(shellLang)) return true;',
      'if ("en".equals(shellLang)) return false;') }],
    ["B3 qr expiry year bumped", { app: inp.app.replace(
      'QR_GROUP_EXPIRES = Date.parse("2027-01-01',
      'QR_GROUP_EXPIRES = Date.parse("2028-01-01') }],
    ["B1 idle fake empty", { app: inp.app.replace(
      '(st.state === "loading" || st.state === "idle")',
      '(st.state === "loading")') }],
    ["B2 sub-page theatre returns", { app: inp.app.replace(
      "renderSettings(a); showView(\"settings\");",
      "renderSettings(); showView(\"settings\"); " +
      "settingsEl.querySelector(\".qr-block\")?.scrollIntoView({ block: \"center\" });") }],
    ["G7 chevron specificity", { css: inp.css +
      "\n.menu-row .chev { font-size: 20px; }\n" }],
    ["A26 gitcode double entry", { app: inp.app.replace(
      ' && id !== "gitcode"', "") }],
  ];
  for (const [name, over] of cases) {
    let threw = false;
    try { checkGithubV287({ ...inp, ...over }); } catch { threw = true; }
    if (!threw) throw new Error("github-v287 mutation stayed green: " + name);
  }
  // true fixes stay green: comment mentions of banned patterns
  checkGithubV287({ ...inp, app: inp.app +
    "\n/* DISCOVER_CHANNEL_IDS window.open(img data-source=\"github\" */\n" });
  return cases.length;
}

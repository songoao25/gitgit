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
  const files = ["site/app.js", "site/feed-v1.js", "site/live-feed.js", "site/sw.js", "site/qr.js", "site/core-worker.js"];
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

// v386 pager invariants: Pointer-unified, 1:1, prebuilt neighbours,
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
}

console.log(`guards: ${total - fails}/${total} PASS`);
process.exit(fails ? 1 : 0);

// v385 card labels/media/topbar invariants
check("no live/fresh source label on cards", !app.includes("live_new: T.srcLiveNew"));
check("card media lazy enrich present", app.includes("function enrichCardMedia") && app.includes("extractMediaClient(got.md"));
check("topbar avatar = search 40px", css.includes(".topbar-shell #authBtn img,.topbar-shell #authBtn .avatar-fallback{\n    width:40px;height:40px"));

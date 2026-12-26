# gitgit desktop — #29 基线（2026-12-25，main 611d4c8）

macOS 实测过，Windows 待 Windows 环境验证。这个分支修的是同一条 Tauri 代码链。

## 基线状态（611d4c8）

- crate：`desktop/src-tauri`，tauri 2.13.1，tauri-plugin-updater 2.14.1，tauri-plugin-process 2.4.0，Rust 1.101。
- `cargo build` 直接失败：没有 `build.rs`，`tauri::generate_context!()` 报
  `OUT_DIR env var is not set, do you have a build script?`。
- 补 build.rs 后接着失败：没有 `icons/icon.png`（仓库里没有任何 Tauri 图标）。
- 再往后：窗口加载 `tauri://localhost` 的 frontendDist，站点的相对 `/api/...` 请求被当成静态路径，
  返回 200 + index.html（probe：origin=tauri://localhost，GET /api/auth/me?mode=identity → 200 <!doctype html>）。
  API、登录态、OAuth state cookie 全不可用。
- 更新：配置的 endpoint `https://gitgit.songsong.win/download/desktop/latest.json` 现在 404（桌面还没发布）；
  本机也没有 updater 签名私钥（~/.tauri 不存在）→ 签名更新流程没有可测的输入。
- 下载页桌面那格是「筹备中」；那是 site/ 的，不在这条分支改。

## 这个分支改了什么

- 新增 `desktop/src-tauri/build.rs`：`tauri_build::build()`。
- 图标从 `site/icon-512.png` 派生：icon.png、32x32、128x128、128x128@2x、icon.icns、icon.ico。
- `tauri.conf.json` 的 `app.windows` 置空，窗口改在 `setup` 里用 `WebviewWindowBuilder` 创建，
  `WebviewUrl::External("https://gitgit.songsong.win/")` **加载线上站点 origin**（不是 tauri:// 打包页），
  相对 API、`__Host-` 会话 cookie、OAuth 回调就都活过来了。`frontendDist` 保留只为构建通过。
- 导航（旧版描述，当前策略见下面「环境与 URL 策略」）：in-app 只放 `https://gitgit.songsong.win/` 同 origin + github.com 精确登录路径；`pages.dev` 不再是 in-app。外链只认可信链接点击的一次性 grant 经 tauri-plugin-opener 开系统浏览器；自动导航/自动弹窗拒绝。
- 更新（旧版描述，当前见下）：检查/安装失败写 stderr（redact）；安装成功不自动重启，只改标题为 `update ready, restart to apply`；test-origin 不跑 updater。
- `Cargo.lock` 入库；`desktop/.gitignore` 忽略 src-tauri/target 与 src-tauri/gen。

## 构建

    cd desktop/src-tauri
    cargo build          # debug binary
    cargo tauri build    # .app + .dmg（需 tauri-cli 2）

本机结果（tauri-cli 2.13.1）：

- `cargo build --release` 过；`cargo tauri build` 打出 `gitgit.app`（16.73 MiB）、
  `gitgit_0.1.0_aarch64.dmg`（6.21 MiB）、`gitgit.app.tar.gz`（updater，6.35 MiB）。
- 随后在 updater 签名一步退出：`A public key has been found, but no private key. Make sure to set TAURI_SIGNING_PRIVATE_KEY`
  —— 没有 .sig，没有 latest.json。
- 产物只有 adhoc linker 签名（`codesign -dv`：`Signature=adhoc`），没有 Developer ID / 公证。
- sha256：dmg `975b3b5026921d5f050afbeaf55fd98f7134a56becc602b64d67fcb85e281d96`，
  app.tar.gz `aad14f6718e1b9f1365782f840b8746a288f15d0a7395ef10a98aac2785ecaa8`。
- release 二进制启动过：窗口正常加载线上 feed（沙箱）。

## 环境与 URL 策略（GPT 审查 #36 之后）

- 默认构建就是 production：窗口只加载 `https://gitgit.songsong.win/` 这个 origin。`pages.dev` 不再作为 in-app origin。
- 隔离测试构建（编译期固定，不走运行时开关）：`GITGIT_TEST_ORIGIN=https://preview.example.test/ cargo build --locked --features test-origin`。
  该值必须 https（仅 loopback 允许 http）、裸 origin（不能带 path/query/userinfo）；test-origin 构建不运行 updater。
  loopback http origin 也必须被 `is_app_origin` 接受（按 home origin 完整比对，不再硬编码 https），否则本地受控 fixture 无法在窗口里实测。
  `is_app_origin` 同时要求 scheme 与 home 一致，`blob:` 等包装 URL 不放行。
- `GITGIT_DESKTOP_NO_UPDATE=1` 可关闭更新检查。
- `on_navigation` 只放行同 origin 站内页 + github.com 的精确登录路径（`/login`、`/login/...`、`/session`、`/sessions`、`/sessions/...`），必须 https 默认端口；
  自动导航到外站一律拒绝，不会打开系统浏览器。外链只有在实际可信链接点击时，由注入脚本把该链接规范化后的精确目标 URL 和点击时间放进闭包（1500ms 内有效、读一次即清空；
  非链接点击、合成 click、页面写 `window.__gitgitTrustedClickAt` 都不产生 grant）；`on_new_window` 通过不可写/不可配置的 `__gitgitTakeExternalClick()` 取一次 grant，
  Rust 侧再用精确 URL + Rust 时钟新鲜度 + 安全外链策略判定，匹配才经 opener 打开。所有外链（含 `target=_blank`）由桥接 click `preventDefault()` 后 `window.open` 走同一校验（macOS 默认 _blank 行为没走 on_new_window，Grok QA 报告后改正）；站内页与 GitHub 登录走 InApp 导航，不经系统浏览器。
  桥接脚本在 document start 捕获原生 `window.open`/`URL`/`Date.now` 与 `Event`/`Node`/`Element`/`HTMLAnchorElement` 的 getter/方法，页面后续改原型不能伪造被点击链接。
  仅 http/https（含 host、无 credentials）；file:/data:/javascript:/自定义 scheme、带 credentials 的 URL、自动 window.open 全部拒绝。
  例外：`on_navigation` 只额外放行看门狗在超时那一刻写入的精确 data: 错误页 URL（本应用生成的静态页，opaque origin、无 Tauri 命令；该 URL 从 779eb6e 后的修正起按导航代际区分，见下文）。
- 日志只打 origin（或 scheme），不打印 path/query/fragment；更新 / 下载失败也先 redact URL。
- `tauri.conf.json` 没有 capability，`withGlobalTauri` 默认关：远程页面没有 Tauri 命令权限，插件只在 Rust 侧用。
- 更新：失败有 Error 日志（redact 后）；成功安装后不自动重启，只改窗口标题提示「update ready, restart to apply」；
  test-origin 构建 / 显式 NO_UPDATE 不查更新。

## 已验（沙箱：macOS 15.7.1 arm64 / Xcode 26.3 / Rust 1.101.0）

- `cargo build` 过；窗口加载 https://gitgit.songsong.win，location.origin 是真实站点，`/api/auth/me` 返回 JSON。
- 应用内导航：点作者 → `/@nextlevelbuilder`，history.back() → 首页。
- `target=_blank` 链接用真实鼠标点：主窗口不动，系统浏览器打开（e637f2e 时验证）；be794ae 起外站自动导航改为直接拒绝，不再交系统浏览器。
- 设备码登录（真实 GitHub 账号、Chrome 授权）：界面显示 user_code → Chrome 里授权 → 应用轮询 →
  `/api/auth/me?mode=identity` 返回 @songoao25。重启应用后仍是登录态（卡片 12 张 + 头像）。
- 设置 → Sign out → `/api/auth/me` user=null，按钮变 Sign in；再重启应用仍是匿名，首页卡片正常。
- 更新检查 404：只写日志，应用照常开（失败不挡）。
- `cargo test --locked`：14 条 URL/环境/外链 grant/LoadWatch 单测通过（同 origin、伪造 host、非默认端口、github 路径误判、危险 scheme、credentials、blob 包装 URL、自动导航拒绝、new-window 路由、test-origin 隔离、精确一次性外链 grant、看门狗）；`node --test desktop/tests/link_bridge.test.mjs` 14 条注入脚本行为测试通过（含 DOM/Event 原型篡改反例）。

## 外链门禁复核（2026-12-26，沙箱：macOS 15.7.1 arm64 / Rust 1.101.0）

- 复现（旧 HEAD f3b3320 行为）：任意可信点击（含非链接元素）写入 `window.__gitgitTrustedClickAt`，或页面 JS 直接写该全局，或点链接 A 后 `window.open(B)`，都会在 1500ms 内把无关外链交给系统浏览器；该全局可写、无 URL 绑定、无一次性消费，且页面改写 `Date.now` 可延长窗口。行为模拟 + 旧门禁表达式三条均返回 true。
- 修复后自动化：`cargo test --locked` 10 passed（此段为 40d3b3f 当时数字；后续加 LoadWatch 测试后为 14）；`node --test desktop/tests/link_bridge.test.mjs` 14 passed（执行真实注入脚本，覆盖非链接点击/合成点击/写全局/改 Date.now/换 URL 构造器/`_blank` 与普通外链/内部链接/危险 scheme，断言 grant 行为与一次性消费）。
- 真实窗口（test-origin fixture `http://127.0.0.1:8791`，真实 WKWebView + Rust）：窗口加载 fixture 正常（沙箱截图）；页面无点击写 `__gitgitTrustedClickAt` 并 `window.open` 外站、以及写 `Number.MAX_SAFE_INTEGER` + 冻结 `Date.now` 后 `window.open` 外站，均被 Rust 拒绝（日志 `blocked window.open ... (no click url)`），外部 origin 服务器无请求；页面 `location.href` 去外站被 `on_navigation` 拒绝（日志 `blocked navigation`），外部 origin 无请求。
- 未验（环境受限）：本机 macOS 会话当时处于锁屏（`CGSessionScreenIsLocked=1`、前台为 loginwindow），OS 级真实鼠标点击矩阵（可信外链点击放行一次、非链接点击拦截、点 A 后开 B 拦截、GitHub 登录链接 InApp 导航、系统浏览器实际打开）未能实跑，需在解锁会话/真机复测；Windows 仍未验证。
- 已知边界：同进程同 world 的点击门禁无法防点击劫持（透明覆盖链接、pointerdown 时改真实 href 等）；iframe 内链接、`<area>`/SVG 链接、中键 auxclick 不产生 grant（当前站点无这类外链）。

## QA 复核后的修正（2026-12-26，Grok QA FAIL #39）

- **`target=_blank` 外链点击曾无反应**（Grok 在 40d3b3f 上复现）：macOS WKWebView 的默认 `_blank` 新窗口路径没有走到 `on_new_window`（stderr 无 open/block）。修法：桥接 click 对所有外链（含 `_blank`）统一 `preventDefault()` → 原生 `window.open(href, "_blank", "noopener")`，与已验过的普通外链同一路径；仍由 Rust 精确 URL + 一次性 grant 校验。
  - 真实窗口验证（test-origin fixture，解锁会话 + CGEvent 真实鼠标点击）：点 `target=_blank` 的 ALLOWED A → 日志 `open external http://127.0.0.1:8792`，ext 服务器收到 `/opened-allowed`。
- **origin 不可达时白屏无提示** → 新增 `LoadWatch` 看门狗（`main.rs`）：`on_navigation` 放行后计时（Tauri 只在 didCommit 才发 Started；连接被拒不会 commit），8s 内未 commit → 窗口内显示静态错误页（`无法连接到 gitgit` + 重试按钮）。错误页是 data: URL；「重试」= `location.href = home`。**初版把「commit 后 8s 未 Finished」也算失败、且只凭 marker 放行 data: URL；GPT-REVIEW e9b6af0 指出这会误伤慢资源和放宽 data URL；已按下一节收紧。**
  - 真实窗口验证：停 8791 冷启动 → 出现错误页（截图）；启 8791 后真实点击「重试」→ fixture 加载成功（server 收到 `/`、`/bridge-probe…`）；再停 8791 点重试 → 8s 后错误页再次出现（两次 `load timed out`）。
  - 自动化：`cargo test --locked` 14 passed（新增 4 条 LoadWatch 单测）；`node --test desktop/tests/link_bridge.test.mjs` 14 passed（`_blank` 改走 window.open 的断言）。
  - 未验：已加载页面上点站内链接时 origin 断开的这条具体路径（同一套看门狗逻辑，未单独实跑）；真机 / Windows。

## GPT-REVIEW e9b6af0 后的修正（2026-12-26）

- **错误页放行只认原生写下的精确 URL**：`on_navigation` 只接受 `LoadWatch.error_page` 中由看门狗在超时那一刻写入的**精确 data: URL**，`take_error_page` 比对 `Url::as_str()` 且用一次即清；任意带 marker 的 data: URL 会被拒。真实窗口负向验证：页面脚本 `location.href='data:text/html;…gitgit-load-error…'` → 日志 `blocked navigation to data: (redacted)`，窗口仍显示原 SAFE PAGE。
- **看门狗只抓「未 commit 的导航」**：`PendingNav {generation, url, started_ms}`；`on_navigation` 每次放行递增 generation；`PageLoadEvent::Started`（didCommit）必须 URL 匹配才清 pending → 已提交页面（慢图片/子资源、OAuth、站内页）永不被替换；`Finished` 同样按 URL 匹配，旧导航迟到的 Started/Finished 不会清掉新计时；`overdue` 只看 pending 是否超 8s；确认前用 `run_on_main_thread` 在主线程 `confirm_error(generation)` 复核（新导航/完成则放弃），确认后写 error_page 并 `navigate`；错误页自身不再触发（pending 已清），retry 失败会重新计时；`note_navigation` 清掉旧的 error_page 许可。
- 9 条 LoadWatch 单测：已 commit 慢资源不替换、正常 commit、延迟 commit、快速 A→B（旧 Started/Finished 被 URL 匹配丢弃）、完成/超时同刻主线程复核先到、错误页精确 URL 只许一次（伪 marker 被拒）、错误页不递归、已加载页断网点击→超时→恢复、URL 规范化。
- 结果：`cargo test --locked` 19 passed（10 policy + 9 LoadWatch）；`node --test desktop/tests/link_bridge.test.mjs` 14 passed；guards 24/24；默认 `cargo build --locked` 过。
- 真实窗口（重写后）：冷启动 origin down → 8s 后错误页（日志 `navigation did not commit in time; showing retry page`）；data URL 攻击被拒（见上）。**重写后的「重试」路径未及重跑**：本机会话被锁（CUA `sessionLocked=true`），系统点击做不了；重写前同一错误页的「重试→成功」「再失败→错误页再来」已实测。解锁后需补：重写后的 retry、`target=_blank` 一次性/自动弹窗/GitHub 登录不受看门狗影响的复测。

## GPT-REVIEW c9a6a77 后的修正（2026-12-26）

- **导航计时用单调时钟**：`LOAD_ERROR_AFTER: Duration` + `Instant::now()`；墙钟只剩外链 grant 的窗口（`wall_clock_ms`）。单测 `navigation_timing_takes_only_monotonic_instants`。
- **不再声称 URL 能识别导航代际**：wry 的 `PageLoadPayload.url` 是回调时 `WKWebView.URL()` / `WebView2.Source()`，不回传 navigation id。改为结构性不变量：
  - 任何正常 `Started`（macOS didCommit）都当作 commit 证据并清 pending（重定向 URL 变了也成立）；`Finished` 不算 commit 证据。
  - `PendingKind::Blank`（冷启动/从错误页 retry）才显示错误页；`Visible`（已有可交互页面/OAuth 表单）超时只设原生窗口标题提示 `TITLE_SLOW`（「页面加载超时，原页面仍可用，请重新点击重试」），绝不导航走；`ErrorPageRetry` 保留错误页只设标题提示。
  - 错误页自身加载失败 / 不 commit：`ERROR_PAGE_RETRY_AFTER` 2s、`ERROR_PAGE_MAX_ATTEMPTS` 2，然后 `TITLE_ERROR_FAILED`，不无限循环；`w.navigate` 的 Err 也走同一有界重试/失败提示。
  - 测试：same-URL reload、真 A→B→A、晚到 Started/Finished、redirect commit（`same_url_reload_keeps_the_visible_page_and_does_not_claim_race_elimination`、`true_a_b_a_navigation_with_stale_events_never_replaces_the_visible_page`、`a_late_started_older_url_can_never_replace_a_visible_page`、`a_redirect_commit_clears_pending_even_when_callback_url_changed` 等）。
- 测试：`cargo test --locked` **32 passed**（policy 10 + LoadWatch 22）；node 14；guards 24/24；`cargo build --locked` 与 test-origin build 过。
- 真窗口（test-origin fixture，解锁会话时由队列任务跑的）：可见页面同 URL 慢导航 / OAuth 表单慢提交 → 8s 后日志 `navigation from a visible page still uncommitted after 8s; keeping the page (http://127.0.0.1:8791)`，旧页保留；`app-same` / `app-form` / `app-offline-once` / `app-probe` 也都是只留提示。
- **未验**（任务在 30 分钟截断）：重写后的「冷启动空白 8s 错误页 / 错误页重试 / 有界重试 / 失败标题」没跑到；标题提示的截图核验；`_blank` 等旧路径本 SHA 独立 QA；Windows。当时本机会话为锁屏态，不能补系统点击。

## GPT-REVIEW 02a55cc 后的修正（2026-12-26，沙箱）

- **第二次错误页 navigate 的主线程复核**：新增 `confirm_error_retry` + `run_error_page_retry`（`main.rs`）。重试闭包在 `navigate` 前复核当前 generation、仍空窗、无 pending、`error_load` 的 generation+url 匹配、`error_page` 仍持有精确许可；通过后先把 `error_load.started` 刷新为当前时刻再 `navigate`，避免与后台 poll 的 2s 失败判定竞态。后台 poll 已排队的重试若遇到恢复 commit / 新导航 / 新 generation（即使生成的错误页 URL 相同）/ 迟到 error-page commit / 许可已被消费，均返回 `Stale`、**零次 navigate**；正向对照仍调用一次并保持最多 2 次尝试。
- **标题提示复核要求当前 pending generation**：`slow_hint_active` 要求 `pending` 为同 generation 的 `PendingKind::Visible`；`retry_slow_hint_active` 要求 `error_page_visible` 且 `pending` 为同 generation 的 `ErrorPageRetry`。开始新导航不会清旧 hint，但旧代提示不会再通过复核（回填/排队竞态不误套旧标题）。
- **冷启动/错误页事件的状态防护**：`is_real_page_url` 只把 http(s) 文档当可见正常页；`about:blank`、`about:neterror`、`chrome-error://`、`edge://`、`chrome://`、`tauri://`、`blob:` 的 `Started` 不清 cold-start pending、不算成功。`note_error_page_shown` 仅在确有当前/曾尝试/曾显示错误页（`error_page_visible || error_load || error_page || error_page_attempted`）时接受 data 回调；`error_page_attempted` 保留到正常导航/正常 commit 才清，使失败判定后迟到的错误页 commit 仍被识别；retry pending 或恢复后的迟到 data 事件不污染状态。以上仍是回调推断而非实际画面；Windows WebView2 `ContentLoading` 失败语义未验证。
- **测试/构建**：新增 5 条单测，`cargo test --locked` **37 passed**（policy 10 + LoadWatch 27）：
  - `queued_error_page_retry_never_navigates_after_recovery_or_new_navigation`（4 类竞态 + 许可已消费 + 正向对照；测试直接调用生产 `run_error_page_retry` 并计数 navigate）
  - `stale_slow_and_retry_title_rechecks_require_the_current_pending_generation`
  - `about_blank_and_browser_internal_pages_never_count_as_a_visible_page`
  - `unsolicited_or_stale_error_page_events_are_ignored`
  - `a_late_error_page_commit_after_failed_outcome_is_still_recognized`
  - `node --test desktop/tests/link_bridge.test.mjs` 14 passed；`cargo build --locked` 与 test-origin build 过；`git diff --check` 过。共享 CI（guards #472：`static-sentinels.mjs` MODULE_NOT_FOUND，server-behavior/feed-logic/check-feed-pool 跳过）归 Muse/#30，本分支未改、保持待验。
- **真实窗口（macOS 15.7.1 arm64，test-origin fixture `http://127.0.0.1:8791`，最终 test-origin 二进制 sha256 `507e127a…`）**：
  - 冷启动断网（无 server，未点击）：8s 后出现错误页；`winlist` 原生标题 `gitgit — 无法连接`；画面“无法连接到 gitgit / 请检查网络连接，然后重试。/ 重试 / gitgit — 桌面客户端”；日志 `trace navigation gen=2`、`blank-window navigation did not commit in 8s; showing retry page (http://127.0.0.1:8791)`、`navigation did not commit in time; showing retry page`、`trace error-page-allowed / started / finished data: (redacted)`。
  - 旧页保留（`auto-slow-nav`）：自动导航 `/slow-headers` 后 9.09s，画面仍 HOME-VISIBLE，原生标题 `gitgit — 页面加载超时，原页面仍可用，请重新点击重试`，日志 `navigation from a visible page still uncommitted after 8s; keeping the page (http://127.0.0.1:8791)`；慢响应提交后画面 SLOW-HEADERS-PAGE、标题恢复 `gitgit`、日志 trace started/finished。
  - OAuth 表单保留（`auto-form`）：慢 POST 后 9.12s 画面仍 HOME-FORM 且输入值 `oauth-draft-42` 保留，标题同上慢提示；提交后 FORM-DONE、标题 `gitgit`。
  - data URL 拦截（`data-attack`）：日志 `blocked navigation to data: (redacted)`；约 4s 与约 24s（远超 8s 预算）画面均 SAFE-PAGE、标题 `gitgit`，无错误页/超时提示。
  - **未验（锁屏）**：本机会话锁屏（`IOConsoleLocked=Yes` / `CGSSessionScreenIsLocked=Yes`），无法真实点击错误页“重试”。因此新 SHA 的“持续断网重试保留错误页/标题 `仍无法连接…`”与“点击重试恢复 HOME-VISIBLE/标题 `gitgit`”**未在真实窗口实跑**（未用旧 SHA PASS 替代）；error-page navigate 失败/不 commit 的有界重试无法在真实窗口强制注入，仍仅由单测覆盖。
- **未验/保持待验**：#39 对新 SHA 的独立 QA（其桌面 QA 仍是旧 SHA）、#38 当前 SHA Cue 证据、Windows/WebView2、共享 CI、签名/更新、真机、#28 登录 TDZ 隔离全链路。

## GPT-REVIEW 085d34f 后的修正（2026-12-26，沙箱）

- **错误页失败提示不再被迟到的 `Finished` 覆盖**：`note_finished` 对任何页面都不再作为 commit 证据（WebView2 失败也会发 NavigationCompleted，成功错误页已先发 `Started`）。错误页两次尝试耗尽进入 `ErrorPageFailed` 后，仅迟到的 data URL `Finished` 保持失败提示与 `error_page_visible=false`，不会把标题改成 `TITLE_ERROR`，也不会增加重试。`error_page_attempted` 改为 `ErrorPageAttempt { generation, url }`；`error_page_matches` 要求回调 URL 必须是当前 generation 精确生成的错误页 URL（`error_load` / 一次性许可 / attempted 均校验精确 URL，attempted 还校验 generation），异 data URL 与旧代 URL 不再被认作生成错误页。迟到真正的 `Started`（commit 证据）仍可恢复「错误页可见」与 `TITLE_ERROR`；重试上限仍为 2。
- **`ErrorPageFailed` 标题闭包绑定 generation**：`WatchAction::ErrorPageFailed { generation }` 与 `LoadHint::ErrorPageFailed { generation }`；`error_failed_hint_active(generation)` 要求 hint 与当前 state 同 generation，且仍处失败态（`visible=None`、`!error_page_visible`、`pending=None`、`error_load=None`）。`poll` 失败后若开始新导航，旧 hint 仍保留在状态里（沿用 slow/retry 做法），但旧闭包不再把 `TITLE_ERROR_FAILED` 套到新导航；迟到错误页 commit、正常 commit、新 generation 自己的失败分别按当前状态处理。
- **测试/构建**：新增 3 条 LoadWatch 单测（`late_finished_after_exhausted_error_page_attempts_is_not_commit_evidence`、`error_page_callbacks_require_exact_generated_url_and_generation`、`queued_error_page_failed_title_requires_the_current_generation_and_failed_state`）；`cargo test --locked` **40 passed**（policy 10 + LoadWatch 30）；`node --test desktop/tests/link_bridge.test.mjs` 14 passed；`cargo build --locked` 与 test-origin build 过；`git diff --check` 过。
- **真实窗口冷启动冒烟（沙箱 macOS 15.7.1 arm64，test-origin loopback `http://127.0.0.1:8791`，无 server，最终 test-origin 二进制 sha256 `71305782…`）**：8s 后出现错误页，日志 `trace navigation gen=2`、`blank-window navigation did not commit in 8s`、`trace error-page-allowed / started / finished data: (redacted)`；错误页出现约 8s 后（远超 2s 重试窗口）`winlist` 原生标题仍为 `gitgit — 无法连接`，无 `retrying retry page` 或失败标题日志，说明精确生成 URL 的 `Started` 匹配成功、`error_load` 已清、未触发额外重试。本机未做真实点击：持续断网重试→恢复、错误页失败注入未在真实窗口验证，仍由 #39 Grok 对最终 SHA 验收。
- **未验**：持续断网重试→恢复、错误页失败注入的真实窗口验收（留给 #39 Grok；失败注入做不了就明确未验，不拿单测冒充窗口实测）；WebView2 失败回调语义、Windows、登录全链路、签名更新、#38 当前 SHA Cue 证据、共享 CI 仍待验。

## GPT-REVIEW 779eb6e 后的修正（2026-12-26，沙箱）

- **生成的内部错误页 URL 按导航 generation 区分**：`load_error_page_url(home, generation)` 在静态错误页 `<head>` 写入 `<meta name="gitgit-error-generation" content="{generation}">` 后再 percent-encode；`BlankTimeout { generation }` 的生产闭包用该超时代际生成 URL（`main.rs`）。同一代际每次生成同一 URL，重试沿用 `error_load.url` 且仍保持 `ERROR_PAGE_MAX_ATTEMPTS = 2`；新增内容只有数字代际，不含凭证/用户信息，日志仍经 `log_url`/`safe_target` 记为 `data: (redacted)`。
- **关闭跨代 URL 重用反例**：旧实现同 home 任意两代生成相同 URL，A 两次错误页失败后、B 新导航再次超时并 `confirm_error`，A 迟到的 `Started`/`on_navigation` 会清掉/消费 B 的代际记录。现在 A、B URL 不同：A 迟到的 `Started` 不匹配 B 的 `error_load`/`error_page_attempted`，不清 B 的加载、不把错误页标为可见；A 旧 URL 也不能消费 B 的一次性许可或确认 B 的重试；只有 B 自己的精确新 URL 与正常 `Started` 才通过。没有重做已关闭的外链/慢页等无关功能。
- **测试/构建**：新增 2 条 LoadWatch 单测（`stale_generation_error_page_url_cannot_clear_or_consume_a_newer_generation` 覆盖 A 的两种失败路径 Err×2 / Ok×2 不提交后再走 B；`error_page_url_is_per_generation_and_current_generation_retry_stays_bounded` 覆盖同代 URL 复用与两次上限），均调用生产 `load_error_page_url` 与真实状态机；Race 3 改为按代际生成不同 URL 并额外断言旧 URL 不消费/不确认新代权限。`cargo test --locked` **42 passed**（policy 10 + LoadWatch 32）；`node --test desktop/tests/link_bridge.test.mjs` 14 passed；`cargo build --locked` 与 test-origin 构建过；`git diff --check` 过。共享 CI guards 失败（`tests/static-sentinels.mjs` MODULE_NOT_FOUND，server-behavior/feed 后续跳过）属 Muse/#30 共享 CI，本轮未改。
- **独立只读核验**：1 名只读队友按 task-1 复核生产/测试 diff，结论 PASS：无法构造残留跨代 URL 冲突或迟到回调路径；单测非循环论证，代际稳定/不同与旧 URL 拒绝由生产生成函数和状态机断言约束；未发现越界或凭证泄漏。
- **真实窗口冷启断网冒烟（沙箱 macOS 15.7.1 arm64，test-origin loopback `http://127.0.0.1:8791`，无 server，最终 test-origin 二进制 sha256 `26549164b5df212b…`，会话未锁 `IOConsoleLocked=No`）**：启动 `target/debug/gitgit`；约 13s/18s 原生标题均为 `gitgit — 无法连接`；日志 `trace navigation gen=2`、`blank-window navigation did not commit in 8s; showing retry page (http://127.0.0.1:8791)`、`navigation did not commit in time; showing retry page`、`trace error-page-allowed data: (redacted)`、`trace started data: (redacted)`、`trace finished data: (redacted)`；18s 前无 `retrying retry page`/失败标题日志（超过 2×2s 重试窗口），说明新代际 URL 仍被 `on_navigation` 与 `Started` 精确匹配、`error_load` 已清且未触发额外重试。本轮未再截屏；错误页 HTML 只加不可见 meta，画面文本/按钮未改。
- **未验（不冒充已验）**：A/B 跨代迟到回调竞态无法在真实窗口注入，仅由状态机单测覆盖；持续断网真实点击重试→恢复、error-page navigate 失败/不 commit 注入本轮未实跑（留给 #39 Grok 对最终 SHA 验收）；Windows/WebView2 失败回调语义、登录全链路、签名更新、共享 CI、真机验收仍未完成。

## 无签名更新检查失败验证（2026-12-26，沙箱）

任务：无签名条件下验证更新检查失败后窗口和会话可用，不发布。**没有复现到用户缺陷**：未改产品行为，只把更新结果处理抽成可测试的纯函数/闭包入口并补回归测试（`main.rs`）。

- **自动化**：`cargo test --locked` **46 passed**（原 42 + 新增 4 条 `update_tests`）：
  - `test_origin_and_explicit_opt_out_skip_the_updater`：test-origin 与 `GITGIT_DESKTOP_NO_UPDATE=1` 仍跳过；其他值照常检查。
  - `update_check_failure_is_log_only_and_redacts_urls`：检查失败只写 redact 后日志，不调用窗口标题 setter，普通标题仍是 `TITLE_NORMAL`。
  - `unsigned_install_failure_keeps_window_title_and_session_page_usable`：签名缺失/安装失败只写日志；已有可见页面、看门狗状态和后续站内导航都不受影响（无错误页/超时标题）。
  - `only_a_successfully_installed_update_sets_the_restart_notice`：仅安装成功才设 `TITLE_UPDATE_READY`。
- **生产路径改动**：`spawn_update_check` 的 outcome 处理改用 `update_outcome_effects` / `apply_update_effects`；失败/不可用统一只写 redact 日志，安装成功才改标题；`update_check_enabled` 保持原 test-origin/NO_UPDATE 语义。`cargo build --locked`（production）与 `GITGIT_TEST_ORIGIN=http://127.0.0.1:8791/ cargo build --locked --features test-origin` 均过；`node --test desktop/tests/link_bridge.test.mjs` 14 passed；`node tests/guards.mjs --full` 24/24 PASS；`git diff --check` 过。
- **真实窗口（沙箱 macOS 15.7.1 arm64，会话未锁 `IOConsoleLocked=No`；unsigned/adhoc 默认 production 构建，`codesign -dv` 为 `Signature=adhoc`，二进制 sha256 `434dcd0d8b75097719ba1164d9ada91388533c17e80236e4a144e5c1b82f34be`）**：启动后日志 `gitgit: environment production (https://gitgit.songsong.win)`、`gitgit: update check failed: Could not fetch a valid release JSON from the remote`（endpoint 404）；窗口 onscreen、原生标题 `gitgit`、1280×860；AXWebArea URL `https://gitgit.songsong.win/`，实际渲染 feed（Hot/Following/…、`garrytan / gstack` 详情、70 个 AXStaticText、29 个 AXButton、账号入口 `Sign in · Menu`）；窗口截图为真实画面（留在 `/private/tmp`，不入库）。没有错误页/超时标题，标题未被 update-ready 覆盖。
- **未验（不冒充已验）**：真实登录会话（本机无已有登录态，未使用真实账号/凭据，匿名 feed 可用不能代替已登录会话）；签名更新成功安装/重启生效；Windows/WebView2；维护者真机验收。

## 已知阻断（不是这条分支的代码）

- 登录后 `pending=me`（账号菜单 → Sign in 的正常路径），站点 boot 同步走 `showView('profile')` →
  `hideRefreshNotice()` 访问还没初始化的 `let refreshNoticeTimer` → TDZ ReferenceError，页面报
  “Could not reach GitHub”。同一 JS 在 Android WebView 深链也复现。已报 Web 任务；清掉 pending 后重载，
  登录态与 feed 都正常。

## 未验证

- Windows 11：还没有在 Windows 上构建/测试（见 PR 里 Windows 段）。
- macOS Developer ID 签名 / notarization / Gatekeeper 首次打开：没有证书，只产内测产物。
- 更新签名流程：endpoint 404 + 无私钥，`latest.json` 契约与签名校验未实跑。
- 真机验收（维护者）。

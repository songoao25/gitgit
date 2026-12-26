# gitgit Android — 四端基线（#29，2026-12-25，main 611d4c8）

这一页记录 Android 1.x 壳的构建条件、签名现状和模拟器证据。真机验收仍然待维护者做。

## 工具链与可构建状态

- 没有 Gradle。`android/build.sh`：aapt2 compile/link → javac → d8 → zipalign → apksigner
  （minSdk 26，compileSdk 36，targetSdk 35，versionCode 65 / versionName 1.0.64）。
- 本机：JDK 21（Temurin，android-env/jdk）、Android SDK 36（build-tools 36.0.0 → 37.0.0）、android-36 平台。
- 编译、合并 dex、zipalign、density guard 都能过。**发版签名一步在本机失败**：
  `android/build.sh` 需要仓库根的 `.android-release-keystore` 和 `.android-release-keystore.pass`，两者都在
  `.gitignore` 里、从未入库，本机也不存在。报错是 apksigner 读 `.android-release-keystore.pass` 的
  FileNotFoundException。
- 已发布 1.0.64 APK 的签名证书 SHA-256：`c378d4da969e2f0c131eab8977b60888b95502dc3a36a3dc5159aff5b36fd48d`
  （CN=gitgit, O=songsong, C=CN）。本地 Android debug 证书不同，不能冒充发布签名。
- 所以：正式签名 keystore 恢复前，不能产出能覆盖安装 1.0.64 的升级包，也不该更新下载页。

## 内测构建（debug 签名，不公开发布）

    bash android/build.sh --test     # → android/gitgit-<version>-test.apk

- 用本机 Android debug keystore 签名，输出名带 `-test`，打印 INTERNAL TEST BUILD 提示；APK 被 `android/.gitignore` 忽略。
- 安装前必须先卸载 release 签名的 1.0.64（签名不同，`adb install -r` 会 INSTALL_FAILED_UPDATE_INCOMPATIBLE）。
- 同一个 debug key 的 versionCode 65 → 66 能 `adb install -r` 覆盖安装并保留数据。
- 注意：debug keystore 取 `ANDROID_USER_HOME`（默认 `~/.android`）；不同环境可能生成或使用不同 debug 证书。
  模拟器当前安装的内测包证书 `ED:8D:31:…`，默认 HOME 环境重建的包证书 `C6:75:E3:…`，直接 `adb install -r`
  会报签名不一致；覆盖安装必须沿用同一 debug keystore 环境，或卸载重装（丢数据并重新走引导）。
- 发布构建仍用 `bash android/build.sh`（读回原来的 keystore 路径；也可用 `GITGIT_KEYSTORE` / `GITGIT_KEYSTORE_PASS` 覆盖）。

## 可复跑自动化测试（android/tests/）

- `BackNavigationTest.java`：`isAppPage` 的 9 个 URL 边界（同域、大写 host、443、OAuth 回跳、子串伪造、:8080、http、
  about:blank、非法 URL）。
- `BackgroundRecoveryAdbTest.sh`：纯 adb 验收，断言真实 `topResumedActivity`、进程 pid、recents task id，不读源码字符串。
  默认覆盖：冷启动 → HOME 后台 → 返回（同 pid/同 task）→ 根返回（moveTaskToBack、进程/任务保活）→ 再返回。
  可加 `--with-screen-off`（息屏/亮屏）和 `--with-process-death`（HOME → `am kill` → 重新启动，前台恢复、新 pid）。
  脚本开始时 force-stop 重启应用，不修改设备设置/网络/导航模式；要求内测包已安装并完成引导。

## 模拟器证据（sandbox，API 35 Pixel 7，720x1280 深色；不是真机验收）

以下模拟器证据均在**已安装的 debug 内测包**（1.0.64，versionCode 65；65→66 升级见“基础路径”）上采集；
真机、浅色与其他尺寸未验。

### 基础路径与深链

- 全新安装 → 冷启动 → 30 秒引导 → 关闭后信息流有卡片。
- 同 debug key 的 versionCode 65 → 66 `adb install -r` 成功，启动后仍是 1.0.64 / 66 的数据。
- 上滑切下一张卡：正常。
- 显式组件深链 `am start -a android.intent.action.VIEW -d https://gitgit.songsong.win/@garrytan -n win.songsong.gitgit/.MainActivity`：
  先出现加载，随后落回主页，**没有**进到作者页（原因见“阻断”）。
- 不带组件的 https 深链被 Chrome 接管：debug 签名和 site 的 assetlinks 指纹不匹配（预期，只有 release 签名能过 autoVerify）。

### 后台恢复

- 暖后台保卡：Home 键、切到设置再回来、息屏→亮屏解锁，都保持同一张卡且进程 pid 不变（未 reload）。
- 根返回：`moveTaskToBack` 离开前台；下方有别的任务（例如先开过设置）时回到该任务，否则回桌面；
  进程存活、任务留在 recents、重新进入还是原卡片。
- `am kill` 整进程死亡：任务保留，重新进入能恢复页面且不崩；但**不保留原卡**：匿名 feed 每次加载顺序会变，
  `web.saveState/restoreState` 也不保存 SPA 当前卡/滚动位置。`onRenderProcessGone` 只重建 WebView 并重载 `lastUrl`，
  是渲染进程死亡恢复，不等价于整进程死亡。
- 切换导航模式需要重建 Activity，重建后 feed 会重新加载并换一张卡；这也不是“保卡”路径。

### 返回键

- 手势导航：Profile 弹层返回先关弹层；标签列表页返回回主页原卡；搜索页第一次返回收键盘、第二次回主页原卡；
  根返回离开前台且任务/进程保留。
- 预测性返回：左侧边缘慢拖时壳的 root 跟手缩放/平移，释放取消后回弹；未在模拟器上稳定复现“手势提交后
  moveTaskToBack”的完整路径，需真机/后续验证。
- 三键导航：点返回三角回桌面，任务保留，返回后同一张卡。
- 搜索图标崩溃观察：连续两次点搜索图标触发 WebView renderer SIGSEGV，`onRenderProcessGone` 自动重建并恢复；
  第三次正常进入搜索页。未能稳定复现，根因未定（不排除模拟器 WebView/GPU，需真机与后续复现）。
- head `9d6d23e` 的 `BackNavigation.isAppPage`（精确 host/https/端口）与过期 `evaluateJavascript` 回调保护：
  `javac` + `BackNavigationTest` PASS；该改动已包含在 `d09a6c0` 的 fresh AVD 返回键路径里（根返回保任务过），但 git 登录/深链等其它路径未验。

### 弱网 / 断网保卡

- 飞行模式冷启动：Service Worker 已缓存 shell/feed 时，页面/数据仍能显示（首装即离线未验）。
- 会话中开飞行模式：当前卡与轮播位置保持，不白屏、不弹壳层错误遮罩；离线可滑到池内已缓存的下一张卡。
- GSM 限速 + GPRS 延迟下：下拉刷新成功（提示新项目并更新头部卡）；Home→回前台前后截图字节一致（保卡）；
  顶栏一次点击实际命中 Following 空态，未测 News 在弱网下的表现。
- 早期记录里“恢复网络后图片补齐”不成立：当时两张截图只是轮播自动翻页（布局 fallback→信息板），不是媒体补齐；
  页面 `online` 监听只标记路由过期，不重载页面也不重试失败媒体（代码静态核对），恢复后需刷新/重载；自动补齐未单独实测。
- 未实测：首装即离线、错误遮罩显示中恢复网络的自动重试、离线切需网络频道后的错误卡/空态、真机弱网。

## v307：原生返回策略 + 隔离 fixture（GPT-REVIEW 774abdd 后，2026-12-26）

- `OriginPolicy.java`（新）：严格 origin 解析/匹配（scheme、host、有效端口；拒绝 userinfo/path/query）。生产只接受 `https://gitgit.songsong.win` / `https://gitgit.pages.dev`；OAuth 只认 `https://github.com` 的 `/login`、`/login/…`、`/session`、`/session/…`、`/sessions`；`/loginx`、别的端口、伪造 host 都不算。测试策略 `forTest` 只接受 `http://10.0.2.2|127.0.0.1|localhost:<显式端口>` 的隔离 fixture origin；生产 host 一律拒绝。
- `BackNavigation.decide/appFallback` 决策表（纯函数）：APP origin → `ASK_WEB`（只有它才执行 `window.__gitgitNativeBack()`）；OAUTH / 外部 / 伪造 / malformed / about:blank → 不问页面 JS，上一历史项是 APP（OAUTH 还可是 OAUTH）→ `GO_BACK`，否则 `LOAD_HOME`；web 没消费/返回 false/抛错/回调过期 → 只有上一项是 APP 才 `GO_BACK`，否则 `moveTaskToBack`；绝不回退进 OAuth/外站。
- `MainActivity.handleNativeBack`：每次主 frame 导航开始及 `onPageStarted` 都 `documentEpoch++`；`backRequestSeq` 标识请求，回调必须 `snapshot == web`、仍是当前 in-flight、`epoch == documentEpoch` 且当前页仍是 APP，否则按当前页重新 decide（不再进 JS）；连续按返回只排队一次；`onRenderProcessGone` 清 in-flight/epoch 后换新 WebView。
- 测试构建（`BuildMode.TEST`，编译期写死）：`build.sh --test` 生成 debuggable + cleartext 的独立 manifest，允许 WebView 调试；fixture origin 只能由 `gitgit.test.app/oauth/external` intent extra 或 SharedPreferences 提供（显式 http loopback 端口），缺配置 fail closed，不回落生产。`android/tests/fixture-server.mjs` 在 8799(app)/8800(oauth)/8801(external) 起三个隔离 origin（受控 feed、SPA back、陷阱 `__gitgitNativeBack`、redirect/503），不碰真站/账号。
- 发布签名：`build.sh --check-release-cert <apk>` 用 apksigner 读证书（要求恰好 1 个 signer）比对已发布 1.0.64 证书 `c378d4da…`。实测：内测 APK → `FAIL release certificate mismatch`（rc 1）；`site/download/gitgit-1.0.64.apk` → `release certificate ok`（rc 0）。
- 自动化：`BackNavigationTest` 60 checks passed；`bash android/build.sh --test` 过（APK sha256 `0ff48609079044a12c5d802bc86d422001da5bdf43699532b711f73a3f92ac13`）；guards 24/24。
- 模拟器场景（独立 AVD `gitgit_d09a6c0_api35` / emulator-5556 + fixture 8799/8800/8801）：headless 任务在 30 分钟预算内跑了若干场景（外站/OAuth 陷阱页 native back、回调期间导航、冷 OAuth 取消、连续返回、503 重试），但任务在汇总结果前超时——这些**没有可复跑的 pass/fail 汇总**，下一轮用 fixture-server + adb 重跑。未验：上述场景的最终确认、本 head 的 25/25 后台恢复重跑、真机。

## v308：fail-closed QA harness、测试网络隔离与返回边界（GPT-REVIEW 5e85a9c 后，2026-12-26）

- `BackgroundRecoveryAdbTest.sh` 重写为 fail-closed：必须 `--serial` + `--avd`（与实际 AVD 对上）+ `--candidate-apk`（已装 APK 的 sha256 必须一致）；已装包必须是 `win.songsong.gitgit.test` + debug cert；拒绝 production origin / 正式包。preflight 通过前不发出任何变更命令（wakeup/dismiss/force-stop/am start 都不会跑）。`--preflight-only` 可单独验。
- 新 `HarnessSafetyTest.sh`：fake adb 负测 36/36（缺 serial、错 AVD、错 hash/cert、production origin/包等 → zero mutating commands）。
- 新 `TestGuard.java`：TEST 构建统一关闭外跳（openExternal/openSettings/setTheme/setLanguage/saveImage）、下载/更新（UpdateManager、下载监听、SettingsActivity、FeedWidgetProvider）；`allowsNetworkUrl` 只允许显式 fixture 回环 origin（其他 host/端口/scheme 拒），`network_security_config.xml` 只允许 fixture 明文。harness 实测：prod/canary/mirror/github 请求 0、redirect 也拦、SW/XHR/img/script 全被拦；proxy 记到零 production host。测试包 applicationId `win.songsong.gitgit.test`，独立数据目录，仅可丢弃 AVD。
- 返回竞态：任何 snapshot 读取前先验 WebView 存活/请求身份；`WEB_BACK_JS` 校验 document epoch；超时/晚到回调无副作用；GO_BACK/LOAD_HOME 后 queued 仅在 commit 后生效；OAuth/外站 bridge 来源校验。Java `BackNavigationTest` 83 checks。
- `build.sh`：`apksigner verify` 退出码必须 0 才信任 `--print-certs`（release 与 test 校验都如此）；无效/错 signer 拒绝。
- 证据（2026-12-26 sandbox）：`run-java-tests.sh` → 83 checks；`HarnessSafetyTest.sh` → 36 passed；`build.sh --test` → apk sha256 `f6568fea0bbb10336a8c2a86abfe5c89afcab3a17bf7aa942cd5adf57f4306ed`、debug cert `ed8d3123…`；隔离 AVD `gitgit_d09a6c0_api35`/emulator-5556 全量 harness → **126 passed, 0 failed**（HARNESS_RC=0）。guards 24/24。
- 注意：默认 `node` 坏了（dyld 缺 simdjson），CDP 要用 `NODE=/opt/homebrew/opt/node@24/bin/node`；否则 86/68 是 CDP 崩溃不是产品失败。
- 未验：正式签名升级保数据（不恢复/重置正式 key）、真实设备、其他 WebView 版本、Windows。

## v309：隔离失败门、桥来源与返回队列收口（GPT-REVIEW 0c611429 后，2026-12-26）

> 说明：v308 的「fail-closed / 零生产流量 / bridge 来源校验」是 304beb1/0c61142 的提交方沙箱报告，未关闭独立负向复现。本节按要求把「已跑通过项」与「已知反例 / 未证明项」分开；以下均为本机 sandbox 证据，不是独立审查或真机验收；#38 无本 SHA QA。

### 本轮代码与 mock 收口（代码 SHA `177cf7cfa5de42e890fa755b7eb7f0c0fd944487`）
- **隔离失败门**：`BackgroundRecoveryAdbTest.sh` 在任何 `am start/force-stop/input` 前强制 proxy 保存/设置/读回 + 设备内 `nc` 探针（fixture 200、本地 canary 与 `canary.invalid` 经 proxy 403、canary 累计命中不变）；失败即退出并只还原本轮拥有的 proxy/forward/reverse。默认要求设备内直连本地 canary 被网络层拒绝，否则拒绝启动 APK；`--fixture-only` 仅产出本地 fixture 证据，不声称安全隔离。
- **配置与来源绑定**：`prefs_check.py` 严格解析 XML 键值（唯一键、精确 origin；缺键/错键/重复/互换/非法 XML/读取失败均拒）；`sha256_file`、aapt2、adb、logcat 读取以成功退出为前提；`build.sh --test` 内嵌 `assets/build-info.txt`（`source_sha`/`source_dirty`/`source_digest`），harness 校验 candidate 与源码提交/当前树一致。
- **证据与清理**：`fixture-server.mjs` 控制端点需 admin token；新增不可 reset 的累计 `isolation` 与本地 canary 监听；设备套件移除生产域名负测目标，改用本地 canary/`.invalid`；统计查询失败返回 BLOCKED 哨兵（exit 3），不伪造 0；CDP forward 记录 ownership 并核对当前 pid/target；pre-existing forward/reverse 不删除。
- **App 测试隔离**：`interceptTestRequest` 异常不再返回 null（构造 403 失败则抛错 fail-closed）；ServiceWorker 客户端在创建 WebView 前注册，失败则不加载并显示错误；TEST 禁用 file chooser、公共 Pictures `saveImage`、`openSettings`、`openExternal`；`setTheme/setLanguage` 只影响 test prefs。
- **bridge 来源**：JS interface 仅 app 主文档挂载/非 app 卸载；main-frame facade 用每文档随机 token + WebView 实例 + bridgeEpoch 绑定，raw 敏感方法无 token 拒绝；app 主文档期间阻止跨 app 子 frame 文档（`blockedFrame`）；settings/file-chooser 结果绑定 owner/epoch；`onPageFinished` 状态更新加 `view == web` 保护。
- **返回队列**：`handleNativeBack` 统一按 `inFlight || loadingMainFrame || navPending` 排队（`BackNavigation.shouldQueueBackPress`），先 `markNavPending` 再 `goBack/loadUrl`；`onPageFinished`/错误/SSL/HTTP 错误结算并释放队列，4s 安全阀同时清 loading；日志含 `backQueued/backQueuedDispatch`。

### 本轮验证（提交方 sandbox）
- `run-java-tests.sh`：BackNavigationTest **83 checks** + BridgePolicyTest **30 checks** passed。
- `HarnessSafetyTest.sh`（纯 fake adb + 本地 fixture/canary）：**51 passed, 0 failed**；覆盖 reviewer 反例（错键/缺键/重复/互换/非法 XML/读取失败）、proxy 写入失败/读回错误、设备探针/canary 泄漏/direct egress 失败中止于 APK 启动前、旧 proxy 还原、无关 forward/reverse 保留、源码/APK 绑定、有效 preflight 零设备变更；设备套件无生产域名目标。
- `build.sh --test`（clean tree）：`source_sha=177cf7cfa5de42e890fa755b7eb7f0c0fd944487`、`dirty=false`、source digest `5b7359c1…`、APK sha256 `d1c5e719bbe27871de59624c5b0ba09f8c87e73d71c87a67af641153937f5169`、debug cert `ed8d3123…`。
- 隔离 AVD `gitgit_d09a6c0_api35` / emulator-5556（`--fixture-only --affected-only`，只打本地 fixture/canary；不重跑 1–10 正常路径）：**71 passed, 0 failed**。覆盖本地 canary fetch/XHR/img/script/redirect/SW 全拦、主 frame canary 重定向被 app 策略拦、bridge facade 与 raw tokenless 拒绝、嵌套外站 iframe 被 `blockedFrame` 拦、external/OAuth 顶层页 bridge 缺失或拒绝、慢 `LOAD_HOME` 双击第二键排队且仅加载/派发一次、注入 SW 注册失败时无页面加载并显示 error overlay、累计证据 pid/startedAt 不变、canary 命中仅 setup 直连探针 1 次、`productionHostBlockedTotal=0`、proxy allowed 仅 fixture 目标。
- 环境注记：emulator-5556 为 user build 且无 root/网络防火墙，直连本地 canary 可达；全局 proxy 生效期间同机其他系统应用（如 tenor/googleapis）也会打到 proxy 被拒，因此 `--fixture-only` 只证明 app 白名单 + allow-list proxy + 本地 canary 的纵深拦截，**不是网络层默认拒绝/干净隔离 AVD 的安全通过**；默认模式在该 AVD 会在启动 APK 前拒绝。

### 仍未关闭 / 不能声称通过
- 设备/AVD 网络层默认拒绝（DNS/IPv4/IPv6/HTTPS/UDP）未实现；完整默认模式需在可控防火墙 AVD 上重跑。
- 生产 bridge 5 项功能（boot 主题/语言、设备码外跳、设置回填、公共 Pictures 保存、文件选择）在 TEST 构建中被禁用或只走 token facade；生产构建/真机兼容性未验（boot `setTheme/setLanguage` 在 facade 安装前仍有 tokenless 窗口，只影响 shell 主题/语言；raw 对象仍在所有 frame 但敏感方法需 token）。
- `Sec-Fetch-Dest`/`Accept` 子 frame 判定依赖 WebView 请求头；`data:/srcdoc` iframe 不走网络拦截（仍受 token 保护）；同源 iframe/XSS 视为 app 信任域。
- 真机、Android 登录全流程、自动更新、正式签名升级保数据、API 26–34/37、弱网矩阵、其他 WebView 版本仍未验；正式 key 未恢复/重置，未合并/发布/部署，未改 site/共享 CI。

## 阻断 / 未验证

- 深链落回主页不是 Android 壳的问题：2026-12-25 线上 site/app.js 里 `showView()` 调用 `hideRefreshNotice()` 时，
  `let refreshNoticeTimer` 还没初始化（TDZ ReferenceError）。同一条 JS 在桌面 WebView 里也复现。
  归 Web 任务修，客户端不碰 site/（见 #29 评论）。Android 的 `intentUrl`/`onNewIntent` → WebView.loadUrl 已发生。
- head `d09a6c0` 的模拟器复测（2026-12-26 沙箱，独立可丢弃 AVD）：默认 HOME 环境重建的内测包与旧 `apkstart` 模拟器已安装包 debug 签名不同，
  未卸载重装、未动原模拟器和它的数据。改用新建的 `gitgit_d09a6c0_api35`（API 35 / Android 15 / arm64-v8a / `emulator-5556`）
  **全新安装**同一内测 APK：sha256 `744d7094698489dcb8e4e3b6a78d1360e3274f284d690f871c0494f48c80fc6a`，
  debug 证书 SHA-256 `ed8d31236195b6de035e1e31721d3c5e157fb05721a325a4e8383f9e7d6f514d`，versionCode 65 / versionName 1.0.64。
  `BackgroundRecoveryAdbTest.sh --serial emulator-5556 --with-screen-off --with-process-death` → **25 passed, 0 failed**
  （真实 topResumedActivity/pid/task 断言；含 HOME→回前台同 pid、根返回 moveTaskToBack 保任务、息屏、`am kill` 后新 pid 同任务）。
  这次把 `am kill` 改为重试到进程消失（慢模拟器上旧的一次性调用会 flaky：run1 23 passed/3 failed），修正后 run4 25/25。
  仍未做旧模拟器覆盖安装，也未做真机、登录、自动更新等。
- 未验：真机（无安卓真机）；API 26-34/37；真机三键/手势导航；真机弱网/NAT/双栈/镜像切换；折叠/分屏/改字体；
  浅色系统栏、360/390/430/768/1024/1440 与英文界面矩阵；Android 设备码登录实跑；自动更新下载安装；
  小组件、通知；进程死亡后保留原卡/滚动；搜索渲染进程崩溃根因。
- 版本没改：仍然 1.0.64 / 65 —— 这不是一个发版包，只是内测基线。
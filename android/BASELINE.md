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
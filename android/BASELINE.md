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
- 发布构建仍用 `bash android/build.sh`（读回原来的 keystore 路径；也可用 `GITGIT_KEYSTORE` / `GITGIT_KEYSTORE_PASS` 覆盖）。

## 模拟器证据（sandbox，API 35 Pixel 7，720x1280；不是真机验收）

debug 签名测试包上：

- 全新安装 → 冷启动 → 30 秒引导 → 关闭后信息流有卡片。
- 主页根按返回：moveTaskToBack，回桌面（任务还在）；再进入还是原卡片。Home 键后再回来也保持原卡片。
- 同 debug key 的 versionCode 65 → 66 `adb install -r` 成功，启动后仍是 1.0.64 / 66 的数据。
- 飞行模式冷启动：Service Worker 缓存的页面/数据仍能显示；网络恢复后图片补齐。
- 上滑切下一张卡：正常。
- 显式组件深链 `am start -a android.intent.action.VIEW -d https://gitgit.songsong.win/@garrytan -n win.songsong.gitgit/.MainActivity`：
  先出现加载，随后落回主页，**没有**进到作者页。
- 不带组件的 https 深链被 Chrome 接管：debug 签名和 site 的 assetlinks 指纹不匹配（预期，只有 release 签名能过 autoVerify）。

## 阻断 / 未验证

- 深链落回主页不是 Android 壳的问题：2026-12-25 线上 site/app.js 里 `showView()` 调用 `hideRefreshNotice()` 时，
  `let refreshNoticeTimer` 还没初始化（TDZ ReferenceError）。同一条 JS 在桌面 WebView 里也复现。
  归 Web 任务修，客户端不碰 site/（见 #29 评论）。Android 的 `intentUrl`/`onNewIntent` → WebView.loadUrl 已发生。
- 未验：真机（无安卓真机）；三键/手势导航实装；真机弱网；Android 设备码登录实跑；自动更新下载安装；
  小组件、通知；API 37。
- 版本没改：仍然 1.0.64 / 65 —— 这不是一个发版包，只是内测基线。

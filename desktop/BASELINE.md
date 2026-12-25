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
- 导航：gitgit.songsong.win / gitgit.pages.dev 和 github.com 的 /login /session 留在应用内（OAuth 要回写 cookie）；
  其他外部链接走系统浏览器（tauri-plugin-opener）。`target=_blank`：站内链接回主窗口 navigate，站外走系统浏览器。
- 更新：`download_and_install` 成功后 `app.restart()`；检查和安装失败写 stderr，不挡窗口。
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

## 已验（沙箱：macOS 15.7.1 arm64 / Xcode 26.3 / Rust 1.101.0）

- `cargo build` 过；窗口加载 https://gitgit.songsong.win，location.origin 是真实站点，`/api/auth/me` 返回 JSON。
- 应用内导航：点作者 → `/@nextlevelbuilder`，history.back() → 首页。
- `target=_blank` 链接用真实鼠标点：主窗口不动，系统浏览器打开；普通外链同样被 on_navigation 栏下并交系统浏览器。
- 设备码登录（真实 GitHub 账号、Chrome 授权）：界面显示 user_code → Chrome 里授权 → 应用轮询 →
  `/api/auth/me?mode=identity` 返回 @songoao25。重启应用后仍是登录态（卡片 12 张 + 头像）。
- 设置 → Sign out → `/api/auth/me` user=null，按钮变 Sign in；再重启应用仍是匿名，首页卡片正常。
- 更新检查 404：只写日志，应用照常开（失败不挡）。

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

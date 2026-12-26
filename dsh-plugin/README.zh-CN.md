# dsh-gitgit

让 [gitgit](https://gitgit.songsong.win) 在 DeepSeek Harness 里一键可达的 DSH 插件：默认在右侧栏边聊边刷，不影响正常对话；也可以主动切到主区沉浸刷。

**简体中文** | [English](README.md)

## 功能

- **会话顶栏按钮** — 会话标题栏右侧的衬线体 `gitgit` 文字按钮。
- **左侧栏底部入口** — 在左侧栏底部、设置上方显示 git 图标与 `gitgit`（可选）。
- **侧栏导航入口** — 左侧栏导航里带 git 图标的 `gitgit` 项，点开在主区沉浸打开 gitgit（可选）。
- **快捷键** — 默认 macOS 桌面端 ⌘⇧G，Windows / Linux 桌面端 Ctrl+Shift+G。插件页可直接点「修改快捷键」录制新组合或恢复默认；也可在 DSH 的快捷键设置里修改（可选）。
- **三种启动方式** — 在「插件 → gitgit」的配置区里切换：
  - **侧栏启动（默认）**：在 DSH 原生右侧栏打开 gitgit（无浏览器地址栏），保留当前对话并排显示；支持拖拽调整宽度、分栏与全屏，适合开发过程中不影响对话地消磨时间。
  - **主区启动**：在 DSH 主区打开 gitgit，替换当前聊天界面，适合主动沉浸刷。配置区也提供「在主区沉浸打开」按钮，无需改默认模式即可临时进入。
  - **浏览器启动**：用系统默认浏览器打开 gitgit，适合另开窗口或独立浏览器环境。各快捷入口都遵循这个选择。
- **插件设置页** — 「插件 → gitgit」统一管理四个入口开关、启动方式、自定义快捷键、网络线路（自动 / 国内通道 / 国际通道）、「现在打开 gitgit」「恢复默认」和「版本与更新」卡片。DSH 新版本把插件配置放在插件自己的页面，不往系统设置里增加入口。设置卡标题使用真实 heading；按钮和开关在触控与 DSH Go 表面上命中区 ≥44px，尊重 `env(safe-area-inset-bottom)`，有可见的 `focus-visible` 焦点环，并在 `prefers-reduced-motion` 下关闭过渡动画。
- **gitgit_search 工具** — Agent 可以直接调用 gitgit 服务端的 `/api/gh` 搜索接口找仓库；搜索过滤在 gitgit 服务端完成，插件不复刻也不绕过词库。
- **更新（本插件调度，默认走 DSH 官方桥，可切官方手动）** — 更新来源默认是 **本插件自动更新（`self`）**。在 DSH 0.2.2-rc.1+ 上，宿主可管的 registry 安装由 DSH 自己的更新引擎落盘：启动约 30 秒后（之后每 6 小时复查，失败 15 分钟重试）调用共享工具包的 `autoUpdateThroughDshHost` → 宿主 `listVersions` / `updateBundle`；profile 与 lock 由 pnpm 同步，本插件不下载、不解包、不写包文件，设置页只读展示状态，不显示本地安装/回滚按钮。可以把更新来源切到 **DSH 官方更新（`official`）**：停掉本插件的自动调度，只保留来源切换和去 DSH「插件」页手动更新的说明；切回「本插件自动更新」会立即唤醒调度器。固定 commit 的 Git 安装只读提示、不抢写（DSH 没有 Git 版本列表）。宿主无法管理的安装（GitHub 分支、旧宿主、无声明清单的副本）才走共享 `dsh-plugin-update-kit` v0.4.0 的自更新引擎，并受 **install-owner** 闸门约束：profile 里钉死来源、精确版本或非 `latest` dist-tag 的 spec 会被拒绝，不下载 tarball、不写文件；设置页解释原因，不摆点了没反应的安装按钮。registry spec 遇到宿主探测临时失败时显示等待状态并重试，不回落自写。`link:` / 源码目录安装永不被改写。

原生侧栏 tab 与主区加载线上 `gitgit.songsong.win`，不复制、不打包静态镜像。主区加载失败时可点「用备用入口重试」走 `gitgit.pages.dev`，或用真实链接在浏览器打开。没有 DSH Desktop 浏览器桥时（DSH Go、Web profile、源码预览），快捷入口不会跳 `window.open` 或 `alert`，而是留在 DSH 内打开主面板的本地化说明页，并提供可用的「用浏览器打开」链接；没有死掉的重试按钮，也不显示裸英文桥接错误。

## 安装

需要 DeepSeek Harness 0.3.0-rc.4 或兼容的 0.3.x（0.3.0-rc.5 为本版验证环境）。

从 npm 安装到指定 profile：

```sh
dsh plugin --profile <profile> add dsh-gitgit
```

也可以在 DSH 的「插件」页添加本地目录 `dsh-plugin`，或用 tarball 安装：

```sh
cd dsh-plugin
npm pack                         # 生成 dsh-gitgit-<版本>.tgz
dsh plugin --profile <profile> add ./dsh-gitgit-<版本>.tgz
```

包使用 DSH 官方 bundle 结构：`cordis.patch.yml` 插入 Host 行，`dsh.client` 加载 `client.js`；`locale/*.json`、`icon.svg`（git 软件图标，同 `site/favicon.svg`）和 `docs/DETAIL*.md` 为插件页提供显示信息。配置区通过 `plugins.bundle.config`（key 为 `dsh-gitgit`）渲染，插件详情图示使用等比例居中、侧栏名字已打码的 DSH 实机截图。

## 用法

1. 点会话顶栏的 gitgit、侧栏底部入口或按快捷键，默认在 DSH 原生右侧栏打开 gitgit，当前对话保持不动；拖动分隔条可调宽，面板控件可切全屏/分栏。窄窗口下 DSH 会自动采用全屏呈现。右侧栏打不开时入口回退到主面板；在无浏览器桥的表面（DSH Go / Web）主面板显示本地化说明与浏览器链接。
2. 想替换聊天界面时：在配置区把启动方式切到「主区启动」，或直接点「在主区沉浸打开」；点左侧栏导航的 gitgit 项也会在主区打开。
3. 想用独立浏览器时：把启动方式切到「浏览器启动」，或直接用降级页上的「用浏览器打开」链接。
4. 修改快捷键：在配置区点「修改快捷键」，按下带 Ctrl / Command / Alt 的新组合（F1–F24 可直接用），立即保存并只影响这台设备；可点「恢复默认快捷键」还原。
5. 主区加载失败时，可点「用备用入口重试」走 `gitgit.pages.dev`，或点「用浏览器打开」；网络线路也在同一配置区切换。

### Agent 工具

`gitgit_search` 接受 `query` 和可选 `limit`（1–12，默认 6）。它调用
`https://gitgit.songsong.win/api/gh` 并带 gitgit 正常的 `x-gitgit-fetch` 头，返回每条结果的
`full_name`、`url`、`stars`、`description`、`language`、`topics`、`updated_at`；没有结果时返回 0 条。

## 自动发布与更新（本插件调度，官方桥优先）

- 推送到 `main` 且改动落在 `dsh-plugin/**` 时，`.github/workflows/publish-dsh-plugin.yml` 自动运行：先跑更新测试，再确定下一个版本——`package.json` 比 npm 的 `latest` 新就直接使用，否则按补丁号自增（手动触发 `workflow_dispatch` 可选 patch / minor / major，或用 `verify_only` 只验证不发布）。随后自动提交版本号与 `client.js` 的版本常量，通过 npm Trusted Publishing（OIDC，无长期令牌）发布 `dsh-gitgit` 并打 `dsh-gitgit-v<版本>` 标签。版本提交带 `[skip ci]`，不会循环触发。
- npm 端一次性前置条件：包所有者在 npmjs.com 的 `dsh-gitgit` → Settings → Trusted Publisher 配置 GitHub Actions：仓库 `songoao25/gitgit`，工作流 `publish-dsh-plugin.yml`，环境留空，允许 `npm publish`（等价 CLI：`npm trust github dsh-gitgit --file publish-dsh-plugin.yml --repo songoao25/gitgit --allow-publish`）。
- **默认来源 `self` — 宿主自动更新周期**：启动约 30 秒后以及之后的周期（默认 6 小时；失败 15 分钟后重试）解析宿主更新路由。对宿主可管的 registry 安装调用 `autoUpdateThroughDshHost`：查询宿主兼容版本列表，有更高兼容版本时调用宿主 `updateBundle` 安装。依赖、兼容检查、取消与失败恢复都由宿主负责，profile/lock 由 pnpm 同步；本插件不自己下载、解包或写包文件。结果写入 `DSH_GITGIT_DATA_DIR/host-auto-update.json` 和 `update-log.jsonl`（`backend: 'host'` 记录）。本次启动打开过 gitgit 设置页时，自动安装会暂缓为只检查的周期；`DSH_GITGIT_SELF_UPDATE=off` 可关闭整条更新调度。此模式设置卡片只读展示状态，不显示本地安装/回滚按钮。
- **官方来源 `official`**：在设置卡片切到「DSH 官方更新」（只有宿主确实能管理当前安装时才接受）。本插件停止自动检查/安装；卡片只保留来源切换和去 DSH「插件」页手动更新/检查的说明。切回 `self` 会清除本次启动的页面暂缓并立即唤醒调度器。`official` 模式下 `checkUpdate` / `installUpdate` / `rollbackUpdate` 不执行本地动作。
- **固定 commit Git 与本地安装**：固定提交的 Git 安装标记为 `hostManagedGit`；DSH 没有 Git 版本列表，本插件只显示只读提示，不调用 `updateBundle`、不写文件。`link:` / 源码目录与官方 bundle 永不被改写。
- **兜底路径与 install-owner 闸门**：只有路由为 `self` 时才运行共享 `dsh-plugin-update-kit` v0.4.0 自更新引擎（检查、确认安装、自动/手动、回滚与暂缓放行）。任何 tarball 下载前都会读取声明 `dsh-gitgit` 的 profile manifest：钉死的来源（GitHub / `git+` / `git:` / `link:` / `file:` 等）、精确版本与非 `latest` dist-tag 会被 `managed-by-package-manager` 拒绝，不碰包文件。设置页据此解释原因并隐藏本地安装/回滚。registry spec 遇到宿主探测临时失败时显示等待并重试，不回落自写。详见 [docs/UPDATE-KIT.md](docs/UPDATE-KIT.md)。

## 验收与开发

- 真机验证记录与未验证边界：[docs/ACCEPTANCE.md](docs/ACCEPTANCE.md)。
- `index.js` — Host 半：`gitgit_search`、更新来源策略、宿主路由探测、官方桥调度、自更新兜底调度与 `/_dsh/dsh-gitgit` RPC 路由。
- `lib/update-kit.js` — vendored `dsh-plugin-update-kit` v0.4.0 共享引擎（宿主路由、SemVer、tar 安全、锁与恢复、install-owner 闸门、兜底自更新）。
- `lib/self-update.js`、`lib/version.js` — gitgit 的薄适配（白名单、包名、环境变量名、owner 辅助函数）和版本身份。
- `client.js` — Client 半：入口、启动方式、侧栏/主区页面、插件配置区（来源切换、宿主只读状态、install-owner 说明）、快捷键、Go/无桥降级与 8 语言文案。
- 仓库根 `tests/dsh-plugin-self-update.mjs` 覆盖宿主路由、官方桥与来源切换、不写包文件隔离、install-owner 闸门、日志/失败、兜底引擎与打包白名单；`tests/dsh-plugin.mjs` 覆盖清单、素材、入口、Go 降级、触控/Go 布局、本地化与文档接线。

## 边界

- 入口开关、启动方式、更新来源偏好与快捷键偏好保存在本机（localStorage / update-state.json / DSH 设备快捷键存储），不随 DSH 账号跨设备同步。
- 主区页面依赖 DSH Desktop 浏览器桥。没有桥时（DSH Go、Web profile、源码预览）入口回退到本地化的主面板说明与浏览器链接，不打开原生 webview；站点还发送 `frame-ancestors 'none'`，因此也不采用 iframe 内嵌。
- 原生侧栏 tab 与全屏/分栏、宽度调整能力由 DSH 右侧栏提供；它仍是 webview 容器，Cookie 存储边界以 DSH 文档为准。
- 快捷键走 DSH 原生快捷键服务；macOS / Windows 桌面端由原生层录制和触发，Web 端可用组合受浏览器限制。
- 搜索可用性与限流由 gitgit 服务端接口决定。
- 官方更新由 DSH 插件管理器负责依赖安装、兼容检查、取消与失败恢复；插件只为宿主可管的 registry 安装调度官方桥，固定 commit Git 安装交给官方插件页。
- 兜底自更新只在包是 profile `node_modules` 下的实体目录且宿主不接管时启用；install-owner 闸门会拒绝钉死的 spec；`link:` / 本地目录安装解析到工作副本，不改写，升级请用 `git pull` 或原安装命令。
- 无论宿主更新还是兜底替换，新代码都要重启 DSH 才载入；发布新版本到 npm 是官方更新可见的前提。

## 开发

- `lib/update-kit.js` — 共享 `dsh-plugin-update-kit` v0.4.0 源文件 vendored 副本；同步前先跑上游测试。
- `lib/self-update.js`、`lib/version.js` — gitgit 白名单/环境适配/owner 导出与版本身份。
- `.github/workflows/publish-dsh-plugin.yml` — 测试、版本号提交、Trusted Publishing 与标签。
- `tests/dsh-plugin-self-update.mjs` — 宿主路由、官方桥/来源切换、不写包文件隔离、install-owner 闸门、日志/失败、兜底更新、本地化文案与打包白名单检查。

采用 [MITNC-1.0](LICENSE)（MIT + No Claude）许可：除 Anthropic, PBC 及其关联方外，任何人均可按 MIT 式条款使用。

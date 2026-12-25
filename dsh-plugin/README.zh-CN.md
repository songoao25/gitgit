# dsh-gitgit

让 [gitgit](https://gitgit.songsong.win) 在 DeepSeek Harness 里一键可达的 DSH 插件：默认在右侧栏边聊边刷，不影响正常对话；也可以主动切到主区沉浸刷。

**简体中文** | [English](README.md)

## 功能

- **会话顶栏按钮** — 会话标题栏右侧的衬线体 `gitgit` 文字按钮。
- **左侧栏底部入口** — 在左侧栏底部、设置上方显示 git 图标与 `gitgit`（可选）。
- **侧栏导航入口** — 左侧栏导航里带 git 图标的 `gitgit` 项，点开在主区沉浸打开 gitgit（可选）。
- **快捷键** — 默认 macOS 桌面端 ⌘⇧G，Windows / Linux 桌面端 Ctrl+Shift+G。插件页可直接点「修改快捷键」录制新组合或恢复默认；也可在 DSH 的快捷键设置里修改（可选）。
- **三种打开位置** — 在「插件 → gitgit」的配置区里切换：
  - **右侧栏（默认）**：在 DSH 原生右侧栏打开 gitgit（无浏览器地址栏），保留当前对话并排显示；支持拖拽调整宽度、分栏与全屏，适合开发过程中不影响对话地消磨时间。
  - **主面板**：在 DSH 主面板打开 gitgit，替换当前聊天界面，适合主动沉浸刷；点左侧栏导航的 `gitgit` 项也会直接在主面板打开。
  - **系统浏览器**：用系统默认浏览器打开 gitgit，适合另开窗口或独立浏览器环境。
- **插件设置页** — 「插件 → gitgit」统一管理四个入口开关（会话顶栏 / 左侧栏底部 / 左侧栏导航 / 快捷键）、打开位置（右侧栏 / 主面板 / 系统浏览器）、快捷键录制、网络线路（自动 / 国内通道 / 国际通道）、「打开 gitgit」和「恢复默认」。DSH 新版本把插件配置放在插件自己的页面，不往系统设置里增加入口。
- **gitgit_search 工具** — Agent 可以直接调用 gitgit 服务端的 `/api/gh` 搜索接口找仓库；搜索过滤在 gitgit 服务端完成，插件不复刻也不绕过词库。

主区与原生右侧栏加载线上 `gitgit.songsong.win`，不复制、不打包静态镜像。主区加载失败时可直接改用 `gitgit.pages.dev` 备用入口重试；侧栏启动不可用时回退到系统浏览器。

## 截图

**插件设置页——「插件 → gitgit」。** 完整设置块：打开位置、四个入口、快捷键、网络线路和恢复默认。

![gitgit 插件设置页](docs/screenshots/11-plugin-settings.png)

**插件详情页。** 整页完整截图：顶部是插件自带的 DSH 窗口图示，下面依次是设置块、包含的组件和来源信息。

![gitgit 插件详情页完整截图](docs/screenshots/12-plugin-page-full.png)

**插件自带的图示——docs/preview.png。** 开启全部入口后的 DSH 窗口实机截图，侧栏私人名称已打码。

![gitgit 插件详情图示](docs/preview.png)

**主页面。** 在 DSH 主面板打开的 gitgit 实时信息流。

![DSH 主面板里的 gitgit 信息流](docs/screenshots/10-native-sidebar-open.png)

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

1. 点会话顶栏的 gitgit、侧栏底部入口或按快捷键，默认在 DSH 原生右侧栏打开 gitgit，当前对话保持不动；拖动分隔条可调宽，面板控件可切全屏/分栏。窄窗口下 DSH 会自动采用全屏呈现。
2. 想替换聊天界面时：在配置区把启动方式切到「主区启动」，或直接点「在主区沉浸打开」；点左侧栏导航的 gitgit 项也会在主区打开。
3. 想用独立浏览器时：把启动方式切到「浏览器启动」。
4. 修改快捷键：在配置区点「修改快捷键」，按下带 Ctrl / Command / Alt 的新组合（F1–F24 可直接用），立即保存并只影响这台设备；可点「恢复默认快捷键」还原。
5. 主区加载失败时，可点「用备用入口重试」走 `gitgit.pages.dev`，或点「用浏览器打开」；网络线路也在同一配置区切换。

### Agent 工具

`gitgit_search` 接受 `query` 和可选 `limit`（1–12，默认 6）。它调用
`https://gitgit.songsong.win/api/gh` 并带 gitgit 正常的 `x-gitgit-fetch` 头，返回每条结果的
`full_name`、`url`、`stars`、`description`、`language`、`topics`、`updated_at`；没有结果时返回 0 条。

## 验收与开发

- 真机验证记录与未验证边界：[docs/ACCEPTANCE.md](docs/ACCEPTANCE.md)。
- `index.js` — Host 半：`gitgit_search`。
- `client.js` — Client 半：入口、启动方式、侧栏/主区页面、插件配置区、快捷键。
- 仓库根 `tests/dsh-plugin.mjs` 离线检查清单、本地化、图标、预览尺寸、启动模式、快捷键录制与宿主工具契约。

## 边界

- 入口开关、启动方式与快捷键偏好保存在本机（localStorage / DSH 设备快捷键存储），不随 DSH 账号跨设备同步。
- 主区页面依赖 DSH Desktop 浏览器桥；Web 环境使用默认的侧栏启动或浏览器启动。
- 原生侧栏 tab 与全屏/分栏、宽度调整能力由 DSH 右侧栏提供；它仍是 webview 容器，Cookie 存储边界以 DSH 文档为准。
- 快捷键走 DSH 原生快捷键服务；macOS / Windows 桌面端由原生层录制和触发，Web 端可用组合受浏览器限制。
- 搜索可用性与限流由 gitgit 服务端接口决定。

## 开发

- `index.js` — Host 半：`gitgit_search`。
- `client.js` — Client 半：四个入口、插件页配置块、快捷键。
- 仓库根 `tests/dsh-plugin.mjs` 有离线检查：清单、本地化、图标和搜索工具。

采用 [MITNC-1.0](LICENSE)（MIT + No Claude）许可：除 Anthropic, PBC 及其关联方外，任何人均可按 MIT 式条款使用。

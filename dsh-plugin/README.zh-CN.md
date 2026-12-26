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
  - **浏览器启动**：用系统默认浏览器打开 gitgit，适合另开窗口或独立浏览器环境。
- **插件设置页** — 「插件 → gitgit」统一管理四个入口开关、启动方式、自定义快捷键、网络线路（自动 / 国内通道 / 国际通道）、「现在打开 gitgit」「在主区沉浸打开」和「恢复默认」。DSH 新版本把插件配置放在插件自己的页面，不往系统设置里增加入口。
- **gitgit_search 工具** — Agent 可以直接调用 gitgit 服务端的 `/api/gh` 搜索接口找仓库；搜索过滤在 gitgit 服务端完成，插件不复刻也不绕过词库。
- **插件自更新** — 从 npm 正常装进 DSH profile 后，启动约 30 秒后自动检查并安装 npm 上更高的版本（手动模式只检查不安装）。只替换本插件自己的分发文件，先校验 sha512 与包身份、失败回滚；不执行 pnpm，不碰依赖树、profile 配置或聊天记录。设置页「版本与更新」可查看版本、检查更新、确认后安装、切换自动/手动更新、回滚上一版；替换完成后重启 DSH 生效。本地软链或源码目录安装不启用自更新。

主区与原生右侧栏加载线上 `gitgit.songsong.win`，不复制、不打包静态镜像。主区加载失败时可直接改用 `gitgit.pages.dev` 备用入口重试；侧栏启动不可用时回退到系统浏览器。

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

## 自动发布与自更新

- 推送到 `main` 且改动落在 `dsh-plugin/**` 时，`.github/workflows/publish-dsh-plugin.yml` 自动运行：先跑自更新测试，再确定下一个版本——`package.json` 比 npm 的 `latest` 新就直接使用，否则按补丁号自增（手动触发 `workflow_dispatch` 可选 patch / minor / major，或用 `verify_only` 只验证不发布）。随后自动提交版本号与 `client.js` 的版本常量，通过 npm Trusted Publishing（OIDC，无长期令牌）发布 `dsh-gitgit` 并打 `dsh-gitgit-v<版本>` 标签。版本提交带 `[skip ci]`，不会循环触发。
- npm 端一次性前置条件：包所有者在 npmjs.com 的 `dsh-gitgit` → Settings → Trusted Publisher 配置 GitHub Actions：仓库 `songoao25/gitgit`，工作流 `publish-dsh-plugin.yml`，环境留空，允许 `npm publish`（等价 CLI：`npm trust github dsh-gitgit --file publish-dsh-plugin.yml --repo songoao25/gitgit --allow-publish`）。
- 发布出的更高版本由自更新引擎在 DSH 启动约 30 秒后自动安装（如果打开过插件设置页，本次启动不替换；手动「检查更新」只检查，确认后才安装），重启 DSH 生效。

## 验收与开发

- 真机验证记录与未验证边界：[docs/ACCEPTANCE.md](docs/ACCEPTANCE.md)。
- `index.js` — Host 半：`gitgit_search`、自更新调度与 `/_dsh/dsh-gitgit` RPC 路由。
- `lib/self-update.js`、`lib/version.js` — 自更新引擎（版本比较、tarball 校验、备份替换与回滚）和版本身份。
- `client.js` — Client 半：入口、启动方式、侧栏/主区页面、插件配置区（含「版本与更新」）、快捷键。
- 仓库根 `tests/dsh-plugin-self-update.mjs` 覆盖自更新引擎与宿主路由；`tests/dsh-plugin.mjs` 是旧的插件清单检查。

## 边界

- 入口开关、启动方式与快捷键偏好保存在本机（localStorage / DSH 设备快捷键存储），不随 DSH 账号跨设备同步。
- 主区页面依赖 DSH Desktop 浏览器桥；Web 环境使用默认的侧栏启动或浏览器启动。
- 原生侧栏 tab 与全屏/分栏、宽度调整能力由 DSH 右侧栏提供；它仍是 webview 容器，Cookie 存储边界以 DSH 文档为准。
- 快捷键走 DSH 原生快捷键服务；macOS / Windows 桌面端由原生层录制和触发，Web 端可用组合受浏览器限制。
- 搜索可用性与限流由 gitgit 服务端接口决定。
- 自更新只在包装进 profile 的 `node_modules` 实体目录时启用；`link:` / 本地目录安装解析到工作副本，会跳过自更新，升级请用 `git pull` 或原安装命令。
- 自更新从 npm registry 读取并下载新版本，发布新版本是升级生效的前提；替换安装后需重启 DSH 才会载入新代码。

## 开发

- `lib/self-update.js`、`lib/version.js` — 自更新引擎与版本身份。
- `.github/workflows/publish-dsh-plugin.yml` — 测试、版本号提交、Trusted Publishing 与标签。
- `tests/dsh-plugin-self-update.mjs` — 自更新引擎、宿主路由与打包白名单检查。

采用 [MITNC-1.0](LICENSE)（MIT + No Claude）许可：除 Anthropic, PBC 及其关联方外，任何人均可按 MIT 式条款使用。

# dsh-gitgit

让 [gitgit](https://gitgit.songsong.win) 在 DeepSeek Harness 里一键可达的 DSH 插件。

**简体中文** | [English](README.md)

## 做了什么

- **会话顶栏按钮** — 会话标题栏右侧的衬线体 `gitgit` 文字按钮。
- **左侧栏底部入口** — 在左侧栏底部、设置上方加一行 gitgit（带 v230 git 软件图标，同 site/favicon.svg）。
- **左侧栏导航页 / 原生信息流** — 左侧栏导航里带 logo 的 `gitgit` 项在 DSH 的 main 区打开原生 gitgit：一次读取线上 `feed.json`，频道、搜索、一屏一卡、↑↓ 翻页、看简介、复制安装命令；「网页版看这个」带 `?repo=` 深链打开主站。
- **快捷键** — macOS 桌面端 ⌘⇧⌥G，Windows / Linux 桌面端 Ctrl+Shift+Alt+G；可在 DSH 的「设置 → 通用设置 → 编辑快捷键」改键。
- **插件页里的开关** — 在「插件 → gitgit 快捷入口」页的「快捷入口」区，可分别开关上述四个入口；改动立即生效，只保存在本机（localStorage），「恢复默认」一次全开。
- **打开方式跟随 DSH** — 不另做一套。DSH「通用设置 → 网页链接默认打开方式」选「应用内侧边栏」时，gitgit 在 DSH 右侧栏内置浏览器打开（可以和对话并排）；选「默认浏览器」时走系统浏览器。
- **gitgit_search 工具** — Agent 可以直接调用 gitgit 服务端的 /api/gh 搜索接口找仓库；搜索过滤在 gitgit 服务端完成，插件不复刻也不绕过词库。

原生信息流只在挂载时拉一次 `https://gitgit.songsong.win/feed.json`（`no-store` + 时间戳，20 秒超时），没有轮询、没有 timer；「刷新」重拉。其它入口仍由 DSH 内置浏览器直接加载 [gitgit.songsong.win](https://gitgit.songsong.win)。整站不复制，也不打包静态镜像。

## 安装

需要 DeepSeek Harness 0.3.0-rc.4 或兼容的 0.3.x。

在 DSH 的插件页（Plugin Manager）里添加本地插件目录 `dsh-plugin` 即可；底层是 `plugin_manager install_bundle`，target 传这个目录的绝对路径。

也可以打包：

```sh
cd dsh-plugin
npm pack                # 生成 dsh-gitgit-0.1.0.tgz
```

清单使用 DSH 官方 bundle 结构：`cordis.patch.yml` 插入 Host 行，`dsh.client` 加载 `client.js`，`locale/*.json`、`icon.svg`（v230 git squircle，直接采用 site/favicon.svg）、`docs/DETAIL*.md` 为 Plugin Manager 提供显示信息。配置在插件页 `plugins.bundle.config` 的 slot 里呈现。

## 用法

1. 顶栏/左侧栏底部的 gitgit 入口在右侧栏浏览器里打开 gitgit 主站；左侧栏导航的 gitgit 项在 main 区打开原生信息流。
2. 原生信息流：频道 chip 切频道、顶部搜索仓库/描述/话题、卡片下方「上一个 / 下一个」或键盘 ↑↓ 翻页；「看它怎么用」展开摘要，安装命令可复制。
3. 桌面端也可按 ⌘⇧⌥G（macOS）/ Ctrl+Shift+Alt+G（Windows、Linux）。
4. 在「插件 → gitgit 快捷入口」页里分别开关入口；要改打开位置，用 DSH 的「网页链接默认打开方式」设置。

Web 环境没有内置浏览器时，入口会改为在新标签页打开 gitgit。

### Agent 工具

`gitgit_search` 接受 `query` 和可选 `limit`（1–12，默认 6）。它调用
`https://gitgit.songsong.win/api/gh` 并带 gitgit 正常的 `x-gitgit-fetch` 头，返回每条结果的
`full_name`、`url`、`stars`、`description`、`language`、`topics`、`updated_at`；没有结果时返回 0 条。

## 验收截图

- [全尺寸 1280×820](docs/screenshots/01-wide-1280x820.png)
- [中等 1024×768](docs/screenshots/02-medium-1024x768.png)
- [窄屏 760×800：顶栏](docs/screenshots/03-narrow-760x800-topbar.png)
- [窄屏 760×800：侧栏抽屉](docs/screenshots/04-narrow-760x800-sidebar-drawer.png)
- [窄屏 760×800：gitgit 全屏](docs/screenshots/05-narrow-760x800-gitgit-fullscreen.png)
- [插件页里的配置区（四个入口开关）](docs/screenshots/06-plugin-config.png)
- [Plugin Manager 的 gitgit 详情页](docs/screenshots/07-plugin-detail.png)
- [窄屏 760×800 的插件配置区](docs/screenshots/08-plugin-config-760x800.png)
- [左侧栏导航页：原生 gitgit 信息流](docs/screenshots/09-sidebar-page.png)

真机验证记录见 [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md)。

## 边界

- 入口开关按浏览器/设备保存，不随 DSH 同步。打开方式则复用 DSH 自己的全局设置。
- 桌面快捷键走 DSH 的原生键盘层。
- 内置浏览器的 Cookie 存储边界以 DSH 内置浏览器文档为准。
- 搜索可用性与限流由 gitgit 服务端接口决定。

## 开发

- `index.js` — Host 半：`gitgit_search`。
- `client.js` — Client 半：四个入口、插件页配置块、快捷键。
- 仓库根 `tests/dsh-plugin.mjs` 有离线检查：清单、本地化、图标和搜索工具。

采用 [MITNC-1.0](LICENSE)（MIT + No Claude）许可：除 Anthropic, PBC 及其关联方外，任何人均可按 MIT 式条款使用。

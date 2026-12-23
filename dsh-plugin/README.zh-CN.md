# dsh-gitgit

让 [gitgit](https://gitgit.songsong.win) 在 DeepSeek Harness 里一键可达的 DSH 插件。

**简体中文** | [English](README.md)

## 做了什么

- **会话顶栏按钮** — 出现在会话标题栏右侧操作区。
- **侧栏入口** — 在左侧栏底部、设置上方加一行 gitgit。
- **快捷键** — macOS 桌面端 ⌘⇧⌥G，Windows / Linux 桌面端 Ctrl+Shift+Alt+G；可在「设置 → 快捷键」改键。
- **设置 → gitgit** — 分别开关顶栏按钮、侧栏入口、快捷键；开关只保存在本机（浏览器 localStorage），「恢复默认」可一次全开。
- **gitgit_search 工具** — Agent 可以直接调用 gitgit 服务端的 /api/gh 搜索接口找仓库；搜索过滤在 gitgit 服务端完成，插件不复刻也不绕过词库。

桌面端点入口后，gitgit 在 DSH 内置右侧栏浏览器的新标签页中打开（和 DSH 自己的应用内网页链接是同一个浏览器）；内置浏览器不可用时，退回到新浏览器标签页打开。

## 安装

需要 DeepSeek Harness 0.3.0-rc.4 或兼容的 0.3.x。

在 DSH 的 Plugin Manager 里添加本地插件目录 `dsh-plugin` 即可；底层是 `plugin_manager install_bundle`，target 传这个目录的绝对路径。

也可以打包：

```sh
cd dsh-plugin
npm pack                # 生成 dsh-gitgit-0.1.0.tgz
```

清单使用 DSH 官方 bundle 结构：`cordis.patch.yml` 插入 Host 行，`dsh.client` 加载 `client.js`，`locale/*.json`、`icon.svg`、`docs/DETAIL*.md` 为 Plugin Manager 提供显示信息。

## 用法

1. 在任意会话里点顶栏的 gitgit 按钮，或点左侧栏底部 gitgit 入口。
2. 桌面端也可按 ⌘⇧⌥G（macOS）/ Ctrl+Shift+Alt+G（Windows、Linux）。
3. gitgit 在右侧栏浏览器里打开，地址栏和工具栏沿用 DSH 内置浏览器的控件。
4. 在「设置 → gitgit」里分别开关这些入口。

插件不修改 gitgit 主站。Web 环境没有内置浏览器时，入口会改为在新标签页打开 gitgit。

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
- [设置 → gitgit](docs/screenshots/06-settings-gitgit.png)
- [Plugin Manager 里的插件详情页](docs/screenshots/07-plugin-detail.png)
- [窄屏 760×800 的设置页](docs/screenshots/08-settings-narrow-760x800.png)

真机验证记录见 [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md)。

## 边界

- 设置按浏览器/设备保存，不随 DSH 同步。
- 桌面快捷键走 DSH 的原生键盘层。
- 内置浏览器的 Cookie 存储边界以 DSH 内置浏览器文档为准。
- 搜索可用性与限流由 gitgit 服务端接口决定。

## 开发

- `index.js` — Host 半：`gitgit_search`。
- `client.js` — Client 半：三个入口、设置页、快捷键。
- 仓库根 `tests/dsh-plugin.mjs` 有离线检查：清单、本地化、图标和搜索工具。

MITNC-1.0，同 gitgit 仓库 LICENSE。

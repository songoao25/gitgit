# dsh-gitgit 验收记录

日期：2026-12-23（Asia/Singapore）
宿主：本机 DeepSeek Harness 桌面端，DSH 0.3.0-rc.4（macOS）

## 安装

- `plugin_manager install_bundle` 目标 `/Users/songsong/code/gitgit/dsh-plugin`：
  `stage=enable`，`target=dsh-gitgit`，`enabled=true`，`application=applied`。
- `list_plugins`：`include:gitgit` → `moduleName=dsh-gitgit`，`enabled=true`，`fiberPhase=active`。
- `list_bundles`：`dsh-gitgit@0.1.0`，`installed=true`，`source=link:/Users/songsong/code/gitgit/dsh-plugin`。
- 修改 client.js 后 `plugin_manager set_plugin target=include:gitgit enabled=true` → `application=applied`，设置页的开关样式与新图标即时生效。
- Agent 的 tool 列表当场出现 `gitgit_search`，并成功调用。
- `pnpm pack` 产出 `dsh-gitgit-0.1.0.tgz`（2.5 MB，20 个条目），含 client.js、index.js、cordis.patch.yml、locale、icon、docs/DETAIL*、docs/preview.svg、docs/screenshots/* 与两个 README。

## 真机界面（本机 DSH 窗口，不是 mock）

| 检查 | 结果 |
|---|---|
| 会话顶栏按钮 | 点 `打开 gitgit` 按钮 → 右侧栏内置浏览器新标签打开 `https://gitgit.songsong.win/` → 页面从 “Start swiping” 引导进入 feed（morluto/rea） |
| 左侧栏入口 | 收起右侧栏后点左侧栏底部 `gitgit` → 右侧栏再次打开 gitgit |
| 设置 → gitgit | 有三个 switch（会话顶栏按钮 / 侧栏入口 / 快捷键）、打开方式与 Agent 工具说明、`现在打开 gitgit`、`恢复默认` |
| 顶栏开关 | 设为 0 → 关闭设置后真实页面里 `打开 gitgit` 按钮消失；设回 1 → 两个入口（顶栏 + 侧栏）都回来 |
| 快捷键 | DSH「设置 → 通用设置 → 快捷键」列出 `打开 gitgit`：⌥⇧⌘G（macOS；Windows/Linux 默认 Ctrl+Shift+Alt+G）。**原生键盘端到端触发未验证**：cua 的系统输入审批超时，桌面端 configurable shortcut 只走原生键盘通道。注册、标签、默认键位已确认。 |
| 多尺寸 | 1280×820、1024×768、760×800 三个窗口尺寸。顶栏标签按顶栏容器宽度（`@container (max-width: 520px)`）收起：1280 开右栏后只留 16px 图标（aria-label/title 保留），1024 同理；760 无右栏、空间够时仍显示 gitgit 文字标签。760 左栏变抽屉、右侧浏览器自动全屏；760 设置页也可用（截图 08）。 |

## 性能取舍

- 插件常驻只注册 slot 组件：不预加载网页、不轮询、不设置定时器、不复制 feed。`grep -n 'setInterval\|setTimeout' client.js` 为 0。
- 运行时代码 `client.js + index.js`：25,593 B，gzip 7,839 B；主站运行时三件（`app.js` 427,683 B + `styles.css` 249,623 B + `feed.json` 683,109 B）= 1,360,415 B，约为前者的 174 倍。
- 点入口才让 DSH 内置浏览器加载线上 gitgit；每次打开走的都是主站最新版本，主站部署或每小时 feed 更新后这里即时可见，插件不用重新发版。
- 以上是结构取舍与静态体积对比，不是微基准，也没有声称毫秒级加速。

## gitgit_search

- 同一个 DSH 会话里直接调用：`{"query":"自托管 笔记","limit":2}` → 2 条结果，字段完整（full_name/url/stars/description/language/topics/updated_at）。
- 服务端搜索脱敏验证：敏感词查询返回 `count=0`；普通词查询仍返回结果。
- 请求只走 `https://gitgit.songsong.win/api/gh`，带 `x-gitgit-fetch: 1`；不直连 api.github.com，不在插件里复制敏感词库。

## 截图

- [全尺寸 1280×820：右侧栏里的 gitgit feed](screenshots/01-wide-1280x820.png)
- [中等 1024×768：三列与顶栏图标](screenshots/02-medium-1024x768.png)
- [窄屏 760×800：顶栏只留图标](screenshots/03-narrow-760x800-topbar.png)
- [窄屏 760×800：左栏抽屉中的 gitgit 入口](screenshots/04-narrow-760x800-sidebar-drawer.png)
- [窄屏 760×800：gitgit 自动全屏](screenshots/05-narrow-760x800-gitgit-fullscreen.png)
- [设置 → gitgit 开关页](screenshots/06-settings-gitgit.png)
- [Plugin Manager 的 dsh-gitgit 详情页：图标、中文标题/描述、详情图](screenshots/07-plugin-detail.png)
- [窄屏 760×800 的 gitgit 设置页](screenshots/08-settings-narrow-760x800.png)

## 主站不回退

本轮未改 `site/app.js`、`site/styles.css`、`site/index.html`、`site/_headers` 或 Pages Functions；
只改了仓库根 README 的入口说明，并新增 `dsh-plugin/`、`tests/dsh-plugin.mjs` 与 push_repo 的 FILES 登记。
搜索政治脱敏、分享语言/二维码、侧栏几何、资讯半屏的现有实现原样保留。

# dsh-gitgit 验收记录

## 2026-12-23 v252-align（当前口径，覆盖下方 v230 历史记录）

- **主界面就是线上同一份 gitgit 网页**：`main` 用 DSH desktop bridge 的官方 `<webview>`（`bridge.acquire("dsh-gitgit:main")`），加载 `https://gitgit.songsong.win/?ggnet=<auto|cn|global>&gglang=<zh|en>`；交互、登录态、字号与四角都由同一份 site 代码负责，不再自造 feed/XHR。
- **入口默认**：只默认开启「会话顶栏 gitgit」与「侧栏顶部 gitgit 导航页」；侧栏底部与快捷键默认关闭（`PREFS_KEY` v2），需在 gitgit 插件页手动开启。
- **打开方式**：默认在 DSH main 里开（`layout.selectPanel("gitgit")`）；「网页版打开」开关默认关，只有手动开后入口才跟 DSH linkOpening 去侧栏浏览器/默认浏览器。
- **网络线路**：gitgit 插件页三选一：自动（默认）/ 国内通道 / 国际通道；随 URL `?ggnet=` 传入 site（不是独立国内托管域名）。
- **安全区**：侧栏收起（host.left<96）才留 56px 顶安全区；侧栏打开为 0。ResizeObserver 跟随开合；透明底，浅色主题不再有黑带。
- **错误态/备用入口**：加载失败面板提供「用备用入口重试」→ `https://gitgit.pages.dev/?ggnet=…&gglang=…` 与「打开网页版」；`did-finish-load` 才清 problem，`did-stop-loading` 只关 loading。
- **圆角/guide**：`.gg-webfeed` 与 webview 均 16px 圆角；site 的首访引导单点任意处关闭，无 Start/Skip 二选一。
- **多尺寸截图（本轮真宿主）**：`docs/v252-align/1280x820-sidebar-open.png`、`1024x768-sidebar-open.png`、`760x800-sidebar-collapsed.png`（已裁掉个人工作区名）。
- **验证**：`tests/dsh-plugin.mjs`、`tests/guards.mjs`、`tests/server-behavior.mjs`、`tests/feed-logic.mjs` 全过；旧四入口/自造 feed 的段落不适用于当前版本。

> 以下为 v230 历史验收记录，部分 UI 已被 v243/v252 替换。

## 历史：v230（2026-12-23）

日期：2026-12-23（Asia/Singapore）
宿主：本机 DeepSeek Harness 桌面端，DSH 0.3.0-rc.4（macOS）
本轮：把左侧栏导航页从“快捷主页”换成 DSH main 区里的原生 gitgit 信息流；重排插件页配置区；修掉侧栏 gitgit 字的下伸部被裁。

## 安装

- `plugin_manager install_bundle` 目标 `/Users/songsong/code/gitgit/dsh-plugin`：`stage=enable`，`target=dsh-gitgit`，`enabled=true`，`application=applied`。
- `list_plugins`：`include:gitgit` → `moduleName=dsh-gitgit`，`enabled=true`，`fiberPhase=active`。
- `list_bundles`：`dsh-gitgit@0.1.0`，`installed=true`，`source=link:/Users/songsong/code/gitgit/dsh-plugin`。
- 修改 client.js / locale 后 `plugin_manager set_plugin target=include:gitgit enabled=true` → `application=applied`（HMR）。开发期多次 HMR 里，DSH 的侧栏面板偶尔会切到「更多」菜单、需要点一次“将gitgit固定到侧边栏”；固定后正常。
- `pnpm pack` 产出 `dsh-gitgit-0.1.0.tgz`（22 个条目，约 2.05 MB），含 client.js、index.js、cordis.patch.yml、locale、icon、docs/DETAIL*、docs/preview.svg、docs/screenshots/* 与两个 README。

## 插件页配置（不在设置页）

- 入口：左侧栏「插件」→ 已安装的 `gitgit 快捷入口` → 详情页。详情页内由 `plugins.bundle.config`（key 为包名 `dsh-gitgit`）渲染「快捷入口」配置区；`settings.section` 与 `settings.section.icon` 已删掉，DSH 设置页不出现 gitgit 项。
- 配置区本轮重排：居中 `max-width:920px`，宽屏两栏（左侧 4 个开关；右侧“打开方式 / 给 Agent 的直接调用”），窄于 640px 容器或 1100px 视口变单栏。1280×820 两栏并排；760×800 单栏、4 个开关与说明都看得到（08）。
- 四个独立开关：会话顶栏按钮 / 侧栏底部入口 / 侧栏导航页 / 快捷键，另有打开方式说明（跟随 DSH）、Agent 工具说明、`现在打开 gitgit`、`恢复默认`。
- 「侧栏导航页」开关：关 → 左侧栏导航的 gitgit 行消失；开 → 回来（`sidebar.panellist` 注册/注销实时生效）。顶栏、侧栏底部、快捷键也各自走同一个 localStorage 状态（`dsh-gitgit.prefs.v1`），「恢复默认」后四个 `AXSwitch` 均回到 `1`。
- 开关只写本机 localStorage，立即生效。

## 入口

| 入口 | 结果 |
|---|---|
| 会话顶栏 | 衬线 800 的 `gitgit` 文字按钮（无蓝底）；点它按 `linkOpening` 在右侧栏内置浏览器或默认浏览器打开 `https://gitgit.songsong.win/` |
| 左侧栏底部 | 在设置上方显示 git 图标 + gitgit；点它也打开 gitgit（同 `linkOpening`） |
| 左侧栏导航页 | 左栏导航的 gitgit 行（v230 git 图标）→ DSH `main` 区的原生 gitgit 信息流（见下） |
| 快捷键 | 已注册：DSH「设置 → 通用设置 → 编辑快捷键」列出 `打开 gitgit`：⌥⇧⌘G（Windows/Linux 默认 Ctrl+Shift+Alt+G）。**原生键盘端到端触发未验证**（cua 系统输入审批超时）。 |

## 原生 gitgit 信息流（本轮重点）

- 位置：`client.js` 的 `GitgitHome` 注册在 `main` slot（`sidebar.panellist` id=`gitgit`），不是 iframe，也不加载 `site/app.js` 的样式。
- 数据：挂载后一次 `XMLHttpRequest` GET `https://gitgit.songsong.win/feed.json?t=<now>`，`timeout=20000`；没有轮询、没有 `setInterval/setTimeout`。`ggFeedCache` 只存内存，供同一页面生命周期反复切换；顶部「刷新」会重拉。
- feed 真值（2026-12-23 11:22，420 条）：默认「热门」1 / 420 显示 `morluto/rea`（50.8 万星，TypeScript，2026-12-23）；切「AI」为 1 / 231；点「下一个」→ `garrytan/gstack`、2 / 231；搜索 `rust` → 85 个结果。
- 交互实测（rAF 之外的 AX 树）：频道按钮 `aria-pressed` 切换；搜索框用 AX setValue 输入/清空后列表变；Tab 移出输入框后 `ArrowDown` 把 1 / 231 切到 2 / 231；卡片有上一个/下一个按钮、页脚 `↑ ↓ 切换` 提示。
- 卡片内容：avatar/owner/name、描述、hook、话题（点击回到搜索）、星标 / Fork / 语言 / 最近更新四项、可展开的 `看它怎么用`、安装命令与复制、`网页版看这个`（带 `?repo=<full_name>` 深链）和 `打开 GitHub`。
- 状态：首次 `正在加载 gitgit 热榜…` 转圈；网络失败显示 `没能加载 gitgit 热榜` + 错误详情 + `再试一次`（开发期连接超时时实际看到过这个状态，重试后恢复）；搜索无结果与空频道各有空状态。`aria-busy`、`role=status`、`aria-live`、按钮 aria-label 就位。
- 响应式：1280×820 与 1024×768 的 4 列统计；760×800 折成 2 列，顶部让出 70px 的内边距避开 DSH 的浮动侧栏/新会话按钮（修复前确曾重叠，`native-760.png` 为修复前）；<=600px 为 56px 顶部内边距。`prefers-reduced-motion` 下关掉过渡/缩放并把 spinner 放慢。
- 视觉要点：`gitgit` 用 serif 800；卡片圆角 18、背景 `--dsw-alias-bg-layer-1`；焦点环用 `--dsw-focus-ring-color`；只用 DSH 主题 token，不写死明暗颜色。

## 打开方式跟随 DSH 的 linkOpening

- 不另做设置。`wakeGitgit(url)` 订阅 DSH ui-chat 的 `configForms.get('ui-chat')` 快照，读 `linkOpening`：`sidebar` → `sidebarRight.openTab('browser', { params: { url: target } })`；`new-tab` → `window.open(target, '_blank', 'noopener,noreferrer')`；传了深链则用传进来的 URL，未传用 `SITE_URL`。
- 端到端验证（本轮功能未改）：把 `ui-chat.linkOpening` 临时设 `new-tab` → 点顶栏 gitgit → 前台变成 Firefox Developer Edition；恢复 `sidebar` → 点顶栏 → 右侧栏新增 gitgit 浏览器标签。当前已恢复默认（无 linkOpening 字段 = sidebar）。
- 未走完：DSH 通用设置里打开方式下拉的菜单项不在 AX 树，坐标点击/方向键没选成功；用同一个配置字段切换验证了两种行为。

## v230 图标与侧栏裁字修复

- `dsh-plugin/icon.svg` 直接采用 `site/favicon.svg` 的 git squircle（补 `width=36 height=36`；`viewBox 0 0 512 512`、clipPath、`<text>` 与源一致，没有另画）。
- DSH 侧栏两个 gitgit 入口用同一个 20px git 图标（clipPath）；顶栏/主页文字用纯衬线 800 的 `gitgit`。
- 用户看到的“gitgit 的 g 下伸部被裁”：根因是 `.gg-side` 的 `line-height:1` 被 label 继承 + `.gg-side-label{overflow:hidden}` 把 New York 800 的降部裁掉。已改：`.gg-brand` line-height 1.25；`.gg-side-label` line-height 1.3、`padding:1px 0 2px`；`.gg-home-brand` line-height 1.25。新截图里的侧栏 gitgit 字完整。
- `docs/preview.svg` 同步为 v230（git 图标 + gitgit 衬线字 + 侧栏导航入口示意，640×300）。

## 多尺寸

| 尺寸 | 结果 |
|---|---|
| 1280×820 | 原生信息流、频道/搜索/卡片/分页一屏可见；侧栏全局面板展开时 gitgit 入口和右侧 g 下伸部都正常。 |
| 1024×768 | 侧栏 + 原生信息流无横向溢出；统计仍为 4 列；频道条可横向滚动。 |
| 760×800 | 侧栏变抽屉；原生信息流 760 全宽，统计 2 列，顶部 70px 让位给 DSH 浮动按钮；点顶栏 gitgit 后右侧浏览器自动全屏；插件配置单栏（08）。 |
| 760 配置页 | 四个开关与说明框不溢出。 |

## 性能与实时性

- 插件常驻只注册 slot 组件；不预加载网页、不轮询、不设 timer。`grep -n 'setInterval\|setTimeout' client.js` 为 0。
- 运行时 `client.js + index.js`：58,942 B，gzip 16,004 B。主站运行时三件（`app.js` 444,038 B + `styles.css` 265,893 B + `feed.json` 687,578 B）= 1,397,509 B（gzip 406,218 B），约 23.7× raw / 25.4× gzip。这是静态体积对比，不是基准计时。
- 原生页每一屏只渲染一张仓库卡（不是 420 张），频道/搜索在 `useMemo` 里过滤；本机 Node 测 `feed.json` JSON.parse 4.0 ms，AI 频道过滤 0.12 ms，`rust` 搜索 3.4 ms。最大单项成本是 687,578 B 的 feed 下载本身。
- 原生页只读线上 `feed.json`（`no-store` + 时间戳）；主站部署或每小时 feed 更新后，原生页点「刷新」即可得到新数据，网页版入口本来就是加载线上站。不需要插件发版。
- `linkOpening` 读的是 DSH 实时 config form 快照，不需要重载插件。

## gitgit_search

- 同一个 DSH 会话里直接调用：`{"query":"自托管 笔记","limit":2}` → 2 条结果，字段完整（full_name/url/stars/description/language/topics/updated_at）。
- 服务端搜索脱敏验证：敏感词查询返回 `count=0`；普通词查询仍返回结果。
- 请求只走 `https://gitgit.songsong.win/api/gh`，带 `x-gitgit-fetch: 1`；不直连 api.github.com，不在插件里复制敏感词库。

## 截图（均为本机 DSH 窗口实拍，非 mock，本轮全部重拍）

- [全尺寸 1280×820：原生 gitgit 信息流（热门）](screenshots/01-wide-1280x820.png)
- [中等 1024×768](screenshots/02-medium-1024x768.png)
- [窄屏 760×800：对话顶栏（含 gitgit 按钮）](screenshots/03-narrow-760x800-topbar.png)
- [窄屏 760×800：侧栏抽屉（滚动到顶部可见 gitgit 导航行）](screenshots/04-narrow-760x800-sidebar-drawer.png)
- [窄屏 760×800：右侧浏览器全屏的 gitgit 主站](screenshots/05-narrow-760x800-gitgit-fullscreen.png)
- [插件页里的配置区：新版居中的两栏 + 四个入口开关](screenshots/06-plugin-config.png)
- [Plugin Manager 的 gitgit 详情页（v230 git logo / 更新后的描述）](screenshots/07-plugin-detail.png)
- [窄屏 760×800 的配置区：单栏四个开关](screenshots/08-plugin-config-760x800.png)
- [左侧栏导航页：原生 gitgit 信息流（AI 频道 1 / 231）](screenshots/09-sidebar-page.png)

## 未验证 / 边界

- 快捷键的**实际按键**触发未验证：cua 的系统输入审批超时，桌面端 shortcut 只走原生键盘通道。注册、标签、默认键位已确认。
- DSH 通用设置里打开方式下拉的鼠标选择未走通（菜单不在 AX 树）；通过同一 `linkOpening` 字段切换验证了两种行为。
- 卡片上「网页版看这个」的 `?repo=` 深链：主站 `site/app.js` 支持该参数是代码级确认，本轮没有再走完“点了以后详情落地”的肉眼验证；`打开 GitHub`、复制安装命令、展开 `看它怎么用` 的 UI 路径未逐项点。
- 760px 以下未验证（DSH 桌面窗口在本机没有再缩到 600px 以下）；`prefers-reduced-motion` 仅 CSS 静态检查，没有真的开系统减弱动效再截图。
- 未做干净账户首次安装的完整复测；安装结果来自本机现 profile。
- 偏好只在本机 localStorage，不跨设备同步（打开方式本身是 DSH 的全局设置）。

## 主站不回退

- 本轮没有改 `site/app.js`、`site/styles.css`、`site/index.html`、`site/_headers` 或 Pages Functions。
- 只改 `dsh-plugin/`、根 README 的插件说明、`tests/dsh-plugin.mjs` 的契约测试和截图；搜索脱敏、分享语言/二维码、侧栏几何、资讯半屏等主站实现原样保留。

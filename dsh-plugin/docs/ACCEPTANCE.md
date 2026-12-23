# dsh-gitgit 验收记录

日期：2026-12-23（Asia/Singapore）
宿主：本机 DeepSeek Harness 桌面端，DSH 0.3.0-rc.4（macOS）

## 安装

- `plugin_manager install_bundle` 目标 `/Users/songsong/code/gitgit/dsh-plugin`：
  `stage=enable`，`target=dsh-gitgit`，`enabled=true`，`application=applied`。
- `list_plugins`：`include:gitgit` → `moduleName=dsh-gitgit`，`enabled=true`，`fiberPhase=active`。
- `list_bundles`：`dsh-gitgit@0.1.0`，`installed=true`，`source=link:/Users/songsong/code/gitgit/dsh-plugin`。
- 修改 client.js / locale 后 `plugin_manager set_plugin target=include:gitgit enabled=true` → `application=applied`，界面即时生效（HMR）。
- Agent 的 tool 列表当场出现 `gitgit_search`，并成功调用。
- `pnpm pack` 产出 `dsh-gitgit-0.1.0.tgz`（2.9 MB，22 个条目），含 client.js、index.js、cordis.patch.yml、locale、icon、docs/DETAIL*、docs/preview.svg、docs/screenshots/*（含 06/08/09 新截图）与两个 README。

## 插件页配置（不在设置页）

- 入口：左侧栏「插件」→ 已安装的 `gitgit 快捷入口` → 详情页。详情页内由 `plugins.bundle.config`（key 为包名 `dsh-gitgit`）渲染「快捷入口」配置区；`settings.section` 与 `settings.section.icon` 已删掉，DSH 设置页不再出现 gitgit 项。
- 四个独立开关：会话顶栏按钮 / 侧栏底部入口 / 侧栏导航页 / 快捷键。另有打开方式说明（跟随 DSH）、Agent 工具说明、`现在打开 gitgit`、`恢复默认`。
- 「侧栏导航页」原本没有开关，已补上：关 → 左栏导航的 gitgit 行与 `带新 logo` 行消失；开 → 回来（`sidebar.panellist` 注册/注销实时生效）。
- 「会话顶栏按钮」关 → 顶栏 `打开 gitgit` 按钮消失（`打开 gitgit` 的 AXButton 从 2 个变 1 个）；开 → 回来。侧栏底部入口、快捷键也各自走同一个 localStorage 状态（在迁到插件页前已实测开关）；「恢复默认」后四个开关均回到 `1`。
- 开关只写本机 localStorage（`dsh-gitgit.prefs.v1`），立即生效。

## 入口

| 入口 | 结果 |
|---|---|
| 会话顶栏 | 衬线 800 的 `gitgit` 文字按钮（无蓝底）；点它能在右侧栏内置浏览器新标签打开 `https://gitgit.songsong.win/` |
| 左侧栏底部 | 在设置上方显示 logo + gitgit；点它也打开右侧栏 |
| 左侧栏导航页 | 左栏顶部导航的 gitgit 行（带 v226 全字 logo）→ `main` 里的快捷主页：实时读取主站版本（实测 v220→v231）、有“在右侧浏览器打开 gitgit”“在新标签页打开” |
| 快捷键 | 已注册：DSH「设置 → 通用设置 → 编辑快捷键」列出 `打开 gitgit`：⌥⇧⌘G（Windows/Linux 默认 Ctrl+Shift+Alt+G）。**原生键盘端到端触发未验证**（cua 系统输入审批超时）。 |

## 打开方式跟随 DSH 的 linkOpening

- 不另做一套设置。`client.js` 订阅 DSH ui-chat 的 `configForms.get('ui-chat')` 快照，读 `linkOpening`：`sidebar` → `sidebarRight.openTab('browser', { params: { url } })`；`new-tab` → `window.open(url, '_blank', 'noopener,noreferrer')`。与 DSH 自己的聊天链接路径相同。
- 「当前：应用内侧边栏」在配置区显示，跟随全局设置值。
- 端到端验证：把 `ui-chat` 的 `linkOpening` 临时设为 `new-tab` → 点 DSH 顶栏 gitgit → 前台应用变成 Firefox Developer Edition（系统默认浏览器），DSH 窗口退出前台；`window.open(...noopener)` 按规范返回 null，已修掉之前把它误报成失败的 alert。把 `linkOpening` 恢复为 `sidebar` 后，再点顶栏 → 右侧栏内新增 gitgit 浏览器标签，DSH 保持前台。当前设置已恢复为默认值（无 linkOpening 字段 = sidebar）。
- 未走完：DSH 通用设置里那个下拉菜单的菜单项没有进入 AX 树，坐标点击/方向键尝试没有成功（这是 cua 与宿主菜单的限制）。本次最终确认靠的是同一个 `linkOpening` 配置字段，不是手动点下拉。
- 无内置浏览器时仍然回退到新的浏览器标签；`openTab` 抛错也回退。

## v226 图标

- 来源 `site/favicon.svg`（v226 定版：蓝紫渐变底 + 白衬线全字 gitgit，800，字体栈 ui-serif / New York / Georgia / Songti SC / serif）。
- `dsh-plugin/icon.svg`：36×36，同样的蓝紫渐变 + 全字 gitgit。为了满足 DSH 图标“字体不能被替换”的要求，用系统 New York 可变字体的 wght=800 把全字转成了 path（不是 `<text>`；无 `script/image/foreignObject`）。
- 左侧栏入口/导航页 logo 用同一个全字 tile；顶栏、主页 eyebrow、设置文案用纯衬线 800 的 gitgit 文字（无蓝底）。单 g 与三节点旧标已清除。
- `docs/preview.svg` 也换成新全字 logo、新侧栏导航入口示意的 640×300 图。

## 多尺寸

| 尺寸 | 结果 |
|---|---|
| 1280×820 | 顶栏（含 gitgit 文字）正常，右侧栏内置浏览器显示 gitgit feed。 |
| 1024×768 | 三列都放得下，无横向溢出。 |
| 760×800 | 顶栏文字可见；左侧栏变抽屉（可滚动到导航区见 gitgit 行），右侧浏览器自动全屏；插件页配置区（08）正常折行。顶栏按钮在 <520px 容器时字号降为 12 而不是隐藏。 |
| 760 配置页 | 四个开关与说明框不溢出。 |

## 性能与实时性

- 插件常驻只注册 slot 组件：不预加载网页、不轮询、不设 timer、不复制 feed。`grep -n 'setInterval\|setTimeout' client.js` 为 0。
- 运行时 `client.js + index.js`：39,071 B，gzip 11,724 B。主站运行时三件（`app.js` 438,613 B + `styles.css` 260,338 B + `feed.json` 683,109 B）= 1,382,060 B，约为 118×（gzip 对比）。这是结构和静态体积对比，不是基准计时。
- 打开入口时由 DSH 内置浏览器加载线上站：快捷主页每次挂载 `fetch(SITE_URL)` 读 HTML 里 `styles.css?v=` 得到当前版本（实测 220→231），所以 Muse 推 GitHub、部署或每小时 feed 更新后刷新即可见；插件不需重新发版。
- `linkOpening` 读取的是 DSH 实时 config form 快照，不需要重载插件。

## gitgit_search

- 同一个 DSH 会话里直接调用：`{"query":"自托管 笔记","limit":2}` → 2 条结果，字段完整（full_name/url/stars/description/language/topics/updated_at）。
- 服务端搜索脱敏验证：敏感词查询返回 `count=0`；普通词查询仍返回结果。
- 请求只走 `https://gitgit.songsong.win/api/gh`，带 `x-gitgit-fetch: 1`；不直连 api.github.com，不在插件里复制敏感词库。

## 截图（均为本机 DSH 窗口实拍，非 mock）

- [全尺寸 1280×820](screenshots/01-wide-1280x820.png)
- [中等 1024×768](screenshots/02-medium-1024x768.png)
- [窄屏 760×800：顶栏](screenshots/03-narrow-760x800-topbar.png)
- [窄屏 760×800：侧栏抽屉（滚动到顶部可见 gitgit 导航行）](screenshots/04-narrow-760x800-sidebar-drawer.png)
- [窄屏 760×800：gitgit 自动全屏](screenshots/05-narrow-760x800-gitgit-fullscreen.png)
- [插件页里的配置区（四个入口开关）](screenshots/06-plugin-config.png)
- [Plugin Manager 的 gitgit 详情页（v226 logo / 新描述 / 新 preview）](screenshots/07-plugin-detail.png)
- [窄屏 760×800 的配置区](screenshots/08-plugin-config-760x800.png)
- [左侧栏导航页：gitgit 快捷主页（实时版本）](screenshots/09-sidebar-page.png)

## 未验证 / 边界

- 快捷键的**实际按键**触发未验证：cua 的系统输入审批超时，桌面端 configurable shortcut 只走原生键盘通道。注册、标签、默认键位已确认。
- DSH 通用设置里打开方式下拉的鼠标选择未走通（菜单不在 AX 树）；通过同一 `linkOpening` 字段切换验证了两种行为。
- 未做干净账户首次安装的完整复测；安装结果来自本机现 profile。
- 偏好只在本机 localStorage，不跨设备同步（打开方式本身是 DSH 的全局设置）。

## 主站不回退

- 本轮把 Muse 的最新 main rebase 进来（含 v225/v226 新 logo、主站改动）；本分支没有改 `site/app.js`、`site/styles.css`、`site/index.html`、`site/_headers` 或 Pages Functions。
- 只改 `dsh-plugin/`、根 README 的插件说明、`tests/dsh-plugin.mjs` 与 `push_repo.py` 的 FILES 登记。搜索政治脱敏、分享语言/二维码、侧栏几何、资讯半屏等主站实现原样保留，测试套件通过。

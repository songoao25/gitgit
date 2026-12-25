# dsh-gitgit 验收记录

日期：2026-12-24（Asia/Singapore）
宿主：DeepSeek Harness 0.3.0-rc.5 桌面版（macOS，本机 desktop profile）
包版本：dsh-gitgit 0.2.0（上一版 0.1.0）

## 本轮结论

- **系统「设置」不加入口。** 已按维护者指示删掉 `settings.section` / `settings.section.icon` 和对应文案；插件配置只在「插件 → gitgit」。本机打开系统设置核对，导航只有「账号与余额 / 通用设置 / 模型 / Agent 预设」。
- **配置进页停在第一屏。** DSH 插件页在列表和详情间复用滚动容器。插件配置组件挂载时把最近的滚动祖先 `scrollTop` 置 0；本机从列表重新进入 gitgit，实拍确认停在标题与图示所在的第一屏，不再落到底部。
- **产品逻辑改为侧栏优先。**
  - **侧栏启动（默认）：** 不替换对话，在 DSH 原生右侧栏 tab 打开 gitgit（不是带地址栏的浏览器 tab）；宽度拖拽、分栏、全屏由 DSH 右侧栏原生能力提供，窄窗自动全屏。DSH Web 无桌面桥时仍回退到内置浏览器 tab。
  - **主区启动：** 主动替换聊天界面；配置页有「在主区沉浸打开」，左侧导航的 gitgit 项也直接进入主区。
  - **浏览器启动：** 用系统默认浏览器打开；不再依赖 DSH 的「网页链接默认打开方式」。
- **入口开关：** 顶栏、侧栏底部、侧栏导航、快捷键四个开关。已在真实配置页把四项全部打开并实拍；实机截图显示顶栏 gitgit、左侧导航 gitgit、侧栏底部 gitgit 同时出现。默认值：顶栏开、侧栏导航开、底栏关、快捷键关（旧本地偏好按 v3 迁移）。
- **快捷键：** 默认从四键改为三键 `Mod+Shift+G`（macOS 的 ⌘/Shift/G，Windows/Linux 为 Ctrl+Shift+G）。配置页新增「修改快捷键」录制按钮和「恢复默认快捷键」，经 DSH `ctx.shortcuts` 原生命令目录、`describeBinding` 冲突检查和 `edit(revision)` 保存；只写当前设备，旧的自定义不会被插件重置。
- **设置页信息布局：** 启动方式改成三选一，当前方式文案随选择实时更新；real 配置页显示「侧栏启动」选中、四个开关全开、当前快捷键三个键帽。所有文案已同步到包元数据与 README。
- **详情图示重做：** 用维护者提供的原图裁出 DSH 窗口，等比例缩放并居中放到 960×468 透明画布，加两层柔和自然阴影（不再硬贴）。侧栏私人项目/会话名只对文字做马赛克，图标、gitgit 入口、时间、账号与主对话内容不动。文件为 `docs/preview.png`，旧 `preview.svg` 已移除；DETAIL 中英文改为引用 PNG。实机详情页已显示新构图。
- **安全区：** 侧栏展开时不再有顶部留白；收起侧栏时通过页面自己的 `--safe-top` token 下移内容、背景铺满，只有 webview 不支持 `insertCSS` 才退回 56px padding。

## 本机验证

- `tests/dsh-plugin.mjs` 全部通过：清单/打包白名单、bundle patch、本地化、预览 PNG 尺寸、系统设置零注册、偏好迁移、三种启动模式、侧栏/主区/浏览器打开函数、快捷键默认三键与录制/重置 API、第一屏滚动重置、安全区 token 注入、Host 搜索工具。
- `node --check dsh-plugin/client.js`、`node --check dsh-plugin/index.js` 通过。
- 真实 DSH 0.3.0-rc.5 配置页：新三选一启动方式、四项开关全开、快捷键当前键帽「⇧ ⌘ G」与「修改快捷键」按钮、当前状态「DSH 原生右侧栏（与对话并排，可调宽 / 全屏）」均出现。
- **DSH 原生右侧栏实景：** 刷新客户端加载新注册的 `gitgit` tab type 后，从会话顶栏点击 gitgit，右侧出现 DSH 原生 tab（标题 `gitgit`、关闭/新标签/分栏/全屏控件），正文是插件自己的 webview；没有浏览器地址栏/后退/前进/刷新工具栏。已存私有实拍证据 `dsh-native-sidebar-tab.png`，并通过无障碍树确认。原生主区与原生侧栏 tab 都复用 `GitgitHome`，因此调用同一个 `bridge.acquire('dsh-gitgit:main')` 分区：同一次 DSH 进程内两处共享登录态，关闭再开 tab/切换主区不再各自登录。跨 DSH 重启仍会被宿主的进程内分区清空，持久化仍需 Issue #18 的站点 handoff 契约。
- 重新从插件列表点进 gitgit，第一屏正常显示标题、说明与新图示。
- 系统设置是无 gitgit 项；插件 active。
- npm pack 与 tarball 内文件列表检查通过（只带当前文档/预览与原生启动实机图，不带仓库里的旧版历史截图）。

## 未验证 / 阻塞

- **旧「现在打开 gitgit」在插件详情页的限制仍在：** 该页没有挂载会话右侧栏，点击会回退外部浏览器；从会话顶栏/左侧入口在活跃会话里才能打开原生侧栏。
- **快捷键录制：** 默认键帽和录制按钮 UI 已实测出现，键位设置 API 调用静态检查通过；未在本轮用真实按键走完「点修改 → 按新组合 → 保存 → 触发」全链路。
- **收起侧栏后的安全区实景：** 展开态无白带已实测；收起态 token 注入未留下干净截图。
- **主区替换聊天：** 旧原生布局版本实测过主区页面加载；新「主区启动」模式在最后代码下未重新点验。
- **npm registry 发布：** `npm whoami` 返回 E401，实际 `npm publish --access public` 返回 E404（registry 拒绝写入）；0.2.0 尚未发布，凭据需在本机刷新后由授权人确认。全新 profile 的 CLI 安装也因本机 Homebrew Node 缺 libsimdjson 未跑通（包内容本身已在干净目录解包通过）。
- 旧版 01–09 截图仅作仓库历史保留，不随 npm 包发布；README 未再引用它们。

## 相关文件

- `docs/DETAIL.md`、`docs/DETAIL.zh.md` → `docs/preview.png`
- `docs/screenshots/10-native-sidebar-open.png`（旧原生主区展开侧栏证据，仅作布局参考）
- `README.md`、`README.zh-CN.md`、`locale/en.json`、`locale/zh.json` 已同步侧栏优先、主区/浏览器模式与自定义快捷键。

## 2026-12-25 README 截图（插件 0.2.1 / 网页 v349）

- 新增 `docs/screenshots/11-plugin-settings.png`（1280×980）：「插件 → gitgit」设置页完整截图，覆盖「打开位置」「入口」四个开关与快捷键录制、「网络线路」以及恢复默认和版本行。窗口为 1280×820，由四帧滚动截图按重叠行对齐拼接，接缝做 12 行过渡。
- 新增 `docs/screenshots/12-plugin-page-full.png`（1280×2448）：插件详情页整页截图（标题与插件自带的 `docs/preview.png` 图示 → 设置块 → 包含的组件 → 来源信息），「代码来源」本地路径已马赛克。
- 中英文 README 新增「Screenshots / 截图」小节，引用上面两张图、`docs/preview.png` 与 `docs/screenshots/10-native-sidebar-open.png`；`package.json` 的 `files` 加入两张新图。清理历史时 `10-native-sidebar-open.png` 被 `.gitignore` 的 `screenshots/` 漏在仓库外（`files` 列了但文件未跟踪），本次一并补入。
- 实机环境：DSH 0.3.0-rc.5 桌面版（macOS），插件 0.2.1，深色中文界面。截图时本机偏好：四个入口全开、打开位置「右侧栏」、网络「自动」、当前快捷键 ⇧⌘G。
- 截图是滚动拼接的整页效果，不是浏览器原生整页导出；只改了 README、验收记录与 `package.json` 的打包文件列表，未改运行时逻辑。

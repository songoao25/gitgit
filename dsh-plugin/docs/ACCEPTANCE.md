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

## 2026-12-26 自更新接入（dsh-gitgit 0.2.1 工作副本）

- 机制沿用 dsh-bottom-info-bar：`lib/self-update.js`（检查/安装分开、只升不降、sha512 与包身份校验、白名单路径、备份替换与回滚、运行中版本与磁盘版本分离）、`lib/version.js`（包名 `dsh-gitgit`、npm registry）。
- Host `index.js`：仅在包的真实路径位于 `~/.dsh/profiles/…/node_modules/…` 时启用；启动 30–35 秒后自动检查安装；`link:` / 源码目录安装跳过自更新。新增 `/_dsh/dsh-gitgit/{getUpdateState,checkUpdate,installUpdate,setUpdateAuto,enterUpdatePage,rollbackUpdate}`，变更方法只接受 POST；认证交给 `webServer` 路由默认的 `required` 准入（0.3.0-rc.5 已移除 `connection.requestRejection`，旧调用会抛错并让 2026-12-26 首版卡片显示 internal error）。
- Client `client.js`：插件设置页新增「版本与更新」卡片（当前/最新版本、上次检查、检查更新、确认后更新、自动/手动更新、失败原因、回滚、暂缓版本显式允许）；8 种语言文案齐全。未增加新的系统设置入口，也不把安装/回滚暴露为 Agent 工具。
- `package.json` `files` 增加 `lib/self-update.js`、`lib/version.js`；自更新载荷白名单与之对齐（含根目录 `index.js`、`client.js`、`icon.svg`）。
- 自动发布：`.github/workflows/publish-dsh-plugin.yml` 在 `main` 的 `dsh-plugin/**` 变更时跑测试、决定下一版本、提交版本号与 `client.js` 常量、用 npm Trusted Publishing（OIDC）发布并打 `dsh-gitgit-v<版本>` 标签；`workflow_dispatch` 可选 patch / minor / major / verify_only。
- Client 优化：加载失败时保留卡片并显示可读错误与「重试」按钮；更新方式的分段控件改为随语言文案自适应宽度，窄屏可换行；增加 `ui.updateRetry` 八语言文案。
- 验证：`node tests/dsh-plugin-self-update.mjs` 23 项通过（版本比较、白名单与路径逃逸、tarball 校验、备份回滚、符号链接拒绝、check 只读、自动/手动/暂缓/强制、持久化重启、路由默认 required 准入与 405/404、临时 profile 安装态的自更新-回滚全链路、client 版本常量与八语言更新文案）。
- 验证：用 React test renderer 在 Node 中渲染配置页，走通 禁用态 → 有新版 → 检查后取消安装 → 确认安装 → 待重启 → 回滚 → 暂缓态；脚本留在 `.private/tmp/`，依赖底部信息栏仓库的 React 测试运行时。
- 本机真实 DSH 0.3.0-rc.5 桌面进程：`set_plugin include:gitgit enabled:true` 返回 `application: applied`；`/_dsh/dsh-gitgit/getUpdateState` 已注册并返回 401（未带宿主认证的裸请求被 `webServer` 默认 required 准入拒绝）。2026-12-26 首版在真实设置页因调用已移除的 `connection.requestRejection` 返回 internal error；0.2.1 已删除该调用并加守卫。
- 自动发布与安装：npm Trusted Publisher 已为 `dsh-gitgit` 配置 GitHub Actions（仓库 `songoao25/gitgit`，工作流 `publish-dsh-plugin.yml`，允许 publish）。PR #43 合并后发布工作流 run 51902979757 成功：`dsh-gitgit@0.2.1` 已上线 npm（registry 传播约 85 秒），tag `dsh-gitgit-v0.2.1` 已推送。本机 desktop profile 已通过 `plugin_manager` 从 `link:` 切换成 npm 安装（依赖 `0.2.1`，`node_modules/dsh-gitgit` 是实体目录）。
- 未验证：发布后运行中的旧 DSH 进程没有热替换已加载的 host 模块（移除/安装与启停后仍走旧模块，自更新计时器未运行），需要重启 DSH 才会载入 npm 安装的 0.2.1；重启后的真实卡片视觉、自动/手动切换、回滚以及下一次 npm 发布后的实际自动更新待复核。
- 宿主优先更新适配（2026-12-26 下午）：不再维护独立下载/解包引擎，vendored `dsh-plugin-update-kit`（含 v0.2.0 的 `autoUpdateThroughDshHost`，`lib/update-kit.js`），`lib/self-update.js` 仅为 gitgit 白名单/环境变量薄适配。`resolveDshUpdateRoute` 在 DSH 0.2.2-rc.1+ 的 registry / 固定 commit Git 安装上返回 `backend: 'host'`：启动约 30 秒后（周期 6 小时、失败 15 分钟重试）调度器调用 `autoUpdateThroughDshHost`，通过宿主 `listVersions` / `updateBundle` 自动安装更高兼容版本；插件不下载、不写包文件，界面隐藏第二套更新卡片（`managedByHost: true`），官方「插件」页仍是同一宿主 API 的手动入口。插件设置页是否打开不影响宿主自动周期；`DSH_GITGIT_SELF_UPDATE=off` 可关闭调度；周期结果写 `DSH_GITGIT_DATA_DIR/host-auto-update.json`。旧宿主或 GitHub 分支安装才保留共享工具包的兜底自更新。`node tests/dsh-plugin-self-update.mjs` 27 项通过（含假的 `pluginManager` 走通路由、列表、check-only 不安装、自动周期调用 `updateBundle`、启动调度器在打开设置页后仍自动更新且写状态、宿主托管时不写包文件/不请求 npm 的隔离断言；以及上游工具包测试 16 项通过）。真实桌面上的宿主自动更新与官方「插件」页 Update available → Update to 流程仍待重启后实测。
- 0.2.3 发布与本地演示准备：PR #46 合并后发布工作流 run 51907730278 成功，`dsh-gitgit@0.2.3` 已上线 npm（tag `dsh-gitgit-v0.2.3`）；本机 desktop profile 已用 `plugin_manager` 移除 0.2.1 并安装 0.2.3（实体 `node_modules/dsh-gitgit`）。本次验收文档更新会由同一工作流发布下一个补丁版本，作为重启 DSH 后 0.2.3 通过官方 `pluginManager.updateBundle` 自动升级的目标；重启后的 `host-auto-update.json`、磁盘版本与官方「插件」页表现待实测回填。

## 相关文件

- `docs/DETAIL.md`、`docs/DETAIL.zh.md` → `docs/preview.png`
- `docs/screenshots/10-native-sidebar-open.png`（旧原生主区展开侧栏证据，仅作布局参考）
- `README.md`、`README.zh-CN.md`、`locale/en.json`、`locale/zh.json` 已同步侧栏优先、主区/浏览器模式与自定义快捷键。

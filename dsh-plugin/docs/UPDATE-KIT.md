# 更新路径：默认本插件调度，宿主官方桥落盘，非托管才自更新

dsh-gitgit 不再维护自己的下载/解包/替换引擎。更新策略与 dsh-bottom-info-bar 1.47.1 对齐，共享引擎来自 `dsh-plugin-update-kit` **v0.4.0**：默认来源 `self` 时由本插件按周期解析安装归属，宿主可管的 registry 安装交给 DSH 官方 `updateBundle` 落盘；只有宿主不能管理、且包管理器不会还原的安装才用共享自更新引擎，并受 install-owner 闸门约束。

## 更新来源（`updateSource`）

设置页「版本与更新」卡片的「更新来源」二选一，偏好保存在 `DSH_GITGIT_DATA_DIR/update-state.json`：

| 来源 | 行为 |
| --- | --- |
| **本插件自动更新（`self`，默认）** | 本插件按周期解析 `resolveDshUpdateRoute` 并选择引擎：宿主可管的 registry 安装走官方桥；固定 commit Git 只读提示；非托管安装才调用自更新引擎（仍受 install-owner 闸门约束）。 |
| **DSH 官方更新（`official`）** | 仅在宿主确实能管理当前安装时可选中（否则保存回 `self`）。停掉本插件的自动调度：不再探测版本、不自动安装；卡片只保留来源切换和「去 DSH 插件页手动更新」的说明。切回 `self` 会清除本次启动的「访问过设置页」暂缓并立即唤醒调度器（约 1.2 秒后）。 |

任何来源下都不把更新暴露为 Agent 工具；`checkUpdate` / `installUpdate` / `setUpdateSource` / `setUpdateAuto` / `enterUpdatePage` / `rollbackUpdate` 只接受 POST，认证由宿主 `webServer` 默认准入负责。

## 安装形态与引擎

| 安装形态 / 宿主 | 谁负责更新 | gitgit 的行为 |
| --- | --- | --- |
| DSH 0.2.2-rc.1+ 的 `pluginManager`，profile 以 npm registry spec 安装（`^x.y.z` / `latest` 等）且 `update: 'registry'` | 本插件调度 + DSH 官方 `listVersions` / `updateBundle`；pnpm 同步 profile 与 `pnpm-lock.yaml` | 默认来源 `self` 下自动调用 `autoUpdateThroughDshHost`：有更高兼容版本才安装；插件不下载、不写包文件、不碰依赖树。设置页只读展示状态，不显示本地安装/回滚。 |
| 同一宿主，固定完整 commit 的 Git 安装（`update: 'git'`） | DSH 插件页 / 插件索引 | 路由为 `host`/`git`；本插件不提供版本列表，也不抢写，只显示只读提示。 |
| 同一宿主，但允许来源 `official` | 用户到 DSH「插件」页手动检查并点 Update | 本插件停止自动调度，只保留来源切换和官方页说明；`checkUpdate` / `installUpdate` / 回滚不执行本地动作。 |
| 宿主拒绝管理（GitHub 分支、旧 DSH 无更新 API 等）且 profile spec 未声明为 registry | 共享 `dsh-plugin-update-kit` 自更新引擎，受 install-owner 闸门约束 | 只有范围 spec（如 `^1.2.0` / `latest`）或无声明清单的副本可能写盘；`github:` / `git+` / `git:` / 精确版本 / 非 `latest` dist-tag 会被闸门拒绝（`managed-by-package-manager`），不下载 tarball、不写文件；设置页解释原因并隐藏本地安装/回滚。 |
| profile 声明为 registry spec，但宿主探测暂时失败（无 `pluginManager` / 库存失败 / 未列出） | 等待宿主恢复 | `registryProbePending: true`：不回落自写，自动周期 15 分钟后重试；手动检查/安装也不会触发自写引擎；提示用户稍后到 DSH 插件页检查。 |
| `link:` / `file:` / 源码目录 / `workspace:` 等本地安装 | 用户自己的 git / 构建流程 | 路由 `none` 或不启用调度；绝不改写工作副本。 |
| 官方自带 bundle | DSH 自身升级 | 路由 `none`，不插手。 |

## 默认来源 `self` 的启动周期

1. 启动后约 30 秒（加 0–5 秒抖动）执行第一次周期；之后默认每 6 小时复查，失败 15 分钟后重试；定时器 `unref` 并在插件 dispose 时清理。可用 `DSH_GITGIT_SELF_UPDATE=off` 整体关闭，也可用 `DSH_GITGIT_SELF_UPDATE_DELAY_MS` / `DSH_GITGIT_SELF_UPDATE_INTERVAL_MS` 调整（间隔 0 = 只启动检查一次）。
2. 周期先读 `updateSource`：`official` 直接跳过并保持定时器存活；`self` 再解析 `resolveDshUpdateRoute`。
3. 路由 `host` + `strategy: 'registry'`：调用 `autoUpdateThroughDshHost(ctx, PACKAGE_NAME, { autoInstall: !updatePageVisited, runningVersion, requestId })`。
   - 安装、`engines.dsh` 兼容检查、取消与失败恢复都在宿主内完成；**插件不发 npm 下载请求、不写包文件**，profile/lock 由 pnpm 同步。
   - 本次启动打开过 gitgit 设置页（`enterUpdatePage`）时，`autoInstall: false`，该轮只检查并记录「有新版」；这是避免用户正在看设置页时被后台替换的保守规则。切到 `official` 再切回 `self` 会清除暂缓并立即唤醒调度器。
   - 磁盘版本已高于内存 `runningVersion`（宿主已写入待重启新版）时跳过重复 `updateBundle`，等待重启。
4. 路由 `host` + `strategy: 'git'`：只读提示，不调用 `updateBundle`，不写盘。
5. 路由 `self`：若 profile 依赖 spec 属于 registry（`profileSpecIsPackageManagedRegistry()`），视为宿主探测暂时失败，不回落自写并短重试。否则才调用共享自更新引擎 `selfUpdater.run()`，并受 install-owner 闸门约束。
6. 路由 `none`：不更新。

## 更新日志与失败处理

- 所有写盘与跳过记录写入 `DSH_GITGIT_DATA_DIR/update-log.jsonl`：
  - 自更新引擎（update-kit）：`updated` / `update-failed` / `check-failed` / `skipped`（含 `reason: 'managed-by-package-manager'`、`owner`）/ `rolled-back` 等；
  - 宿主周期：带 `backend: 'host'` 的 `host-updated` / `host-update-available` / `host-check-failed` / `host-update-failed`。
- 最近一次宿主周期结果写入 `host-auto-update.json`：`checkedAt`、`handled`、`available`、`installed`、`latest`、`application`、`ok`、`reason`、`mode`（`auto` / `check-only`）。
- 宿主检查失败（`listed.status !== 'listed'`）记录 `host-check-failed`，状态里 `lastError: 'check-failed'`；安装结果 `result.ok !== true` 或请求异常记 `host-update-failed`，`lastError: 'unknown'`。失败只影响更新状态提示，不打断插件启动。
- `getUpdateState` / 动作 RPC 返回同一份完整 payload：`updateSource`、`updateSourceRequested`、`managedByHost`、`officialAvailable`、`hostAuto`、`hostManagedGit`、`registryProbePending`、`rollbackSupported`、`installOwner`、`latest`、`available`、`pendingRestart`、`restartKind`、`lastError` / `lastErrorKind`、`hostAutoUpdate` 等。客户端不再自己比较版本。
- 回滚只属于自更新引擎的本地备份：`official` 返回 `reason: 'official-managed'`；`hostAuto` / `hostManagedGit` 返回 `reason: 'host-managed'`；宿主和 pnpm 负责它们自己的失败恢复。
- 宿主或自更新写入新版本后，运行中的旧代码要重启 DSH 才替换；`restartKind` 区分 `update` / `rollback` / `downgrade`。

## 共享工具包

- 上游：[songoao25/dsh-plugin-update-kit](https://github.com/songoao25/dsh-plugin-update-kit)，本仓库同步 **v0.4.0**（commit `b4e42c9`）的 `src/index.js`；相对 v0.2.0 新增 install-owner 闸门（`readDependencySpec` / `describeInstallOwner` / `getState().installOwner` / `skipped: 'managed-by-package-manager'`）、`updateSource` 偏好持久化与状态合并写、锁下的崩溃恢复。
- 本仓库 `lib/update-kit.js` 是上游 `src/index.js` 的 vendored 副本（只加首行来源说明）；升级时先跑上游测试，再整文件同步并跑本仓库测试。
- `lib/self-update.js` 是 gitgit 的薄适配：包名 `dsh-gitgit`、npm registry、分发文件白名单、`DSH_GITGIT_*` 环境变量名、默认 `requireDshBundle: 'preserve'`，并转出 `describeInstallOwner` / `readDependencySpec`。
- `package.json` 的 `files` 必须同时包含 `lib/update-kit.js`，否则升级后的新包缺少引擎模块。
- 宿主 `index.js` 只做策略与调度：来源切换、路由选择、日志/状态、install-owner 提示；不复制 update-kit 的校验/下载/替换逻辑。

## 设置页与边界

- 宿主可管的 registry / 固定 commit Git：卡片只读展示当前/最新版本、检查时间、失败原因；不显示本地安装/回滚/更新方式按钮。
- 选择 `official`：卡片只保留来源分段切换和官方插件页说明；切换回 `self` 恢复调度。
- 非托管自更新：检查（只读）、确认安装、自动/手动、回滚与暂缓放行只在 install-owner 允许且不处于 registry 探测等待时出现；`installOwner.selfUpdateAllowed === false` 时解释固定它的 spec 并隐藏安装/回滚。
- 工具包不负责：解析/安装依赖、运行安装脚本、保证新版本能启动、更新软链或源码目录。宿主托管时绝不运行自更新写入。

## 演示 / 验证入口

- 自动化：`node tests/dsh-plugin-self-update.mjs` 覆盖版本比较、白名单与路径逃逸、tarball 校验、备份回滚、符号链接拒绝、check 只读、自动/手动/暂缓/强制、持久化重启、install-owner 分类与闸门（钉死 spec 不下载不写盘、range/unmanaged 允许）、宿主路由/官方桥/来源切换/日志/失败、GitHub 分支与 registry 临时探测失败隔离、启动调度器、设置页暂缓与切回唤醒。
- `node tests/dsh-plugin.mjs` 覆盖清单与打包白名单、预览 PNG/图标、入口注册、Go/无桌面桥降级、触控目标与安全区、8 语言文案、update-kit 接线和文档一致性。
- 真实宿主演示：在 npm registry 安装的 DSH profile 里运行新版本后，约 30–35 秒后台周期调用宿主 `updateBundle`；设置页可切到「DSH 官方更新」并验证自动周期停止、切回后唤醒。真实桌面的官方桥/Go 表面像素仍以实机验收为准。
- 参考接入：[dsh-bottom-info-bar](https://github.com/songoao25/dsh-bottom-info-bar) 1.47.1 的 `src/host.js` / `src/self-update.js` / `src/update-kit.js`；其 `README` 与 `tests/test-self-update.mjs` 是同一套语义的上游参考。

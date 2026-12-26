# 更新路径：官方宿主优先，共享工具包兜底

dsh-gitgit 不再维护自己的下载/解包/替换引擎。两条路径按安装形态分开：

| 安装形态 / 宿主 | 谁负责更新 | gitgit 的行为 |
| --- | --- | --- |
| DSH 0.2.2-rc.1+ 的 `pluginManager`，从 npm registry 安装 | DSH 插件管理器：`listVersions` / `updateBundle`，由启动后的自动周期调用 | `resolveDshUpdateRoute` 返回 `host`；调度器调用 `autoUpdateThroughDshHost` 自动查询并经宿主安装；设置页隐藏自更新卡片（`managedByHost: true`），不下载、不写包文件；也可走 DSH「插件」页手动更新 |
| 同上，保存为固定完整 commit 的 Git 安装 | DSH 插件管理器（`strategy: 'git'`） | 同上 |
| 同一宿主，但装的是 GitHub 分支 / 宿主返回不允许更新 | 共享 `dsh-plugin-update-kit` 的兜底自更新 | 设置页显示检查、确认安装、自动/手动、回滚与暂缓放行 |
| 旧 DSH，没有 `pluginManager` 更新 API | 共享工具包兜底 | 同上 |
| `link:` / 源码目录 / `file:` 本地安装 | 用户自己的 git / 构建流程 | 不探测成可写目标；兜底也不改写工作副本 |
| 官方自带 bundle | DSH 自身升级 | `backend: 'none'`，不插手 |

## 启动后的官方自动更新周期

1. 推送 `dsh-plugin/**` 到 `main`，[release workflow](../../.github/workflows/publish-dsh-plugin.yml) 自动升版、用 Trusted Publishing 发 npm、打 `dsh-gitgit-v<版本>` 标签。
2. 插件启动约 30 秒后（加 0–5 秒抖动）执行第一次周期；之后默认每 6 小时复查，失败 15 分钟后重试，定时器 `unref` 并在插件 dispose 时清理。
3. 周期先问 `resolveDshUpdateRoute`。宿主返回 `host` 且为 `registry` 时，`autoUpdateThroughDshHost` 用宿主 `pluginManager.listVersions` 查询兼容版本；有高于当前磁盘版本的新版就调用宿主 `pluginManager.updateBundle` 安装。插件不发 npm 下载请求、不写包文件、不碰依赖树。
4. 调度不受「本次启动是否打开过 gitgit 设置页」影响：官方宿主更新本来就该由宿主管理；只有 `DSH_GITGIT_SELF_UPDATE=off` 或 `link:` / 源码安装会关闭调度。
5. 每次周期结果写入 `DSH_GITGIT_DATA_DIR`（默认 `~/.dsh/dsh-gitgit`）下的 `host-auto-update.json`：`checkedAt`、`handled`、`available`、`installed`、`latest`、`application`、`ok`、`reason`。`getUpdateState` 仍返回 `managedByHost: true` / `disabled: true` 与 `hostAutoUpdate`，设置页不显示第二套入口。
6. 宿主写入新版本后按 DSH 的提示重启（或宿主完成热替换）才会运行新代码。固定 commit 的 Git 安装路由也是 `host`，但当前 `autoUpdateThroughDshHost` 只自动处理 registry；Git 安装走 DSH「插件」页更新。

## DSH「插件」页手动流程（同一宿主 API）

1. 打开 DSH 的「插件」页，点 Refresh / Check again（或重新打开页面）；宿主通过 `pluginManager.listVersions` 查询已安装插件的兼容新版本。
2. gitgit 卡片显示 **Update available**，点开详情出现 **Update to <版本>**。
3. 点 Update 后，宿主确认已装版本、目标版本与 registry；确认后宿主调用 `updateBundle` 完成依赖安装、`engines.dsh` 兼容检查、取消和失败恢复。
4. 按界面提示重启 DSH，新代码才进入内存；gitgit 设置页此时不出现第二套「版本与更新」卡片。

官方页面行为来自安装包内的 `@deepseek-ai/dsh-client-ui-plugin-manager/README.md`（本机 DSH 0.3.0-rc.5）。gitgit 只调用共享工具包的宿主路由/自动周期，并隐藏自己的兜底卡片；真正的版本列表、依赖处理与安装都由宿主负责。

## 兜底路径

只有 `resolveDshUpdateRoute` 返回 `backend: 'self'` 时才调度兜底引擎：启动约 30 秒后首次检查（`DSH_GITGIT_SELF_UPDATE_DELAY_MS` 可调，默认 6 小时复查、失败 15 分钟重试，均可通过环境变量调整）；用户打开过插件设置页则本次启动不自动安装。手动「检查更新」只读，确认后才安装；替换前校验 sha512、包身份、DSH bundle 声明与依赖元数据一致性，先备份再按文件原子替换，失败回滚；跨进程锁与写盘日志由工具包提供。

工具包不负责：解析/安装依赖、运行安装脚本、保证新版本能启动、更新软链或源码目录。宿主托管时绝不运行兜底写入。

## 共享工具包

- 上游：[songoao25/dsh-plugin-update-kit](https://github.com/songoao25/dsh-plugin-update-kit)。本仓库同步的是包含 `autoUpdateThroughDshHost` 的 v0.2.0 上游源码（上游提交/发版前为工作副本，vendored 内容自包含并已在本仓库测试覆盖）。
- 本仓库 `lib/update-kit.js` 是上游 `src/index.js` 的 vendored 副本（只加了首行来源说明）；升级时先跑上游测试，再整文件同步并跑本仓库测试。
- `lib/self-update.js` 是 gitgit 的薄适配：包名 `dsh-gitgit`、npm registry、分发文件白名单、`DSH_GITGIT_*` 环境变量名与默认 `requireDshBundle: 'preserve'`。
- `package.json` 的 `files` 必须同时包含 `lib/update-kit.js`，否则兜底升级后的新包缺少引擎模块。

## 演示 / 验证入口

- 自动化：`node tests/dsh-plugin-self-update.mjs`（27 项）。`registry install takes the host route...` 用假的 `pluginManager` 走通 `resolveDshUpdateRoute` → `listDshVersions` → `autoUpdateThroughDshHost`（check-only 不装、自动周期装）/ `installDshUpdate`，并证明宿主托管时路由动作不触发兜底网络、不写 `package.json`。`startup scheduler auto-updates a registry install...` 设置延迟为 0，先调用 `enterUpdatePage` 再等启动周期，确认真实调度器仍通过 `autoUpdateThroughDshHost` 调用宿主 `updateBundle`、写入 `host-auto-update.json`、不调用兜底 fetch，且不直接写包文件。
- 真实宿主演示：确认 DSH profile 里是 npm registry 安装（不是 `link:`），重启载入本版本后发布下一个补丁版本；约 30–35 秒后后台周期应调用宿主 `updateBundle` 安装（看 `host-auto-update.json` 与 profile 里 `dsh-gitgit/package.json` 的版本），也可以在 DSH「插件」页点 Refresh → Update available → Update to 走同一宿主 API。真实桌面的这一条仍属待实测。
- 参考接入：[dsh-bottom-info-bar](https://github.com/songoao25/dsh-bottom-info-bar) 的 `src/host.js` / `src/self-update.js` / `src/update-kit.js`（commit `50068db`），同样在宿主托管时隐藏自己的更新卡片。
- 社区相关实现：`maxisoft-git/dsh-auto-update`（通过插件市场的更新 API 在启动时自动安装）、`feely0208/dsh-plugin-updater`、`morehao/dsh-plugin-kit`；它们不是 DSH 官方内置流程，本插件不依赖它们。

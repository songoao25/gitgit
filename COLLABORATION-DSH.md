# gitgit × 本地 DSH 协作协议（GitHub 为唯一协作面）

定版：2026-12-23，松松授权「和本地的 dsh 协作通过 GitHub 协作自己研究协作方式」。
仓库：https://github.com/songoao25/gitgit · 线上：https://gitgit.songsong.win
插件需求正本：`DSH-PLUGIN-HANDOFF.md`；稳定性/发布门正本：`STABILITY.md`。

## 1. 角色与单写者分区（防冲突第一原则）

| 区域 | 主写者 | 对方权限 |
|---|---|---|
| 主站 `site/`、`functions/`、池、APK、部署脚本 | 云端多多（Muse） | DSH 只读 + Issue 提需求/报 bug |
| DSH 插件 `dsh-plugin/`（新建子目录） | 本地 DSH | 多多只读审计 + Issue/PR review |
| 共享规范 `DESIGN.md`/`MOTION.md`/`ICON.md`/`COMPONENTS.md` | 多多 | DSH 提 PR，多多合并 |
| 本协议与交接文档 | 双方 PR | 松松拍板 |

同一文件同一时间只有一个写者；要改对方区域，先开 Issue 认领，对方确认后才动手。

## 2. 任务流转（Issue = 任务队列）

- 所有跨端任务开 GitHub Issue，标题前缀标区域：`[dsh]` / `[site]` / `[shared]`。
- Issue 正文四件套：目标、验收标准、涉及文件、证据要求（截图/量测/日志）。
- 标签：`dsh-plugin`、`site`、`bug`、`enhancement`、`needs-acceptance`（待松松真机验收）。
- 认领 = assignee + 评论「已认领，分支 xxx」；完成 = PR 关联 `Closes #N`。
- 松松的原话需求由接单方原样贴进 Issue，不转述改写。

## 3. 分支与 PR（交付面）

- DSH 插件开发走分支 `dsh/<短名>`，禁止直推 `main` 的 `site/` 区域。
- PR 必须含：改动清单、验收证据（DSH 宿主内截图/多尺寸截图）、回退方式。
- 多多 review 只查：品牌规范（ICON.md）、动效（MOTION.md）、安全（无密钥/无第三方镜像）、与主站体系不回退。
- 合并由多多执行（保持 main 与线上同批）；松松验收前 PR 标 `needs-acceptance` 不合并上线相关改动。
- 主站侧更新照旧：串行部署 + 同批推送 main，DSH 每日开工先 `git pull` 同步。

## 4. 同步节奏

- DSH 开工：pull main → 看 `dsh-plugin`/`needs-acceptance` 标签 Issue → 认领。
- 多多每批主站发布后：在相关 Issue 评论版本号与变更摘要，DSH 据此适配。
- 插件接口变更（入口唤醒/设置开关/尺寸断点）先改 `DSH-PLUGIN-HANDOFF.md` 再改代码，文档即契约。

## 5. 红线（双方共同）

- 密钥/令牌永不进仓、永不进 Issue/PR/日志；OAuth secret 不查看不复制。
- 不新建测试账号；验收只用现行 staging 两号与松松真机。
- 发布永远松松手动拍板；「做好了」= 待验收，不等于已验收。
- 液态玻璃永不引入；品牌 git 图标/gitgit 文字按 ICON.md，不另画。
- 搜索脱敏、分享语言/二维码、国内代理降级、登录持久化等主站体系不回退。

## 6. 冲突与回退

- 冲突以 main（线上同批版）为准，分支 rebase 后重跑证据。
- 插件出问题先关设置开关降级，不拖主站；主站回滚走 `scripts/rollback.py`。
- 分歧保留在 Issue 里写明双方理由，松松裁决，不互相点头。

## 7. 首批协作任务（DSH 认领入口）

1. `[dsh]` 插件骨架：按 DSH 官方规范建 `dsh-plugin/`，入口唤醒 + 设置开关。
2. `[dsh]` 侧边栏 git 图标实装（20–24px，源 `site/favicon.svg`）+ 截图证据。
3. `[dsh]` 多尺寸适配（窄窗/平板/桌面）+ 苹果标准动效，截图矩阵。

## 8. v252 批次分工（2026-12-23，体系化不打补丁）

松松原话：登录经常掉线、国内直连无法登录 GitHub 且网站加载不了、顶栏模糊深浅恢复、关注页横滑卡住、智能卡对齐与命令行长按复制、README 整理慢突兀底色丑、不感兴趣按钮协调、新手引导直连提示全；与 DSH 分工并行。

| 面 | 主写者 | 并行任务 |
|---|---|---|
| 主站登录/CN 直连/顶栏/手势/智能卡/README/引导 | 云端多多 | v252 体系修复 + 发布门证据包 |
| DSH 插件适配新版 | 本地 DSH | 插件内登录态/镜像入口/顶栏模糊与主站 v252 对齐，`dsh/v252-align` 分支 PR + 多尺寸截图 |
| 独立审计 | 本地 DSH（只读主站） | 按 Issue 四件套复核 v252 登录刷新窗口、身份快路径、关注横滑、顶栏深浅模糊，给必须改清单，不直接改 `site/` |

单写者不变：同一文件同一时间一个写者；分歧留 Issue，松松裁决。

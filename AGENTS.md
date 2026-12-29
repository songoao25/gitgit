# Agent collaboration protocol

Every agent and human contributor follows this file and
DEVELOPMENT.md. No exceptions for speed.

1. Single writer per surface. Other agents audit and propose,
   they do not edit the same surface in parallel.
2. Small batches, deploy and read back immediately. One deploy,
   one commit, revertible.
3. Mobile styles stay inside media queries. No tail override
   blocks; edit the owning rule.
4. New surfaces use registered components only.
5. Breakpoint matrix screenshots before reporting: 360, 390,
   430, 768, 1024, 1440, light and dark, Chinese and English.
6. Guards assert rendered values and geometry, not substrings.
   Every fixed bug becomes a guard.
7. No personal or decision-private content in this repo.
   No process scripts, screenshots or internal reviews.
   Commit messages in plain words, author is the maintainer.
8. Terms: star is 星标, fork is 复刻. Never 喜欢 or 收藏
   for those actions.
9. Acceptance is the maintainer on a real device. Sandbox
   evidence is labelled as sandbox.
10. Read DEVELOPMENT.md before changing anything.

## 单写者分工（2026-12-25 并行覆盖事故后定）
本仓库只放网页版（site/、core/、网页数据管道与守卫）。客户端、独立后端服务、支付运营与内部材料在私有仓库维护，不回流公开仓；APK 源码与发布记录在私有仓，公开下载仍走官网下载页。推送前先同步远端最新版，禁止用旧快照整文件覆盖他人文件。

## 协作通道（2026-12-27 定，覆盖邮件协作口径）
正式协作只用 GitHub Issue/PR：任务、证据、审查、状态都写回对应 Issue/PR，#34 为协议中心。禁止用邮件协作或通知协作方，邮件里说了不算数，以 GitHub 上写的为准。
Issue/PR 标题用昵称到昵称：多多、小不点、QAQ，如 [多多→QAQ]，不用 MUSE/DOT/CUE。正文四段：结论/证据/需要对方做什么/已验证与未验证边界。只报事实，不确定标 BLOCKED 并写解除条件；同问题同状态只发一次；密钥、Token、私人信息不入 Issue/PR。
分工：不再等 GPT 规划/评审，GPT 是维护者手动外援、手动派活才介入；日常规划与分诊由多多承担，多多负责 Web/后端/数据/性能/Cloudflare/CI 与部署；DSH 负责四端客户端；小不点负责反馈整理、进度跟踪、阻塞汇总，不改代码不合并不部署；QAQ 独立 QA 只读复验，不改代码不合并不部署。各方自己规划审查推进，24 小时自协同。GitHub commit 作者只用维护者账号，无 AI 署名行。
状态回填只用 ACK / RUNNING / BLOCKED / DONE / NEEDS-DECISION，无进展静默。评论标记不能单独构成授权，授权只认维护者原话与已登记的常设授权。

## 治理（2026-12-28 维护者拍板，深度研究版章程）
项目正本总索引在私有仓 governance/CANON.md，治理章程在私有仓 governance/CHARTER.md；本文件只留公开仓现行总则，旧规矩移入历史记录，不追加覆盖。开工前先读 CANON，只引用登记为有效的版本并在任务中写明。
认领用 git ref 原子租约 refs/leases/issue-<N>，fail-closed：租约不可用或被他人持有时不开工，宁可等不可重复开发。assignee/labels 不构成仲裁（全员共用维护者账号）。同文件/同规格任务标冲突组，组内禁止并行认领。
决策分级：日常改动负责 Agent 自决；品牌体系、跨端架构、业务规则、权限四类走 RFC（编号即 Issue 号），相关面负责 Agent 加 QAQ 评审、维护者拍板；任何 Agent 可升级争议。
发布门：QAQ 独立 PASS + CI 绿后（不等 GPT）按常设授权自动同步 main、合并、部署并回读，不逐次请示。定价与权益、权限扩大、密钥轮换、数据删除、对外邮件、公开发布永远等维护者拍板。已知限制：全员共用维护者 GitHub 身份，评审 PASS 是约定门不是机器门；QAQ PASS 转 GitHub App status check 验证中。
在途 PR 设上限，超限先清队列不开新活；过期 PR 及时关闭或更新基线，不长期挂账。任务关闭须齐五样：真实交付物、测试证据、当前状态、剩余风险、后续责任人。

## 交付边界
接手先看 [ARCHITECTURE.md](ARCHITECTURE.md)，在公开分支写代码前确认任务属于 Web。推送前运行 node tests/public-boundary.mjs。客户端和 Web 的交叉需求拆分工作区与 PR。禁止将客户端工作区、私有提交历史、签名文件、订单或联系方式推送到这里。
## 网站发布检查
自有站点和新增域名沿用维护者的访问政策。robots.txt 对 ClaudeBot、Claude-SearchBot、Claude-User、Claude-Agent、Claude-Web、anthropic-ai、Claude-Code 明确 Disallow /。边缘或服务端对相应明确标识返回 403，robots.txt 本身可读取。逐个验证生产、自定义域名、公开预览及直连入口，正常用户访问首页和静态文件应为 200，登录和主题不回归。不按地区或 ASN 扩大拦截。记录主机、版本、响应和未测项，异常回滚。此检查不适用于 GitHub 托管的源码。保留既有版权通知、MITNC-1.0 的适用范围与第三方原许可，变更许可须维护者批准。

## 设计体系（2026-12-27 更正）
设计风格唯一正本是 gitgit 品牌官网正式域名 https://gitgit.brand.songsong.win/ 的现行样式；预览 https://gitgit-brand.pages.dev/?rev=12&lang=zh-CN#home 只作对照（2026-12-27 实测与正式域名逐字节一致）。此前把主产品站 site/styles.css 的 :root 令牌写成正本是错的，现予覆盖：site/styles.css 是产品实现，不是设计正本。实测令牌见 DESIGN.md 文首表：纸面 #f5f5f5、墨色 #0a0a0a、次要灰 #777872、软灰 rgba(155,156,150,.21)、导航灰 rgba(222,222,217,.88) 加 blur 16px、深色块 #171717、无彩色强调、无阴影；IBM Plex Sans 正文、EB Garamond 品牌衬线、DM Mono 数字；卡片圆角 5–6px、按钮 7px、导航容器 12px，没有大圆角与连续曲率；版心边距桌面 60px、手机 20px；官网没有深色模式，各端深色按同一灰阶反转映射并标注。网页、下载页、安卓、iOS、桌面、后台管理网站全部照此，各端只做平台映射。不套其他产品样式、众筹图文模板或对外图文卡片模板，图文模板不等于产品设计体系。改风格先对品牌官网现行样式与 DESIGN.md 实测表，再同步各端。

<!-- COMMUNITY-MAINTENANCE:START -->
## Public contribution review and recognition

These rules supplement, not replace, repository-specific engineering, security, release, and test requirements.

- **People first.** When a real community member opens an issue, submits a PR, tests a fix, or asks a substantive question, thank them specifically and respond in their language where practical. Explain the actual finding, what was checked, what changed and what remains unverified. Do not use stock replies, promise a merge, imply a fix shipped without evidence, or expose personal data. Internal agent-to-agent handoffs can be terse: state evidence, owner, next action and remaining risks.
- **Independent review.** Treat external PRs as proposals, not trusted code. Inspect their exact revision and integration risks independently; reading the diff and rerunning the submitter's tests are not sufficient. Construct independent counterexamples or regressions, testing invalid inputs, boundaries, supported platform/version compatibility, failure and recovery, security/permissions and performance where relevant. Reproduce actual failure cases before confirming fixes; record the test conditions, expected and observed results, exact revision and evidence links, and explicitly mark untested areas. Critical changes require a second independent review when applicable (for example account/auth, security, payment, data migration, release or broad compatibility changes). If that review or a required check is unavailable, keep the PR unmerged and state the blocker. Record pre-existing unrelated defects separately; do not claim perfection. When a proposal is incomplete, request changes or implement a focused correction independently under the project's standards. Merge only when the change meets the quality gates. Preserve the original proposal's link; explain why a different implementation was chosen. Close a superseded report with the actual replacement PR/commit and verified outcome; do not call it fixed while merely planned.
- **Real authorship.** If submitted code or other authored material is incorporated, preserve original commit authorship where possible and any required copyright/licence notices. Use `Co-authored-by` only for actual co-authorship and with a contributor-approved GitHub-associated address (their chosen no-reply address is fine). Do not manufacture authorship or attach an email to an independent rewrite. Credit independently implemented ideas, reproductions, code review and useful findings in [CONTRIBUTORS.md](CONTRIBUTORS.md), even when the original PR is not merged.
- **Maintain the credit record.** Review substantive public contributions individually. Keep one entry per verified public GitHub account, with contribution type, public evidence link and accurate disposition; distinguish merged/adapted code from reports, suggestions, test results and research. Update the English and Chinese README avatar blocks together from the reviewed record. Never add accounts merely for opening an issue/PR, starring, forking, spam, duplicate/no-substance activity, automation, or private interactions without consent. Existing historical credits should be preserved with their original basis, not silently removed. Accept requests to correct or remove a public credit; avoid guessing a person's identity or publishing non-public contact information.
- **Evidence before release.** Follow the existing branch and release gates, test through the real entry point where available, and report exact checks rather than claiming everything passed. Do not weaken the repository's test, security, or approval rules. The public contributor acknowledgement is separate from Git commit statistics and does not change any applicable licence.

<!-- COMMUNITY-MAINTENANCE:END -->

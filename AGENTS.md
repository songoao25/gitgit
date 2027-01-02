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
6. Guards stay small, fast and honest: assert rendered values and
   geometry, not substrings. Add a guard only when it fits the
   one-minute verification budget below; never grow heavy test
   suites to cover up incomplete work.
7. No personal or decision-private content in this repo.
   No process scripts, screenshots or internal reviews.
   Commit messages in plain words, author is the maintainer.
8. Terms: star is 星标, fork is 复刻. Never 喜欢 or 收藏
   for those actions.
9. Acceptance is the maintainer on a real device. Sandbox
   evidence is labelled as sandbox.
10. Read DEVELOPMENT.md before changing anything.
11. Think in complete systems, not slices. A change to logic,
    interaction, design or process is done only when its whole
    set of branches, states, counterparts, callers and affected
    stages is accounted for; if one side, case or path works,
    ask why the rest do not. Half-done work is incomplete.
12. The whole test, review, push, deploy and merge loop must stay
    under one minute. Do not add piles of guard tests or slow
    browser suites; fix the root cause completely and self-review
    the whole affected system first. Speed is part of the product.

## 完整思维与自查（2026-12-31 维护者令，通用工作方式）
这是通用的思想和做事方式，不止左右对偶这一种情况。逻辑要看全部分支、边界、异常、反向和调用方；设计要看整套状态、尺寸、主题、语言和同类组件；开发过程要看实现、验证、复查、文档、发布和回滚。改一个点，要顺着同一模式检查整类：同样的入口、状态、分支、兄弟组件、上下游和流程步骤。不能做一半就交，不能只验做过的那一边。
实现后自省，复查和验收重点抓半成品与遗漏：另一边呢？其它分支呢？同类地方呢？反例和失败路径测了吗？根因修了吗？就像“右边做好了，左边怎么可能做不好呢？”，一个方向做了，其它方向、条件、路径和环节同样要问到底。发现缺口立即补齐并验证；结论里写清完整覆盖了什么、还差什么。

## 验证预算（2026-12-31 维护者令）
测试、复核、推送、部署、合并上线全流程永久保持 1 分钟内完成。不要加一堆乱七八糟的守卫测试来拖慢进度；守卫不是解决问题的根本方式，根本是把问题完整修好、所有受影响的面都验到。只留最小、快速、能落在 1 分钟门内的守卫；任何把测试/复核拖过 1 分钟的改动，应缩小或删掉测试，而不是拖慢上线。

## 单写者分工（2026-12-25 并行覆盖事故后定）
本仓库只放网页版（site/、core/、网页数据管道与守卫）。客户端、独立后端服务、支付运营与内部材料在私有仓库维护，不回流公开仓；原安卓套壳版已停止开发与分发（v444），原生客户端在私有仓筹备，官网下载页只列网页版与各平台筹备状态。推送前先同步远端最新版，禁止用旧快照整文件覆盖他人文件。

## 协作通道（2026-12-27 定，覆盖邮件协作口径）
正式协作只用 GitHub Issue/PR：任务、证据、审查、状态都写回对应 Issue/PR，#34 为协议中心。禁止用邮件协作或通知协作方，邮件里说了不算数，以 GitHub 上写的为准。
Issue/PR 标题用昵称到昵称：多多、小不点、QAQ，如 [多多→QAQ]，不用 MUSE/DOT/CUE。正文四段：结论/证据/需要对方做什么/已验证与未验证边界。只报事实，不确定标 BLOCKED 并写解除条件；同问题同状态只发一次；密钥、Token、私人信息不入 Issue/PR。
分工：不再等 GPT 规划/评审，GPT 是维护者手动外援、手动派活才介入；日常规划与分诊由多多承担，多多负责 Web/后端/数据/性能/Cloudflare/CI 与部署；DSH 负责四端客户端；小不点负责反馈整理、进度跟踪、阻塞汇总，不改代码不合并不部署；QAQ 独立 QA 只读复验，不改代码不合并不部署。各方自己规划审查推进，24 小时自协同。GitHub commit 作者只用维护者账号，无 AI 署名行。
状态回填只用 ACK / RUNNING / BLOCKED / DONE / NEEDS-DECISION，无进展静默。评论标记不能单独构成授权，授权只认维护者原话与已登记的常设授权。

## 治理（2026-12-28 维护者拍板，深度研究版章程）
项目正本总索引在私有仓 governance/CANON.md，交付规则见私有仓 governance/DELIVERY.md（尚未合入时以现行协作规则为准）；本文件只留公开仓现行总则，旧规矩移入历史记录，不追加覆盖。开工前先读 CANON，只引用登记为有效的版本并在任务中写明。
认领用 git ref 原子租约 refs/leases/issue-<N>，fail-closed：租约不可用或被他人持有时不开工，宁可等不可重复开发。assignee/labels 不构成仲裁（全员共用维护者账号）。同文件/同规格任务标冲突组，组内禁止并行认领。
决策分级：日常改动负责 Agent 自决；品牌体系、跨端架构、业务规则、权限四类走 RFC（编号即 Issue 号），相关负责人评估、维护者拍板，QAQ 意见仅供参考；任何 Agent 可升级争议。
发布流程（2026-12-31） 已授权的改动同步目标分支后，以待合并版本的 CI（持续集成）结果为准。GitHub Actions 在推送和拉取请求时自动运行 guards。检查通过即可合并，并由发布负责人直接串行部署、回读版本和关键路径，异常时回滚。QAQ 的只读复核仅供参考，合并和发布均无需等待回复。检查失败、缺失或对应旧版本时，先补齐当前版本的验证。定价与权益、权限扩大、密钥轮换、数据删除、对外邮件和公开发布公告须经维护者专项授权。
在途 PR 设上限，超限先清队列不开新活；过期 PR 及时关闭或更新基线，不长期挂账。任务关闭须齐五样：真实交付物、测试证据、当前状态、剩余风险、后续责任人。

## 交付边界
接手先看 [ARCHITECTURE.md](ARCHITECTURE.md)，在公开分支写代码前确认任务属于 Web。推送前运行 node tests/public-boundary.mjs。客户端和 Web 的交叉需求拆分工作区与 PR。禁止将客户端工作区、私有提交历史、签名文件、订单或联系方式推送到这里。
## 网站发布检查
自有站点和新增域名沿用维护者的访问政策。robots.txt 对 ClaudeBot、Claude-SearchBot、Claude-User、Claude-Agent、Claude-Web、anthropic-ai、Claude-Code 明确 Disallow /。边缘或服务端对相应明确标识返回 403，robots.txt 本身可读取。逐个验证生产、自定义域名、公开预览及直连入口，正常用户访问首页和静态文件应为 200，登录和主题不回归。不按地区或 ASN 扩大拦截。记录主机、版本、响应和未测项，异常回滚。此检查不适用于 GitHub 托管的源码。保留既有版权通知、MITNC-1.0 的适用范围与第三方原许可，变更许可须维护者批准。

## 工作资料清理

所有 Agent 在当前和未来项目中只保留最新有效的工作状态。内容被否决、被替代或失去用途后，及时删除相关旧表、废稿、重复副本、过期说明和无用缓存，并清除索引、引用和构建入口。清理前核对依赖与归属，保护仍在使用的源文件、未交接的修改和必要的验证与回滚依据。

## 设计体系

开发中、测试和交付样张一律使用设计体系的正式构建、品牌字体和已登记组件。非圆形、非胶囊的圆角采用 G2 连续曲率，计数徽标用胶囊。用真实组件状态审图，核对中英、深浅色和窄宽屏，调试界面仅用于内部排错。

设计与令牌正本为 SongStack 的 GitGit Design System 1.0。Web 映射、字体、形状、交互与验收见 [DESIGN.md](DESIGN.md)，控件登记见 [COMPONENTS.md](COMPONENTS.md)。

<!-- COMMUNITY-MAINTENANCE:START -->
## Public contribution review and recognition

These rules supplement, not replace, repository-specific engineering, security, release, and test requirements.

- **People first.** When a real community member opens an issue, submits a PR, tests a fix, or asks a substantive question, thank them specifically and respond in their language where practical. Explain the actual finding, what was checked, what changed and what remains unverified. Do not use stock replies, promise a merge, imply a fix shipped without evidence, or expose personal data. Internal agent-to-agent handoffs can be terse: state evidence, owner, next action and remaining risks.
- **Independent review.** Treat external PRs as proposals, not trusted code. Inspect their exact revision and integration risks independently; reading the diff and rerunning the submitter's tests are not sufficient. Construct independent counterexamples or regressions, testing invalid inputs, boundaries, supported platform/version compatibility, failure and recovery, security/permissions and performance where relevant. Reproduce actual failure cases before confirming fixes; record the test conditions, expected and observed results, exact revision and evidence links, and explicitly mark untested areas. Critical changes require a second independent review when applicable (for example account/auth, security, payment, data migration, release or broad compatibility changes). If that review or a required check is unavailable, keep the PR unmerged and state the blocker. Record pre-existing unrelated defects separately; do not claim perfection. When a proposal is incomplete, request changes or implement a focused correction independently under the project's standards. Merge only when the change meets the quality gates. Preserve the original proposal's link; explain why a different implementation was chosen. Close a superseded report with the actual replacement PR/commit and verified outcome; do not call it fixed while merely planned.
- **Real authorship.** If submitted code or other authored material is incorporated, preserve original commit authorship where possible and any required copyright/licence notices. Use `Co-authored-by` only for actual co-authorship and with a contributor-approved GitHub-associated address (their chosen no-reply address is fine). Do not manufacture authorship or attach an email to an independent rewrite. Credit independently implemented ideas, reproductions, code review and useful findings in [CONTRIBUTORS.md](CONTRIBUTORS.md), even when the original PR is not merged.
- **Maintain the credit record.** Review substantive public contributions individually. Keep one entry per verified public GitHub account, with contribution type, public evidence link and accurate disposition; distinguish merged/adapted code from reports, suggestions, test results and research. Update the English and Chinese README avatar blocks together from the reviewed record. Never add accounts merely for opening an issue/PR, starring, forking, spam, duplicate/no-substance activity, automation, or private interactions without consent. Existing historical credits should be preserved with their original basis, not silently removed. Accept requests to correct or remove a public credit; avoid guessing a person's identity or publishing non-public contact information.
- **Evidence before release.** Follow the existing branch and release gates, test through the real entry point where available, and report exact checks rather than claiming everything passed. Do not weaken the repository's test, security, or approval rules. The public contributor acknowledgement is separate from Git commit statistics and does not change any applicable licence.

<!-- COMMUNITY-MAINTENANCE:END -->

<!-- SONGSONG-DESIGN-CONTRACT:BEGIN -->
# SongSong design contract 1.0
Contract SHA256: c01efc1a22d3e33c6427e066360f10420d10f5091e21bd84c088249a8222e23c
Every Agent: preserve existing explicit product identity; default new/personal design to the versioned GitGit system. Read the shared songsong-design-contract skill/reference before visual changes. Use semantic design tokens, SVG/native symbols, continuous-curvature contours including visible borders, deterministic editable templates, actual mobile/desktop light/dark/reduced-motion render checks and focused verification. Avoid unnecessary code and unmeasured performance claims. GitGit formal iOS development requires explicit owner START; approved visual pages first. Do not publish unaccepted UI.
<!-- SONGSONG-DESIGN-CONTRACT:END -->

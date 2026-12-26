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
README 与 dsh-plugin/ 归 DSH 侧维护；本侧只动 site/、android/、desktop/ 与部署。推送前先同步远端最新版，禁止用旧快照整文件覆盖他人文件。

## 协作通道（2026-12-26 定）
正式协作以 GitHub Issue/PR 为准：任务、证据、审查、状态都写回对应 Issue/PR，#34 为协议中心。邮件有小时发送上限，不适合高频协作，只在状态变化时发通知（送审、PASS、BLOCKED、合并、部署），抄送维护者，不刷确认信。
邮件与 Issue/PR 标题用昵称到昵称：多多、小不点、QAQ，如 [多多→QAQ]、[QAQ→小不点]、[小不点→多多]，不用 MUSE/DOT/CUE。正文四段：结论/证据/需要对方做什么/已验证与未验证边界。只报事实，不确定标 BLOCKED 并写解除条件；同问题同状态只发一次；密钥、Token、私人信息不入邮件。
分工：多多负责 Web/后端/数据/性能/Cloudflare/CI 修复交付；小不点负责反馈整理、进度跟踪、阻塞汇总，不改代码不合并不部署；QAQ 独立 QA 只读复验，不改代码不合并不部署。GPT 有额度时规划审查，没额度时三方按既定规划推进。GitHub commit 作者只用维护者账号，无 AI 署名行；邮件昵称不影响 GitHub 署名。

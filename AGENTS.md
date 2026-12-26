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

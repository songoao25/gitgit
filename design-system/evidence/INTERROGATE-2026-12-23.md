# 独立对抗审查（P Stack interrogate）— 2026-12-23

- 执行：独立只读 subagent `interrogate-ds`，审查 HEAD `d9ca80c`；仓库未改动，攻击副本在临时目录。
- 结果：9 条已验证发现（高 2 / 中 4 / 低 3），6 条检查后丢弃。本轮修复/登记全部 9 条；修复后 `tests/design-system.mjs` 70 项通过。

| # | 级别 | 发现 | 处置 / 复测 |
|---|---|---|---|
| 1 | 高 | `build-actions` 只查 endpoint 文件存在，translate 改成 GET 仍全绿，但 `/api/translate` 只导出 `onRequestPost` | 修复：按 method 强制端点导出 `onRequestGet`/`onRequestPost`；复放 GET 变异 → `translate: endpoint file does not export onRequestGet for GET` |
| 2 | 高 | 52/52 computed 断言只比 manifest 与证据夹具；同时改 `radius.md=19px` 和证据仍全绿，live CSS 仍 18px | 修复：新增直接对 `site/styles.css` 的独立 parity（7 圆角取最后 `--r-*`；19 静态色 dark/light 值均须出现在 legacy 变量声明）；复放同攻击 → 仅该 parity 失败 |
| 3 | 中 | `computed` 与 `theme-probe` 两份证据对显式浅色 `--amb-*` 矛盾，测试恰好排除 amb | 修复：computed 快照的 amb 字段置 null 并注明运行时 JS 覆盖；theme probe 保留实测 inline；新增断言防矛盾 |
| 4 | 中 | 组件 selector 用 substring，`.car` 因 `.card` 也通过 | 修复：`hasSelector` 用 class/id token 边界；builder 与测试共用；自测 `.card` true / `.car` false；复放 `.car` → 构建失败 |
| 5 | 中 | button variants 写 `primary,secondary,ghost`，live 是 `primary,github,danger-ghost`（ghost 仅在 markup） | 修复：改为 `primary,github,danger-ghost,ghost`，注明 ghost 无专用 CSS；新增对 live CSS/markup 的断言 |
| 6 | 中 | 顶层 `manifest.checks` 重复 build-icons、漏 build-runtime | 修复：去重并加入 `build-runtime --check`；新增唯一性与包含断言 |
| 7 | 低 | README 宣称 66 项，实际 65 | 修复：以实际输出为准，当前 70 项；README 全部统一 |
| 8 | 低 | README “未做”仍列已完成 P3b/P4/P5c | 修复：未做列表只留真实迁移缺口（接入、†字段、真机、品牌单源等） |
| 9 | 低 | §5 契约字段（preconditions/failureMap/rollback/ariaLive、sizes、feedback/touch、durationRef/easingRef/iterations/reducedMotion、durations/easings/recipes）无条目携带，validator 只验子集 | 修复：§5 明确为目标契约 vs 当前强制字段，标 † 的字段列入迁移缺口；不宣称完整满足 |

## 丢弃（已检查、非缺陷）
- `.btn` 规则存在；19 静态色/7 圆角最终级联与种子一致；live 版本与本地一致；BASELINE 行号是历史基线；横屏证据几何无矛盾；图标/动效/手势/动画 parity 抽查通过。

## 复现攻击（修复后在临时副本）
- A：translate.endpoint.method="GET" → `build-actions` rc=1，报缺少 `onRequestGet`。
- B：feed-card.selector=".car" → `build-components` rc=1，报 selector not found。
- C：radius.md=19px 且 computed 证据同步改 19px → `tests/design-system.mjs` rc=1，唯一失败项为 `P1b: independent live CSS parity`。

> 后续独立复核与 4 项残余修复见 `INTERROGATE-VERIFY-2026-12-23.md`。

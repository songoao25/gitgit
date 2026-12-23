# 独立复核（interrogate-verify）— 2026-12-23

- 复核 subagent：`interrogate-verify`，基线 HEAD `2832407`（72 项）；仓库只读、攻击在临时副本。
- 原 interrogate 9 项：R1–R4 之外的修复均验证通过；§5 † 披露存在但仍有 4 项残余缺陷。

| # | 残余问题 | 修复 | 复放结果 |
|---|---|---|---|
| R1 | API method 用原始 substring，注释里的 `export async function onRequestGet` 可让 GET translate 通过 | `build-actions` 新增 `hasHandlerExport`：先剔除 `/* */` 与 `//` 注释，再用 `^\s*export (async)? function|const <fn>` 匹配真实导出；测试独立实现同解析并断言 comment-only 不通过 | GET + 注释 export → `build_actions rc=1`，报 `does not export onRequestGet for GET` |
| R2 | live CSS 颜色只查值是否出现，末尾追加互换主题覆盖仍全绿 | 测试新增 `effectiveRootVar` 轻量级联：按主题选择器/`:root`/`html` + 特异性 + 源顺序求最终值（忽略 @media）；19 静态色与 7 圆角在 dark/light 均须等于 tokens；另加 swapped override 回归断言 | 追加 `html[data-theme=dark]{--muted:#59636e}` + light 反向 → `tests rc=1`，仅 theme-aware parity 失败 |
| R3 | `hasSelector` 非 `.x/#x` 回退 substring，bare `"card"` 可通过 | 非 class/id token 直接返回 false；测试增加 `.card true / .car false / card false` | selector=`card` → `build_components rc=1`，selector not found |
| R4 | §5 actions 写 `title{zh,en}` 且 `auth/optimistic/idempotency` 未强制 | §5 改为 `names{zh,en}`；builder 强制 names/auth(none|required)/optimistic(bool)/idempotency(string)，测试独立断言 18/18；其余未填字段保持 † | 删除 auth/optimistic/idempotency → `build_actions rc=1`，报 `auth must be none|required` |

修复后 `tests/design-system.mjs` 74 项通过；4 个复放攻击全部被拒。
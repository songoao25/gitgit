# 设计体系基线审计（2026-12-23，main 4a1041e / live 254）

只读扫描仓库，不含密钥/账号/私人数据。所有数字为本轮本地脚本实测（`wc -l`、`fs.statSync`、正则计数）；`node tests/guards.mjs` 已通过。目的：给“设计体系不再混乱”一个可复查的起点。

## 1. 规模与散落

| 面 | 实测 | 影响 |
|---|---|---|
| 文档 | DESIGN 293 行、COMPONENTS 370 行（24 处 `superseded`）、ICON 36、MOTION 51、SYSTEM 42、ANDROID 30、COLLABORATION 70；7 篇合计 892 行 / 113,220 B | 规范与事故记录混写，同一规则多版本；旧插件验收还写“原生 feed/四入口默认开” |
| `site/styles.css` | 6,107 行 / 302,024 B；行首自定义属性定义 230 条，166 个唯一名，22 个重名（`--bg` 10 次、`--border` 10、`--accent` 9、`--shadow` 9、`--glass` 6）；24 个 `:root`、46 处 `data-theme`、5 处 `prefers-color-scheme`、223 个 `@media`、16 个 `@keyframes`、113 个 `!important`；189 处十六进制色、101 处 rgb/hsl；两套圆角 `--r-*`/`--rad-*` 并存 | 同名令牌后被覆盖；视觉规则靠源码行号；一次改色/圆角必须全局搜 |
| 令牌值不一致 | `--muted` 有 4 种值（#7d8590/#59636e/#656d76/#9198a1，含环境覆盖）；`--star` 3 种；`--danger` 文档写 #cf222e、CSS 为 #f85149/#d1242f | 文档/实现已漂移；颜色对比度没有脚本计算过 |
| `site/app.js` | 8,476 行 / 476,115 B；`ICONS` 25 个内嵌 Octicons（16 网格）；`_ic` 24 网格 helper 仅有定义、无调用；51 处 hex（31 个唯一值）；38 处 `fetchTimeout(`；方向锁写死 `abs(dx)>10 && abs(dx)>abs(dy)*1.2`，而 MOTION.md 写 12px/1.4 | 图标不是可管理的 SVG 文件库；弹簧/阈值/待办意图/文案全埋在大文件里 |
| 首屏/品牌 | `site/index.html` 内联 2 个 `<svg>`（info 与 `ICONS.info` 重复）；品牌蓝紫渐变 #0265ff/#2b1ed7/#9144ce 同时出现在 styles.css、app.js、dsh-plugin/client.js、dsh-plugin/icon.svg、site/favicon.svg 五处；`dsh-plugin/icon.svg` 2,109 B vs `site/favicon.svg` 2,086 B | 同一品牌几何多处手抄，无哈希/许可登记 |
| 图标/资源生成 | `scripts/make-icons.py` 直接用 Noto Serif 字体绘制位图，并非读取 `site/favicon.svg` 生成栅格；ICON.md 仍称同源 | 两条产线，图标改动可能只改一边 |
| `dsh-plugin/client.js` | 623 行 / 37,031 B；内嵌 CSS 约 57 行；52+ 处 `--dsw-*`（宿主 token 方向正确）；4 处品牌 hex，另手抄 GIT_ICON_CLIP/渐变 | 插件 chrome 应继续用 DSH token；品牌/动效常量应来自同源生成而非手抄 |
| 验证门 | `.github/workflows/guards.yml` 只跑 `guards` / `server-behavior` / `feed-logic` 等，**未跑 `tests/dsh-plugin.mjs`**；无 schema/对比度/SVG lint/生成漂移/截图 diff 门；`guards.mjs` 存在大量版本号整段字符串 `includes` | 机制无法阻止新散落定义；字符串锁不能证明值一致 |

## 2. 已确认的文档/实现冲突（RFC 必须裁决）

1. **圆角令牌**：DESIGN v17 表是 8/12/16/20/24/28；COMPONENTS 顶部写“v27 起现行 10/14/18/24/28/32，旧值 superseded”；CSS 同时有 `--r-*`/`--rad-*`。
2. **图标网格**：DESIGN 写“24 viewBox、stroke 1.8 线性图标”；COMPONENTS/代码是 Octicons 16 网格。RFC 选定 UI 图标统一 Octicons 16，品牌/应用图标单独走 svg-icons；DESIGN 的 24 规则标历史。
3. **方向锁**：MOTION.md 写 12px/1.4；`GestureArbiter.lock` 实测 10px/1.2。RFC 要求先冻结实际值再做行为测试，改阈值须单独拍板与录证。
4. **默认入口/插件界面**：旧 `dsh-plugin/docs/ACCEPTANCE.md` 的“原生 feed、四入口默认开”已过时；v243/v252 实际为 webview + 顶栏/导航页默认开（PR #11 已补文档）。
5. **文档既是规范又是 changelog**：DESIGN/COMPONENTS 带 v17…v252 事故段，读者无法分辨现行和历史；本次 RFC 将旧 4 份标 LEGACY，后续生成文档/归档。

## 3. 未验证 / 本轮边界

- 本轮只做静态扫描 + `tests/guards.mjs`；未跑真实浏览器、Android 真机、触摸手势或性能测量。
- 未验证 DSH/Android 真机；对比度、SVG、schema、生成漂移目前无自动测试（待 P1–P5 建）。
- 不是所有重复都能/应立即删除：很多是主题覆盖/响应式覆盖/历史兼容；迁移须先 computed 对拍 + 截图 diff 0，再逐片删旧预算。
- 本轮不声称任何 100× 提升；性能/代码量改善以迁移前后的构建耗时、重复定义数、截图 diff、测试运行结果为准。

## 4. 采用 RFC 后的第一验收目标

- 新增散落定义（裸 hex/裸 duration/easing/裸 `@keyframes`/未登记 fetch）在 CI 有基线且只降不升。
- 生成器用零依赖 Node 生成 tokens/icon runtime，重跑 `git diff --exit-code` 为 0；三端产物来自同一源。
- 下次改圆角/图标/动效只改一个库并生成，不再同时搜 CSS、JS、插件文件；对比度可脚本复现。

## 5. P1a 种子带来的新证据（2026-12-23）

- **预启动回退 vs 显式主题（真浏览器已核实）**：无 `data-theme` 时 media-light `:root` 的 `--muted=#656d76`、`--star=#bf8700` 与显式 `html[data-theme=light]` 的 `#59636e/#9a6700` 不同；无 `data-theme` 的系统深色 amb 也会被后期 `:root` 改。**live v257 首屏实测（OS prefers dark，ego-browser）**：initial `data-theme=dark`、`pref=system`、muted `#9198a1`、star `#e3b341`——站端启动会写 `data-theme`，普通运行走显式主题，并非两套可见浅/深色；差异仅在 JS 未执行/尚未写 attribute 的预启动回退。tokens.css 生成物用 `:root:not([data-theme="dark"])` 保护 media-light，接入后需验证首屏无闪。证据 `evidence/live-v257-theme-probe.json`。
- **ambient 动态**：`--amb-a/b/c` 由 `app.js` L2635 运行时 `root.style.setProperty` 覆盖；`live theme probe` 显示只手动切 `data-theme` 不会重算 inline amb；tokens 里是 fallback，不参与 52 项静态 computed 等式。显式浅色最终 `#d7e5f6/#e9f0f9/#dde9f7`（不是 v28 的 `#eef2f7/#f6f8fa/#e8edf3`）。
- **对比度缺口**：`tokens/semantic.tokens.json` 的 15 组必过对（深/浅 30 例）全部达标；但次表面 `card-2` 上 accent(dark 4.06/light 4.45)、star(light 4.17)、danger(light 4.50 边界)、success(light 4.36) 低于 4.5。当前冻结实际值，不借迁移顺手调色；列为已知缺口后续单独拍板。
- **P1a 验证**：`node design-system/build.mjs` -> 29 tokens；`--check` 通过且能拒绝篡改（+1 字节即 drift）；两次构建字节相同；`tests/design-system.mjs` 10 项通过；未接入 site，不算视觉验收。

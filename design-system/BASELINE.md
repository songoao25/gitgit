# 设计体系基线审计（2026-12-23，main 4a1041e）

只读扫描仓库，不含任何密钥/账号/私人数据。目的：给“设计体系不再混乱”一个可复查的起点。

## 1. 规模与散落

| 面 | 现状 | 影响 |
|---|---|---|
| CSS 单文件 | `site/styles.css` 6107 行；`--*:` 变量声明 213 条，分布 21 个 `:root`；`@media` 223 处；`@keyframes` 16 个 | 令牌多处重定义，组件规则彼此覆盖；一次改色/圆角要全局搜 |
| 令牌重复声明 | `--glass` 12 次、`--text/--muted/--card/--card-2/--border/--bg/--bg-deep` 各 10 次、`--sheet/--shadow/--amb-*` 各 9 次；选择器重复：`.card` 57 条、`.rail-actions` 39 条、`#topbar` 30 条 | 同名变量后面的覆盖前面的，浅/深/移动/桌面断点错位极易回归 |
| JS 单文件 | `site/app.js` 8476 行；图标表 `ICONS` 整表内嵌（Octicons）；53 处 hex 色；38 处 `fetchTimeout(` 调用；`GestureArbiter` 阈值与状态逻辑散在其中 | 图标不是 SVG 文件库；请求/操作与 UI 混在一起；手势阈值和行为不可清单化 |
| 插件重复 | `dsh-plugin/client.js` 623 行，含约 99 条内嵌样式属性；与主站令牌/圆角/安全区各自维护 | 同一产品两处风格，改一端忘另一端 |
| 文档 | DESIGN.md 293 行、COMPONENTS.md 370 行、ICON.md 36 行、MOTION.md 51 行、ANDROID.md 30 行、SYSTEM.md 42 行；COMPONENTS.md 有 24 处 `superseded`；页面/插件文档仍有旧的“原生 feed / 四入口默认开”描述 | 同一问题多份“正本”，新旧规则冲突；实施者必须猜哪句有效 |

## 2. 已确认的文档/实现冲突（必须先定一个）

1. **圆角令牌**：DESIGN.md 的 v17 表是 8/12/16/20/24/28 六档；COMPONENTS.md 顶部又写“v27 起现行 10/14/18/24/28/32，旧 8/12/16/20/24/28 superseded”。实现 CSS 同时有 `--r-*` 与 `--rad-*` 等命名。
2. **图标网格**：DESIGN.md 写“24 viewBox、stroke 1.8 线性图标”；COMPONENTS.md 写“GitHub Octicons 16 网格官方路径（app.js ICONS）”。当前代码是 Octicons 16 网格内联，文档两套并存。
3. **组件状态**：DESIGN.md 仍把 `.btn` 的“按下 scale .92，apple-motion snappy 回弹”与 v252 的主站实现混写；MOTION.md 给出更多例外（marquee、loop、粒子），没有单一清单判定哪些可复现。
4. **入口/页面**：旧 dsh-plugin/docs/ACCEPTANCE.md 仍把“原生信息流 + 四入口默认开”当“本轮”事实；v243/v252 实际是 webview + 顶栏/导航页默认开，插件文档已靠本次补丁追平，说明文档无迁移机制。
5. **文档真相来源**：DESIGN.md 和 COMPONENTS.md 既当规范又当 changelog（带 v17…v252 事故记录），读者无法分辨“现行规则”和“历史决策”。

## 3. 未发现/未验证的边界

- 当前仓库没有独立的设计令牌包、图标包、组件源码包、机器清单或生成器；token 的“唯一来源”实际是 `site/styles.css` 里若干重复 `:root` 块。
- 没有自动检查能阻止新颜色/新图标/新 keyframes/新阈值继续裸写。
- 本轮只做静态扫描与本地测试，不含真机/真实触摸性能测量；不能据此声称 100× 或“全部验证”。

## 4. 采用本 RFC 后的第一验收目标

- 新增设计定义数量（裸 hex、裸 duration/easing、裸 `@keyframes`、裸 `<svg>`、未登记 fetch）在 CI 中有基线并只降不升。
- 令牌生成的 site/plugin/android 三端产物来自同一源且非空；对比度有脚本可复现。
- 下一次改动圆角/图标/动效时只改一个库并生成，不再同时搜 CSS、JS、插件文件。

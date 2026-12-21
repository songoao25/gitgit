# 液态玻璃选型（2026-12-21 定版）

以后网页版液态玻璃悬浮控件默认按此选型，不再重新调研。

## 选定

**主力：[bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass)**（7,460 星，MIT，2026-12-15 仍活跃）
- 已 star + fork 到 `songoao25/liquid-glass`（2026-12-21 回读验证）。
- WebGL2 折射透镜 + 弹簧物理，控件齐全：GlassButton / GlassTabs（选中透镜滑动，正是悬浮标签栏）/ GlassButtonGroup / GlassCard / GlassMenu 等。
- React 19 + Tailwind v4。**React 项目直接用原库**（copy `src/components/liquid-glass/` 或按其文档安装）。

**原生 JS 项目（无框架，如 gitgit）**：不引入 React，移植其技术路线原生实现——
`backdrop-filter: blur + saturate` 打底、inset 高光描边、镜面渐变、选中透镜 spring 滑动；
Chrome 额外可用 SVG 位移滤镜做折射（参考 shuding/liquid-glass 的 SVG shader 路线），
Safari/iOS 不支持 `backdrop-filter: url()`，必须降级到 blur+saturate+高光，不许破相。
gitgit 的实现见 `site/styles.css` v12 段，保留 MIT 署名注释。

## 候选对比（2026-12-21 实查）

| 项目 | 星 | 路线 | 框架 | 维护 | 结论 |
|---|---|---|---|---|---|
| bilalgursen/liquid-glass | 7,460 | WebGL2 折射+弹簧 | React 19 | 活跃 | **主力**：星最多、控件最全、效果最好 |
| rdev/liquid-glass-react | 6,978 | WebGL | React | 2025-06 后停更、仓 99MB | 不选：停更 |
| AndrewPrifer/liquid-dom | 2,625 | WebGPU | React/Three | 活跃 | 重型场景（3D 合成）才考虑，WebGPU 兼容面窄 |
| 0kzh/glisse | 2,593 | WebGL | npm 库 | 活跃 | 备选 |
| dashersw/liquid-glass-js | 2,024 | WebGL+html2canvas 采样 | 原生 JS | 2025-06 后停更 | 不选：靠 html2canvas 截图采样，性能与准确性差 |
| shuding/liquid-glass | 1,256 | SVG 位移滤镜 | copy-paste 18KB | 活跃 | 原生折射参考；Safari 不支持 backdrop SVG 滤镜，只作 Chrome 增强 |

## 性能注意

- WebGL 折射每控件一个上下文/画布，浏览器上下文上限约 8–16 个：悬浮控件控制在个位数，
  列表里每行一个玻璃钮是禁区，那种场景用 backdrop-filter 原生路线。
- backdrop-filter 本身也贵：同屏大面积 blur 控件 ≤3 个，动画只动 transform/opacity。
- 移动端优先降级：blur 半径 18–24px、saturate 1.6–1.8 已足够像，折射是锦上添花不是必需。
- 选中透镜滑动用等宽网格 + transform 百分比定位，不用 JS 量测 offset（gitgit 曾因此错位）。

# 液态玻璃选型（2026-12-21 二次定版，覆盖旧结论）

以后网页版液态玻璃悬浮控件默认按此选型，不再重新调研。
第一版选 bilalgursen 并手工移植，用户真机批评「像塑料、廉价」——
原因是移植只剩 blur+saturate 假玻璃，且 Safari 无折射。二次选型
不看星数，看真实效果与 iPhone Safari 能否真折射。

## 选定

**主力：[gentpan/liquidglass](https://github.com/gentpan/liquidglass)**（51 星，MIT，2026-11 活跃）
- 已 star + fork 到 `songoao25/liquidglass`（2026-12-21 回读验证）。
- 原理：用 SVG feDisplacementMap 弯折元素**自身像素**（普通 CSS
  `filter: url()`），Chrome / Safari / Firefox 全引擎真折射；不靠
  `backdrop-filter: url()`（仅 Chromium 支持，Safari 显示为空）。
- 原生 Web Components（lg-navbar / lg-segmented / lg-button / lg-dock…），
  零依赖，引擎 `lib/liquid-glass.js` 24.8KB + 组件 `lib/components.js` 61KB。
- 演示 hero（玻璃导航胶囊压在照片上）效果最接近 Apple，克制不花哨。
- 用法：两文件并排自托管，`<script type="module" src="/components.js">`
  后直接写 `<lg-navbar>`；玻璃压图片时给容器 `data-lg-backdrop="img"`。
- gitgit 已落地：底栏 `<lg-navbar id="bottomNav">`，引擎与组件 vendored
  在 `site/liquid-glass.js`、`site/components.js`（保留 MIT 头），
  接线 `site/glass.js` 同步选中态。注意 copy 层须与真实按钮同排版
  （两行图标+文字时覆盖 `.lg-nav__copy > span`），indicator 用半透明
  tint 不要白实心，否则塑料感回来。

## 候选对比（2026-12-21 实查，演示站本机网络超时，改看仓内演示图）

| 项目 | 星 | 路线 | Safari 真折射 | 结论 |
|---|---|---|---|---|
| gentpan/liquidglass | 51 | 自身像素位移+Web Components | ✅ 全引擎 | **主力**：效果克制、原生、体积小 |
| pavlonekrasov/liquid-glass-web | 34 | 物理建模+棱镜色散，React | ✅ 声称 | React 绑定，原生站不划算；备选 |
| weihdong/liquid-glass | 69 | GLSL SDF，单 HTML 37KB | ✅ 自绘背景纹理 | 色散过头彩虹边；只折射自控背景，任意 DOM 不行 |
| lzq20121022-tech/the-best-liquid-glass | 7 | WebGL2 Snell+色散 98KB | ✅ | 仓 128MB、太新太小众 |
| iyinchao/liquid-glass-studio | 905 | WebGL2/WebGPU | 部分 | 演示/调参台性质，非控件库 |
| samasante/liquid-glass | 707 | React 透镜 | — | React 绑定，2026-06 后未更新 |
| Glass-HQ/liquid-glass | 573 | WebGL2 worker+DOM 捕获 | ✅ 同像素 | 引擎极重（捕获整页 DOM），React，过度工程 |
| bilalgursen/liquid-glass | 7,463 | WebGL2 折射，React | — | 旧选淘汰：React 绑定+手工移植成塑料；React 项目仍可考虑 |

## 性能注意

- 位移滤镜只挂悬浮控件（个位数），列表行禁用；动画只动 lens 位置。
- backdrop-filter 大面积 blur 同屏 ≤3 个；与 SVG filter 同元素叠加
  在 Chromium 会溢出巨型光晕，二选一。
- 选中透镜对齐靠等宽网格，不用 JS 量测 offset。

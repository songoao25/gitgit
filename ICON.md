# gitgit 图标体系（v224 定版，v225 澄清）

> 定版：图标 = 蓝紫渐变底 + 白衬线 gitgit（小尺寸单 g）；其他地方只用衬线体 gitgit 文字，无蓝底。DSH 插件图标同此，插件内品牌文字无蓝底。

> 状态：**品牌图标未定版**。站内功能图标已定版（Octicons 16 网格
> 官方路径，见 COMPONENTS.md）；本文件只管品牌层
> （app icon / favicon / maskable / adaptive），不擅自定版、不改方向。

## 现状（2026-12-23 实测）
- 现行字形：三节点 git 图（蓝/白/金），源 `site/favicon.svg`，
  属 v42 方向 b 的微调版，事实采用、未经定版。
- v192 缺陷修复（不改方向）：PNG 四角曾烘焙纯白（圆角矩形在
  白底栅格化），Android/PWA 遮罩会露白角。现由
  `scripts/make-icons.py` 全幅底色重生成：icon-192/512、
  icon-180（apple-touch）、icon-maskable-512（字形进中央 80%
  安全圆）、favicon.ico（16/32/48）、Android launcher。
  manifest maskable 改指独立文件，background/theme 与图标底
  `#0d1117` 对齐。图标 URL 无版本，缓存只给 1 天（定版前禁 immutable）。
- 仍缺：Android adaptive icon（前景/背景/单色层）、各密度
  mipmap、iOS 深色/tinted 三态、自有 og:image 1200×630。

## 方向候选（交松松选）
- A 三节点 git 图精修（现行）：语义=分支/合并，最稳妥。
- B g 字母形 + 金星：语义=品牌字 + 星标。
- C 竖刷卡片栈：语义=刷 feed 的产品形态，差异化最强，
  小尺寸易糊需简化。
- D Octicons fork 字形品牌化：与站内体系同源，通用感强。
研究意见：C 产品语义独占性最好，A 最稳妥。仅意见，不定版。

## 定版规格清单（选定后一次配齐）
- 源：1024×1024，无 alpha、无预圆角（系统加遮罩），
  另备深色版与单色/tinted 版。
- PWA：192/512 any + 独立 512 maskable（安全圆 80%）。
- Android：adaptive 108dp 前景/背景分离（安全区 66dp）
  + monochrome 层 + 各密度 mipmap + roundIcon。
- Web：favicon.svg（prefers-color-scheme 双色）+ .ico +
  apple-touch 180。分享：自有 og:image 1200×630。
- 生成脚本单源 + guards 校验（尺寸/四角颜色/manifest 引用）。

## 验收标准
1. 16px favicon 可辨识；2. 圆形/squircle/圆角方/水滴四遮罩
无白角、无关键图形被裁；3. 深/浅/单色三态对比度达标；
4. 光学中心 Δ≤1px；5. iOS+Android 真机主屏幕截图验收；
6. 定版后才给 immutable 缓存或版本号 URL。

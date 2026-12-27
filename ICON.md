# gitgit 品牌与图标体系（v395 多色预案，维护者拍板）

> **默认黑白**：浅色白底黑字、深色黑底白字，跟随深浅自动切换。
> **品牌紫预案**：蓝紫渐变底 + 白衬线 **git**，设置里可切换并记住
> （`gitgit:iconPref`：mono 默认 / light / dark / brand）。
> 软件图标 = 衬线 **git**（与加载 B 品牌字体同源，字形不变，只换底色）；
> 品牌文字 = 衬线 **gitgit**，无底。两者不要混用。

## 各端同步
- 网页/官网：favicon、apple-touch、PWA manifest 按偏好切换
  （`icon-mono-light|mono-dark|brand.svg/png`、三份 manifest），
  下载页读同一偏好；跨标签页同步。
- 安卓：adaptive icon 默认黑白（`drawable` 白 / `drawable-night` 黑，
  前景字色反转），品牌紫为 `ic_launcher_brand` 备选资源；
  原生设置切换 activity-alias 由客户端侧接入，资源已备齐。
- iOS：PWA apple-touch 随偏好；原生备选图标
  `site/icon-ios-{mono-light,mono-dark,brand}-1024.png`，
  客户端用 `setAlternateIconName` 对应 mono-light/mono-dark/brand。
- 生成：`scripts/make-icons.py` 单源（Noto Serif ExtraBold）。

## 字体（品牌文字与图标同源）
- 字体栈：ui-serif, "New York", Georgia, "Songti SC", serif
- 字重 800，全小写，字距约 −2%，基线对齐，g 下伸部完整不裁切
- 本地栅格化用 Noto Serif ExtraBold（同粗细），SVG 用同字体栈

## 颜色
- 渐变 135°：#0265ff → #2b1ed7（55%）→ #9144ce；字白 #ffffff
- 蓝紫只进软件图标与封面氛围；站内界面保持 GitHub 中性色

## 图标规格
- 源：`site/favicon.svg`（git、800、squircle 透明角已烘焙，
  容器勿再套方形遮罩、勿直角裁切、1:1、overflow 不裁字）
- 生成：`scripts/make-icons.py` 单源产出 icon-192/512、logo.png、
  icon-180（apple-touch 全幅底）、icon-maskable-512（字宽收至
  安全区）、favicon.ico（16/32/48）、Android launcher、og.png
  （OG 是品牌面，用 gitgit 全字）
- 字宽：常规约 66%，maskable 约 52%（80% 安全圆内）
- 小尺寸 16/20/32px 仍用 git，不用单 g、不用 gitgit 全字
- 二维码中心徽标同 git 图标（蓝紫底白 git，≤13% 码宽，ECC M）

## 禁区
单字母 g 作图标、gitgit 全字塞进小图标、蓝底进站内品牌文字、
改品牌色、拉伸变形、描边阴影、Octocat 作品牌、直角容器裁切。

## 验收
16px 可辨识；圆/squircle/圆角方/水滴遮罩无白角无裁字；
光学中心 Δ≤1px；真机主屏幕与 DSH 侧边栏实装截图。
设计概览：screenshots/brand-overview-v3.png。

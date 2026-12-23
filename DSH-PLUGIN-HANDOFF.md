# gitgit DSH 插件交接（本地 DSH 开发）

仓库：https://github.com/songoao25/gitgit（MITNC-1.0 开源）
线上：https://gitgit.songsong.win

## 需求（松松定版 2026-12-23）
1. 入口与唤醒：DSH 开发时快捷唤醒 gitgit，多入口（顶栏按钮/侧边栏等），设置里自由开启/关闭，开发中及时唤醒直接调用。
2. 适配与规范：适配不同多尺寸浏览，按 DSH 官方标准规范开发成插件。

## 同步规则
- 本地 DSH 拉取 GitHub 仓库同步开发；所有更新及时推送 GitHub。
- 主站与插件同仓或插件子目录，避免分叉；改动回推后主站侧同步。
- 搜索政治脱敏、分享语言/二维码、侧栏几何、资讯半屏等主站体系不回退。

## 验收
- DSH 真实宿主内入口可唤醒、设置可开关、多尺寸适配截图。
- 按 DSH 官方插件规范打包/安装验证。

## Logo（v225 澄清）
插件图标用蓝紫渐变底 gitgit；插件内其他地方只衬线体 gitgit 文字，无蓝底。
SVG 源文件：`site/favicon.svg`（蓝紫渐变底＋白衬线单 g，小尺寸版）；全字母版 `assets/logo-master.jpg`，图标生成脚本 `scripts/make-icons.py`（产出 favicon/PWA/apple-touch/maskable/APK 图标）。DSH 插件旁图标直接用 `site/favicon.svg`，不要另画。

## Logo 定版（v226，松松拍板）
- 只全字版不用单 g；字体统一网页品牌：ui-serif, "New York", Georgia, "Songti SC", serif，字重 800。品牌文字所有地方含图标都这个样子。
- 蓝紫渐变底白衬线全字 gitgit 只作软件图标：网站 favicon/PWA、安卓 APK、iOS 主屏幕、DSH 插件图标。
- **DSH 侧边栏 gitgit 入口旁图标：把旧 fork 图标替换为新 logo 全字 SVG**，源文件 `site/favicon.svg`（全字、800、同字体栈）；PNG 版 `site/icon-512.png`，生成脚本 `scripts/make-icons.py`。
- 站内左上角衬线 gitgit 保持原样；其他地方只衬线文字，无蓝底。
- 图标容器规范（v229）：连续曲线圆角 squircle（macOS/iOS 规范，圆角约 22.37%，可用 corner-shape: squircle），**禁止直角裁切**；容器 1:1、overflow 不得裁字，g 下伸部完整可见。源文件 site/favicon.svg 已烘焙 squircle 透明角，直接放行勿再套方形遮罩。

# gitgit DSH 插件交接（本地 DSH 开发，v230 重新交接）

仓库：https://github.com/songoao25/gitgit（MITNC-1.0 开源）
线上：https://gitgit.songsong.win
品牌体系正本：`ICON.md`；设计概览：`screenshots/brand-overview-v3.png`

## 需求（松松定版 2026-12-23）
1. 入口与唤醒：DSH 开发时快捷唤醒 gitgit，多入口（顶栏按钮/侧边栏等），设置里自由开启/关闭，开发中及时唤醒直接调用。
2. 适配与规范：适配不同多尺寸浏览（窄窗/平板/桌面各自形态，拖动尺寸自适应切换），按 DSH 官方标准规范开发成插件。
3. 动画：苹果标准，跟手、方向锁定、可打断弹簧，禁硬切（见 MOTION.md）。

## 同步规则
- 本地 DSH 拉取 GitHub 仓库同步开发；所有更新及时推送 GitHub。
- 主站与插件同仓或插件子目录，避免分叉；改动回推后主站侧同步。
- 搜索政治脱敏（搜啥出啥、政治敏感零返回）、分享语言/二维码、
  侧栏几何、资讯半屏、国内代理降级、登录持久化等主站体系不回退。

## 品牌定版（v230，覆盖 v225/v226 旧说法）
- **软件图标 = git**：蓝紫渐变底（#0265ff→#2b1ed7→#9144ce）+
  白衬线 **git**，所有尺寸统一，不用单 g、不用 gitgit 全字塞图标。
- **品牌文字 = gitgit**：插件内标题/顶栏/关于只衬线体 gitgit
  文字，无蓝底；字体 ui-serif, "New York", Georgia, "Songti SC",
  serif，字重 800。
- **DSH 侧边栏 gitgit 入口旁图标（约 20–24px）**：旧 fork 图标
  替换为 git 图标，源文件 `site/favicon.svg`（git、800、同字体栈、
  squircle 透明角已烘焙）；PNG 版 `site/icon-512.png`，
  生成脚本 `scripts/make-icons.py`。直接用，不要另画。
- 图标容器：连续曲线圆角 squircle（macOS/iOS 规范，圆角约
  22.37%，可用 corner-shape: squircle），**禁止直角裁切**；
  容器 1:1、overflow 不得裁字，g 下伸部完整可见；
  源文件已带透明角，勿再套方形遮罩。

## 验收
- DSH 真实宿主内入口可唤醒、设置可开关、多尺寸适配截图。
- 侧边栏 git 图标实装截图（20–24px 可辨识、圆角连续、无裁字）。
- 按 DSH 官方插件规范打包/安装验证。

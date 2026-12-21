# gitgit 组件库正本

新页面只用库内控件/组件；偏离须在本文件「偏离登记」写理由。
令牌单源：`site/styles.css` 的 CSS 变量（颜色深浅两套、圆角、动效），
组件不写死颜色/半径/缓动。设计原则见 DESIGN.md。

## 令牌

| 类 | 令牌 | 说明 |
|---|---|---|
| 颜色 | `--bg --bg-deep --card --card-2 --border --text --muted --accent --glass --glass-border --shadow` | Primer 深浅两套，`html[data-theme]` 切换 |
| 圆角 | `--r-xs 8 / --r-sm 12 / --r-md 16 / --r-lg 20 / --r-xl 24 / --r-sheet 28 / --r-pill 999` | 同心：外 = 内 + 间距 |
| 曲率 | 连续曲率 squircle | 非胶囊非圆形全站适用：`corner-shape: squircle` 优先，JS 超椭圆 clip-path 兜底；胶囊/头像本身连续，不套 |
| 动效 | `--ease-smooth --ease-snappy`（+JS bouncy） | apple-motion 三弹簧，只动 transform/opacity |
| 安全区 | `--safe-top --safe-bottom` | 全屏页必加 |

## 控件

| 控件 | 类 | 规范 |
|---|---|---|
| 主按钮 | `.btn.primary` | 一屏至多一个突出主动作；高 ≥48 |
| 次按钮 | `.btn` | 次级动作；危险 `.danger-ghost` |
| 频道胶囊 | `.chip` + `.chip-indicator` | 指示器仅增强，未定位不可见、选中自带底色；同步定位+字体/resize 重测 |
| 标签胶囊 | `.topic-chip` / `.topic-link` | 可点进话题流 |
| 玻璃钮 | `.glass-btn`（`.icon-only`） | 顶栏头像/登录/信息，触控 ≥40 |
| 输入框 | `.search-box input` | 16px 防 iOS 缩放，focus accent 环 |
| 分段控件 | `.segmented` + `.seg-thumb` | 外 12 内 9 同心，滑块 FLIP |
| 页签 | `.profile-tabs` + `.tab-ink` | 下划线滑块 |
| Sheet | `#sheet` + 把手头 | 把手固定、下拉跟手、弹簧开合；详情只留轨外动作 |
| 侧边轨 | `.rail-actions .rail-btn .circle` | 收藏/分享/GitHub，图标 25、触控 ≥44、与文案不重叠 |
| 图标 | `ICONS`（app.js） | 24 网格、1.8 描边、圆角端点；选中填充未选中描边 |
| Toast | `#toast` | 一句话人话结果 |
| 骨架 | `.skeleton .sk-*` | 与真实版式同形，呼吸动画 |

## 组件

| 组件 | 类 | 规范 |
|---|---|---|
| Feed 卡 | `.card .card-inner` | OG 封面完整 2:1 + 作者/标题/简介/数据/topics |
| 封面 | `.media` / `.work-og` / `.sheet-cover` | OG→演示图→排版封面兜底链，绝不白块；连续曲率 |
| 主页头 | `.profile-head` 等 | 头像/获赞关注粉丝作品/关注钮；作品 OG 单列一行一个 |
| 作品卡 | `.work-tile` | OG 完整 + 标题简介数据 |
| 作者行 | `.author-row` | 头像/名/简介/获赞 |
| 详情 | sheet 内 | 钩子/封面/摘要（按系统语言 README）/链接行/Fork 主动作/次级行 |
| 海报预览 | `.poster-preview .poster-img` | 先预览，分享/保存图片/复制链接三动作；骨架+失败重试 |
| 空/错误态 | `.empty-state` 等 | 一句话 + 下一步/重试，人话原因 |
| 登录 sheet | 统一入口 | 官方 OAuth 说明、最小权限、待办回跳 |

## 文案规范

语气：大白话、短句、先说结果；不堆术语，不假装实时/等价。
中英术语表（改文案先查表，两版同步）：

| 中文 | English | 注 |
|---|---|---|
| 热门 / 今日精选 / 新项目 / 关注 | Hot / Today / New / Following | 频道名 |
| 收藏 | Save | = 真 Star，文案可说 Star |
| 分享海报 / 保存图片 / 复制链接 | Share poster / Save image / Copy link | 先预览再分享 |
| 项目官网 | Official site | homepage 根域名 |
| 在线演示 | Live demo | demo/play/app 子域、vercel/netlify/pages 部署、HF Spaces |
| 文档 | Docs | docs 子域或 /docs 路径 |
| 下载页 | Download | download/releases |
| 项目主页 | Project homepage | 拿不准的中性标注，不冒充官网/演示 |
| 中文 README / 原文 README（暂无中文版） | README / Original README | 按系统语言选版，无则标注 |
| 稍后看 / 不感兴趣 | Watch later / Not interested | 与 Star 区分 |
| 获赞 / 作品 / 喜欢 | Stars / Works / Liked | 获赞=作品 star 总和 |

禁用：把官网写成演示或反之；「实时推荐」（实际每小时池+本地排序）；
界面 AI 废话；示例数据用真实个人信息。

## 偏离登记

| 日期 | 偏离 | 理由 |
|---|---|---|
| 2026-12-21 | 兜底曲率模式封面/作品卡无阴影 | clip-path 会裁阴影，靠边框分层 |
| 2026-12-21 | 胶囊/头像不套 squircle | 半圆/正圆本身连续曲率 |

## 维护规范
- 每次更新部署上线，同批推送 GitHub 备份（见 OPS.md「备份推送」），失败明说。
- 新控件/组件/文案/圆角先登记本库再用；偏离登记理由。

## v20 智能媒体（2026-12-21）
- 媒体轮播组件：封面 2:1 连续曲率内横滑 scroll-snap，README 演示视频/GIF/截图优先、OG 卡片兜底末位；圆点指示+类型徽章（演示/视频/动图/截图/架构图/项目卡片）；视频静音自动播仅当前卡；横滑与竖刷方向锁定，滑动抑制点按详情。
- 详情媒体画廊：全部媒体横滑大图+类型标注，点图看原图。
- 智能标签：可自托管/一键部署/有在线演示/新手友好/活跃更新/开源免费，只凭 topics/deploy/homepage/license/pushed 真实依据生成，置于话题胶囊前。
- 媒体挖掘正本 site/functions/_lib/enrich.js extractMediaList（浏览器孪生 extractMediaClient）：过滤徽章/logo/赞助/头像/小图标，排序 演示视频>演示 GIF>大截图>架构图。

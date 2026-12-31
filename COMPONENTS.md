# GitGit Web 组件登记

控件按 [设计系统](DESIGN.md) 取用角色和曲线。新增形式先登记用途、状态、键盘行为与验证方式，偏离标准时说明原因、影响范围与期限。手势、过渡、取消和恢复见 [动效](MOTION.md)。

## 控件

| 控件 | 类 | 规范 |
|---|---|---|
| 主按钮 | `.btn.primary` | 一屏至多一个突出主动作；高 ≥48 |
| 次按钮 | `.btn` | 次级动作；危险 `.danger-ghost` |
| 频道文字标签 | 热门/关注/资讯 + 下划线 | 顶栏无渐隐遮罩、无箭头；桌面左栏列表行 |
| 标签胶囊 | `.topic-chip` / `.topic-link` | 自有标签与 GitHub topics 共用标签样式 |
| 圆形钮 | 登录/info/关闭 44×44 真圆 | 光学直径统一，光学居中 |
| 输入框 | `.search-box input` | 16px 防 iOS 缩放，focus accent 环 |
| 分段控件 | `.segmented` + `.seg-thumb` | 内外轮廓等距，切换保持连续 |
| 页签 | `.profile-tabs` + `.tab-ink` | 下划线滑块 |
| Sheet | `#sheet` + 把手头 | 把手固定、下拉跟手、弹簧开合；详情只留轨外动作 |
| 侧边轨 | `.rail-actions .rail-btn` | 头像+关注/星标/复刻/评论/分享，图标+数字直接浮，深浅同体系无遮罩 |
| 图标 | `ICONS`（app.js） | 语义、尺寸、状态按 Core.Icon 映射，保留来源许可 |
| Toast | `#toast` | 一句话人话结果 |
| 骨架 | `.skeleton .sk-*` | 与真实版式同形，呼吸动画 |

## 组件

| 组件 | 类 | 规范 |
|---|---|---|
| Feed 卡 | `.card .card-inner` | OG 封面完整 2:1 + 作者/标题/简介/数据/topics |
| 封面 | `.media` / `.work-og` / `.sheet-cover` | OG→演示图→排版封面兜底链，绝不白块；连续曲率 |
| 主页头 | `.profile-head` 等 | 头像/获星关注粉丝作品/关注钮；作品 OG 单列一行一个 |
| 作品卡 | `.work-tile` | OG 完整 + 标题简介数据 |
| 作者行 | `.author-row` | 头像/名/简介/获星 |
| 详情 | sheet 内 | 钩子/封面/摘要（按系统语言 README）/链接行/复刻主动作/次级行 |
| 海报预览 | `.poster-preview .poster-img` | 先预览，分享/保存图片/复制链接三动作；骨架+失败重试 |
| 空/错误态 | `.empty-state` 等 | 一句话 + 下一步/重试，人话原因 |
| 登录 sheet | 统一入口 | 官方 OAuth 说明、最小权限、待办回跳 |

## 文案规范

语气：大白话、短句、先说结果；不堆术语，不假装实时/等价。
中英术语表（改文案先查表，两版同步）：

| 中文 | English | 注 |
|---|---|---|
| 热门 / 今日精选 / 新项目 / 关注 | Hot / Today / New / Following | 频道名 |
| 星标 | Star | 标记项目 |
| 复刻 | Fork | 在目标账户创建仓库副本 |
| 分支 | Branch | 同一仓库的开发路径 |
| 分享海报 / 保存图片 / 复制链接 | Share poster / Save image / Copy link | 先预览再分享 |
| 项目官网 | Official site | homepage 根域名 |
| 在线演示 | Live demo | demo/play/app 子域、vercel/netlify/pages 部署、HF Spaces |
| 文档 | Docs | docs 子域或 /docs 路径 |
| 下载页 | Download | download/releases |
| 项目主页 | Project homepage | 拿不准的中性标注，不冒充官网/演示 |
| 中文 README / 原文 README（暂无中文版） | README / Original README | 按系统语言选版，无则标注 |
| 稍后看 / 不感兴趣 | Watch later / Not interested | 与 Star 区分 |
| 获星 / 作品 / 星标 | Stars / Works / Starred | 获星=作品 star 总和；主页页签 作品/星标/复刻 |

禁用：把官网写成演示或反之；「实时推荐」；
界面 AI 废话；示例数据用真实个人信息。

## 操作与恢复

详情、个人资料、评论与登录各自管理返回与焦点。切换账户或返回后，迟到的响应不能改写当前内容。未完成的操作显示进度，失败保留可用数据。刷新失败时可继续浏览并重试。

正文链接明确目的地。说明文件按当前语言显示，缺少译文时标明原文。受限信息给出原因与恢复方式。真实反馈只出现一次，轻提示避免遮挡底部操作和键盘焦点。

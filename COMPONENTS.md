# gitgit 组件库正本

> **历史规范 / LEGACY（2026-12-23 起）**：设计体系唯一入口为 [`design-system/README.md`](design-system/README.md)。本文件仅供迁移期查阅，不再新增或修改规范；冲突以 `design-system/` 为准。


> **现行正本（v143 清理）**：v111 起的条目 + MOTION.md 为现行规范；
> v20–v56 条目凡标 `superseded` 者只作事故/演进记录，**不得按其施工**
> （液态玻璃、顶栏渐隐/箭头、状态标签描边、收藏/喜欢文案、深色-only、
> 侧轨圆圈底等均已被后文推翻）。未标 superseded 的旧条目（硬约束、
> 提示体系）仍有效。新旧冲突以后文为准。

新页面只用库内控件/组件；偏离须在本文件「偏离登记」写理由。
令牌单源：`site/styles.css` 的 CSS 变量（颜色深浅两套、圆角、动效），
组件不写死颜色/半径/缓动。设计原则见 DESIGN.md。

## 令牌

| 类 | 令牌 | 说明 |
|---|---|---|
| 颜色 | `--bg --bg-deep --card --card-2 --border --text --muted --accent --glass --glass-border --shadow` | Primer 深浅两套，`html[data-theme]` 切换 |
| 圆角 | 阶梯 10/14/18/24/28/32/pill（v27 起现行；旧 8/12/16/20/24/28 表 superseded） | 同心：外 = 内 + 间距 |
| 曲率 | 连续曲率 squircle | 非胶囊非圆形全站适用：`corner-shape: squircle` 优先，JS 超椭圆 clip-path 兜底；胶囊/头像本身连续，不套 |
| 动效 | `--ease-smooth --ease-snappy`（+JS bouncy） | apple-motion 三弹簧，只动 transform/opacity |
| 安全区 | `--safe-top --safe-bottom` | 全屏页必加 |

## 控件

| 控件 | 类 | 规范 |
|---|---|---|
| 主按钮 | `.btn.primary` | 一屏至多一个突出主动作；高 ≥48 |
| 次按钮 | `.btn` | 次级动作；危险 `.danger-ghost` |
| 频道文字标签 | 热门/关注/资讯 + 下划线（胶囊频道 superseded，v42 起） | 顶栏无渐隐遮罩、无箭头（v128 删）；桌面左栏列表行 |
| 标签胶囊 | `.topic-chip` / `.topic-link` | 自有标签与 GitHub topics 同一套 Primer 风格（v132） |
| 圆形钮 | 登录/info/关闭 44×44 真圆（玻璃钮 superseded，液态玻璃已抛弃） | 光学直径统一（v118/v120），禁 squircle |
| 输入框 | `.search-box input` | 16px 防 iOS 缩放，focus accent 环 |
| 分段控件 | `.segmented` + `.seg-thumb` | 外 12 内 9 同心，滑块 FLIP |
| 页签 | `.profile-tabs` + `.tab-ink` | 下划线滑块 |
| Sheet | `#sheet` + 把手头 | 把手固定、下拉跟手、弹簧开合；详情只留轨外动作 |
| 侧边轨 | `.rail-actions .rail-btn`（无圈底，`.circle` superseded） | 头像+关注/星标/复刻/评论/分享，图标+数字直接浮，深浅同体系无遮罩（v136） |
| 图标 | `ICONS`（app.js） | GitHub Octicons 16 网格官方路径（v107 全量审计） |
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
| 星标 | Star | 禁「收藏/喜欢」（superseded，v21b/v42 术语定版） |
| 分享海报 / 保存图片 / 复制链接 | Share poster / Save image / Copy link | 先预览再分享 |
| 项目官网 | Official site | homepage 根域名 |
| 在线演示 | Live demo | demo/play/app 子域、vercel/netlify/pages 部署、HF Spaces |
| 文档 | Docs | docs 子域或 /docs 路径 |
| 下载页 | Download | download/releases |
| 项目主页 | Project homepage | 拿不准的中性标注，不冒充官网/演示 |
| 中文 README / 原文 README（暂无中文版） | README / Original README | 按系统语言选版，无则标注 |
| 稍后看 / 不感兴趣 | Watch later / Not interested | 与 Star 区分 |
| 获星 / 作品 / 星标 | Stars / Works / Starred | 获星=作品 star 总和；主页页签 作品/星标/复刻 |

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

## v20 智能媒体（2026-12-21）— superseded（媒体/标签见 v111/v115/v132/v136）
- 媒体轮播组件：封面 2:1 连续曲率内横滑 scroll-snap，README 演示视频/GIF/截图优先、OG 卡片兜底末位；圆点指示+类型徽章（演示/视频/动图/截图/架构图/项目卡片）；视频静音自动播仅当前卡；横滑与竖刷方向锁定，滑动抑制点按详情。
- 详情媒体画廊：全部媒体横滑大图+类型标注，点图看原图。
- 智能标签：可自托管/一键部署/有在线演示/新手友好/开源免费，只凭 topics/deploy/homepage/license 真实依据生成（活跃在 freshness meta 不重复），置于话题胶囊前。
- 媒体挖掘正本 site/functions/_lib/enrich.js extractMediaList（浏览器孪生 extractMediaClient）：过滤徽章/logo/赞助/头像/小图标，排序 演示视频>演示 GIF>大截图>架构图。

## v21 真实用户反馈（2026-12-21）— superseded（翻译见 v114/v141，收藏文案已废）
- 翻译切换钮 `.tr-btn`：卡片钩子行与详情摘要旁的胶囊钮（译/原文/译文/翻译中），仅当文本语言与系统语言不一致时出现。零额度链：本地缓存 → 浏览器内置 Translator API（端侧免费）→ MyMemory 免费接口（访客自己 IP 额度，只送公开简介文本）；译一次记住自动翻译，点原文关闭。失败人话提示可重试。
- 安装说明 sheet：`beforeinstallprompt` 被捕获抑制，绝不自动弹；入口常驻信息层与设置「添加到主屏幕」。文案定版：gitgit 网页加主屏幕即 App（优先），另有官方安卓 APK（win.songsong.gitgit，GitHub Release 直链）；同页附 GitHub 官方安卓 App（包名 com.github.android）镜像链接 Uptodown/APKMirror/APKPure/AndroidPot 多链接防挂，标注第三方非官方托管、XAPK 需安装器、核对包名签名自担。
- 新手引导 sheet：首次访问一屏（是什么/怎么刷/收藏即 Star/点头像/小词典），可跳过，只出现一次；信息层与设置可重看。术语人话注：仓库＝开源项目、Star＝收藏点赞、Fork＝复制到自己账号。

## v21b 定版修正（2026-12-21）— 部分 superseded（翻译零痕迹/限流 toast/频道层级已废；液态玻璃抛弃、星标/复刻术语仍现行）
- 翻译：不要翻译按钮。系统中文默认自动把英文简介/钩子/详情摘要译成中文展示；设置「自动翻译」开关+目标语言（跟随系统/中文/English）；译文旁小字「译文 · 原文」可切回，失败静默回退原文。零额度链不变（缓存→浏览器 Translator API→MyMemory 访客额度）。
- 用语图标 GitHub 化：爱心下线，收藏改「星标」，Fork 叫「复刻」；star/starOutline/fork/share 直接用 GitHub Octicons（primer/octicons，MIT）官方路径，星标选中金色填充。术语表：仓库＝开源项目、星标 Star＝收藏点赞、复刻 Fork＝复制到自己账号。
- 新手引导：苹果/GitHub 干净排版（居中字标+细线行+Octicons 圆钮），讲清刷/星标/复刻/点头像，可跳过只首次。
- 液态玻璃已抛弃（2026-12-21 松松定版，v112 删引擎）：纯 CSS 表面，禁再引入。
- 频道行层级：顶栏 z40+渐变底，卡片上边距 136px，OG 卡不压频道文字。
- 状态提示统一 toast 规范：一次性轻 toast、自动消失、不常驻、不占版面；限流等状态提示一律 toast，禁止常驻横幅占版面。
- 安卓：gitgit 官方 APK win.songsong.gitgit（android/ 源码入仓，keystore 不入仓），站内 /download/ 直链+GitHub Release 说明；GitHub 官方 App 多镜像+XAPK 教程同页。

## v22b/v50/v51 guards (2026-12-21) — superseded（封面定死尺寸/守卫条数已演进，现行见 v115+ 与 tests/guards.mjs）
- Cover spec fixed: near-full-width 2:1 (390px viewport => 354x177, top 132px under channels), demo fills, OG complete contain, rail room only on card-info (76px), never shrink media.
- Alignment: all buttons/list rows inline-flex center; measured icon/text center delta 0px (settings).
- Empty states: emptyState(icon,text,action) everywhere; bare dash forbidden.
- Terminology: zh 星标/复刻 everywhere incl. detail meta and works stats; Star/Fork only as gloss.
- Translation chain: cache -> browser Translator -> Microsoft Edge free -> Google free -> MyMemory, all visitor-IP, failure falls back to original with small 译 entry.
- Guards: `node tests/guards.mjs` (15 assertions) must pass before deploy.

## v23 圆角轮廓单源 + 光源规范 — 部分 superseded（玻璃透镜/iOS27 液态玻璃/顶栏遮罩已废；单轮廓原则仍现行）
- 一个控件只有一个轮廓：宿主 border-radius + corner-shape(squircle) 是唯一剪影；边框、clip-path、玻璃 surface、透镜高光边全部继承同一剪影，禁止内层再画一圈框（双层描边事故）。
- 玻璃 surface 覆盖宿主完整 border box（inset:-1px）、border-radius/corner-shape: inherit、承载唯一边框；宿主边框/背景透明。透镜 radius 必须读宿主实际圆角，禁止引擎默认值。透明 ghost 按钮不上透镜。
- 光源全局左上：玻璃 lightAngle -120；CSS 高光只用 --edge-hl 令牌（上边最亮、左边次之、下边微影），投影正下方 --drop。深浅两色令牌在 styles.css v23 块，禁止各组件自创高光方向。
- 频道指示器只填充不描边，选中胶囊边框是唯一轮廓。
- 封面近屏宽定死：手机左右边距 12px、严格 2:1、文案左缘对齐封面、侧轨只占信息区右侧 76px。
- 引导页光学居中：标题/术语/按钮组与 sheet 同中心（偏差≤1px），行图标与文字块垂直居中对齐。
- 翻译（v54/v110/v114）：每卡统一「原文/译文」小字切换（meta 行右端、四面一致），多引擎竞速+冷却+状态机，失败静默。
- 自适应背景：当前媒体主色（canvas 取色缓存，视频取首帧）混色整页，竖刷/横滑平滑过渡（@property 颜色过渡），深浅色混向主题底保证对比度。
- 标签限行：智能标签+topics 合并最多两行（80px），超出收起，禁止半截裁切。
- 竖刷顶栏遮罩：渐变+模糊+mask，上一卡文字在顶栏下自然淡出；卡片吸附节奏与封面位置统一。
- iOS27 令牌正本见 DESIGN.md「iOS 27 液态玻璃体系」；新组件先查令牌表，偏离登记。

## v24 feed 协调定版（2026-12-21）— superseded（频道胶囊轨道/侧轨圆/徽章玻璃已废）
- 频道轨道纤细：高 38（胶囊 34＋2 内距），轨道底 card-2 42% 透明，内阴影只 1px 2px；轨道/滑块/胶囊同为 999 胶囊＋corner-shape squircle 连续曲率，无 mask 伪影。
- 垂直节奏回第一版：顶栏区 118，封面再下偏 clamp(20px,7svh,68px)（390×844 封面顶 ≈177），信息块与侧轨共享下半屏，底部无大空档；侧轨右 14、底 30、圆 52、间距 17，与文案块对齐。
- 背景混色克制：取色向主题底混 70%（浅色 84%），三层光晕 alpha 58/46/34%，只做氛围不做色块。
- 徽章 11.5px 细玻璃、圆点 5px，标签胶囊高 34 智能标签底 10%。

## 硬约束（2026-12-21 松松质问规范为何仍混乱后定版）
根因：组件库只是文档，代码里 897 处硬编码（颜色 268/圆角 102/间距 527）各写各的，层叠覆盖越堆越乱。
强制：①圆角/间距/颜色只许令牌变量，字面量只许出现在自定义属性定义区；②页面模板只许库里已定义的类名（act-* 为 JS 钩子例外登记）；③tests/guards.mjs 扫描违规，红灯禁止部署。现存违规已机械令牌化清零（值不变、只换 var），新增令牌先登记再使用。字号/宽高走字阶与尺寸体系，不在本条扫描内。


## v26 定版 — superseded（深色-only 被 v28 推翻，玻璃透镜已废；轮播停留见 v128）
- 只深色模式，无浅色/跟随系统；首帧深底，theme-color/color-scheme/PWA 均深色。
- 频道滑块无玻璃透镜（防月牙伪影），胶囊同形裁切。
- sheet 顶角/分组卡/关闭钮圆角令牌统一，玻璃表面继承宿主轮廓。
- 智能自动轮播：图片 3.5s、GIF 约一遍 4.5s、视频播完切；手滑暂停一轮，滑走停。无 README 图时排版封面+卖点+安装命令+数据亮点轮播。

- v27 圆角阶梯：10/14/18/24/28/32/pill，分组卡 24、sheet 32、按钮 18、分段/胶囊 pill，连续曲率统一。（设置无外观/深色-only superseded，见 v28）

- v28 更正：深浅色都做，iOS27 规范（深提亮/浅阴影），外观跟随系统/浅/深，首帧无闪。

- v29 topbar (superseded，液态玻璃已抛弃、顶栏现行文字标签无遮罩): one floating liquid-glass shell (56px pill, squircle) = brand + scrolling channels (both-edge fade, no track/groove) + avatar/info; selected chip = single clipped pill indicator, no crescent. Directions weighed: Douyin text tabs / iOS27 integrated glass bar (chosen) / Primer header+segmented.
- v29 glass highlight: ONE top rim only (--edge-hl single inset, specular 0.16/1px); surface inherits host radius+corner-shape+clip.
- v29 icons: all GitHub Octicons 16 grid (github mark excepted), ladder 15/18/20/22, grid optical centering, currentColor dark/light.
- Feed patrol: .github/workflows/feed-patrol.yml every 30min, pool >55min stale re-triggers feed build (v175 phase-lock, see below).

## v39 媒体兜底 + 数据行（2026-12-21）— 部分 superseded（手机隐藏复刻数已废，侧轨现行见 v136）
- 媒体兜底 `.slide-fallback`（`.fb-owner/.fb-name/.fb-hook/.fb-lang`）：每张轮播 slide 自带排版兜底组（作者/项目名/钩子/语言居中成组），位于媒体之下。加载中与失败态显示兜底，绝不空渐变；媒体加载成功淡入覆盖且兜底隐藏（contain 留边不露字）；单张失败保留槽位显示兜底，圆点/索引不变。视频以 loadeddata 为加载门。旧卡级 `.media-fallback` 已移除（曾被轮播不透明渐变盖住）；作品卡 `.work-fallback` 不变。
- 数据行 `.stats > span` / `.stat-star` / `.stat-fork`：图标+数字同为 inline-flex 单元、nowrap 不折行、整行 align-items center 同基线；手机 ≤520 仍隐藏复刻数保一行。
- 守卫：tests/guards.mjs v39 十三条（兜底嵌入位置/隐藏/破图保槽且末规则胜出/加载后出错兜底回来/视频门无死 poster/缓存结算/长名截断/手机隐藏复刻/数据行不折），独立审计变异负向测试逐个验红。

## v40 侧轨/媒体距离控制（2026-12-21）— 部分 superseded（顶栏箭头占位/渐隐/分页模型已删 v128；限流代理仍现行）
- 手机侧轨绝对定位底锚（4×64＋3×10＝286），媒体舞台 flex 下探到信息栈；信息栈短（标题/钩子一行、无摘要、标签一行）时星标钮爬上媒体底边重叠。
- 结构修复：手机 `.card-info` min-height 298（侧轨 286＋12），舞台让位；媒体底→侧轨顶间距恒 30px（≥12），与文案长短无关。侧轨钮定高 64。
- 横屏手机：标签隐藏、圆钮 40、侧轨 178，信息栈预留 190，间距 24。平板侧轨为信息下静态行、桌面侧轨隐藏，均无重叠面。
- 主页页签限流根治：已登录或 auth 未知一律走 `/api/profile` 用户令牌代理（未知态判未登录曾漏走 60/时直连）；仅代理 401 证明无会话才直连；已登录代理失败不回退直连，缓存/池兜底且不显示限流文案/toast。服务端回 per-section ok 标志，失败段不伪装空列表覆盖缓存复刻/星标。
- 顶栏右组钉死：箭头占位保留（visibility 非 display）、右组 margin-left:auto、头像钮定宽 44、频道/页签选中不改字重，切换时头像/信息 x 不变。
- 匿名统计：Analytics Engine 数据集 gitgit_events，只记 visit/login/star/fork 总次数（事件名+计数），不存个人信息/账号/仓库/IP；访问每会话 beacon 一次，登录/星标/复刻服务端成功时记。查看：Cloudflare 后台 Workers & Pages → Analytics Engine → gitgit_events（SQL 按 blob1 分组计数）；访问量另可看 zone Analytics。隐私说明在关于/设置。
- 频道分页模型：整胶囊分页、箭头翻页、滑动停稳左缘对齐页首、已完整可见的标签点击不滚动、右组钉死；顶栏实底主题色、控件实底无模糊（防滑动白雾）；头像图 36 在 44 钮内同心。
- Primer 选中/强调体系（v41，松松批蓝色描边怪）：强调标签（智能标签/来源标）= accent-muted 浅底（--accent-muted 15%）+ accent 字 + 透明边框，无蓝描边无圆点；中性选中（频道/分段/导航）= 中性实底无彩边；页签选中 = 文字色下划线；主操作 = accent 实底白字；星标选中 = 金色填充图标 + 中性边框。蓝色描边只留 focus ring。
- 二级页顶栏标题真居中（v41）：.profile-topbar 用 grid 1fr/auto/1fr，左右钮宽度不等不挤偏标题；长名省略号。
- 顶栏频道文字标签（v42，抖音/小红书规范）：手机/平板频道为纯文字标签，选中=全强度文字+滑动下划线（指示器复用），自由横滑，边缘渐隐 mask + 箭头双提示可滑；无胶囊永不半截圆角。桌面左栏保持列表行选中底。分页拟合模型已删。
- 二级页面模板（v42）：标题（顶栏 16/800 居中或 sheet h2 22/750）→ 副题 muted 15 → 区块题 17/800（发现/安装/星标分组）→ 分组标签 13/700 muted（设置/详情）→ 分组卡 r-lg → 行 52px 图标 21 muted + chevron → 主按钮 accent 实底、次按钮 card-2 描边、ghost 仅取消/跳过。安装/引导/登录/信息/设置/发现/搜索/历史/主页全部套此模板。
- README 三态标识（v42）：中文版=「中文 README」，机器翻译落地后=「已翻译」，原文无翻译=「原文 README（暂无中文版）」；翻译失败/关闭保持原文标识。
- 文案术语唯一来源（v42）：星标/复刻/稍后看/作品/获星/关注/粉丝；英文 Star/Fork/Watch later；禁收藏/喜欢/稍后再看/中文混 Star。守卫锁定。

## 提示体系（v44，iOS 27 / GitHub Primer 口径）
- 静默降级（默认）：限流、实时补流失败、翻译失败、封面加载失败——不弹窗不 toast，用缓存/池子/原文继续。
- Toast（实底不透明胶囊，底部安全区上方，2.6s）：用户刚完成动作的确认（已星标/已复刻/已复制/已放进稍后看）与可重试的动作失败。
- 内联：页面级空态/错误用 empty-state 组件（图标+人话+动作），不借 toast。
- Sheet：需要决策时（登录、复刻确认、分享预览），不做纯提示。
- 禁止：限流提示、重复关闭、蓝色描边强调、半透明玻璃 toast。

## v47 顶栏不覆盖体系（2026-12-22）— 部分 superseded（渐隐材质/状态标签描边已废 v128/v132；分区不叠层仍现行）
- 事故：品牌首字母 g 左下被切、热门下划线左端尖角、今日精选被渐隐裁。共同根源＝遮罩/裁切层盖在活控件上面。
- 规矩一 分区不叠层：手机/平板顶栏四列 grid（brand｜channels｜more｜actions），每控件只占自己列；禁负边距、禁跨区绝对定位。控件之间物理上不可能互相覆盖。
- 规矩二（v48 修订，松松修正：渐隐材质本身是对的）：右缘恢复线性渐隐模糊材质（linear-gradient + backdrop blur + 线性 mask，无圆角/椭圆轮廓、无硬截断），只在频道列内、pointer-events none；左缘永无遮罩，下划线圆头不被渐隐成尖角。选中标签+下划线停靠安全区（右内缩 60px）避开渐隐，用户把选中项滚进渐隐区时材质先自行淡出，永不吃选中字。
- 规矩三 字形呼吸边：文字区预留内边距（品牌 padding 4/3/6、频道条 scroll-padding 6），衬线字下伸部/下划线端点永不贴裁切边；外壳 overflow visible。
- 规矩四 选中安全区：渲染/点击后选中标签+下划线必须完整停在频道列内（6px 内缩），不半截压在邻区下。
- 守卫：tests/guards.mjs v47+v48 条（grid 分区/频道条本体无 mask/右缘线性渐隐无圆角/选中避让/品牌呼吸边/外壳不裁/下划线胶囊无 clip/禁负边距/安全区/滚动内缩），红灯禁部署。以后任何顶栏改动先过这些条；新控件进顶栏必须先分到列，拿不到列就先改分区，不许叠。
- 项目标签（v48，GitHub topic 规范）：topic=蓝色填充胶囊无描边无 # 前缀，hover 反转为 accent 实底白字；对比度深色 #79c0ff/#0b1c35=8.77:1、浅色 #0550ae/#ddf4ff=6.68:1（WCAG AA 小字）。状态标签（活跃更新/开源免费等）≠topic：中性 card-2 面+描边+状态圆点+text 字色，一眼区分。详情受众标签与外链 chip 同中性系。

## v52 资讯配图 / 媒体标注 / 评论半屏 / 图标文案 / 历史路径 / 加载 — 部分 superseded（资讯卡阅读原文已废、侧轨投影已删；评论半屏/历史单路径仍现行）
- 资讯配图：RSS 内嵌图优先（media/enclosure/content img 最大 srcset），缺图抓原文页 og:image/twitter:image（限并发 6、6s 超时、只读 head 256KB、边缘缓存 1 天、过滤 logo/favicon/追踪图/svg）；资讯卡与项目卡同骨架（媒体舞台+来源行+标题 2 行+摘要 3 行+阅读原文），不重复芯片。
- 媒体标注诚实：演示/截图/架构图只凭 alt/URL 强证据，其余一律「配图」，信息页标「介绍」不标演示；旧池前端按 URL 重分类（旧默认截图不采信，alt 证据的演示/架构保留）。图库题「项目图片」。
- 评论半屏：抖音式 64dvh sheet 永不全屏（上滑不展开），标题只「评论」+数量，列表内滚、输入栏钉底，空态一行紧凑文案不占满。
- 图标：全站尽量 GitHub Octicons 16 网格（菜单/铃铛/齿轮/搜索/书本/关闭），不混描边系统、不重复字形（发现=指南针、引导=书本）。
- 文案：仓库（非项目混称）/星标/复刻/稍后看/作品（主页页签）/资讯/通知，中英同步，禁演示图统称（用项目图片）。
- 历史单一路径：菜单（桌面导航同）→ /library 页签（历史/稍后看），设置不再重复入口，返回回来源处。
- 加载：GitHub Primer 式 spinner（单弧+muted 轨 1s 线性），骨架卡与页面加载必带可见文字标签，用户一眼分得清在加载。
- 页面体系（v52 审计）：二级页自带顶栏，不再继承信息流顶栏让位（顶部大空白根源，实测 72–90px→14–20px）；统一 safe-top+6、左右 16、首区块题上距 14；发现/通知页手机隐藏信息流顶栏（曾盖住标题）；媒体类型徽标只在该图真加载后显示，不给排字兜底乱标；历史不记资讯卡。
- 侧边按钮（v52 松松定版）：去圆圈底，抖音式图标 28 + 数字/词直接显示，图标带柔和投影保可读，按压缩图标本身；星标选中金色图标。

- 标题文案（v56）：历史（非观看历史）/稍后看/个人主页/发现/通知/设置/新手引导，全站菜单与页题同名；状态标签改纯文本 meta 进数据行，topic 小号 Primer 一行封顶，禁胶囊堆叠。

## v111 智能混色 + 图片尺寸体系（2026-12-22）— 部分 superseded（舞台尺寸见 v115/v141，混色见 v119/v131 边界）
- 取色：48px 中心裁剪采样，饱和/中心/明度加权，近白近黑降权（白底 OG 不再洗出脏灰）；色相分桶，三色强制色相距 ≥30°，不足类比色补；中性图走干净蓝灰中性色板。
- 调色：HSL 明度/饱和按主题与角色钳制（深 L .21/.165/.125，浅 L .895/.925/.95），禁止 RGB 向黑白混（发脏根源）。
- 混色：整页三层光晕（左上主/右上次/底部深）+ 顶部渐变，舞台阴影带主题色，letterbox 模糊图深浅分开（浅色提亮降饱和，不再暗带）+ 色板面纱。
- 跟随：竖刷与轮播横滑都按滚动分数实时插值色板（手指锁定），停稳 @property 720ms 交叉淡化；资讯卡同样取色。
- 尺寸：舞台 aspect-ratio 跟当前图真实比例（钳 1.0–2.05，OG 2:1、截图 16:9、信息页 8:5），max-height 54svh 封顶，不硬撑大图；余高作呼吸区由氛围填充。

## v114 成体系重构批（2026-12-22）
- 手势统一仲裁 GestureArbiter：sheet>轮播>频道横滑>下拉刷新>竖刷；单指针所有权、方向锁 12px/1.4 倍、速度样本共享、新触摸抓当前动画值可打断；频道横锁可从未提交的下拉 claim 偷取。
- sheet 单动画状态机 closed/opening/open/dragging/closing：springSheetTo 唯一动画器，任意 pointerdown 抓 live Y 取消弹簧，关闭中重开从当前位置续，不跳变。
- 混色插值 HSL 最短色相弧 + smoothstep，中性端点保色相只淡饱和，禁 RGB 直线插值（中点发脏）。
- 翻译状态机：元素 idle→pending→done/failed（dataset.trState）；in-flight 按缓存键去重；代次 token 防旧完成覆盖新 wire；引擎注册表 TR_ENGINES（Edge/Google 竞速+10 分钟冷却，MyMemory 兜底），禁 window 散变量、禁竞速后重复重试。
- pending 意图注册表 PENDING_INTENTS/PENDING_RESUME：star/fork/follow/following/me 统一保存/校验/恢复分发，执行前清除恰一次；禁散落 store.set("pendingAction")。

## v115–v122 收口（2026-12-22 反回顾）
- v115 舞台单体系：按图比例钳 1.0–2.05、封顶、删写死高度层叠；v116 纵向节奏 spacer 2:3；v117 内容密度 sparse/normal/dense 联动舞台字阶行数；v121 字标封面单独收高 1.6/38svh。
- v118 圆形单源 44 真圆禁 squircle；v120 顶栏双钮光学直径统一；v119 手势区 touch-action 无祖先否决+混色同心光晕四周均匀。
- v122：顶栏渐隐初始完整、用户真划才渐隐（边距 padding 10/fade 36）；手势仲裁优先级入仲裁器（sheet>轮播>频道>下拉>竖刷）；资讯清洗裸 URL/Points/Comments 原始文本（服务端+客户端双门）；深浅侧轨同体系无圈底、阴影同步；竖刷性能滚动期关重绘（大阴影/backdrop/will-change）。
- 圆角阶梯现行 10/14/18/24/28/32/pill；图标 Octicons 16；液态玻璃禁引入。

## v125 二级 PageShell / sheet 返回栈 / 状态分离 / 池瘦身（2026-12-22）
- PageShell 单源：profile/settings/search/library/discover/notifications 全走 pageShell()（back|居中题|actions 同 grid、同 wrap、安全区同节奏），禁各页手拼 header/page-head。
- sheet 返回栈：sheetStack 压栈（html/mode/full/scroll/reopen），close/backdrop/Esc 先弹回上一 sheet（恢复重接线 sheetRestoring 防重复压栈），最后一关才落回 feed；详情/评论 reopen 重渲染。
- 状态三分离：loadingState/emptyState/errorState（data-state 标记），错误必带重试、空态不冒充失败；搜索/发现/通知/评论/主页/历史失败全走 errorState。
- 池瘦身 slimPool：summary 420、topics 6、media 5、删可派生 url/enriched_at/last_seen/空字段、media raw 前缀压 "@path" 前端展开；模拟 762KB→586KB raw、232KB→196KB gz。池仍归 Actions，本地不推 feed.json。

- v130 桌面断点体系：画廊只为已加载媒体占位（未加载/失败不留空白，标题随之隐藏，全端同一规则）；右侧详情栏 ≥1024 常驻，宽度阶梯 316/360/400/440，左导航 220→252；桌面舞台弹性填高、信息锚底；平板舞台封顶 58svh。
- v131 独立卡片边界体系：全卡片类表面（feed 媒体/资讯/作品/作者/分享/设置/菜单/画廊/sheet 封面/骨架）共用 --card-edge 1px 边框 + --card-face 卡面（amb 微染 --card，与页面 wash 可分）+ 边缘高光/克制投影；ambient 光晕只做边界之后的氛围，永不替代边界；滑动期只去阴影、边框不撤。深浅/手机/平板/桌面同一规格。

## v132–v133 资讯分流/标签/全站审计/动效（2026-12-22）
- v132：资讯走独立 renderNewsRail，项目组件零乱入；自有标签与 GitHub topics 同一套 Primer topic 风格。
- v133：通知路由 /notifications 直达不 404；桌面二级页右栏隐藏不遮挡；资讯稍后看统一 toggleLater+旧嵌套兼容；评论/通知/搜索查 res.ok、401 走 sessionExpired、搜索 token 防竞态、IME 回车不误发；设置多选项 segmented 换行不裁切。
- 动效：禁硬切，右栏换条目 rail-in 淡入上移、同条目重绘不重播，二级页 view-in；完整提示词见 MOTION.md。

## v137 未完批收口
- pending 全入口：star/fork/follow/following/me/comment/notifications/settings/home 统一注册表，登录回来恢复原意图。
- 星标回显分页至 1000（>300 不丢）；主页 repos/starred 分页至 300，作品数用 public_repos 口径。
- 历史/稍后看分页 30/页 + 清除；界面语言 system/中文/English 手动切换持久化。
- 发现页刷新按钮+10 分钟 TTL+强制刷池；feed 虚拟化窗口 28 卡、远卡折叠 spacer 保滚动。
- README 全元素：安全 GFM 渲染（徽章/链接图/picture/表格/任务列表/alerts/details/kbd/相对链接），详情异步加载原文，摘要兜底。

## v139 无障碍/安全/超时审计批（2026-12-22）
- 语义：全站一个 main 地标，二级视图 section+aria-label；feed 不再 aria-live 播报整卡；viewport 允许缩放（双击防缩放靠 touch-action）；skip-link 键盘聚焦才出现。
- sheet 焦点：打开移焦、Tab 陷阱、返回栈弹回重聚焦、最终关闭还原打开控件焦点。
- 死代码：液态玻璃 SVG refract/lens 滤镜与 backdrop url() 全删，禁回潮。
- 安全/缓存：site/_headers（nosniff/referrer/permissions/frame/COOP），版本化 app/css immutable，sw no-cache；canonical 补齐；manifest orientation any（手机/平板/桌面同装）。
- 网络：auth/star/fork/follow/comments/news/notifications/README 关键请求统一 fetchTimeout，弱网不无限挂起。

- v140 死代码/CSP：删 157 条死 CSS 规则（#bottomNav/液态玻璃 lg-*/channels-fade/heart 等）+41 死变量+死 keyframes+2 死 JS 函数，注释只留首行标记；styles.css 272→216KB、app.js 274→257KB。CSP 白名单入 _headers：script-src 'self'+主题内联脚本 sha256（无 unsafe-inline，内联 onerror/onload 全改 data-err/data-load 捕获委托），connect-src 只放 GitHub API/raw+三翻译引擎，img/media https:（README 配图任意源），object/frame none。

## v141 审计批（2026-12-22）
- 字标封面舞台多端同体系：≥700 不再 flex 拉满，aspect 1.6、封顶 46svh、整组居中、字标放大（clamp 38–56）；手机 38svh 不变。禁桌面单独拉塔。
- PageShell 动作按钮统一胶囊：高 36、pill、13.5px（刷新/清除历史等），与返回钮同行同高体系，禁大矩形 ghost。
- 分段控件选中态：text 实底 + bg 字（深浅自动翻转），禁深色下黑底黑边。
- 翻译切换标签=当前状态：显示译文时写「已翻译/Translated」，点还原原文后写「原文/Original」，再点切回。禁写动作词「译文」。
- 发现页频道/话题/语言芯片统一 pill 圆角。
- v142 缓存解毒：并行部署竞态下 CDN 把旧 styles 以 immutable 缓存到 ?v=141 URL，升资源版本换 URL；发版回读必须验 styles 内容含新标记，不只验 index 版本号。

## v143 文档清理 + 部署串行（2026-12-22）
- COMPONENTS 旧条目清理：v20–v56 过时条目标 superseded 并指向现行条目，顶部加现行正本声明；控件/文案表同步现行（文字标签频道、44 真圆、无圈侧轨、星标/获星）。
- 部署串行防竞态：唯一入口 `python3 scripts/deploy-serial.py`，flock 独占锁覆盖守卫→部署→回读（验 styles 内容标记）→推送全程，第二路排队不并行；`push_repo.py` 直跑取同一把锁。禁绕过脚本直接 wrangler deploy / 并行部署。版本号与 styles 标记同批升，脚本断言一致才部署。

- v145 README 任务列表：正文/引用块/嵌套/续行全渲染 GitHub task 行（checkbox+深度缩进）；卡片/详情/右栏摘要兜底走 plainMdText 剥任务/列表/引用/标题标记，enrich 池摘要同规则，永不露 `- [ ]` 原始文本。

- v146 审计批：字标舞台全尺寸真 1.6 比例（宽由高上限推导、居中，禁拉伸空塔）；发现页频道/语言芯片统一 pill 真圆角，话题芯片保持 Primer 24px。

- v147 审计批：服务端 logout/following-feed fetch 全加超时（弱网不挂起）；桌面账号行只显示真实头像（initial fallback 有图必隐藏，量测断言）；PageShell 动作胶囊 corner-shape round 真圆角。

- v148 单头像体系：全站头像 initial fallback 只在无真图时显示（有 img 必隐藏，含侧轨/作者/主页/账号行），禁重复头像。

- v149 审计批：卡片摘要语言一致（中文界面优先 summary_zh，英文界面只用 summary/description，禁串中文摘要）；DESIGN/OPS 液态玻璃与星标 300 旧口径标 superseded/更新。

- v150 安全外链体系：用户/上游可控 href 全走 safeHref（只放 http/https，裸域名补 https://，协议相对补 https:，javascript:/data:/vbscript:/控制字符走私拒绝）；homepage/deploy/资讯原文/键盘 O/fork 跳转同体系，README readmeResolve 同步硬化。
- v151 安全媒体体系：上游可控 img/video/CSS url 全走 safeMedia/mediaSrc/cssMediaUrl（只放 http/https，协议相对补 https:，其余 scheme/控制字符拒绝）；CSS 背景禁 `url('${esc(u)}')` 拼串（HTML 实体解码后单引号可逃逸注入声明），必须 JSON 编码封口；无效媒体透明占位经 data-err 移除，头像首字母/字标兜底恢复；封面链/混色探针/预加载同门。

- v152 README 引用体系：引用式链接/图片/徽章 `[txt][id]`、`![alt][id]`、`[![alt][s]][h]` 全支持，定义行收集不渲染；代码段与已生成链接/图片占位封口后才跑强调与裸 URL 自动链接，禁嵌套 a、禁代码内链接化；裸 URL 尾随标点不入 href。

- v153 README GFM 完整性：脚注 `[^id]` 按首次使用编号、定义文末成节；Setext 标题（`===`/`---`）与 ATX 同体系，标题生成 GitHub 式 slug id，`#anchor` 链接站内跳转不新开页；安全内联 HTML（`<a href><img></a>`/`<img>`/strong/em/br 等白名单，href/src 仍走 readmeResolve/safeMedia）；www/邮箱/尖括号自动链接；下划线强调不误伤 snake_case；表格 `\|` 与代码段内竖线不拆格、分隔行对齐生效、短行补齐；波浪线围栏与变长围栏；引用/脚注集合每份 README 重置，禁跨仓库串定义。纯文本摘要同步剥脚注/引用定义/Setext 下划线。

- v154 README GitHub 余项：@提及/@组织团队、#issue 与 owner/repo#issue、40 位 commit SHA、emoji 短码、行内/块级数学公式、转义标点、HTML img width/height/align、picture 深浅色 source 按主题切换、HTML/裸链视频、alert 同行文字、有序列表 start、缩进代码块、硬换行、代码围栏语言标；纯文本摘要同步剥公式/转义且不误伤 snake_case。

- v155 README 语言体系：选版跟手动界面语言/翻译目标，不跟系统语言（系统中文+英文界面禁选 README.zh-CN.md）；本地化变体（en/zh/ja 等）优先、默认 README 兜底、内容语言实测不符则整篇 README 翻译（代码/链接/表格结构封口保护），标签 localized/translated/original 三态准确，原文/译文切换整篇生效；详情缓存按语言隔离，docs/ 下本地化 README 相对链接按其目录解析。

- v156 本地状态自愈 + 资讯抓取安全：localStorage 全部读路径类型校验/清洗/封顶（字符串集合、口味表、历史/稍后看条目、推荐/翻译设置、资讯比例、布尔偏好），坏形状永不崩启动；翻译缓存（240 条/360k 字符）、详情缓存（24 条/1h）、评论计数（300 条/1d）、主页缓存（12 个/7d）全封顶修剪，禁缓存涨满配额吃掉新偏好。稍后看清空接线立即生效（laterList 可重赋值，旧 const 赋值会崩），历史/稍后看渲染 token 防竞态、条目并行解析保序。语言口味与界面语言拆键（langTaste vs langPref，旧对象值一次性迁移），禁口味持久化覆盖界面语言。资讯服务端抓取单体系 fetchPublicHttps：只放公网 https、无凭证、443 端口、无 IP 字面/localhost/.local/.internal/metadata，跳转逐跳校验（max 4），RSS/文章图/全文同门，响应体有界读取，实体解码越界码点不抛错。

- v157 请求体硬化 + 评论完整性 + 跨标签同步：全部 POST/PATCH handler 的 JSON 只走 session.js `readJsonBody`（有界字节、结果必须是 plain object；JSON null/数组/字符串/超大 body 一律 400，禁 500、禁无界解析）；validFullName 拒 `.`/`..` 段（URL 归一化可改道 GitHub 路径，`.github` 仓名仍合法）；通知 thread id 只放纯数字。评论 id 正整数校验（delete/review/report/parent 同门，禁 NaN bind），举报只许可见且非本人评论（禁孤儿举报行），评论总数走真实 COUNT 不用 300 页大小冒充，评论正文必须是字符串。跨标签页：主题在另一标签改动即时跟随（设置页同步重渲染），界面语言变更自动重载（LANG 是启动时常量）。
- v158 变更同源守卫 + 通知坏 id + SW 缓存纪律：cookie 鉴权 POST/PATCH（star/fork/follow/comments/notifications/logout）统一 session.js `sameOrigin`（Sec-Fetch-Site 非 same-origin/none 拒、Origin 必须同源，403）；通知 PATCH `{}` 才全部已读，带坏 id 一律 400 禁升级全部已读，GET 形状守卫；SW 只缓存小静态资源，/download/、range、非 200/basic 永不入缓存，离线页中英双语；profile/getStarred 坏 JSON/非数组降级 partial 不 500。
- v159 上游形状守卫：live-feed/following-feed/auth callback/getStarred 全部 GitHub JSON 先验形状（非数组/坏 JSON 降级空，不 500）；following login 过滤合法字符集才拼搜索查询；related 语言限定词加引号（`language:"C++"`，裸 `language:C++`/`C#` 查询失效），topic 限合法字符集。
- v160 变更单飞体系：同一目标同时只允许一个在途变更（mutationInFlight/beginMutation/endMutation），星标/关注/复刻/评论发送/举报/删除全入口同门；连点/回车重入一律 no-op，禁乐观更新与乱序请求打架（UI 与 GitHub 相反、粉丝数漂移、评论重复发）。统计接口 /api/stats 同源且须有 Origin/Sec-Fetch-Site 实证，禁跨站 beacon 灌计数烧 AE 写额度。follow 状态查询 204/404 才下结论，401/限流/5xx 如实报错禁误报未关注；profile login 与 follow 同一 GitHub 字符集。话题页语言限定词加引号（language:"C++"）。
- v161 上游失败体系：ghFetch 永不抛错（GitHub 超时/断网 = 合成 502 Response，调用方走既有 !ok/status 分支：变更干净报错、profile partial、auth/me 保会话、live 源静默跳过），禁未捕获 500 HTML；live/following 搜索统一走 ghFetch 禁直连 fetch api.github.com；评论 D1 故障 = 干净 503 JSON；资讯 fetchPublicHttps 网络失败 = null 跳源。

- v162 会话/Cookie/SW/限流体系：密钥缺失 fail-closed（禁空字符串派生可公开计算的封印密钥伪造会话）；会话形状全验（token/login/uid/iat/exp，exp 必填且时长不超 90 天）；cookie 改 __Host- 前缀（浏览器强制 Secure+Path=/+无 Domain，子域不能投毒 gg_session/gg_oauth），旧名只读迁移、每次写入清旧名，json() 支持多 Set-Cookie；SW SHELL 资源版本必须与 index ?v= 同步（守卫锁死，禁离线旧壳配新页面）；评论限流 3/min+20/h 改单语句条件 INSERT 原子执行，禁 count-then-insert 并行绕过。

- v163 身份按 uid 体系：GitHub login 可改名、释放后可被他人注册，权限判断禁按 login——店主审核（held 队列/review）走 session.js `isOwner(sess)` 比对不可变数字 uid（OWNER_UID），客户端设置审核入口与评论「我的」同样比对 auth/me 返回的 user.id 与评论 uid；login 只作展示/路由。评论树两级封顶：服务端 parent 必须为根评论（parent_id IS NULL），客户端回复回复时挂到根线程，禁 API 造无限嵌套。

- v164 评论审核归一化体系：命中只进待审核不自动判罚，归一化必须先剥不可见/格式字符（零宽、软连字符、变体选择符、标签字符）与组合记号，再折西里尔/希腊同形字与繁体字（賭博/賺錢类）到简体、leet 符号（@/ $/!）到字母，才做词表匹配；禁只靠 NFKC+去标点（零宽插字可整词绕过）。链接计数同走去混淆文本（scheme 内零宽、hxxp、[.]、中文句号点）。

- v165 拼音谐音审核体系：评论审核加拼音流匹配——汉字转无声调拼音、拉丁字母保留、声调数字/标点/emoji 丢弃、未映射汉字作分隔符断序列，词表同流折叠，dubo/du博/赌bo/dǔbó/du1bo2/堵博/加威心赚钱/加vx日赚等混排谐音全进待审核；联系方式（微信/vx/wx/v/q）与赚钱语境同现才命中，加微信交流不误伤。故意不映射独/读/度（独播）、转（转钱）、好（卖好）、马（接马）、线（套线）、站（刷站）；短词 dubo/liusi 在更长纯拉丁词内（Dubois）不命中。命中仍只待审核不自动判罚。

- v166 缓存头体系：session.js `json()` 只有 Set-Cookie 用 append，其余头一律 set 替换——旧 append 把默认 no-store 与 public 叠成 `no-store, public, max-age=60, s-maxage=300`（线上实测），no-store 压过 public，资讯/评论的公开缓存从未生效、每次请求打 RSS/D1。私有接口保持默认 no-store；公开接口（资讯列表/全文、评论线程/计数）传单个明确 Cache-Control 并带 stale-while-revalidate；资讯空结果负缓存缩短（60/300），禁上游瞬时失败把空文章钉在边缘 15 分钟。

- v167 严格标识/类型体系：session.js 单源 validLogin（≤39、无下划线、无边缘连字符）/validFullName（owner 真 login、repo 1–100、总长封顶）/validCommentKey（仓库或 news:<base36>；旧 news/<hash> 与真实用户 news 的仓库撞名，服务端读别名兼容旧评论、新写冒号键）/boolField（变更布尔严格 boolean，字符串 "false"/缺字段一律 400，禁真值判断把拒绝变批准）。follow/profile 共用 validLogin 禁各写正则。无版本图标 URL 禁 immutable（图标未定版，同 URL 换图会被钉一年），qr.js 动态导入带 ?v= 与 app/css 同版。

- v168 深链/历史体系：客户端 validLogin/validFullName 与服务端同口径单源，全部深链/路由/仓库抓取先校验再拼 URL（旧 `?repo=` 正则放行点段，`?repo=../user` 可把 `/repos/../user` 归一化改道到别的 GitHub API 路径；主页路由放行下划线/边缘连字符 login）。`?work=` 深链必须消费（刷新/分享落作品流而非主页，Back 回主页、Forward 再进作品流，不额外 push）。sheet 历史：首次打开推同 URL 标记条目，浏览器返回键逐级关 sheet 栈、不路由 sheet 底下的视图、不离开站点；程序关闭只在当前条目是标记时 history.back() 同步，禁把已导航的视图带偏。未知路径走品牌 404.html（中英+回首页+MITNC/TDM 三件套），禁 Cloudflare 默认 404。

- v169 返回胶囊进导航栏体系：作者流/列表流的返回（主页/搜索/历史/话题）是导航 chrome，不是浮层——DOM 在 topbar-shell 内，手机/平板占频道 grid 位（作者流频道本就隐藏，零布局跳动）、桌面是左导航品牌下的整行 nav 项；禁 position:fixed 浮压媒体卡边角（旧形态截图实证压卡）。深浅同 token（card-2 底+border，真圆 pill/桌面 squircle 行），入场 snappy 淡入滑入、减弱动效降级，长标签省略号截断不挤顶栏动作钮。

- v170 本地化无障碍 chrome 体系：index.html 静态 aria-label 只是 JS 前兜底，界面语言确定后 `applyChromeLabels()` 单源接管 skip link、频道、菜单、详情栏、桌面导航、sheet 关闭及全部二级页 landmark，中英界面不得串台播报；PageShell 返回、README 脚注/任务状态同样走 STR。模态 sheet 的 accessible name 跟随当前可见 h2/h3 标题，sheet 返回栈保存并恢复上一层名称，重渲染后再次同步，禁无名 dialog、禁返回后仍播报已关闭的 sheet。

- v171 手动偏好与输入体系：手动主题/界面语言必须压过系统——theme-color 两枚 media meta 由 `syncThemeColor()` 同步到生效主题（手动浅色+系统深色时浏览器顶栏禁仍是深色），启动与每次 applyTheme 同步；资讯日期跟界面语言 locale（zh-CN/en-US）禁裸 toLocaleDateString() 跟系统。键盘快捷键禁劫持浏览器/系统组合键（meta/ctrl/alt 一律放行，Cmd/Ctrl+S 保存、Cmd/Ctrl+F 查找不得触发星标/复刻）、禁 IME 组合中触发、禁 contentEditable 内触发。

- v172 复制/分享体系：全部复制按钮走单源 `copyText`（Clipboard API 仅安全上下文，失败降级临时 textarea+execCommand，成功/失败都如实 toast，禁 catch 吞错点复制毫无反应）；分享走 `shareOrCopy`，只有 AbortError 算用户取消，其余分享失败降级复制链接；海报保存报「图片已保存」禁误报已复制。
- v173 内容语言体系：`contentLang()` 单源决定仓库内容选版语言——自动翻译开时跟翻译目标、关时跟界面语言；卡片摘要/详情摘要/README 选版全走它，禁按界面语言选版又按目标语言翻译（英文界面漏中文摘要、中文界面+英文目标白译中文摘要）。摘要按段落语言挑（summary 字段本身可为中文，19/420 池实测），summary_zh 只作中文内容候选。翻译目标「跟随系统」实际跟界面语言，改名「跟随界面/Match UI」禁误导；跨标签改翻译设置同步重载。
- v174 实体解码体系：app.js/enrich.js/news.js 三处共用同一 ENT_MAP（排版引号/破折号、货币、符号、希腊字母、常见重音字母）+ 十六进制/十进制/命名实体 + 双重编码循环，守卫断言三份 map 逐字一致。旧资讯解码器无十六进制、命名实体几乎全缺，RSS 标题/摘要可漏 raw `&#x2019;`/`&rsquo;`，且解码顺序双重解码不一致；客户端/enrich map 缺 rsquo/ldquo 等，钩子/摘要同样漏 raw 实体。禁各写一份实体表。
- v175 池兜底相位锁定 + guards CI 体系：Muse 小时检查在北京 :20、dispatch 的池约 :22 生成，下一次检查池龄恒约 58 分钟；70 分钟阈值必跳过、118 分钟才触发，GitHub schedule 掉线（feed UTC :23 与 patrol :17/:47 整轮缺席是常态）时池退化为 2 小时一刷（2026-12-23 01:22→03:20 实证，1h46 未刷即此因，非兜底没跑：02:20 检查按旧阈值正确跳过）。Muse 定时与 feed-patrol 双阈值同改 55 分钟，禁单改一处、禁回 70。guards CI 此前每次 push 全红：守卫读 push_repo.py（串行锁/池排除断言）但它不在 push FILES 清单、从没进仓，CI ENOENT 崩、本地有文件全绿；push_repo.py 与当轮 shot 脚本必须登记 FILES，守卫断言锁死。

- v176 池状态字段 + 虚拟化 + SW shell 体系：`slimPool` 禁删 `enriched_at/last_seen`——它们不是可推导字段，是下一轮构建的刷新/淘汰状态（v125 瘦身删掉后远端池实测 420/420 全缺失：289 条已 enrich 永不刷新、131 条无媒体每小时重复 enrich、14 天淘汰永不触发）。stale 只看 enriched_at（enrichOne 必盖章），禁以 media_list 是否为数组判断（空数组被 slim 删）；旧 slim 池迁移：last_seen 以池 generated_at 播种、enriched_at 按名字哈希在过去 7 天错峰，禁 420 条同轮 stampede。构建闸门（searchOk<12、池塌缩）必须在 enrich 之前，禁白烧 360 次 README 抓取才发现要保留旧池。feed 虚拟化 prune：spacer 高度已 1:1 替代被删卡片，scrollTop 禁再减（双重补偿刷到第 18 张跳回约 8 张）。SW：导航成功必须把新 shell 回写缓存 `/`（禁离线旧 index 配旧 ?v=）；feed.json（约 600KB、小时更新）禁进 shell 缓存，`_headers` 给 no-cache。卡片 contain-intrinsic-size 必须 100svh 与卡高一致，禁 100dvh 占位漂移吸附点。

- v177 feed 代次 + 详情作用域 + 资讯线性提取 + 星标分页体系：loadFeed 必须捕获代次+频道（feedGen），每次 await 后查 stale，过期整批丢弃——禁在途分页/切频道未回时进作者流/列表流后被迟到结果灌卡、覆盖 rendered/page/hasMore；进作者流/列表流走 invalidateFeedLoad()，排队 reset 立即 stale 在途加载，队列 reset 只在 home 触发。renderDetail 接线只许 sheetBodyEl 作用域，禁 document 作用域绑 [data-topic]/画廊图（每开一次详情给常驻节点叠一层监听，topic 点击重复触发）。settledItem fallback 下标必须减 feed-spacer 高度（与 depth wire 同口径），禁 raw scrollTop/clientHeight 在 prune 后取错卡。资讯服务端 HTML 提取禁懒惰 `[\s\S]*?` 块正则（攻击者可控文章 HTML 未闭合标签二次方 CPU，144KB 实测 1353ms），统一 extractBlocks/stripBlocks/stripTags 线性前向扫描（首个 close 胜、缺 close 一趟结束）；资讯列表全源失败空结果走短负缓存（60/300），禁 30 分钟长缓存钉空列表。getStarred 按 page1 Link 头 rel=last 决定页数，禁无条件并行打 2–10 页烧用户配额（150 星用户每载烧 8 个空请求）；后页失败保留已吃页并报 partial（401 除外抛错清会话），非数组 body 是失败禁冒充空页/零星标；auth/me 明示 starred_ok/starred_partial，前端失败时保留旧星标回显禁全灭成未星标。

- v178 竞态/契约/开放代理体系：评论加载代次 token（慢请求禁改写另一仓库标题/重试按钮，标题与重试只查本 sheet 节点）；搜索清空必须 searchToken++ 作废在飞请求（禁已删关键词结果重现）；海报预览捕获本 sheet 节点+代次 token（禁慢海报串话进新 sheet、禁按钮叠监听），Blob URL 登记 posterUrls、sheet 最终关闭统一 revokeObjectURL（返回栈期间禁提前释放、生成完已过期立即释放）。通知全部已读走 GitHub `PUT /notifications`（PATCH 只单条 thread，旧共用 PATCH 使全部已读必 502）。资讯补图总预算 3.5s（单图 ≤3s 且随剩余预算收缩，禁 48 条缺图阻塞列表约 48s）；`?article=` 禁未鉴权任意 URL 代理——列表 HMAC 签名每条 URL（14 天、密钥 env 不外泄），article 端验签才抓，篡改/随机参数必 403，稍后看保存 sig/exp。池构建 channels 并集必须在 Object.assign 前保存旧值（fresh.channels 覆盖后并集是死代码，today 标签被后续查询冲掉、channelTags 推导不出 today）。push_repo ref 更新 422 必须重读 head 以新 parent 重建重试、最终非 200 非零退出（禁只 print 报成功，feed bot 小时提交撞车静默丢推送）；deploy readback 必须验 app.js 内容标记与 sw.js shell 版本（与 styles 同 immutable，禁只验 styles）。

- v179 三路审计批：移动端资讯详情 openNewsDetail 未定义必崩（改 openNewsPost 代次）；README 语言判定禁把 contentLang 函数当变量（fileLang 实测，本地化版不再被跳过/误判 mismatch）；squircle fallback RO 必须 unobserve 移除子树、apply 只跑新元素；topic/通知代次 token（迟到不劫持视图、mark-all 不被在飞 GET 复活、重试不压历史、topic 关全部 sheet 层）；桌面 rail enriched 同数据禁整栏重建、重绘保滚动；手势速度 80ms 衰减（按住松手不甩）、轮播锁定帧 dx 重算禁跳变。服务端：评论 delete 已删零行写、report 原子限流+status 守卫、review D1 batch 原子；legacy cookie 禁再读取（__Host- 防投毒不被回退架空，迁移期已过）；资讯图主机校验同 SSRF 门、签名 exp 按天分桶保文章缓存；following/live chunk 并行、profile 按 Link 头并行分页。池：channelTags 每轮重算过期（today/new/语言/topic 禁粘滞）、截断小频道配额席位、enrich 瞬时失败短退避不盖 7 天章、zh 探测负缓存 30 天/已有周刷新、发布质量门（enriched/media/频道下限，不达标保旧池）、search 超时。push：head 移动先 diff，撞 FILES 中止（仅 feed bot 自动重试）、未变更 blob 跳过；deploy quota-stop 前移入口、readback 全状态码+app/css sha256 比对；SW navigate 写回验版本、离线资产精确版本匹配；守卫实算 CSP 内联脚本 sha256。

- v180 三路审计批：sheet 返回栈存活 DOM 节点（innerHTML 快照丢监听/草稿，菜单→子页→返回全死按钮）；Escape 只许一个处理器（一按关两层）；keepScroll 恢复作废排队 scroll reset；开启动画中触正文禁取消 spring 卡半开。资讯 hasMore 按剩余数（旧 all>page 永真、到底无限空加载）；下拉刷新失败按 DOM 重建 rendered（禁重复卡）。详情/右栏星标读 isStarred+aria-pressed、乐观计数即时更新；右栏新仓清 enriched、资讯栏失败设 enriched 防重拉环。登录 auth 回调只认本 login sheet（禁劫持当前 sheet）；popstate 回 / 重置 feedMode/listBack；?repo= 已渲染定位到卡。discover/profile 代次 token（A→B→A）；pool 主页 is_following 读 followingSet 禁写死 false；取关恢复 rail +、登出清 following/profile 状态。屏蔽删同作者全部卡、不感兴趣删全部副本+清右栏。轮播内层 dwell 重查 sheet/隐藏/视图/减动效。设置偏好延迟到回首页才重置 feed（禁后台清阅读位置）；海报钩子 CJK 按宽换行、长名缩字；翻译目标补俄语；toast 内层定时器句柄；空格不劫持聚焦按钮；焦点陷阱 body 逃逸封口；aria-pressed 频道/profile/通知 tab。服务端：资讯/评论未知查询参数 400（随机 ?x= 击穿公开边缘缓存烧 D1/RSS）；push compare 失败/截断 fail-closed 中止（禁静默回滚并发源码）。

- v181 服务端/池审计批：following-feed 全 chunk 失败 502、partial/truncated 明示（禁伪装没关注）；profile 后续页失败 partial、follow_unknown 明示；ghFetch 可传 timeoutMs 预算；会话续期刷新 login/avatar（uid 为键）；资讯部分源失败短缓存。评论：comment_reports (uid,created_at) 索引已上生产、举报行 1h 窗口外清理、回执 counted 如实、review 清理只在翻转成功时、删除清正文、孤儿回复标记禁回复、held 队列最旧优先。callback 日志清洗防注入。池：新鲜池跳过重建（--force 覆盖）、patrol 查在途/损坏/未来时间戳、zh 探针瞬时失败不写 30 天负缓存且 zh 删除清 summary_zh、README 404 清旧 enrich、topics_all 状态与展示 topics 分家、repo id 改名去重、enrich 引用图/百分比宽/snake_case、有界下载、search incomplete/Retry-After、generated_at 完成时刻。deploy 前刷新 fallback feed.json；quota monitor 查询失败 exit 非零不当正常；push DELETED 墓碑传播删除、shot-v119 补推；guards CI 超时+语法检查。

- v182 低优先级残留批：池存量验活（search 只证明它返回的仓；删除/归档/转私有/转 fork 的存量仓旧版骑满 14 天淘汰窗、README 404 只清 enrich 不下架。现每轮探最旧未见存量 ≤80 条、verified_at 周级状态：404/410/archived/disabled/private/fork 立即淘汰，改名 rekey 保 enrich，存活只盖 verified_at 不动 last_seen，瞬时失败约 1 天重试禁误杀）。统计防刷（同源实证挡不住伪造 Origin 的 curl 循环灌 visit/烧 AE 写：countEventOnce 按事件+键+UTC 日去重，visit 按 IP、star/fork 按 uid+仓、login 按 uid，键先 HMAC 哈希才入边缘缓存、一天过期，原始 IP/uid/仓永不存；star/unstar 循环同日只计一次）。评论下架缓存（线程 s-maxage 60→15/SWR 120→30、计数 300→30/SWR 600→60、max-age=0，客户端计数新鲜度 5min→60s；举报 counted 后立即重载线程、审核后失效该仓计数缓存，禁下架评论在边缘/本地滞留十几分钟）。

- v183 三路审计批：前端 sheet/auth 意图代次（异步详情与 ensureAuth 后开 sheet 禁劫持当前视图）、视频统一暂停、feed 串行单下载+资讯负缓存、spacer calc(N*100svh)+回刷恢复、非 settled 卡与 sheet 背景 inert、aria-pressed/焦点恢复、feedDirty 统一、深链先路由、noscript/活 reduced-motion。服务端查询参数规范化（重复/空/模式互斥一律 400，禁随机变体击穿边缘缓存）、举报唯一性不按时清除（单 uid 禁三次下架，insert+计数同 batch）、私有昂贵 GET 正向同源证明+单飞短缓存、评论写/owner 审核验 token 且 uid 一致、logout 吊销如实回报、news 输出上限+主机门、GitHub 错误契约统一、评论 reject 清正文/held 可撤/根 held 隐藏回复、moderation leet 双路、stats waitUntil fail-closed。池/运维：patrol 坏池不崩、合并 id/topics_all 取 fresh、search archived/fork 立即淘汰、质量门与 prev 比较+force dispatch、search 网络重试+全局 deadline、enrich 定论与 README 变体、media 先过滤后封顶、deploy force 透传/防降版/快照复核/feed 原子校验/readback 扩面、push fail-closed+推后回读、退役 worker 源码删除并墓碑传播（禁 KV 路径复活）。v125 slimPool 删 enriched_at/last_seen 与 v142 只验 styles readback 均已 superseded，以 v176/v179/v183 为准。

- v184 作者/列表虚拟化+轮播单调度+rail 重绘+README 去重+触控+字段消费+held 删除批：作者流/列表流禁全量建卡（300 作品=300 卡+各自轮播定时器），`openWindowedFeed` 只渲染 start-8..start+20，头部进 pruned spacer、尾部 `feedTailItems` 近底分批追加，prune/restore 全 feedMode 生效，reset 必须清 tail。轮播禁每卡一个 600ms 轮询定时器链：卡只注册 `card._car` 状态（canRun/dwell/advance），全局单 `kickCarousel` 定时器驱动 settled 卡，dwell 后重查暂停条件。桌面 rail 同仓已 painted 禁重建（resize/observer 重 settle 不重拉 README），enriched 同仓重绘保留已加载 README 节点与焦点、保滚动。README/详情在飞去重：`detailInflight`/`readmeInflight` 按 cache key 单 promise，失败/落定即淘汰禁缓存坏结果。触控目标：小视觉控件（topic chip 34-36px、copy、评论动作、翻译切换）保持 GitHub 原生外观、::after 扩命中区至 ≥44px，分段控件 min-height 40px。客户端必须消费服务端诚实字段：`article_ok=false` 禁发注定失败的签名全文请求、摘要下明示；评论 `truncated`、通知 `unread_capped`、关注 `truncated/partial`、星标 `starred_truncated`、登出 `revoke_failed` 全部明示禁静默截断。held 评论作者删除入口：create 返回的 held id 必须本地记住（heldMine，上限 20、30 天），评论区置顶「审核中」行带删除，禁只 toast 后丢 id 让作者无法撤回；审核队列拒绝按钮明示为删除（清正文）。

- v185 三路审计批：手势仲裁看门狗+全局 pointer 释放（feed reset 后 touchend 落脱离节点禁永久泄漏）；媒体单击 330ms 定时器校验 settled/视图（禁劫持已滑走界面）；媒体/标题/画廊图 role=button+tabindex、Enter 开详情（键盘/读屏可达 README）；iOS 评论键盘 visualViewport --kb 抬 sheet、interactive-widget、评论输入 16px 禁缩放；窗口卡媒体全 lazy+翻译并发上限 4（29 卡禁 eager 并发）；resize/旋转按 settled 下标重锚 scrollTop；通知点击代次 token+失败 toast（禁 await 后 window.open 被拦截静默）；详情 enrich 重绘保全屏+焦点（rail 已修 sheet 同步）。服务端：私有缓存只 single-flight ttl=0（跨 isolate 登出回放封口）、评论 key 小写规范化+lower() 读旧行（大小写变体禁击穿缓存/碎片化）、ghFetch 默认 4s 两段链 fit 客户端预算、HN/自有域名禁资讯封面自动抓取（签名门不被 og 路径绕过）、stats 并行去重合并、live/following 形状/incomplete 如实 partial、strictQuery/ACTION_FIELDS Object.hasOwn 防原型键。运维：feed.yml 提交成功 break（exit 子 shell 恒红修复）、deploy 超时杀进程组（孤儿 wrangler 禁绕串行锁）、防降级 fail-closed、junk 扫描 feed.json.tmp-*、build-feed 坏形状旧池/未来戳逃逸、enrichOnly 检查点 slim+新计数+硬字节门、guards.yml permissions+全 functions 语法检查。OAuth public_repo 过宽待 GitHub App 迁移拍板，未在本批擅改。

- v186 审计批：fetchTimeout body-aware（响应头后慢滴流禁挂死）；评论/full sheet 键盘高度特异性压过旧规则；屏蔽/不感兴趣队列取批复查；following 服务端回显覆盖本地集；auth 全失败 60s 降级负缓存禁每操作 37s；following-feed incomplete 保留 items partial、live-feed 直连源计 sourcesOk 且 notifications scope 缺失静默跳过；README 畸形锚点不崩、T.loadFail 键；直推 push_repo 先跑 guards、deploy 快照覆盖 scripts/tests/workflows/push。OAuth scope 只研究未改：public_repo/user:follow/notifications 必需，read:user 可删待拍板（删后旧 grant 不自动降权）。
- v187 审计批：评论公开缓存键规范形（客户端 commentKey 小写单源、counts 排序、服务端大小写/乱序/旧 news 形变体 400 零 D1、POST 旧形归一、真实 news/* 仓恢复）；翻译优先级调度器（P0 settled/详情、P1 README/资讯段、P2 相邻、P3 离屏 shed、dedup promote、alive/epoch 丢弃、chunk 让槽、目标快照防缓存投毒、引擎冷却只记竞速失败、Edge token single-flight、缓存内存 LRU）；profile 段契约（sections/follow_state 三态、partial≠truncated、段失败/截断提示、缓存 schema v2 剥离个人字段+读时 TTL+partial 不污染、内存 5 分钟 TTL、auth/mutation epoch 防串号与在途覆盖、following 截断并集、exactly-500/1000 真截断判定、无 Link 满页探测、分页去重）。
- v188 审计批：池存量验活门槛修复（verified_at 长期 0/420 根源：旧门槛「未见>1天」不可达——search 命中每轮盖 last_seen=now，未被返回的存量一两轮内就被 420 截断出池，实测池内 last_seen 最老 2.1 小时。现探「本轮 search 未返回却仍在 byName」的存量、last_seen 最老优先、≤80/轮、verified_at 3 天门防每小时重探；feed 元数据新增 verified_probed，0 即门槛未触发可观测）。
- v189 三路审计批：前端多指 pointerId 隔离（全局释放/轮播/下拉刷新/频道滑动/长按只认起始指，第二指抬起禁误触发刷新切频道弹菜单）；loadFeed 排队 reset 保存 opts+Promise（keep 不丢、PTR 等真跑完）；role=button 封面标题 Space 激活禁翻页；persistPrefs 脏标记 500ms 防抖+pagehide flush（settle 禁同步写 10 键）；clearFeedCards/removeFeedCard 统一 unobserve+停视频（reset 禁泄漏游离卡）。服务端会话 orig_iat 180 天绝对上限（滑动续期禁无限续命）；review approve 保留举报行+reports=-1 已批准哨兵（同 3 人禁循环举报）、held 队列 held_total 明示；me following Link 并行+6s 总预算；coalesce 失效代次（新请求等旧 flight 禁加入/双跑）+producer 抛错统一 502 JSON、follow/star 补 follow:/me: 失效、notifications/enrich 逐项形状过滤。运维 deploy 快照=FILES∪site−feed.json（额度状态文件禁误杀、132 推送文件禁漏检）、回退池部署前预检同 readback 口径、额度滚动 60 分钟加权+AE 状态差分+部署查监控新鲜度、探活改选池后只探留池未见+淘汰补选+verified_retained、push 非幂等对账（PATCH 422 查 head 已是目标 commit 即成功、建仓 422 查仓存在）。
- v190 三路审计批：auth 单一落点（loadAuth 捕获 authEpoch、迟到 /me 禁复活已退出会话、echo/logout/expired 统一 repaintAuthControls 重绘星标+follow pill+rail +，禁可见 + 实际取关）；carousel touchstart 禁 claim 夺 ptr（下拉刷新封面区可用，横滑方向锁才 claim）；频道切换 topicGen++ 禁迟到话题劫持、fork 捕获 sheetGen 禁迟到关新 sheet/弹窗；amb 探针 in-flight 去重+ambCache/ambCardPalette/itemByFull 上限、carousel will-change 只 settled。服务端 report recount UPDATE 加 reports>=0（owner 批准哨兵禁被再举报翻回 held）；live-feed sourcesOk 只计内容源、notifications 403 限流必 note（scope 缺失才静默）；profile 无 Link 短总数 truncated=false 禁误报；comments 廉价字段校验在 verifyGitHubToken 前禁烧配额。运维额度 Workers+Pages Functions 合并同一 100k 池判定+limit1000 截断记 unknown；deploy 等版本号 immutable 资产 sha 漂移拒绝（禁同 ?v= 改 app/css/qr 分叉老用户）；guards 语法预检 build-feed+quota monitor；池 zhDue 进 enrich 候选（zh 1 天重试禁被 enriched_at 7 天门吞）。
- v191 删卡重锚+焦点+deadline+限流+news 缓存+staging 封印批：屏蔽/不感兴趣只许走 `removeFeedCardsWhere(pred)` 单一收口（禁裸 removeFeedCard 删卡）——先定锚（settled 存活优先、否则其后首个存活、否则其前末个），DOM+pruned+tail 全域清除+rendered 删除+spacer 同步，同步重锚 scrollTop/settled/settledFull/inert/右栏/氛围色禁等 IO 救援，隐藏时存 pendingFeedAnchor 回首页消费，近尾补批、删空决策树（尾部救援→home 可续 loadFeed→finite 空状态带动作，feedEmpty 双语）。视图切换焦点：六 section tabindex=-1 与 #feed 同级地标，VIEW_ELS 单源，showView 只在焦点位于离场视图/将被隐藏 chrome 时落到新地标（preventScroll、容器无全屏 outline、下一 Tab 环可见），持久 deskNav/topbar 与触摸不抢焦点，sheet 打开不抢，closeSheet 返回目标已删回退当前地标，搜索聚焦定时器查 currentView。服务端 handler 总 deadline（HANDLER_BUDGET_MS 单源、预算<客户端超时、串行链共享、剩余≤100ms 不发请求）+per-uid 令牌桶（read/search/mutation/fork，single-flight 创建者收费加入者免费、全有或全无、isolate 本地非硬边界）；comments 廉价校验只许在 POST 且在 verify 前（v190 误置 GET 全线 503 教训，行为测试锁）。news 子请求禁 bare cacheTtl（RSS/全文删 cf 缓存、封面 cacheTtlByStatus 只 2xx），sources_ok 按 rawBlocks 内容判定，partial 明示且客户端短缓存。部署 staging 封印（见 OPS）：wrangler/readback/push 只读封印树、manifest digest 核对、封印后漂移只警告。

- v192 三路审计批：二级页统一滚动体系（#profile/#discover/#settings/#search/#library/#notifications 同 height:100svh+overflow，#notifications 曾无高度、超一屏通知不可达；选择器名单必须镜像 VIEW_ELS）；桌面详情右栏只许 home 视图承接（非 home 右栏被 CSS 隐藏，通知行点击曾无可见响应，改走 sheet）；偏好脏键写入+storage 合并（整表快照写回曾让旧标签回滚另一标签的屏蔽/稍后看/取关）；pushRoute 同路径去重（重复 push 堆历史）；repaintStar 与卡片无关全文档回绘（搜索/主页进详情星标按钮曾显示反状态）；翻译开关与资讯同 auto 门（关自动翻译后开关说谎、资讯照译）；断点穿越同步 channels/焦点；评论发送捕获本 sheet 节点+草稿不被成功回调清。服务端：评论 lower(repo) 表达式索引入 schema（索引失效全表扫）；chargeUid 溢出硬上限淘汰（map 无界+新用户误伤 429）、coalesce 只淘汰已过期（禁删在飞/dead 击穿 single-flight）、news 文章规范缓存键（参数顺序+exp 无前导零，18 变体击穿）、logout 收费（重放打 basic-auth）、自有域名排除下沉 safePublicHttpsUrl 每跳、enrich 媒体主机门同 news、read 桶按上游成本重定价。池：zhDue 洪水治理（393/420 缺 zh_checked_at 灌满 enrichCap 且全量重 enrich 同步化 7 天悬崖；stale 优先、zh-only ≤60/轮、只探 zh 不动 enriched_at）。图标：品牌层未定版（ICON.md 研究+方向候选待松松选），v192 只修白角烘焙缺陷（make-icons.py 全幅底色、maskable 独立、180/ico 补齐），禁冒充定版。

- v193 池CI/小频道/无id/workflow/心跳/横屏/标签批：池质量 CI 门（scripts/check-feed-pool.mjs，feed 候选池提交前+guards 已提交池双跑：数量/唯一名/id/频道地板=配额半数/enrich 与 media 比例/state 字段/字节预算/no-id≤40，池龄不归它管归 patrol）；小频道配额是地板不是天花板（new/fun 曾恒等于配额 30/20：全局分填 360 席后留 60 席频道轮转多样性，小频道凭本道成绩超配额）；无 id 存量身份守卫（mergeFresh 以 created_at 为身份见证：同名异 created_at 或无从见证即剥离 enrich 禁转移给抢注新仓，探活优先无 id 采 id 自愈）；workflow actions 全钉 40 位 SHA+Dependabot 周更+守卫锁（feed 持 contents:write，tag 可变；patrol/guards persist-credentials:false）；心跳（patrol 池龄>120 dispatch 后变红编码 OPS 2h 阈值、feed 成功 ping 外部 dead-man secret FEED_HEARTBEAT_URL 未设跳过、deploy .deploy-state.json phase 落盘，publishing 后残留拦截对账禁默默清场）；横屏 safe-area（--safe-left/right 全表面：卡/rail/二级页/sheet/toast，横屏手机 844×390 紧凑层禁误入平板高度预算）；标签系统（meaningfulTopic 单源过滤裸数字/里程碑话题如 100/1000/100-stars，smart 标签带语义 key 与话题去重禁「可自托管+self-hosted」双说，卡片/详情/发现页同过滤，发现页计数带单位「N 个项目/N repos」禁裸数字）。部署单机依赖未解：CF token 进 GitHub environment secret 迁 CI 部署待松松拍板，现以 state 落盘+runbook 兜底，禁宣称已解决。
- v194 内部阈值禁展示：星标回显上限 1000 是内部实现，删主动 toast（松松追问「为什么要提示」），flag 只留状态逻辑；标签里程碑过滤与发现页计数单位见 v193。
- v195 safe-area 余项（独立审计）：EN 顶栏 padding 覆盖曾丢左右 inset；sheet head/body/close、桌面 detailRail 补消费 safe-left/right；700–1023 宽 501–700 高矮窗 media 高度预算+摘要 clamp 2 封裁切带。
- v196 池逻辑模块批：纯决策层抽 `scripts/feed-logic.mjs`（merge/select/probe/enrich/slim/trim）+ `tests/feed-logic.mjs` 行为测试进 guards CI，禁只靠子串守卫；频道候选元数据 `_candidate_channels`（本轮 search 证据 union 进 channels 参与配额，slim 前剥离、未见存量仍靠派生过期禁粘滞）；探针 403/429 停队列（限流是令牌问题非仓库问题，禁把 80 条全 back-date，`verified_probed` 报实际尝试数+`verified_probe_stopped`）；改名 lower 去重（byName 全程 nameKey，大小写改名合并保 enrich、prev 大小写重复保富记录）。截图轮换：每图不同真实卡（shot-rotate-v196 断言 distinct）。

- v197 三路审计批：池致命修复 enrichCap 未定义（v196 抽 feed-logic 时抽丢，非 fresh 构建必 ReferenceError、池冻结；按 remainingMs 分档 60/180/360）；登出撤销分支反转修复（chargeUid null=允许，旧代码正常登出从不撤销 grant 还报 revoke_failed:false、重放过桶反而每次撤销）；部署/直推共享 gate（guards+feed-logic+server-behavior 三处同跑，禁行为回归先上线 CI 后红）。前端标签诚实：删「开源免费」smart 标签（72% 卡片首 chip 无信息、许可证详情 meta 已有、AGPL 等待遇不一致）；近义 topic 组去重（ai/ai-agents、awesome 系）、hacktoberfest 活动 junk 过滤、语言 topic 与统计行去重；「已翻译」开关渲染 hidden、翻译真完成才 reveal（禁没翻译说已翻译、资讯无条件挂开关）；发现频道顶栏临时 active chip 显示当前频道、横滑对非三频道橡皮筋不跳热门；长按 10px 阈值+松手 click 抑制；稍后看按钮显示已保存态+aria-pressed 回绘；topic-chip/rail-plus/follow-pill 命中区 ≥44px；引导文案写明手势区。截图轮换 shot-rotate-v197 每图不同真实卡。
- v198 体系对齐批：池 checker/build 单源 publishDecision+validatePool（硬 schema 恒拦、质量相对 prev、stale-escape 同步降级 checker，禁绝对门废除防冻结；字节真字节；schema_version/build_kind；enrich 403/429 停队列+zh 回退分档+enrich-only 同纪律清陈旧观测；trim 阶梯 shed topics_all/description/条数）。coalesce 状态机（inflight→cached，ttl 自完成计，dead waiter 删条目，禁微任务死循环/慢 producer 重复）。图片门（intrinsic 尺寸门全表面、svg fragment/logo/追踪像素、safeMedia 主机门、客户端 extractor 对齐、预载只下一张首图）。通知（has_more≠未读溢出中性文案、participating 含 assign/mention、分筛选空态、subject-first 点击、标已读回滚、relTime）。发现口径（删池计数、近期热门改名、热门作者星数归仓库、active 同步）。内部计数清退（following/starred toast 删、历史 x/y、主页/评论截断定性、获星部分和隐藏、设置计数、里程碑变体、whoFor 证据制、媒体标签只留信息量种类）。单飞（profile/notifications/pool force/comment counts dirty）。截图轮换确定性目标+断言 shot-rotate-v198。

## v200 P1 三方审计系统
- 星标/关注三态：echo 截断/部分/失败 = unknown，单查确认，未决幂等写零计数增量；全表面 data-star-count/fork-count 单源重绘。
- 标签直接证据：docker/homelab/tutorial 不再推断自托管/新手，原 topic 不被弱推断隐藏；demo 只认 demo/play/sandbox 路径与 HF Spaces。
- 本地集合淘汰回执：稍后看/屏蔽/审核中撤回入口淘汰与存储失败都明说，不假承诺。
- 服务端：homepage/avatar 单一 URL 门，评论线程 no-store、计数 s-maxage=5，公开端点 single-flight+per-IP，内部字段 sources/counts 不外露（rank_score）。
- 池/ops：trim 全计数重算、900k 硬线、prev 隔离、schema/URL 合同、quota unknown 与 deploy state 损坏 fail-closed、FILES 完整性对账守卫。
- v212 国内镜像备份：浏览器直连 api.github.com 国内不稳（搜索/详情/主页失败），ghDirect 网络失败自动走服务端白名单只读代理 /api/gh（Cloudflare 可达、重试一次、边缘缓存、无 token）；登录/关注/变更保留官方 session API，静态池/资讯本就服务端。安卓 perf-lite 延续。
- v213 安卓性能：perf-lite 关幻灯片 blur 层/mask/ambient 过渡/filter；国内镜像 /api/gh 兜底延续，feed/图片代理后续。

- v234 详情中文首帧：池预生成 hook_zh/summary_zh（build-feed 每轮补 160、中文 README 优先、译文不被 zh 探针删）+ 同源 /api/translate 代理（边缘缓存、敏感门、限流）优先于浏览器直连引擎；详情/右栏/卡片首帧中文、原文切换保留，非池 P0 诚实「正在翻译…」占位失败还原原文；settled+下一卡详情预翻入缓存。

- v234 保留清单（只恢复不重构）：最初中文总结首帧、封面混色氛围底、侧轨无圈图标+数字、顶栏文字频道+下划线无遮罩箭头、手势区划（边缘/信息=频道、媒体=图片、竖滑=信息流）——本批只动翻译链与加载占位，其余面截图门+守卫锁住不改。加载恢复最初：信息流浅灰占位+侧轨浅灰占位，删中间矩形/gitgit 大字/加载文案居中块。

- v235 沉浸式恢复：顶栏融进项目色混色氛围（预取过渡不硬闪、深浅同规格），禁纯白/纯黑实底硬切线；无图资讯封面 2:1 协调比例、封面标题与卡标题同语言同译、标题字号降至 23 内、内容组居中节奏。

# gitgit 更新日志 / Changelog

各端明细写全：网页版、安卓版、DSH 插件、iOS 版（预留）。站内设置页与 DSH 插件内嵌页展示同一份正本 `site/changelog.json`，本文件与之同步，守卫校验版本对齐，漏写任何一端转红。

## 网页版 / Web

### v459 · 2027-01-02

一、图片、翻译与 GitHub 数据接口超时降级：上游卡住时图片回占位或旧缓存、翻译回原文、数据走并行线路与旧缓存，不再整片报错或空白。
二、Timeout degradation for media, translation and GitHub data: a stuck upstream now yields a placeholder or cached copy, the original text, or a parallel line with a cached fallback instead of errors and blanks.

### v458 · 2027-01-01

一、网页版回归基础版：普通浏览器不再显示评论、通知与自追踪入口，资讯操作区改为两列并把「阅读原文」提为主按钮。
二、The web edition returns to basics: ordinary browsers no longer show comments, notifications or self-tracking, and news actions move to two columns with the original link as the primary button.

### v457 · 2026-12-31

一、网页版和 DSH 插件内嵌页按设计规范 1.0 重做控件体系：G2 圆角（面板 32、媒体 24、控件 14、输入 16、小元素 8、导航 20/12）配真实连续曲率，设置页、按钮、分段选择、开关、卡片和弹层全部换新；官方 IBM Plex Sans / EB Garamond / DM Mono 字体上线，深色底改为 #111111，焦点环改为群青 2px、外距 4px。
二、Web and the embedded DSH plugin view follow Design System 1.0 with G2 radii and real continuous curvature across settings, buttons, segmented choices, switches, cards and sheets; official IBM Plex Sans / EB Garamond / DM Mono faces load, the dark ground is #111111, and focus rings use the 2px lapis outline with a 4px offset.

### v448 · 2026-12-30

一、分享预览图换成黑底白 gitgit 新版并换新链接，聊天里不再显示旧蓝紫图。
二、Share preview is now the black gitgit card under a fresh versioned URL, so chats no longer show the retired blue-purple image.

### v447 · 2026-12-29

一、下载页页头只留一个 gitgit 字标，删掉上方重复的 git 图标，深色模式不再上下重字。
二、Download hero keeps a single gitgit wordmark; the duplicate git icon above it is removed, so dark mode no longer stacks the name twice.

### v446 · 2026-12-29

一、创始档购买说明精简：支付宝/微信双通道写清，已微信付过的不重复购买；登录后自动回下载页，权益绑 GitHub 账号并落账防重复，限量 200 份售完自动停售。
二、Founder purchase copy shortened with Alipay and WeChat channels stated; sign-in returns to the download page, entitlement binds to the GitHub account with a ledger against double sales, and sales stop automatically at the 200-seat limit.

### v444 · 2026-12-29

一、安卓套壳版停止开发与分发：下载页撤下安装包，Android 改为原生版筹备中，先用网页版；旧 /android 链接仍落下载页。
二、Android shell app retired: the package is removed from the download page and Android now shows the native app as in the works — use the web version for now; old /android links still land on the download page.

### v443 · 2026-12-29

一、图标收尾：离线页、小工具、404 页、分享二维码与年度卡的旧蓝灰全部改成纯黑白中性色，404 图标版本键与全站对齐。
二、Icon finish: offline page, widget, 404, share QR and annual card drop old blue-grey for neutral black/white; the 404 icon version key now matches the site.

### v442 · 2026-12-29

一、图标统一黑底白 git，旧蓝紫图标删除；白底黑字只用于深色背景。
二、Icon unified as white git on black; old blue-purple removed, white tile only for dark backgrounds.

### v439 · 2026-12-29

一、全站头像统一：没有头像时只显示一个首字母，占满圆圈正中；个人主页与通知页头像对齐。
二、Avatars unified: one initial fills and centres its circle; profile and notifications aligned.

### v438 · 2026-12-29

一、全程纯黑纯白，去掉蓝灰底色与配图混色；加载骨架淡出不硬切；资讯恢复可切换智能配图卡片。
二、Pure black/white throughout, no blue-grey or cover mixing; skeleton crossfades; news smart media card restored.

### v437 · 2026-12-29

一、划十几个就见底修好了：提前自动补批，连划五十张不断；全站圆角统一同心阶梯。
二、Feed continuation fixed; concentric radii unified.

### v428 · 2026-12-29

一、隐私说明写清：保留 Cloudflare Web Analytics，关于与设置页披露其记录的聚合页面浏览、来源、国家/地区与性能数据，不用 Cookie 识别个人，不记录看过或星标的项目。
二、Privacy note completed: Cloudflare Web Analytics stays enabled and is disclosed in About and Settings — aggregate page views, referrers, country/region and performance, no cookies to identify individuals, no record of repos viewed or starred.

### v421 · 2026-12-29

一、资讯中文占比修复：出版方上限只约束同出版方双源，中文源不再被误限四条；中文慢源独立超时。
二、News Chinese share fixed: publisher caps only bind same-publisher pairs, Chinese sources are no longer capped at four, with isolated slow-source timeouts.

### v420 · 2026-12-29

一、资讯体系扩源：新增 IT之家、开源中国、InfoQ 中文、36氪、少数派、V2EX 六个中文源与 TechCrunch、The Verge、Apple 官方及 VS Code/Zed/uv 发布源，按科技/开源/产品更新/社区分类、中文优先均衡混排、跨源去重；新源只展示摘要与原文链接，社区类不混入热门，慢源不拖住资讯。
二、News expanded: six Chinese sources (IT Home, OSChina, InfoQ China, 36Kr, SSPAI, V2EX) plus TechCrunch, The Verge, Apple official feeds and VS Code/Zed/uv releases, categorised as tech/open source/product/community with Chinese-first balanced mixing and cross-source dedupe; new sources show summary plus original link only, community stays out of Hot, and slow sources never block News.

### v419 · 2026-12-29

一、修复已登录偶发掉线：多标签/多设备同时刷新令牌时竞态输家不再打成登出，先复核再重试；短暂网络故障不误判会话失效。
二、Fixed occasional false sign-out: refresh-race losers re-check the session and retry instead of flipping to signed out; transient network failures no longer read as expired sessions.

### v418 · 2026-12-28

一、自我追踪上线：只在本机记看过的项目与星标、复刻、评论、关注，搜索只记次数，不上传；设置可关（保留/清空自选）、按年删、导出 JSON，追踪页看今周月、常看语言分区与年度卡，明细保留 13 个月后只留月聚合。
二、Self-tracking: viewed repos and star/fork/comment/follow actions stay on this device only, searches counted never stored, nothing uploaded; switchable in Settings with keep-or-clear, delete by year, JSON export, today/week/month recap with top languages, partitions and a local year card; detail kept 13 months, then monthly aggregates only.

### v416 · 2026-12-28

一、详情页作者行对齐，星标列表同步 GitHub：点 Star 后选列表或新建私有列表，删单独按钮；列表授权只在打开列表时增量申请，新列表默认私有。
二、Detail author row aligned; star lists sync with GitHub after starring, new lists private by default, separate button removed; list access is incremental only.

### v407 · 2026-12-28

一、进群码换成永久码：QQ先遣队（799845369）、QQ用户群（1087351306）、抖音用户群群（496763808485）、抖音用户群（793669913088），站内群码区与下载页四码齐全、群号标清，删掉全部过期提示与到期变灰逻辑。
二、Community codes are now permanent: QQ vanguard (799845369), QQ user group (1087351306), Douyin user-group group (496763808485) and Douyin user group (793669913088), all four on the in-app community block and the download page with group numbers labelled, and every expiry note and dim-after-date rule removed.

### v394 · 2026-12-27

一、刷新架构重构：每频道独立队列与位置，切频道不清空不串位，资讯慢不挡热门；前方少于八张停稳后后台补批，滑动中不发请求不建卡；新项目落在当前卡后至少隔三张或队尾，同作者不连排；静默刷新只换未看部分，下拉旧内容保留到新卡就绪、失败不清屏；GitHub 请求单一串行队列，搜索间隔至少两秒，额度低或限流只用静态池，未登录不发补流搜索；配图区内只切图、区外只切频道，方向锁定不转让。
二、Refresh architecture rebuilt: per-channel queues and positions, switching never clears or mixes state, slow News never blocks Hot; background top-up below eight cards ahead only once stopped, no requests or DOM mid-swipe; new items land at least three cards past current or at the tail, never same-author adjacent; silent refresh replaces only the unseen tail, pull-to-refresh keeps old cards until the new head is ready and failure never blanks; one serial GitHub queue, search spaced at least two seconds, low quota or rate limiting uses the static pool only, signed-out supplement sends no search; media-area swipes switch images only, outside switches channels only, direction lock never transfers.

### v393 · 2026-12-27

一、字体体系三端统一：网页、下载官网与安卓共用字族、字号、字重、行高、字距令牌，衬线只用于品牌与展示标题，正文无衬线，代码等宽，数值不变。
二、One type system across web, download site and Android: shared family, size, weight, leading and tracking tokens; serif for brand/display only, sans body, mono code, values unchanged.

### v392 · 2026-12-27

一、登录直连优先：GitHub 主按钮明显、两入口同时可见，不预判只给验证码，失败超时才提示验证码兜底。
二、Direct-first sign-in: prominent GitHub primary button, both entries visible, code fallback only after direct failure or timeout.

### v391 · 2026-12-27

一、修复加载刷新、左右滑切换频道与智能配图自动切换互相冲突：滑动时图片不自动切换，刷新延迟到手势结束，仲裁禁止抢占，背景混色单写者。
二、Fixed loading refresh, channel swipe and smart-image auto-switching conflicts: carousel freezes mid-swipe, loads defer until the gesture ends, the arbiter never preempts, ambient colour has one writer.

### v390 · 2026-12-27

一、加载、左右滑与背景混色统一为同一状态机：同一进度驱动页面、下划线、标签与环境色，取消滑动背景准确回到原色，慢加载不再硬切到骨架屏。
二、Loading, channel swipe and ambient blending now share one state machine: one progress drives page, underline, labels and ambient colour; cancelled swipes restore the exact origin colour and slow loads no longer hard-cut to a skeleton.

### v389 · 2026-12-27

一、左右滑切换频道重做：1:1 跟手、速度继承、标签联动、相邻页预建，防卡死硬切抽搐。
二、Channel swipe rebuilt: 1:1 follow, velocity inheritance, tab tracking, prebuilt neighbours.

### v388 · 2026-12-27

一、修复下载页进群与捐赠二维码在手机上溢出的问题；微信群码与抖音群码的有效期分开计算，过期后自动置灰提示待更新。
二、Fixed the community and donation QR codes overflowing on phones on the download page; WeChat and Douyin group codes now expire separately and dim with an update-pending note.

### v386 · 2026-12-27

一、群码与捐赠码地址加版本号，避免浏览器缓存旧码。
二、Versioned the group and donation QR URLs so browsers do not cache the old codes.

### v385 · 2026-12-27

一、卡片标签清理，去掉重复的实时与更新标签；实时项目恢复 README 演示媒体；右上角头像与搜索同大。
二、Card labels cleaned up; live repos restore README demo media; avatar and search circles match.

### v384 · 2026-12-27

一、更新微信群二维码（1月3日前有效），下载页新增微信支付捐赠码；支付宝口令捐赠发邮件到 eason@songsong.win。
二、Refreshed the WeChat group code (valid until Jan 3) and added a WeChat Pay donation code on the download page; Alipay passphrase donations go by email to eason@songsong.win.

### v381 · 2026-12-26

一、浅色主题下个人主页「关注」按钮文字恢复可见；320px 窄屏「GitHub 主页」按钮不再折成两行。
二、Follow button text is visible again in the light theme; the GitHub button no longer wraps to two lines at 320px.

### v380 · 2026-12-26

一、个人主页不再横向溢出，卡片和按钮完整显示。
二、Profile page no longer overflows horizontally; cards and buttons fit the screen.

### v374 · 2026-12-26

一、桌面左下角搜索按钮和账号头像按钮统一为 40×40：搜索按钮原来 44×44，比头像大 4px；现在两钮同大、同底线，搜索图标 19px 居中；手机端不变。
二、Desktop bottom-left search button now matches the account avatar at 40×40: the old 44×44 search circle was 4px larger; both share the same size and baseline with a centred 19px search icon. Mobile is unchanged.

### v371 · 2026-12-26

一、加载圆圈真的转起来了：修正关键帧只写终点导致起止都成单位矩阵、圆环静止的问题；点侧边栏当前频道会立刻在顶部显示旋转圆环并隐藏旧回执，连续点击合并进同一轮刷新、不再互相取消；切频道时中间的加载圆环也持续旋转。
二、The loading ring actually spins now: explicit 0°→360° keyframes replace the end-only frame that interpolated as identity; clicking the active sidebar channel immediately shows a spinning ring at the top, hides the old receipt, and rapid clicks join the in-flight refresh instead of cancelling; the loading ring on channel switches spins too.

### v363 · 2026-12-26

一、macOS 客户端首字母回退头像也是正圆了：头像图片加载失败时的 38×38 回退块在 WebKit 下不再缩成窄条。
二、macOS client fallback avatar is a true circle too: the 38×38 initial block no longer collapses to a narrow strip in WebKit when the avatar image fails.

### v360 · 2026-12-26

一、桌面左下角账号头像恢复正圆：登录头像、未登录图标、加载占位统一 40×40，SVG 图标不再放大裁切。
二、Desktop account avatar is a true circle again: avatar, sign-in icon and loading placeholder share one 40×40 box; the SVG icon no longer scales up or clips.

### v359 · 2026-12-26

一、推荐池停滞自愈、国内直连图片走同源代理、基础体验修复。
二、Feed pool self-heal and CN direct media routing.

### v358 · 2026-12-26

一、横滑跟手更流畅：绘制合并到每帧一次、顶栏下划线从左缘跟随、不再偶发卡死钉住。
二、Smoother channel swipe and topbar underline follow.

### v357 · 2026-12-25

一、详情页可以把仓库存入 GitHub 星标列表；接口加限流和严格校验，只往列表里加、不会误删。
二、Save a repo into your GitHub star lists from the detail page; the API is rate-limited and add-only, so it never removes a list by accident.

### v356 · 2026-12-25

一、加载圆圈真正转起来，不再是摆设。
二、Loading spinner actually spins.

### v355 · 2026-12-25

一、捐赠口令发邮件到 eason@songsong.win。
二、Donation passphrase by email.

### v354 · 2026-12-25

一、下载页图标排版修复：图标在左文字在右，品牌图标换正版。
二、Download page icon layout fixed.

### v353 · 2026-12-25

一、下载页各平台加品牌 SVG 图标。
二、Brand SVG icons on the download page.

### v352 · 2026-12-25

一、删掉网站上的价格数字，价格体系确定后再公布。
二、Removed price figures from the site.

### v351 · 2026-12-25

一、下载页直达：打开 /download 直接进下载页选平台，不再自动跳 APK 下载。
二、Download page direct: /download opens the download page on every platform, no automatic APK download.

### v350 · 2026-12-25

一、下载页统一捐赠入口：微信支付宝口令捐赠备注联系方式，上架后按金额兑换会员。
二、Unified donate entry on the download page.

### v349 · 2026-12-25

一、星标子目录接口上线，可把仓库存进 GitHub 星标列表。
二、Star lists API: save repos into GitHub star lists.

### v348 · 2026-12-25

一、安卓 1.0.64：网页登录回调不再被 App 截走。
二、Android 1.0.64: web login callback no longer hijacked by the app.

### v347 · 2026-12-25

一、桌面左下角头像强制正圆，不再椭圆拉伸。
二、Desktop avatar is now a true circle, no more ellipse.

### v346 · 2026-12-25

一、安卓版 1.0.63：登录页手势返回回到应用，不再卡住。
二、Android 1.0.63: back gesture on the login page returns to the app.

### v345 · 2026-12-25

一、推荐默认更偏新鲜仓库，少刷旧项目。
二、Recommendations now favour fresher repos by default.

### v344 · 2026-12-25

一、删掉右侧无用进度条。
二、Removed the useless right-edge progress bar.

### v343 · 2026-12-25

一、Web App 底部安全区不遮挡；非安卓设备不显示安卓安装包。
二、Web app bottom safe area fixed; APK entry only on Android devices.

### v342 · 2026-12-25

一、频道横滑预览页不透明裁切，不再双影重叠。
二、Channel swipe preview is opaque and clipped, no more ghost overlap.

### v341 · 2026-12-25

一、左上角返回按钮可点区域和层级修复，安卓版同步生效。
二、Top-left back button tap target and layering fixed, Android included.

### v340 · 2026-12-25

一、桌面右侧栏跟随混色，不再白一块。
二、Desktop right rail follows the ambient tint instead of staying white.

### v339 · 2026-12-25

一、删掉桌面账号椭圆按钮，头像正圆。
二、Removed the desktop oval account button; avatar is a true circle.

### v338 · 2026-12-25

一、桌面头像强制正圆，不再拉成椭圆。
二、Desktop avatar forced to a true circle, no longer stretched oval.

### v337 · 2026-12-25

一、桌面右侧栏加载时也展示，账号按钮改圆形头像。
二、Desktop right rail shows while loading; account button is a round avatar.

### v336 · 2026-12-25

一、动画弹簧加两秒半上限，Firefox 不再被页面拖慢。
二、Spring animations capped at 2.5s so Firefox is no longer slowed by the page.

### v335 · 2026-12-25

一、信息流看门狗：加载超过十秒自动恢复热门频道，不再卡死。
二、Feed watchdog: loading over ten seconds recovers to the hot channel instead of hanging.

### v334 · 2026-12-25

一、桌面端绑定账号后不再卡死，启动等待有上限。
二、Desktop no longer hangs after account binding; boot waits are capped.

### v333 · 2026-12-25

一、桌面版自动更新签名密钥已生成并配置。
二、Desktop auto-update signing key generated and configured.

### v332 · 2026-12-25

一、仓库清单补齐，推送警告清零。
二、Repo manifest completed, push warnings cleared.

### v330 · 2026-12-25

一、桌面版改本地构建，不跑 GitHub Actions，不耗额度。
二、Desktop builds run locally, no GitHub Actions minutes used.

### v329 · 2026-12-25

一、仓库彻底清理：历史安装包移出、隐私扫描门禁上线、多智能体协作协议入仓。
二、Repo cleanup: old packages removed, privacy scan gate live, agent collaboration protocol in the repo.

### v325 · 2026-12-25

一、macOS 与 Windows 桌面版立项：Rust 原生壳加自动更新，构建流水线已就绪。
二、macOS and Windows desktop apps started: Rust native shell with auto update, build pipeline ready.

### v324 · 2026-12-25

一、下载页上线：侧边栏只写下载，点开是全平台下载页，安卓可下，其余平台即将推出。
二、Download page: the sidebar entry opens a full platform download page, Android available, others coming soon.

### v323 · 2026-12-25

一、智能卡话题标签悬停不再变空白，底色与文字一起变。
二、Smart card topic chips no longer go blank on hover; background and text change together.

### v322 · 2026-12-25

一、桌面侧边栏排版：安卓下载只留一个入口，搜索与登录一行排齐，不再挤成补丁。
二、Desktop sidebar layout: one Android download entry, search and sign-in aligned in one row.

### v321 · 2026-12-25

一、全面审计第一批：频道标签不再被全局描边误伤，桌面右栏去模糊，滑动收尾不再硬截断。
二、Audit batch one: channel chips no longer get global outlines, desktop rail blur removed, swipe settle no longer hard-cuts.

### v320 · 2026-12-25

一、频道横滑背景混色随滑动渐变，不再落地硬切闪现；顶栏标签条不再抽搐，下划线平滑跟手。
二、Ambient background now blends during channel swipe instead of flashing on landing; tab strip no longer twitches, underline follows smoothly.

### v319 · 2026-12-25

一、频道滑动三修：不再卡在中间等网络、页面追上手指导航、每个页面都能左右滑切换频道。
二、Channel swipe fixes: no more sticking mid-page waiting on network, the page catches up to the finger, and swiping works from every view.

### v318 · 2026-12-25

一、桌面端修复：侧边栏不再被手机胶囊样式套成大椭圆，导航恢复干净三栏。
二、Desktop fix: the sidebar is no longer wrapped in the phone pill style; clean three-column layout restored.

### v317 · 2026-12-25

一、频道标签条和下划线跟手平移，顶栏外壳不动；侧边按钮无底色圆圈。
二、Channel tab strip and underline follow the finger while the top bar shell stays still; side rail icons have no disc.

### v316 · 2026-12-25

一、侧边按钮去掉底色圆圈，只留图标和数字。
二、Side rail buttons lose the disc behind the icons; icon and count only.

### v315 · 2026-12-25

一、频道横滑改为直接平移：顶栏不动，只有信息流页面跟手滑动，下一频道从侧边滑入。
二、Channel swipe is now a direct translation: the top bar stays still, only the feed page follows the finger, and the next channel slides in from the side.

### v314 · 2026-12-25

一、仓库彻底清理：历史截图脚本、截图、内部审议与决策记录全部移出公开仓库，只留源码与公开文档。
二、Repository cleanup: historical shot scripts, screenshots, internal reviews and decision logs removed from the public repo; only source and public docs remain.

### v313 · 2026-12-25

一、三路审计修复：顶栏模糊真正关掉、全局隐藏守卫、媒体卡发光重影与乱框清掉；下拉刷新和边缘返回整页跟手，返回弹簧走完再切页不硬切；长按有即时反馈。
二、Three-way audit fixes: top bar blur truly off, global hidden guard, media glow/heavy shadow/blanket frames removed; pull-to-refresh and edge back move the whole page, back spring finishes before the route changes; long press gives instant feedback.

### v312 · 2026-12-25

一、频道横滑重做成整页连贯滑动：背景、信息流、顶栏作为一整页跟手，下一频道同结构整页滑入，页面接缝干净。修掉左上角桌面导航残影，iPhone 不再显示安卓下载按钮。
二、Channel swipe rebuilt as one coherent page: ambient ground, feed and top bar move together under the finger, the next channel slides in as the same page structure with a clean seam. Desktop-nav ghost labels are gone, and iPhone no longer shows the Android download button.

### v311 · 2026-12-25

一、修掉菜单残影：打开菜单时不再和频道横滑抢同一帧，横滑预览不会留在菜单下面，加载画面也不会叠出两个 gitgit。
二、Menu ghost residue fixed: opening a sheet no longer shares a frame with channel paging, the swipe preview cannot linger under the menu, and loading no longer shows two gitgit wordmarks.

### v310 · 2026-12-25

一、悬浮控件去掉玻璃高光：顶栏、侧轨、搜索、设置、标签、按钮和提示统一改成实底加一条 1px 细线，只留一层很淡的微影，不再发光、不再模糊。
二、Floating controls lose the glass highlight: top bar, rail, search, settings, chips, buttons and notices now use a solid surface with one 1px hairline and only a faint micro shadow. No glow, no blur.

### v309 · 2026-12-25

一、顶栏悬浮控件松一点：下载、搜索、头像三个圆钮略收小，间距和内边距加大，胶囊略增高；频道标签分到更多宽度，不再挤成一团，触控范围不变。
二、Top-bar breathing room: the download, search and avatar circles shrink a touch, gaps and inner padding grow, and the capsule gets slightly taller; channel labels gain width instead of crowding, with touch targets unchanged.

### v308 · 2026-12-25

- 安卓版下载不再藏着：首页顶栏就有「安卓版」按钮，设置、关于、分享海报页也都有大大的下载入口，点开直接下载官方安装包。
- 记住一个短链接就行：gitgit.songsong.win/android 打开就是最新安卓版，群里发这个最省事。
- Android download is no longer buried: an Android pill sits in the home top bar, and Settings, About and the share poster all carry a big download entry.
- One short link to remember: gitgit.songsong.win/android always opens the latest Android build.
- 新项目提醒重做：浏览时新内容静默排队，不再弹「有几个新项目」盖住顶栏；只有你下拉刷新或切频道后，才在首页短暂回执更新了几个，历史等二级页绝不残留。
- New-item notices redesigned: arrivals queue silently while browsing instead of a pill over the top bar; only after pull-to-refresh or a channel switch does Home briefly receipt how many landed, never lingering over History or other secondary pages.

### v307 · 2026-12-25

- 全站控件改 iOS 27 悬浮逻辑：顶栏、搜索、头像、侧轨、桌面导航、半屏关闭、搜索框、分段和按钮统一悬浮胶囊材质，内容从下面穿过。
- 二级页返回、标题、操作悬浮常驻，下滑不用再滑回去找返回键。
- 历史等二级页返回键失效修好：从头像菜单进历史、星标、发现、通知、设置、主页，左上角返回都稳稳回上一页，不再点了没反应或直接退出。
- Floating controls site-wide, iOS 27 style: top bar, search, avatar, rail, desktop nav, sheet close, search box, segmented controls and buttons share one floating glass material over scrolling content.
- Secondary-page back, title and actions float and stay put while scrolling; no more scrolling back up to find Back.
- Back button fixed on History and every secondary page: entering History, Stars, Discover, Notifications, Settings or Profile from the avatar menu now returns reliably instead of doing nothing or exiting.

### v306 · 2026-12-25

- 安卓侧滑返回修好：发现、历史等二级页侧滑先回上一页，不再直接跳回桌面；主页才退出。
- 弹窗和大图侧滑先关弹窗，主页侧滑才退桌面且保留刷到的位置。
- 右侧进度条好选了：发现、历史等列表页右侧换成 44px 宽触控带，抓住跟手拖就能快速滚动，点轨道直接跳到那一段，不再拖半天选不中。

- Android swipe-back fixed: secondary pages go back one page first instead of exiting to the launcher; only home exits.
- Sheets and lightbox close first on swipe-back; home exit keeps your feed position.
- Right-edge progress bar is grabbable now: list pages get a 44px touch strip that follows your finger for fast scrolling, and tapping the track jumps there.

### v305 · 2026-12-25

- 结构速览提速：刷到卡片停稳就提前把 README 拉好，点开详情速览直接在；看过的项目速览存本机，冷启动重开也先秒出再刷新。
- 智能总结翻译不再译一半卡住：整批一次译完一起显示，翻译引擎并行竞速封顶等待，慢的那条不再拖住整屏。

- Glance speed: README prefetches when a card settles, so the digest is ready on detail open; seen digests cache on-device and paint instantly on cold reopen.
- Summary translation no longer half-sticks: rows translate as one batch and paint together; engines race in parallel with capped waits.

### v304 · 2026-12-25

- 加载体系统一：关注、资讯、错误页都用同一套品牌字呼吸，错误文案深浅色都看得清。
- 左右横滑残留修复：切换不再留灰条和旧页面，指示器跟手不卡顿。
- 来源分区点开直接刷该分区信息流：GitCode 四个分区和顶栏 GitCode 频道都不再展开列表，进全屏卡片上下刷，点卡去原站。
- 删掉不明所以的底部弹窗：点分区不再弹正在刷，星标、关注、复制等原地已有反馈的不再重复弹。

- Loading unified: Following, News and error states share the breathing wordmark; error text is readable in both themes.
- Channel-swipe residue fixed: no grey strip or stale page after switching; the indicator follows without jank.
- Source partitions open straight into their swipe feed: the four GitCode partitions and the top GitCode channel no longer expand a list; cards swipe full-screen and tap through to the original.
- Meaningless bottom popups removed: no loading toast on partition tap, no duplicate receipts where star/follow/copy already show in place.

### v303 · 2026-12-25

- 全站动画丝滑修复：加载、过渡、二级弹窗只走合成层，不再每帧重绘全屏。
- 频道横滑跟手 1:1，邻页预览、松手按速度吸附；边缘返回跟手。
- 实时新内容浏览中静默排队，刷新才进队首并短暂回执更新了几个。
- 星标成功麋鹿爆发；设置里更新日志各端明细站内直接看。

- Animation smoothness: loading, transitions and sheets are compositor-only, no full-screen repaint per frame.
- Channel swipe follows the finger 1:1 with neighbour preview and velocity snap; edge-back follows too.
- Fresh items queue silently while browsing and enter at the head on refresh with a brief receipt.
- Moose burst on star; per-platform changelog readable in Settings.

### v296 · 2026-12-25

- 搜索体系化：粘贴 GitHub 链接自动精确置顶，@用户、topic:、language: 都能识别；搜 owner/repo 精确仓库永远第一，不再被蹭名仓库抢位。
- 搜索首页有最近搜索和热门话题，空结果给拆词建议；中文关键词按同义词找，敏感词服务端零返回。
- 加载动画固定为品牌字呼吸加细弧，深浅色一致，旧骨架块删掉不再互相遮盖。
- 滑动性能修复：滚动帧只做最少写入，去掉整屏遮罩和常驻合成层，快速上下刷不再抽搐。
- 个性化推荐补齐：关注也学口味，设置里能看你的口味、能关、能清；为什么推我、关键词屏蔽、手动滑杆调节口味都上线了，口味只存本机不上传。
- 顶栏标签去掉方形遮罩，只留文字加下划线；整页外框细线删除，智能卡片细线保留连续曲率大圆角。

- Search overhaul: pasted GitHub links pin the exact repo first; @user, topic: and language: intents are recognized; owner/repo exact matches always rank first.
- Search home shows recent searches and hot topics; empty results suggest split keywords; Chinese keywords match synonyms.
- Loading is now the breathing serif wordmark with a thin arc, consistent in dark and light; old skeleton blocks removed.
- Swipe performance fixed: minimal per-frame writes, no full-screen mask or resident layers, fast swiping no longer stutters.
- Personalization completed: follows teach taste, taste is visible/off/clearable in Settings, why-this-repo, keyword blocking and manual taste sliders added; taste stays on-device.
- Top tabs lose the square mask (text + underline only); page frame line removed, smart-card hairline kept with continuous-curvature corners.

### v295 · 2026-12-25

- 删掉未经授权的整卡圆框和搜索圆框，恢复沉浸无框页面，并加守卫防止再出现。
- README 全文翻译：有官方中文直接显示并标注，没有的点「翻译全文」分段翻译，代码不译，译文全站缓存共享，可切换原文。
- 关键词搜索上线，中文词也能搜到对应项目。

- Removed the unauthorized card/search outline frames, restored the frameless immersive page, guard added against regression.
- Full README translation: official Chinese shown when available, otherwise tap Translate for segmented translation; code untouched, cache shared site-wide, original toggle included.
- Keyword search shipped, including Chinese terms.

### v294 · 2026-12-25

- 关注、星标、复刻、稍后看都有图标形变动画和即时反馈，不再只靠小弹窗。
- 页面切换改为方向感知的滑入滑出，左边缘返回手势跟手，告别硬切。

- Follow, star, fork and watch-later now morph their icons with instant feedback instead of toast-only.
- Page transitions slide with direction, edge-back follows your finger, no more hard cuts.

## 安卓版 / Android

### 1.0.62 · 2026-12-25

- 侧滑返回按安卓预测性返回规范重做：二级页先回上一页、弹窗先关、主页侧滑才退桌面且保留刷流位置；手势跟手缩放，取消回弹。
- 设置页同口径：浮层、关于页先退，最后回信息流。

- Swipe-back rebuilt to Android predictive-back rules: secondary pages and sheets go back first; only the home feed exits, keeping your place. The gesture follows your finger and springs back on cancel.
- Settings follows the same order: overlay, About, then back to the feed.

### 1.0.61 · 2026-12-25

- 修复闪退：旧版启动即崩的问题修好，装不上的重新下载覆盖安装即可，不用卸载。
- 设置页改为安卓原生页：苹果式分组列表加 GitHub 图标与品牌色，圆角统一连续曲率，深浅色都适配。
- 国内多线路自动择优：信息流、接口、README 与媒体图按实测速度选线，镜像只走匿名公开内容，账号动作永远直连。
- 平板竖屏卡片底部不再被裁切，评论草稿登录回跳保留，资讯卡支持长按。
- App 内自动检查更新：有新版弹窗提示，下载后走系统安装器。

- Crash fix: the launch crash is fixed; re-download and install over the old version, no uninstall needed.
- Settings is now a native Android page: Apple-style grouped list with GitHub icons and brand colors, unified continuous-curvature corners, dark and light.
- Mainland multi-line auto-routing picks the fastest measured line for feed, API, READMEs and media; mirrors carry anonymous public content only, account actions always direct.
- Tablet-portrait cards no longer clip at the bottom, comment drafts survive the sign-in round trip, news cards support long-press.
- In-app update check with system installer handoff.

## DSH 插件 / DSH plugin

### 0.2.0 · 2026-12-24

- dsh-gitgit 0.2.0 已发布到 NPM，可直接安装：DSH 里内嵌 gitgit 信息流，设置页与主站同口径。
- 插件内嵌页与网页版同批更新：搜索、加载动画、推荐、细线口径在插件里自动同步，不用等插件发版。
- 更新日志改为站内直接展示各端明细，不再只有跳转 GitHub 一个入口（本页即是）。
- 0.2.1 登录契约（一次性授权票据、防重放、登出撤销）已在主仓备好，待 DSH 侧发布到 NPM，发布后此处同步版本号。

- dsh-gitgit 0.2.0 is on NPM: gitgit feed embedded in DSH, settings aligned with the main site.
- The embedded page updates with the web version: search, loading, recommendations and hairline rules sync automatically.
- Changelog now shows every platform in place instead of only linking out to GitHub (this page).
- 0.2.1 sign-in contract (one-time grant ticket, anti-replay, logout revoke) is ready in the repo, pending DSH-side NPM publish; version here will sync then.

## iOS 版（预留） / iOS (reserved)

### 未发布 · 2026-12-25

- iOS 原生版尚未发布，先用网页版添加到主屏幕，体验与正式版接近。
- 上架准备已完成调研：个人账号可先行，海外区先上、国内备案同步，买断走应用内购买；正式发布时本栏写明版本号与更新明细，不拿预留冒充已发布。

- No native iOS release yet; add the web version to your Home Screen for now.
- Store research done: personal account first, overseas storefronts first with China filing in parallel, buyout via in-app purchase; this section will carry the real version and notes at launch.

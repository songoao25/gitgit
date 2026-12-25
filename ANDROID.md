# gitgit Android

## v306 安卓预测性返回体系（APK 1.0.62 / versionCode 63，2026-12-25，修完待维护者验收）

- 用户反馈发现/历史等二级页侧滑直接回主屏幕。根因：壳返回只认 WebView canGoBack，SPA 二级页冷恢复/深链深度 0 时直接 finish。定版：壳先问网页层 __gitgitNativeBack（sheet>二级页/作者流>主页根），再 WebView 历史（OAuth），主页根 moveTaskToBack 保留任务，全路径无 finish；API34+ OnBackAnimationCallback 跟手缩放/取消回弹，API33 普通回调，26-32 onBackPressed 同顺序；设置页同形态。审计正本 design/android-back-system-20261225.md。守卫 v306 变异红。真机未验。

## v293 v292 审议阻断修复 + 清仓/多线路同批顺延（APK 1.0.61 / versionCode 62，2026-12-24，修完待维护者验收）

- 级联补四处探针：rail clip-path/height、settings 可见卡 transform、圆点 opacity、smart-meta span font-size，变异逐项红 + shot-v293 计算值断言。P2：#17 平板裁切预算级联入 guards 门、shot-tablet-clip 扩 21 档统一档数口径、概览/app-version 同步清仓轮（#15/#17/#12）与 A19/A20 已修。同批吸收 v291/v292 守卫轮与 E 队国内多线路自动择优（routes 变异 4 红、tree 变异 13 红）。v289 变异 91 红、v290 变异 35 红。
- 版本五处同步 v293/1.0.61/versionCode62（Manifest、site/app.js APK_VERSION、site/app-version.json、push 清单、本文）。详见 design/review-v293-fixlog.md。未部署未推 GitHub，等维护者点头。真机未验，概览图为设计稿绘制非截图，不自称合格。

## v290 探针补守卫 + DSH PR19/PR20 本地等价修（APK 1.0.58 / versionCode 59，2026-12-24，修完待维护者验收）

- B3 守卫补执行：renderSettings 四子页可见集/owner 冷深链/标题映射、A13 真 openSheet 三段序列、徽章 githubusercontent 截图语料、概览图禁 del/切片赋值、圆点 top 入级联，探针 P01/P02/P03/P07/P08/P13/P05 变异逐项红（v289 守卫变异 48→60）。PR19 本地等价修：hasDetailRail 1280 断点，1024–1279 点击开 sheet（量测四档）；PR20 本地等价修：深色 .card::before paint-only 表面，版本号重钉 v290。P2 review 按钮/空状态文案 + topics「话题」标题口径。PR #19/#20 本体未合并，关系登记 COLLABORATION-DSH.md §10。
- 详见 design/review-v290-fixlog.md。未部署未推 GitHub，等维护者点头。真机未验，不自称合格。

## v289 v288 独立审议阻断修复（APK 1.0.57 / versionCode 58，2026-12-24，修完待维护者验收）

- B2 设置子页 hidden 级联真修复（[hidden] display:none!important、标题去重、review 冷深链等 auth），Chromium 实测四子页可见卡片=1；B3 守卫行为级（JS 提取执行/Java 条件求值/CSS 级联计算/引用链解析，变异 48 红、等价好写法绿，降级明示）；P2 概览图禁截断、矮档圆点移顶、BADGE_SRC_RE 收窄、A13 重试同 sheet 判断、矮档 topics 整行/让位量测。
- 详见 design/review-v289-fixlog.md。未部署未推 GitHub，等维护者点头。真机未验，不自称合格。

## v288 智能卡修复 + v287 审议阻断销账（APK 1.0.56 / versionCode 57，2026-12-24，修完待维护者验收）

- 智能卡应用内浏览器修复：子块不收缩禁半行切字、元信息换行完整（矮档低优先级整项让位）、复制钮 Primer 中性底图标+文字内嵌同心圆角触控 44 带已复制态、长命令省略不挤按钮；六窄高尺寸真实 rea 量测全过，旧形态复刻对照图。
- B1 关注/粉丝不闪假空、B2 设置真子页只开对应区块（trTest 自动测试/review 自动拉/blocked 落名单，parity 纠错）、B3 守卫语义钉+变异（死钮/白名单/外跳/忽略未来版/设备码/scheme/夜闪屏/分页/大图下标/shellEn/群码改年）、B4 概览第二页改登记清单+G7 chevron 特异性真统一。P2：资料库 tab 返回、手动检查反馈、大图去重下标/链接图/徽章排除、GitCode 单入口、通知重试不压栈、示例账号说法纠正；A14/A17/A19/A20/A24 登记图上明示。
- 详见 design/review-v288-fixlog.md。未部署未推 GitHub，等维护者点头。真机未验，不自称合格。

## v287 安卓审计优化轮（APK 1.0.55 / versionCode 56，2026-12-24，修完待维护者验收）

- A07 返回回来路（goBackInApp+深度+滚动恢复+通知不重拉）、A25 未登录关注空状态、A26 发现分区单源派生、A13 通知站内详情+横幅+外链图标、A18 设备码复制+打开授权页（原生桥白名单 github.com/login/device）、A15 镜像深链双域名 autoVerify（assetlinks 双域名已只读核 200/同指纹）、A16+A10 闪屏 values-night 跟随系统+主题/语言 SharedPreferences+壳双语、A04 关注/粉丝列表（?list=/分页/三态/gh.js 白名单）、A23 大图页四处统一、A21 UpdateManager 单实现（忽略版本+检查时间持久化、稍后全局、防连点）、A09 双端设置清单单一事实源（design/settings-parity-v287.md）+原生社群/待审核/保存并测试行、A22 群码文案派生+守卫到期告警（新码待维护者提供，不修图）。
- G 类顺手：G2 字重归并（新面）、G6 表单继承锁、G7 chevron 单形态、G11 按钮 16px；G1/G3/G4/G5/G8/G9/G12 登记未修，G10 关注色待维护者拍板。详见 design/review-v287-fixlog.md。
- 守卫 tests/github-v287.mjs 接入 guards.mjs（变异 21 项全红、真修复放行）；guards 459 PASS、feed-logic 26 PASS、server-behavior 全过。旧守卫 locus 同步 UpdateManager。版本五处同步 v287/1.0.55/versionCode56。APK 本地构建签名同字节。未部署未推 GitHub，等维护者点头。真机未验，概览图为设计稿绘制非截图，不自称合格。

## v286 审议阻断修复轮（APK 1.0.54 / versionCode 55，2026-12-24，修完待独立审议）

- 概览图补中段视口（review-v285 P0）：7 图编号 1浅上/2浅中/3浅下/4深上/5已登录上/6对照/7英文上，生成器 design/android-v286-overview.py 的 VIEWPORTS 表锁定偏移（浅上0/浅中613/浅下1441dp）；图2 内容分区14行（热门/关注/资讯/AI/新项目/有趣/近期热门/GitCode/自托管/开发工具/Python/TypeScript/Rust/Go）+组尾脚注完整可见，含 tools/fileCode/cpu/terminal 图标；每图图注写明本图可见范围与裁切行，省略清单列全未画态（自定义字段/空状态/sheet/alert/toast/关于正文/屏蔽非零态/深色与英文中下段等）。图7 示例态口径：界面语言跟随系统且设备语言 English（值 System），非显式选 English。
- 守卫三漏检补检（P1）：tests/github-v286.mjs 查视口覆盖（按 tokens 重算每行区间，浅中独占断言14行+脚注完整、浅上/中/下并集断言每行完整，跳行变异红）、双语硬编码（CJK 字面量必须在 t(zh,en) 内，语言自称除外，toast/sheet/行文案退回硬编码变异红）、图标语义指向（分区/行题/推荐三张行↔图标映射表锁进守卫，moon 只在外观行等，互换变异红）。变异集扩至 38 项全红、真修复放行 5 项绿（守卫内实测）。
- A10 残余（P2）：分区名改本地 channelLabel(id) 双语映射，本页即时切语言同步换名，不再等快照；更新 notes 双语（site/app-version.json notes+notesEn），设置更新弹窗跟界面语言、壳更新弹窗跟设备语言。
- 图标出处（P2）：app.js 之外 15 个图标官方文件名登记 design/octicons-registry-v286.md（@primer/octicons build/svg，cache 为官方 cache-16.svg 非自绘复合）；path 与上游逐字节一致性本轮未重抓比对，登记口径见该文件，不冒充已核。
- 版本五处同步 v286/1.0.54/versionCode55（Manifest、site/app.js APK_VERSION、site/app-version.json、push 清单、本文）。守卫 tests/github-v286.mjs 接入 guards.mjs，guards 458 PASS。APK 本地构建同字节（见 design/review-v286-fixlog.md）。未部署未推 GitHub，等维护者点头。真机未验，概览图为模拟绘制非截图，不自称合格。

## v285 审议阻断修复轮（APK 1.0.53 / versionCode 54，2026-12-24，修完待独立审议）

- 概览图=代码：按 Java 真实组序重绘（账号→外观与语言→翻译→内容分区14行→推荐偏好→屏蔽→系统→关于与帮助），图1/2/3/6 顶部视口、图5 底部视口（v286 更正：当时内容分区第5–14行未出现在任何交付图、图注口径不实，见 review-v285 与 v286 节）；默认值跟随系统/跟随界面（中文）；已登录示例为虚构账号 @octocat，交付文件关键词扫描零命中。
- 图标每行唯一（官方 Octicons，MIT）：person/signOut、moon/translate/comment/detail/gear、flame/people/megaphone/star/rocket/heart/zap/fork/database/tools/code/fileCode/cpu/terminal、compass/clock/bookmark/sync、shield/blocked/trash、bell/cache、download/github/book/mail、homePlus（关于页官网）、search（空状态）、info（未知分区兜底）。Octicons 无语言 logo，Python/TypeScript/Rust/Go 用 code/fileCode/cpu/terminal 通用代码类图标区分。死图标与全部别名已删。
- 无障碍：返回钮读屏可达（IconView 平面模式不再无条件隐藏）、valueRow 空值不读 null 不建空节点、禁用行/字段读屏报禁用态、segmented 描述带行题、sheet/alert 模态隐藏背景。
- A10 双语：快照带 lang，原生设置全部行/组头/值/按钮/sheet/toast/关于页按界面语言中英跟随（system 跟设备语言）；语言行选完本页立即切换。
- segmented 168x48 容器、段高44；非文字边界加深（tile/switchOff/pressed，glyph/tile 对比仍 ≥4.5）；宽屏顶栏发丝线与组发丝线等长、columnInset 扣 insets；下载防重入+receiver 注销、actions 去重、屏蔽一零一非零只显非零行、计数与版本号等宽。
- 登记偏离：自定义翻译 API Key 仍明文存本机 SharedPreferences（脚注属实），加密存储待 keystore 方案；glyph 19dp 与 17sp headline 槽共用已登记 tokens deviations。
- 版本五处同步 v285/1.0.53/versionCode54（Manifest、site/app.js APK_VERSION、site/app-version.json、push 清单、本文）。守卫 tests/github-v285.mjs 接入 guards.mjs，guards 458 PASS，变异集 24 项全红。未部署未推 GitHub，等维护者点头。真机未验，概览图为模拟绘制非截图。

## v284 重复登录修复 + 全页审计 + 树状动线总览（APK 1.0.52，2026-12-24，待发）

- 维护者指出未登录头像行+「登录 GitHub」行重复。修：未登录头像行本身即唯一登录入口（登录 GitHub+chevron），删重复行；已登录 @login+退出不重复。守卫 tests/github-v284.mjs 新增重复入口检查（登录 action 只许一个入口，变异红灯）。
- 全页低级错误审计销账：版本/更新只留设置一处（关于 hero 显示版本）、免责声明只留关于正文、翻译脚注仅自定义时显示、自动翻译关时目标/服务商降透明不可点、目标语言显示跟随界面实际值、行改名目标语言/服务商、屏蔽组零值合并一行+已屏蔽可点回网页恢复+全部清除独立行、系统组改名+清除网页缓存名实相符、使用指南移关于与帮助、空值行不建空节点、长文案单行省略、重置推荐画像加确认、检查更新防重入、onResume 刷新通知权限、关于进出滚动保存恢复、ime insets。
- 图标去重宣称（v284 当时未真去重，zap/database 仍重复；v285 已逐行真去重，见上节）（官方 Octicons MIT）：外观 moon、界面语言 globe、自动翻译 zap、目标语言 list、服务商 gear、热门 flame、资讯 megaphone、近期 zap、新项目 rocket、自托管 database、开发工具 code、存储 database、关于 github、官网 home。segmented 168x48 容器、段高44 触控达标（v285 更正口径），深色选中 #484F58，按压色与选中错开。
- 树状动线总览：design/android-tree-overview.py 生成 screenshots/android-tree-overview-1..4.png，71 节点对账代码，26 项审计标红/绿；边绘边审计当场修 A02/A03/A05/A06/A08/A11/A12（菜单重复登录、详情评论入口、资料库 tab 路由、壳内安装行、发现页设置命名等），其余登记 design/android-tree-nodes-v284.md 待修。
- 版本五处同步 v284/1.0.52/versionCode53，guards 458 PASS。未部署未推 GitHub，等维护者点头。真机未验。


## 形态评估（长期标准）
- 现状：原生 Java 单 Activity + 系统 WebView 套壳（非 React Native/Flutter，无第三方运行时依赖）。
- 结论：长期保留套壳。理由：产品本体是 Web 信息流，网页同批更新即安卓更新；原生重写会双倍维护手势/翻译/详情且必然漂移。原生层只做系统能力：深链、Cookie 落盘、edge-to-edge、自动更新、返回栈。
- 触发重评条件：需推送/后台/离线包/上架审核要求原生功能时，再加原生模块，不推倒。

## 近五年大版本适配
| Android | API | 状态 |
|---|---|---|
| 11 | 30 | 支持（minSdk 26 覆盖至 Android 8） |
| 12/12L | 31/32 | 支持，splash/圆角系统处理 |
| 13 | 33 | 支持，通知权限不申请（无推送不索权） |
| 14 | 34 | 支持 |
| 15 | 35 | targetSdk 35，edge-to-edge insets 适配 |
| 16 | 36 | 平台 36 编译，target 35 兼容运行；升 target 36 前须真机验 predictive back |
- WebView：系统 WebView 独立更新，旧 WebView 靠网页渐进增强+perf-lite 降级；UA 标记 gitgit-android 供网页识别。
- 权限最小化：INTERNET、ACCESS_NETWORK_STATE、REQUEST_INSTALL_PACKAGES（仅自动更新安装，用户确认）。

## 同步与自动更新
- 网页每次更新同批 bump APK versionCode/Name、site/app-version.json、下载链接（OPS 定版）。v268 起安装页文案/按钮/链接只认 app.js 里 `APK_VERSION` 一个常量，守卫锁定它与 AndroidManifest、app-version.json、push 清单、已构建 APK 五处全等，对不上不许发（此前文案写死 1.0.0 漏同步）。
- App 启动和回前台（30 分钟节流）查 app-version.json（no-cache，主站失败查备用入口 gitgit.pages.dev），versionCode 更新则弹窗，DownloadManager 下载后调系统安装器；同一版本点「稍后」本次运行不再弹；离线静默。下载地址只认本站 /download/gitgit-<版本>.apk。
- 网页内容本身实时同步，无需等 APK。

## 虚拟导航栏 / 安全区（v269）
- 用户真机截图：三键虚拟导航栏机型顶栏被状态栏压、底部「分享」被导航栏压；手势导航机型无此问题。根源：旧版把 insets padding 打在 WebView 本体上，WebView 渲染器忽略自身 padding，页面纹丝不动。
- 现行：WebView 外包 FrameLayout 根容器，API30+ 显式 decorFits=false，insets（systemBars ∪ displayCutout ∪ ime）pad 根容器；三键栏报全高、手势栏报小高，同一路径适配。API26-29 保持 decor-fits。键盘（ime）同路，评论框不被键盘压。
- 未验：安卓真机三键/手势两种导航模式实装观感。

## 性能
- 硬件层+offscreen pre-raster、perf-lite 关模糊大阴影、Cookie 即时落盘。
- 未验：真机帧率（无安卓真机），以用户反馈为准。

## 验收材料
- screenshots/android-acceptance.png（规格+界面）、android-acceptance.mp4（幻灯演示，非真机录屏，诚实标注）。

## 稳定可持续版（v270，行业规范对齐）
- 依据 Android 官方 WebView 指南与 Android 15/16 行为变更：edge-to-edge 强制（target 35）、预测性返回、渲染进程终止恢复、安全浏览。
- 渲染进程崩溃/被系统回收：`onRenderProcessGone` 重建 WebView 并回到原页面，不再整 App 崩。
- 进程被杀/折叠屏展开/分屏/改字体大小：configChanges 全量（smallestScreenSize/screenLayout/fontScale/density/layoutDirection）+ saveState/restoreState，页面与登录流程不丢。
- target=_blank/window.open、下载、文件选择：以前在壳里是死点击，现全部接通（新窗口走同一路由策略，下载走 DownloadManager，文件走系统选择器）。
- 断网/服务器 5xx/证书错误：原生重试面（不再黑屏），网络恢复自动重试；主站失败仍先切备用入口；证书错误永不放行。
- 主题：网页经 GitgitAndroid bridge 同步深浅色，状态栏/导航栏/root 区跟随，浅色不再上下黑带。
- 无障碍：双指缩放恢复，文字缩放跟随系统字体（封顶 110% 防卡片预算裁切）。
- 自动更新：下载状态校验（失败不进安装器）、未知来源授权检查（没授权跳系统设置页并说明），不再静默失败。
- 安全默认显式化：file/content 访问关、混合内容禁止、安全浏览开、地理位置关、scheme 白名单（file/content/javascript/data/blob/intent 直接丢弃）。
- 预测性返回：enableOnBackInvokedCallback + OnBackInvokedDispatcher（API33+），旧版走 onBackPressed。
- 未验：安卓真机（无设备）三键/手势、折叠/分屏、浅色系统栏、更新授权全流程。

## 1.0.43 闪退事故与修复（v272 / APK 1.0.44，2026-12-24）
- 已知：用户更新 1.0.43 后闪退打不开（群截图，至少一位真机）。未知：机型/Android 版本/WebView 内核、是否全员——但根因在资源层，与机型无关，推断全员必犯。
- 根因：v270 新增自适应图标 `mipmap-anydpi-v26/ic_launcher.xml` 后，旧 `res/drawable/splash.xml` 的 `<bitmap android:src="@mipmap/ic_launcher">` 在所有受支持设备（minSdk 26）上解析到 adaptive-icon XML 而非 PNG。系统建窗 inflate windowBackground 时 BitmapDrawable 解不出位图，抛 `<bitmap> requires a valid 'src' attribute`，onCreate 都没进就闪退。aapt2 只查引用存在、不查类型，编译全绿；无安卓真机冒烟，没人发现。
- 修复：splash 改指 `@mipmap/ic_launcher_foreground`（与旧 ic_launcher.png 同字节，观感不变）；monochrome 挪到 `mipmap-anydpi-v33`；启动非核心初始化全部 safeInit 包裹（insets/网络回调/返回回调/内核提示/更新检查），内核提示挪到 onResume 防 BadToken，restoreState/origin 读取加防御；守卫 v272 锁 splash bitmap src 类型与 safeInit，旧形态实测红灯。
- 教训：改资源类型（PNG→XML）必须回头扫所有引用方；安卓包发布前至少要有资源类型守卫，真机冒烟仍欠（无设备）。
- 安卓 17（API 37）专项核查（维护者补充：闪退机是安卓 17）：官方 all-apps 行为变更（内存限额、SMS OTP、KeyStore 上限、跨 profile loopback、后台音频）与 target 37 变更（本地网络权限、大屏方向、证书透明、静态 final、MessageQueue）均不涉及本壳启动路径；本包 targetSdk 35、compileSdk 36、无 native .so（16KB page size 不适用，zipalign 校验过）、edge-to-edge 已按 target 35 适配、predictive back 已注册 dispatcher。结论：不是安卓 17 专属崩溃，splash 资源类型错误在所有 API≥26 必犯，安卓 17 用户只是第一个报的（或第一个更新的）。修复对安卓 17 与旧版本同路。未安卓 17 真机验。
- 同批审计第二 P0：自动更新三参数 registerReceiver 是 API 33+ 方法，三元 flag 救不了签名，API 26–32 点「更新」必 NoSuchMethodError。已改按版本分支调用；WebView 创建失败改显重试面、UA null、renderer 重建、下载入队、深链 scheme、saveState/生命周期均加防御。守卫 v272 锁分支形态。

## 原生设置页（v274 / APK 1.0.45，2026-12-24）

维护者定版方向：主页面之类的内容面（信息流、频道、详情、评论、个人主页、搜索、资讯）完全移植网页版，不重设计；设置之类的相关内容（设置、关于、版本与自动更新、账号、主题/语言/翻译偏好、通知权限、存储缓存、反馈）是独立的安卓原生页面 `SettingsActivity`，设计语言永远走苹果规范（大标题、inset grouped 分组列表、连续曲率卡片、iOS 开关/分段控件、毛玻璃顶栏），不要 Material。上一轮三版概览作废。

- 衔接：网页头像菜单/个人页齿轮/关于入口在壳内经 `GitgitAndroid.openSettings(snapshot)` 跳原生页；原生页返回经 `__gitgitApplyNativePrefs` 把主题/语言/翻译/推荐/顶部分区同步回网页层即时生效（语言按网页既有口径 reload），信息流位置不丢。登录/退出是原生页发动作、网页层执行（会话 cookie 在网页层），两边状态一致。
- 自动更新在原生设置页「gitgit」组可见可点：当前版本 + 检查更新（同壳内契约：本站地址校验、DownloadManager、STATUS_SUCCESSFUL、未知来源授权引导、registerReceiver 版本分支）。
- 头像菜单「我的星标」未绑定 bug 同批修复（`infoStars` 绑 `renderLibrary("stars")`），守卫 v274 锁。
- 系统规矩：安全区/虚拟导航栏/手势栏 insets、系统返回手势、通知权限走系统设置、ColorOS 遮罩安全区不变；启动防御（splash bitmap、safeInit、registerReceiver 分支）与 adaptive icon 规范保持绿。
- 状态：本地备齐，未部署（额度门等维护者点头，与 1.0.44 闪退/图标修复同一待发包顺延为 1.0.45）。真机未验。

## 原生设置页分类体系（v275 / APK 1.0.46，2026-12-24）
- 维护者批评 v274 设置页太简陋、字体乱用、居中/对齐/组件要严格分类；按 Apple HIG 体系化研究重做原生面，内容面网页移植不换骨架、只做分类审计修违规。
- 字体分类：界面无衬线（SF Pro 角色，安卓系统字体映射）+ HIG 字阶 LargeTitle 34/41 Bold、Title2 22/28、Headline 17/22 Semibold、Body 17/22、Callout 16/21、Subheadline 15/20、Footnote 13/18、Caption 12/16，sp 跟随 fontScale；衬线仅 gitgit 品牌字标/git 字形；等宽仅版本号/API 地址/模型/Key；数字 tnum。
- 对齐分类：大标题左、导航小标题居中（滚动折叠淡入）、行标题左值右、组头组尾左、弹窗居中（系统）、空状态居中、账号卡左、关于 hero 居中、危险独立行居中红、行内动作左 accent。
- 组件分类：开关=即时二值、分段=少量互斥、对勾=多选项、chevron=进子页、按钮行=动作、滑杆=连续量（本页无）。
- 图标 29dp 圆角 7 语义色；间距页边 16/组间 28/组头距卡 7/行内 16x11 最小高 50/分隔线缩进有图标 57 无 16。
- 状态齐全：登录/未登录、更新检查中/已最新/有新版/失败重试、通知权限已授予/未授予、空分区空状态。
- 内容面分类审计 P0 已修：个人主页衬线泄漏、QR 字体栈孤岛、输入框字体继承；关注三色待维护者拍板。审计报告 design/content-classification-audit-v275.md，HIG 台账 design/apple-hig-ledger-v275.md。
- 守卫 v275 锁字体类别/字阶/对齐/组件/图标/间距，旧乱形态（衬线滥用、随手字号）能红。本地备齐未部署，额度门等维护者点头。真机未验。

## 原生设置页 v276（APK 1.0.47 / versionCode 48，2026-12-24）
- 独立审议 review-v275 的 R01–R16 逐条销账，见 design/review-v276-fixlog.md。
- 数值唯一源 design/apple-tokens-v276.json：Java T_ 常量、概览图、守卫三方对账；偏离 D1–D10 登记在 tokens 与台账 §16。
- 自绘居中 alert / 对勾底部 sheet / 胶囊 toast；矢量行图标；按下态、读屏 role/state、开关整行可点、segmented 命中 44。
- onConfigurationChanged 保滚动重绘；主题/语言切换保滚动；字段输入即保存；fontScale≥1.3 推荐行堆叠、≥1.6 navRow 堆叠；宽屏 ≥600dp 内容列 max 560 居中。
- 守卫重写 tests/apple-v276.mjs（剥注释查调用点/数值/对比度）+ 变异证明 tests/guards-v276-mutations.mjs。
- 状态：本地备齐未部署不推 GitHub（额度门），真机未验。

## 原生设置页 v277（APK 1.0.48 / versionCode 49，2026-12-24）
- 独立审议 review-v276 六条阻断逐条修复，销账见 design/review-v277-fixlog.md；概览图 8 张按 Java 实际公式重绘（导航栏/返回钮/组尾全画）。
- 数值唯一源 design/apple-tokens-v277.json（偏离 D1–D14，台账 §17）；segmented 段命中真 44dp（容器外高 48）；控件文字 fontScale 封顶 1.35× 已实现；sheet/alert 最大高+滚动；全部文字/底对比 ≥4.5（无文字豁免）。
- 读屏：行节点合并（子节点隐藏）、导航小标题 alpha=0 不可聚焦、toast live region、字段 labelFor。
- 守卫 tests/apple-v277.mjs 查使用点（几何令牌/颜色映射/接线/概览文案白名单）+ 变异 42 项 tests/guards-v277-mutations.mjs 全红、真修复放行。
- 状态：本地备齐未部署不推 GitHub（等维护者点头），真机未验。内容面 G1–G12 为分期排期债，不阻断原生面。

## 原生设置页 GitHub 原生重做（v282 / APK 1.0.50，2026-12-24）

- 维护者否决 v278（手绘图标+文字冒充+仿 iOS 令牌），推倒重做：按 GitHub 移动端官方截图逐像素量测（边距 20、行高 57、图标方块 32、分组卡圆角 22、标签 x86、分隔线缩进至标签、分组标题 22sp Semibold、底色 #EFF0F5；深色 Primer #0D1117/#151B23）。台账 design/github-native-research-v282.md。
- 图标全换官方 Octicons 16 网格 SVG 路径（primer/octicons，MIT，© GitHub, Inc.，关于页已注明），含 chevron/返回/对勾；禁手绘、禁文字冒充、禁 emoji。登记 design/octicons-registry-v282.md，守卫 tests/github-v282.mjs 锁路径哈希与旧丑形态。
- 渐变只剩品牌图标一处；头像中性底。功能契约不变（快照同步/检查更新/登录退出 web action/安全区/返回）。

## 原生设置页安卓通栏重做（v283 / APK 1.0.51，2026-12-24）

- 维护者否决 v282（特别丑、边界控制差）：根源是拿 iOS 商店营销图（440pt、英文、Liquid Glass 分组卡）当安卓真机。v283 按 Google Play 安卓官方图复测（412dp、白底通栏、无卡、无 chevron 行、行间无分隔线、边距 16、行距 56.4、方块 32）走 A 案通栏。台账 design/github-native-research-v283.md，数值唯一源 design/github-native-tokens-v283.json（Java T_ 常量与 tokens 一一对应，守卫 tests/github-v283.mjs 锁边界+禁彩虹方块+禁整卡 segmented，旧丑形态变异全红）。
- 定版：删分组卡（浅 #FFFFFF / 深 #0D1117 通栏）、边距 16、行高 56、图标方块 32 r7 中性统一底（浅 #EAEEF2 / 深 #21262D）+单色 Octicon、标签 x64 16sp、值 14sp 次级色、行间无分隔线、组间全宽发丝线+组头 14sp Semibold 次级色（组上距 24、头→行 12）、标题 22sp Bold、顶栏 52 含返回+标题+1px 底边。外观/语言/翻译服务改 nav 行「当前值+chevron」开对勾 sheet；推荐三档行内紧凑 segmented 168x36（v285 现行 168x48 容器、段高44，tile 浅 #DDE3EA / 深 #2A313A）。账号头像 48 中性底 person、名 17、副 13.5、行 76。开关 52x32 蓝，右缘与 chevron 右缘对齐（x374@390）。字阶只许 22/17/16/14/13.5/13，粗体只标题 Bold+组头 Semibold。
- 功能契约不变（快照同步/检查更新/登录退出 web action/安全区与虚拟导航/返回手势/字号缩放/无障碍/深浅色）。状态：本地备齐未部署不推 GitHub（等维护者点头），真机未验。

## 设计语言定版（2026-12-25 维护者拍板最优方案，S03 销账）

- 参照系本身就是合体：GitHub iOS 端 = 苹果 HIG 打底（大标题/分组列表/开关/分段/触控/安全区）+ Primer 品牌层（Octicons/语义色/GitHub 列表习惯）。gitgit 安卓原生面同理，不在苹果与 GitHub 之间二选一。
- 分工定版：苹果分类规范管字体/对齐/组件/触控（字体与字阶分类、对齐分类、开关=即时二值/分段=少量互斥/chevron=进子页等组件分类、触控尺寸、安全区）；GitHub 原生风格管图标/颜色/列表形态（官方 Octicons、Primer 语义色、GitHub 列表习惯与现行列表形态）。
- 口径效力：本文 v274「设计语言永远走苹果规范」、v282「GitHub 原生重做」、v283「A 案通栏」等段落是演进记录，不再按「苹果 vs GitHub 二选一」解读；与本节冲突时以本节分工为准。`design/review-v292-settings.md` 销账表 S03 的口径冲突就此消除。后续审原生面按此分工判：用了 Octicons/Primer 语义色不算偏离苹果分类，守苹果字体/对齐/组件/触控也不算偏离 GitHub 风格。
- 本节只定口径，不宣称现行实现已逐项符合或真机合格；实现符合度仍以守卫、概览图与维护者真机验收为准。

## 圆角体系与连续曲率（2026-12-25 维护者确认方向后打磨，未部署）

- 维护者原话：「方向对了，可以继续优化。统一圆角、连续曲率等等，继续朝着这个方向，这个方向风格非常好了」；出图新规：按用户动线树状图展示所有页面，大尺寸能放大看清细节。
- 统一圆角阶梯（按表面尺寸）：图标方块 32dp r7、分段内 r8、分段外 r10、空状态图标 56dp r12、品牌图标 64dp 与主按钮 r14、alert r16、sheet r20。方块/图标半径比 ≈0.22（7/32、12/56、14/64）。同心嵌套：内半径 = 外半径 − inset（分段 8 = 10 − 2）。间距阶梯 2/4/8/12/16/20/24。数值唯一源 `design/github-native-tokens-v286.json` 的 `radiusSystem` + constants（新增 `T_CURVE_EXPONENT_X100=400`，Java↔tokens 111 项对账）。
- 真连续曲率：所有非胶囊转角为超椭圆 |x/r|^n+|y/r|^n=1（n=4.0），Java `ContinuousDrawable`/`continuousPath` 采样 Path + ANTI_ALIAS 逐像素覆盖；概览生成器同公式多边形超采样。圆弧绘制（GradientDrawable setCornerRadius、drawRoundRect）与 CSS corner-shape 冒充均守卫禁绝，变异探针转红（守卫基线绿、68 变异全红，Java 编译通过；全量守卫 468 PASS / 1 FAIL 为既有 v200 FILES 登记截图缺失，与本轮无关）。alert/sheet/取消卡用 SquircleLayout 在 dispatchDraw 里超椭圆 clipPath 裁子视图（全 API 生效；clipToOutline 圆弧裁切已禁绝）。胶囊/圆形（开关、旋钮、头像、toast、抓手、返回热区）半径≥短边一半，圆形端为定义。
- 图标光学中心：Octicons 16 网格盒在方块内居中（translate=(w−glyph)/2，Δ=0）；字形包围盒偏移是官方美术内建光学对齐，不擅自按包围盒挪位。
- 证据图（设计稿，非真机）：`screenshots/android-settings-polish-progress.png`（进度一张图）、`android-radius-continuous-evidence.png`（曲率放大+逐像素覆盖+阶梯标本，深浅）、`android-tree-overview-v2-1~6.png`（全页面树按动线 6 幅，每幅 4800×3600，节点标 ●已有图/◐节点卡/○缺图），生成器 `design/android-radius-tree-figures.py`；设置概览 8 图已按超椭圆重出、图注标点不落行首。
- 状态：本地打磨未部署、未推 GitHub，真机未验，部署等维护者点头。

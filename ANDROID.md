# gitgit Android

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

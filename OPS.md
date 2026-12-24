# gitgit 运营手册（长期）

## 架构与额度
- 推荐池：GitHub Actions 每小时（UTC :23，避开整点调度拥堵；巡查 UTC :17/:47，池龄 >55 分钟自动补触发（v175 相位锁定修复，见下））`scripts/build-feed.mjs` 抓取生成 `site/feed.json` 提交回仓；浏览器从 raw.githubusercontent 拉取、失败回退站内 `/feed.json`，本地排序。Cloudflare 只托管静态 + auth/star/fork/follow 薄接口，KV 零依赖。**池归 Actions 所有：`push_repo.py` 不得推送本地 `site/feed.json`**（2026-12-21 事故：本地旧池随每次部署推送覆盖 Actions 新池，`generated_at` 停滞 5 小时+；已改为 FILES 排除 feed.json + `base_tree` 保留远端文件）。
- 额度：Actions 公开仓免费（GITHUB_TOKEN）；访客公开读走其 IP 额度（未登录 60/时，限流有缓存/池兜底+人话提示）；star/fork/关注走用户自己令牌额度。Pages Functions 只在登录/动作时计请求。
- 监控（成体系，2026-12-22 定，v114 落地）：`python3 scripts/cf-quota-monitor.py` 查 CF 全部额度（KV 读/写/删/列、D1 读/写行、Workers、Pages Functions、Analytics Engine 近24h）按 10%/20%/30%/50%/70%/90% 分级，带来源拆分；快速消耗=最近1h>日限额10% 或 >此前小时中位数5倍（且>日限额2%）；快速消耗或≥90% 写 scripts/.quota-stop 制止标记，push_repo.py 见标记拒绝推送（退出3），报告松松审核后 `--clear-stop` 才继续；退出码 0正常/2达10%+/3制止；查询失败报未知不当0。gitgit 本体零 KV（gitgit-feed worker 已删，v183 退役源码亦删并墓碑传播，禁复活），评论 D1 与匿名统计 AE 量级远低于免费额度。Muse 定时每小时（北京 :20）查池龄 >55 分钟 dispatch 刷池（不存令牌第三方），成功静默、失败或池龄 >2 小时报告。阈值禁回 70（v175 相位锁定：池在 dispatch 后约 :22 生成，下一次 :20 检查池龄恒约 58 分钟，70 阈值必跳过、118 分钟才触发，GitHub schedule 掉线时池退化为 2 小时一刷，2026-12-23 01:22→03:20 实证；Muse 与 patrol 双阈值同为 55）。池子质量门与 prev 比较（绝对差且实质更差才拒，prev 陈旧 >6h 逃生发布，禁永久冻结）；小频道配额不足告警入 warnings；手动修池用 feed workflow_dispatch force=true（新鲜跳过可绕），patrol 坏 JSON/缺 generated_at 必须 dispatch 不许崩。

## v218 审计批
- `/api/gh` 缓存纪律：匿名优先且只有匿名结果可 public 缓存；session token 仅作匿名 403/429/5xx 兜底，结果一律 `private, no-store` + `Vary: Cookie`，带 token 响应绝不进共享缓存。
- 敏感守卫单一模块 `site/functions/_lib/sensitive.js`（search-guard.js 仅 re-export）：覆盖 search/GitCode/comments/news/feed/ghDirect，繁体转简、填充字、短英文/数字整词、逐字段禁跨字段拼词、HARD/SOFT 误杀分级（SOFT 仅 identity 丢弃、prose 保留，查询需政治语境）。
- Auth：OAuth state 多槽（5 槽，第二标签页不覆盖第一）；refresh_token 密封进 session，auth/me 在过期前 7 天主动刷新，无 refresh 且有 expires_in 时告警日志；coalesce Set-Cookie 只给 creator，joiner/replay 不回放；comments/news 限流在 producer 外按请求收费。
- GitCode：总预算 7s、状态码分流、形状校验、URL host 白名单、分页 p=1..5，客户端 r.ok 校验，搜索页 GitCode 来源分区+加载更多。
- feed 构成门：new<10/fun<8 硬下限（stale-escape 也不放行）、单频道占比 >75% 阻断、星标中位 >200k 阻断、zh 覆盖 <5% 阻断（中间值只警告）。
- quota：deploy 时状态过期/缺失/损坏自跑 `cf-quota-monitor.py` 后复查；stop/unknown 标记与 monitor exit 3 仍拒绝，须松松审核，自动监控不绕过审核。
- 截图轮换单脚本 `node scripts/shot-rotate.mjs --version N`：目标未达硬失败，清本版旧图，几何断言含桌面/theme/lang/溢出/rail/平板触摸/设置/搜索/资讯按钮。

## 登录系统
- OAuth Authorization Code + PKCE S256 + state；state/verifier 封存在 10 分钟 AES-GCM httpOnly cookie；会话为 AES-GCM 加密 httpOnly+Secure+SameSite=Lax cookie（90 天滑动续期），令牌 JS 不可读、不进日志/localStorage；密钥由 Client Secret 派生。
- 权限 `public_repo read:user user:follow notifications`（通知中心需 notifications，旧登录需重登一次授权）。失败原因分 state/token/secret/user/denied/soon/scope/rate，前端人话提示+重试 sheet（denied/secret 不自动弹）。v238：应用内浏览器（抖音/微信/QQ）跳转授权丢 state cookie 是登录失败主因，登录弹层检测后引导复制链接去系统浏览器；验证码登录（device flow）端点 `/api/auth/device` 已上线，**需松松在 GitHub OAuth App 设置里勾选 Enable Device Flow 后才生效**，未勾选时前端诚实提示未开通。callback 日志分 no-cookie/no-slot/expired。
- 令牌被撤销/过期：动作接口回 401，前端清登录态并走统一重登录，pending 动作只执行一次（执行前清除）。
- 密钥轮换：GitHub OAuth App 重新生成 Client Secret → Cloudflare Pages 环境变量 `GITHUB_CLIENT_SECRET` 更新 → 重新部署。轮换会使全部现有会话失效（加密密钥随之变化），用户需重新登录，属预期。Client ID 不变。切勿把 secret 写进仓/日志/聊天。

## 稳定性
- 服务端超时体系（v191）：单跳 ghFetch 默认 4 秒、verifyGitHubToken 5 秒、callback token 交换 ≤8 秒；每个 handler 有总 deadline（HANDLER_BUDGET_MS：me 6.5s/live 4.5s/following·profile·notifications·comments 7.5s/news 列表 8.5s/全文 7s/callback 10s），串行链共享同一预算、剩余不足不发请求，预算必须小于对应客户端超时。登录态昂贵接口 per-uid 令牌桶限流（read/search/mutation/fork 四桶，single-flight 加入者不收费；isolate 本地、非硬安全边界）。news 子请求禁 bare cacheTtl（瞬时 403/503 会被钉 30 分钟–6 小时，击穿响应层短负缓存）：RSS/全文不走 cf 子请求缓存、封面图 cacheTtlByStatus 只缓存 2xx，sources_ok 按内容（rawBlocks>0）判定，partial 列表客户端只缓存 60 秒。浏览器公开读 9 秒、feed 池 5 秒超时；失败降级：池子→站内副本→错误卡重试；主页缓存→池数据→限流提示，永不白屏。
- 部署 staging 封印（v191）：守卫→刷新池→快照清单（含 feed.json 与 wrangler_run.py 哈希）→stage_payload 白名单复制到 .deploy-staging-*（O_NOFOLLOW、只收普通文件、复制中 sha256 核对、site 文件集精确相等）→wrangler/readback/push 只读封印树，push 核对 manifest digest；封印后源码漂移只警告为下一批，禁发布后硬中止造成已部署未推送分叉。直推 push_repo 在锁内先快照 FILES 哈希、blob 循环逐个核对。
- feed.json 前端校验（≥20 条且字段齐全）才采用，坏池自动切下一来源。
- Service Worker：导航 network-first、离线兜底页；JS/CSS network-first（部署即生效）、缓存仅离线兜底；`/api/` 永不缓存。发版时 bump `index.html` 资源 `?v=` 与 SW `CACHE` 版本。
- 部署（v143 串行定版）：唯一入口 `python3 scripts/deploy-serial.py`——flock 独占锁覆盖守卫→部署（组装目录内、显式 --branch main，防 functions 丢失）→回读验 index/app/css/qr sha256、_headers、sw shell、auth 与 feed 池龄→同批推送，第二路排队。禁并行部署、禁绕过脚本直接 wrangler（v142 竞态毒缓存事故）。

## 已知硬限制
- GitHub 无推荐/Trending 官方 API：推荐为每小时快照池+本地个性化，非实时。
- 未登录访客 GitHub API 60 次/时/IP：搜索/主页可能限流，靠缓存与池兜底。
- 液态玻璃已抛弃（2026-12-21 定版）：纯 CSS 表面，禁再引入。
- Star 状态回显分页至最近 1000 个 starred（v137）。

## 备份推送（常驻规矩，2026-12-21 定版）
- 任何部署上线同批 commit+push 到 github.com/songoao25/gitgit（`python3 push_repo.py`，新文件先登记进其 FILES 清单），推送后回读仓 head/topics。
- 推送失败必须在汇报里明说，不许默默只上线不备份。
- 仓规范：MITNC-1.0 全文 LICENSE、README 红徽章+定版句、中英互链竖线、Description 纯英文、topics 齐全；网站 robots（仅 Anthropic）与页脚声明每次复核。

## 进度图汇报（2026-12-23 松松定，融入开发流程）
- 每批串行部署+推送后，主动出进度图随汇报发给松松，不等他问「进度图呢」；
  一张放不下编号多张（一张一主题：刊头+多尺寸截图/修复前后/方法+未验）。
- 证据流程内采集：开工前截 baseline 旧图（`screenshots/v<N>-before-*.png`），
  松松发的问题截图原样存档当旧图；审计同口径截 after。无旧图显式标「无旧图」禁伪造。
- 渲染走 one-image-report skill（`~/workspace/custom-skills/one-image-report/`，
  songstack 正本 `skills/one-image-report/`）；截图图标 source（真机/沙盒/桌面）不混称，
  方法数字只写实测，未验诚实列。文字汇报只一句结论+图。

## 匿名统计查看
- 数据集：Cloudflare Analytics Engine `gitgit_events`（binding AE，site/wrangler.toml）。只记 visit/login/star/fork 总次数，无个人信息。
- 查看：Cloudflare 后台 → Workers & Pages → Analytics Engine → gitgit_events，SQL：`SELECT blob1 AS event, SUM(_sample_interval) AS n FROM gitgit_events WHERE timestamp > NOW() - INTERVAL '7' DAY GROUP BY blob1`。
- 注意：site/wrangler.toml 是部署配置正本（AE binding + GITHUB_CLIENT_ID vars）；wrangler deploy 会以 toml 覆盖 plain env vars，secret 保留。删 toml 前先把 vars 还原到后台，否则登录 configured=false。
- v193 心跳与供应链：workflow actions 钉 SHA（Dependabot 周更）；patrol 池龄 >120 分钟 dispatch 后 exit 1 变红；feed 成功 ping 外部 dead-man（Actions secret `FEED_HEARTBEAT_URL`，建议 healthchecks.io period 1h+grace 1h，未配置时日志明示跳过——配置前 schedule 整体死亡仍只靠 Muse 每小时定时）；deploy phase 落 `.deploy-state.json`，publishing/deployed/pushing 残留拦截并要求对账（比对线上版本与仓 head 后删文件再跑）。部署仍单机（wrangler_run.py/surrogate 本机依赖）：迁 GitHub Actions 部署需 CF token 进 environment secret，待松松拍板；VM 丢失重建顺序=克隆仓→装 wrangler→重建 wrangler_run.py 凭据注入→先 --no-push 演练回读→恢复串行部署。

## v200 ops
- quota unknown（.quota-unknown）/状态缺失损坏过期 >2h：deploy 与直推 fail-closed，`--force-after-quota-review` 仅松松审核后。
- deploy state 损坏/未知 phase 保留文件拒绝执行；FILES 完整性由 guards 对账（site/scripts/tests/comments/.github，显式排除 feed.json 与 quota 状态）。

## v227 国内访问 + 安卓同步定版
- 国内链路：静态池 raw 2.5s fail-fast→站内 /feed.json；API 直连失败/403/429/5xx→/api/gh 服务端代理（搜索强制代理）；图片/头像/README 直连失败→/api/media 同源代理（GitHub 白名单主机、边缘缓存，非开放代理）；资讯服务端抓取。无第三方镜像站。
- 登录：GitHub 官方 OAuth 绑定；session 90 天滑动续期、180 天绝对上限，refresh_token 密封自动刷新，瞬时失败不清 cookie。
- 安卓：perf-lite 关毛玻璃/大阴影/渐变/滤镜。APK 托管站内 /download/ + GitHub Release 资产双挂；每次主站更新同批升 APK 版、构建签名、站内链接同步、Release 同步（android/release_apk.py 读 manifest 版本）。

## v230 窄窗/安卓密度/品牌/顶栏分区
- 安卓 P0 根因：manifest 缺 uses-sdk → targetSdk<4、anyDensity=false，系统兼容模式整页放大数倍。现 min26/target34 + supports-screens anyDensity=true，build.sh badging 守卫（density guard），WebView overview 关、textZoom 100。APK 1.0.7。
- 窄高窗：内容组居中一节奏（底部空 353→~200px 上下平衡）、列宽上限 560、数据卡语言不换行。
- 品牌：软件图标 git（所有尺寸，squircle），品牌文字 gitgit 衬线 800；ICON.md/DSH 交接/设计概览 v3 同步。
- 顶栏分区：热门/关注/资讯/AI/新项目/有趣/近期/GitCode/自托管/工具/Python/TypeScript/Rust/Go 横滑条，内容区横滑同序切换；GitCode 为列表分区（无令牌无 OG/README，不冒充卡片）。

## 社区二维码体系（2026-12-24 定版，成体系一次定全）
- 形态：iOS 内嵌分组列表（苹果规范），大圆角真连续曲率（组 28 / 码图 18；v271 起超椭圆 clip-path 按实际像素生成 + 同路径 SVG 描边，禁只靠 corner-shape:squircle——iOS Safari 不渲染、退化普通圆弧），逐行：抖音群、微信群、个人微信（SongSong0A0）；标题 17 semibold、行名 17、副行 13 灰，8pt 网格、分隔线内缩。深浅双主题、多尺寸（≤380 码 64、≥720 码 80，ResizeObserver 跟随重算路径）。
- 位置：首次登录新手教程弹窗底部 + 设置「进群一起聊」卡，同一 qrBlock 共用，不许两处各写一份。
- 状态：首次登录按 GitHub uid 本地标记 qrGuideSeenUids 只弹一次；已看永不再弹；未登录首次访问走 guideSeen 教程（同样带码）；老用户上线后弹一次（没看过这版）；换设备/清缓存会再弹一次（无服务端标记，如实接受，设置里随时可找）。
- 回退：群码 2026-12-31 到期（QR_GROUP_EXPIRES=2027-01-01+08:00），过期后群码行自动置灰+「群码已过期，待更新」，个人微信不受影响；换码流程=同名替换 site/qr-douyin-group.jpg、qr-wechat-group.jpg 并改 QR_GROUP_EXPIRES 与副行文案，随串行部署。图片加载失败 data-err="qr" 行内提示刷新，不留破图。
- 多语言：中英双语文案全在 STR（qrTitle/qrDouyin/qrWechatGroup/qrPersonal/qrValid/qrSave/qrExpired/qrFail），新增文案必须双语同批。
- 守卫：页面与图片不写群号（防限流，图片只裁码）；码图 padding≥8px，18px 圆角只切白边不切码模块；长按保存保留（-webkit-touch-callout:default、draggable=false）；点码区不误关教程弹窗。

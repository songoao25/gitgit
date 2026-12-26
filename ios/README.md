# gitgit iOS

GitGit 的原生 iOS 客户端（SwiftUI），最小可运行版本。
对应 Issue #29「四端客户端」的 iOS 端。

## 现状

- 纯 SwiftUI，iOS 17.0 及以上，Swift 6 语言模式，无第三方依赖。
- Bundle ID `win.songsong.gitgit`，显示名 `gitgit`。
- 四条核心路径可用：
  - **浏览**：首屏直接用打包的 seed 快照渲染（`seed-feed.json`，420 条），后台并行拉
    `/feed.json` 与 `/api/fresh`；支持下拉刷新；主源失败时保留已有内容并露出可重试错误条，
    `/api/fresh` 只是增量补充、单独失败静默。
  - **详情**：点卡片进入，展示仓库信息与统计，用 `UIApplication.open` 打开 GitHub 链接。
  - **搜索**：通过 `/api/gh` 调 GitHub 仓库搜索（按星标排序），有空态和错误态。
  - **登录**：GitHub 设备码流（start → 显示 user_code / 复制 / 打开 verification_uri →
    poll → 显示 @login）；POST `/api/auth/logout` 登出。
- 外观默认为深色；「我的 → 设置 → 外观」可切浅色 / 跟随系统。
- 界面中文。主题色取自站点令牌（`site/styles.css` 的 `--bg` / `--text` / `--accent` 等）。
- 登录会话用 `__Host-gg_session` cookie：不读写 `HTTPCookieStorage.shared`，由按 origin
  隔离的 `CookieJar` 手动附带；`SessionGate` 用「会话代际 + 发送时会话凭证 CAS」串行化
  cookie 提交、Keychain 持久化/清除与登出/权威匿名（不跨 await 持锁）；`CookieVault`
  只把服务端已确认的快照存 Keychain，冷启动 `restoreIfNeeded` 时校验
  origin/domain/path/Secure/HttpOnly/过期。
- 目前只做浏览 / 详情 / 搜索 / 登录；星标、复刻、评论、频道、个人主页等尚未移植。

## Feed v1 增量同步（#29 / #34 2026-12-26 协议）

- 新增 `Models/FeedV1.swift`、`Services/FeedRepository.swift`：`GET /api/feed/v1` 快照与 `?since=<revision>` 增量，按稳定 repo id 合并；同版本不重排、低版本丢弃、基线错位补全量；失败/坏包不覆盖健康快照。
- `seed 先绘`：打包 seed / 旧 `/feed.json` 缓存先渲染，再用校验通过的 v1 公开快照热启动；前台定时轮询、断网/后台停止、回前台与重连补拉（`RootView` 接 `scenePhase` 与 `NWPathMonitor`）。新卡进入未读区，`currentCardID` 保持当前卡不跳；无需下拉。
- 公开读不携带 Cookie/Authorization；备用源只在显式 `allowedFallbackOrigins` 白名单内尝试（离线测试验证未列入域名不发请求、会话 Cookie 不被移动）；v1 返回 404 时透明回退旧 `/feed.json` + `/api/fresh` 链，不依赖服务端先部署。
- 离线夹具与回归：`ios/gitgitTests/FeedV1TestSupport.swift`、`FeedRepositoryTests.swift`、`FeedStoreV1Tests.swift` 复放 snapshot 10(A/B) → delta 11(base 10, +C) → 迟到 10 → 重复 11 → 断网 → 错基线 13 全量，断言 A 不跳、C 仅一次、版本不倒退、退出后无私有残留。

## 目录

```
ios/
├── project.yml                   XcodeGen 规格（工程唯一来源）
├── gitgit.xcodeproj/             xcodegen 生成物（已提交，可直接打开）
├── gitgit/
│   ├── gitgitApp.swift           @main 入口
│   ├── Info.plist
│   ├── Models/
│   │   ├── Repo.swift            兼容 feed 归一化形状与 GitHub 原始形状的 Repo
│   │   └── APIResponses.swift    FeedEnvelope / SearchEnvelope / 登录响应等
│   ├── Services/
│   │   ├── APIClient.swift       URLSession 客户端与错误映射
│   │   ├── APIURL.swift          /api/gh 的 p 参数等 URL 构造
│   │   ├── FeedStore.swift       浏览页状态（seed / 缓存 / 刷新 / 错误）
│   │   ├── SearchStore.swift     搜索状态
│   │   ├── SessionStore.swift    设备码登录、登录态、登出
│   │   └── CookieVault.swift     __Host-gg_session 的 Keychain 快照
│   ├── Support/Format.swift      数字缩写
│   ├── Theme/                    颜色令牌、外观偏好
│   ├── Views/                    RootView / FeedView / RepoCard /
│   │                             RepoDetailView / SearchView / AccountView / Components
│   └── Resources/
│       ├── Assets.xcassets       AppIcon（占位）、AccentColor
│       └── seed-feed.json        site/feed.json 的 420 条字段快照（首屏兜底）
└── gitgitTests/                  XCTest：解码/URL/信息流/会话/搜索/详情/限流/隔离/QA fixture（137 条）
```

`seed-feed.json` 是 `site/feed.json` 当时的 420 条快照，只保留
`full_name / name / owner / avatar / description / stars / forks / language / topics /
license / created_at / pushed_at / default_branch / url / homepage / channels / hook /
summary / score / id` 字段。App 里没有修改它；它是首屏兜底，联网后由 `/feed.json` 与
`/api/fresh` 覆盖。AppIcon 暂由 `site/icon-maskable-512.png` 放大到 1024 作为占位，
不是最终图标。

## 生成工程与构建

需要 XcodeGen（本机 2.46.0）与 Xcode 26.3 / iOS SDK 26.2：

```sh
cd ios
xcodegen generate
```

（在仓库根目录也可以用 `xcodegen generate --spec ios/project.yml --project ios`。）
生成物 `ios/gitgit.xcodeproj` 已提交，里面不含绝对路径。

构建（generic Simulator，不签名）：

```sh
xcodebuild -project ios/gitgit.xcodeproj -scheme gitgit \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO build
```

编译测试（需要能解析到的 iOS Simulator runtime）：

```sh
xcodebuild -project ios/gitgit.xcodeproj -scheme gitgit \
  -destination 'platform=iOS Simulator,name=iPhone 16' \
  CODE_SIGNING_ALLOWED=NO build-for-testing
xcodebuild -project ios/gitgit.xcodeproj -scheme gitgit \
  -destination 'platform=iOS Simulator,name=iPhone 16' \
  CODE_SIGNING_ALLOWED=NO test
```

## 独立本地 QA fixture（#39）

Debug 构建默认就是隔离 QA 通道：bundle id `win.songsong.gitgit.qa`、`GITGIT_MODE=fixture`、
`GITGIT_BASE_URL=http://127.0.0.1:8787`、独立 keychain/cache 命名空间。`ios/Tools/qa-fixture-server.mjs`
提供一个不来自 `site/feed.json` / 打包 seed 的独立本地 fixture（Node 18+，无第三方依赖）：

```sh
node ios/Tools/qa-fixture-server.mjs            # 监听 http://127.0.0.1:8787（与 Debug QA 默认一致）
node ios/Tools/qa-fixture-server.mjs --port 0   # 临时端口，stdout 打印 QA_FIXTURE_PORT=<port>
node ios/Tools/qa-fixture-server.mjs --dump-pool
```

- `GET /feed.json`：60 条 `qa-fixture/*` 主池（schema_version=1、count=60、
  enriched_count=48、with_media=42、with_demo=6 与实际 items 一致、errors=[]、时间/last_seen
  合法），能通过 `FeedContract.validatePool`；刷新成功后 App 应显示 `qa-fixture/alpha`（★4242）、
  `qa-fixture/beta`、`共 60 个仓库 · 更新于 …`，证明来自 fixture 而非 420 条 seed。
- `GET /api/fresh`：默认合法空增量；`{"fresh":"good"}` 时返回 `qa-fixture/fresh-new-001`。
- `GET /api/gh?p=…`：详情/搜索返回 fixture 仓库的 GitHub 形状；可配置轮换 cookie 与延迟。
- `GET /api/auth/me?mode=identity`：真实 me.js 形状（登录 `identity:true` + user；匿名
  `configured` + 显式 `user:null`）。
- `POST /api/auth/device`：start/poll 模拟 GitHub 设备码；默认前 2 次 poll 返回 pending
  （App 轮询间隔至少 5s），第 3 次成功并下发会话 cookie；可调 `devicePendingPolls`。
- `POST /api/auth/logout`：执行登出时清服务端会话并返回 `ok:true`（可配 `logoutRevokeFailed`
  返回 `ok:true, revoked:false, revoke_failed:true` 并下发清除 cookie）；`logoutOk:false`
  表示**未执行登出**：不删服务端会话、不下发清除 cookie，下一次 `/me` 仍有效。

QA 控制端点（仅本地，App 不会调用）：

```sh
curl -s -X POST http://127.0.0.1:8787/__fixture/scenario -H 'Content-Type: application/json' \
  -d '{"pool":"truncated"}'    # pool: good|truncated|count_mismatch|stale|future|fail|offline
# 旧池：{"pool":"stale"}；未来时间：{"pool":"future"}；合法恢复：{"pool":"good"}
# 弱网：{"poolDelayMs":3000} / {"freshDelayMs":3000}；延迟轮换：
#   {"detailDelayMs":2000,"rotation":"detail"}（点开详情后立刻去登出）
# 设备码取消窗口：{"devicePendingPolls":10}；强制权威匿名：{"forceAnonymous":true}
curl -s http://127.0.0.1:8787/__fixture/state
curl -s http://127.0.0.1:8787/__fixture/log
curl -s -X POST http://127.0.0.1:8787/__fixture/reset
```

验收要点（#39）：坏池/旧池/未来时间注入后保留已有内容与 `更新于` 时间、露出可重试错误条；
合法恢复后内容与更新时间前进；断网/延迟保留旧内容并能恢复；设备码确认后重启仍登录，
登出/取消后重启仍匿名；全 App 网络观测只应出现 `127.0.0.1:8787`，不得出现
`gitgit.songsong.win` / `gitgit.pages.dev`。`ios/gitgitTests/RealHTTPFixtureTests.swift`
里的 `QAFeedFixtureTests`（仅 macOS SwiftPM 运行）已自动验证上述 fixture 展示/注入/恢复与
设备码确认/轮换/重启/登出/取消、`--dump-pool` 慢消费者管道完整解析，以及
`logoutOk:false` 后下一次 `/me` 仍有效的真实 HTTP 负测；模拟器 App 实测仍由 #39 在新的完整 SHA 上完成。

## API 契约（只读引用，未改 site）

Base URL：`https://gitgit.songsong.win`。所有请求都带 `x-gitgit-fetch: 1`
（服务端 `sameOrigin` / `privateGetAllowed` 在 URLSession 不带 Origin 时认这个头）。

| 接口 | 契约的权威来源 | 客户端用法 |
| --- | --- | --- |
| `GET /api/fresh` | `site/functions/api/fresh.js` | 分钟级增量；`{source, generated_at, items[], partial?}` |
| `GET /feed.json` | `site/feed.json` | 420 条的静态池，首屏兜底 + 刷新 |
| `GET /api/gh?p=…` | `site/functions/api/gh.js` 的 `ALLOW` | 仓库详情 `/repos/{owner}/{repo}`；搜索 `/search/repositories?q=…&sort=stars&order=desc&per_page=20` |
| `GET /api/auth/me?mode=identity` | `site/functions/api/auth/me.js` | `{configured, identity, user:{id,login,avatar}|null}` |
| `POST /api/auth/device` | `site/functions/api/auth/device.js` | `{action:"start"}` → `{device_code,user_code,verification_uri,expires_in,interval}`；`{action:"poll",device_code}` → `{pending:true}` / `{ok:true,user:{id,login}}` / 409 `{error}` |
| `POST /api/auth/logout` | `site/functions/api/auth/logout.js` | `{ok,revoked,revoke_failed}`；同时清 cookie |

几个容易踩的点，代码里已处理：

- `/api/gh` 的 `p` 必须是 `encodeURIComponent(path)` 的严格形式（`strictQuery` 会重编码比对）。
  `APIURL.encodeURIComponent` 按 JS 规则编码（保留 `-_.!~*'()`）。
- `/api/gh` 返回 GitHub 原始 repo 形状（`owner` 对象、`stargazers_count`、`html_url`、
  `license` 对象）；feed / fresh 是归一化形状（`owner` 字符串、`stars`、`url` 可选）。
  `Repo.init(from:)` 两种都吃，`html_url` 优先于 `url`。
- feed 池的 item 没有 `url` 字段，`githubURL` 回退到 `https://github.com/<full_name>`。
- 搜索响应带 `total_count / incomplete_results / items / filtered_count / has_more`。
- 登录成功时的 `Set-Cookie` 是 `__Host-gg_session`（Secure、Path=/、HttpOnly、SameSite=Lax）；
  客户端不清洗，直接交给共享 cookie 存储；登出后清除并删除 Keychain 快照。

## 已验证 / 未验证

环境：Xcode 26.3 (17C529)、Swift 6.2.4、iOS SDK 26.2；`xcrun simctl list runtimes` 为空。

已做：

- 2026-12-26 GPT-REVIEW f6b20b3 后（本轮）：
  - **文件失效兜底绑定实际快照**：`CookieVault` 的 fallback 不再复用既有摘要 marker；
    Keychain 删除与同账号标记写入都失败后，先探测实际仍存储的快照——已知且与待失效值一致
    时写该值摘要，读取失败/不匹配/未知时写“当前 origin 全阻断”（摘要为 nil），并回读确认
    origin 与摘要后才算写入成功；写不进去或回读不符返回 `.failed`，不冒充已确认失效。
    `SessionGate` 在服务端已清除会话 cookie 的入口（普通 API 清除、identity/设备码确认响应
    清空）把实际失效值传给 vault，失败时保持 jar 清空、不再回滚恢复旧凭证；`logout` 明确
    失败（连持久失效都写不了）仍按现有契约保留登录态与 jar 以便重试登出。
  - **当前进程失效保护与重试**：无法写任何持久失效标记时，`CookieVault` 记录进程内失效
    集合，同进程 `restoreIfNeeded` 拒绝从 Keychain 复活该快照；清除/持久化确认成功后解除。
    `SessionStore` 保留待清理失败态与显式重试入口；`SessionMarkerFileStore` 可注入读/写/删
    故障，便于稳定复现组合故障。
  - **组合故障注入测试**：新增 `CookieVaultTests` 4 条（未知 jar 绑定实际 Keychain 快照、
    Keychain 不可读时全阻断、全 fallback 失败返回 `.failed` 且同进程不还原、全阻断 marker
    删除失败时保存必须失败）与 `SessionStoreTests` 2 条（旧 A marker 删不掉→B 持久化→普通
    API 清除响应+Keychain delete/write 失败→冷启动实际请求不发送 B；全 fallback 失败时同进程
    不恢复已失效凭证且故障恢复后可重试清理）。合成 token、内存 Keychain/marker 存储与 mock
    transport，不访问生产、不含真实凭证。
  - 测试：macOS SwiftPM **137 tests / 0 failures**，全量连续 3 轮通过（30.8–32.1s/轮）；
    并发轮换 `testConcurrentRotationsFirstCommittedWinsAndStaysConsistent` 连续 10 轮通过。
  - 编译验证：App 源码与 `ios/gitgitTests` 在 iPhoneSimulator 26.2 SDK 下 Swift 6 类型检查
    通过（`TYPECHECK_APP_EXIT=0`、`TYPECHECK_TESTS_EXIT=0`）。`xcodebuild` 诊断构建（排除
    Assets）仍在本沙箱因 clang module cache
    `/var/folders/.../org.llvm.clang/ModuleCache.noindex/Session.modulevalidation`
    写入被拒而失败（未绕过）；含 Assets 完整构建、iOS Simulator runtime 实跑、真实
    Keychain/FileManager 故障组合（权限/锁屏/磁盘满/强杀窗口）、真实账号/签名/真机、
    iOS 26.5 runtime 与深链仍需 #39/CUE 在本次新 SHA 上执行。全部持久失效写入都失败的
    最坏情形跨进程仍无法凭空阻断 Keychain 残留，只能明确返回失败并在同进程禁止还原。
- 2026-12-26 GPT-REVIEW bcfacda 后（上一轮）：
  - **Keychain I/O 失败不再冒充成功**：`KeychainStore` 返回结果并区分 `notFound` 与 I/O 失败；
    `CookieVault` 保存/还原/清除返回确认结果。清除时删除失败会写入同账号持久失效标记覆盖旧快照，
    冷启动 `restoreIfNeeded` 遇到标记/非法快照/读取失败均不还原、不发送旧凭证；删除与失效标记
    都失败时 `SessionGate` 保留 jar 与登录态并返回失败。`SessionStore` 在登出、权威匿名、设备码
    新用户确认、普通轮换、identity 续期与冷启动读取失败下露出可重试失败态/提示，并保证 UI、
    实际请求凭证与持久化一致；故障注入测试覆盖 read/write/delete 失败、revoke_failed、重启、
    新用户确认与普通轮换（不打印 token）。
  - **QA fixture 管道与登出负测**：`--dump-pool` 等待 stdout 完整 flush 后自然退出（慢消费者
    管道下 80,246 字节、60 条、Node `JSON.parse` 完整）；`logoutOk:false` 改为真正未执行登出
    （不删会话、不下发清除 cookie），真实 HTTP 负测证明随后 `/me` 仍已登录；`logoutRevokeFailed:true`
    仍以 `ok:true/revoke_failed:true` 执行并清本机凭证。
  - **暂停写测试有界化**：`PausableKeychainStore` 在 `pauseWrite`（发起暂停任务前）布防有界
    watchdog，到期自动放行并置 `didTimeOut`；三个暂停场景均断言未超时，新增 watchdog 自检，
    避免旧的无上限 `semaphore.wait()` 在断言失败时拖死整轮测试。
  - 测试：macOS SwiftPM **130 tests / 0 failures**，全量连续 5 轮通过（24–35s/轮）；
    单条并发轮换 `testConcurrentRotationsFirstCommittedWinsAndStaysConsistent` 连续 20 轮通过。
  - 编译验证：`xcrun --sdk iphonesimulator swiftc -typecheck -swift-version 6 -target
    arm64-apple-ios17.0-simulator -sdk <iPhoneSimulator26.2.sdk> -plugin-path
    <XcodeDefault.xctoolchain>/usr/lib/swift/host/plugins $(find ios/gitgit -name '*.swift')`
    通过（含 Views/AccountView）。`xcodebuild` 诊断构建（排除 Assets）仍在本沙箱因 clang
    module cache `/var/folders/.../C/org.llvm.clang/ModuleCache.noindex/Session.modulevalidation`
    写入被拒而失败（未绕过）；含 Assets 完整构建、模拟器 App 实测、真机、真实账号、签名、
    iOS 26.5 runtime、深链仍需 #39 在本次新 SHA 上执行；CI guard #484 属共享基线阻塞
    （Muse #30），未越界处理。
- 2026-12-26 GPT-REVIEW ece16aa 后（上一轮）：
  - **会话持久化/清除与 CAS 原子化**：`SessionGate` 把代际校验、jar 修改、Keychain 持久化/
    清除放进同一临界区（不跨 await 持锁）；普通 API 轮换、identity 续期/清除、设备码确认、
    登出都走统一 CAS；普通 identity 的权威匿名清除也核对发送时会话凭证。新增可暂停 fake
    Keychain 测试，在「快照与写入之间」插入登出、B 新登录、第二轮轮换，并验证 UI/jar/
    Keychain/冷启动还原一致；同代际里旧 identity 匿名/旧轮换响应不再清掉或覆盖较新轮换。
  - **IdentityEnvelope 严格语义**：区分字段 missing / 显式 null / 类型错误；真实 me.js
    匿名 `{configured, user:null}` 与登录 `{configured, identity:true, user:{…}}` 才生效，
    `{"configured":true}`、缺字段 user、缺 identity/configured 的 user、错类型与矛盾体一律
    `.invalid`，不再误判匿名清凭证。
  - **偶发卡住修复**：`SessionGateTests.testConcurrentRotationsFirstCommittedWinsAndStaysConsistent`
    改为按请求路径路由 mock（旧写法假设两个并发 Task 到达顺序，乱序时测试互相等待死锁）；
    `waitUntil*` 超时放宽到 5s。
  - **独立 QA fixture**：新增 `ios/Tools/qa-fixture-server.mjs` 与 `QAFeedFixtureTests`
    （仅 macOS SwiftPM）；`FeedView` 页脚显示 `更新于 MM-dd HH:mm` 便于核对保留的更新时间。
  - 测试：macOS SwiftPM **115 tests / 0 failures**；全量连续 8 轮回归均通过（约 22s/轮）。
    新增会话/identity 用例在旧实现 ece16aa 上实测失败（58 failures），确认能捕获原缺陷。
  - 编译验证：`xcrun --sdk iphonesimulator swiftc -typecheck -swift-version 6
    -target arm64-apple-ios17.0-simulator -sdk <iPhoneSimulator26.2.sdk>
    -plugin-path <XcodeDefault.xctoolchain>/usr/lib/swift/host/plugins $(find ios/gitgit -name '*.swift')`
    通过（覆盖 Views/Format 与新的会话/identity 解码）。
  - 未验证 / 阻塞：本机仍无 iOS Simulator runtime；`xcodebuild`（含 Assets 的完整构建、
    `xcodebuild test`）在本沙箱因 clang module cache
    `/var/folders/.../org.llvm.clang/ModuleCache.noindex/Session.modulevalidation` 写入被拒而
    失败（未绕过）；真机/模拟器 App、真实账号登录、签名、iOS 26.5 runtime、深链仍属未验项；
    完整构建（含 Assets）、成品 Info.plist/bundle id 与 QA App 实测需 #39 在修正后的 SHA 上执行。
- `xcrun swiftc -typecheck -swift-version 6 -target arm64-apple-ios17.0-simulator -sdk <iPhoneSimulator26.2.sdk>
  $(find ios/gitgit -name '*.swift')`：通过，App 目标 Swift 6 类型检查无错误。
- 用同样的 SDK 单独 `-emit-module -enable-testing` 后再类型检查 `ios/gitgitTests`：通过。
- `xcodebuild -project ios/gitgit.xcodeproj -target gitgit -sdk iphonesimulator
  CODE_SIGNING_ALLOWED=NO EXCLUDED_SOURCE_FILE_NAMES=Assets.xcassets build`：
  **BUILD SUCCEEDED**。这是绕过 actool 的编译/链接验证；因为排除了资源目录，不能当交付构建。
- 2026-12-26 GPT-REVIEW 8b506a8 后：Debug/QA 构建显式隔离（独立 bundle id `win.songsong.gitgit.qa`、GITGIT_MODE=fixture、独立 keychain/cache、默认 `http://127.0.0.1:8787`；XCTest 宿主无论 Info.plist 是什么都拒绝生产；Release 仍 production）；`SessionGate` 统一会话代际 + cookie CAS（普通 API 响应也按发送时凭证/代际提交轮换，迟到的详情轮换不再复活登出会话，旧响应零副作用；设备码确认用 provisional cookie 且只在确认同一用户/有效凭证后原子提交；空对象/矛盾 identity 不当权威匿名，logout 必须 ok:true）；`FeedContract` 校验主池/增量/seed 结构与时间边界；`ExternalLinkPolicy` 冻结非生产外跳、Components 头像占位；`LocalHTTPServer` 真实 HTTP fixture + `RealHTTPFixtureTests`。
- 测试扩到 **107 条**（SessionGateTests 12、RealHTTPFixtureTests 2 等）：macOS SwiftPM `swift test` 全过；诊断构建（排除 Assets）BUILD SUCCEEDED。
- 2026-12-26 GPT-REVIEW 543d3a9 后：`AppConfiguration` 统一注入 baseURL / cookie 与 keychain 命名空间 / 缓存目录（production / preview / fixture，非生产拒绝生产 host，非法配置 fail closed，生产请求计数 0 有测试）；`SessionStore` 会话代际（取消/重登/登出/延迟响应不会乱序覆盖，identity 确认后才持久化，权威匿名才清旧凭证）；`CookieJar`/`CookieVault` 按 origin+namespace，跨 origin 重定向拒绝；`FeedStore` 空数据/坏数据/旧快照不报成功，`SearchStore` 取消旧词/代际，`RepoDetailStore` 用 429 Retry-After/指数退避并保留已有内容；`DeviceVerificationPolicy` 只放行 github.com HTTPS 的 `/login/device`。
- 测试扩到 **107 条**（SessionStore 17、SearchStore、RepoDetailStore、RetryPolicy、CookieVault、Isolation 等）：`swift test`（macOS SwiftPM）全过；`xcodebuild -project ios/gitgit.xcodeproj -target gitgit -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO EXCLUDED_SOURCE_FILE_NAMES=Assets.xcassets build` → **BUILD SUCCEEDED**（诊断构建，排除 Assets）。
- 同样的排除条件下，`-target gitgitTests` 也能构建出 XCTest bundle（BUILD SUCCEEDED），说明 iOS 测试目标能编译。
- 同一份 Models / Services / Support 逻辑源码在 macOS SwiftPM 下跑 `swift test`：
  15 条 XCTest 全过（解码 8 条、URL 与请求 7 条）。
- 2026-12-26 补充 `FeedStoreTests` 5 条（`URLProtocol` 离线 mock `/feed.json` 与
  `/api/fresh`）：seed 兜底且双失败时保留内容并露出可重试错误、主源失败时保留增量并报错、
  `/api/fresh` 单独失败静默、重试成功后清错、首启双失败错误态。连同原有 15 条共 20 条
  在 macOS SwiftPM 下全过；同期 App 与 tests 在 iPhoneSimulator 26.2 SDK 下 Swift 6 类型检查通过。
- 用 App 里同一份 `APIClient` 对一个临时 macOS 探针实跑线上：
  `/api/fresh` 30 条、`/feed.json` 420 条、`/api/gh` 搜索（`total_count` 有值、20 条）、
  `/api/gh` 仓库详情、`/api/auth/me?mode=identity`、`/api/auth/device` start（200，含 user_code / verification_uri / interval）、`POST /api/auth/logout` 均能解码。
  中间有一次被服务端按 IP 限流（429 rate_limited），稍后重试成功——错误也会映射成
  「请求太频繁，请稍后再试。」的重试态。

- 2026-12-26 重跑：`xcrun simctl list runtimes` 仍为空；`xcodebuild ... test` 与
  `-scheme gitgit -destination 'generic/platform=iOS Simulator' build` 仍因缺 iOS 26.2
  平台/模拟器报错（exit 70）；`-target gitgitTests` 诊断构建在本次沙箱内被拒绝写
  clang module cache（`$TMPDIR/.../org.llvm.clang/ModuleCache.noindex`），未绕过沙箱，
  测试目标编译改以 Swift 6 类型检查验证。

没做到 / 未验证：

- 按要求跑的 `xcodebuild ... -scheme gitgit ... -destination 'generic/platform=iOS Simulator' build`
  在本机卡在 actool：`No available simulator runtimes for platform iphonesimulator.
  SimServiceContext supportedRuntimes=[]`。原因是这台机器没装 iOS Simulator runtime，不是代码错误。
- 尝试后台执行 `xcodebuild -downloadPlatform iOS`（8.39 GB）：到本次提交时只 Download 到约 1%，
  没有装完；因此 **没有在 iOS Simulator 里启动 App，也没有模拟器截图**。
- 没有在真机上安装 / 运行。
- 没有做过真实 GitHub 账号的设备码登录全流程（start → 在 github.com/login/device 授权 →
  poll 成功 → cookie 持久化 → 杀进程重开仍是 @login → 登出），这部分只有代码与线上契约
  验证；第一次真机验收要手动走完。
- 没有跑 `xcodebuild test` 的 iOS 测试 bundle（同上，缺 simulator runtime）；XCTest 报告来自
  macOS SwiftPM 跑同一批源码。
- 没有做多语言本地化、iPad 适配（`TARGETED_DEVICE_FAMILY=1`，仅 iPhone）、无障碍专项和性能实测。

真实设备验收由维护者完成；以上仅本机静态 / 逻辑验证。

## 尚不具备上架条件

- 没有 Apple Developer Program 团队 / Team ID（`DEVELOPMENT_TEAM` 为空），没有签名证书、
  provisioning profile、App Store Connect App 记录，也没有做过 Archive / 分发。
- App Store 要求的内容都还没做：隐私说明（App Privacy 问卷与隐私政策 URL）、支持 URL、
  审核说明与演示账号（设备码登录的审核路径要写清楚）、App Store 截图与元数据。
- App 图标只是站点图标放大的占位（缺 1024 正式稿），没有 UX 文案 / 发布说明，也没有
  出口合规（`ITSAppUsesNonExemptEncryption`）与年龄分级等配置。
- 功能面只有浏览 / 详情 / 搜索 / 登录四条路径；与 Web 对齐的星标、复刻、评论、
  频道、个人主页等尚未移植。
- 没有在真机 / 模拟器上跑过，也没有任何可提交审核的构建产物。

## #29 iOS 签核清单

自动化 / 本机（已完成的部分）：

- [x] XcodeGen 从 `ios/project.yml` 可重新生成 `ios/gitgit.xcodeproj`，无绝对路径。
- [x] bundle id `win.songsong.gitgit`，显示名 `gitgit`，部署目标 iOS 17.0，Swift 6。
- [x] App 源码在 iPhoneSimulator 26.2 SDK 下 Swift 6 类型检查通过。
- [x] 排除资源目录后，iphonesimulator SDK 的目标构建编译 + 链接成功（诊断用）。
- [x] 解码 / URL 构造 / 信息流 / 会话 / 搜索 / 详情 / 限流 / 隔离 / QA fixture XCTest 共 137 条通过（macOS SwiftPM 跑同一份逻辑源码）。
- [x] 用同一 `APIClient` 实跑线上 fresh / feed / 搜索 / 详情 / identity / device start / logout 解码通过。
- [x] `ios/README.md` 记录了 API 契约来源、验证边界与上架缺口。

需要 iOS Simulator runtime 或真机才能签：

- [ ] 标准命令 `xcodebuild ... -scheme gitgit -destination 'generic/platform=iOS Simulator' build`
      （含 Assets）成功。
- [ ] `xcodebuild test` 的 iOS XCTest target 137 条全过（缺 simulator runtime；目前是 macOS SwiftPM 跑同一逻辑源码）。
- [ ] iOS Simulator 启动 App：首屏非空白（seed 有内容），下拉刷新成功，失败时有可重试错误态。
- [ ] 点 repo 卡进详情，显示 repo 信息，`在 GitHub 打开` 能跳转并返回。
- [ ] 搜索页：输入关键词有结果，空态、错误态和重试正确。
- [ ] 设备码登录全流程：start → 显示 user_code / 复制 / 打开 verification_uri → poll → @login。
- [ ] 杀进程重开仍显示 @login（重启 App 会话仍在）。
- [ ] 登出后回到匿名态，重开后仍是匿名态，且 GitHub 授权撤销结果提示正确。
- [ ] 深色 / 浅色 / 跟随系统可切且默认深色；中文布局无截断。
- [ ] 真机（iPhone）上安装启动并完成上述路径，由维护者签核。

上架前另需：Apple Developer Team / 签名 / 描述文件 / App Store Connect 记录；隐私政策与
App Privacy 问卷；正式 AppIcon 与截图；审核说明（含设备码登录步骤）；出口合规声明。

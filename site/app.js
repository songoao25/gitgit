"use strict";
/* gitgit — swipe GitHub like a short-video feed. */

/* v163 identity-by-uid: logins are renameable/re-registerable, so owner
   and "my comment" checks compare the immutable numeric GitHub id. */
const OWNER_UID = 269614376; /* songoao25 */
/* v444: Android shell app retired and no longer distributed;
   native clients are in the works, web is the current edition.
   The GitgitAndroid bridge below stays so already-installed
   shells keep working. */
/* v394 refresh architecture core (refresh-core.js, loaded before
   app.js): per-channel queues, dedupe/insertion rules, prefetch
   watermark and the single serial GitHub gate live there so the
   property tests run the exact shipped invariants. */
const RC = window.GitGitRefreshCore;
/* Web basic edition: tracking and notifications remain only for an installed legacy native shell. */
const LEGACY_NATIVE_FEATURES = !!window.GitgitAndroid;
document.documentElement.classList.toggle("web-basic", !LEGACY_NATIVE_FEATURES);

/* v137 manual language: system | zh | en, persisted, applies on reload */
/* v243 DSH native host can pass its own UI language: ?gglang=zh|en (stored pref still wins) */
const GGLANG = (()=>{try{return new URLSearchParams(location.search).get("gglang")||""}catch{return ""}})();
const LANG_PREF = (()=>{try{return localStorage.getItem("gitgit:langPref")||"system"}catch{return "system"}})();
const LANG = LANG_PREF==="zh"||LANG_PREF==="en" ? LANG_PREF : (GGLANG==="zh"||GGLANG==="en" ? GGLANG : ((navigator.language || "en").toLowerCase().startsWith("zh") ? "zh" : "en"));
document.documentElement.lang = LANG==="zh" ? "zh-CN" : "en";
const STR = {
  zh: {
    channels: { following: "关注", recommend: "热门", news: "资讯", today: "近期热门", new: "新项目", ai: "AI", selfhosted: "自托管", tools: "开发工具", fun: "有趣", gitcode: "GitCode", python: "Python", typescript: "TypeScript", rust: "Rust", go: "Go" },
    loading: "正在为你挑仓库…", loadingFollowing: "正在看你关注作者的新作…", loadingNews: "正在为你整理资讯…", loadingShort: "加载中…", loadFail: "没连上 GitHub，检查一下网络", retry: "再试一次", star: "星标", fork: "复刻", share: "分享", detail: "详情",
    save: "星标", saved: "已星标", login: "登录", loginSoon: "登录即将开放", loginLoading: "正在确认登录状态…",
    loginTitle: "用 GitHub 登录",
    reauthorize: "重新授权 GitHub",
    reauthLegacy: "你的 GitHub 授权还是旧的宽权限：请在 GitHub 设置中撤销旧授权，再点重新授权登录",
    loginBody: "绑定将向 GitHub 申请：公开仓库的星标、复刻、Issue、PR、评论与反应，读取个人资料，关注作者，通知，Gist，组织成员只读，协作邀请，项目看板，团队讨论和查看软件包。本次授权不申请私有仓库权限；此前已授予的旧权限不会自动消失，如需清除请先在 GitHub 设置中撤销旧授权再重新登录。以后若需要更多权限，会单独请你重新授权。请在 GitHub 核对授权范围，随时可在 GitHub 设置中撤销。",
    pendingComment: "登录后回到评论区，确认草稿后再点发送。",
    pendingStar: (n) => `登录回来会回到这张卡片，确认后帮你星标 ${n}。`,
    pendingFork: (n) => `登录回来会回到这张卡片，确认后帮你复刻 ${n}。`,
    loginBtn: "用 GitHub 登录", loginLater: "以后再说",
    loginJumping: "正在打开 GitHub…", loginJumpFail: "没打开 GitHub，检查网络后再点一次，或用验证码登录", loginDeviceGetting: "正在获取验证码…",
    loginInApp: "你现在在应用内浏览器里，跳转授权很容易丢登录状态。推荐复制链接到系统浏览器打开再登录，或者用验证码登录。",
    loginCopyLink: "复制链接", loginCopied: "链接已复制，去浏览器打开",
    loginMirror: "国内打不开？用备用入口", loginCnHint: "国内直连打不开 GitHub 时，用验证码登录：在任意能打开 GitHub 的浏览器输码授权，这边自动登录。",
    loginDevice: "用验证码登录",
    loginDeviceHint: (c) => `在任意浏览器打开 github.com/login/device，输入验证码 ${c} 并授权，这边会自动登录。`,
    loginDeviceWait: "等待授权中…",
    loginDeviceOff: "验证码登录还没开通，先用上面的方式登录",
    loginDeviceFail: "验证码登录没成功，再试一次",
    loginDeviceCopy: "复制验证码", loginDeviceCopied: "验证码已复制",
    loginDeviceOpen: "打开授权页", loginDeviceExpired: "验证码已过期，重新获取一个",
    followingLogin: "登录后这里是你关注作者的新作，没关注的不会混进来",
    notifFrom: "来自通知", notifOriginal: "在 GitHub 看原文", notifOpenExternal: "在 GitHub 打开",
    peopleEmptyFollowing: "还没关注任何人", peopleEmptyFollowers: "还没有粉丝",
    peopleLoadFail: "名单没刷出来，再试一次",
    lightboxOriginal: "查看原图", lightboxCount: (a, b) => `第 ${a} 张，共 ${b} 张`,
    savedLocal: "已星标到本地，登录后同步到 GitHub",
    starred: "已星标到你的 GitHub", unstarred: "已取消星标", starFail: "星标没成功，稍后再试",
    forkTitle: (n) => `复刻 ${n}？`,
    forkBody: "复刻（Fork）会把这个仓库复制一份到你的 GitHub 账号下，随时可以在 GitHub 里删掉。",
    forkBtn: "确认复刻", cancel: "取消",
    forked: "复刻成功", forkAlready: "你已经复刻过了", forkFail: "复刻没成功，稍后再试", ownRepo: "这是你自己的仓库", refreshFail: "没刷出来，先看现在的，稍后再下拉试试", loginRetry: "重新确认登录状态", authUnconfirmed: "还没确认登录状态，刚才的操作还没完成", authUnconfirmedPlain: "还没确认登录状态", authAccountChanged: (u, d) => `登录账号已切换为 @${u}，刚才的操作还没完成${d ? `：${d}` : ""}`, authHeldConfirm: (u, d) => `已登录 @${u}，刚才的操作还没完成${d ? `：${d}` : ""}`, authStarTarget: (r) => `星标 ${r}`, authFollowTarget: (r) => `关注 @${r}`, authConfirmAction: "确认执行", commentRateWait: (s) => s > 90 ? `发太快了，约 ${Math.ceil(s / 60)} 分钟后再发` : `发太快了，${s} 秒后再发`,
    copied: "已复制", copyFail: "没复制上，长按选中手动复制", savedImage: "图片已保存", copy: "复制", install: "安装 / 使用",
    whoFor: "适合谁", openGithub: "去 GitHub 看", notInterested: "不感兴趣",
    notInterestedDone: "好，以后少推这类",
    detailLoading: "正在拉详情…", noSummary: "这个仓库没写详细介绍，可打开原仓库查看。",
    shareCopied: "链接已复制",
    authOk: "登录成功，星标和复刻都是真的了", authErr: "登录没成功，再试一次", authReason: { state: "登录校验过期了，重新点一次登录就好", token: "GitHub 授权没完成，重新点一次登录", secret: "登录配置有问题，我们正在修，稍后再试", user: "没拿到你的 GitHub 资料，重新点一次登录", denied: "你取消了授权，想登录时再点一次", scope: "GitHub 返回的授权与当前权限范围不一致：请先在 GitHub 设置中撤销旧授权，再重新登录", rate: "登录的人有点多，稍等一分钟再点登录" }, authSoon: "GitHub 登录即将开放",
    logout: "退出登录", logoutFail: "退出没成功，还保持登录，再试一次", myStars: "我的星标", starsSearch: "搜我的星标", starsRecent: "最近星标", starsMost: "星标最多", starsUpdated: "最近更新", starsLogin: "登录后这里就是你在 GitHub 上的全部星标，能搜、能按语言筛、点开直接刷", starsCount: (n) => `共 ${n} 个`, starsTruncated: "只显示最近 300 个，更早的在 GitHub 上看", starsNoMatch: "没搜到，换个关键词", starLists: "星标列表", starListsTitle: "加入星标列表", starListsHint: "这是你在 GitHub 上的星标列表，勾选加入，同步到 GitHub。新建的列表默认私有。", starListsEmpty: "你还没有星标列表，新建一个吧。新建的列表默认私有。", starListsCreate: "新建私有列表", starListsSave: "加入", starListsSaved: "已加入星标列表", starListsNewName: "私有列表名称", starListsFail: "没存上，稍后再试", starListsLoadFail: "列表没加载出来，稍后再试", starListsReauth: "当前登录授权不够用星标列表，重新登录授权后再试。", starListsPrivate: "私有", starListsAlready: "已在列表里", loggedInAs: (u) => `已登录 @${u}`,
    aboutWhat: "gitgit 把 GitHub 做成竖刷信息流：一屏一个仓库，先用一句话和项目图片告诉你它在干啥，感兴趣再点开详情、星标或复刻。",
    aboutHow: "推荐池每小时自动更新：热门、新项目、AI、自托管等频道的仓库连同项目图片和钩子句一起备好，你的手机本地按热度、活跃度和口味排序洗牌，刷到的顺序人人不同。",
    statsNote: "匿名统计：本站自有统计只记访问、登录完成、星标、复刻的总次数（同日去重防刷），去重只存短期过期的不可逆哈希，不保存原始 IP、个人信息、账号或仓库。本站另保留 Cloudflare Web Analytics（网站分析）：记录页面浏览、访问来源、所在国家/地区与页面性能等聚合数据，不用 Cookie 或本地存储识别个人，不记录你看过、星标或复刻了哪些项目，也不卖数据。Cloudflare 平台还会保留聚合的请求与安全日志，用于运维与防攻击。",
    disclaimer: "gitgit 是独立小工具，和 GitHub 官方没关系。",
    disclaimerEn: "gitgit is a small independent tool, not affiliated with GitHub.",
    close: "关闭", back: "返回", menu: "菜单", channelsLabel: "频道", detailLabel: "详情", desktopNav: "桌面导航", skipToFeed: "跳到信息流", footnote: (n) => `脚注 ${n}`, taskDone: "已完成", taskTodo: "待办",
    navHome: "首页", navDiscover: "发现", navMe: "个人主页", notifications: "通知", notifAll: "全部", notifUnread: "未读", notifMention: "提及我", notifParticipating: "我参与的", notifMarkAll: "全部标为已读", notifEmpty: "没有通知", notifEmptyUnread: "没有未读通知", notifEmptyMention: "没有提及你的通知", notifEmptyParticipating: "没有你参与的通知", notifMore: "只显示最近一批", notifEmptyBatch: "这一批里没有，更早的可能有", notifLogin: "登录后看 GitHub 通知", reasonMention: "提及", reasonParticipating: "参与", reasonSubscribed: "订阅", reasonAuthor: "作者", reasonComment: "评论", reasonReview: "评审", reasonCi: "CI", reasonAssign: "指派",
    works: "作品", liked: "星标", forksTab: "复刻", followers: "粉丝", followingCount: "关注", likesCount: "获星", githubHome: "GitHub 主页",
    follow: "关注", followingBtn: "已关注", followed: "已关注", unfollowed: "已取消关注", followFail: "关注没成功，稍后再试",
    pendingFollow: (n) => `登录回来确认后帮你关注 @${n}。`,
    profileLoading: "正在打开主页…", profileError: "主页没打开，GitHub 可能忙，稍后再试", profilePartial: "先显示能拿到的内容，稍后刷新补全", profileRate: "GitHub 限流了，等一会儿再试，或先刷推荐", rateLimited: "GitHub 限流了，过一会儿再试",
    emptyWorks: "还没有公开作品", emptyLiked: "还没有星标的仓库", emptyForks: "还没有复刻的仓库", profileSectionFail: "这一栏没刷出来，先看其他的", profileTruncated: ()=>"还有更多，去 GitHub 看全部",
    backToProfile: "主页", hotAuthors: "近期高星项目作者", browseChannels: "刷频道",
    editOnGithub: "在 GitHub 编辑资料", settings: "设置", appearance: "外观", themeSystem: "跟随系统", themeLight: "浅色", themeDark: "深色", account: "账号", about: "关于 gitgit", changelog: "更新日志", changelogLoading: "正在加载更新日志…", changelogFail: "更新日志没加载出来，检查网络后重开设置", changelogGithub: "在 GitHub 看完整日志", languageNote: "界面语言可在设置里手动切换", uiLanguage: "界面语言", refresh: "刷新", loadMore: "加载更多", clearHistory: "清除历史", clearLater: "清空稍后看", cleared: "已清除", notLoggedIn: "未登录", search: "搜索", searchHint: "搜仓库、用户、话题", searchEmpty: "没搜到，换个关键词试试", searchMore: "还有更多结果，换个更具体的关键词", searchIncomplete: "结果可能不完整，稍后再试", searchBlockedAll: "这一批结果都被你屏蔽了，换个关键词", searchRepos: "仓库", searchUsers: "用户", searchTopics: "话题", history: "历史", later: "稍后看", laterDone: "已放进稍后看", laterRemoved: "已移出稍后看", laterEvicted: "已放进稍后看，最早一条已移出", blockedEvicted: "已屏蔽；最早屏蔽的一位将恢复显示", heldEvicted: "已提交审核；最早一条的撤回入口已移出", storeFail: "没存上，浏览器存储不可用", blockAuthor: "屏蔽作者", blockedDone: "已屏蔽，以后不推 TA 的作品", blockedManage: "屏蔽与不感兴趣", blockedEmpty: "没有屏蔽任何作者，刷到不感兴趣的长按封面就能屏蔽", restore: "恢复", clearAll: "全部清除", poster: "生成分享海报", posterPreview: "分享海报", shareNow: "分享", saveImage: "保存图片", copyLink: "复制链接", posterMaking: "正在生成海报…", posterFail: "海报没生成出来，检查网络再试一次", readmeZh: "官方中文", readmeTranslated: "已翻译", readmeOrig: "原文 README", linkOfficial: "项目官网", linkDemo: "在线演示", linkDocs: "文档", linkDownload: "下载页", linkHome: "项目主页", demo: "在线演示", mediaDemo: "演示", mediaVideo: "视频", mediaGif: "动图", mediaShot: "截图", mediaImage: "配图", mediaInfo: "介绍", mediaArch: "架构图", mediaOg: "项目卡片", gallery: "项目图片", tagSelfHost: "可自托管", tagDemo: "有在线演示", tagDeploy: "一键部署", tagBeginner: "新手友好", tagActive: "活跃更新", topicRank: "常见话题", langRank: "常见语言", shortcuts: "快捷键：↑↓/空格 刷 · S 星标 · F 复刻", emptyHistory: "还没刷过，去首页刷两个", historyNote: "只保留最近看过的一批", emptyLater: "稍后看是空的，详情里点「稍后看」放进来", followingEmpty: "你还没关注作者，刷到想看的点头像旁的 + 关注", feedEmpty: "这里刷完了，刷新看看新的",
    evNew: (d) => `上线 ${d} 天`, evToday: "今天刚上线", evStars: (s) => `星标 ${s}`,
    evForks: (s) => `复刻 ${s}`, evPushedToday: "今天还在更新", evPushedYday: "昨天还在更新",
    evPushedDays: (d) => `${d} 天前更新`, evVelocity: (v) => `约每天 +${v} star`,
    translate: "译", translating: "翻译中…", showOriginal: "原文", showTranslation: "译文",
    translateFail: "没译出来，网络或翻译服务忙，再点一次试试", translateAuto: "已记住，以后自动翻译简介", trSettings: "自动翻译", trTarget: "目标语言", trZh: "中文", trEn: "English", trSystem: "跟随系统", trFollowUi: "跟随界面", trMark: "译文", recTitle: "推荐偏好", topChannels: "顶栏分区", topChannelsNote: "热门、资讯固定显示，其余分区自由开关；手机顶栏横滑、桌面左侧栏同步", recExplore: "探索新领域", recFresh: "新鲜度", recPersonal: "按我的口味", recLow: "少", recStd: "标准", recHigh: "多", recReset: "重置口味记录", recNote: "口味只记在这台设备上，不上传。算法全开源，见仓库 ALGORITHM.md。", comments: "评论", commentPlaceholder: "说点什么…", commentSend: "发送", commentReply: "回复", commentEmpty: "还没有评论，来抢沙发", commentHeld: "已提交审核，通过后显示", commentRate: "发太快了，稍等一下", commentReport: "举报", commentReported: "已举报，谢谢", commentDelete: "删除", commentLogin: "登录后评论", commentDraftHint: "先写下来，登录后发送", commentFail: "没发出去，再试一次", replyTo: (u) => `回复 @${u}`, reviewTitle: "待审核评论", reviewLoad: "加载待审核", reviewEmpty: "没有待审核评论", newsTag: "资讯", newsImage: "资讯配图", newsBody: "正文", newsLoading: "正在加载全文…", readOriginal: "阅读原文", newsEmpty: "资讯暂时没刷出来，稍后再试", newsPartial: (t) => `部分资讯源暂不可用${t ? ` · 上次完整更新 ${t}` : ""}`, newsStale: (t) => `资讯更新失败，先看${t ? ` ${t} 的内容` : "上次内容"}`, newsDone: "这一轮资讯看完了，稍后再来", newsAll: "全部", newsCatEmpty: "这个分类暂时没有资讯，换个分类看看", reviewApprove: "通过", reviewReject: "拒绝", heldMine: "审核中，通过后公开显示", newsNoArticle: "全文未抓到，以下为摘要；完整内容见阅读原文", commentsTruncated: () => "更早的评论还没显示", followingPartial: "部分关注作者没刷出来，先看这些", followingNoWorks: "你关注的作者暂时没有可显示的新作，稍后再刷", followingPartialEmpty: "部分关注作者没刷出来，暂时没有可显示的新作", followingForbidden: "GitHub 没允许读取关注列表，重新登录授权后再试", followingUpstream: "关注列表没刷出来，GitHub 那边出了问题，稍后再试", followingBadData: "关注列表返回的数据不对，稍后再试", followingRate: (s) => s > 0 ? `GitHub 限流了，约 ${s} 秒后再试` : "GitHub 限流了，过一会儿再试", revokeFailed: "已退出本站，但 GitHub 授权没撤掉，去 GitHub 设置里手动撤销",
    addHome: "添加到主屏幕", addHomeShort: "装到桌面",
    addHomeBody: "gitgit 是网页版，把它添加到手机主屏幕，图标和打开方式就和 App 一样，还不占存储。原生客户端筹备中。",
    apkShort: "下载", apkEntry: "下载 gitgit",
    apkEntryNote: () => "网页版免费 · 创始档支付宝/微信双通道",
    addHomeNow: "现在添加到主屏幕", addHomeDone: "已经在主屏幕上了",
    addHomeIos: "iPhone（Safari）：点底部「分享」按钮 → 向下找到「添加到主屏幕」→ 点「添加」。",
    addHomeAndroid: "安卓（Chrome）：点右上角「⋮」菜单 → 点「安装应用」或「添加到主屏幕」。",
    addHomeWechat: "在微信/抖音里打开的：先点右上角「…」选「在浏览器打开」，再按上面步骤添加。",
    guide: "新手引导", guideTitle: "30 秒看懂 gitgit",
    guideWhat: "这里刷的是 GitHub 上的开源项目：一屏一个，图和一句话先告诉你它能干啥。",
    guideDirect: "不用登录也能刷。国内直连打不开本站时换备用入口 gitgit.pages.dev；打不开 GitHub 时登录选「用验证码登录」，在任意能打开 GitHub 的浏览器输码。微信/抖音里打开的，先用系统浏览器打开再登录。",
    guideSwipe: "上下滑换仓库；标题简介区左右滑切热门/关注/资讯，图上左右滑看项目图片；点图或标题看详情，长按封面出菜单。",
    guideStar: "点星星「星标」就是给它 Star；双击图也可以。详情里「复刻」是把仓库复制到自己账号。",
    guideAuthor: "点头像看作者主页和 TA 的全部作品；英文简介会自动译成中文。",
    guideTerms: "仓库＝一个开源项目 · 星标 Star＝存进星标列表 · 复刻 Fork＝复制一份到自己账号",
    guideDismiss: "轻点任意处，开始刷", qrTitle: "进群一起聊", qrDouyinUserGroupGroup: "抖音用户群群", qrDouyinUserGroup: "抖音用户群", qrQqUser: "QQ用户群", qrQqVanguard: "QQ先遣队", qrGroupNo: (n) => `群号 ${n}`, qrPersonal: "个人微信", qrSave: "长按保存图片，再扫码加入", qrFail: "图片没加载出来，刷新试试",
    srcMentioned: "与你相关", srcFollowing: "关注的人更新", srcRelated: "星标相关", srcLiveNew: "实时新项目", srcFresh: "实时新项目",
  },
  en: {
    channels: { following: "Following", recommend: "Hot", news: "News", today: "Recent hits", new: "New", ai: "AI", selfhosted: "Self-hosted", tools: "Dev Tools", fun: "Fun", gitcode: "GitCode", python: "Python", typescript: "TypeScript", rust: "Rust", go: "Go" },
    loading: "Picking repos for you…", loadingFollowing: "Checking new work from authors you follow…", loadingNews: "Gathering the latest news for you…", loadingShort: "Loading…", loadFail: "Could not reach GitHub. Check your connection.", retry: "Try again", star: "Star", fork: "Fork", share: "Share", detail: "Detail",
    save: "Star", saved: "Starred", login: "Sign in", loginSoon: "Sign-in coming soon", loginLoading: "Checking sign-in status…",
    loginTitle: "Sign in with GitHub",
    reauthorize: "Reauthorize GitHub",
    reauthLegacy: "Your GitHub grant still uses the old broad permissions — revoke it in GitHub settings, then reauthorize",
    loginBody: "Linking asks GitHub for: starring, forking, issues, pull requests, comments and reactions on public repositories; reading your profile; following authors; notifications; gists; read-only organization membership; collaboration invites; project boards; team discussions; and viewing packages. This authorization does not request private-repository access. Permissions granted earlier do not disappear automatically — to clear them, revoke the old authorization in GitHub settings, then sign in again. If more access is ever needed, you will be asked to authorize it separately. Review permissions on GitHub. Revoke access anytime in GitHub settings.",
    pendingComment: "After signing in, review your draft in the discussion and tap Send.",
    pendingStar: (n) => `When you come back, you'll land on this card to confirm starring ${n}.`,
    pendingFork: (n) => `When you come back, you'll land on this card to confirm forking ${n}.`,
    loginBtn: "Sign in with GitHub", loginLater: "Later",
    loginJumping: "Opening GitHub…", loginJumpFail: "GitHub didn't open — check your network and tap again, or use a code", loginDeviceGetting: "Getting your code…",
    loginInApp: "You're in an in-app browser, where redirect sign-in often loses its state. Copy the link into your system browser, or use a device code.",
    loginCopyLink: "Copy link", loginCopied: "Link copied — open it in your browser",
    loginMirror: "Can't reach it? Use the mirror", loginCnHint: "If GitHub won't open on your network, use code sign-in: enter the code in any browser that can reach GitHub.",
    loginDevice: "Sign in with a code",
    loginDeviceHint: (c) => `Open github.com/login/device in any browser, enter code ${c} and authorize — this page signs in automatically.`,
    loginDeviceWait: "Waiting for authorization…",
    loginDeviceOff: "Code sign-in isn't enabled yet — use the button above",
    loginDeviceFail: "Code sign-in failed, try again",
    loginDeviceCopy: "Copy code", loginDeviceCopied: "Code copied",
    loginDeviceOpen: "Open authorization page", loginDeviceExpired: "Code expired — get a new one",
    followingLogin: "Sign in and this is new work from authors you follow, nothing else mixed in",
    notifFrom: "From notifications", notifOriginal: "View original on GitHub", notifOpenExternal: "Open on GitHub",
    peopleEmptyFollowing: "Not following anyone yet", peopleEmptyFollowers: "No followers yet",
    peopleLoadFail: "Could not load the list, try again",
    lightboxOriginal: "View original", lightboxCount: (a, b) => `Image ${a} of ${b}`,
    savedLocal: "Saved locally — sign in to sync as a GitHub star",
    starred: "Starred on your GitHub", unstarred: "Star removed", starFail: "Star failed, try again",
    forkTitle: (n) => `Fork ${n}?`,
    forkBody: "This forks the repo to your GitHub account. You can delete it on GitHub anytime.",
    forkBtn: "Fork it", cancel: "Cancel",
    forked: "Forked", forkAlready: "You already forked this", forkFail: "Fork failed, try again", ownRepo: "This is your own repo", refreshFail: "Refresh failed — showing what you have, pull again in a bit", loginRetry: "Check sign-in status again", authUnconfirmed: "Sign-in isn't confirmed yet — your last action hasn't run", authUnconfirmedPlain: "Sign-in isn't confirmed yet", authAccountChanged: (u, d) => `Signed in as @${u} now — your last action hasn't run${d ? `: ${d}` : ""}`, authHeldConfirm: (u, d) => `Signed in as @${u} — your last action hasn't run${d ? `: ${d}` : ""}`, authStarTarget: (r) => `star ${r}`, authFollowTarget: (r) => `follow @${r}`, authConfirmAction: "Do it", commentRateWait: (s) => s > 90 ? `Too fast — try again in about ${Math.ceil(s / 60)} min` : `Too fast — try again in ${s}s`,
    copied: "Copied", copyFail: "Copy failed — long-press to select and copy manually", savedImage: "Image saved", copy: "Copy", install: "Install / use",
    whoFor: "Who it's for", openGithub: "Open on GitHub", notInterested: "Not interested",
    notInterestedDone: "Got it, less like this",
    detailLoading: "Loading detail…", noSummary: "No README summary here — open it on GitHub.",
    shareCopied: "Link copied",
    authOk: "Signed in — stars and forks are real now", authErr: "Sign-in failed, try again", authReason: { state: "Sign-in check expired — tap sign in again", token: "GitHub authorization didn't finish — tap sign in again", secret: "Sign-in is misconfigured on our side — try again later", user: "Couldn't load your GitHub profile — tap sign in again", denied: "You cancelled authorization", scope: "The GitHub grant does not match the current permission set — revoke the old authorization in GitHub settings, then sign in again", rate: "Too many sign-ins right now — wait a minute and retry" }, authSoon: "GitHub sign-in coming soon",
    logout: "Sign out", logoutFail: "Sign-out failed — you're still signed in, try again", myStars: "My stars", starsSearch: "Search my stars", starsRecent: "Recently starred", starsMost: "Most stars", starsUpdated: "Recently updated", starsLogin: "Sign in and this becomes all your GitHub stars — searchable, filterable, one tap to swipe", starsCount: (n) => `${n} starred`, starsTruncated: "Showing the latest 300 — older ones live on GitHub", starsNoMatch: "No match — try another keyword", starLists: "Star list", starListsTitle: "Star list", starListsHint: "Your GitHub star lists — pick where this repo goes, synced to GitHub. New lists are private by default.", starListsEmpty: "No star lists yet. Create one — new lists are private by default.", starListsCreate: "New private list", starListsSave: "Add", starListsSaved: "Added to star list", starListsNewName: "Private list name", starListsFail: "Could not save, try again", starListsLoadFail: "Lists did not load, try again", starListsReauth: "Your current sign-in grant cannot use star lists. Sign in again to grant it.", starListsPrivate: "Private", starListsAlready: "Already in this list", loggedInAs: (u) => `Signed in as @${u}`,
    aboutWhat: "gitgit turns GitHub into a vertical feed: one repo per screen, a one-line hook and project images first, detail/star/fork when it grabs you.",
    aboutHow: "The recommendation pool refreshes hourly: hot, new, AI, self-hosted and more channels arrive with project images and hooks ready, and your phone ranks and shuffles locally by heat, activity and your taste — no two feeds alike.",
    statsNote: "Anonymous stats: our own counters only total visits, sign-ins, stars and forks (deduped per day against inflation); dedupe keeps only an irreversible hash that expires within a day, and no personal data, accounts, repos or IPs are stored. We also keep Cloudflare Web Analytics enabled: it records aggregate page views, referrers, country/region, page performance and similar aggregate data, uses no cookies or local storage to identify individuals, does not record which repos you viewed, starred or forked, and data is never sold. Cloudflare also keeps aggregate request and security logs for operations and abuse prevention.",
    disclaimer: "gitgit is a small independent tool, not affiliated with GitHub.",
    disclaimerEn: "gitgit 是独立小工具，和 GitHub 官方没关系。",
    close: "Close", back: "Back", menu: "Menu", channelsLabel: "Channels", detailLabel: "Detail", desktopNav: "Desktop navigation", skipToFeed: "Skip to feed", footnote: (n) => `Footnote ${n}`, taskDone: "Done", taskTodo: "To do",
    navHome: "Home", navDiscover: "Discover", navMe: "Profile", notifications: "Notifications", notifAll: "All", notifUnread: "Unread", notifMention: "Mentions", notifParticipating: "Participating", notifMarkAll: "Mark all read", notifEmpty: "No notifications", notifEmptyUnread: "No unread notifications", notifEmptyMention: "No mentions", notifEmptyParticipating: "Nothing you're participating in", notifMore: "Showing the latest batch", notifEmptyBatch: "None in this batch — older ones may exist", notifLogin: "Sign in to see GitHub notifications", reasonMention: "Mention", reasonParticipating: "Participating", reasonSubscribed: "Subscribed", reasonAuthor: "Author", reasonComment: "Comment", reasonReview: "Review", reasonCi: "CI", reasonAssign: "Assigned",
    works: "Works", liked: "Starred", forksTab: "Forks", followers: "Followers", followingCount: "Following", likesCount: "Stars", githubHome: "GitHub",
    follow: "Follow", followingBtn: "Following", followed: "Following", unfollowed: "Unfollowed", followFail: "Follow failed, try again",
    pendingFollow: (n) => `When you come back, you'll confirm following @${n}.`,
    profileLoading: "Opening profile…", profileError: "Couldn't open this profile — GitHub may be busy, try again", profilePartial: "Showing what we have for now — refresh to complete", profileRate: "GitHub rate limit hit — wait a bit, or keep swiping the feed", rateLimited: "GitHub rate limit hit — try again in a bit",
    emptyWorks: "No public works yet", emptyLiked: "Nothing starred yet", emptyForks: "Nothing forked yet", profileSectionFail: "This tab did not load — showing what we have", profileTruncated: ()=>"More on GitHub",
    backToProfile: "Profile", hotAuthors: "Authors of recent top-starred projects", browseChannels: "Browse channels",
    editOnGithub: "Edit profile on GitHub", settings: "Settings", appearance: "Appearance", themeSystem: "System", themeLight: "Light", themeDark: "Dark", account: "Account", about: "About gitgit", changelog: "Changelog", changelogLoading: "Loading changelog…", changelogFail: "Changelog failed to load — check your connection and reopen Settings", changelogGithub: "Full changelog on GitHub", languageNote: "Interface language can be changed in Settings", uiLanguage: "Interface language", refresh: "Refresh", loadMore: "Load more", clearHistory: "Clear history", clearLater: "Clear watch later", cleared: "Cleared", notLoggedIn: "Not signed in", search: "Search", searchHint: "Search repos, users, topics", searchEmpty: "Nothing found — try another keyword", searchMore: "More results exist — try a more specific keyword", searchIncomplete: "Results may be incomplete — try again later", searchBlockedAll: "This batch is all blocked by you — try another keyword", searchRepos: "Repos", searchUsers: "Users", searchTopics: "Topics", history: "History", later: "Watch later", laterDone: "Saved to watch later", laterRemoved: "Removed from watch later", laterEvicted: "Saved — the oldest entry was removed", blockedEvicted: "Blocked — your earliest block will show again", heldEvicted: "Submitted — the oldest withdraw entry was removed", storeFail: "Could not save — browser storage unavailable", blockAuthor: "Block author", blockedDone: "Blocked — no more works from them", blockedManage: "Blocked & not interested", blockedEmpty: "No blocked authors — long-press a cover to block", restore: "Restore", clearAll: "Clear all", poster: "Share poster", posterPreview: "Share poster", shareNow: "Share", saveImage: "Save image", copyLink: "Copy link", posterMaking: "Making your poster…", posterFail: "Poster failed to generate — check your connection and retry", readmeZh: "Official English", readmeTranslated: "Translated", readmeOrig: "Original README", linkOfficial: "Official site", linkDemo: "Live demo", linkDocs: "Docs", linkDownload: "Download", linkHome: "Project homepage", demo: "Live demo", mediaDemo: "Demo", mediaVideo: "Video", mediaGif: "GIF", mediaShot: "Screenshot", mediaImage: "Image", mediaInfo: "Overview", mediaArch: "Diagram", mediaOg: "Project card", gallery: "Project images", tagSelfHost: "Self-hostable", tagDemo: "Live demo", tagDeploy: "One-click deploy", tagBeginner: "Beginner friendly", tagActive: "Actively updated", topicRank: "Common topics", langRank: "Common languages", shortcuts: "Keys: ↑↓/Space swipe · S star · F fork", emptyHistory: "Nothing watched yet", historyNote: "Only your recent viewing is kept", emptyLater: "Watch later is empty", followingEmpty: "You follow nobody yet — tap + on an author", feedEmpty: "Nothing left here — refresh for more",
    evNew: (d) => `${d}d old`, evToday: "launched today", evStars: (s) => `${s} stars`,
    evForks: (s) => `${s} forks`, evPushedToday: "updated today", evPushedYday: "updated yesterday",
    evPushedDays: (d) => `updated ${d}d ago`, evVelocity: (v) => `~+${v} stars/day`,
    translate: "Translate", translating: "Translating…", showOriginal: "Original", showTranslation: "Translation",
    translateFail: "Translation failed — check your connection and tap again", translateAuto: "Saved — hooks will auto-translate", trSettings: "Auto-translate", trTarget: "Target language", trZh: "中文", trEn: "English", trSystem: "System", trFollowUi: "Match UI", trMark: "Translated", recTitle: "Recommendation", topChannels: "Top partitions", topChannelsNote: "Hot and News always show; toggle the rest. Phone strip and desktop sidebar stay in sync", recExplore: "Explore new areas", recFresh: "Freshness", recPersonal: "Match my taste", recLow: "Less", recStd: "Standard", recHigh: "More", recReset: "Reset taste profile", recNote: "Taste is stored only on this device, never uploaded. The algorithm is fully open source — see ALGORITHM.md in the repo.", comments: "Comments", commentPlaceholder: "Say something…", commentSend: "Post", commentReply: "Reply", commentEmpty: "No comments yet — be the first", commentHeld: "Submitted for review", commentRate: "Too fast — wait a moment", commentReport: "Report", commentReported: "Reported, thanks", commentDelete: "Delete", commentLogin: "Sign in to comment", commentDraftHint: "Write now, sign in to post", commentFail: "Could not post, try again", replyTo: (u) => `Reply to @${u}`, reviewTitle: "Comments awaiting review", reviewLoad: "Load queue", reviewEmpty: "No comments awaiting review", newsTag: "News", newsImage: "News image", newsBody: "Article", newsLoading: "Loading full text…", readOriginal: "Read original", newsEmpty: "News unavailable right now", newsPartial: (t) => `Some news sources are unavailable${t ? ` · last full update ${t}` : ""}`, newsStale: (t) => `News update failed — showing${t ? ` the ${t} list` : " the last list"}`, newsDone: "You are caught up on news for now", newsAll: "All", newsCatEmpty: "Nothing in this category right now — try another", reviewApprove: "Approve", reviewReject: "Reject", heldMine: "In review — public after approval", newsNoArticle: "Full text unavailable — summary below; see the original for the full article", commentsTruncated: () => "Earlier comments aren't shown yet", followingPartial: "Some followed authors failed to load", followingNoWorks: "Authors you follow have nothing new to show right now", followingPartialEmpty: "Some followed authors failed to load and nothing is available to show", followingForbidden: "GitHub did not allow reading your following list — sign in again to re-authorize", followingUpstream: "Could not load your following feed — GitHub had a problem, try again later", followingBadData: "Your following feed returned unexpected data — try again later", followingRate: (s) => s > 0 ? `GitHub rate limit hit — try again in about ${s}s` : "GitHub rate limit hit — try again in a bit", revokeFailed: "Signed out here, but GitHub authorization was not revoked — revoke it in GitHub settings",
    addHome: "Add to Home Screen", addHomeShort: "Install",
    addHomeBody: "gitgit is a web app: add it to your home screen and it opens like an app, without taking storage. Native clients are in the works.",
    apkShort: "Download", apkEntry: "Download gitgit",
    apkEntryNote: () => "Web is free · founder tier via Alipay or WeChat",
    addHomeNow: "Add to Home Screen now", addHomeDone: "Already on your home screen",
    addHomeIos: "iPhone (Safari): tap Share → scroll to “Add to Home Screen” → Add.",
    addHomeAndroid: "Android (Chrome): tap the ⋮ menu → “Install app” or “Add to Home screen”.",
    addHomeWechat: "Opened inside WeChat/Douyin: use “…” → “Open in browser” first, then follow the steps above.",
    guide: "Getting started", guideTitle: "gitgit in 30 seconds",
    guideWhat: "You are swiping open-source projects from GitHub: one per screen, picture and one line first.",
    guideDirect: "No sign-in needed to browse. If this site won't open on your network, use the mirror gitgit.pages.dev; if GitHub won't open, sign in with a code in any browser that can reach GitHub. Inside WeChat/Douyin, open in your system browser first.",
    guideSwipe: "Swipe up/down for projects; swipe left/right on the title area to switch Hot/Following/News, on the picture for demo shots; tap picture or title for detail, long-press the cover for the menu.",
    guideStar: "Tap the star to Star it (save it); double-tap the picture works too. Fork in detail copies it to your account.",
    guideAuthor: "Tap an avatar for the author's page and all their works; tap Translate on hooks you can't read.",
    guideTerms: "Glossary: repo = one open-source project · Star = save it · Fork = copy it to your account",
    guideDismiss: "Tap anywhere to start swiping", qrTitle: "Join the community", qrDouyinUserGroupGroup: "Douyin user-group group", qrDouyinUserGroup: "Douyin user group", qrQqUser: "QQ user group", qrQqVanguard: "QQ vanguard", qrGroupNo: (n) => `Group ${n}`, qrPersonal: "Personal WeChat", qrSave: "Long-press to save, then scan to join", qrFail: "Image failed to load, try refreshing",
    srcMentioned: "For you", srcFollowing: "From people you follow", srcRelated: "Starred-related", srcLiveNew: "Live new", srcFresh: "Fresh",
  },
};
const T = STR[LANG];
document.documentElement.lang = LANG === "zh" ? "zh-CN" : "en";
document.title = LANG === "zh" ? "gitgit — 像刷抖音一样刷 GitHub" : "gitgit — Swipe GitHub like a feed";
/* v170 localized accessible chrome: static index.html labels are only
   pre-JS fallbacks. Once the interface language is known, every
   landmark/control name follows it — Chinese UI must not announce
   Channels/Detail/Back/Close in English (and vice versa). */
function applyChromeLabels() {
  const setLabel = (sel, label) => document.querySelector(sel)?.setAttribute("aria-label", label);
  const skip = document.querySelector(".skip-link");
  if (skip) skip.textContent = T.skipToFeed;
  setLabel("#channels", T.channelsLabel);
  setLabel("#searchBtn", T.search); /* v264 search button in topbar */
  setLabel("#detailRail", T.detailLabel);
  setLabel("#deskNav", T.desktopNav);
  setLabel("#sheetClose", T.close);
  setLabel("#feed", T.navHome);
  setLabel("#profile", T.navMe);
  setLabel("#discover", T.navDiscover);
  setLabel("#settings", T.settings);
  setLabel("#search", T.search);
  setLabel("#library", T.history);
  setLabel("#notifications", T.notifications);
}
applyChromeLabels();
/* v171 manual-preference system: browser chrome follows the chosen
   theme, not the OS. The two theme-color metas are media-scoped to
   the system scheme, so a manual light theme on a dark OS (or vice
   versa) left the browser top bar the opposite colour. Sync both
   metas to the effective theme at boot and on every applyTheme. */
function syncThemeColor() {
  const dark = document.documentElement.dataset.theme !== "light";
  document.querySelectorAll('meta[name="theme-color"]')
    .forEach((m) => { m.content = dark ? "#111111" : "#ffffff"; });
  /* v270: Android shell bars/root follow the web theme (black bands
     around a light page otherwise). No-op outside the shell. */
  try { window.GitgitAndroid?.setTheme(dark); } catch { /* not the shell */ }
  /* v287 A10: shell dialogs/toasts follow the interface language. */
  try { window.GitgitAndroid?.setLanguage?.(LANG_PREF || "system"); } catch { /* older shell */ }
}
syncThemeColor();

/* v230 top partitions: 热门/资讯 first, then discover
   partitions in one horizontally swipeable strip; content-area
   horizontal swipe walks the same order. GitCode is a list
   partition (no OG/README without token, never faked as cards).
   v436: the Following （关注） partition entry is hidden — it is
   absent from CHANNEL_IDS/CORE, so the top strip, desktop
   sidebar, settings partitions, swipe neighbours and channel
   prewarm/preview all skip it. Its feed code, classifier and
   /api/following-feed stay in place for a later return. */
const CHANNEL_IDS = ["recommend", "news", "ai", "new",
  "fun", "today", "gitcode", "selfhosted", "tools",
  "python", "typescript", "rust", "go"];
const CORE_CHANNEL_IDS = ["recommend", "news"];
/* v231 partition customisation: settings choose which partitions
   show in the top strip / desktop sidebar; core two locked.
   Swipe order = visible order, every size same system. */
function visibleChannels() {
  let hidden = [];
  try { hidden = store.getArray("hiddenChannels"); } catch { hidden = []; }
  const set = new Set(hidden.filter((id) => CHANNEL_IDS.includes(id) &&
    !CORE_CHANNEL_IDS.includes(id)));
  return CHANNEL_IDS.filter((id) => !set.has(id));
}
/* v287 A26: discover partitions derive from the ONE channel list
   (non-core, top-bar order); hidden partitions follow the same
   visibleChannels() rule as the top bar. v288 P2: gitcode is
   excluded here — the discover page already carries the richer
   GitCode source chips above, two GitCode entries was a dupe. */
const discoverChannelIds = () =>
  visibleChannels().filter((id) =>
    !CORE_CHANNEL_IDS.includes(id) && id !== "gitcode");
const LANG_COLORS = { Python: "#3572A5", TypeScript: "#3178c6", JavaScript: "#f1e05a", Rust: "#dea584", Go: "#00ADD8", Java: "#b07219", "C++": "#f34b7d", C: "#555555", Swift: "#F05138", Kotlin: "#A97BFF", Ruby: "#701516", PHP: "#4F5D95", Shell: "#89e051", Vue: "#41b883", Dart: "#00B4AB", Zig: "#ec915c", Lua: "#000080", Haskell: "#5e5086", Elixir: "#6e4a7e" };

const $ = (s) => document.querySelector(s);
const feedEl = $("#feed");
/* v140 CSP: no inline handlers; media load/error via capture delegation */
document.addEventListener("error", (e) => {
  const t = e.target, k = t && t.dataset && t.dataset.err;
  /* v227 CN fallback: direct GitHub media failed -> retry once
     via same-origin /api/media proxy before giving up to the
     typographic/initial fallback. */
  if (t && (t.tagName === "IMG" || t.tagName === "VIDEO")) {
    const src = t.getAttribute("src") || "";
    /* v293 three-stage media degrade, each stage scored:
       direct -> own /api/media proxy -> public mirror (public
       hosts only, publicMirrorUrls refuses private/signed). */
    if (!t.dataset.proxied &&
        (/^https:\/\/(avatars\.githubusercontent\.com|raw\.githubusercontent\.com|user-attachments\.githubusercontent\.com|private-user-images\.githubusercontent\.com|opengraph\.githubassets\.com|camo\.githubusercontent\.com)\//.test(src) ||
        /^https:\/\/github\.com\/[\w-]+\.png/.test(src))) {
      routeRecord("media-direct", false);
      t.dataset.proxied = "1"; t.dataset.origSrc = src;
      t.src = "/api/media?u=" + encodeURIComponent(src);
      return;
    }
    if (!t.dataset.mirrored &&
        (t.dataset.proxied || src.startsWith("/api/media?u="))) {
      routeRecord("media-proxy", false);
      let orig = t.dataset.origSrc || "";
      if (!orig) try {
        orig = new URLSearchParams(src.split("?")[1]).get("u") || "";
      } catch {}
      const m = publicMirrorUrls(orig)
        .find((x) => x.id.startsWith("ghproxy"));
      if (m) {
        t.dataset.mirrored = "1";
        t.src = m.url;
        return;
      }
    }
    if (t.dataset.mirrored) routeRecord("media-mirror", false);
  }
  if (!k) return;
  if (k === "remove") t.remove();
  else if (k === "hide") t.style.visibility = "hidden";
  else if (k === "slide") t.closest(".slide")?.classList.add("slide-broken");
  else if (k === "gallery") t.closest(".gallery-item")?.remove();
  else if (k === "qr") { const it = t.closest(".qr-item"); it?.classList.add("qr-broken"); const s = it?.querySelector(".qr-sub"); if (s) s.textContent = T.qrFail; }
}, true);
const mediaLoaded = (e) => {
  const t = e.target, k = t && t.dataset && t.dataset.load;
  /* v151 invalid upstream media loads as transparent placeholder:
     route it through the same removal path as a real load error so
     avatar initials / typographic fallbacks reappear, never blank. */
  if (t && t.getAttribute && (t.getAttribute("src") || "").startsWith("data:image/gif;base64,R0lGODlhAQAB")) {
    const err = t.dataset && t.dataset.err;
    if (err === "remove") t.remove();
    else if (err === "hide") t.style.visibility = "hidden";
    else if (err === "slide") t.closest(".slide")?.classList.add("slide-broken");
    else if (err === "gallery") t.closest(".gallery-item")?.remove();
    return;
  }
  if (t && t.dataset && (t.tagName === "IMG" || t.tagName === "VIDEO")) {
    /* v293 learn which media line actually works on this network */
    if (t.dataset.mirrored) routeRecord("media-mirror", true);
    else if (t.dataset.proxied ||
        (t.getAttribute("src") || "").startsWith("/api/media?"))
      routeRecord("media-proxy", true);
    else if (/githubusercontent\.com/.test(t.getAttribute("src") || ""))
      routeRecord("media-direct", true);
  }
  if (!k) return;
  /* v198 intrinsic size gate for every surface: stored w/h exists
     on 2% of pool media, so badges/tracking pixels (1x1, 88x31)
     loaded as covers. Reject tiny/strip images, keep fallback. */
  const iw = t.naturalWidth || t.videoWidth || 0, ih = t.naturalHeight || t.videoHeight || 0;
  const tiny = iw > 0 && (iw < 240 || ih < 120 || iw / Math.max(1, ih) > 4 || iw / Math.max(1, ih) < 0.25);
  if (k === "news") { if (t.naturalWidth >= 600 && t.naturalHeight >= 300) { t.classList.add("loaded"); t.closest(".slide")?.classList.add("slide-loaded"); } else t.closest(".slide")?.classList.add("slide-broken"); }
  else if (tiny && k === "slide") t.closest(".slide")?.classList.add("slide-broken");
  else if (tiny && k === "gallery") t.closest(".gallery-item")?.remove();
  else if (k === "slide") { t.classList.add("loaded"); t.closest(".slide")?.classList.add("slide-loaded"); }
  else if (k === "gallery") { t.classList.add("loaded"); t.closest(".gallery-item")?.classList.add("loaded"); }
};
document.addEventListener("load", mediaLoaded, true);
document.addEventListener("loadeddata", mediaLoaded, true);

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* v150 safe external URL system: every user/upstream-controlled href goes
   through safeHref — http/https only, bare domains get https:// (pool had
   freefall.run / graphify.com rendering as broken site-relative links),
   protocol-relative gets https:, javascript:/data:/vbscript:/file: and
   control-char smuggling (java\tscript:) are rejected to "". */
function safeHref(u) {
  if (!u) return "";
  u = String(u).replace(/[\u0000-\u0020\u007f]/g, "");
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u;
  if (/^\/\//.test(u)) return "https:" + u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return "";
  if (/^[^\s/]+\.[^\s/]+/.test(u)) return "https://" + u;
  return "";
}
/* v151 safe media URL system: upstream-controlled img/video/CSS-url
   values share safeMedia — http/https only (protocol-relative gets
   https:), every other scheme/control-char smuggling rejected.
   esc() alone cannot protect style="--slide-img:url('…')": the HTML
   parser decodes &#39; back to a quote before CSS parsing, so a media
   URL containing ');… could inject extra declarations. cssMediaUrl
   JSON-encodes the string, sealing the CSS context. Invalid media
   renders a transparent placeholder that mediaLoaded removes via
   data-err, restoring avatar-initial / typographic fallbacks. */
const MEDIA_FALLBACK = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
function safeMedia(u) {
  if (!u) return "";
  u = String(u).replace(/[\u0000-\u0020\u007f]/g, "");
  if (/^\/\//.test(u)) u = "https:" + u;
  /* v198 host gate aligned with enrich: https only, no credentials,
     odd ports, IP literals, localhost/private suffixes — pool media
     is handed to every visitor's browser. */
  try {
    const url = new URL(u);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.protocol !== "https:" || url.username || url.password ||
        (url.port && url.port !== "443") || !host.includes(".") ||
        host === "localhost" || host.endsWith(".localhost") ||
        host.endsWith(".local") || host.endsWith(".internal") ||
        host === "metadata.google.internal" || host.endsWith(".songsong.win") ||
        /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":"))
      return "";
    return url.href;
  } catch { return ""; }
}
/* v293 ROUTES-BEGIN — CN multi-line auto-select (E队, 维护者 2026-12-24:
   third-party mirrors ARE allowed for PUBLIC static/media/pool only).
   Hard boundary, guard-locked: login tokens, session cookies and every
   account action (star/fork/follow/comment/login) NEVER touch a
   third-party mirror — those stay on gitgit's own origins. Mirrors only
   carry anonymous public bytes (feed pool, README text, public media),
   fetched credentials:"omit", and every payload is structure-checked
   before use (validateFeed / readmeMeaningful / media size gate); a
   check failure discards that line and falls back to own lines.
   Lines race hedged: best-known first, next line joins after a short
   hedge delay instead of after a full timeout, first valid wins and
   losers are aborted — probing never blocks first paint. */
const ROUTE_TTL_MS = 6 * 3600000;      /* remembered best expires */
const ROUTE_STALE_MS = 30 * 60000;     /* re-probe after this */
const ROUTE_PRIOR = { "feed-site": 350, "feed-main": 400, "feed-mirror": 650,
  "feed-raw": 1400, "feed-ghproxy": 900, "feed-jsd": 950,
  "api-direct": 800, "api-relay": 600, "raw-direct": 1000,
  "raw-proxy": 700, "raw-ghproxy": 900, "raw-jsd": 950,
  "media-direct": 800, "media-proxy": 700, "media-mirror": 1000,
  "site-main": 350, "site-mirror": 650 };
let routeMem = null, routeStale = false;
function routeStore(now = Date.now()) {
  if (routeMem) return routeMem;
  routeMem = { at: now, lines: {} };
  try {
    const raw = JSON.parse(localStorage.getItem("gitgit:routes") || "null");
    if (raw && typeof raw === "object" && Number.isFinite(raw.at) &&
        now - raw.at < ROUTE_TTL_MS && raw.lines &&
        typeof raw.lines === "object") routeMem = raw;
  } catch { /* private mode / corrupt: priors only */ }
  return routeMem;
}
function routeRecord(id, ok, ms, now = Date.now()) {
  const s = routeStore(now);
  const l = s.lines[id] || (s.lines[id] =
    { ok: 0, fail: 0, ewma: ROUTE_PRIOR[id] || 900, streak: 0, at: 0 });
  if (ok) { l.ok++; l.streak = 0; } else { l.fail++; l.streak++; }
  if (Number.isFinite(ms) && ms >= 0)
    l.ewma = Math.round(l.ewma * 0.65 + Math.min(ms, 15000) * 0.35);
  if (l.ok + l.fail > 40) { l.ok = Math.ceil(l.ok / 2); l.fail = Math.floor(l.fail / 2); }
  l.at = now; s.at = now;
  try { localStorage.setItem("gitgit:routes", JSON.stringify(s)); } catch {}
}
function routeScore(id, now = Date.now()) {
  const l = routeStore(now).lines[id];
  if (!l) return ROUTE_PRIOR[id] || 900;
  const rate = l.fail / Math.max(1, l.ok + l.fail);
  /* latency x failure penalty + consecutive-failure streak: a line
     that just died three times must not win on old speed. */
  return l.ewma * (1 + rate * 2) + l.streak * 1500;
}
const routeRank = (ids) =>
  [...ids].sort((a, b) => routeScore(a) - routeScore(b));
function weakNet() {
  try {
    const c = navigator.connection;
    if (!c) return false;
    return !!c.saveData || /^(slow-)?2g$/.test(c.effectiveType || "") ||
      (Number.isFinite(c.downlink) && c.downlink > 0 && c.downlink < 0.4) ||
      (Number.isFinite(c.rtt) && c.rtt > 800);
  } catch { return false; }
}
/* Public-mirror registry (evidence: design/cn-routes-v293.md).
   gh-proxy family = community prefix proxy, CORS *, most-cited in
   2026-12 CN retests; jsDelivr = real CDN (fastly node), jsdmirror =
   its CN mirror since 2022. Dead/poison-history lines (ghfast.top,
   ghproxy.net, BootCDN, Staticfile) are deliberately absent. */
const MIRROR_PREFIXES = ["https://gh-proxy.com/",
  "https://edgeone.gh-proxy.org/"];
const PUBLIC_MEDIA_HOSTS = /^(avatars|raw|user-attachments|opengraph|camo)\.githubusercontent\.com$/;
function publicMirrorUrls(u) {
  /* Only anonymous public GitHub bytes may mirror: no private/signed
     hosts, no token/signature query, no github.com account paths. */
  let url;
  try { url = new URL(u); } catch { return []; }
  if (url.protocol !== "https:" || url.username || url.password) return [];
  if (/token|signature|jwt|x-amz|expires/i.test(url.search)) return [];
  const host = url.hostname.toLowerCase();
  const out = [];
  if (host === "raw.githubusercontent.com") {
    const m = url.pathname.match(/^\/([\w.-]+)\/([\w.-]+)\/([^/]+)\/(.+)$/);
    if (m) {
      out.push({ id: "jsd",
        url: `https://fastly.jsdelivr.net/gh/${m[1]}/${m[2]}@${m[3]}/${m[4]}` });
      out.push({ id: "jsdmirror",
        url: `https://cdn.jsdmirror.com/gh/${m[1]}/${m[2]}@${m[3]}/${m[4]}` });
    }
  }
  if (PUBLIC_MEDIA_HOSTS.test(host) ||
      (host === "github.com" && /^\/[\w-]+\.png$/.test(url.pathname)))
    for (const p of MIRROR_PREFIXES)
      out.push({ id: p.includes("edgeone") ? "ghproxy-edge" : "ghproxy",
        url: p + url.href });
  return out;
}
/* Hedged race: entries [{id, run(signal)}] in preference order.
   First entry starts now; each next joins after hedgeMs if nothing
   accepted yet (or immediately when an entry fails / is rejected by
   accept()). First accepted wins, losers aborted. Budget caps the
   whole race so a hanging line can never white-screen the feed.
   Resolves {value, id}; rejects with the last error when all fail;
   opts.fallback(values) may turn all-rejected into a value (API
   error mapping needs the real 403/429 response). */
function hedgeRace(entries, opts = {}) {
  const hedgeMs = opts.hedgeMs ?? 1000, budgetMs = opts.budgetMs ?? 9000;
  const accept = opts.accept || (() => true);
  return new Promise((resolve, reject) => {
    if (!entries.length) return reject(new Error("no routes"));
    let started = 0, settled = 0, done = false, lastErr = null;
    const rejected = [], ctls = [], timers = [];
    /* v293: never abort the WINNER — finish() used to abort every
       controller including the accepted line, so a README whose
       headers won the race had its body stream killed before
       res.text() could read it (digest never painted). Losers
       abort; the winner (keepIdx) and fallback bodies stay. */
    const finish = (fn, v, keepIdx = -1) => {
      if (done) return; done = true;
      timers.forEach(clearTimeout);
      ctls.forEach((c, idx) => {
        if (idx !== keepIdx) { try { c.abort(); } catch {} }
      });
      fn(v);
    };
    if (opts.signal) {
      if (opts.signal.aborted) return reject(new Error("aborted"));
      opts.signal.addEventListener("abort",
        () => finish(reject, new Error("aborted")), { once: true });
    }
    timers.push(setTimeout(() => {
      if (opts.fallback && rejected.length)
        finish(resolve, opts.fallback(rejected));
      else finish(reject, lastErr || new Error("route budget"));
    }, budgetMs));
    const startNext = () => {
      if (done || started >= entries.length) return;
      const i = started++, entry = entries[i], ctl = new AbortController();
      ctls.push(ctl);
      const t0 = Date.now();
      Promise.resolve().then(() => entry.run(ctl.signal)).then((value) => {
        if (done) return;
        if (accept(value, entry.id)) {
          routeRecord(entry.id, true, Date.now() - t0);
          finish(resolve, { value, id: entry.id }, i);
        } else {
          routeRecord(entry.id, false, Date.now() - t0);
          rejected.push({ value, id: entry.id });
          if (++settled >= entries.length) {
            if (opts.fallback) finish(resolve, opts.fallback(rejected));
            else finish(reject, lastErr || new Error("all routes rejected"));
          } else startNext();
        }
      }, (err) => {
        if (done) return;
        routeRecord(entry.id, false, Date.now() - t0);
        lastErr = err;
        if (++settled >= entries.length) {
          if (opts.fallback && rejected.length)
            finish(resolve, opts.fallback(rejected));
          else finish(reject, lastErr);
        } else startNext();
      });
      if (started < entries.length)
        timers.push(setTimeout(startNext, hedgeMs));
    };
    startNext();
  });
}
/* Idle health probe: tiny public files only, parallel, 3s budget,
   never on weak/save-data/hidden/offline, never /api/* (quota) and
   never anything authenticated. Runs after first paint; results only
   re-rank future races. */
let probeTimer = 0;
function scheduleRouteProbe(delay = 4000) {
  clearTimeout(probeTimer);
  probeTimer = setTimeout(() => {
    const idle = window.requestIdleCallback ||
      ((fn) => setTimeout(fn, 500));
    idle(() => probeRoutes().catch(() => {}), { timeout: 3000 });
  }, delay);
}
async function probeRoutes() {
  if (document.hidden || !navigator.onLine || weakNet()) return;
  const s = routeStore();
  if (!routeStale && Date.now() - s.at < ROUTE_STALE_MS &&
      Object.keys(s.lines).length) return;
  routeStale = false;
  const feedRaw = FEED_URLS[2]; /* runtime ref: FEED_URLS is the
     single source for pool line order (v244 guard locks it) */
  const probes = [
    ["site-main", "/app-version.json"],
    ["site-mirror", "https://gitgit.pages.dev/app-version.json"],
    ["feed-ghproxy", MIRROR_PREFIXES[0] + feedRaw],
    ["feed-jsd",
      "https://fastly.jsdelivr.net/gh/songoao25/gitgit@main/site/feed.json"],
    ["api-direct", "https://api.github.com/zen"],
    ["media-direct", "https://avatars.githubusercontent.com/u/1?s=16"],
    /* media-proxy is NOT probed: /api/media charges quota per hit;
       its score is learned from real image loads instead. */
  ];
  await Promise.allSettled(probes.map(async ([id, url]) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 3000);
    const t0 = Date.now();
    try {
      const res = await fetch(url, { method: "HEAD",
        credentials: "omit", cache: "no-store", signal: ctl.signal });
      routeRecord(id, res.ok, Date.now() - t0);
      if (id === "site-main") routeRecord("feed-site", res.ok, Date.now() - t0);
      if (id === "site-mirror") routeRecord("feed-mirror", res.ok, Date.now() - t0);
    } catch { routeRecord(id, false, Date.now() - t0); }
    finally { clearTimeout(t); }
  }));
}
/* Network change => remembered ranking may be for another network:
   mark stale and re-probe at idle; in-flight work is never cut. */
let hiddenAt = 0;
addEventListener("online", () => { routeStale = true; scheduleRouteProbe(1500); });
try {
  navigator.connection?.addEventListener?.("change",
    () => { routeStale = true; scheduleRouteProbe(1500); });
} catch {}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 5 * 60000) {
    routeStale = true; scheduleRouteProbe(1500);
  }
});
/* auditB P0-1 mirror-pool downgrade. A third-party mirror line
   (gh-proxy / jsDelivr) carries the pool with NO integrity check:
   whoever controls or poisons that line could inject a fake feed
   whose install command users one-tap copy and whose
   deploy/homepage links they tap. Structural validation cannot
   tell a well-formed fake from the real pool, so mirror pools are
   downgraded, not trusted: executable/jump fields (install,
   deploy, homepage) are stripped, url is re-derived from the
   validated full_name, and avatar must be GitHub's own host (else
   re-derived) so a mirror cannot turn every card into a tracking
   pixel. Text/media still render — that is the availability the
   mirror line exists for — and the background raw upgrade (own /
   GitHub lines) restores full fields when it lands. Detail enrich
   from the GitHub API can still supply homepage/install for a repo
   the user opens; pool-borrowed copies come from the stripped hit.
   @relative media and default_branch are path-validated for EVERY
   source (client twin of feed-logic poolMediaUrlOk / v204 branch
   rule): "@../../other/repo/x.png" or a branch of "../../x" used
   to expand straight into raw.githubusercontent.com and retarget
   media outside the named repo. Invalid entries drop, an invalid
   branch falls back to main — one poisoned row never blanks the
   feed, and never escapes its repo either. */
const THIRD_PARTY_FEED_LINES = new Set(["feed-ghproxy", "feed-jsd"]);
function validPoolBranch(s) {
  return typeof s === "string" && s.length >= 1 && s.length <= 200 &&
    /^(?!.*\.\.)(?!\/)(?!.*\/$)[\w./-]+$/.test(s) &&
    !s.split("/").some((p) => !p || p.startsWith(".") ||
      p.endsWith(".lock"));
}
function validPoolRelativeMedia(u) {
  if (typeof u !== "string" || !u.startsWith("@") || u.length > 2048 ||
      /[\u0000-\u0020\u007f\\]/.test(u)) return false;
  const rel = u.slice(1);
  /* plain %20 filenames are legit; encoded ./\/\ traversal is not.
     Only the two suffixes the pool builder emits may ride along. */
  return !!rel && !rel.startsWith("/") &&
    (!rel.includes("?") || /\?(?:raw=true|v=\d+)$/.test(rel)) &&
    (!rel.includes("#") || /#gh-(?:light|dark)-mode-only$/.test(rel)) &&
    !/%(?:2e|2f|5c)/i.test(rel) &&
    !rel.split(/[?#]/)[0].split("/")
      .some((p) => !p || p === ".." || p === ".");
}
const POOL_DEPLOY_HOSTS = new Set(["vercel.com", "app.netlify.com",
  "deploy.workers.cloudflare.com"]);
function sanitizePoolItem(i, untrustedMirror) {
  if (!validPoolBranch(i.default_branch)) i.default_branch = "main";
  const pre =
    `https://raw.githubusercontent.com/${i.full_name}/${i.default_branch}/`;
  const expand = (u) => typeof u === "string" && u.startsWith("@")
    ? (validPoolRelativeMedia(u) ? pre + u.slice(1) : "") : u;
  if (Array.isArray(i.media_list))
    i.media_list = i.media_list
      .filter((m) => m && typeof m === "object" &&
        typeof m.u === "string")
      .map((m) => ({ ...m,
        u: m.u?.startsWith("@") ? expand(m.u) : m.u }))
      .filter((m) => m.u);
  else if (i.media_list != null) delete i.media_list;
  if (i.media != null) {
    i.media = expand(i.media);
    if (!i.media || typeof i.media !== "string") delete i.media;
  }
  /* field-shape gate for every source: a string deploy / object
     install from any line must not crash render or copy paths */
  if (typeof i.install !== "string") delete i.install;
  if (typeof i.homepage !== "string") delete i.homepage;
  if (!Array.isArray(i.deploy)) delete i.deploy;
  else i.deploy = i.deploy.filter((d) => {
    if (!d || typeof d.label !== "string" ||
        typeof d.url !== "string") return false;
    try {
      const du = new URL(d.url);
      return du.protocol === "https:" &&
        POOL_DEPLOY_HOSTS.has(du.hostname.toLowerCase());
    } catch { return false; }
  });
  i.url = "https://github.com/" + i.full_name;
  if (untrustedMirror) {
    delete i.install;
    delete i.deploy;
    delete i.homepage;
    let avatarOk = false;
    try {
      const a = new URL(i.avatar);
      avatarOk = a.protocol === "https:" &&
        a.hostname === "avatars.githubusercontent.com" &&
        !a.username && !a.password;
    } catch { /* re-derive below */ }
    if (!avatarOk)
      i.avatar = `https://github.com/${i.owner}.png?size=80`;
  }
  return i;
}
/* v293 ROUTES-END */
/* D-team perf (2026-12-24): pool/API avatars carry no size param
   (419/419 measured), so GitHub serves full-size avatars for
   36-48px rail/author slots. Pin avatar-host URLs to s=160
   (covers the largest profile slot at 2x); covers/media untouched. */
const mediaSrc = (u) => {
  const v = safeMedia(u);
  if (!v) return MEDIA_FALLBACK;
  let out = v;
  if (/^https:\/\/avatars\.githubusercontent\.com\//.test(v) && !/[?&]s=\d+/.test(v))
    out = v + (v.includes("?") ? "&" : "?") + "s=160";
  /* v293: learned ranking says direct GitHub media is slow/dead on
     this network (or user picked cn) -> own media proxy up front,
     instead of paying a hang-then-error on every image. */
  try {
    if (PUBLIC_MEDIA_HOSTS.test(new URL(out).hostname) &&
        (netRoutePref() === "cn" ||
         routeScore("media-proxy") < routeScore("media-direct") * 0.75))
      return "/api/media?u=" + encodeURIComponent(out);
  } catch {}
  return out;
};
/* v439 unified Avatar component: every avatar surface renders
   through avatarHTML — one initial only (first grapheme, upper),
   centred and sized by the circle itself (styles.css 56cqw), real
   image fills 100% and removes itself on error so the initial
   shows. No surface hand-rolls fallback+img again. */
function avatarHTML(name, src, cls = "") {
  /* true grapheme (flag/combining safe), uppercase expansion
     (ß -> SS) truncated back to one grapheme */
  const raw = String(name || "?").trim() || "?";
  const seg = typeof Intl !== "undefined" && Intl.Segmenter
    ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(raw)][0]?.segment
    : [...raw][0];
  const up = (seg || "?").toUpperCase();
  const initial = (typeof Intl !== "undefined" && Intl.Segmenter
    ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(up)][0]?.segment
    : [...up][0]) || "?";
  return `<span class="avatar-wrap${cls ? " " + cls : ""}" aria-hidden="true"><span class="avatar-fallback">${esc(initial)}</span>${src ? `<img src="${esc(mediaSrc(src))}" alt="" loading="lazy" data-err="remove">` : ""}</span>`;
}
const cssMediaUrl = (u) => { const v = mediaSrc(u); return v && v !== MEDIA_FALLBACK ? `url(${JSON.stringify(v)})` : "none"; }; /* v359 CN: CSS media via same proxy route */
/* v168 deep-link/history system: client mirrors of the server v167
   validLogin/validFullName — one calibre both sides. The old
   ?repo= regex /^[\w.-]+\/[\w.-]+$/ accepted dot segments, so
   ?repo=../user normalized /repos/../user into a different GitHub
   API path; the profile route accepted underscore/edge-hyphen
   logins GitHub can never have. Every deep link, route and repo
   fetch validates through these before any URL is built. */
function validLogin(s) {
  return typeof s === "string" &&
    /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(s);
}
function validFullName(s) {
  if (typeof s !== "string" || s.length > 140) return false;
  const slash = s.indexOf("/");
  if (slash < 0 || slash !== s.lastIndexOf("/")) return false;
  const repo = s.slice(slash + 1);
  return validLogin(s.slice(0, slash)) &&
    /^[A-Za-z0-9._-]{1,100}$/.test(repo) && repo !== "." && repo !== "..";
}
const fmt = (n) => { if (n == null || !Number.isFinite(Number(n))) return "—"; n = Number(n); if (n >= 999950) return (n/1e6).toFixed(1).replace(/\.0$/,"") + "M"; return n >= 1000 ? (n/1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/,"") + "k" : String(n); }; /* v199 missing is not zero */
/* v172 copy/share system: one path for every copy/share button.
   Clipboard API is absent in insecure contexts and rejects without
   permission/focus — the old per-button try/catch swallowed that, so
   tapping copy did nothing at all. copyText falls back to a temporary
   textarea + execCommand and reports truthfully; shareOrCopy treats
   only AbortError as user-cancelled, any other share failure falls
   back to copying the link instead of vanishing. */
async function copyText(text, okMsg) {
  const value = String(text ?? "");
  let ok = false;
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(value); ok = true;
    }
  } catch { /* fall through to legacy path */ }
  if (!ok) {
    const ta = document.createElement("textarea");
    ta.value = value; ta.readOnly = true;
    ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
    document.body.appendChild(ta);
    ta.select(); ta.setSelectionRange(0, value.length);
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
  }
  /* v304 plain copy flips in place (no toast); share/login copies
     pass okMsg because nothing on screen changes — keep those. */
  if (!ok) toast(T.copyFail); else if (okMsg) toast(okMsg);
  return ok;
}
/* v288 copy button ONE component (smart card + detail sheet +
   desktop rail): Primer-neutral chip, Octicon copy + label,
   success flips to check + 已复制 in place (toast alone was
   invisible on the card), then reverts. */
function copyBtnHTML(attrs = "") {
  return `<button class="copy-btn install-copy" type="button" ${attrs} aria-label="${T.copy}">${ICONS.copy}<span>${T.copy}</span></button>`;
}
async function copyWithFeedback(btn, text) {
  const ok = await copyText(text);
  if (!ok || !btn) return ok;
  const label = btn.querySelector("span");
  btn.classList.add("copied");
  btn.innerHTML = `${ICONS.check}<span>${T.copied}</span>`;
  clearTimeout(btn._copyT);
  btn._copyT = setTimeout(() => {
    btn.classList.remove("copied");
    btn.innerHTML = `${ICONS.copy}<span>${T.copy}</span>`;
  }, 1600);
  return ok;
}
async function shareOrCopy(data) {
  if (navigator.share) {
    try { await navigator.share(data); return true; }
    catch (e) { if (e?.name === "AbortError") return false; /* else copy */ }
  }
  return data?.url ? copyText(data.url, T.shareCopied) : false;
}

/* apple-motion springs (sampled, WAAPI) ----------
   v306 Rust-core springs, frame path never waits: the worker
   pre-integrates each spring's unit response curves at idle
   (A: x0=1,v0=0; B: x0=0,v0=1; target 0 — the ODE is linear,
   so any from/to/v0 is to+(from-to)*A(t)+v0*B(t)). A frame
   only Hermite-samples the cached curve; until curves land
   (or if the worker dies) the identical JS semi-implicit
   Euler integrator below is the fallback. Per-frame worker
   round-trips are never used: <=3 concurrent springs at
   <0.15µs/step would pay orders more in postMessage latency
   and add a frame to interruptible gestures; batch round-trip
   only wins past ~500 concurrent springs. */
const SPRINGS = {
  smooth: { k: 157.9, c: 25.13 },
  snappy: { k: 157.91, c: 21.36 },
  bouncy: { k: 157.91, c: 17.59 },
};
const coreSpringCurves = new Map(); /* v306 name -> {dt,ax,av,bx,bv} */
function springStepper(springName, from, to, v0) {
  const name = SPRINGS[springName] ? springName : "smooth";
  const curve = coreSpringCurves.get(name);
  if (curve) { /* Rust-integrated curve, sampled synchronously */
    const { dt: h, ax, av, bx, bv } = curve;
    const last = ax.length - 1;
    let t = 0;
    const hermite = (x0, v0s, x1, v1s, s) => {
      const s2 = s * s, s3 = s2 * s;
      return [(2 * s3 - 3 * s2 + 1) * x0 + (s3 - 2 * s2 + s) * h * v0s +
        (-2 * s3 + 3 * s2) * x1 + (s3 - s2) * h * v1s,
        ((6 * s2 - 6 * s) * x0 + (3 * s2 - 4 * s + 1) * h * v0s +
        (-6 * s2 + 6 * s) * x1 + (3 * s2 - 2 * s) * h * v1s) / h];
    };
    return (dt) => {
      t += dt; /* capped dt accumulates: background pause = JS parity */
      const pos = Math.max(0, Math.min(t / h, last));
      const i = Math.min(Math.floor(pos), last - 1), s = pos - i;
      const [a, aV] = hermite(ax[i], av[i], ax[i + 1], av[i + 1], s);
      const [b, bV] = hermite(bx[i], bv[i], bx[i + 1], bv[i + 1], s);
      const d = from - to;
      return { x: to + d * a + v0 * b, v: d * aV + v0 * bV };
    };
  }
  const { k, c } = SPRINGS[name]; /* JS fallback, same integrator */
  let x = from, v = v0;
  return (dt) => {
    const steps = Math.max(1, Math.round(dt / 0.004)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const a = -k * (x - to) - c * v;
      v += a * h; x += v * h;
    }
    return { x, v };
  };
}
/* v183: reduced-motion is live state, not a boot snapshot — toggling
   the OS setting mid-session must stop carousel/video/depth motion
   (and re-enabling motion resumes only the settled slide). */
const reducedMotionMq = matchMedia("(prefers-reduced-motion: reduce)");
let reducedMotion = reducedMotionMq.matches;
/* change listener registered with sheet/video state below (v183:
   registering here could fire before sheetOpen/currentView exist) */
function springAnimate(el, from, to, springName, apply) {
  if (reducedMotion) { apply(to); return; }
  const step = springStepper(springName, from, to, 0); /* v306 */
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    const { x, v } = step(dt);
    apply(x);
    if ((Math.abs(x - to) > 0.001 || Math.abs(v) > 0.01) && now - springAnimate._t0 < 2500) requestAnimationFrame(frame);
    else apply(to);
  }
  apply(from); springAnimate._t0 = performance.now();
  requestAnimationFrame(frame);
}

/* v294 interaction-feedback system: the icon itself morphs/pops
   and the count rolls the instant the finger lifts (optimistic);
   toast is only an auxiliary receipt, never the sole feedback.
   Apple three springs only; reduced-motion degrades to instant
   state change; haptics where the platform allows. */
function haptic(ms = 10) { try { navigator.vibrate?.(ms); } catch {} }
function fxPop(el, cls = "fx-pop") {
  if (!el || reducedMotion) return;
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 520);
}
function fxCountTick(full, attr) {
  document.querySelectorAll(`[data-${attr}="${CSS.escape(full)}"]`)
    .forEach((el) => fxPop(el, "fx-count-tick"));
}
function fxTap(btn) { fxPop(btn?.querySelector(".rail-icon, svg") || btn, "fx-tap"); haptic(6); }

/* local prefs ---------- */
/* v156 local-state self-healing: old/corrupt localStorage shapes must
   never crash boot (e.g. following stored as an object has no .map).
   Every persisted value is type-checked, sanitized and capped on read;
   caches are pruned so they cannot grow until quota silently eats
   newer prefs. */
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem("gitgit:" + key)) ?? fallback; } catch { return fallback; } },
  set(key, val) { try { localStorage.setItem("gitgit:" + key, JSON.stringify(val)); return true; }
    catch { return false; } /* v200 callers can receipt failure */ },
  getArray(key) { const v = store.get(key, []); return Array.isArray(v) ? v : []; },
  getObject(key) { const v = store.get(key, {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; },
};
const cleanStringSet = (key, cap, lower = false) => new Set(
  store.getArray(key)
    .filter((x) => typeof x === "string" && x.length <= 200)
    .map((x) => lower ? x.toLowerCase() : x)
    .slice(-cap));
const cleanTasteValue = (raw, cap) => {
  const out = {};
  const entries = Object.entries(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {})
    .filter(([k, v]) => k.length <= 120 && Number.isFinite(v))
    .map(([k, v]) => [k.toLowerCase(), Math.max(-5, Math.min(8, v))])
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, cap);
  for (const [k, v] of entries) out[k] = v;
  return out;
};
const cleanTasteMap = (key, cap) => cleanTasteValue(store.getObject(key), cap);
const cleanEntryList = (key, cap) => {
  const seenNames = new Set(); const out = [];
  for (const e of store.getArray(key)) {
    if (!e || typeof e !== "object" || typeof e.full_name !== "string") continue;
    if (!/^[\w.-]+\/[\w.-]+$/.test(e.full_name) && !e.full_name.startsWith("news/")) continue;
    if (seenNames.has(e.full_name)) continue;
    seenNames.add(e.full_name);
    out.push({ ...e, ts: Number.isFinite(e.ts) ? e.ts : 0 });
    if (out.length >= cap) break;
  }
  return out;
};
function pruneTimedCache(cache, cap, maxAgeMs) {
  const now = Date.now();
  const entries = Object.entries(cache || {})
    .filter(([, v]) => v && typeof v === "object" && Number.isFinite(v.ts) &&
      (!maxAgeMs || now - v.ts < maxAgeMs))
    .sort((a, b) => b[1].ts - a[1].ts)
    .slice(0, cap);
  const out = {};
  for (const [k, v] of entries) out[k] = v;
  return out;
}
const localSaved = cleanStringSet("saved", 500);
const notInterested = cleanStringSet("notInterested", 500);
const seen = cleanStringSet("seen", 800);
/* Language taste used to share gitgit:langPref with the UI-language
   setting, so persistPrefs overwrote the chosen interface language.
   Taste now lives under langTaste; a legacy object under langPref is
   migrated once and the UI key is freed. */
const langPref = (() => {
  const cur = cleanTasteMap("langTaste", 80);
  if (Object.keys(cur).length) return cur;
  const legacy = cleanTasteValue(store.getObject("langPref"), 80);
  if (Object.keys(legacy).length) {
    try { localStorage.removeItem("gitgit:langPref"); } catch { /* private mode */ }
    store.set("langTaste", legacy);
    return legacy;
  }
  return cur;
})();
const topicPref = cleanTasteMap("topicPref", 300);
const authorPref = cleanTasteMap("authorPref", 300);
/* Recommendation panel prefs: 0 less / 1 standard / 2 more. */
const recPrefs = (() => {
  const raw = store.get("recPrefs", {});
  const out = { explore: 1, fresh: 2, personal: 1, personalized: true };
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const k of ["explore", "fresh", "personal"]) if ([0, 1, 2].includes(raw[k])) out[k] = raw[k];
    if (typeof raw.personalized === "boolean") out.personalized = raw.personalized;
  }
  return out;
})();
const blockedAuthors = cleanStringSet("blockedAuthors", 500, true);
/* v297 keyword block (抖音式手动调节): user words hide matching
   repos from the feed; local only, editable in settings. */
const blockedKeywords = cleanStringSet("blockedKeywords", 100, true);
function matchesBlockedKeyword(it) {
  if (!blockedKeywords.size || !it) return false;
  const hay = [it.full_name, it.name, it.owner, it.language,
    it.description, it.hook_zh, it.summary_zh, ...(it.topics || [])]
    .filter(Boolean).join(" ").toLowerCase();
  for (const kw of blockedKeywords) if (kw && hay.includes(kw)) return true;
  return false;
}
const followingSet = cleanStringSet("following", 500, true);
let laterList = cleanEntryList("later", 500); // [{full_name, ts}]
let historyList = cleanEntryList("history", 120); // [{full_name, ts}] newest first
/* v189 persist system: settle fires per card; writing 10 keys
   (thousands of strings) synchronously on the snap frame janked
   fast swiping. Mark dirty, coalesce 500ms, flush on hide. */
let persistTimer = 0, persistDirty = false;
/* v192 cross-tab: write only keys whose value changed since this
   tab last wrote/loaded them. Whole-snapshot writeback let a stale
   tab silently roll back another tab's block/later/unfollow. */
const prefSnapshot = new Map();
/* v200 capped add with eviction receipt: memory and disk share
   one cap; evicted entries are returned so the toast can say so
   instead of silently dropping the oldest (稍后看/屏蔽/held). */
function addCappedSet(set, val, cap) {
  set.delete(val); set.add(val);
  const evicted = [];
  while (set.size > cap) { const oldest = set.values().next().value;
    set.delete(oldest); evicted.push(oldest); }
  return evicted;
}
function writePrefs() {
  persistDirty = false;
  let ok = true;
  const entries = [
    ["blockedAuthors", [...blockedAuthors].slice(-500)],
    ["blockedKeywords", [...blockedKeywords].slice(-100)],
    ["later", laterList.slice(0, 500)],
    ["history", historyList.slice(0, 120)],
    ["saved", [...localSaved].slice(-500)],
    ["notInterested", [...notInterested].slice(-500)],
    ["seen", [...seen].slice(-800)],
    ["langTaste", langPref],
    ["topicPref", topicPref],
    ["authorPref", authorPref],
    ["following", [...followingSet].slice(-500)],
  ];
  for (const [k, v] of entries) {
    const text = JSON.stringify(v);
    if (prefSnapshot.get(k) === text) continue;
    if (store.set(k, v)) prefSnapshot.set(k, text);
    else ok = false; /* v200 retry next flush, receipt to caller */
  }
  if (!ok) persistDirty = true;
  return ok;
}
function persistPrefs() {
  persistDirty = true;
  if (persistTimer) return;
  persistTimer = setTimeout(() => { persistTimer = 0; if (persistDirty) writePrefs(); }, 2500); /* v452: keep setItem out of the swipe window; pagehide flushes */
}
function flushPrefs() { if (persistTimer) { clearTimeout(persistTimer); persistTimer = 0; }
  return persistDirty ? writePrefs() : true; }
addEventListener("pagehide", flushPrefs);
document.addEventListener("visibilitychange", () => { if (document.hidden) flushPrefs(); });
/* Local taste learning (v48, see ALGORITHM.md): behaviour weights */
function trimTasteMap(map, cap) {
  const keys = Object.keys(map);
  if (keys.length <= cap) return;
  keys.sort((a, b) => Math.abs(map[a]) - Math.abs(map[b]));
  for (const k of keys.slice(0, keys.length - cap)) delete map[k];
}
/* v296 taste decay: half-life 30d applied on load, so old
   interests fade instead of locking the feed forever. */
(() => {
  const last = Number(store.get("tasteDecayAt", 0)) || 0;
  const now = Date.now();
  if (last && now - last > 86400000) {
    const f = Math.pow(0.5, (now - last) / (30 * 86400000));
    for (const map of [langPref, topicPref, authorPref])
      for (const k of Object.keys(map)) {
        map[k] *= f;
        if (Math.abs(map[k]) < 0.05) delete map[k];
      }
  }
  store.set("tasteDecayAt", now);
})();
/* v297 为什么推我: plain reasons from the same signals ranking
   uses — taste hits first, then freshness/heat. No black box. */
function whyRecommended(it) {
  if (!it || it.kind === "news") return "";
  const zh = LANG === "zh", reasons = [];
  if (recPrefs.personalized) {
    if (it.language && (langPref[it.language.toLowerCase()] || 0) > 0.3)
      reasons.push(zh ? `你常看 ${it.language}` : `You often browse ${it.language}`);
    const hit = (it.topics || []).filter((t) => (topicPref[String(t).toLowerCase()] || 0) > 0.3).slice(0, 2);
    if (hit.length) reasons.push(zh ? `合你口味的话题：${hit.join("、")}` : `Topics you like: ${hit.join(", ")}`);
    if (it.owner && (authorPref[it.owner.toLowerCase()] || 0) > 0.3)
      reasons.push(zh ? `你关注过 @${it.owner} 这类作者` : `Authors like @${it.owner} you follow`);
  }
  const pushed = Date.parse(it.pushed_at || it.updated_at || "");
  if (pushed && Date.now() - pushed < 3 * 86400000)
    reasons.push(zh ? "最近还在更新" : "Recently updated");
  if ((it.stars || 0) >= 10000)
    reasons.push(zh ? "星标很多，正在热门" : "Widely starred right now");
  if (!reasons.length) reasons.push(zh ? "探索位：给你试试新方向，不喜欢点不感兴趣就会少推" : "Exploration slot: trying a new direction; tap Not interested to see less");
  return (zh ? "为什么推我：" : "Why this: ") + reasons.slice(0, 3).join(zh ? "；" : "; ");
}
function learnTaste(it, weight) {
  if (!recPrefs.personalized || !it || !weight) return;
  const clamp = (v) => Math.max(-5, Math.min(8, v));
  if (it.language) {
    const k = it.language.toLowerCase();
    langPref[k] = clamp((langPref[k] || 0) + weight);
  }
  for (const t of (it.topics || []).slice(0, 6)) {
    const k = String(t).toLowerCase();
    topicPref[k] = clamp((topicPref[k] || 0) + weight * 0.7);
  }
  if (it.owner) {
    const k = it.owner.toLowerCase();
    authorPref[k] = clamp((authorPref[k] || 0) + weight * 0.8);
  }
  trimTasteMap(langPref, 80); trimTasteMap(topicPref, 300); trimTasteMap(authorPref, 300);
  persistPrefs();
}

/* auth state machine ---------- */
/* v210 persisted identity hint: paint logged-in instantly on reopen,
   revalidate in background; transient failure never drops to 登录. */
/* v210 + D-team perf (2026-12-24): perf-lite was Android-UA only;
   low-memory / save-data / 2G devices on any UA get the same
   no-blur surface instead of 133 backdrop-filter rules. */
if (/Android|gitgit-android/i.test(navigator.userAgent) ||
    navigator.connection?.saveData ||
    (navigator.deviceMemory && navigator.deviceMemory <= 2) ||
    /^(slow-)?2g$/.test(navigator.connection?.effectiveType || ""))
  document.documentElement.classList.add("perf-lite");
const authHint = (() => { try { return JSON.parse(localStorage.getItem("gg-auth-hint") || "null"); } catch { return null; } })();
const auth = { state: "unknown", configured: null, user: authHint?.login ? authHint : null, starred: new Set(),
  starredUnknown: false, followingUnknown: false }; /* v200 tri-state flags */
let authEpoch = 0, mutationEpoch = 0; /* v187 profile/auth race guard */
let authPromise = null; let authFailAt = 0; /* v186 degraded negative cache */
let reauthNoticeShown = false;
let authRaceRechecked = false; /* #121 one delayed re-check per race */
let authPromiseEpoch = -1; /* v190 in-flight loadAuth identity */
let authVerdictSeq = 0; auth.verdict = null; auth.verdictSeq = 0; /* #28 explicit per-request identity verdict */
/* v190 single auth repaint landing: every auth mutation (echo /
   logout / expired) repaints authBtn + stars + follow pills + rail +
   or the controls disagree with followingSet and a visible + unfollows. */
function repaintAuthControls() {
  renderAuthBtn();
  document.querySelectorAll(".card[data-full]").forEach((c) => refreshStarBtn(c));
  const logins = new Set();
  document.querySelectorAll("[data-follow]").forEach((b) => logins.add(b.dataset.follow));
  document.querySelectorAll("[data-follow-plus]").forEach((b) => logins.add(b.dataset.followPlus));
  logins.forEach((l) => refreshFollowBtns(l));
  /* v204 profile follow button has no data-follow; repaint it too */
  if (profileCtx?.data && currentView === "profile") renderProfile();
  /* audit P1: settings account card must follow unknown -> ready
     (and logout) instead of keeping the paint from open time */
  if (currentView === "settings") renderSettings();
}
async function loadAuth(force = false, echo = false) { /* v252 identity first, echo background */
  if (authPromise && authPromiseEpoch === authEpoch) return authPromise; /* v190 stale-epoch flight never reused */
  /* v186: total auth failure used to leave state unknown, so every
     personal action re-ran ~37s of retries. Degraded for 60s:
     actions take the logged-out pending path, retry in background. */
  if (!force && auth.state !== "ready" && Date.now() - authFailAt < 60000) return auth;
  const epoch = authEpoch; authPromiseEpoch = epoch; /* v190 */
  authPromise = (async () => {
    let flightOk = false; /* #28 this request's own verdict */
    const delays = echo ? [0] : [0, 400, 1200];
    for (const delay of delays) {
      if (delay) await new Promise((r) => setTimeout(r, delay));
      try {
        const res = await fetchTimeout(echo ? "/api/auth/me" : "/api/auth/me?mode=identity",
          { cache: "no-store" }, echo ? 9000 : 4000);
        /* v191 429/503 are verdicts, not transients: retrying a
           rate limit or a config fault only burns more quota.
           Break into the 60s degraded window below. */
        if (res.status === 429 || res.status === 503) break;
        if (!res.ok) continue;
        const data = await res.json();
        if (epoch !== authEpoch) return auth; /* v190 logout/expired mid-flight: late me must not resurrect */
        if (typeof data.configured !== "boolean") continue;
        /* #121 echo race loser: server says user:null+retryable
           while identity already confirmed a user. The winner's
           rotated cookie may land a beat later — keep the
           confirmed identity, re-check once after a delay, and
           only clear if the re-check still says null. True
           revocation (no retryable marker) clears immediately. */
        if (echo && !data.user && data.retryable && auth.user &&
            !authRaceRechecked) {
          authRaceRechecked = true;
          setTimeout(() => loadAuth(true, true).catch(() => {}), 900);
          flightOk = true; break;
        }
        if (data.user) authRaceRechecked = false;
        auth.configured = data.configured;
        const prevLogin = auth.user?.login || null;
        auth.user = data.user || null;
        /* v433 identity change dirties every channel cache and
           actively drops the following cache (previous account's
           feed must never render for the new identity). */
        if (prevLogin !== (auth.user?.login || null)) {
          window.__channelCache?.dirty(CHANNEL_IDS, "auth");
          window.__channelCache?.invalidate("following", "auth");
          window.__channelCache?.prewarm();
        }
        /* Legacy broad grant: say so once per page load instead of
           claiming the minimal scope set already applies. */
        if (data.user && data.reauthorize_required && !reauthNoticeShown) {
          reauthNoticeShown = true; toast(T.reauthLegacy);
        }
        try { if (auth.user) localStorage.setItem("gg-auth-hint", JSON.stringify({ id: auth.user.id, login: auth.user.login, avatar: auth.user.avatar }));
          else localStorage.removeItem("gg-auth-hint"); } catch {}
        /* v177: a failed starred echo (starred_ok=false) must not
           masquerade as zero stars — keep the previous echo instead
           of wiping every star button to unstarred. */
        if (data.starred_ok !== false || !auth.starred.size)
          auth.starred = new Set(data.starred || []);
        /* v184 consume truncated: >1000 stars echo is capped, say so
           once per session instead of silently showing unstarred. */
        auth.starredTruncated = !!(data.starred_truncated || data.truncated);
        /* v200 tri-state: truncated/partial/failed echo means
           absence from the set is UNKNOWN, not unstarred */
        auth.starredUnknown = !!(data.user && (auth.starredTruncated ||
          data.starred_partial || data.starred_ok === false));
        auth.followingUnknown = !!(data.user &&
          (data.following_truncated || data.following_ok === false));
        /* v186 following echo: local set alone went stale across
           devices/cache clears — server list overwrites when ok. */
        if (data.user && data.following_ok !== false && Array.isArray(data.following)) {
          /* v187 truncated echo (>500) must UNION, never replace:
             replacing erased everyone past 500 into "not following"
             and invited duplicate follow + follower-count drift. */
          if (!data.following_truncated) followingSet.clear();
          for (const l of data.following) followingSet.add(String(l).toLowerCase());
          persistPrefs();
        }
        /* v194 internal echo cap (1000) is NOT user-facing: no toast.
           维护者: 内部阈值/里程碑不得原样展示、为什么要提示. The flag
           stays for state logic; tapping star is idempotent. */
        auth.state = "ready"; authFailAt = 0;
        flightOk = true;
        auth.verdict = { seq: ++authVerdictSeq, ok: true, login: auth.user?.login || null };
        auth.verdictSeq = authVerdictSeq;
        /* v252 signed-in identity paints now; starred/following
           echo revalidates behind without blocking any action */
        if (!echo && auth.user)
          setTimeout(() => loadAuth(true, true).catch(() => {}), 60);
        break;
      } catch { /* retry with backoff */ }
    }
    if (epoch !== authEpoch) return auth; /* v190 */
    if (!flightOk) { /* #28 failed flight: explicit non-verdict,
         even when a previous ready session stays painted */
      auth.verdict = { seq: ++authVerdictSeq, ok: false, login: null };
      auth.verdictSeq = authVerdictSeq; }
    if (auth.state !== "ready") { authFailAt = Date.now();
      /* v210 keep hint user painted; background retry on online/visible */
      setTimeout(() => { if (auth.state !== "ready") loadAuth(true).catch(() => {}); }, 15000); }
    repaintAuthControls(); /* v190 echo repaints follow too */
    return auth;
  })();
  const p = authPromise;
  try { return await p; } finally { if (authPromise === p) authPromise = null; }
}
/* Gate for every personal action: resolve unknown first, then decide. */
async function ensureAuth() {
  if (auth.state !== "ready") await loadAuth();
  return auth;
}
function renderAuthBtn() {
  const btn = $("#authBtn");
  if (auth.user) {
    btn.removeAttribute("aria-busy"); /* v180 */
    btn.innerHTML = avatarHTML(auth.user.login, auth.user.avatar, "avatar-auth") + `<span class="auth-name">${esc(auth.user.login)}</span>`;
    btn.setAttribute("aria-label", T.loggedInAs(auth.user.login));
  } else if (auth.state !== "ready") {
    /* v391 main login button always visible and tappable:
       unknown state still shows 登录, tapping opens the login
       sheet immediately instead of a blank pending circle */
    btn.innerHTML = ICONS.person + `<span class="auth-name">${T.login}</span>`;
    btn.setAttribute("aria-label", T.login);
    btn.removeAttribute("aria-busy");
  } else {
    btn.removeAttribute("aria-busy");
    /* v264 logged-out avatar is the person glyph in the same 44px
       circle (was 登录/Sign in text: cramped zh, 65px pill en that
       squeezed the AI partition out). Sign-in is the me menu's
       first row. */
    btn.innerHTML = ICONS.person + `<span class="auth-name">${T.login}</span>`; /* name shows on desktop pill only */
    btn.setAttribute("aria-label", T.login + " · " + T.menu);
  }
  /* v264 auth verdict changes the actions width; refit the channel
     strip or its snapped width goes stale and half-cuts a chip */
  requestAnimationFrame(() => { fitChannels(); moveChipIndicator($("#channels"), false); });
}
/* Token revoked/expired server-side: drop stale login state and offer */
function sessionExpired(it, type, quiet) {
  auth.user = null; auth.starred = new Set(); auth.state = "ready";
  window.__channelCache?.dirty(CHANNEL_IDS, "auth"); /* v433 */
  window.__channelCache?.invalidate("following", "auth"); /* v433 */
  try { localStorage.removeItem("gg-auth-hint"); } catch {}
  authEpoch++; followingSet.clear(); persistPrefs(); /* v187 no cross-account residue */
  if (profileCtx?.data) { profileCtx.data.is_following = false;
    profileCtx.data.is_self = false; profileCtx.fetchedAt = 0; }
  repaintAuthControls(); /* v190 */
  if (!quiet) toast(T.authReason.state);
  /* v287 A25: quiet following expiry paints the empty state with a
     sign-in button instead of auto-opening the login sheet. */
  if (quiet && type === "following") { savePending("following"); return; }
  if (it) { savePending(type || "star", it); openLoginSheet(it, type || "star"); }
  else { savePending(type || "home"); openLoginSheet(null, type || "home"); }
}
function isStarred(full) {
  return !!auth.user && auth.starred.has(full); /* logged-out never shows starred */
}
/* v200 tri-state: true / false / null(unknown echo). Unknown
   toggles single-check first; unresolved = idempotent write with
   ZERO count delta, never a guessed increment. */
function starState(full) {
  if (auth.starred.has(full)) return true;
  /* v204 startup: echo not arrived yet = unknown, not unstarred */
  if (auth.state !== "ready") return null;
  if (!auth.user) return false;
  return auth.starredUnknown ? null : false;
}
function followState(login) {
  const key = String(login).toLowerCase();
  if (followingSet.has(key)) return true;
  if (profileCtx?.login?.toLowerCase() === key &&
      profileCtx?.data?.is_following === true) return true;
  if (profileCtx?.login?.toLowerCase() === key &&
      profileCtx?.data?.is_following === false &&
      !profileCtx?.data?.follow_unknown) return false;
  if (auth.state !== "ready") return null; /* v204 startup unknown */
  return auth.followingUnknown ? null : false;
}

/* pending action across GitHub login ---------- */
const PENDING_TTL = 30 * 60 * 1000;
/* v114 pending-intent registry (one system): every login-gated */
const PENDING_INTENTS = {
  star: { valid: (p) => !!p.full_name },
  fork: { valid: (p) => !!p.full_name },
  follow: { valid: (p) => !!p.login },
  following: { valid: () => true },
  me: { valid: () => true },
  ...(LEGACY_NATIVE_FEATURES ? { comment: { valid: (p) => !!p.full_name } } : {}),
  ...(LEGACY_NATIVE_FEATURES ? { notifications: { valid: () => true } } : {}),
  stars: { valid: () => true },
  settings: { valid: () => true },
  home: { valid: () => true },
};
const PENDING_RESUME = {}; // type -> async (pending, ctx) => void
function savePending(type, it, guestDraft = false) {
  if (!PENDING_INTENTS[type]) return;
  if (type === "star" || type === "fork" || type === "comment") {
    const cards = [...feedEl.querySelectorAll(".card[data-full]")];
    const index = Math.max(0, cards.findIndex((c) => c.dataset.full === it.full_name));
    store.set("pendingAction", {
      type, full_name: it.full_name, channel, index,
      ...(type === "comment" && guestDraft ? { guestDraft: true } : {}),
      item: { full_name: it.full_name, kind: it.kind, source: it.source, name: it.name, owner: it.owner, avatar: it.avatar,
        description: it.description, hook: it.hook, media: it.media, stars: it.stars,
        forks: it.forks, language: it.language, topics: it.topics, license: it.license,
        pushed_at: it.pushed_at, url: it.url },
      ts: Date.now(),
    });
  } else if (type === "follow") {
    store.set("pendingAction", { type, login: it?.login || it?.owner, ts: Date.now() });
  } else {
    store.set("pendingAction", { type, ts: Date.now() });
  }
}
function readPending() {
  const p = store.get("pendingAction", null);
  if (!p || Date.now() - (p.ts || 0) > PENDING_TTL) return null;
  const intent = PENDING_INTENTS[p.type];
  if (!intent || !intent.valid(p)) return null;
  return p;
}
function clearPending() {
  try { localStorage.removeItem("gitgit:pendingAction"); } catch { /* noop */ }
}
/* #28 held pending: once an intent waits behind retry/confirm, its
   persisted form loses auto-execute eligibility. A refresh or a
   second page must surface the same confirm, never replay it. */
const pendingIntentKey = (p) => p ?
  [p.type, p.full_name || "", p.login || "", p.ts || ""].join("|") : "";
/* Ownership: a page may only clear/consume the intent it owns.
   A newer intent saved by another page is never overwritten or
   deleted by this page's late cancel/leave/consume paths. */
function clearPendingIfOwner(p) {
  if (!p) return false;
  const current = store.get("pendingAction", null);
  if (current && pendingIntentKey(current) === pendingIntentKey(p)) {
    clearPending();
    return true;
  }
  return !current && !!p.heldInMemoryOnly; /* nothing stored to clear */
}
function holdPending(p, hintLogin) {
  if (!p) return p;
  const held = { ...p, held: true, holdHint: p.holdHint || hintLogin || null };
  const current = store.get("pendingAction", null);
  if (!current && p.heldInMemoryOnly) return held; /* already claimed */
  if (!current || pendingIntentKey(current) !== pendingIntentKey(p))
    return { ...held, superseded: true }; /* cancelled/replaced elsewhere */
  if (store.set("pendingAction", held)) return held;
  /* Persisting held failed (e.g. quota): the old auto-execute
     record must not survive for a refresh to replay. Remove it
     while it is still this intent; the prompt then lives in
     memory only. If removal cannot be verified, stop recovery
     for this intent instead of risking an unconfirmed replay. */
  clearPending();
  const after = store.get("pendingAction", null);
  if (!after || pendingIntentKey(after) !== pendingIntentKey(p))
    return { ...held, heldInMemoryOnly: true };
  return { ...held, heldUnsafe: true };
}
/* #28: a persisted write intent never authorizes a write by
   itself. Ordinary startup and an unverifiable login return
   (the ?auth=ok marker is forgeable, not bound to this intent)
   only restore the card and ask; execution needs the explicit
   confirm click plus a fresh identity verdict for that account. */
const pendingIsWrite = (p) => p?.type === "star" || p?.type === "follow";
const pendingNeedsConfirm = (p, gated) =>
  !!(gated && (p?.held || pendingIsWrite(p)));
/* Consume only the owned intent and verify the record is gone:
   a paused/superseded/unremovable record must not execute. */
function consumePending(p) {
  if (!p) return false;
  const current = store.get("pendingAction", null);
  if (current && pendingIntentKey(current) === pendingIntentKey(p)) {
    clearPending();
    const after = store.get("pendingAction", null);
    return !after || pendingIntentKey(after) !== pendingIntentKey(p);
  }
  return !current && !!p.heldInMemoryOnly;
}
/* #28 retry/confirm decision, pure so behaviour tests can run it:
   only a fresh ok verdict from this click's own identity request
   may execute, and only for the account the prompt named. */
function authRetryDecision(o) {
  if (!o.fresh) return "hold";
  if (!o.meLogin) return "signed-out";
  if (o.verdictLogin &&
      o.verdictLogin.toLowerCase() !== o.meLogin.toLowerCase()) return "hold";
  if (o.expectedAccount)
    return o.expectedAccount.toLowerCase() === o.meLogin.toLowerCase() ?
      "execute" : "reconfirm";
  /* First identity reveal for a write never executes: the user
     has not yet seen which account would act, or on what. Show
     account + action + target and wait for the explicit confirm,
     even when a cached hint happens to match. */
  if (o.writeType) return "reconfirm";
  return "execute";
}

/* Empty state component: icon + human line + optional action. */
function emptyState(icon, text, actionLabel = "", actionId = "") {
  return `<div class="empty-state" data-state="empty"><span class="empty-ic">${icon}</span>
    <p>${esc(text)}</p>
    ${actionLabel ? `<button class="btn empty-action" id="${actionId}">${esc(actionLabel)}</button>` : ""}</div>`;
}
/* v125 state system: loading / empty / error are three distinct */
/* v287 A25: signed-out Following is an empty state with a sign-in
   button (star-list precedent), never a bare login sheet over an
   empty feed. Both paths (known signed-out, server 401) share this. */
function followingLoginEmpty() {
  clearSkeletons();
  clearFeedCards();
  feedEl.innerHTML = emptyState(ICONS.people, T.followingLogin) +
    `<button class="btn primary library-more" id="followingLogin">${T.login}</button>`;
  $("#followingLogin")?.addEventListener("click", () => {
    savePending("following"); openLoginSheet(null, "following");
  });
}
function loadingState(text) {
  /* v296 loading B fixed site-wide: serif brand breathing + thin arc */
  return `<div class="page-msg state-loading load-b" data-state="loading" role="status"><span class="load-b-brand" aria-hidden="true">gitgit</span><span class="load-b-hint">${esc(text || T.loadingShort)}</span><span class="load-b-arc" aria-hidden="true"></span></div>`;
}
function errorState(text, retryId) {
  return `<div class="empty-state state-error" data-state="error" role="alert"><span class="empty-ic">${ICONS.info || ""}</span>
    <p>${esc(text)}</p>
    ${retryId ? `<button class="btn empty-action" id="${retryId}">${esc(T.retry)}</button>` : ""}</div>`;
}
/* v125 PageShell: every secondary page (profile/settings/search/ */
function pageShell({ title, backId, actions = "", body = "", wrap = true }) {
  const head = `<div class="profile-topbar page-shell-head">
      ${backId ? `<button class="icon-btn" id="${backId}" aria-label="${T.back}">${ICONS.back}</button>` : `<span class="page-spacer" aria-hidden="true"></span>`}
      <span class="profile-top-name page-shell-title">${esc(title)}</span>
      <span class="profile-top-actions">${actions || `<span class="page-spacer" aria-hidden="true"></span>`}</span>
    </div>`;
  return wrap ? `<div class="settings-wrap page-shell">${head}${body}</div>` : head + body;
}

/* toast / sheet ---------- */
// one transient surface controller for general actions and feed receipts.
// The generation fences both the entrance frame and the two exit timers.
let refreshNoticeTimer = null, noticeExit = null, noticeEpoch = 0, noticeActive = null;
function dismissNotice(el = noticeActive) {
  if (!el || el !== noticeActive) return;
  noticeEpoch++;
  clearTimeout(refreshNoticeTimer); clearTimeout(noticeExit);
  el.classList.remove("show"); el.hidden = true;
  noticeActive = null;
}
function presentNotice(el, label, msg, duration) {
  if (!el || !label || !msg) return;
  const same = noticeActive === el && label.textContent === msg;
  if (noticeActive !== el) dismissNotice();
  clearTimeout(refreshNoticeTimer); clearTimeout(noticeExit);
  const epoch = ++noticeEpoch;
  noticeActive = el;
  if (!same) label.textContent = msg;
  el.hidden = false;
  requestAnimationFrame(() => {
    if (epoch === noticeEpoch) el.classList.add("show");
  });
  refreshNoticeTimer = setTimeout(() => {
    if (epoch !== noticeEpoch) return;
    el.classList.remove("show");
    noticeExit = setTimeout(() => {
      if (epoch === noticeEpoch) dismissNotice(el);
    }, reducedMotion ? 0 : 300);
  }, duration);
}
function toast(msg) {
  const el = $("#toast");
  msg = String(msg);
  /* v410 #101: short receipts stay a centred capsule; long/actionable
     copy (legacy grant) gets the compact card, never a full-width
     pill. Repeat triggers reuse the node via presentNotice dedupe. */
  el.classList.toggle("toast-short", msg.length <= 24);
  presentNotice(el, el, msg, Math.min(10000, Math.max(2600, msg.length * 160)));
}
/* v114 gesture arbitration (one system) ---------- */
const GestureArbiter = {
  owner: null, pointerId: null, claimedAt: 0, /* v185 watchdog */
  rank: { sheet: 5, carousel: 4, channel: 3, ptr: 2, feed: 1 },
  claim(name, id) {
    /* v185: a claim whose touchend landed on a detached node (feed
       reset mid-touch) must not leak forever and kill every later
       sheet/channel/ptr gesture. Stale claims expire. */
    if (this.owner && Date.now() - this.claimedAt > 4000) this.release(this.owner);
    /* v391 no preemption: rank decides who may claim a FREE
       arbiter (via steal from tentative ptr), never who may
       seize a live gesture. Carousel (4) used to steal from
       channel (3) mid-swipe on the same pointer, so image
       scroll and whole-page translation ran together. */
    if (this.owner && this.owner !== name) return false;
    if (this.owner && this.pointerId !== id) return false;
    this.owner = name; this.pointerId = id; this.claimedAt = Date.now(); return true;
  },
  release(name, id) {
    if (this.owner === name && (id === undefined || this.pointerId === id)) {
      this.owner = null; this.pointerId = null;
      /* v391 a load deferred behind this gesture may run now */
      window.__flushDeferredLoad?.();
    }
  },
  heldBy(name) { return this.owner === name; },
  /* horizontal lock steals from a not-yet-committed ptr claim */
  steal(name, id) {
    /* v387 PTR is tentative until vertical lock; a horizontal
       lock from the same physical touch (Pointer id, while PTR
       still listens on Touch for native overscroll) wins. */
    if (this.owner === "ptr" && (this.rank[name] || 0) > this.rank.ptr) {
      this.owner = name; this.pointerId = id;
      this.claimedAt = Date.now(); return true;
    }
    return this.claim(name, id);
  },
  /* direction lock: returns "x" | "y" | null (undecided) */
  lock(dx, dy) {
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) return "x";
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.2) return "y";
    return null;
  },
  velocity(samples) {
    if (!samples || samples.length < 2) return 0;
    const a = samples[0], b = samples[samples.length - 1];
    /* v179: held-still release is not a fling — stale velocity decays */
    if (performance.now() - b.t > 80) return 0;
    return (b.y - a.y) / Math.max(1, b.t - a.t) * 1000;
  },
  /* v387 least-squares x velocity (px/s): endpoint-only velocity
     twitches on coalesced-event jitter at release. */
  velocityX(samples) {
    if (!samples || samples.length < 2) return 0;
    const last = samples[samples.length - 1];
    if (performance.now() - last.t > 80) return 0;
    let mt = 0, mx = 0;
    for (const q of samples) { mt += q.t; mx += q.x; }
    mt /= samples.length; mx /= samples.length;
    let num = 0, den = 0;
    for (const q of samples) { num += (q.t - mt) * (q.x - mx); den += (q.t - mt) ** 2; }
    return den ? num / den * 1000 : 0;
  },
};
window.__gesture = GestureArbiter;
const sheetEl = $("#sheet");
const backdropEl = $("#sheetBackdrop");
const sheetBodyEl = $("#sheetBody");
/* Apple sheet: sticky handle head, independent content scroll, 1:1 drag */
let sheetY = 0, sheetAnim = 0, sheetOpen = false, sheetFull = false;
let topicGen = 0; /* v179 topic-feed generation token */
let sheetState = "closed";
/* v183 sheet identity + auth-intent generations (one system):
   sheetGen increments on EVERY open/replace/pop/final-close, so an
   async completion captured against sheet A can never paint into
   sheet B (or a reopened A). authIntentGen increments on every
   navigation/sheet change and on each new gated intent, so a slow
   ensureAuth() resolution cannot hijack wherever the user went
   meanwhile. currentView/feedMode/channel are declared later;
   these helpers only run after boot, so the references are live. */
let sheetGen = 0;
let authIntentGen = 0;
let currentView = "home"; /* v183 declared early: visibility/motion
   listeners below can fire before the views section evaluates */
function bumpAuthIntent() { authIntentGen++; }
function captureAuthIntent() {
  return { id: ++authIntentGen, view: currentView, feedMode,
    channel, sheetGen, sheetOpen };
}
function authIntentCurrent(c) {
  return !!c && c.id === authIntentGen && c.view === currentView &&
    c.feedMode === feedMode && c.channel === channel &&
    c.sheetGen === sheetGen && c.sheetOpen === sheetOpen;
}
/* Card-bound intents (star/fork/comment) also die when the user
   swipes away from that card while auth resolves — unless a sheet
   (detail/comments) is the surface they tapped from. */
function authIntentCardCurrent(it) {
  if (sheetOpen || currentView !== "home") return true;
  const card = feedEl.querySelector(
    `.card[data-full="${CSS.escape(it.full_name)}"]`);
  return !!card && card.classList.contains("settled");
}
/* v183 unified video pause: one path for sheet open/close, view
   switches and tab hiding. Only muted autoplay surfaces (settled
   carousel slide, detail gallery) ever auto-resume; user-controlled
   README videos are paused on the way out and never restarted. */
function pauseVideosIn(root) {
  root?.querySelectorAll?.("video").forEach((v) => { if (!v.paused) v.pause(); });
}
function pauseAllVideos() { pauseVideosIn(document); }
function pauseVideosOutside(root) {
  document.querySelectorAll("video").forEach((v) => {
    if ((!root || !root.contains(v)) && !v.paused) v.pause();
  });
}
function resumeSettledVideo() {
  if (document.hidden || reducedMotion || sheetOpen || currentView !== "home") return;
  const card = feedEl.querySelector(".card.settled");
  const track = card?.querySelector(".carousel");
  if (!track) return;
  const idx = Math.min(track.children.length - 1,
    Math.max(0, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
  [...track.children].forEach((slide, i) => {
    const v = slide.querySelector("video");
    if (!v) return;
    if (i === idx) v.play().catch(() => {}); else if (!v.paused) v.pause();
  });
}
function resumeGalleryVideos() {
  if (document.hidden || reducedMotion || !sheetOpen) return;
  /* v257 only the first visible gallery video plays (was all) */
  const vids = [...sheetBodyEl.querySelectorAll(".gallery video[data-autoplay-video]")];
  const first = vids.find((v) => {
    const r = v.getBoundingClientRect();
    return r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
  }) || vids[0];
  vids.forEach((v) => { if (v === first) v.play().catch(() => {}); else if (!v.paused) v.pause(); });
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseAllVideos();
  else if (sheetOpen) resumeGalleryVideos();
  else resumeSettledVideo();
});
reducedMotionMq.addEventListener?.("change", (e) => {
  reducedMotion = e.matches;
  if (reducedMotion) {
    pauseAllVideos();
    document.querySelectorAll(".card-inner").forEach((el) => { el.style.transform = ""; });
  } else resumeSettledVideo();
});
/* v183 inert system: non-settled feed cards are inert (keyboard /
   AT / pointer cannot land on an off-screen card), and while a
   sheet is open every background landmark is inert (the backdrop
   stays live so tap-outside still closes). */
const SHEET_BACKGROUND_SEL = "#topbar,#detailRail,#deskNav," +
  "#feed,#profile,#discover,#settings,#search,#library,#notifications,.skip-link";
function syncSheetInert() {
  document.querySelectorAll(SHEET_BACKGROUND_SEL)
    /* audit P1: an exiting view stays inert until it hides */
    .forEach((el) => { el.inert = sheetOpen || el.classList.contains("view-exit"); });
}
function syncCardInert() {
  feedEl.querySelectorAll(".card[data-full]").forEach((c) => {
    c.inert = sheetOpen || currentView !== "home" ||
      !c.classList.contains("settled");
  });
  /* inerting the focused card would drop focus to <body> and reset
     Tab order; park it on the feed instead (sheet takes focus
     itself when open, so only do this on the plain feed). */
  if (!sheetOpen && currentView === "home" &&
      feedEl.contains(document.activeElement) &&
      document.activeElement !== feedEl &&
      document.activeElement.closest(".card")?.inert)
    feedEl.focus({ preventScroll: true });
}
/* v296 perf: sheetHeight() read offsetHeight (forced layout) and
   applySheetY wrote --sheet-p on <body> EVERY spring frame —
   profiled as the top JS cost during swipe (whole-document style
   invalidation per frame). Cache height per open/resize, quantize
   p to 1% steps, write the var only when it actually changes. */
let sheetHCache = 0;
addEventListener("resize", () => { sheetHCache = 0; }, { passive: true });
function sheetHeight() {
  if (!sheetHCache) sheetHCache = sheetEl.offsetHeight || innerHeight * 0.6;
  return sheetHCache;
}
function applySheetY(y) {
  sheetY = y;
  const p = Math.round(Math.min(1, Math.max(0,
    1 - y / Math.max(1, sheetHeight()))) * 100) / 100;
  sheetEl.style.transform = `translateY(${Math.round(y * 10) / 10}px)`;
  if (applySheetY._p !== p) {
    applySheetY._p = p;
    backdropEl.style.opacity = String(p);
    document.body.style.setProperty("--sheet-p", String(p));
  }
}
function springSheetTo(target, velocity, springName, onDone) {
  const token = ++sheetAnim;
  sheetState = target === 0 ? "opening" : "closing";
  if (reducedMotion) { applySheetY(target);
    sheetState = target === 0 ? "open" : "closed"; onDone?.(); return; }
  const step = springStepper(springName, sheetY, target, velocity || 0); /* v306 */
  let last = performance.now();
  function frame(now) {
    if (token !== sheetAnim) return;
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    const { x: rawX, v } = step(dt);
    /* rubber-band past rest is display-only in both paths now
       (JS integrator state is no longer mutated by it) */
    const x = target === 0 && rawX < 0 ? rawX * 0.35 : rawX;
    applySheetY(x);
    if ((Math.abs(x - target) > 1.5 || Math.abs(v) > 30) && now - springSheetTo._t0 < 2500) requestAnimationFrame(frame);
    else { applySheetY(target);
      sheetState = target === 0 ? "open" : "closed"; onDone?.(); }
  }
  springSheetTo._t0 = performance.now(); requestAnimationFrame(frame);
}
let sheetMode = "";
let sheetScrollGen = 0; /* v180 keepScroll restore invalidates queued reset */
/* v168 sheet history: opening the first sheet pushes a same-URL
   marker entry so the browser Back button closes the sheet (one
   stack level per press) instead of navigating the view underneath
   it or leaving the site. Programmatic close only history.back()s
   when the current entry IS the marker — if the user navigated
   views while the sheet was open, backing up would land on the
   pre-sheet URL under the new view. */
let sheetHist = false, sheetHistSuppress = false, sheetHistUrl = "";
/* v287 A07 return-to-source: every in-app route entry carries its
   depth (history.state.ggDepth). Page back buttons go history.back()
   when depth>0 (the source page, with its scroll, is still there);
   a deep link landed directly (depth 0) replaces to home instead of
   pushing, so Back never ping-pongs home<->page. Sheet markers carry
   the same depth: closing a sheet never changes route depth. */
let routeDepth = Number(history.state?.ggDepth) || 0;
/* v305 sheet-marker navigation race (流千川/风: 历史页返回失效):
   closeSheet() used to history.back() the marker immediately, then
   the menu handler synchronously (or after one await) pushState'd
   the destination. The queued traversal landed AFTER the push,
   restoring the source URL under the destination view; the next
   Back then exited the app / did nothing in the shell. Marker
   removal is now a state machine: deferred one microtask so a
   same-tick navigation consumes the marker entry as the
   destination (replaceState, depth+1); a navigation arriving
   while the traversal is in flight is queued and applied on the
   suppressed popstate. No route push ever races a traversal. */
let sheetMarkerPendingClose = false;
let sheetMarkerTraversing = false;
let queuedRouteAfterSheet = null; /* {path, replace} */
let sheetBackRequested = false;
function flushSheetMarkerClose() {
  if (!sheetMarkerPendingClose) return;
  sheetMarkerPendingClose = false;
  if (sheetOpen || !history.state?.ggSheet) return;
  sheetMarkerTraversing = true;
  sheetHistSuppress = true;
  history.back();
}
function consumeSheetMarkerForRoute(path, replace = false) {
  if (sheetMarkerPendingClose && history.state?.ggSheet) {
    sheetMarkerPendingClose = false;
    routeDepth = (Number(history.state.ggDepth) || 0) + 1;
    history.replaceState({ ggDepth: routeDepth }, "", path);
    return true;
  }
  if (sheetMarkerTraversing) {
    queuedRouteAfterSheet = { path, replace };
    return true;
  }
  return false;
}
/* v125 sheet return stack: opening a sheet over another pushes the */
const sheetStack = [];
/* v178 poster blob URLs: live while any sheet (incl. return-stack
   copies of its HTML) can still show them; revoked en masse when
   the sheet finally closes. The old code never revoked — every
   preview pinned a 1080x1440 PNG until page unload. */
const posterUrls = new Set();
let sheetReopen = null, sheetRestoring = false;
window.__sheetStack = sheetStack;
/* v139 sheet focus management: modal takes focus, Tab stays inside, */
let sheetReturnFocus = null;
function sheetFocusable() {
  return [...sheetEl.querySelectorAll(
    'button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])'
  )].filter((el) => !el.hidden && el.getClientRects().length);
}
function focusSheet() {
  requestAnimationFrame(() => {
    if (!sheetOpen) return;
    const active = document.activeElement;
    if (active && sheetEl.contains(active) && active !== document.body) return;
    /* v218 focus the sheet container, not the close button:
       programmatic focus on close painted a blue ring on every
       sheet open; container has outline:none, Tab trap still
       cycles sheetFocusable() from here */
    const body = $("#sheetBody");
    body.tabIndex = -1;
    body.focus({ preventScroll: true });
  });
}
addEventListener("keydown", (e) => {
  if (e.key !== "Tab" || !sheetOpen) return;
  const items = sheetFocusable();
  if (!items.length) { e.preventDefault(); return; }
  const first = items[0], last = items[items.length - 1];
  if (!sheetEl.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
/* v170 dialog name follows the visible sheet heading; the return
   stack carries the previous name so popping back never announces
   the sheet that was just closed. */
/* v183 focus restore across innerHTML redraws (settings/profile/
   search/library): remember the focused control by id or its
   identifying data-* pair, refocus the same control after wiring.
   Only fires when focus was inside the redrawn root, so navigation
   into a page never steals focus. */
const FOCUS_KEYS = ["data-theme", "data-uilang", "data-trtarget",
  "data-rec", "data-unblock", "data-tab", "data-stab", "data-ltab", "data-f"];
function captureFocus(root) {
  const ae = document.activeElement;
  if (!ae || !root.contains(ae) || ae === document.body) return null;
  if (ae.id) return { sel: "#" + CSS.escape(ae.id) };
  for (const k of FOCUS_KEYS)
    if (ae.hasAttribute(k))
      return { sel: `[${k}="${CSS.escape(ae.getAttribute(k))}"]` };
  return null;
}
function restoreFocus(root, cap) {
  if (!cap) return;
  root.querySelector(cap.sel)?.focus({ preventScroll: true });
}
function syncSheetLabel(fallback = "") {
  const heading = sheetBodyEl.querySelector("h2, h3")?.textContent?.trim();
  sheetEl.setAttribute("aria-label", heading || fallback || T.detailLabel);
}
function setSheetFull(full) {
  if (sheetMode === "comments") full = false; /* comments: half sheet, never full */
  sheetFull = full;
  sheetEl.classList.toggle("full", full);
}
function resetVisibleSheet() {
  const gen = ++sheetScrollGen;
  sheetBodyEl.scrollTop = 0;
  requestAnimationFrame(() => {
    if (sheetOpen && gen === sheetScrollGen && sheetBodyEl.scrollTop !== 0)
      sheetBodyEl.scrollTop = 0;
  });
}
function sameProjectScroll(body, fullName, keep) {
  return !!(keep && fullName &&
    body.querySelector("[data-sheet-detail]")?.dataset.sheetDetail === fullName);
}
function openSheet(html, mode = "", reopen = null, opts = {}) {
  window.__cancelChannelPager?.();
  sheetGen++; bumpAuthIntent(); /* v183 new sheet identity */
  pauseVideosOutside(sheetEl); /* v183 feed/rail video stops under sheet */
  if (sheetOpen && sheetState !== "closing" && !sheetRestoring && !opts.replace) {
    sheetStack.push({ nodes: [...sheetBodyEl.childNodes], mode: sheetMode,
      full: sheetFull, scroll: sheetBodyEl.scrollTop, reopen: sheetReopen,
      label: sheetEl.getAttribute("aria-label") || "" });
  }
  sheetReopen = reopen;
  /* v54: every sheet opens at the first screen — reset before and */
  sheetMode = mode;
  sheetEl.classList.toggle("sheet-comments", mode === "comments");
  sheetEl.classList.toggle("sheet-detail", mode === "detail"); /* v210 detent */
  pauseVideosIn(sheetBodyEl); /* v183 outgoing gallery/README video */
  sheetBodyEl.innerHTML = html;
  if (typeof reducedMotion !== "undefined" && !reducedMotion && sheetBodyEl.classList) { /* v294 sheet content crossfade, no hard cut */
    sheetBodyEl.classList.remove("sheet-swap"); void sheetBodyEl.offsetWidth;
    sheetBodyEl.classList.add("sheet-swap");
  }
  /* v289 A13: a new sheet is not the notification sheet — clear
     the marker so a stale retry can never reuse this sheet. */
  delete sheetBodyEl.dataset.notifDetail;
  syncSheetLabel();
  if (sheetOpen) { if (!opts.keepFull) setSheetFull(false); resetVisibleSheet(); syncSheetInert(); syncCardInert(); focusSheet(); return sheetGen; } /* v185 enrich redraw keeps full */
  if (!sheetHist) {
    /* adopt a still-current marker (reopen during closing spring)
       instead of stacking one; a deferred marker removal is
       cancelled, an in-flight traversal re-arms the marker on
       landing (popstate), so Back always closes this sheet */
    sheetMarkerPendingClose = false;
    if (!history.state?.ggSheet && !sheetMarkerTraversing)
      history.pushState({ ggSheet: 1, ggDepth: routeDepth }, "", location.href);
    sheetHist = true;
    sheetHistUrl = location.href;
  }
  if (!sheetEl.contains(document.activeElement) &&
      document.activeElement && document.activeElement !== document.body)
    sheetReturnFocus = document.activeElement; /* v183 keep original during closing */
  const wasClosing = sheetState === "closing";
  sheetOpen = true;
  setSheetFull(false);
  backdropEl.hidden = false;
  backdropEl.style.pointerEvents = ""; /* v305 undo close-release */
  sheetEl.style.pointerEvents = "";
  sheetEl.hidden = false;
  document.body.classList.add("sheet-open");
  resetVisibleSheet();
  sheetHCache = 0; /* v296 new sheet content = new height */
  if (!wasClosing) applySheetY(sheetHeight()); /* closing: grab live Y */
  syncSheetInert(); syncCardInert(); /* v183 background inert */
  springSheetTo(0, 0, "smooth");
  focusSheet();
  return sheetGen;
}
function closeSheet(velocity = 0) {
  if (!sheetOpen) return;
  if (guideDismiss) { sheetEl.removeEventListener("click", guideDismiss); guideDismiss = null; }
  sheetGen++; bumpAuthIntent(); /* v183 close invalidates async writers */
  pauseVideosIn(sheetBodyEl); /* v183 detail gallery stops on close/pop */
  const prev = sheetStack.pop();
  if (prev) { /* pop back to previous sheet, stay open */
    sheetMode = prev.mode; sheetReopen = prev.reopen;
    sheetEl.classList.toggle("sheet-comments", prev.mode === "comments");
    sheetEl.classList.toggle("sheet-detail", prev.mode === "detail");
    sheetBodyEl.replaceChildren(...(prev.nodes || [])); /* v180 live nodes: listeners/drafts survive */
    syncSheetLabel(prev.label);
    setSheetFull(prev.full);
    sheetScrollGen++; sheetBodyEl.scrollTop = prev.scroll || 0;
    if (prev.reopen) { sheetRestoring = true; try { prev.reopen(); } finally { sheetRestoring = false; } }
    syncSheetLabel(prev.label);
    syncSheetInert(); syncCardInert();
    resumeGalleryVideos(); /* v183 restored detail gallery resumes */
    springSheetTo(0, 0, "smooth");
    focusSheet();
    return;
  }
  sheetOpen = false;
  /* v305 mainline: release the destination page NOW, not when the
     closing spring lands — until then the backdrop (z40) swallowed
     taps on the secondary page's back button and the background
     stayed inert, so a quick Back tap after entering 历史 did
     nothing. Visual close continues; hit-testing is already free. */
  backdropEl.style.pointerEvents = "none";
  sheetEl.style.pointerEvents = "none";
  syncSheetInert();
  syncCardInert();
  for (const u of posterUrls) URL.revokeObjectURL(u); /* v178 final close only */
  posterUrls.clear();
  if (sheetHist) {
    sheetHist = false;
    /* v305: defer marker removal one microtask — a same-tick
       navigation (menu -> 历史/发现/设置…) consumes the marker
       as its route entry instead of racing the traversal */
    if (history.state?.ggSheet && !sheetMarkerTraversing) {
      sheetMarkerPendingClose = true;
      queueMicrotask(flushSheetMarkerClose);
    }
  }
  springSheetTo(sheetHeight() + 24, Math.max(velocity, 0), "snappy", () => {
    sheetMode = ""; sheetEl.classList.remove("sheet-comments", "sheet-detail", "full"); sheetFull = false;
    sheetEl.hidden = true;
    sheetEl.style.transform = ""; sheetEl.style.willChange = "auto";
    sheetBodyEl.innerHTML = ""; /* v312 no stale sheet layer */
    backdropEl.hidden = true; backdropEl.style.opacity = "";
    document.body.classList.remove("sheet-open");
    document.body.style.setProperty("--sheet-p", "0");
    syncSheetInert(); syncCardInert(); /* v183 release background first */
    resumeSettledVideo();
    /* v191 return target may have been deleted with its card */
    if (sheetReturnFocus?.isConnected) sheetReturnFocus.focus({ preventScroll: true });
    else VIEW_ELS[currentView]?.focus({ preventScroll: true });
    sheetReturnFocus = null;
  });
}
backdropEl.addEventListener("click", () => closeSheet());
/* v180 single Escape handler below (two handlers closed two stack levels) */
$("#sheetClose").addEventListener("click", () => closeSheet());
/* Drag: head always; body only when scrolled to top and pulling down. */
(function wireSheetDrag() {
  let drag = null;
  const start = (e, fromHead) => {
    if (!sheetOpen || e.button > 0) return;
    /* audit P1: body drag must not claim (rank 5, highest) over
       buttons / inputs / galleries — the claim stole their taps,
       text selection and horizontal gallery scroll, and a pull
       starting on them dragged the sheet instead. Head still drags. */
    if (!fromHead && e.target.closest(
      "button,a,input,textarea,select,label,[contenteditable]," +
      "[role='button'],.gallery,.carousel,video")) return;
    if (!GestureArbiter.claim("sheet", e.pointerId)) return;
    drag = { id: e.pointerId, fromHead, startY: e.clientY, startClientY: e.clientY, baseY: sheetY,
      active: fromHead, samples: [{ y: e.clientY, t: performance.now() }] };
    if (fromHead) { sheetAnim++; sheetState = "dragging"; } /* v180 body touch must not strand opening spring */
  };
  const move = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.startY;
    if (!drag.active) {
      if (sheetBodyEl.scrollTop <= 0 && dy > 6) {
        drag.active = true; drag.startY = e.clientY; drag.baseY = sheetY;
        sheetAnim++; sheetState = "dragging";
      } else if (dy < -6) {
        GestureArbiter.release("sheet", drag.id); drag = null; return;
      }
      else return;
    }
    e.preventDefault();
    drag.samples.push({ y: e.clientY, t: performance.now() });
    if (drag.samples.length > 6) drag.samples.shift();
    const raw = drag.baseY + (e.clientY - drag.startY);
    applySheetY(raw < 0 ? raw * 0.32 : raw);
  };
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const wasActive = drag.active;
    const s = drag.samples;
    const dt = Math.max(1, s[s.length - 1].t - s[0].t);
    const velocity = wasActive ? GestureArbiter.velocity(s) : 0;
    const dy = s[s.length - 1].y - drag.startClientY;
    GestureArbiter.release("sheet", drag.id);
    drag = null;
    if (!wasActive) { if (sheetState === "opening") springSheetTo(0, 0, "smooth"); return; }
    if (!sheetFull && (dy < -60 || velocity < -550)) {
      setSheetFull(true); springSheetTo(0, velocity, "smooth"); return;
    }
    if (sheetFull && sheetY > 60 && velocity <= 900) {
      setSheetFull(false); springSheetTo(0, velocity, "smooth"); return;
    }
    if (sheetY > 120 || velocity > 700) closeSheet(velocity);
    else springSheetTo(0, velocity, "smooth");
  };
  $("#sheetHead").addEventListener("pointerdown", (e) => {
    if (e.target.closest("#sheetClose")) return;
    start(e, true);
  });
  sheetBodyEl.addEventListener("pointerdown", (e) => start(e, false));
  addEventListener("pointermove", move, { passive: false });
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
})();

/* hook shortening / freshness / who-for ---------- */
/* One clean sentence, no ellipsis truncation: strip the repo-name prefix, */
/* v174 entity system: ONE map, identical in app.js / enrich.js /
   news.js — typographic quotes/dashes, currency, symbols, Greek.
   Missing rsquo/ldquo etc. leaked raw "&rsquo;" into hooks/news. */
const ENT_MAP = { nbsp: " ", ensp: " ", emsp: " ", thinsp: " ", bull: "•", middot: "·",
  rarr: "→", larr: "←", hellip: "…", mdash: "—", ndash: "–", copy: "©", reg: "®",
  trade: "™", deg: "°", plusmn: "±", times: "×", divide: "÷", check: "✓", cross: "✗",
  star: "★", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", laquo: "«", raquo: "»",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", sbquo: "‚", bdquo: "„",
  prime: "′", dagger: "†", permil: "‰", lsaquo: "‹", rsaquo: "›", euro: "€",
  pound: "£", yen: "¥", cent: "¢", curren: "¤", sect: "§", para: "¶", micro: "µ",
  sup1: "¹", sup2: "²", sup3: "³", frac12: "½", frac14: "¼", frac34: "¾",
  iexcl: "¡", iquest: "¿", szlig: "ß", agrave: "à", aacute: "á", acirc: "â",
  atilde: "ã", auml: "ä", aring: "å", aelig: "æ", ccedil: "ç", egrave: "è",
  eacute: "é", ecirc: "ê", euml: "ë", igrave: "ì", iacute: "í", icirc: "î",
  iuml: "ï", ntilde: "ñ", ograve: "ò", oacute: "ó", ocirc: "ô", otilde: "õ",
  ouml: "ö", oslash: "ø", ugrave: "ù", uacute: "ú", ucirc: "û", uuml: "ü",
  yacute: "ý", yuml: "ÿ", alpha: "α", beta: "β", gamma: "γ", delta: "δ",
  epsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", iota: "ι", kappa: "κ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ",
  tau: "τ", upsilon: "υ", phi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  infin: "∞", ne: "≠", le: "≤", ge: "≥", approx: "≈", equiv: "≡", minus: "−",
  lowast: "∗", radic: "√", prop: "∝", part: "∂", int: "∫", sum: "∑", prod: "∏",
  tab: "\t", newline: "\n" };
const safeCodePoint = (n) =>
  Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
function decodeEnt(t) {
  let s = String(t || "");
  for (let i = 0; i < 3; i++) { // double-encoded (&amp;nbsp;) too
    const next = s.replace(/&#x([0-9a-f]+);/gi, (_, h) => safeCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => safeCodePoint(+d))
      .replace(/&([a-z]+);/gi, (m, n) => ENT_MAP[n.toLowerCase()] ?? m);
    if (next === s) break;
    s = next;
  }
  return s;
}
/* v250 sponsor ad copy filtered site-wide: hook/card/detail/
   poster/digest/full README — never a selling point of a project */
const SPONSOR_RE = /(sponsors?|sponsorship|donat(e|ion)|backers?|buy me a coffee|buymeacoffee|open ?collective|patreon|ko-?fi|赞助|捐赠|捐款|打赏|请(我|作者)喝(杯)?咖啡|支持(本项目|这个项目|作者|开发)|为爱发电|爱发电)/i;
function shortHook(it) {
  const brag = /(trending|🏆|🥇|#1\b|number one|claimed the|on (january|february|march|april|may|june|july|august|september|october|november|december) \d)/i;
  const clean = (raw) => {
    let t = String(raw || "").trim();
    t = decodeEnt(t);
    /* v228 GitHub alert markers ([!TIP] etc.) are markdown chrome,
       never hook/summary copy (Android real-device screenshot) */
    t = t.replace(/\\?\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/gi, " ");
    t = t.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").replace(/\s+/g, " ").trim();
    /* path/attachment fragments never read as a hook (维护者定版) */
    t = t.replace(/!?\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/(^|\s)(\.{0,2}\/[\w.@-]+)+\/?/g, " ")
      .replace(/(^|\s)[\w.@-]+\.(png|jpe?g|gif|webp|svg|mp4|mov|pdf|zip|tar|gz|md|json|ya?ml|toml|txt)\b/gi, " ")
      .replace(/\s+/g, " ").replace(/^[\s\-–—·|/]+|[\s\-–—·|/]+$/g, "").trim();
    if (/^[\w.@/-]+$/.test(t)) t = "";
    if (SPONSOR_RE.test(t)) t = ""; /* v250 sponsor hook never paints */
    /* v239 hook never changelog fragment */
    if (/^(v?\d+\.\d+(\.\d+)?\b|what'?s new|changelog|release notes?|更新日志|版本更新|新增|修复了|fixed\b|added\b|changed\b|removed\b|deprecated\b)/i.test(t)) t = "";
    const prefix = new RegExp("^" + String(it.name || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*[:：-]\\s*", "i");
    t = t.replace(prefix, "");
    if (t.includes("…")) t = t.split("…")[0].trim();
    return t;
  };
  /* Smart hook mined from README wins over raw description. */
  let s = clean(it.hook);
  if (!s || s.length < 20 || brag.test(s)) s = clean(it.description);
  if (!s || brag.test(s)) s = clean(it.hook) || clean(it.description) || it.full_name;
  s = s.replace(/^on [a-z]+ \d{1,2}(st|nd|rd|th)?,? \d{4},?\s*/i, "");
  const sentences = s.match(/[^.!?。！？]+[.!?。！？]/g) || [];
  if (sentences.length && sentences[0].trim().length >= 24) s = sentences[0].trim();
  else if (sentences.length > 1 && (sentences[0] + sentences[1]).trim().length <= 64) s = (sentences[0] + sentences[1]).trim();
  s = s.trim();
  if (s.length > 64) {
    const cut = Math.max(s.lastIndexOf(",", 64), s.lastIndexOf(";", 64),
      s.lastIndexOf(" — ", 64), s.lastIndexOf(" - ", 64), s.lastIndexOf(":", 64));
    s = (cut >= 30 ? s.slice(0, cut) : s.slice(0, s.lastIndexOf(" ", 64))).trim();
    const dangling = /\s+(across|following|into|with|without|for|to|of|the|a|an|and|or|that|your|you|its|their|on|in|by|from|as|at|self-hosted|pretraining|meets)$/i;
  s = s.replace(/\s*\([^)]{0,4}$/, "").trim();
    while (dangling.test(s)) s = s.replace(dangling, "").trim();
    s = s.replace(/[,;:]+$/, "").trim();
    if (!/[.!?。！？]$/.test(s)) s += "…";
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function freshness(it) {
  if (!it.pushed_at) return "";
  const d = Math.floor((Date.now() - Date.parse(it.pushed_at)) / 86400000);
  if (d <= 0) return T.evPushedToday;
  if (d === 1) return T.evPushedYday;
  if (d <= 30) return T.evPushedDays(d);
  return "";
}
function whoFor(it) {
  const tags = [];
  const topics = new Set((it.topics || []).map((t) => t.toLowerCase()));
  const has = (...xs) => xs.some((x) => topics.has(x));
  if (LANG === "zh") {
    if (has("llm", "ai-agent", "ai-agents", "machine-learning", "ai", "mcp")) tags.push("AI 应用开发");
    if (has("self-hosted", "selfhosted")) tags.push("想自己部署的人");
    if (has("cli", "terminal", "command-line")) tags.push("命令行爱好者");
    if (has("developer-tools", "devtools")) tags.push("开发者工具");
    /* v198 evidence only: no fabricated audience, no language dup */
  } else {
    if (has("llm", "ai-agent", "ai-agents", "machine-learning", "ai", "mcp")) tags.push("AI builders");
    if (has("self-hosted", "selfhosted")) tags.push("Self-hosters");
    if (has("cli", "terminal", "command-line")) tags.push("CLI lovers");
    if (has("developer-tools", "devtools")) tags.push("Developer tools");
    /* v198 evidence only */
  }
  return tags.slice(0, 3);
}

/* icons: one system (v16) ---------- */
const _ic = (body, filled = false) =>
  `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false" ${filled
    ? 'fill="currentColor"'
    : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'}>${body}</svg>`;
/* GitHub Octicons 16 (MIT, primer/octicons) official paths only. */
const _oct = (d) => `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="currentColor"><path d="${d}"/></svg>`;
const ICONS = {
  star: _oct("M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"),
  starOutline: _oct("M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Zm0 2.445L6.615 5.5a.75.75 0 0 1-.564.41l-3.097.45 2.24 2.184a.75.75 0 0 1 .216.664l-.528 3.084 2.769-1.456a.75.75 0 0 1 .698 0l2.77 1.456-.53-3.084a.75.75 0 0 1 .216-.664l2.24-2.183-3.096-.45a.75.75 0 0 1-.564-.41L8 2.694Z"),
  fork: _oct("M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.878a2.25 2.25 0 1 1 1.5 0v.878a2.25 2.25 0 0 1-2.25 2.25h-1.5v2.128a2.251 2.251 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.878a2.25 2.25 0 1 1 1.5 0ZM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z"),
  share: _oct("M15 3a3 3 0 0 1-5.175 2.066l-3.92 2.179a2.994 2.994 0 0 1 0 1.51l3.92 2.179a3 3 0 1 1-.73 1.31l-3.92-2.178a3 3 0 1 1 0-4.133l3.92-2.178A3 3 0 1 1 15 3Zm-1.5 10a1.5 1.5 0 1 0-3.001.001A1.5 1.5 0 0 0 13.5 13Zm-9-5a1.5 1.5 0 1 0-3.001.001A1.5 1.5 0 0 0 4.5 8Zm9-5a1.5 1.5 0 1 0-3.001.001A1.5 1.5 0 0 0 13.5 3Z"),
  code: _oct("m11.28 3.22 4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734L13.94 8l-3.72-3.72a.749.749 0 0 1 .326-1.275.749.749 0 0 1 .734.215Zm-6.56 0a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042L2.06 8l3.72 3.72a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L.47 8.53a.75.75 0 0 1 0-1.06Z"),
  github: _oct("M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"),
  search: _oct("M10.68 11.74a6 6 0 0 1-7.922-8.982 6 6 0 0 1 8.982 7.922l3.04 3.04a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215ZM11.5 7a4.499 4.499 0 1 0-8.997 0A4.499 4.499 0 0 0 11.5 7Z"),
  bell: _oct("M8 16a2 2 0 0 0 1.985-1.75c.017-.137-.097-.25-.235-.25h-3.5c-.138 0-.252.113-.235.25A2 2 0 0 0 8 16ZM3 5a5 5 0 0 1 10 0v2.947c0 .05.015.098.042.139l1.703 2.555A1.519 1.519 0 0 1 13.482 13H2.518a1.516 1.516 0 0 1-1.263-2.36l1.703-2.554A.255.255 0 0 0 3 7.947Zm5-3.5A3.5 3.5 0 0 0 4.5 5v2.947c0 .346-.102.683-.294.97l-1.703 2.556a.017.017 0 0 0-.003.01l.001.006c0 .002.002.004.004.006l.006.004.007.001h10.964l.007-.001.006-.004.004-.006.001-.007a.017.017 0 0 0-.003-.01l-1.703-2.554a1.745 1.745 0 0 1-.294-.97V5A3.5 3.5 0 0 0 8 1.5Z"),
  compass: _oct("M14.184 1.143v-.001l1.422 2.464a1.75 1.75 0 0 1-.757 2.451L3.104 11.713a1.75 1.75 0 0 1-2.275-.702l-.447-.775a1.75 1.75 0 0 1 .53-2.32L11.682.573a1.748 1.748 0 0 1 2.502.57Zm-4.709 9.32h-.001l2.644 3.863a.75.75 0 1 1-1.238.848l-1.881-2.75v2.826a.75.75 0 0 1-1.5 0v-2.826l-1.881 2.75a.75.75 0 1 1-1.238-.848l2.049-2.992a.746.746 0 0 1 .293-.253l1.809-.87a.749.749 0 0 1 .944.252ZM9.436 3.92h-.001l-4.97 3.39.942 1.63 5.42-2.61Zm3.091-2.108h.001l-1.85 1.26 1.505 2.605 2.016-.97a.247.247 0 0 0 .13-.151.247.247 0 0 0-.022-.199l-1.422-2.464a.253.253 0 0 0-.161-.119.254.254 0 0 0-.197.038ZM1.756 9.157a.25.25 0 0 0-.075.33l.447.775a.25.25 0 0 0 .325.1l1.598-.769-.83-1.436-1.465 1Z"),
  clock: _oct("M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm7-3.25v2.992l2.028.812a.75.75 0 0 1-.557 1.392l-2.5-1A.751.751 0 0 1 7 8.25v-3.5a.75.75 0 0 1 1.5 0Z"),
  bookmarkFill: _oct("M3 2.75C3 1.784 3.784 1 4.75 1h6.5c.966 0 1.75.784 1.75 1.75v11.5a.75.75 0 0 1-1.227.579L8 11.722l-3.773 3.107A.751.751 0 0 1 3 14.25Z"),
  bookmark: _oct("M3 2.75C3 1.784 3.784 1 4.75 1h6.5c.966 0 1.75.784 1.75 1.75v11.5a.75.75 0 0 1-1.227.579L8 11.722l-3.773 3.107A.751.751 0 0 1 3 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v9.91l3.023-2.489a.75.75 0 0 1 .954 0l3.023 2.49V2.75a.25.25 0 0 0-.25-.25Z"),
  person: _oct("M10.561 8.073a6.005 6.005 0 0 1 3.432 5.142.75.75 0 1 1-1.498.07 4.5 4.5 0 0 0-8.99 0 .75.75 0 0 1-1.498-.07 6.004 6.004 0 0 1 3.431-5.142 3.999 3.999 0 1 1 5.123 0ZM10.5 5a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z"),
  info: _oct("M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"),
  gear: _oct("M8 0a8.2 8.2 0 0 1 .701.031C9.444.095 9.99.645 10.16 1.29l.288 1.107c.018.066.079.158.212.224.231.114.454.243.668.386.123.082.233.09.299.071l1.103-.303c.644-.176 1.392.021 1.82.63.27.385.506.792.704 1.218.315.675.111 1.422-.364 1.891l-.814.806c-.049.048-.098.147-.088.294.016.257.016.515 0 .772-.01.147.038.246.088.294l.814.806c.475.469.679 1.216.364 1.891a7.977 7.977 0 0 1-.704 1.217c-.428.61-1.176.807-1.82.63l-1.102-.302c-.067-.019-.177-.011-.3.071a5.909 5.909 0 0 1-.668.386c-.133.066-.194.158-.211.224l-.29 1.106c-.168.646-.715 1.196-1.458 1.26a8.006 8.006 0 0 1-1.402 0c-.743-.064-1.289-.614-1.458-1.26l-.289-1.106c-.018-.066-.079-.158-.212-.224a5.738 5.738 0 0 1-.668-.386c-.123-.082-.233-.09-.299-.071l-1.103.303c-.644.176-1.392-.021-1.82-.63a8.12 8.12 0 0 1-.704-1.218c-.315-.675-.111-1.422.363-1.891l.815-.806c.05-.048.098-.147.088-.294a6.214 6.214 0 0 1 0-.772c.01-.147-.038-.246-.088-.294l-.815-.806C.635 6.045.431 5.298.746 4.623a7.92 7.92 0 0 1 .704-1.217c.428-.61 1.176-.807 1.82-.63l1.102.302c.067.019.177.011.3-.071.214-.143.437-.272.668-.386.133-.066.194-.158.211-.224l.29-1.106C6.009.645 6.556.095 7.299.03 7.53.01 7.764 0 8 0Zm-.571 1.525c-.036.003-.108.036-.137.146l-.289 1.105c-.147.561-.549.967-.998 1.189-.173.086-.34.183-.5.29-.417.278-.97.423-1.529.27l-1.103-.303c-.109-.03-.175.016-.195.045-.22.312-.412.644-.573.99-.014.031-.021.11.059.19l.815.806c.411.406.562.957.53 1.456a4.709 4.709 0 0 0 0 .582c.032.499-.119 1.05-.53 1.456l-.815.806c-.081.08-.073.159-.059.19.162.346.353.677.573.989.02.03.085.076.195.046l1.102-.303c.56-.153 1.113-.008 1.53.27.161.107.328.204.501.29.447.222.85.629.997 1.189l.289 1.105c.029.109.101.143.137.146a6.6 6.6 0 0 0 1.142 0c.036-.003.108-.036.137-.146l.289-1.105c.147-.561.549-.967.998-1.189.173-.086.34-.183.5-.29.417-.278.97-.423 1.529-.27l1.103.303c.109.029.175-.016.195-.045.22-.313.411-.644.573-.99.014-.031.021-.11-.059-.19l-.815-.806c-.411-.406-.562-.957-.53-1.456a4.709 4.709 0 0 0 0-.582c-.032-.499.119-1.05.53-1.456l.815-.806c.081-.08.073-.159.059-.19a6.464 6.464 0 0 0-.573-.989c-.02-.03-.085-.076-.195-.046l-1.102.303c-.56.153-1.113.008-1.53-.27a4.44 4.44 0 0 0-.501-.29c-.447-.222-.85-.629-.997-1.189l-.289-1.105c-.029-.11-.101-.143-.137-.146a6.6 6.6 0 0 0-1.142 0ZM11 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM9.5 8a1.5 1.5 0 1 0-3.001.001A1.5 1.5 0 0 0 9.5 8Z"),
  back: _oct("M9.78 12.78a.75.75 0 0 1-1.06 0L4.47 8.53a.75.75 0 0 1 0-1.06l4.25-4.25a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042L6.06 8l3.72 3.72a.75.75 0 0 1 0 1.06Z"),
  close: _oct("M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"),
  check: _oct("M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"),
  plus: _oct("M7.75 2a.75.75 0 0 1 .75.75V7h4.25a.75.75 0 0 1 0 1.5H8.5v4.25a.75.75 0 0 1-1.5 0V8.5H2.75a.75.75 0 0 1 0-1.5H7V2.75A.75.75 0 0 1 7.75 2Z"),
  detail: _oct("M5.75 2.5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5Zm0 5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5Zm0 5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5ZM2 14a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm1-6a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM2 4a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"),
  image: _oct("M16 13.25A1.75 1.75 0 0 1 14.25 15H1.75A1.75 1.75 0 0 1 0 13.25V2.75C0 1.784.784 1 1.75 1h12.5c.966 0 1.75.784 1.75 1.75ZM1.75 2.5a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h.94l.03-.03 6.077-6.078a1.75 1.75 0 0 1 2.412-.06L14.5 10.31V2.75a.25.25 0 0 0-.25-.25Zm12.5 11a.25.25 0 0 0 .25-.25v-.917l-4.298-3.889a.25.25 0 0 0-.344.009L4.81 13.5ZM7 6a2 2 0 1 1-3.999.001A2 2 0 0 1 7 6ZM5.5 6a.5.5 0 1 0-1 0 .5.5 0 0 0 1 0Z"),
  translate: _oct("M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM5.78 8.75a9.64 9.64 0 0 0 1.363 4.177c.255.426.542.832.857 1.215.245-.296.551-.705.857-1.215A9.64 9.64 0 0 0 10.22 8.75Zm4.44-1.5a9.64 9.64 0 0 0-1.363-4.177c-.307-.51-.612-.919-.857-1.215a9.927 9.927 0 0 0-.857 1.215A9.64 9.64 0 0 0 5.78 7.25Zm-5.944 1.5H1.543a6.507 6.507 0 0 0 4.666 5.5c-.123-.181-.24-.365-.352-.552-.715-1.192-1.437-2.874-1.581-4.948Zm-2.733-1.5h2.733c.144-2.074.866-3.756 1.58-4.948.12-.197.237-.381.353-.552a6.507 6.507 0 0 0-4.666 5.5Zm10.181 1.5c-.144 2.074-.866 3.756-1.58 4.948-.12.197-.237.381-.353.552a6.507 6.507 0 0 0 4.666-5.5Zm2.733-1.5a6.507 6.507 0 0 0-4.666-5.5c.123.181.24.365.353.552.714 1.192 1.436 2.874 1.58 4.948Z"),
  homePlus: _oct("M6.906.664a1.749 1.749 0 0 1 2.187 0l5.25 4.2c.415.332.657.835.657 1.367v7.019A1.75 1.75 0 0 1 13.25 15h-3.5a.75.75 0 0 1-.75-.75V9H7v5.25a.75.75 0 0 1-.75.75h-3.5A1.75 1.75 0 0 1 1 13.25V6.23c0-.531.242-1.034.657-1.366l5.25-4.2Zm1.25 1.171a.25.25 0 0 0-.312 0l-5.25 4.2a.25.25 0 0 0-.094.196v7.019c0 .138.112.25.25.25H5.5V8.25a.75.75 0 0 1 .75-.75h3.5a.75.75 0 0 1 .75.75v5.25h2.75a.25.25 0 0 0 .25-.25V6.23a.25.25 0 0 0-.094-.195Z"),
  comment: _oct("M1 2.75C1 1.784 1.784 1 2.75 1h10.5c.966 0 1.75.784 1.75 1.75v7.5A1.75 1.75 0 0 1 13.25 12H9.06l-2.573 2.573A1.458 1.458 0 0 1 4 13.543V12H2.75A1.75 1.75 0 0 1 1 10.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h4.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z"),
  book: _oct("M0 1.75A.75.75 0 0 1 .75 1h4.253c1.227 0 2.317.59 3 1.501A3.743 3.743 0 0 1 11.006 1h4.245a.75.75 0 0 1 .75.75v10.5a.75.75 0 0 1-.75.75h-4.507a2.25 2.25 0 0 0-1.591.659l-.622.621a.75.75 0 0 1-1.06 0l-.622-.621A2.25 2.25 0 0 0 5.258 13H.75a.75.75 0 0 1-.75-.75Zm7.251 10.324.004-5.073-.002-2.253A2.25 2.25 0 0 0 5.003 2.5H1.5v9h3.757a3.75 3.75 0 0 1 1.994.574ZM8.755 4.75l-.004 7.322a3.752 3.752 0 0 1 1.992-.572H14.5v-9h-3.495a2.25 2.25 0 0 0-2.25 2.25Z"),
  download: _oct("M7.47 10.78a.75.75 0 0 0 1.06 0l3.75-3.75a.75.75 0 0 0-1.06-1.06L8.75 8.44V1.75a.75.75 0 0 0-1.5 0v6.69L4.78 5.97a.75.75 0 0 0-1.06 1.06l3.75 3.75ZM3.75 13a.75.75 0 0 0 0 1.5h8.5a.75.75 0 0 0 0-1.5h-8.5Z"),
  mail: _oct("M1.75 2h12.5c.966 0 1.75.784 1.75 1.75v8.5A1.75 1.75 0 0 1 14.25 14H1.75A1.75 1.75 0 0 1 0 12.25v-8.5C0 2.784.784 2 1.75 2M1.5 12.251c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25V5.809L8.38 9.397a.75.75 0 0 1-.76 0L1.5 5.809Zm13-8.181v-.32a.25.25 0 0 0-.25-.25H1.75a.25.25 0 0 0-.25.25v.32L8 7.88Z"),
  shield: _oct("M7.467.133a1.75 1.75 0 0 1 1.066 0l5.25 1.68A1.75 1.75 0 0 1 15 3.48V7c0 1.566-.32 3.182-1.303 4.682-.983 1.498-2.585 2.813-5.032 3.855a1.7 1.7 0 0 1-1.33 0c-2.447-1.042-4.049-2.357-5.032-3.855C1.32 10.182 1 8.566 1 7V3.48a1.75 1.75 0 0 1 1.217-1.667Zm.61 1.429a.25.25 0 0 0-.153 0l-5.25 1.68a.25.25 0 0 0-.174.238V7c0 1.358.275 2.666 1.057 3.86.784 1.194 2.121 2.34 4.366 3.297a.2.2 0 0 0 .154 0c2.245-.956 3.582-2.104 4.366-3.298C13.225 9.666 13.5 8.36 13.5 7V3.48a.25.25 0 0 0-.174-.237ZM8.75 4.75v3a.75.75 0 0 1-1.5 0v-3a.75.75 0 0 1 1.5 0M9 10.5a1 1 0 1 1-2 0a1 1 0 0 1 2 0Z"),
  sync: _oct("M1.705 8.005a.75.75 0 0 1 .834.656a5.5 5.5 0 0 0 9.592 2.97l-1.204-1.204a.25.25 0 0 1 .177-.427h3.646a.25.25 0 0 1 .25.25v3.646a.25.25 0 0 1-.427.177l-1.38-1.38A7.002 7.002 0 0 1 1.05 8.84a.75.75 0 0 1 .656-.834ZM8 2.5a5.5 5.5 0 0 0-4.131 1.869l1.204 1.204A.25.25 0 0 1 4.896 6H1.25A.25.25 0 0 1 1 5.75V2.104a.25.25 0 0 1 .427-.177l1.38 1.38A7.002 7.002 0 0 1 14.95 7.16a.75.75 0 0 1-1.49.178A5.5 5.5 0 0 0 8 2.5Z"),
  signOut: _oct("M2 2.75C2 1.784 2.784 1 3.75 1h2.5a.75.75 0 0 1 0 1.5h-2.5a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h2.5a.75.75 0 0 1 0 1.5h-2.5A1.75 1.75 0 0 1 2 13.25Zm10.44 4.5-1.97-1.97a.749.749 0 0 1 .326-1.275.75.75 0 0 1 .734.215l3.25 3.25a.75.75 0 0 1 0 1.06l-3.25 3.25a.749.749 0 0 1-1.275-.326.75.75 0 0 1 .215-.734l1.97-1.97H6.75a.75.75 0 0 1 0-1.5Z"),
  chevron: _oct("M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z"),
  swipe: _oct("M5.22 14.78a.75.75 0 0 0 1.06-1.06L4.56 12h8.69a.75.75 0 0 0 0-1.5H4.56l1.72-1.72a.75.75 0 0 0-1.06-1.06l-3 3a.75.75 0 0 0 0 1.06l3 3Zm5.56-6.5a.75.75 0 1 1-1.06-1.06l1.72-1.72H2.75a.75.75 0 0 1 0-1.5h8.69L9.72 2.28a.75.75 0 0 1 1.06-1.06l3 3a.75.75 0 0 1 0 1.06l-3 3Z"),
  /* v287 people-16 / link-external-16 / copy-16 (Octicons);
     people path is the same source as SettingsActivity OCT. */
  people: _oct("M2 5.5a3.5 3.5 0 1 1 5.898 2.549 5.508 5.508 0 0 1 3.034 4.084.75.75 0 1 1-1.482.235 4 4 0 0 0-7.9 0 .75.75 0 1 1-1.482-.236A5.507 5.507 0 0 1 3.102 8.05 3.493 3.493 0 0 1 2 5.5ZM11 4a3.001 3.001 0 0 1 2.22 5.018 5.01 5.01 0 0 1 2.56 3.012.749.749 0 0 1-.885.954.752.752 0 0 1-.549-.514 3.507 3.507 0 0 0-2.522-2.372.75.75 0 0 1-.574-.73v-.352a.75.75 0 0 1 .416-.672A1.5 1.5 0 0 0 11 5.5.75.75 0 0 1 11 4Zm-5.5-.5a2 2 0 1 0-.001 3.999A2 2 0 0 0 5.5 3.5Z"),
  external: _oct("M3.75 2h3.5a.75.75 0 0 1 0 1.5h-3.5a.25.25 0 0 0-.25.25v8.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-3.5a.75.75 0 0 1 1.5 0v3.5A1.75 1.75 0 0 1 12.25 14h-8.5A1.75 1.75 0 0 1 2 12.25v-8.5C2 2.784 2.784 2 3.75 2Zm6.854-1h3.646a.25.25 0 0 1 .25.25v3.646a.25.25 0 0 1-.427.177L12.03 3.03 9.28 5.78a.75.75 0 0 1-1.06-1.06l2.75-2.75-1.043-1.043A.25.25 0 0 1 10.604 1Z"),
  copy: _oct("M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v6.5c0 .138.112.25.25.25h6.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 8.25 15h-6.5A1.75 1.75 0 0 1 0 13.25Zm5-4.75C5 1.036 5.784.25 6.75.25h6.5C14.214.25 15 1.036 15 2v6.5a1.75 1.75 0 0 1-1.75 1.75h-6.5A1.75 1.75 0 0 1 5 8.5Zm1.75-.25a.25.25 0 0 0-.25.25v6.5c0 .138.112.25.25.25h6.5a.25.25 0 0 0 .25-.25V2a.25.25 0 0 0-.25-.25Z"),
};

/* Icons site-wide: GitHub Octicons 16-grid wherever one exists */

/* translation (zero-quota) ---------- */
let _trCache = null, _trCacheAt = 0;
function trSettings() {
  if (_trCache && Date.now() - _trCacheAt < 1000) return _trCache; /* v257 per-card JSON.parse */
  const raw = store.getObject("trSettings");
  const targets = ["system", "zh", "en", "ja", "ko", "es", "fr", "de", "ru"];
  _trCache = {
    auto: typeof raw.auto === "boolean" ? raw.auto : true,
    /* v293 full-README auto-translate is opt-in, default OFF:
       expanding a README never machine-translates it unasked;
       the 翻译全文 button (or this switch) wakes it. */
    autoFull: raw.autoFull === true,
    target: targets.includes(raw.target) ? raw.target : "system",
    /* v257 custom provider (OpenAI-compatible), device-local only */
    provider: raw.provider === "custom" ? "custom" : "auto",
    customUrl: typeof raw.customUrl === "string" ? raw.customUrl.slice(0, 300) : "",
    customModel: typeof raw.customModel === "string" ? raw.customModel.slice(0, 120) : "",
    customKey: typeof raw.customKey === "string" ? raw.customKey.slice(0, 300) : "",
  };
  _trCacheAt = Date.now();
  return _trCache;
}
function trTargetBase() {
  const t = trSettings().target;
  return t === "system" ? LANG : t;
}
/* v173 content-language system: ONE source for which language repo
   content is selected/shown in — translation target when auto-translate
   is on, otherwise the UI language. Card summary, detail summary and
   README selection all read this; selecting by UI language while
   translating to a different target leaked Chinese summaries into the
   English UI (and vice versa). "system" target means match the UI
   language (labelled 跟随界面/Match UI), never the OS language. */
function contentLang() {
  return trSettings().auto ? trTargetBase() : LANG;
}
const TR_CODES = { zh:"zh-CN", en:"en", ja:"ja", ko:"ko", es:"es", fr:"fr", de:"de", ru:"ru" };
function trTargetCode() { return TR_CODES[trTargetBase()] || "en"; }
function textLang(text) {
  const s = String(text || "");
  const cjk = (s.match(/[\u4e00-\u9fff]/g) || []).length;
  const latin = (s.match(/[a-zA-Z]/g) || []).length;
  if (/[\u3040-\u30ff]/.test(s)) return "ja";
  if (/[\uac00-\ud7af]/.test(s)) return "ko";
  if (/[\u0400-\u04ff]/.test(s)) return "ru";
  if (cjk >= 4 && cjk * 2 >= latin) return "zh";
  if (latin >= 8) return "en";
  return null;
}
function needsTranslate(text) {
  const src = textLang(text);
  return !!src && src !== trTargetBase();
}
/* v187 translation cache: in-memory Map loaded once (the old code
   JSON.parse+stringify of up to 360k chars on EVERY get/set — 58
   gets + 58 sets on a cold 29-card window), get touches (true LRU,
   was FIFO), write-back debounced. Long-form (README/news blocks)
   and short card text share the pool but long values are capped
   tighter so one README cannot evict every card translation. */
let trCacheMap = null, trCacheChars = 0, trCacheSaveT = 0;
function trCacheLoad() {
  if (trCacheMap) return trCacheMap;
  trCacheMap = new Map();
  for (const [k, v] of Object.entries(store.getObject("trCache")))
    if (typeof v === "string" && v.length <= 24000) {
      trCacheMap.set(k, v); trCacheChars += k.length + v.length;
    }
  return trCacheMap;
}
function trCacheGet(key) {
  const m = trCacheLoad(); const v = m.get(key);
  if (typeof v !== "string") return null;
  m.delete(key); m.set(key, v); /* LRU touch */
  return v;
}
function trCacheSet(key, val) {
  if (typeof val !== "string" || val.length > 24000) return;
  const m = trCacheLoad();
  const old = m.get(key);
  if (old) { trCacheChars -= key.length + old.length; m.delete(key); }
  m.set(key, val); trCacheChars += key.length + val.length;
  while (m.size > 240 || trCacheChars > 360000) {
    const k = m.keys().next().value;
    trCacheChars -= k.length + m.get(k).length; m.delete(k);
  }
  clearTimeout(trCacheSaveT);
  trCacheSaveT = setTimeout(() => store.set("trCache", Object.fromEntries(m)), 800);
}
const trCacheKey = (src, target, text) =>
  `${target}:${src}:${text.length}:${trHash(text)}`; /* v187 src+len in key */
const trHash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
/* v114 translation state machine (one system): */
const TR_ENGINES = {
  edge: { coolUntil: 0, token: null, tokenAt: 0 },
  google: { coolUntil: 0 },
};
const trInflight = new Map(); // cacheKey -> Promise<string>
let trGen = 0;
function trSetState(el, state) { if (el) el.dataset.trState = state; }
let edgeTokenPromise = null; /* v187 single-flight auth */
async function edgeTranslate(text, src, target, signal) { /* v260 */
  try {
    if (!TR_ENGINES.edge.token || Date.now() - TR_ENGINES.edge.tokenAt > 480000) {
      edgeTokenPromise ??= (async () => {
        const a = await fetchTimeout("https://edge.microsoft.com/translate/auth", signal?{signal}:{}, 4000); /* v305 */
        if (a.ok) { TR_ENGINES.edge.token = (await a.text()).trim();
          TR_ENGINES.edge.tokenAt = Date.now(); }
      })().finally(() => { edgeTokenPromise = null; });
      await edgeTokenPromise;
    }
    if (!TR_ENGINES.edge.token) throw new Error("edge auth");
    const to = target.base === "zh" ? "zh-Hans" : target.code; /* v187 snapshot */
    const r = await fetchTimeout(
      `https://api-edge.cognitive.microsofttranslator.com/translate?api-version=3.0&from=${src}&to=${to}`,
      { method: "POST", signal, headers: { Authorization: "Bearer " + TR_ENGINES.edge.token,
        "Content-Type": "application/json" }, body: JSON.stringify([{ Text: text }]) }, 5000); /* v305 */
    if (!r.ok) { if (r.status === 401 || r.status === 403) TR_ENGINES.edge.token = null;
      throw new Error("edge http"); }
    const out = (await r.json())?.[0]?.translations?.[0]?.text;
    if (!out) throw new Error("edge empty");
    return out;
  } catch (e) { throw e; } /* v187 cooldown set by race, not loser */
}
async function googleTranslate(text, src, target, signal) { /* v260 */
  try {
    const g = await fetchTimeout(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${src}&tl=${target.code}&dt=t&q=${encodeURIComponent(text)}`,
      signal?{signal}:{}, 5000); /* v305 */
    if (!g.ok) throw new Error("google http");
    const out = ((await g.json())?.[0] || []).map((seg) => seg?.[0] || "").join("");
    if (!out) throw new Error("google empty");
    return out;
  } catch (e) { throw e; } /* v187 */
}
async function serverTranslate(text, src, target) {
  /* v234 same-origin proxy first: direct Edge/Google/MyMemory from
     the visitor IP is exactly what failed on real devices (CN
     googleapis unreachable, MyMemory quota). Site loads => proxy
     loads; edge cache makes repeat public text instant. */
  const r = await fetchTimeout("/api/translate", { method: "POST",
    headers: { "Content-Type": "application/json", "x-gitgit-fetch": "1" },
    body: JSON.stringify({ text, src, to: target.code }) }, 6500); /* v305 */
  if (!r.ok) throw new Error("proxy http");
  const body = await r.json().catch(() => null);
  /* v459: server degraded to the original text — that is a
     failure here, not a translation; throwing lets the hedged
     direct engines run and keeps the original out of trCache. */
  if (body?.degraded) throw new Error("proxy degraded");
  const out = body?.text;
  if (!out) throw new Error("proxy empty");
  return out;
}
async function customTranslate(text, src, target) {
  const s = trSettings();
  let url;
  try { url = new URL(s.customUrl); } catch { throw new Error("custom url"); }
  if (url.protocol !== "https:") throw new Error("custom https only");
  const endpoint = /\/chat\/completions\/?$/.test(url.pathname)
    ? url.href : url.href.replace(/\/?$/, "/chat/completions");
  const r = await fetchTimeout(endpoint, { method: "POST",
    headers: { "Content-Type": "application/json",
      ...(s.customKey ? { Authorization: "Bearer " + s.customKey } : {}) },
    body: JSON.stringify({ model: s.customModel || "gpt-4o-mini",
      temperature: 0,
      messages: [
        { role: "system", content: `Translate the user text to ${target.code}. Output only the translation, keep code/URLs/names unchanged.` },
        { role: "user", content: text }] }) }, 15000);
  if (!r.ok) throw new Error("custom http " + r.status);
  const out = (await r.json())?.choices?.[0]?.message?.content?.trim();
  if (!out) throw new Error("custom empty");
  return out;
}
/* v305 translation half-stuck root fix （风截图：智能总结译一半
   卡半天）: the old chain was fully serial — server 10s, then
   browser Translator up to 18s, then Edge/Google 9s, then
   MyMemory 9s ≈ 45s per chunk, ×3 wire retries. Now hedged:
   server first, direct engines join after 2s if server has not
   answered, first success wins; every leg capped; browser
   Translator only when a memoized probe says available and
   inside a 2.5s budget. Worst chunk ≈ 11s, typical = server. */
let trBrowserAvail = null; /* null unknown, else bool (memoized) */
async function browserTranslate(text, src, target) {
  if (!("Translator" in window) || trBrowserAvail === false)
    throw new Error("no browser translator");
  const withTimeout = (p, ms) => Promise.race([p,
    new Promise((_, reject) => setTimeout(() => reject(new Error("translator timeout")), ms))]);
  if (trBrowserAvail === null) {
    const avail = await withTimeout(
      Translator.availability({ sourceLanguage: src, targetLanguage: target.code }), 800)
      .catch(() => "unavailable");
    trBrowserAvail = avail === "available";
    if (!trBrowserAvail) throw new Error("translator unavailable");
  }
  const tr = await withTimeout(
    Translator.create({ sourceLanguage: src, targetLanguage: target.code }), 1000);
  try {
    const out = await withTimeout(tr.translate(text), 2000);
    if (!out) throw new Error("translator empty");
    return out;
  } finally { tr.destroy?.(); }
}
async function directTranslate(text, src, target) {
  const race = [], racers = [], raceCtl = new AbortController();
  if (Date.now() > TR_ENGINES.edge.coolUntil) {
    race.push(edgeTranslate(text, src, target, raceCtl.signal)); racers.push("edge"); }
  if (Date.now() > TR_ENGINES.google.coolUntil) {
    race.push(googleTranslate(text, src, target, raceCtl.signal)); racers.push("google"); }
  race.push(browserTranslate(text, src, target));
  try { const won = await Promise.any(race); raceCtl.abort(); return won; }
  catch {
    for (const n of racers) TR_ENGINES[n].coolUntil = Date.now() + 600000;
  }
  const pair = `${src}|${target.code}`;
  const res = await fetchTimeout(
    `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(pair)}`,
    {}, 4500);
  if (!res.ok) throw new Error("translate http " + res.status);
  const data = await res.json();
  const out = data?.responseData?.translatedText;
  if (!out || /QUERY LENGTH LIMIT|INVALID|NO QUERY|MYMEMORY WARNING/i.test(out)) throw new Error("translate empty");
  return out;
}
async function translateChunk(text, src, target) {
  if (trSettings().provider === "custom" && trSettings().customUrl) {
    try { return await customTranslate(text, src, target); }
    catch { /* fall back to built-in chain, never dead-end */ }
  }
  const server = serverTranslate(text, src, target);
  const hedged = new Promise((resolve, reject) => {
    setTimeout(() => directTranslate(text, src, target).then(resolve, reject), 2000);
  });
  return Promise.any([server, hedged]);
}
/* v187 translation priority scheduler (one system): the old FIFO
   limiter queued settled/detail/news/README behind dozens of
   offscreen card jobs (author window: the opened work was job
   #17; detail after cold feed ~#31), never cancelled dead jobs,
   and a target-language switch poisoned the cache (key computed
   at enqueue, engines re-read the target at run time).
   P0 settled hook / detail+news title-summary / news first para
   P1 settled summary / README blocks / news rest / rail summary
   P2 neighbours, P3 offscreen window cards (shed oldest >32).
   Jobs carry alive() + epoch; dead/epoch-stale jobs are dropped
   at dequeue without burning a slot. Dedup hits PROMOTE the
   queued job. Long texts yield the slot per chunk. */
let trActive = 0, trSeq = 0, trEpoch = 0;
const trQueue = []; /* {prio, seq, key, alive, epoch, grant} */
const trStats = { enqueued: 0, started: 0, dropped: 0, promoted: 0, shed: 0 };
window.__trStats = () => ({ ...trStats, active: trActive, queued: trQueue.length });
function trPump() {
  /* v305: P0/P1 (settled/detail/summary) may use 6 slots so a
     summary batch never queues behind offscreen cards; P2/P3
     stay capped at 4 total. */
  while (trQueue.length && trActive < 6) {
    trQueue.sort((a, b) => a.prio - b.prio || a.seq - b.seq);
    if (trActive >= 4 && trQueue[0].prio > 1) break;
    const job = trQueue.shift();
    if (job.epoch !== trEpoch || (job.alive && !job.alive())) {
      trStats.dropped++; job.grant(null); continue;
    }
    trActive++; trStats.started++;
    job.grant(() => { trActive--; trPump(); });
  }
}
function trSlot(prio, alive, key) {
  return new Promise((res) => {
    const job = { prio, seq: trSeq++, key, alive, epoch: trEpoch, grant: res };
    trQueue.push(job); trStats.enqueued++;
    /* shed stale offscreen work instead of letting it bury P0 */
    const p3 = trQueue.filter((j) => j.prio >= 3);
    if (p3.length > 32) {
      const drop = p3.sort((a, b) => a.seq - b.seq)[0];
      trQueue.splice(trQueue.indexOf(drop), 1);
      trStats.shed++; drop.grant(null);
    }
    trPump();
  });
}
function trPromote(key, prio) {
  for (const j of trQueue)
    if (j.key === key && prio < j.prio) { j.prio = prio; trStats.promoted++; }
}
function bumpTrEpoch() { trEpoch++; trPump(); } /* v187 settings change */
async function translateText(text, opts = {}) {
  const src = textLang(text);
  /* v218 explicit target: poster content language may differ
     from the translation-settings target (auto off + target ja
     + UI zh = contentLang zh, but translateText used ja and the
     poster mixed languages). Callers that know their surface
     language pass opts.target; default stays settings target. */
  const base = opts.target && TR_CODES[opts.target]
    ? opts.target : trTargetBase();
  const target = { base, code: TR_CODES[base] || "en" }; /* snapshot */
  if (!src || src === target.base) return text;
  const key = trCacheKey(src, target.code, text);
  const hit = trCacheGet(key);
  if (hit) return hit;
  const prio = opts.prio ?? 3;
  const epoch = trEpoch;
  const inflightKey = `${epoch}:${key}`; /* v198 joiner not poisoned by old epoch/alive */
  if (trInflight.has(inflightKey)) {
    const rec = trInflight.get(inflightKey);
    rec.waiters.push(opts.alive); trPromote(key, prio); return rec.job;
  }
  const waiters = [opts.alive];
  const anyAlive = () => waiters.some((f) => !f || f());
  const job = (async () => {
    const chunks = [];
    let rest = String(text).trim();
    while (rest.length > 420) {
      let cut = Math.max(rest.lastIndexOf(". ", 420), rest.lastIndexOf("。", 420),
        rest.lastIndexOf("\n", 420));
      if (cut < 160) cut = rest.lastIndexOf(" ", 420);
      if (cut < 160) cut = 420;
      chunks.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) chunks.push(rest);
    const parts = [];
    for (const c of chunks) {
      /* chunk-level slot: a 58-chunk README block no longer owns
         a slot end-to-end; P0 work interleaves between chunks */
      const release = await trSlot(prio, anyAlive, key);
      if (!release) throw new Error("tr dropped"); /* dead/epoch/shed */
      try { parts.push(await translateChunk(c, src, target)); }
      finally { release(); }
      if (epoch !== trEpoch) throw new Error("tr epoch"); /* no poisoned cache */
    }
    const out = parts.join(target.base === "zh" ? "" : " ");
    if (epoch === trEpoch) trCacheSet(key, out);
    return out;
  })();
  trInflight.set(inflightKey, { job, waiters });
  try { return await job; } finally { trInflight.delete(inflightKey); }
}
const readmeTrState = new WeakMap(); /* v155 full README original/translated HTML */
/* Auto-translate by default, zero trace on the card (维护者定版: no */
/* v234 pool pre-generated Chinese (hook_zh/summary_zh from hourly
   build) paints on FIRST frame — detail opens already Chinese,
   no engine round-trip. Original kept for the toggle. */
function poolZh(it, field) {
  if (!it || contentLang() !== "zh" || !trSettings().auto) return "";
  const v = it[field];
  return typeof v === "string" && textLang(v) === "zh" && !SPONSOR_RE.test(v) ? v : "";
}
function hookPaint(it) {
  const zh = poolZh(it, "hook_zh");
  if (!zh || trShowOriginal()) return shortHook(it);
  /* v265 pool hook chrome: list markers / category prefixes
     ("- 代码和开发：使用统一…") never paint as the hook */
  let t = polishZh(zh).replace(/^[-–—·•*]\s*/, "");
  t = t.replace(/^[^，。：:]{2,8}[：:]\s*(?=[\u4e00-\u9fff])/, "");
  return !t || summaryJunk(t) || summaryFragment(t) ? shortHook(it) : t;
}
function wirePretranslated(textEl, original, translated) {
  if (!textEl || !translated || !needsTranslate(original)) return false;
  textEl.dataset.trOriginal = decodeEnt(original);
  textEl.dataset.trTranslated = polishZh(decodeEnt(translated));
  trSetState(textEl, "done");
  textEl.textContent = trShowOriginal() ? textEl.dataset.trOriginal
    : textEl.dataset.trTranslated;
  revealTrToggle(textEl);
  return true;
}
function wireTranslate(textEl, original, onTranslated, prio = 3, opts = {}) {
  original = decodeEnt(original);
  if (!textEl || textEl.dataset.readmeLoaded || !needsTranslate(original) || !trSettings().auto) return;
  textEl.dataset.trOriginal = original;
  textEl.dataset.trKey = trCacheKey(textLang(original) || "", trTargetCode(), original);
  /* v232 cache hit paints translated synchronously — a card
     pre-translated while adjacent never flashes original then
     jumps when swiped to */
  const hit = trCacheGet(textEl.dataset.trKey);
  if (hit) { textEl.dataset.trTranslated = decodeEnt(hit);
    trSetState(textEl, "done"); revealTrToggle(textEl);
    textEl.textContent = trShowOriginal() ? original : textEl.dataset.trTranslated;
    onTranslated?.(); return; }
  const gen = ++trGen; textEl.dataset.trGen = String(gen);
  trSetState(textEl, "pending");
  /* v234 detail P0: never sit English under 智能总结 while pending —
     honest 正在翻译 placeholder, failure restores original */
  if (opts.pendingPlaceholder) textEl.textContent =
    LANG === "zh" ? "正在翻译…" : "Translating…";
  translateText(original, { prio,
    alive: () => textEl.isConnected && textEl.dataset.trGen === String(gen) })
    .then((out) => { if (textEl.dataset.trGen !== String(gen) || textEl.dataset.readmeLoaded) return;
      if (out) { textEl.dataset.trTranslated = polishZh(decodeEnt(out));
        textEl.style.visibility = "";
        trSetState(textEl, "done"); revealTrToggle(textEl); /* v197 */
        textEl.textContent = trShowOriginal() ? original : textEl.dataset.trTranslated;
        onTranslated?.(); } })
    .catch(() => { if (textEl.dataset.trGen !== String(gen)) return;
      /* v233 detail summary translation complete + v241
         English-card root fix: settled/adjacent (P0/P1)
         surfaces retry twice — one transient proxy 502 used to
         strand a settled card in English forever. */
      const tries = Number(textEl.dataset.trRetried || 0);
      if (prio <= 1 && tries < 2) {
        textEl.dataset.trRetried = String(tries + 1);
        setTimeout(() => { if (textEl.isConnected) {
          wireTranslate(textEl, original, onTranslated, prio, opts); } },
          700 * (tries + 1));
        return;
      }
      trSetState(textEl, "failed");
      textEl.style.visibility = "";
      if (opts.pendingPlaceholder) textEl.textContent = original; });
}
/* ONE translation toggle component site-wide: same quiet text button, */
/* v141 label = current state （维护者定版）: showing translation reads
   已翻译， tap restores 原文； showing original reads 原文， tap back. */
/* v197 toggle must not claim 已翻译 before any translation exists:
   render hidden, wireTranslate reveals it only on done. News/detail
   surfaces that never translate keep it hidden forever. */
const trToggleHTML = () => !trSettings().auto ? "" :
  `<button class="tr-toggle" type="button" hidden aria-pressed="${trShowOriginal()}">${trShowOriginal() ? (LANG === "zh" ? "原文" : "Original") : (LANG === "zh" ? "已翻译" : "Translated")}</button>`;
function revealTrToggle(el) {
  /* v200 scope-bound: one done segment must not light every
     toggle on the page (pending/failed/offscreen included), and
     a card toggle covering hook+summary lights only when BOTH
     are done. No scope = no reveal (document fallback deleted). */
  const scope = el.closest(".card, #sheet, .detail-rail, .news-card") /* v202 #sheet has no .sheet class */;
  if (!scope) return;
  const segs = scope.querySelectorAll("[data-tr-original]");
  const allDone = [...segs].every((s) =>
    s.dataset.trState === "done" && s.dataset.trTranslated);
  if (!allDone) return;
  scope.querySelectorAll(".tr-toggle[hidden]").forEach((b) => { b.hidden = false; });
}
/* News is Chinese-only on card AND detail (维护者定版): English */
const trShowOriginal = () => store.get("trShowOriginal", false) === true;
function applyTrToggle(scope) {
  const orig = trShowOriginal();
  (scope || document).querySelectorAll("[data-tr-original]").forEach((el) => {
    if (el.dataset.readmeLoaded) return; /* full README swaps HTML below */
    el.textContent = orig ? el.dataset.trOriginal
      : (el.dataset.trTranslated || el.textContent);
  });
  (scope || document).querySelectorAll("[data-readme-tr]").forEach((el) => {
    const st = readmeTrState.get(el);
    if (!st?.translatedHtml) return;
    el.innerHTML = orig ? st.originalHtml : st.translatedHtml;
    wireGalleryImages(el, "img.md-img"); /* v287 A23 rewire after swap */
    const full = el.dataset.readmeLoaded;
    document.querySelectorAll(`[data-readme-for="${CSS.escape(full)}"]`).forEach((label) => {
      label.hidden = false;
      label.dataset.readmeLang = orig ? "original" : "translated";
      label.textContent = orig ? T.readmeOrig : T.readmeTranslated;
    });
  });
  document.querySelectorAll(".tr-toggle").forEach((b) => {
    b.textContent = orig ? (LANG === "zh" ? "原文" : "Original")
      : (LANG === "zh" ? "已翻译" : "Translated");
    b.setAttribute("aria-pressed", String(orig));
  });
}
document.addEventListener("click", (e) => {
  if (!e.target.closest(".tr-toggle")) return;
  e.stopPropagation();
  store.set("trShowOriginal", !trShowOriginal());
  applyTrToggle(document);
});
function wireNewsZh(textEl, original, quiet, prio = 3) {
  original = decodeEnt(original || "");
  if (!textEl || !original) return;
  textEl.dataset.trOriginal = original;
  if (!trSettings().auto) { trSetState(textEl, "done"); /* v192 same auto gate as wireTranslate */
    textEl.textContent = original; return; }
  if (!needsTranslate(original)) { trSetState(textEl, "done");
    textEl.dataset.trTranslated = original; /* v200 no-op segment */
    textEl.textContent = original; return; }
  const hit = trCacheGet(trCacheKey(textLang(original) || "", trTargetCode(), original));
  if (hit) { textEl.dataset.trTranslated = decodeEnt(hit);
    trSetState(textEl, "done"); revealTrToggle(textEl); /* v200 news reveal */
    textEl.textContent = trShowOriginal() ? original : textEl.dataset.trTranslated; return; }
  const gen = ++trGen; textEl.dataset.trGen = String(gen);
  textEl.dataset.trKey = trCacheKey(textLang(original) || "", trTargetCode(), original);
  trSetState(textEl, "pending");
  textEl.textContent = LANG === "zh" ? "正在翻译…" : "Translating…";
  textEl.classList.add(quiet ? "tr-pending-quiet" : "tr-pending");
  const attempt = (n) => translateText(original, { prio,
    alive: () => textEl.isConnected && textEl.dataset.trGen === String(gen) })
    .then((out) => { if (textEl.dataset.trGen !== String(gen)) return;
      textEl.classList.remove("tr-pending", "tr-pending-quiet");
      trSetState(textEl, "done");
      textEl.dataset.trTranslated = polishZh(decodeEnt(out));
      revealTrToggle(textEl); /* v200 */
      textEl.textContent = trShowOriginal() ? original : textEl.dataset.trTranslated; })
    .catch(() => { if (textEl.dataset.trGen !== String(gen)) return;
      if (n < 2 && prio <= 1) setTimeout(() => attempt(n + 1), 600 * (n + 1)); /* v232 news title/body must land translated */
      else { textEl.classList.remove("tr-pending", "tr-pending-quiet");
        trSetState(textEl, "failed");
        /* v202 failure restores the original, never replaces it
           with an error sentence the user cannot undo */
        textEl.textContent = original; } });
  attempt(0);
}

/* add to home screen (no APK, no surprise popup) ---------- */
let deferredInstall = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstall = e;
});
addEventListener("appinstalled", () => {
  deferredInstall = null;
  toast(T.addHomeDone);
});
const isStandaloneApp = () =>
  matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
/* v444: every download entry goes to /download first; the
   Android shell package is retired, /android and /app land on
   the same page showing native-client status. */
function apkDownloadHTML(cls = "") {
  if (window.GitgitAndroid) return "";
  return `<a class="apk-download ${cls}" href="/download" aria-label="${esc(T.apkEntry)}">${ICONS.download}<span class="apk-download-text"><strong>${esc(T.apkEntry)}</strong><small>${esc(T.apkEntryNote())}</small></span><span class="apk-download-arrow" aria-hidden="true">›</span></a>`;
}
function openInstallSheet() {
  /* v444: download entries land on /download, which lists the
     web edition and native-client status per platform. */
  location.href = "/download";
}

/* first-visit guide (one screen, skippable) ---------- */
let guideDismiss = null;
function openGuide() {
  const desk = matchMedia("(min-width: 1024px)").matches;
  const row = (icon, text) =>
    `<div class="guide-row"><span class="guide-ic">${icon}</span><p>${esc(text)}</p></div>`;
  openSheet(`
    <div class="guide-head">
      <div class="brand guide-brand">gitgit</div>
      <h2>${T.guideTitle}</h2>
    </div>
    <div class="guide-list">
      ${row(ICONS.compass, T.guideWhat)}
      ${row(ICONS.swipe, desk ? (LANG === "zh" ? "↑↓ 或 J/K 换仓库，←→ 看项目图片，S 星标、F 复刻、L 稍后看、O 打开 GitHub，/ 搜索、? 引导；右边详情栏跟随当前仓库，不用点开。" : "Up/Down or J/K for repos, Left/Right for project images, S star, F fork, L later, O open GitHub, / search, ? guide; the detail rail follows the current repo.") : T.guideSwipe)}
      ${row(ICONS.starOutline, T.guideStar)}
      ${row(ICONS.person, T.guideAuthor)}
      ${row(ICONS.compass, T.guideDirect)}
    </div>
    <p class="guide-terms">${esc(T.guideTerms)}</p>
    ${apkDownloadHTML("apk-download-guide")}
    ${qrBlock()}
    <p class="guide-dismiss">${esc(T.guideDismiss)}</p>`, "guide");
  applyQrSquircle(sheetEl);
  /* v243 guide once: ANY dismissal (X/backdrop/drag/back) marks
     seen via closeSheet sheetMode check; webapp storage is a
     separate container from Safari, so logged-in/returning
     users never re-see it there either */
  store.set("guideSeen", true);
  if (guideDismiss) sheetEl.removeEventListener("click", guideDismiss);
  guideDismiss = (e) => { if (e.target.closest(".qr-block,.apk-download")) return; closeSheet(); };
  /* tree-audit: defer past the opening click — it bubbles to sheetEl
     and would dismiss the guide in the same tick it opens. */
  setTimeout(() => { if (sheetMode === "guide")
    sheetEl.addEventListener("click", guideDismiss); }, 0);
}

/* community QR codes (guide + settings) — system, one place:
   form: iOS grouped list, big squircle radius, one row per code;
   places: first-login guide sheet + settings (same block);
   states: first-login once per uid / seen never again / guest
   first-visit guide / returning users get it once after launch;
   fallback: the four group codes are permanent — no expiry date,
   no dimming, no hide-after date; renewal = replace that jpg file;
   image failure marks the row (data-err="qr") with a retry note;
   guards: every code is cropped to the code only and labelled
   with its group number in text (QQ and Douyin alike),
   radius clips white padding only (img padding >= 8px), long-press
   save kept (-webkit-touch-callout default, no drag).
   v271 true continuous curvature: corner-shape:squircle does not
   render on iOS Safari (plain circular arc fallback), so the group
   card and code images get a superellipse clip-path generated from
   their real pixel size (ResizeObserver keeps it exact at every
   width); the group hairline is an SVG stroke on the same path. */
/* Design System 1.0 continuous curvature (tokens.json): two cubic curves
   per corner, zero curvature at the straight joins and C2 at the mirror
   midpoint, nominal radius extended by tangentRun (1.6). Same geometry as
   the design delivery continuous.js — no local approximation. */
function ggValidateShape(cfg) {
  if (!cfg || !Array.isArray(cfg.curve) || cfg.curve.length !== 6 ||
      cfg.curve.some((x) => !Number.isFinite(x)) || !Number.isFinite(cfg.run) ||
      cfg.run < 1 || cfg.run > 2) throw Error("invalid contour token");
  const [a, b, c, d, e, f] = cfg.curve;
  if (!(a === 0 && c === 0 && 1 > b && b > d && d > e && e > 0 && e === f &&
      Math.abs(d - 2 * e) < 1e-8 && Math.abs(b - 4 * e) < 1e-8))
    throw Error("curvature discontinuity in token");
  return cfg;
}
function ggCurveConfig() {
  const cs = getComputedStyle(document.documentElement);
  return {
    curve: cs.getPropertyValue("--gg-shape-curve").trim().split(/\s+/).map(Number),
    run: Number(cs.getPropertyValue("--gg-shape-tangentRun")) || 1.6,
  };
}
function ggCornerControls(cfg) {
  const [a, b, c, d, e, f] = ggValidateShape(cfg).curve;
  return [[[0, 0], [1 - b, a], [1 - d, c], [1 - f, e]],
          [[1 - f, e], [1 - c, d], [1 - a, b], [1, 1]]];
}
function ggFitRadii(w, h, radius, cfg) {
  ggValidateShape(cfg);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 0 || h < 0)
    throw Error("invalid contour size");
  const r = (Array.isArray(radius) ? radius : [radius, radius, radius, radius]).map(Number);
  if (r.length !== 4 || r.some((x) => !Number.isFinite(x) || x < 0))
    throw Error("invalid contour radii");
  const [tl, tr, br, bl] = r.map((v) => v * cfg.run);
  const ratio = (dim, sum) => (sum ? dim / sum : 1);
  const fit = Math.min(1, ratio(w, tl + tr), ratio(w, bl + br), ratio(h, tl + bl), ratio(h, tr + br));
  return [tl, tr, br, bl].map((x) => x * fit);
}
function ggContinuousPath(w, h, radius, cfg) {
  const [tl, tr, br, bl] = ggFitRadii(w, h, radius, cfg), corners = ggCornerControls(cfg);
  const n = (v) => String(Math.round(v * 10000) / 10000);
  const point = ([x, y]) => n(x) + " " + n(y);
  let out = "M " + point([tl, 0]) + " L " + point([w - tr, 0]);
  const corner = (r, transform) => {
    if (!r) return;
    for (const part of corners)
      out += " C " + part.slice(1).map((p) => point(transform(p[0] * r, p[1] * r))).join(" ");
  };
  corner(tr, (x, y) => [w - tr + x, y]);
  out += " L " + point([w, h - br]);
  corner(br, (x, y) => [w - y, h - br + x]);
  out += " L " + point([bl, h]);
  corner(bl, (x, y) => [bl - x, h - y]);
  out += " L " + point([0, tl]);
  corner(tl, (x, y) => [y, tl - x]);
  return out + " Z";
}
function applyCurveToElement(el, radii) {
  const w = el.offsetWidth, h = el.offsetHeight;
  if (!w || !h) { el.style.clipPath = ""; return false; }
  let cfg;
  try { cfg = ggValidateShape(ggCurveConfig()); } catch { return false; }
  const r = radii.map((v) => Math.min(Math.max(0, v), w / 2, h / 2));
  if (!r.some((v) => v > 0)) { el.style.clipPath = ""; return true; }
  /* Capsules and circles already meet continuously; leave their native round shape. */
  const pill = Math.min(w, h) / 2;
  if (r.every((v) => v >= pill)) { el.style.clipPath = ""; return true; }
  el.style.clipPath = 'path("' + ggContinuousPath(w, h, r, cfg) + '")';
  return true;
}
function applyQrSquircle(root) {
  root.querySelectorAll(".qr-grid, .qr-item img").forEach((el) => {
    if (el.dataset.squircle) return;
    el.dataset.squircle = "1";
    const outline = el.querySelector(":scope > .qr-outline");
    const update = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) return;
      let cfg;
      try { cfg = ggValidateShape(ggCurveConfig()); } catch { return; }
      const cs = getComputedStyle(el);
      const r = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w / 2, h / 2);
      if (!r) return;
      el.style.clipPath = 'path("' + ggContinuousPath(w, h, [r, r, r, r], cfg) + '")';
      if (outline) {
        outline.setAttribute("viewBox", `0 0 ${w} ${h}`);
        const ir = Math.max(0, r - 1);
        outline.firstElementChild.setAttribute(
          "d", ggContinuousPath(w - 1, h - 1, [ir, ir, ir, ir], cfg));
        outline.firstElementChild.setAttribute("transform", "translate(0.5 0.5)");
      }
    };
    update();
    const ro = new ResizeObserver(() => {
      if (!el.isConnected) { ro.disconnect(); return; }
      update();
    });
    ro.observe(el);
  });
}
function qrBlock(showTitle = true) {
  /* Permanent codes: title + group number only, nothing dates. */
  const item = (src, title, groupNo) => {
    const sub = T.qrGroupNo(groupNo);
    return `
    <figure class="qr-item">
      <img src="${src}" alt="${esc(title)}" loading="lazy" draggable="false" data-err="qr">
      <figcaption><span class="qr-name">${esc(title)}</span><span class="qr-sub">${esc(sub)}</span></figcaption>
    </figure>`;
  };
  return `<div class="qr-block">
    ${showTitle ? `<div class="qr-head"><h3 class="qr-title">${esc(T.qrTitle)}</h3><p class="qr-save">${esc(T.qrSave)}</p></div>` : `<p class="qr-save qr-save-top">${esc(T.qrSave)}</p>`}
    <div class="qr-grid">
      ${item("/qr-qq-vanguard-group.jpg?v=407", T.qrQqVanguard, "799845369")}
      ${item("/qr-qq-user-group.jpg?v=407", T.qrQqUser, "1087351306")}
      ${item("/qr-douyin-user-group-group-496763808485.jpg?v=407", T.qrDouyinUserGroupGroup, "496763808485")}
      ${item("/qr-douyin-user-group-793669913088.jpg?v=407", T.qrDouyinUserGroup, "793669913088")}
      <svg class="qr-outline" aria-hidden="true"><path d=""/></svg>
    </div>
  </div>`;
}
/* first-login guide: once per account (local marker keyed by uid;
   no server-side flag exists, so a new device/browser may show it
   once more — settings always has the codes) */
function maybeShowFirstLoginGuide() {
  if (!auth.user || location.pathname !== "/" || sheetOpen) return;
  const seen = store.getArray("qrGuideSeenUids");
  if (seen.includes(auth.user.id)) return;
  store.set("qrGuideSeenUids", [...seen, auth.user.id].slice(-20));
  setTimeout(() => { if (!sheetOpen && currentView === "home") openGuide(); }, 700);
}
function maybeShowGuide() {
  if (store.get("guideSeen", false) === true) return;
  if (auth.user || store.getArray("history").length || store.getArray("later").length) {
    store.set("guideSeen", true); return;
  }
  if (location.pathname !== "/" || sheetOpen) return;
  setTimeout(() => { if (!sheetOpen) openGuide(); }, 700);
}

/* cards ---------- */
let channel = "recommend";
let feedMode = "home"; // home | author
let page = 0;
let hasMore = true;
let loadingFeed = false;
let loadingFeedChan = ""; /* v370 channel of the in-flight load */
let currentLoadPromise = null; /* v370 resolves when the in-flight load finishes */
/* v177 feed generation system: every home-feed load captures the
   generation + channel it started for. Entering an author/list feed
   (or a newer reset) bumps the generation, so a slow in-flight
   loadFeed that returns afterwards is discarded whole — it must
   never append home cards into the author feed or overwrite
   rendered/page/hasMore that the author feed now owns. */
let feedGen = 0;
function invalidateFeedLoad() {
  feedGen++;
  if (feedReloadQueued) { feedReloadQueued.resolve(); feedReloadQueued = null; }
  /* v394 queued per-channel reloads die with the home feed; loads
     already in flight may still stash into their own queue. */
  for (const q of reloadQueuedByChannel.values()) q.resolve(false);
  reloadQueuedByChannel.clear();
}
const rendered = new Set();
const itemByFull = new Map();
/* v394 per-channel queues (issue #80): every channel owns its
   items/cursor/seen/loading/error/updatedAt/scrollIndex in
   refresh-core state. Switching channels only moves the pointer;
   the DOM is rebuilt from the target channel's own handed items at
   its own scroll index, and a slow channel load neither clears nor
   blocks another channel. `rendered`/`page`/`hasMore` below are the
   live mirror of the CURRENT channel only. */
const channelQueues = RC.createChannelQueues();
window.__channelQueues = channelQueues; /* QA probe, read-only use */
const queueState = (chan) => channelQueues.get(chan || channel);
const feedBusy = () => MotionState.phase === "dragging" ||
  MotionState.phase === "settling" || !!GestureArbiter.owner ||
  document.body.classList.contains("feed-scrolling");
/* Reconcile a channel state with what is actually on screen:
   handed = pruned history + DOM cards + tail, in order; unhanded
   queue items keep their order behind them. Supplements that were
   inserted straight into the DOM join the handed region here. */
function snapshotChannel(chan) {
  const st = queueState(chan);
  if (feedMode !== "home" || (chan && chan !== channel)) return st;
  const cards = [...feedEl.querySelectorAll(".card[data-full]")];
  if (!cards.length && !prunedFeedItems.length) return st;
  const handed = [];
  const handedNames = new Set();
  const pushHanded = (it) => {
    if (it?.full_name && !handedNames.has(it.full_name)) {
      handedNames.add(it.full_name); handed.push(it);
    }
  };
  prunedFeedItems.forEach(pushHanded);
  cards.forEach((c) => pushHanded(itemByFull.get(c.dataset.full) ||
    { full_name: c.dataset.full, owner: c.dataset.full.split("/")[0],
      topics: [], channels: [st.channel] }));
  feedTailItems.forEach(pushHanded);
  const unhanded = st.items.slice(st.cursor)
    .filter((it) => !handedNames.has(it.full_name));
  st.items = [...handed, ...unhanded];
  st.cursor = handed.length;
  for (const it of handed) {
    st.seen.add(it.full_name); st.displayed.add(it.full_name);
  }
  const settledIdx = cards.findIndex((c) =>
    c.classList.contains("settled") || c.dataset.full === settledFull);
  const scrollIndex = prunedFeedItems.length +
    Math.max(0, settledIdx);
  RC.setScroll(st, Math.min(scrollIndex, handed.length - 1),
    cards[Math.max(0, settledIdx)]?.dataset.full || st.anchor);
  st.page = page; st.hasMore = hasMore;
  st.updatedAt = Date.now();
  window.__channelCache?.touch(st.channel, true); /* v433 LRU */
  return st;
}
/* Store a finished batch into a channel the user already left, so
   sliding back restores it instead of refetching (news loading
   slowly must not restart from zero on return). */
function stashChannelBatch(chan, items, more) {
  const st = queueState(chan);
  const handed = st.items.slice(0, st.cursor);
  const seenNames = new Set(handed.map((it) => it.full_name));
  let added = 0;
  for (const it of items || []) {
    if (!it?.full_name || seenNames.has(it.full_name)) continue;
    seenNames.add(it.full_name); handed.push(it); added++;
    st.seen.add(it.full_name); st.displayed.add(it.full_name);
    itemByFull.set(it.full_name, it);
  }
  if (!added) return st;
  const unhanded = st.items.slice(st.cursor)
    .filter((it) => !seenNames.has(it.full_name));
  st.items = [...handed, ...unhanded];
  st.cursor = handed.length;
  if (!st.anchor) RC.setScroll(st, 0, handed[0].full_name);
  st.hasMore = !!more; st.page = Math.max(1, st.page);
  st.loading = false; st.error = null; st.updatedAt = Date.now();
  return st;
}

/* v433 channel preload (keep-alive data layer): every channel's
   handed cards / scroll anchor / rendered set / page already live
   in its own queue state (v394); this layer adds the cache policy
   on top — timestamp + dirty flag per channel, idle prewarm of
   unvisited channels (neighbours, then recommend/following/news,
   then visit history), head-media decode, background-only refresh
   of dirty/stale caches, and a memory cap (recent channels keep
   full state, the rest keep only their first batch handed).
   Switching to a cached channel renders synchronously from the
   queue (tryRestoreChannel) — no skeleton, no await; the skeleton
   is only for a channel never visited and not prewarmed. */
const CHAN_CACHE_FULL_KEEP = 4;
const CHAN_CACHE_FIRST_BATCH = 12;
const CHAN_CACHE_STALE_MS = 5 * 60 * 1000;
const chanCacheMeta = new Map(); /* chan -> {ts,dirty,visited,lastUsed} */
const chanVisitHistory = [];
function chanMeta(chan) {
  if (!chanCacheMeta.has(chan))
    chanCacheMeta.set(chan, { ts: 0, dirty: false, visited: false,
      lastUsed: 0, prewarming: false, refreshing: false,
      decoded: new Set() });
  return chanCacheMeta.get(chan);
}
function touchChannelCache(chan, visited) {
  const m = chanMeta(chan);
  m.lastUsed = Date.now();
  if (visited) {
    m.visited = true;
    const i = chanVisitHistory.indexOf(chan);
    if (i >= 0) chanVisitHistory.splice(i, 1);
    chanVisitHistory.unshift(chan);
  }
  return m;
}
function markChannelDirty(chans, reason) {
  for (const chan of chans || []) {
    const m = chanMeta(chan);
    m.dirty = true; m.dirtyReason = reason || "";
  }
}
/* Active invalidation: drop the cached queue whole (following
   after a follow/unfollow or an identity change must never serve
   the previous set). The next entry rebuilds, or idle prewarm
   refills it in the background first. */
function invalidateChannelCache(chan, reason) {
  const st = channelQueues.peek(chan);
  if (st) {
    st.items = []; st.cursor = 0; st.scrollIndex = 0; st.anchor = "";
    st.displayed = new Set(); st.key = ""; st.page = 0;
    st.hasMore = true; st.error = null;
  }
  const m = chanMeta(chan);
  m.ts = 0; m.dirty = true; m.dirtyReason = reason || "";
  m.decoded.clear();
}
function channelCacheHas(chan) {
  const st = channelQueues.peek(chan);
  return !!(st && st.cursor > 0 &&
    st.items.slice(0, st.cursor).some((it) => it?.full_name));
}
/* Memory cap: the most recent CHAN_CACHE_FULL_KEEP channels (plus
   the one on screen) keep their full handed history; every other
   channel keeps only its first batch handed, so switching back
   still lands on content instantly. Unhanded pool queue entries
   are shared item references and stay for paging. */
function trimChannelCache() {
  const ranked = [...chanCacheMeta.entries()]
    .sort((a, b) => b[1].lastUsed - a[1].lastUsed)
    .map(([chan]) => chan);
  const keep = new Set(ranked.slice(0, CHAN_CACHE_FULL_KEEP));
  keep.add(channel);
  for (const chan of ranked) {
    if (keep.has(chan)) continue;
    const st = channelQueues.peek(chan);
    if (!st || st.cursor <= CHAN_CACHE_FIRST_BATCH) continue;
    const handed = st.items.slice(0, CHAN_CACHE_FIRST_BATCH);
    const unhanded = st.items.slice(st.cursor);
    st.items = [...handed, ...unhanded];
    st.cursor = handed.length;
    if (!handed.some((it) => it.full_name === st.anchor))
      RC.setScroll(st, 0, handed[0]?.full_name || "");
  }
}
/* v433 media pre-decode: the first two cards a cached channel
   will land on (anchor + next) decode their cover image off-DOM
   ahead of the switch, same decode-then-show mechanism as the
   v432 anti-flash enrichment, extended to the channel layer. */
function decodeChannelHeadMedia(chan) {
  const st = channelQueues.peek(chan);
  if (!st || document.hidden) return;
  const m = chanMeta(chan);
  const from = Math.max(0, st.scrollIndex || 0);
  for (const it of st.items.slice(from, from + 2)) {
    if (!it?.full_name || m.decoded.has(it.full_name)) continue;
    const url = it.kind === "news" ? it.image
      : carouselSlides(it).find((x) => x.t !== "video" && x.u)?.u;
    if (!url) continue;
    m.decoded.add(it.full_name);
    const im = new Image();
    im.src = mediaSrc(url);
    if (im.decode) im.decode().catch(() => {});
  }
}
/* Background refresh of a dirty/stale cache: new items only ever
   join behind the handed region (stash / silentRefresh tail), so
   the card on screen never moves, flashes or repeats. Failure
   keeps the old cache exactly as it was. */
async function refreshChannelInBackground(chan) {
  const m = chanMeta(chan);
  /* following may refill from actively-invalidated empty (v433);
     other channels only refresh an existing cache. */
  if (m.refreshing || (!channelCacheHas(chan) && chan !== "following"))
    return;
  m.refreshing = true;
  const before = channelQueues.peek(chan)?.cursor || 0;
  try {
    if (chan === "news") {
      const all = await loadNews().catch(() => []);
      const st = queueState(chan);
      const items = (all || []).filter((it) =>
        (newsCatFilter === "all" || it.category === newsCatFilter) &&
        !st.displayed.has(it.full_name) &&
        !notInterested.has(it.full_name)).slice(0, 16);
      if (items.length) stashChannelBatch(chan, items, true);
    } else if (chan === "following") {
      if (auth.state === "ready" && !auth.user) return;
      const res = await fetchTimeout("/api/following-feed", {}, 9000);
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      const st = queueState(chan);
      const items = (data.items || []).map(borrowFromPool).filter((it) =>
        it?.full_name && !st.displayed.has(it.full_name) &&
        !notInterested.has(it.full_name) &&
        !blockedAuthors.has(String(it.owner || "").toLowerCase()));
      if (items.length) stashChannelBatch(chan, items, false);
    } else if (chan === "gitcode") {
      const items = await fetchGitcodeFeedItems("AI").catch(() => []);
      if (items.length) stashChannelBatch(chan, items, false);
    } else {
      await loadFeedPool().catch(() => null);
      if (!feedPool) return;
      const st = queueState(chan);
      RC.silentRefresh(st,
        orderLocal(localItemsFor(chan), chan, sessionSeed),
        { preserveOrder: true, recentMode: "allow",
          recentSeen: seen, exclude: feedExcluded });
      if (RC.unhandedCount(st) > 0) st.hasMore = true;
    }
    m.ts = Date.now(); m.dirty = false;
    decodeChannelHeadMedia(chan);
    const added = (channelQueues.peek(chan)?.cursor || 0) - before;
    if (added > 0 && chan === channel && feedMode === "home")
      showRefreshNotice(added, "newOnly");
  } catch { /* old cache stays; next entry retries */ }
  finally { m.refreshing = false; }
}
/* Idle prewarm of one unvisited channel: pool channels compute
   their first batch from the local pool, news pulls loadNews,
   following pulls following-feed — all stashed into the channel
   queue so the first switch is a cache hit, not a load. A dirty
   cached channel refreshes in the background instead. */
async function prewarmChannel(chan) {
  const m = chanMeta(chan);
  if (m.prewarming || chan === channel) return;
  if (channelCacheHas(chan)) {
    if (m.dirty || Date.now() - m.ts > CHAN_CACHE_STALE_MS)
      await refreshChannelInBackground(chan);
    else decodeChannelHeadMedia(chan);
    return;
  }
  m.prewarming = true;
  try {
    if (chan === "news") {
      const all = await loadNews().catch(() => []);
      const items = (all || []).filter((it) =>
        (newsCatFilter === "all" || it.category === newsCatFilter) &&
        !notInterested.has(it.full_name)).slice(0, 16);
      if (items.length)
        stashChannelBatch(chan, items, (all || []).length > items.length);
    } else if (chan === "following") {
      if (auth.state === "ready" && !auth.user) return;
      const res = await fetchTimeout("/api/following-feed", {}, 9000);
      if (!res.ok) return; /* signed out / upstream: stay uncached */
      const data = await res.json().catch(() => ({}));
      const items = (data.items || []).map(borrowFromPool).filter((it) =>
        it?.full_name && !notInterested.has(it.full_name) &&
        !blockedAuthors.has(String(it.owner || "").toLowerCase()));
      if (items.length) stashChannelBatch(chan, items, false);
    } else if (chan === "gitcode") {
      const items = await fetchGitcodeFeedItems("AI").catch(() => []);
      if (items.length) stashChannelBatch(chan, items, false);
    } else {
      await loadFeedPool().catch(() => null);
      if (!feedPool) return;
      const st = ensureLocalQueue(chan);
      if (st.cursor === 0) {
        const batch = RC.take(st, CHAN_CACHE_FIRST_BATCH,
          { exclude: feedExcluded });
        for (const it of batch) itemByFull.set(it.full_name, it);
        if (batch.length && !st.anchor)
          RC.setScroll(st, 0, batch[0].full_name);
      }
      st.page = Math.max(1, st.page);
      st.hasMore = RC.unhandedCount(st) > 0;
    }
    if (channelCacheHas(chan)) {
      m.ts = Date.now(); m.dirty = false;
      touchChannelCache(chan, false);
      decodeChannelHeadMedia(chan);
      trimChannelCache();
    }
  } catch { /* prewarm is best-effort; entry loads normally */ }
  finally { m.prewarming = false; }
}
/* Prewarm priority: adjacent channels first, then the core
   channels (recommend/news), then visit history, then
   the rest of the visible strip. Weak network / data saver warms
   only the single next neighbour and spends nothing else. */
function channelPrewarmOrder() {
  const vis = visibleChannels();
  const idx = vis.indexOf(channel);
  const order = [];
  const push = (chan) => {
    if (chan && chan !== channel && vis.includes(chan) &&
        !order.includes(chan)) order.push(chan);
  };
  if (idx >= 0) { push(vis[idx + 1]); push(vis[idx - 1]); }
  for (const chan of CORE_CHANNEL_IDS) push(chan);
  for (const chan of chanVisitHistory) push(chan);
  for (const chan of vis) push(chan);
  return order;
}
let chanPrewarmScheduled = false, chanPrewarmRunning = false, chanPrewarmAgain = false;
function scheduleChannelPrewarm() {
  if (chanPrewarmRunning) { chanPrewarmAgain = true; return; }
  if (chanPrewarmScheduled) return;
  if (document.hidden || feedMode !== "home" ||
      currentView !== "home") return;
  chanPrewarmScheduled = true;
  const run = async () => {
    chanPrewarmScheduled = false;
    if (document.hidden || feedMode !== "home" ||
        currentView !== "home" || feedBusy()) {
      setTimeout(scheduleChannelPrewarm, 1200);
      return;
    }
    chanPrewarmRunning = true;
    try {
      const order = channelPrewarmOrder();
      /* v434 weak net still warms BOTH neighbours: a swipe either
         way must land on content, not a skeleton. */
      const list = weakNet() ? order.slice(0, 2) : order;
      for (const chan of list) {
        if (document.hidden || feedMode !== "home" ||
            currentView !== "home" || feedBusy()) {
          /* v434 interrupted prewarm resumes itself; breaking
             without a retry left far channels (Rust) unwarmed
             after any fast swipe sequence. */
          setTimeout(scheduleChannelPrewarm, 600);
          break;
        }
        await prewarmChannel(chan);
        window.__previewPrewarm?.(); /* v434 preview follows data */
        /* yield to idle between channels: prewarm never competes
           with scrolling or the first screen for the main thread */
        await new Promise((r) => {
          if (window.requestIdleCallback)
            requestIdleCallback(r, { timeout: 300 });
          else setTimeout(r, 60);
        });
      }
    } finally {
      chanPrewarmRunning = false;
      if (chanPrewarmAgain) { chanPrewarmAgain = false;
        scheduleChannelPrewarm(); }
    }
  };
  if (window.requestIdleCallback)
    requestIdleCallback(run, { timeout: 800 });
  else setTimeout(run, 300);
}
/* Hook surface for call sites outside this layer (auth, star,
   follow, pool): optional-chained so segment-extracting tests
   that stub neighbours never need the whole cache layer. */
window.__channelCache = { meta: chanCacheMeta,
  has: channelCacheHas, order: channelPrewarmOrder,
  prewarm: scheduleChannelPrewarm, touch: touchChannelCache,
  dirty: markChannelDirty, invalidate: invalidateChannelCache,
  refresh: refreshChannelInBackground,
  decode: decodeChannelHeadMedia, trim: trimChannelCache,
  metaOf: chanMeta };


/* Cover chain: OG first (complete 2:1), then README demo media, then a */
function coverSources(it) {
  const og = `https://opengraph.githubassets.com/1/${it.full_name}`;
  return [...new Set([og, safeMedia(it.media)].filter(Boolean))];
}
/* Smart media: README demo video/GIF/screenshots mined at pool build, */
/* Media quality gate (v33): banners/buttons/badges/low-info images */
const LOW_MEDIA = /(deploy-on|open-btn|open-in|button|badge|shields\.io|banner|header[-_]?image|sponsor|star-history|skillicons|\.svg([?#]|$)|scarf\.sh|buymeacoffee|ko-fi|patreon|discord\.com\/api\/guilds|pixel|tracking|analytics|(^|[\/_-])(logo|icon|favicon)([\/_.-]|$))/i;
/* Honest kind: demo/shot/arch only on explicit evidence in the URL */
function mediaKindOf(x) {
  const h = String(x?.u || "").toLowerCase();
  if (/(architecture|diagram|flowchart|pipeline|system[-_ ]?design|架构|流程图|原理图)/.test(h)) return "arch";
  if (/(^|[\/_.\- ])(demo|preview|showcase|walkthrough)([\/_.\- ]|$)|in action|录屏|演示|效果图|实机/.test(h)) return "demo";
  if (/(screenshot|screen[-_ ]?shot|screen[-_ ]?capture|screenshots|界面截图|应用截图|软件截图|(^|[\/_.\- ])screenshots?([\/_.\- ]|$)|(^|[\/_.\- ])(ui|dashboard)([\/_.\- ]|$)|界面|截图)/.test(h)) return "shot";
  return "image";
}
function mediaQuality(x) {
  if (!x || !x.u || LOW_MEDIA.test(x.u)) return -1;
  if (x.h && x.h <= 80) return -1;
  if (x.w && x.w < 240) return -1;
  if (x.w && x.h && (x.w / x.h > 4 || x.w / x.h < 0.25)) return -1;
  const k = x.k || mediaKindOf(x);
  let s = x.t === "video" ? 100 : x.t === "gif" ?
    (k === "demo" || k === "shot" || x.w >= 480 ? 90 : 56)
    : k === "demo" ? 80 : k === "shot" ? 60 : k === "arch" ? 45 : 55;
  if (x.w >= 800) s += 10; else if (x.w >= 480) s += 5;
  return s;
}
function mediaListOf(it) {
  const list = (Array.isArray(it.media_list) ? it.media_list : [])
    .filter(x => x && typeof x.u === "string")
    .map((x, i) => {
      const derived = mediaKindOf(x);
      /* stored demo/arch came from alt-text evidence; stored shot was */
      const k = derived === "image" && (x.k === "demo" || x.k === "arch" || x.k === "shot") ? x.k : derived;
      return { x: { ...x, k }, i, q: mediaQuality({ ...x, k }) };
    })
    .filter((r) => r.q >= 0)
    .sort((a, b) => b.q - a.q || a.i - b.i).map((r) => r.x);
  if (list.length) return list.filter((x,i) => list.findIndex(y => y.u === x.u) === i).slice(0, 6);
  if (it.media && mediaQuality({ u: it.media }) >= 0)
    return [{ t: /\.gif(\?|$)/i.test(it.media) ? "gif" : "img", u: it.media,
      k: mediaKindOf({ u: it.media }) }];
  return [];
}
function isGitcode(it) { return it?.source === "gitcode"; } /* v304 partition feed */
function repositoryURL(it) {
  if (it.kind === "news") return "";
  if (isGitcode(it)) return safeHref(it.url);
  const parts=String(it.full_name || "").split("/");
  if (parts.length!==2 || parts.some(x=>!x || /^\.{1,2}$/.test(x))) return "";
  return "https://github.com/"+parts.map(encodeURIComponent).join("/");
}
function repositoryLink(it) {
  const url=repositoryURL(it);
  if (!url) return "";
  const label=LANG==="zh"?"原仓库":"Repository";
  return `<a class="repo-origin" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${label} · ${esc(it.full_name)}"><span class="repo-origin-label">${label}<span class="repo-origin-arrow" aria-hidden="true"> ↗</span></span></a>`;
}
function openGitcodeOriginal(it) {
  const u = safeHref(it?.url);
  if (u) window.open(u, "_blank", "noopener");
}
function carouselSlides(it) {
  if (it.kind === "news") return it.image ? [{ t: "img", u: it.image, k: "news" }, { t: "info", k: "news-smart" }] : [{ t: "info", k: "news-smart" }];
  /* v304 GitCode cards never borrow a GitHub OG plate (same
     owner/repo on GitHub is a different project) */
  if (isGitcode(it)) return [{ t: "info", k: "smart" }];
  const og = { t: "img", u: `https://opengraph.githubassets.com/1/${it.full_name}`, k: "og" };
  const list = mediaListOf(it);
  /* v265 ONE smart plate (维护者真机 book-to-skill: 数据页/
     安装/它能做什么三张稀疏页每张空一半). What it does +
     data row + install command share one dense plate; the
     carousel keeps media, then this plate, then OG. */
  const smart = { t: "info", k: "smart" };
  if (list.length) return [...list.slice(0, 4), smart, og].slice(0, 6);
  /* no README visuals: smart plate first, never an empty cover */
  return [smart, og];
}
function mediaKindLabel(x) {
  /* v198 only informative kinds labelled; 配图/项目卡片/介绍 are
     internal taxonomy filler. Badge renderers hide empty label. */
  return x.t === "video" ? T.mediaVideo : x.t === "gif" ? T.mediaGif
    : x.k === "news" ? T.newsTag : x.k === "arch" ? T.mediaArch : x.k === "demo" ? T.mediaDemo
    : x.k === "shot" ? T.mediaShot : "";
}
/* v193 tag system: GitHub topics are author-written and include
   milestone junk ("100", "1000", "100-stars") that reads as nonsense
   chips. One filter for every surface (card/detail/discover):
   meaningful topic = slug with a letter, no bare numbers, no
   star/fork milestone segments. Smart tags dedupe against topics
   semantically (可自托管 chip + self-hosted topic = same claim). */
function meaningfulTopic(t) {
  const s = String(t || "").toLowerCase().trim();
  if (!/^[a-z0-9][a-z0-9-]{0,49}$/.test(s)) return false;
  if (/^\d+$/.test(s)) return false;
  if (!/[a-z]/.test(s)) return false;
  const seg = s.split("-");
  const stems = ["star", "stars", "starred", "stargazer", "stargazers", "fork", "forks", "follower", "followers", "download", "downloads", "commit", "commits"];
  if (seg.some((x) => /^\d+(k|m)?$/.test(x)) && seg.some((x) => stems.includes(x)))
    return false;
  /* v198 fused variants: 100starred, 1000star, 10k, hacktoberfest-2025 */
  if (/^\d+(k|m)?(stars?|starred|forks?|followers?|downloads?|commits?)$/.test(s)) return false;
  if (/^\d+(k|m)$/.test(s)) return false;
  if (/^hacktoberfest-?\d*$/.test(s)) return false;
  if (["stars", "stargazers", "new-star", "star-milestone"].includes(s)) return false;
  return true;
}
const SMART_TOPIC_DUP = {
  /* v200 narrowed: docker/tutorial/education original topics are
     facts, weak inference must not hide them */
  selfhost: ["self-hosted", "selfhosted"],
  beginner: ["beginner-friendly", "beginners"],
  opensource: ["mit", "apache-2.0", "gpl", "bsd", "mpl", "open-source", "opensource"],
  demo: ["demo", "live-demo", "playground"],
  deploy: ["one-click-deploy", "deploy"],
};
/* v197 near-duplicate topic groups: ai+ai-agents, awesome+awesome-list
   side by side read as filler. One per group; language topics that
   repeat the stats-row language drop too; event topics are junk. */
const TOPIC_GROUPS = [
  ["ai", "ai-agent", "ai-agents", "agent", "agents", "agentic-ai", "llm-agent", "llm-agents"],
  ["awesome", "awesome-list", "awesome-lists"],
  ["hacktoberfest"],
  ["algorithm", "algorithms", "algo"], ["data-structure", "data-structures"],
  ["machine-learning", "ml"], ["deep-learning", "dl"],
  ["open-source", "opensource"], ["self-hosted", "selfhosted"],
];
const LANG_TOPIC = { go: ["go", "golang"], python: ["python"], javascript: ["javascript", "js"],
  typescript: ["typescript", "ts"], rust: ["rust"], java: ["java"], "c++": ["cpp", "cplusplus"],
  "c#": ["csharp"], ruby: ["ruby"], php: ["php"], swift: ["swift"], kotlin: ["kotlin"] };
function displayTopics(it, smartKeys = []) {
  const dup = new Set(smartKeys.flatMap((k) => SMART_TOPIC_DUP[k] || []));
  const langDup = new Set(LANG_TOPIC[String(it.language || "").toLowerCase()] || []);
  const seen = new Set(), seenGroup = new Set();
  return (it.topics || []).filter((t) => {
    const s = String(t).toLowerCase();
    if (!meaningfulTopic(s) || dup.has(s) || seen.has(s) || langDup.has(s)) return false;
    const g = TOPIC_GROUPS.findIndex((grp) => grp.includes(s));
    if (g === 2) return false; /* event junk */
    if (g >= 0 && seenGroup.has(g)) return false;
    if (g >= 0) seenGroup.add(g);
    seen.add(s); return true;
  });
}
/* Smart tags with real evidence only — no invented claims.
   Returns {label, key} so topic dedupe knows which claim was made. */
function smartTagEntries(it) {
  const tags = [];
  const topics = new Set((it.topics || []).map((t) => t.toLowerCase()));
  const has = (...xs) => xs.some((x) => topics.has(x));
  /* v200 direct evidence only: docker/homelab alone is a toolchain
     claim, not self-hostable (17/19 pool triggers were weak);
     docker + compose/run install text corroborates */
  if (has("self-hosted", "selfhosted") ||
      (has("docker") && /docker\s+(compose|run)/i.test(it.install || "")))
    tags.push({ label: T.tagSelfHost, key: "selfhost" });
  if ((it.deploy || []).length) tags.push({ label: T.tagDeploy, key: "deploy" });
  if (it.homepage && homepageLabel(it.homepage) === T.linkDemo) tags.push({ label: T.tagDemo, key: "demo" });
  if (has("beginner-friendly", "beginners")) tags.push({ label: T.tagBeginner, key: "beginner" });
  /* v197 no 开源免费 smart tag: it occupied the first chip on 72%
     of cards (302/420 pool replay) saying nothing in a GitHub feed,
     license already shows in detail meta, and AGPL/LGPL/CC0 repos
     inconsistently lacked it. Active status likewise in freshness. */
  const seen = new Set();
  return tags.filter((x) => !seen.has(x.label) && seen.add(x.label)).slice(0, 3);
}
function wireCover(img, sources, onDone) {
  let i = 0;
  const tryNext = () => {
    if (i >= sources.length) { img.remove(); onDone?.(false); return; }
    img.src = sources[i++];
  };
  img.addEventListener("load", () => {
    if (img.naturalWidth > 0) { img.classList.add("loaded"); onDone?.(true); }
    else tryNext();
  });
  img.addEventListener("error", tryNext);
  tryNext();
}
/* v39: every media slide carries its OWN typographic fallback */
function slideFallbackHTML(it) {
  return `<div class="slide-fallback" aria-hidden="true"><span class="fb-owner">${esc(it.owner)}</span><span class="fb-name">${esc(it.name)}</span><span class="fb-hook">${esc(shortHook(it))}</span>${it.language ? `<span class="fb-lang">${esc(it.language)}</span>` : ""}</div>`;
}
/* v265 command tokens never split mid-token: each whitespace
   token (npx / skills / owner/repo-with-hyphens) is one nowrap
   unit, wrapping happens only between tokens. */
function cmdTokensHTML(cmd) {
  /* v293: a token wider than the code column (clone URL) splits
     at its own separators into nowrap segments that wrap between
     segments; ordinary tokens stay one atomic unit and move
     whole to the next line instead of breaking mid-token.
     Segment text concatenates back to the exact command. */
  const segs = (t) => {
    if (t.length <= 28) return [t];
    const parts = t.match(/[^/._:-]+[/._:-]?/g) || [t];
    const out = [];
    for (const p of parts) {
      if (out.length && (out[out.length - 1] + p).length <= 22)
        out[out.length - 1] += p;
      else if (p.length > 22) {
        for (let i = 0; i < p.length; i += 22) out.push(p.slice(i, i + 22));
      } else out.push(p);
    }
    return out;
  };
  return String(cmd || "").trim().split(/\s+/).filter(Boolean)
    .map((t) => segs(t)
      .map((s) => `<span class="cmd-tok">${esc(s)}</span>`).join(""))
    .join(" ");
}
function infoSlideHTML(x, it) {
  /* v265 one dense plate: what it does (junk-filtered summary,
     never the hook repeated), one data row, topics, install
     command in a full-width box with the copy button inside. */
  const does = (summaryRows(it).find(([k]) =>
    k === "它做什么" || k === "What it does") || [])[1] || cardSummary(it);
  const hook = hookPaint(it);
  /* v270 sparse-plate guard: suppressing a hook-like summary is
     right when the plate has a command to carry it, but with no
     command the plate collapsed to a label + meta row (parcel,
     coverage 14% in the screenshot gate). Content beats purity. */
  /* v271 density system: pool summaries got shorter, so the
     plate adapts to CONTENT amount, not just command presence.
     A hook-overlapping summary swaps in the next distinct real
     sentence (never an empty plate); a short summary is joined
     by the hook sentence; thin content gets the info-thin tier
     (bigger type/rhythm) whether or not a command is present. */
  const altDoes = summarySentences(it).find((t) => t.length >= 24 &&
    sentOverlap(t, hook) < 0.55 && sentOverlap(t, does) < 0.45) || "";
  let showDoes = does && sentOverlap(does, hook) > 0.5 ? (altDoes || does) : does;
  const wlen = (t) => [...String(t || "")].reduce((n, c) =>
    n + (c.charCodeAt(0) > 255 ? 1 : 0.5), 0);
  if (showDoes && wlen(showDoes) < 42 && hook &&
      sentOverlap(showDoes, hook) < 0.55)
    showDoes = LANG === "zh" ? hook + showDoes : hook + " " + showDoes;
  /* v304 no-does plate: every summary sentence deduped against
     the hook (frp/django: description IS the hook) left the
     plate label+meta+topics only, 25% covered on desktop.
     Content beats purity (v270): the hook carries the plate. */
  if (!showDoes && hook && !summaryJunk(hook)) showDoes = hook;
  const thin = !installCmd(it) || wlen(showDoes) < 96;
  const year = it.created_at ? new Date(it.created_at).getFullYear() : "";
  const home = (() => { try {
    return it.homepage ? new URL(it.homepage).hostname.replace(/^www\./, "") : "";
  } catch { return ""; } })();
  const meta = [
    `${fmt(it.stars)} ${T.save}`, `${fmt(it.forks)} ${T.fork}`,
    it.language || "", it.license ? `${it.license} License` : "",
    year ? (LANG === "zh" ? `${year} 年创建` : `Since ${year}`) : "",
    home,
  ].filter(Boolean);
  const chips = [...whoFor(it), ...displayTopics(it).slice(0, 5)]
    .filter((v, i, a) => a.indexOf(v) === i).slice(0, 6);
  const cmd = installCmd(it);
  return `<div class="info-slide info-smart${cmd ? "" : " info-sparse"}${thin ? " info-thin" : ""}">
    <span class="info-label">${ICONS.compass}${LANG === "zh" ? "项目速览" : "At a glance"}</span>
    ${!cmd && !chips.length ? `<p class="smart-name">${esc(it.owner)} / ${esc(it.name)}</p>` : "" /* v304/v305 content-poor plate (no command, no topics: torvalds/linux) carries its subject like the typographic cover; CSS shows it where the stage can carry it (wide + phone-tall + landscape), hides it where height is scarce */}
    ${showDoes ? `<p class="smart-does">${esc(showDoes)}</p>` : ""}
    <div class="smart-meta">${meta.map((m) => `<span>${esc(m)}</span>`).join("")}</div>
    ${chips.length ? `<div class="info-topics">${chips.map((t) => `<span class="topic-chip">${esc(t)}</span>`).join("")}</div>` : ""}
    ${cmd ? `<div class="install-cmd"><code data-install-cmd>${cmdTokensHTML(cmd)}</code>${copyBtnHTML("data-copy-install")}</div>` : ""}
    </div>`;
}
/* v438 (#138): news smart plate — the switchable second media
   slide (first when the story has no cover). Source/category/
   time + summary only; the headline stays single, below. */
function newsInfoSlideHTML(it) {
  const when = it.published ? relTime(it.published) : "";
  const brief = (it.summary || "").trim() ||
    (LANG === "zh" ? "打开看摘要与原文。" : "Open for the summary and original.");
  return `<div class="info-slide news-smart">
    <span class="info-label">${ICONS.compass}${LANG === "zh" ? "资讯速览" : "News brief"}</span>
    <p class="news-smart-summary">${esc(brief)}</p>
    <div class="news-smart-meta"><span>${esc(it.source)}</span><span>${esc(newsCatLabel(it))}</span>${when ? `<span>${esc(when)}</span>` : ""}</div>
    </div>`;
}
function slideHTML(x, first, it) {
  if (x.t === "info") return `<div class="slide slide-info${x.k === "news-smart" ? " news-smart-slide" : ""}">${x.k === "news-smart" ? newsInfoSlideHTML(it) : infoSlideHTML(x, it)}</div>`;
  if (x.t === "video") return `<div class="slide slide-demo">${slideFallbackHTML(it)}<video class="slide-media" src="${esc(mediaSrc(x.u))}" muted loop playsinline preload="${weakNet() ? "none" : "metadata"}" /* v185/v293 weak net: text first, no video bytes */ data-load="slide" data-err="slide"></video></div>`;
  /* #124: media keeps its source ratio on a neutral stage; no
     per-image blurred fill, so every slide shares one ground. */
  if (x.k === "news") return `<div class="slide slide-shot news-slide"><div class="slide-fallback news-fallback" aria-hidden="true"><span class="fb-owner">${esc(it.source)} · ${esc(T.newsTag)}</span></div><img class="slide-media news-img" src="${esc(mediaSrc(x.u))}" alt="" loading="lazy" decoding="async" data-load="news" data-err="slide"></div>`;
  return `<div class="slide${x.k === "og" ? " slide-og" : x.k === "demo" || x.t === "gif" ? " slide-demo" : " slide-shot"}">${slideFallbackHTML(it)}<img class="slide-media" src="${esc(mediaSrc(x.u))}" alt="" loading="lazy" decoding="async" data-load="slide" data-err="slide"></div>`;
}
function summarySources(it) {
  /* ordered by content language; summary_zh is a candidate only for
     Chinese content, and the summary field itself may be Chinese
     (19/420 pool items) so paragraph language decides, not the field */
  return contentLang() === "zh"
    ? [it.summary_zh, it.description, it.summary]
    : [it.description, it.summary];
}
/* v265 junk sentences stripped inside a paragraph too: a
   translation-note lead must not poison the whole summary_zh
   paragraph nor win as the card summary (book-to-skill). */
function stripJunkSentences(t) {
  const sents = String(t || "").match(/[^.!?。！？]+[.!?。！？]?/g) || [];
  if (sents.length < 2) return summaryJunk(t) ? "" : t;
  return sents.filter((s) => !summaryJunk(s)).join("").trim();
}
function cardSummary(it) {
  const paras = [];
  for (const raw of summarySources(it)) {
    for (const x of String(raw || "").split(/\n\s*\n/)) {
      const t = stripJunkSentences(plainMdText(x).replace(/\s+/g, " ").trim());
      const minLen = ["zh", "ja", "ko"].includes(textLang(t)) ? 20 : 40; /* CJK density */
      if (t.length >= minLen && !/https?:|\.io\b|\.com\b|其他项目|discord|learn more|official documentation/i.test(t) && !summaryJunk(t) && !summaryFragment(t))
        paras.push(t);
    }
  }
  const pref = contentLang();
  const strict = (x) => pref === "en"
    ? !/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(x) && textLang(x) === "en"
    : textLang(x) === pref;
  const para = paras.find(strict)
    || paras.find((x) => textLang(x) === pref)
    || paras.find((x) => !textLang(x)) || paras[0] || "";
  return cleanSummary(para).slice(0, 420);
}
/* Author row (feed + detail + desktop rail, one component): */
function authorRowHTML(it, cls = "", withFollow = true) {
  const self = auth.user &&
    auth.user.login.toLowerCase() === String(it.owner).toLowerCase();
  const following = followState(it.owner); /* v203 unknown paints unknown, never false */
  return `<div class="author-line ${cls}">
    <button class="meta-author" data-author="${esc(it.owner)}"${isGitcode(it) ? ` data-gitcode-url="${esc(safeHref(it.url))}"` : ""} aria-label="${esc(it.owner)}">
      ${avatarHTML(it.owner, it.avatar)}<span class="author-name">${esc(it.owner)}</span><span class="chev" aria-hidden="true">›</span>
    </button>
    ${withFollow ? "" : repositoryLink(it)}
    ${!withFollow || self || isGitcode(it) ? "" : `<button class="follow-pill${following ? " on" : following === null ? " unknown" : ""}" data-follow="${esc(it.owner)}" aria-pressed="${following === null ? "mixed" : following}">${following ? T.followingBtn : T.follow}</button>`}
  </div>`;
}
/* Rail top: author avatar (homepage entry) with Douyin-style + */
function railAuthorHTML(it) {
  const self = auth.user &&
    auth.user.login.toLowerCase() === String(it.owner).toLowerCase();
  const following = followState(it.owner); /* v203 */
  return `<div class="rail-author">
    <button class="rail-avatar-btn" data-author="${esc(it.owner)}"${isGitcode(it) ? ` data-gitcode-url="${esc(safeHref(it.url))}"` : ""} aria-label="${esc(it.owner)}">
      ${avatarHTML(it.owner, it.avatar, "avatar-rail")}
    </button>
    ${self || isGitcode(it) ? "" :
      `<button class="rail-plus${following ? " on" : following === null ? " unknown" : ""}" data-follow-plus="${esc(it.owner)}" aria-label="${following ? T.followingBtn : T.follow} ${esc(it.owner)}" aria-pressed="${following === null ? "mixed" : !!following}"><span class="fp-bar fp-h"></span><span class="fp-bar fp-v"></span></button>`}
  </div>`;
}
function refreshFollowBtns(login) {
  const following = followState(login); /* v203 tri-state paint */
  document.querySelectorAll(`[data-follow="${CSS.escape(login)}"]`).forEach((b) => {
    b.classList.toggle("on", following === true);
    b.classList.toggle("unknown", following === null);
    b.setAttribute("aria-pressed", following === null ? "mixed" : String(following));
    b.textContent = following ? T.followingBtn : T.follow;
  });
  document.querySelectorAll(`[data-follow-plus="${CSS.escape(login)}"]`)
    .forEach((b) => { /* v294 + morphs to check, never vanishes */
      b.classList.toggle("on", following === true);
      b.classList.toggle("unknown", following === null);
      b.setAttribute("aria-pressed", following === null ? "mixed" : String(following));
      b.setAttribute("aria-label", `${following ? T.followingBtn : T.follow} ${login}`);
    });
}
function wireAuthorRow(scope) {
  scope.querySelectorAll("[data-author]").forEach((el) =>
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      closeSheet();
      /* v304 GitCode author is not a GitHub login */
      if (el.dataset.gitcodeUrl) { window.open(el.dataset.gitcodeUrl, "_blank", "noopener"); return; }
      openProfile(el.dataset.author);
    }));
  scope.querySelectorAll("[data-follow]").forEach((el) =>
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleFollow(el.dataset.follow);
    }));
  scope.querySelectorAll("[data-follow-plus]").forEach((el) =>
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleFollow(el.dataset.followPlus);
    }));
}
function cardHTML(it) {
  const smartEntries = smartTagEntries(it);
  const topics = displayTopics(it, smartEntries.map((x) => x.key)).slice(0, 3);
  const slides = carouselSlides(it);
  const smart = smartEntries.map((x) => x.label);
  return `
  <div class="card-inner">
    <div class="media" data-act="detail" role="button" tabindex="0" aria-label="${esc(T.detailLabel)} ${esc(it.full_name)}">
      <div class="carousel">${slides.map((x, i) => slideHTML(x, i === 0, it)).join("")}</div>
      ${slides.length > 1 ? `<span class="media-badge">${esc(mediaKindLabel(slides[0]))}</span>
      <div class="carousel-dots">${slides.map((_, i) => `<span class="dot${i === 0 ? " on" : ""}"></span>`).join("")}</div>` : ""}
    </div>
    <div class="card-info">
      ${authorRowHTML(it, "", false)}
      <h2 class="repo-title${String(it.name).length > 18 ? " repo-title-long" : ""}" data-act="detail" role="button" tabindex="0">${esc(it.name).replace(/([_-])/g, "$1<wbr>")}</h2>
      <p class="hook">${esc(hookPaint(it))}</p>
      ${(() => { const s = cardSummary(it), h = hookPaint(it);
        /* v261 hook/summary dedupe by overlap (was 24-char prefix:
           Stirling hook repeated inside summary and both showed,
           pushing stats/tags off the bottom) */
        return !s || sentOverlap(s, h) > 0.5
          ? "" : `<p class="card-summary">${esc(s)}</p>`; })()}
      <div class="stats">
        ${isGitcode(it) ? `<span class="source-label">GitCode</span>` : (() => { const sl = { mentioned: T.srcMentioned, following: T.srcFollowing, related: T.srcRelated }[it.source_label] || ""; /* v385 live/fresh labels removed: redundant, old repos read as new */ return it.source_label && sl ? `<span class="source-label">${esc(sl)}</span>` : ""; })()}
        <span class="stat-star">${ICONS.star}<span data-star-count="${esc(it.full_name)}">${fmt(it.stars)}</span></span>
        <span class="stat-fork">${ICONS.fork}<span data-fork-count="${esc(it.full_name)}">${fmt(it.forks)}</span></span>
        ${it.language ? `<span><span class="lang-dot"></span>${esc(it.language)}</span>` : ""}
        ${needsTranslate(shortHook(it) + " " + cardSummary(it)) ? trToggleHTML() : ""}
      </div>
      ${(() => { /* v136 tags: whole tags within width budget, never clipped */
        const all = [...smart.slice(0,1).map(t=>({t,smart:1})), ...topics.filter(t=>t.length<=20).map(t=>({t}))];
        const picked = []; let budget = 34;
        for (const x of all) { const w = x.t.length + 4; if (w > budget) continue; budget -= w; picked.push(x); if (picked.length >= 3) break; }
        return picked.length ? `<div class="topic-row">${picked.map(x => x.smart
          ? `<span class="smart-chip">${esc(x.t)}</span>`
          : `<button class="topic-chip" data-topic="${esc(x.t)}">${esc(x.t)}</button>`).join("")}</div>` : "";
      })()}
    </div>
  </div>
  <div class="rail-actions">
    ${railAuthorHTML(it)}
    <button class="rail-btn act-star" aria-label="${T.save}"><span class="circle"><span class="rail-icon">${ICONS.starOutline}</span></span><span class="label rail-count" data-star-count="${esc(it.full_name)}">${fmt(it.stars)}</span></button>
    <button class="rail-btn act-fork" aria-label="${T.fork}"><span class="circle"><span class="rail-icon">${ICONS.fork}</span></span><span class="label rail-count" data-fork-count="${esc(it.full_name)}">${fmt(it.forks)}</span></button>
    ${LEGACY_NATIVE_FEATURES ? `<button class="rail-btn act-comment" aria-label="${T.comments}"><span class="circle"><span class="rail-icon">${ICONS.comment}</span></span><span class="label rail-count" data-comment-count="${esc(commentKey(it))}">${T.comments}</span></button>` : ""}
    <button class="rail-btn act-share" aria-label="${T.share}"><span class="circle"><span class="rail-icon">${ICONS.share}</span></span><span class="label">${T.share}</span></button>
  </div>`;
}
function refreshStarBtn(card) {
  const full = card.dataset.full;
  const btn = card.querySelector(".act-star");
  if (!btn || !full) return;
  const state = starState(full); /* v203 unknown != unstarred */
  const on = state === true;
  btn.classList.toggle("starred", on);
  btn.classList.toggle("unknown", state === null);
  btn.setAttribute("aria-pressed", state === null ? "mixed" : String(on));
  btn.querySelector(".rail-icon").innerHTML = on ? ICONS.star : ICONS.starOutline;
  const it = itemByFull.get(full);
  const cnt = btn.querySelector(".rail-count");
  if (cnt && it) cnt.textContent = fmt(it.stars); /* v180 optimistic count visible */
  repaintStar(full);
}
/* v192 detail/rail star repaint independent of a feed card: from
   search/profile/history the repo may not be in the feed, and the
   button used to keep showing the opposite state. */
function repaintStar(full) {
  const state = starState(full); /* v203 */
  const on = state === true;
  document.querySelectorAll("#drStar, #detailStar").forEach((b) => {
    if (b.dataset.full && b.dataset.full !== full) return;
    b.innerHTML = `${on ? ICONS.star : ICONS.starOutline}${T.save}`;
    b.classList.toggle("unknown", state === null);
    b.setAttribute("aria-pressed", state === null ? "mixed" : String(on));
  });
  document.querySelectorAll(`.card[data-full="${CSS.escape(full)}"] .act-star`).forEach((btn) => {
    btn.classList.toggle("starred", on);
    btn.classList.toggle("unknown", state === null);
    btn.setAttribute("aria-pressed", state === null ? "mixed" : String(on));
    const icon = btn.querySelector(".rail-icon");
    if (icon) icon.innerHTML = on ? ICONS.star : ICONS.starOutline;
  });
  /* v200 every surface, one source (itemByFull) */
  const canon = itemByFull.get(full);
  if (canon) document.querySelectorAll(
      `[data-star-count="${CSS.escape(full)}"]`).forEach((el) => {
    el.textContent = fmt(canon.stars);
  });
}
function repaintFork(full) {
  const canon = itemByFull.get(full);
  if (canon) document.querySelectorAll(
      `[data-fork-count="${CSS.escape(full)}"]`).forEach((el) => {
    el.textContent = fmt(canon.forks);
  });
}
/* v117 content-density system: one score from real text volume */
function densityClass(it) {
  const text = it.kind === "news"
    ? `${it.title || ""} ${it.summary || ""}`
    : `${it.name || ""} ${shortHook(it)} ${cardSummary(it)} ${(it.topics || []).join(" ")}`;
  const n = text.length;
  return n < 150 ? "density-sparse" : n > 280 ? "density-dense" : "density-normal";
}

/* v385 README media restore: live/fresh supplement items arrive
   with media_list=[] (normalizeRepo, no enrich), so their cover
   collapsed to smart plate + OG even when the README has demo
   video/GIF/screenshots. On settle, fetch the README once
   (fetchReadmeMd dedupes/caches), extract media, repaint the
   carousel in place. Pool items without media get the same
   second chance. No media in README = smart+OG stays. */
const cardMediaTried = new Set();
function enrichCardMedia(card, it) {
  if (!card?.isConnected || !it || it.kind === "news" || isGitcode(it)) return;
  if (mediaListOf(it).length || cardMediaTried.has(it.full_name)) return;
  if (document.hidden || !navigator.onLine || weakNet()) return;
  cardMediaTried.add(it.full_name);
  fetchReadmeMd(it).then(async (got) => {
    if (!got?.md || !card.isConnected) return;
    /* v391 smart-media landing must not rebuild the media DOM
       under a live swipe: retry once the gesture finishes. */
    if (MotionState.busy() || GestureArbiter.owner || card.querySelector(".dragging, .snapping")) {
      cardMediaTried.delete(it.full_name);
      setTimeout(() => enrichCardMedia(card, it), 600);
      return;
    }
    const list = extractMediaClient(got.md, it.full_name, it.default_branch || "main", got.name);
    if (!list.length) return;
    /* #124 anti-flash: decode the first enriched image off-DOM and
       only then swap the carousel once, so the smart plate is never
       replaced by an empty stage that pops in a beat later. A slow
       image must not strand the upgrade: 2.5s cap, then swap. */
    if (list[0].t !== "video" && list[0].u) {
      await Promise.race([
        new Promise((res) => {
          const im = new Image();
          im.onload = im.onerror = () => res();
          im.src = mediaSrc(list[0].u);
          if (im.decode) im.decode().then(res, res);
        }),
        new Promise((res) => setTimeout(res, 2500)),
      ]);
      if (!card.isConnected) return;
      if (MotionState.busy() || GestureArbiter.owner || card.querySelector(".dragging, .snapping")) {
        cardMediaTried.delete(it.full_name);
        setTimeout(() => enrichCardMedia(card, it), 600);
        return;
      }
    }
    it.media_list = list; it.media = list[0].u;
    const media = card.querySelector(".media");
    if (!media) return;
    const slides = carouselSlides(it);
    media.innerHTML = `<div class="carousel">${slides.map((x, i) => slideHTML(x, i === 0, it)).join("")}</div>`
      + (slides.length > 1 ? `<span class="media-badge">${esc(mediaKindLabel(slides[0]))}</span><div class="carousel-dots">${slides.map((_, i) => `<span class="dot${i === 0 ? " on" : ""}"></span>`).join("")}</div>` : "");
    card.classList.remove("cover-typo");
    wireCarousel(card, it);
    if (card.classList.contains("settled")) resumeSettledVideo();
  }).catch(() => {});
}
function makeCard(it) {
  const card = document.createElement("section");
  /* v121: no README visuals = typographic-cover card; its stage is */
  card.className = "card " + densityClass(it)
    + ((it.kind !== "news" && !mediaListOf(it).length) ? " cover-typo" : "");
  card.dataset.full = it.full_name;
  card.style.setProperty("--lang", LANG_COLORS[it.language] || "#8a8a8a");
  if (it.kind === "news") {
    card.innerHTML = newsCardHTML(it);
    wireNewsCard(card, it);
  } else {
    card.innerHTML = cardHTML(it);
    wireCarousel(card, it);
    refreshStarBtn(card);
    wireCard(card, it);
  }
  card.inert = true; /* v183 until observer settles it */
  observer.observe(card);
  return card;
}
/* Horizontal media carousel inside the 2:1 cover: scroll-snap track, */
/* v111 image size system: stage aspect follows the current slide's */
function stageAspect(media, slide) {
  /* v256 ONE plate size: stage aspect fixed 3/2 for every slide
     kind and every card (was natural/OG/info-varying — plate size
     jumped card to card). Contain + ambient fill letterboxes. */
  if (!media || media.dataset.stageFixed) return; /* v452: same value write recalced the whole card subtree */
  media.style.setProperty("--stage-ar", "1.5");
  media.dataset.stageFixed = "1";
}
/* v184 carousel single scheduler: ONE timer for the whole feed.
   It polls at 600ms only while the settled card cannot run
   (sheet/hidden/held/manual-pause), otherwise sleeps the exact
   dwell, rechecks (v180+v183 inner dwell rechecks), advances. */
let carouselTimer = 0;
function kickCarousel(delay = 600) {
  clearTimeout(carouselTimer);
  carouselTimer = setTimeout(carouselTick, delay);
}
function carouselTick() {
  const card = feedEl.querySelector(".card.settled");
  const st = card?._car;
  if (!st || !st.canRun()) { kickCarousel(600); return; }
  carouselTimer = setTimeout(() => {
    if (st.canRun() && feedEl.querySelector(".card.settled") === card)
      st.advance();
    kickCarousel(600);
  }, st.dwell());
}
function mediaDestination(start, current, width, count, velocity, cancelled) {
  const origin = Math.round(start / width);
  const travel = current - start;
  // A fling chooses a direction from the origin, never adds an extra
  // page to a drag that has already crossed the midpoint.
  const delta = cancelled ? 0 : Math.abs(velocity) > 0.45
    ? -Math.sign(velocity) : Math.abs(travel) >= width * 0.35 ? Math.sign(travel) : 0;
  return Math.max(0, Math.min(count - 1, origin + delta));
}
function wireCarousel(card, it) {
  const media = card.querySelector(".media");
  const track = card.querySelector(".carousel");
  const slides = carouselSlides(it);
  const dots = [...card.querySelectorAll(".carousel-dots .dot")];
  const badge = card.querySelector(".media-badge");
  /* v39: settle every slide's fallback state, incl. cache hits that */
  track.querySelectorAll("img.slide-media").forEach((img) => {
    if (!img.complete) return;
    const slide = img.closest(".slide");
    if (img.naturalWidth) mediaLoaded({target:img});
    else slide.classList.add("slide-broken");
  });
  track.querySelectorAll("video.slide-media").forEach((vid) => {
    if (vid.readyState >= 2) mediaLoaded({target:vid});
  });
  const syncBadge = (idx) => {
    if (!badge) return;
    const label = mediaKindLabel(slides[idx]);
    if (badge.textContent !== label) badge.textContent = label;
    const el = track.children[idx];
    badge.classList.toggle("show", !!label &&
      el?.classList.contains("slide-loaded"));
  };
  syncBadge(0);
  track.children[0]?.classList.add("slide-on"); /* v250 current covers neighbour edge */
  let carIdx = 0;
  const syncAsset = () => {
    /* v452: no scrollLeft/clientWidth read here — image load events
       fire mid-swipe and each read forced synchronous layout. The
       scroll handler already tracks the current slide in carIdx.
       No index guard: a neighbour slide loading first must not
       poison the badge for the current slide (QA catch); syncBadge
       and stageAspect both no-op on unchanged state. */
    syncBadge(carIdx); stageAspect(media, track.children[carIdx]);
  };
  track.addEventListener("load", syncAsset, true);
  track.addEventListener("loadeddata", syncAsset, true);
  if (slides.length < 2) return;
  let raf = 0;
  track.addEventListener("scroll", () => {
    media.dataset.swipedAt = String(Date.now());
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const idx = Math.min(slides.length - 1,
        Math.max(0, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
      if (idx === carIdx) return; /* v452: same slide, zero DOM writes per frame */
      dots[carIdx]?.classList.remove("on"); dots[idx]?.classList.add("on");
      track.children[carIdx]?.classList.remove("slide-on");
      track.children[idx]?.classList.add("slide-on");
      carIdx = idx;
      syncBadge(idx);
      /* v183 judge by SLIDE index, not video index: with info/OG
         slides mixed in, the Nth video is rarely the Nth slide. */
      track.querySelectorAll("video").forEach((v) => {
        const mine = v.closest(".slide") === track.children[idx];
        if (mine && card.classList.contains("settled") &&
            !sheetOpen && currentView === "home" && !document.hidden && !reducedMotion)
          v.play().catch(() => {});
        else if (!v.paused) v.pause();
      });
      stageAspect(media, track.children[idx]);
      // preload the next slide so swiping never lands on blank
      const next = track.children[idx + 1]?.querySelector("img");
      if (next && next.loading === "lazy") next.loading = "eager";
    });
  }, { passive: true });
  /* smart auto-carousel: image 3.5s, GIF one pass (~4.5s), video on.
     v184 single scheduler: every card used to own a 600ms polling
     timer chain (28+ timers waking forever, pruned cards included
     until disconnect). Cards now only register state; ONE global
     timer drives the settled card. */
  let pauseUntil = 0, held = false, motionId = 0; /* v183 focus/hover hold */
  card.addEventListener("focusin", () => { held = true; });
  card.addEventListener("focusout", (e) => {
    if (!card.contains(e.relatedTarget)) { held = false; pauseUntil = Date.now() + 1500; }
  });
  media.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") held = true;
  });
  media.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") { held = false; pauseUntil = Date.now() + 1500; }
  });
  const curIdx = () => carIdx; /* v452: tracked by scroll handler; reading scrollLeft here forced layout in dwell/advance */
  /* v184 registered state for the single carousel scheduler */
  card._car = {
    canRun: () => card.isConnected && card.classList.contains("settled") &&
      !document.hidden && !held && Date.now() >= pauseUntil &&
      currentView === "home" && !sheetOpen && !reducedMotion &&
      /* v391 smart-image switching yields to the one motion
         machine: no auto-advance while a channel swipe, its
         settle, or its commit-load owns the screen, and none
         while any gesture holds the arbiter. Its scroll event
         used to write ambient colour against the pager blend. */
      MotionState.phase === "idle" && !GestureArbiter.owner, /* v135+v183 carousel pauses under sheet/other views/focus/hover */
    dwell: () => {
      const idx = curIdx(), x = slides[idx];
      const vid = track.children[idx]?.querySelector("video");
      /* v127 dwell system: stay by content, not one fixed beat — */
      const chars = (track.children[idx]?.textContent || "").trim().length;
      return x.t === "video" ? Math.min(20000, Math.max(3500, (vid?.duration || 6) * 1000))
        : x.t === "gif" ? 4500
        : x.t === "info" ? Math.min(9000, 3000 + chars * 28)
        : x.k === "og" ? 2800
        : x.k === "arch" ? 5200 : 3800; /* v135 dwell reads k, not t */
    },
    advance: () => {
      const cur = curIdx(), epoch = ++motionId;
      if (cur >= slides.length - 1) { /* v205 wrap crossfades, never hard-cuts; no rewind replay */
        if (reducedMotion) track.scrollTo({ left: 0, behavior: "auto" });
        else { track.style.transition = "opacity 240ms var(--ease-smooth)";
          track.style.opacity = "0";
          setTimeout(() => {
            if (epoch !== motionId) return;
            if (card._car?.canRun() && track.isConnected)
              track.scrollTo({ left: 0, behavior: "instant" });
            track.style.opacity = "";
            setTimeout(() => { if (epoch === motionId) track.style.transition = ""; }, 260);
          }, 250);
        }
      }
      else track.scrollTo({ left: (cur + 1) * track.clientWidth, behavior: "smooth" });
    },
  };
  kickCarousel();
  /* v127 manual carousel drag (维护者: 图片滑不动): native h-scroll was */
  let drag = null;
  track.addEventListener("pointerdown", (e) => {
    /* Single-slide media has nothing to switch: never claim the
       touch, the channel pager owns horizontal swipes there. */
    if (slides.length <= 1) return;
    if (drag || e.pointerType === "mouse" || e.isPrimary === false ||
        MotionState.owner === "channel") return;
    motionId++;
    track.style.opacity = ""; track.style.transition = "";
    track.classList.remove("snapping");
    track.scrollTo({ left: track.scrollLeft, behavior: "instant" });
    /* Gesture partition: a multi-slide carousel belongs to image
       switching for the whole touch, edges included. */
    pauseUntil = Date.now() + 7000;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sl: track.scrollLeft, horiz: false, t0: performance.now(), lx: e.clientX, vel: 0, samples: [{x:e.clientX,t:performance.now()}] };
  }, { passive: true });
  track.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const t = e;
    let dx = t.clientX - drag.x; const dy = t.clientY - drag.y;
    if (!drag.horiz) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
      /* Direction lock never transfers: once this touch locks
         horizontal on a multi-slide carousel it owns it to
         release, rubber-banding at the first/last slide instead
         of handing the same touch to the channel pager. */
      /* v391 a failed claim means another gesture owns this
         touch (channel pager): decline, never drag anyway. */
      if (!GestureArbiter.steal("carousel", drag.id)) { drag = null; return; }
      drag.horiz = true; drag.x = t.clientX; drag.sl = track.scrollLeft; /* v136 lock compensation: no jump */
      dx = 0; /* v179: dx was pre-reset — lock frame jumped a full dx then back */
      track.classList.add("dragging");
      try { track.setPointerCapture(e.pointerId); } catch {}
    }
    e.preventDefault();
    const now = performance.now();
    drag.samples.push({x:t.clientX,t:now});
    while (drag.samples.length>2 && now-drag.samples[0].t>100) drag.samples.shift();
    drag.vel = GestureArbiter.velocityX(drag.samples)/1000;
    drag.lx = t.clientX; drag.t0 = now;
    let target = drag.sl - dx;
    const max = (slides.length - 1) * track.clientWidth;
    if (target < 0) target *= 0.35; else if (target > max) target = max + (target - max) * 0.35; /* rubber band */
    track.scrollLeft = target;
    media.dataset.swipedAt = String(Date.now());
  }, { passive: false });
  const endDrag = (e) => {
    if (!drag) return;
    if (e && e.pointerId !== drag.id) return;
    /* Real touch implicitly captures the pointer to the slide child;
       setPointerCapture(track) then fires lostpointercapture on that
       child and it bubbles here. That is the capture arriving, not
       the gesture ending: only the track losing capture cancels. */
    if (e?.type === "lostpointercapture" && e.target !== track) return;
    /* v179: held still then released must not fling on stale velocity */
    const { id, horiz, sl, t0: lastMove, vel: speed } = drag;
    drag = null;
    GestureArbiter.release("carousel", id);
    if (!horiz) return;
    const epoch = ++motionId;
    const cancelled = e?.type !== "pointerup";
    const vel = cancelled || performance.now() - lastMove > 80 ? 0 : speed;
    media.dataset.swipedAt = String(Date.now());
    const width = Math.max(1, track.clientWidth);
    const idx = mediaDestination(sl, track.scrollLeft, width, slides.length, vel, cancelled);
    track.classList.add("snapping");
    track.classList.remove("dragging");
    if (reducedMotion || !track.isConnected) {
      track.scrollLeft = idx * width; track.classList.remove("snapping"); return;
    }
    /* v387 apple-motion snappy, release velocity inherited
       (scrollLeft moves opposite the finger), interruptible. */
    const from = track.scrollLeft, to = idx * track.clientWidth;
    const step = springStepper("snappy", from, to,
      Math.max(-2500, Math.min(2500, -vel * 1000)));
    let last = performance.now(); const t0 = last;
    const tick = (now) => {
      if (epoch !== motionId || !track.isConnected) return;
      const dt = Math.min(0.032, (now-last)/1000); last = now;
      const {x, v} = step(dt); track.scrollLeft = x;
      if ((Math.abs(x-to)>0.5 || Math.abs(v)>8) && now-t0<900) requestAnimationFrame(tick);
      else { track.scrollLeft = to; track.classList.remove("snapping"); }
    };
    requestAnimationFrame(tick);
  };
  track.addEventListener("pointerup", endDrag, { passive: true });
  track.addEventListener("pointercancel", endDrag, { passive: true });
  track.addEventListener("lostpointercapture", endDrag, { passive: true });
  track.addEventListener("wheel", () => { pauseUntil = Date.now() + 7000; }, { passive: true });
}
function skeletonCard(hint) {
  /* v296 loading B fixed (维护者选定): serif gitgit breathing + thin arc,
     no skeleton blocks, no page frame. Class stays .skeleton so every
     existing clear-on-first-cards path keeps working. */
  const card = document.createElement("section");
  card.className = "card skeleton load-b-card";
  card.setAttribute("role", "status");
  card.setAttribute("aria-live", "polite");
  card.setAttribute("aria-busy", "true");
  card.setAttribute("aria-label", hint || T.loading);
  card.innerHTML = `
    <div class="load-b" aria-hidden="true">
      <span class="load-b-brand">gitgit</span>
      <span class="load-b-hint">${esc(hint || T.loading)}</span>
      <span class="load-b-arc"></span>
    </div>`;
  return card;
}
/* v438: skeleton leaves as a crossfade over the pure ground —
   fixed overlay fades while the first cards paint beneath it,
   so loading never hard-cuts to content. Reduced motion and
   already-leaving skeletons remove immediately. */
function clearSkeletons() {
  feedEl.querySelectorAll(".skeleton").forEach((x) => {
    if (reducedMotion || x.classList.contains("skeleton-leaving")) { x.remove(); return; }
    x.classList.add("skeleton-leaving");
    x.setAttribute("aria-hidden", "true");
    document.body.appendChild(x);
    /* v440: the removal clock starts only once the fade does.
       Cold-start commit work can starve the double rAF for
       200ms+ (over 600ms on slow CPUs); a timer armed here would
       remove the overlay before opacity ever moved — a hard cut.
       The fallback only starts the fade if frames never arrive,
       so removal always trails a full 260ms transition. */
    const startFade = () => {
      if (x.classList.contains("skeleton-gone")) return;
      x.classList.add("skeleton-gone");
      setTimeout(() => x.remove(), 300);
    };
    requestAnimationFrame(() => requestAnimationFrame(startFade));
    setTimeout(startFade, 1500);
  });
}
/* v383 following states: one classifier for every following-feed
   outcome so 403/422/429, partial, bad data and a truly empty
   following list never collapse into "check your connection" or
   "you follow nobody". Pure: tests extract and run it directly. */
function followingFeedState(status, data) {
  const retryAfter = Number.isFinite(data?.retry_after) && data.retry_after > 0
    ? Math.ceil(data.retry_after) : 0;
  if (status === 401) return { kind: "signed-out" };
  if (status === 429 || (status < 200 || status >= 300) && data?.rate_limited === true)
    return { kind: "rate-limited", retryAfter };
  if (status === 403) return { kind: "forbidden" };
  if (status < 200 || status >= 300) return { kind: "upstream" };
  if (!Array.isArray(data?.items)) return { kind: "bad-data" };
  if (data.items.length) return { kind: "items", partial: data.partial === true };
  if (data.partial === true || data.rate_limited === true)
    return { kind: "partial-empty", retryAfter };
  if (data.has_following === false) return { kind: "no-following" };
  /* has_following true, or an older server that does not say:
     never claim the user follows nobody without the boolean. */
  return { kind: "no-works" };
}
function followingStateMessage(state) {
  if (state.kind === "rate-limited") return T.followingRate(state.retryAfter || 0);
  if (state.kind === "forbidden") return T.followingForbidden;
  if (state.kind === "bad-data") return T.followingBadData;
  if (state.kind === "partial-empty") return T.followingPartialEmpty;
  if (state.kind === "no-works") return T.followingNoWorks;
  if (state.kind === "no-following") return T.followingEmpty;
  return T.followingUpstream;
}
function feedErrorCard(message) {
  const card = document.createElement("section");
  /* v304 error joins B1: same brand/hint group, theme-token text
     (old error text was fixed white 75% — invisible on light) */
  card.className = "card skeleton load-b-card";
  card.innerHTML = `
    <div class="load-b load-b-error" role="alert">
      <span class="load-b-brand" aria-hidden="true">gitgit</span>
      <span class="load-b-hint load-b-error-hint">${esc(message || T.loadFail)}</span>
      <button class="load-b-retry" type="button">${esc(T.retry)}</button>
    </div>`;
  card.querySelector(".load-b-retry").addEventListener("click", () => loadFeed(true));
  return card;
}


/* v422 (#120): content-driven ambient colour removed. The page
   ground is the flat semantic theme surface (pure white / pure
   black via --amb-* fixed in CSS); nothing samples cover media,
   blends palettes or writes background colours per frame.
   MotionState remains the one gesture/loading state machine:
   dragging / settling / commit-loading freeze carousel advance
   and feed resets, and finish flushes deferred loads once. */
const MotionState = {
  phase: "idle", /* idle | dragging | settling | loading */
  progress: 0, owner: null, gen: 0,
  begin(owner) {
    this.gen++; this.owner = owner; this.phase = "dragging";
    this.progress = 0;
    return this.gen;
  },
  finish(commit) {
    this.phase = "idle"; this.owner = null; this.progress = 0;
    /* v391 loads deferred during the gesture run now, once. */
    window.__flushDeferredLoad?.();
  },
  busy() { return this.phase !== "idle"; },
  /* v391 single loading-indicator owner: PTR ring, refresh
     loader, loading pill and full-screen skeleton arc used to
     spin together. First claim wins; others stay dark. */
  indicator: null,
  claimIndicator(name) {
    if (this.indicator && this.indicator !== name) return false;
    this.indicator = name; return true;
  },
  releaseIndicator(name) {
    if (this.indicator === name) this.indicator = null;
  },
};
window.__motionState = MotionState; /* QA probe, read-only use */

/* v137+v183 feed virtualization: keep a window of cards in DOM.
   The spacer height is calc(N * 100svh) — card height IS 100svh,
   so resize/rotation re-derives it in CSS with zero JS and zero
   drift (the old px accumulation froze the pre-rotation height).
   Pruned items are remembered in order; scrolling back near the
   spacer edge restores them in batches, shrinking the spacer by
   exactly the restored count so scrollTop never moves. */
let prunedFeedItems = [];
/* v184 author/list virtualization: author and list feeds used to
   build EVERY card up front (a 300-work profile = 300 cards, each
   with carousel timers/media). Now they open on a window around
   the tapped work: earlier items live in the pruned spacer, later
   items in feedTailItems and append in batches near the end.
   Prune/restore therefore run in every feed mode, not just home. */
let feedTailItems = [];
function feedSpacer() {
  let spacer = feedEl.querySelector(".feed-spacer");
  if (!spacer) {
    spacer = document.createElement("div");
    spacer.className = "feed-spacer";
    spacer.setAttribute("aria-hidden", "true");
    feedEl.prepend(spacer);
  }
  return spacer;
}
function syncFeedSpacer() {
  const spacer = feedEl.querySelector(".feed-spacer");
  if (!spacer) return;
  const n = prunedFeedItems.length;
  spacer.dataset.count = String(n);
  spacer.style.height = n ? `calc(${n} * 100svh)` : "0px";
  if (!n) spacer.remove();
}
/* v189 unified card removal: observer only ever observed, so every
   reset/channel switch leaked detached cards + closures forever. */
function removeFeedCard(c) { try { observer.unobserve(c); } catch { /* not yet */ } pauseVideosIn(c); c.remove(); }
function clearFeedCards() {
  feedEl.querySelectorAll(".card").forEach(removeFeedCard);
  feedEl.innerHTML = "";
}
function resetFeedWindow() {
  prunedFeedItems = [];
  feedTailItems = []; /* v184 tail belongs to the old author/list feed */
  feedEl.querySelector(".feed-spacer")?.remove();
}
/* v191 delete-card re-anchor system: block/not-interested used to
   remove DOM cards with no position/state follow-up — deleting
   cards above settled shifted content up N screens while
   scrollTop stayed (jumped N cards), deleting settled left the
   next card inert with a stale settledFull and empty rail until
   the IO rescued it, deleting the last card left a blank feed
   (blockAuthor never even refilled), and pruned/tail kept ghost
   items. ONE helper now: anchor first, purge DOM+pruned+tail,
   re-anchor synchronously, refill near tail, empty decision tree. */
let pendingFeedAnchor = null;
function removeFeedCardsWhere(pred) {
  const cards = [...feedEl.querySelectorAll(".card[data-full]")];
  const settled = cards.find((c) => c.classList.contains("settled")) ||
    cards.find((c) => c.dataset.full === settledFull);
  const sIdx = settled ? cards.indexOf(settled) : 0;
  const doomed = cards.filter((c) => pred(itemByFull.get(c.dataset.full), c));
  let purged = 0;
  for (const listName of ["pruned", "tail"]) {
    const list = listName === "pruned" ? prunedFeedItems : feedTailItems;
    const kept = list.filter((it) => !pred(it, null));
    purged += list.length - kept.length;
    for (const it of list) if (pred(it, null)) rendered.delete(it.full_name);
    if (listName === "pruned") prunedFeedItems = kept; else feedTailItems = kept;
  }
  if (!doomed.length && !purged) return;
  const survivors = cards.filter((c) => !doomed.includes(c));
  let anchor = settled && survivors.includes(settled) ? settled
    : survivors.find((c) => cards.indexOf(c) > sIdx) ||
      survivors[survivors.length - 1] || null;
  for (const c of doomed) { rendered.delete(c.dataset.full); removeFeedCard(c); }
  syncFeedSpacer();
  if (!anchor && feedTailItems.length) {
    appendFeedTail(); /* stranded tail survivors become the feed */
    anchor = feedEl.querySelector(".card[data-full]");
  }
  if (anchor) {
    feedEl.querySelectorAll(".card[data-full]").forEach((c) =>
      c.classList.toggle("settled", c === anchor));
    settledFull = anchor.dataset.full; settledSince = Date.now(); settledCardEl = anchor;
    if (currentView === "home" && !feedEl.hidden)
      feedEl.scrollTop = anchor.offsetTop; /* above-deletions follow */
    else pendingFeedAnchor = anchor.dataset.full; /* hidden: offsetTop is 0 */
    syncCardInert();
    renderDetailRail(itemByFull.get(anchor.dataset.full));
    const rest = [...feedEl.querySelectorAll(".card[data-full]")];
    if (feedMode === "home" && hasMore &&
        rest.length - rest.indexOf(anchor) <= RC.PREFETCH_AHEAD)
      schedulePrefetch(channel,
        rest.length - 1 - rest.indexOf(anchor));
    return;
  }
  /* deleted empty */
  settledFull = null;
  if (feedMode === "home" && (hasMore || loadingFeed)) { loadFeed(true); return; }
  resetFeedWindow(); clearFeedCards(); feedEl.scrollTop = 0;
  detailRailFull = "";
  const rail = $("#detailRail");
  if (rail) { rail.innerHTML = ""; rail.dataset.enriched = ""; rail.dataset.paintedFull = ""; }
  const back = feedMode !== "home";
  feedEl.innerHTML = emptyState(ICONS.compass,
    !back && channel === "following" ? T.followingEmpty : T.feedEmpty,
    back ? T.back : T.refresh, "feedEmptyAction");
  $("#feedEmptyAction")?.addEventListener("click", () => {
    if (back) backPill.click();
    else { freshSeed();
      loadFeed(true, { refreshReceipt: "always" }); } /* v302 */
  });
}
/* v184 windowed open for author/list feeds: render start-8..start+20,
   spacer the head, queue the tail. Returns the start card. */
function openWindowedFeed(items, startFull) {
  const seenNames = new Set();
  const list = items.filter((it) => it?.full_name &&
    !seenNames.has(it.full_name) && seenNames.add(it.full_name));
  for (const it of list) { rendered.add(it.full_name); itemByFull.set(it.full_name, it); }
  while (itemByFull.size > 600) itemByFull.delete(itemByFull.keys().next().value); /* v190 cap */
  const startIdx = Math.max(0, list.findIndex((it) => it.full_name === startFull));
  const from = Math.max(0, startIdx - 8);
  const to = Math.min(list.length, startIdx + 21);
  prunedFeedItems = list.slice(0, from);
  feedTailItems = list.slice(to);
  clearFeedCards(); /* v189 */
  if (prunedFeedItems.length) { feedSpacer(); syncFeedSpacer(); }
  for (const it of list.slice(from, to)) feedEl.appendChild(makeCard(it));
  return feedEl.querySelector(`.card[data-full="${CSS.escape(list[startIdx]?.full_name || "")}"]`);
}
function appendFeedTail(count = 12) {
  if (!feedTailItems.length) return;
  for (const it of feedTailItems.splice(0, count)) {
    if (notInterested.has(it.full_name) ||
        blockedAuthors.has(String(it.owner || "").toLowerCase())) {
      rendered.delete(it.full_name); continue;
    }
    feedEl.appendChild(makeCard(it));
  }
  syncCardInert();
}
function pruneFeedWindow(idx) {
  const cards = [...feedEl.querySelectorAll(".card[data-full]")];
  if (cards.length <= 28 || idx <= 16) return;
  const remove = cards.slice(0, idx - 8);
  for (const c of remove) {
    const it = itemByFull.get(c.dataset.full);
    if (it) prunedFeedItems.push(it);
    pauseVideosIn(c);
    observer.unobserve(c); c.remove();
  }
  feedSpacer(); syncFeedSpacer();
  /* v176: spacer replaces removed cards 1:1, scrollTop must NOT move */
}
let restoringFeed = false;
function maybeRestorePruned() {
  if (restoringFeed || !prunedFeedItems.length) return; /* v184 all modes */
  const h = feedEl.clientHeight || 1;
  const spacerH = prunedFeedItems.length * h;
  /* restore while still ~1.5 screens from the edge, so the user
     never lands on blank spacer; batch of 8 per pass */
  if (feedEl.scrollTop > spacerH + h * 0.5) return;
  restoringFeed = true;
  try {
    const batch = prunedFeedItems.splice(-8);
    const spacer = feedSpacer();
    syncFeedSpacer();
    const ref = spacer.nextSibling;
    let dropped = 0;
    for (const it of batch) {
      if (notInterested.has(it.full_name) ||
          blockedAuthors.has(String(it.owner || "").toLowerCase())) {
        rendered.delete(it.full_name); dropped++; continue;
      }
      feedEl.insertBefore(makeCard(it), ref);
    }
    /* dropped cards shrink total height; compensate so the card
       in view does not jump */
    if (dropped) feedEl.scrollTop = Math.max(0, feedEl.scrollTop - dropped * h);
    syncCardInert();
  } finally { restoringFeed = false; }
  /* still near the (now higher) edge: keep restoring next frame */
  if (prunedFeedItems.length &&
      feedEl.scrollTop <= prunedFeedItems.length * h + h * 0.5)
    requestAnimationFrame(maybeRestorePruned);
}
let settledFull = null, settledSince = 0, settledCardEl = null; /* v452 */
/* v453: heavy settle work waits for scroll rest. Latest card wins;
   fast consecutive swipes never pay for cards they flew past. */
let settleHeavyPending = null, settleHeavyTimer = 0;
function queueSettleHeavy(fn) {
  settleHeavyPending = fn;
  clearTimeout(settleHeavyTimer);
  const arm = () => {
    settleHeavyTimer = setTimeout(() => {
      if (document.body.classList.contains("feed-scrolling")) { arm(); return; }
      const run = settleHeavyPending; settleHeavyPending = null;
      run?.();
    }, 160);
  };
  arm();
}
const observer = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const card = e.target;
    const full = card.dataset.full;
    if (full && full !== settledFull) {
      /* dwell signal: >=6s on a card is a weak positive (like */
      if (settledFull && settledSince) {
        const dwell = (Date.now() - settledSince) / 1000;
        const prev = itemByFull.get(settledFull);
        if (prev?.kind === "news") {
          if (dwell >= 6) tuneNewsRatio(0.02);
          else if (dwell < 1.2) tuneNewsRatio(-0.02);
        } else if (prev && dwell >= 6) learnTaste(prev, 0.5);
        else if (prev && dwell < 1.2) learnTaste(prev, -0.15);
      }
      settledFull = full; settledSince = Date.now();
    }
    if (full && itemByFull.get(full)?.kind !== "news") {
      if (!seen.has(full)) seen.add(full);
      historyList = [{ full_name: full, ts: Date.now() },
        ...historyList.filter((h) => h.full_name !== full)].slice(0, 120);
      persistPrefs();
      /* v418 self-tracking: viewed repo, local only (selftrack.js) */
      window.GitGitSelfTrack?.recordView(itemByFull.get(full), channel);
    }
    /* v453 vertical swipe: the observer fires at 60% visibility,
       mid-gesture. Only light work runs here (settled class, video,
       inert on the two cards involved, next image eager). Everything
       heavy — DOM append/prune, enrich, rail rebuild, translation
       promotion, detail fetches — is deferred until scrolling stops
       (queueSettleHeavy below), latest card only. Apple paging rule:
       the gesture owns the main thread; work waits for rest. */
    const prevCardEl = settledCardEl;
    if (prevCardEl && prevCardEl !== card) {
      prevCardEl.classList.remove("settled");
      prevCardEl.querySelectorAll(".carousel video").forEach((v) => {
        if (!v.paused) v.pause();
      });
      const focusInPrev = prevCardEl.contains(document.activeElement);
      prevCardEl.inert = true;
      if (focusInPrev) feedEl.focus({ preventScroll: true });
    }
    card.classList.add("settled");
    settledCardEl = card;
    card.inert = sheetOpen || currentView !== "home";
    card.querySelectorAll(".carousel video").forEach((v) => {
      const tr = v.closest(".carousel");
      const cur = tr ? Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)) : 0;
      const mine = tr ? [...tr.children].indexOf(v.closest(".slide")) : -1;
      if (mine === cur && !sheetOpen &&
          currentView === "home" && !document.hidden && !reducedMotion)
        v.play().catch(() => {});
      else if (!v.paused) v.pause(); /* v135+v183 only current slide plays */
    });
    /* light, immediate: warm settled + next first image so the
       landing frame is decoded, never a blank stage */
    const firstImg = card.querySelector(".media img");
    if (firstImg) { firstImg.loading = "eager"; firstImg.fetchPriority = "high"; }
    let nextCardEl = card.nextElementSibling;
    while (nextCardEl && !nextCardEl.matches(".card[data-full]"))
      nextCardEl = nextCardEl.nextElementSibling;
    const nextImg = nextCardEl?.querySelector(".media img");
    if (nextImg && nextImg.loading === "lazy") nextImg.loading = "eager";
    const secondImg = card.querySelector(".media .carousel")?.children[1]
      ?.querySelector("img.slide-media");
    if (secondImg && !weakNet() && secondImg.loading === "lazy")
      secondImg.loading = "eager";
    /* v453 critical watermark stays immediate (QA P1): deferring
       append/prefetch starves under continuous swiping — the user
       reaches the DOM end while the tail still holds cards.
       Count ahead by siblings (cap 6), no full query. */
    let aheadCards = 0;
    for (let s = nextCardEl; s && aheadCards <= 5; s = s.nextElementSibling)
      if (s.matches(".card[data-full]")) aheadCards++;
    if (aheadCards <= 5) {
      const aheadNow = aheadCards + feedTailItems.length;
      appendFeedTail();
      let idxNow = 0;
      for (let s = card.previousElementSibling; s; s = s.previousElementSibling)
        if (s.matches(".card[data-full]")) idxNow++;
      pruneFeedWindow(idxNow);
      if (feedMode === "home" && hasMore && aheadNow <= 5)
        schedulePrefetch(channel, aheadNow);
    }
    queueSettleHeavy(() => {
    if (!card.isConnected || settledCardEl !== card) return;
    const cards = [...feedEl.querySelectorAll(".card[data-full]")];
    const idx = cards.indexOf(card);
    if (idx < 0) return;
    /* v187 promote what the user is actually looking at */
    card.querySelectorAll("[data-tr-key]").forEach((el, i) => {
      trPromote(el.dataset.trKey, i ? 1 : 0);
      /* v187 shed/dropped offscreen jobs re-enqueue on settle —
         shedding must never strand the card the user lands on */
      if (el.dataset.trState === "failed" && el.dataset.trOriginal) {
        if (itemByFull.get(full)?.kind === "news")
          wireNewsZh(el, el.dataset.trOriginal,
            el.classList.contains("news-summary"), i ? 1 : 0);
        else wireTranslate(el, el.dataset.trOriginal, null, i ? 1 : 0);
      }
    });
    /* v232 pre-translate adjacent cards at P1 (next first) and
       re-enqueue shed/failed ones, so swipe lands already译 */
    for (const near of [cards[idx + 1], cards[idx - 1], cards[idx + 2]])
      near?.querySelectorAll("[data-tr-key]").forEach((el, i) => {
        trPromote(el.dataset.trKey, 1);
        if (el.dataset.trState === "failed" && el.dataset.trOriginal) {
          const nFull = near.dataset.full;
          if (itemByFull.get(nFull)?.kind === "news")
            wireNewsZh(el, el.dataset.trOriginal,
              el.classList.contains("news-summary"), 1);
          else wireTranslate(el, el.dataset.trOriginal, null, 1);
        }
      });
    /* v234 pre-translate detail hook/summary of settled+next into
       cache (pool zh already instant; non-pool opens Chinese too) */
    for (const nearIt of [itemByFull.get(full),
        cards[idx + 1] ? itemByFull.get(cards[idx + 1].dataset.full) : null])
      if (nearIt && nearIt.kind !== "news" && trSettings().auto)
        for (const t of [poolZh(nearIt, "hook_zh") ? "" : shortHook(nearIt),
                         poolZh(nearIt, "summary_zh") ? "" : readmeSummaryText(nearIt)])
          if (t && needsTranslate(t))
            translateText(t, { prio: 1, alive: () => true }).catch(() => {});
    /* v305 glance prefetch （风：结构速览生成速度）: digest
       generation itself is local and instant; the wait was
       fetching README only after tapping detail. Prefetch
       settled+next README at idle so detail opens with the
       digest already cached. Weak-net/hidden/news/GitCode skip. */
    if (!document.hidden && navigator.onLine && !weakNet()) {
      const rdIdle = window.requestIdleCallback || ((f) => setTimeout(f, 150));
      rdIdle(() => {
        for (const nearIt of [itemByFull.get(full),
            cards[idx + 1] ? itemByFull.get(cards[idx + 1].dataset.full) : null])
          if (nearIt && nearIt.kind !== "news" && !isGitcode(nearIt)
              && validFullName(nearIt.full_name))
            fetchReadmeMd(nearIt).catch(() => {});
      }, { timeout: 900 });
    }
    enrichCardMedia(card, itemByFull.get(full));
    const nextIt = cards[idx + 1] ? itemByFull.get(cards[idx + 1].dataset.full) : null;
    if (nextIt) enrichCardMedia(cards[idx + 1], nextIt);
    kickCarousel(60); /* v184 new settled card: dwell starts now */
    /* v207 settle heavy work (rail rebuild/counts) deferred past
       the snap frame; stale settle never paints */
    refreshCommentCounts();
    renderDetailRail(itemByFull.get(full));
    for (const near of [cards[idx + 1], cards[idx - 1]]) {
      const nFull = near?.dataset.full;
      if (nFull && near && itemByFull.get(nFull)?.kind !== "news" && !detailCacheGet(nFull) && feedPool?.byName.has(nFull))
        fetchRepoDetail(nFull).catch(() => {});
    }
    /* v394 watermark: keep >=8 cards ahead of the settled card.
       Ahead = DOM cards after this one + tail + unhanded queue.
       The top-up itself is scheduled for idle/stopped time only —
       never a request or DOM build inside the swipe. */
    if (feedMode === "home") {
      const st = queueState(channel);
      RC.setScroll(st, prunedFeedItems.length + idx, full);
      /* v437 ahead = reachable cards only (DOM+tail); unhanded
         stock counting locked feed at first 12 (划十几个见底). */
      const ahead = (cards.length - 1 - idx) + feedTailItems.length;
      if (hasMore && RC.prefetchPlan(ahead).needed)
        schedulePrefetch(channel, ahead);
    }
    if (idx >= cards.length - 6) appendFeedTail(); /* v184 author/list tail */
    pruneFeedWindow(idx);
    });
  }
}, { root: feedEl, threshold: 0.6 });


/* v453 vertical swipe, Apple paging standard: native scroll-snap
   owns the gesture 1:1 — no JS transform on the card per frame.
   The old depth effect scaled .card-inner every rAF, repainting a
   full-screen contained layer each frame for a 2% shrink. Removed.
   Scroll handler now only flips the scrolling state (shadow/blur
   off while moving, MOTION.md rule 6) and restores pruned cards. */
(function wireFeedScrollState() {
  let scrollEndT = 0;
  feedEl.addEventListener("scroll", () => {
    maybeRestorePruned(); /* v183 back-scroll restores pruned cards */
    if (!document.body.classList.contains("feed-scrolling"))
      document.body.classList.add("feed-scrolling");
    clearTimeout(scrollEndT);
    scrollEndT = setTimeout(() => {
      document.body.classList.remove("feed-scrolling");
      /* v394 stopped: deferred loads/prefetch may run now */
      window.__flushDeferredLoad?.();
    }, 140);
  }, { passive: true });
})();

/* Douyin-style pull-to-refresh: at the very top, pull down with */
(function wirePullRefresh() {
  const ind = document.createElement("div");
  ind.className = "ptr-indicator";
  ind.innerHTML = `<span class="spinner"></span>`;
  document.body.appendChild(ind);
  const spin = ind.querySelector(".spinner");
  let startX = 0, startY = 0, pull = 0, active = false, refreshing = false, armed = false, ptrId = null; /* v189 */
  const setPull = (px) => {
    const prog = Math.min(1, px / 64);
    ind.classList.toggle("visible", px > 0);
    ind.style.transform =
      `translate(-50%, ${px - 56}px) scale(${0.7 + prog * 0.3})`;
    ind.style.opacity = String(Math.min(1, px / 40));
    ind.classList.toggle("armed", prog >= 1);
    if (prog >= 1 && !armed) { armed = true; navigator.vibrate?.(10); }
    if (prog < 1) armed = false;
    if (!refreshing)
      spin.style.transform = `rotate(${(px / 110) * 360}deg)`;
    /* v313 whole page follows the pull (audit P1):
       feed and topbar move as one page, indicator rides in the
       revealed strip. Reduced motion: indicator only. */
    if (!reducedMotion && px > 0) {
      ptrPageMoved = true;
      const tr = `translate3d(0,${Math.round(px * 0.55)}px,0)`;
      for (const el of [feedEl, $("#topbar")])
        if (el) { el.style.transition = "none"; el.style.transform = tr; }
    }
  };
  let ptrPageMoved = false;
  const clearPullPage = () => {
    /* v315 only clear a transform PTR itself set: a horizontal
       channel swipe yields PTR, and clearing here wiped the
       pager transform mid-swipe (page clipped but not moved) */
    if (!ptrPageMoved) return;
    ptrPageMoved = false;
    for (const el of [feedEl, $("#topbar")])
      if (el) { el.style.transition = "transform 320ms var(--ease-smooth)";
        el.style.transform = "";
        setTimeout(() => { el.style.transition = ""; }, 340); }
  };
  let hideGen = 0; /* v304 stale hide timer must not kill a new pull */
  const hide = () => {
    const gen = ++hideGen;
    clearPullPage();
    ind.classList.add("settling");
    ind.style.transform = "translate(-50%, -56px) scale(0.7)";
    ind.style.opacity = "0";
    setTimeout(() => {
      if (gen !== hideGen || active) return;
      ind.classList.remove("visible", "settling", "armed", "refreshing");
      spin.style.transition = "";
      spin.style.transform = "rotate(0deg)";
      armed = false;
    }, 320);
  };
  feedEl.addEventListener("touchstart", (e) => {
    if (e.target.closest(".rail-actions,button,.topic-row,a")) return; /* v135 PTR zone map */
    if (feedEl.scrollTop <= 0 && !refreshing && currentView === "home" && feedMode === "home" /* v134 PTR never replaces author/topic/list feed */
        && GestureArbiter.claim("ptr", e.touches[0].identifier)) {
      hideGen++;
      ptrId = e.touches[0].identifier;
      startX = e.touches[0].clientX; startY = e.touches[0].clientY; pull = 0; active = true;
      ind.classList.remove("settling");
    }
  }, { passive: true });
  feedEl.addEventListener("touchmove", (e) => {
    if (!active) return;
    if (!GestureArbiter.heldBy("ptr")) { active = false; pull = 0; hide(); return; }
    const t = [...e.touches].find((x) => x.identifier === ptrId); if (!t) return; /* v189 */
    const dy = t.clientY - startY;
    /* v232 diagonal/horizontal: ptr yields, channel/carousel own x */
    if (Math.abs(t.clientX - startX) > 14 && Math.abs(t.clientX - startX) > Math.abs(dy)) {
      active = false; pull = 0; GestureArbiter.release("ptr", ptrId); ptrId = null; hide(); return;
    }
    if (dy <= 0 || feedEl.scrollTop > 0) { pull = 0; setPull(0); return; }
    pull = Math.min(110, dy * 0.45); /* rubber band */
    setPull(pull);
  }, { passive: true });
  const finish = async (cancelled, e) => {
    if (!active) return;
    if (e && ![...e.changedTouches].some((x) => x.identifier === ptrId)) return; /* v189 */
    active = false;
    GestureArbiter.release("ptr", ptrId); ptrId = null;
    if (!cancelled && pull >= 64 && !refreshing) {
      refreshing = true;
      MotionState.claimIndicator("ptr");
      ind.classList.add("refreshing", "visible");
      setPull(76);
      /* settle to one full turn and hold — never infinite spin */
      spin.style.transition = "transform 600ms var(--ease-smooth)";
      spin.style.transform = "rotate(360deg)";
      freshSeed();
      const chanAtPull = channel;
      try {
        /* audit P1: no 10s race — it toasted "refresh failed" and
           hid the indicator while loadFeed kept running, then the
           cards swapped anyway. Wait for the real verdict (every
           fetch inside loadFeed carries its own timeout); the
           indicator stays up until the result is known. */
        const ok = await loadFeed(true,
          { keep: true, refreshReceipt: "always" }); /* v302 */
        /* v203 PTR failure was silent: cards stayed, user told
           nothing. Toast once, only if still on the pulled feed. */
        if (!ok && currentView === "home" && feedMode === "home" &&
            channel === chanAtPull) toast(T.refreshFail);
      } catch {
        if (currentView === "home" && feedMode === "home" &&
            channel === chanAtPull) toast(T.refreshFail);
      }
      refreshing = false;
      MotionState.releaseIndicator("ptr");
    }
    pull = 0;
    hide();
  };
  document.addEventListener("touchend", (e) => finish(false, e), { passive: true });
  document.addEventListener("touchcancel", (e) => finish(true, e), { passive: true });
})();

/* v243 selectable network route: auto | cn (gitgit same-origin relay) | global (GitHub direct). */
function netRoutePref() {
  try {
    const q = new URLSearchParams(location.search).get("ggnet");
    const v = q || localStorage.getItem("gitgit:netRoute");
    if (v === "cn" || v === "global") return v;
    return "auto";
  } catch { return "auto"; }
}
/* GitHub direct (browser -> api.github.com) ---------- */
/* v186 body-aware timeout: fetch resolves at headers, so clearing
   the timer there left res.json()/text() unguarded — a slow-drip
   body hung loadFeed/auth/comment counts forever. Timer now lives
   until the body is consumed (or the deadline aborts it). */
async function fetchTimeout(url, opts = {}, ms = 9000) {
  const ctl = new AbortController();
  if (opts.signal) { /* v257 caller cancellation (search/readme race) */
    if (opts.signal.aborted) ctl.abort();
    else opts.signal.addEventListener("abort", () => ctl.abort(), { once: true });
  }
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const hdrs = String(url).startsWith("/api/")
      ? { ...(opts.headers || {}), "x-gitgit-fetch": "1" } : opts.headers;
    const res = await fetch(url, { ...opts, headers: hdrs, signal: ctl.signal });
    for (const m of ["json", "text", "arrayBuffer", "blob"]) {
      const orig = res[m].bind(res);
      res[m] = async () => { try { return await orig(); } finally { clearTimeout(timer); } };
    }
    return res;
  } catch (e) { clearTimeout(timer); throw e; }
}
/* v218 mutation connection stability: star/follow PUT/DELETE and
   fork POST are desired-state idempotent (re-fork returns the
   existing fork), so ONE retry after a network throw / timeout /
   502/503/504 is safe even when the first attempt may have landed
   server-side. Never retry 401/403/429/422 — those are answers,
   not connection failures. Weak-network users saw star/fork fail
   on the first dropped packet with no second chance. */
async function mutationFetch(url, body) {
  const attempt = () => fetchTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, 9000);
  try {
    const res = await attempt();
    /* Legacy/unknown grant: server refuses private mutations with
       reauthorize_required — prompt re-login instead of a generic
       failure. Body is cloned so callers still read the original. */
    if (res.status === 403) {
      const data = await res.clone().json().catch(() => null);
      if (data?.error === "reauthorize_required") {
        toast(T.reauthLegacy);
        openLoginSheet(null, "reauthorize");
      }
    }
    /* #121 refresh-race loser 401: identity re-check first; if
       the session is still there (winner cookie landed), retry
       the original mutation once WITHOUT clearing login state.
       A second 401 is a real verdict for the caller. */
    if (res.status === 401) {
      const data = await res.clone().json().catch(() => null);
      if (data?.refresh_race || data?.retryable) {
        await new Promise((r) => setTimeout(r, 700));
        await loadAuth(true).catch(() => {});
        if (auth.user) return attempt();
      }
      return res;
    }
    if (![502, 503, 504].includes(res.status)) return res;
    await new Promise((r) => setTimeout(r, 600));
    return await attempt();
  } catch {
    await new Promise((r) => setTimeout(r, 600));
    return attempt(); /* second throw propagates to rollback */
  }
}
/* v215 search relevance system: 搜啥出啥 — synonym groups, every
   group must match name/desc/topics, exact phrase first, unrelated
   dropped, never padded. Search always goes through /api/gh so the
   server sensitive guard cannot be bypassed direct. */
const SEARCH_SYN = { "审美":["审美","aesthetic","aesthetics","design","taste","ui"],
  "人工智能":["人工智能","ai","llm"], "绘画":["绘画","painting","drawing","art"],
  "音乐":["音乐","music","audio"], "视频":["视频","video"], "聊天":["聊天","chat"],
  "翻译":["翻译","translation","translate"], "写作":["写作","writing"],
  "游戏":["游戏","game"], "股票":["股票","stock","trading"], "天气":["天气","weather"] };
function searchGroups(q) {
  const groups = [];
  let rest = q.toLowerCase();
  for (const [k, syn] of Object.entries(SEARCH_SYN))
    if (rest.includes(k)) { groups.push(syn); rest = rest.replaceAll(k, " "); }
  for (const t of rest.split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
    if (/^[\u4e00-\u9fff]+$/.test(t) && t.length > 2) {
      /* v218 overlapping bigrams, tail never dropped: 5-char
         queries used to chunk 2+2 and lose the last char, so
         机器学习器 searched 机器+学习 and the 器 intent vanished */
      const grams = [];
      for (let i = 0; i + 2 <= t.length; i++) grams.push(t.slice(i, i + 2));
      groups.push([...new Set(grams)]);
    } else groups.push([t]);
  }
  return groups.length ? groups : [[q.toLowerCase()]];
}
function searchGhQuery(q) {
  return searchGroups(q).map((g) => g.length > 1 ? `(${g.join(" OR ")})` : g[0])
    .join(" ") + " in:name,description,topics";
}
/* v218 short Latin terms match WHOLE tokens only: "ai" inside
   "available" / "ui" inside "build" used to rank unrelated
   repos as hits. Tokens split on non-alnum AND camelCase. */
function searchTokens(text) {
  return String(text || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase().split(/[^a-z0-9+#]+/).filter(Boolean);
}
function termHit(term, fieldText, fieldTokens) {
  if (/^[a-z0-9+#]{1,3}$/.test(term)) return fieldTokens.includes(term);
  return fieldText.includes(term);
}
/* v295 exact-match tiers: owner/repo exact > repo-name exact >
   owner exact > relevance. 维护者实测搜 HKUDS/nanobot 时
   bcefghj/learn-nanobot 排第一：它的描述蹭到了全名短语，
   而精确仓库的短语分因斜杠与去符号名对不上而丢失。 */
/* v296 search intent system: one parser for URL / owner/repo /
   @user / topic: / language: / keyword. Design: design/search-system-v296.md */
function parseSearchIntent(raw) {
  let q = String(raw || "").trim();
  const urlM = q.match(/(?:github\.com[/:])([\w-]{1,39})\/([\w.-]{1,100}?)(?:\.git)?(?:[/#?].*)?$/i);
  if (urlM) return { kind: "repo", q: `${urlM[1]}/${urlM[2]}` };
  if (/^@[\w-]{1,39}$/.test(q)) return { kind: "user", q: q.slice(1) };
  const topicM = q.match(/^topic:([\w-]+)$/i);
  if (topicM) return { kind: "topic", q: topicM[1].toLowerCase() };
  const langM = q.match(/\b(?:language|lang):([\w+#.-]+)/i);
  const repoM = q.match(/^([\w-]{1,39})\/([\w.-]{1,100})$/);
  if (repoM && !langM) return { kind: "repo", q };
  return { kind: "keyword", q, language: langM ? langM[1].toLowerCase() : "" };
}
function rankSearchUsers(users, q) {
  const ql = q.trim().toLowerCase().replace(/^@/, "");
  const rank = (u) => { const l = (u.login || "").toLowerCase();
    return l === ql ? 0 : l.startsWith(ql) ? 1 : 2; };
  return [...users].sort((a, b) => rank(a) - rank(b));
}
function rankSearchItems(items, q) {
  const groups = searchGroups(q), phrase = q.toLowerCase().replace(/\s+/g, "");
  const ql = q.trim().toLowerCase();
  const qParts = ql.split("/").filter(Boolean);
  const qOwner = qParts.length === 2 ? qParts[0] : ql;
  const qRepo = qParts.length === 2 ? qParts[1] : ql;
  const phraseKey = phrase.replace(/[^\p{L}\p{N}]/gu, "");
  const entries = items.map((it) => {
    const name = (it.full_name || "").toLowerCase(),
      desc = [it.description, it.summary, it.summary_zh, it.hook]
        .filter(Boolean).join(" ").toLowerCase(),
      topics = (it.topics || []).join(" ").toLowerCase();
    const nameTok = searchTokens(it.full_name),
      descTok = searchTokens(desc), topicTok = searchTokens(topics);
    let score = 0, matched = 0;
    const [ownerPart = "", repoPart = ""] = name.split("/");
    const exactTier = name === ql ? 6
      : repoPart && repoPart === qRepo && qParts.length <= 2 ? 5
      : ownerPart && ownerPart === qOwner ? 4 : 0;
    if (exactTier) score += exactTier * 100;
    if (phraseKey && name.replace(/[^\p{L}\p{N}]/gu, "").includes(phraseKey)) score += 100;
    if (phrase && desc.replace(/\s+/g, "").includes(phrase)) score += 60;
    for (const g of groups) {
      let hit = 0, gramHits = 0;
      for (const t of g) {
        if (termHit(t, name, nameTok)) { hit = Math.max(hit, 30); gramHits++; }
        else if (termHit(t, topics, topicTok)) { hit = Math.max(hit, 20); gramHits++; }
        else if (termHit(t, desc, descTok)) { hit = Math.max(hit, 15); gramHits++; }
      }
      /* CJK bigram group: more grams matched = closer intent */
      if (g.length > 1 && /^[\u4e00-\u9fff]{2}$/.test(g[0]))
        hit = Math.min(45, hit + Math.max(0, gramHits - 1) * 5);
      if (hit) matched++;
      score += hit;
    }
    score += Math.min(10, Math.log10((it.stars || 0) + 1) * 2);
    /* v218 relevance tiers: exact-phrase > all groups >
       most groups (>=2/3). Tier dominates score so a mega-star
       partial match never outranks a small exact match. */
    const tier = exactTier || (score >= 100 ? 3
      : matched === groups.length ? 2
      : matched >= Math.ceil(groups.length * 2 / 3) && matched > 0 ? 1 : 0);
    return { it, score, matched, tier };
  }).filter((x) => x.tier > 0);
  /* v306 Rust-first search order, frame never waits: a cached
     worker permutation for this exact entry set is applied
     directly; on a miss the identical JS stable sort runs now
     and the tier/score typed arrays go to the worker so the
     next identical rank (search flow re-ranks overlapping sets
     several times) is Rust-served. Text scoring above stays JS:
     the worker protocol takes precomputed tier/score only. */
  const coreIdx = coreSearchOrder(entries, q);
  if (coreIdx) return [...coreIdx].map((i) => entries[i].it);
  return entries
    .sort((a, b) => b.tier - a.tier || b.score - a.score)
    .map((x) => x.it);
}
/* v394 quota gate (issue #80): ONE serial queue for every GitHub
   request this page makes — ghSearch, ghDirect and the live-feed
   supplement (via the gate adapter in livePullBatch) share it, so
   requests never burst in parallel and search starts stay >=2s
   apart. Rate state is learned from headers the client can read:
   direct api.github.com responses, plus the /api/gh proxy which now
   forwards remaining/limit/reset/etag. Boundary: /api/live-feed,
   /api/fresh and /api/following-feed return only their JSON contract
   (+ retry_after on errors), so no remaining/etag is learned from
   those payloads and none is invented. ETag conditional requests
   (304 does not spend primary quota) cache per account+path in
   memory only. Incremental supplement work is refused while signed
   out, while core remaining is under 10%, or during a 403/429
   backoff; explicit user actions (search box, profile, detail)
   still run, serially. */
const ghGate = RC.createSerialGate();
window.__ghGate = ghGate; /* QA probe, read-only use */
const etagCache = new Map(); /* account:path -> {etag, data} */
const etagKey = (path) => `${auth.user?.id || "anon"}:${path}`;
const cloneJson = (v) => v == null ? v : JSON.parse(JSON.stringify(v));
function etagStore(path, res, data) {
  const etag = res.headers?.get?.("etag");
  if (!etag || data == null) return;
  etagCache.delete(etagKey(path));
  etagCache.set(etagKey(path), { etag, data: cloneJson(data) });
  while (etagCache.size > 48)
    etagCache.delete(etagCache.keys().next().value);
}
function ghRateError(res) {
  const err = new Error("rate_limited");
  err.rateLimited = true;
  err.code = "rate_limited";
  err.resetAt = Number(res.headers?.get?.("x-ratelimit-reset")) * 1000 || 0;
  const ra = Number(res.headers?.get?.("retry-after") || 0);
  err.retryAfterSec = ra > 0 ? ra
    : err.resetAt ? Math.max(1, Math.ceil((err.resetAt - Date.now()) / 1000))
    : 30;
  return err;
}
async function ghSearch(path, signal) { /* v260 + v394 gate/etag */
  const kind = path.startsWith("/search/") ? "search" : "core";
  return ghGate.run(async () => {
    const cached = etagCache.get(etagKey(path));
    const res = await fetchTimeout(`/api/gh?p=${encodeURIComponent(path)}`,
      { ...(signal ? { signal } : {}),
        headers: cached ? { "If-None-Match": cached.etag } : {} }, 9000);
    ghGate.noteRate(kind, res.headers, res.status);
    if (res.status === 304 && cached) return cloneJson(cached.data);
    if (res.status === 403 || res.status === 429) throw ghRateError(res);
    if (!res.ok) throw new Error(`github ${res.status}`);
    const data = await res.json();
    etagStore(path, res, data);
    return data;
  }, { kind, signal });
}
async function ghDirect(path) {
  const route = netRoutePref();
  if (route === "cn" && !path.startsWith("/search/")) return ghSearch(path);
  /* v212 CN mirror backup: direct api.github.com unstable on
     mainland networks; on network failure fall back to the
     server-side allowlisted proxy /api/gh (Cloudflare reachable).
     Login/mutations never use this path.
     v218 search paths go through the proxy ONLY: direct search
     bypassed the server sensitive guard entirely (topic feed
     used ghDirect). List paths keep direct-first. */
  if (path.startsWith("/search/")) return ghSearch(path);
  /* v394: the logical request joins the one serial gate; the v293
     hedged race below is two lines for that single request, never
     two queued requests. */
  return ghGate.run(async () => {
  /* v293 hedged race, learned order: direct api.github.com vs own
     /api/gh relay. Before, a hanging direct line cost the full 6s
     timeout before the relay even started. The relay joins after
     900ms (weak net 1600ms: parallel bytes cost more there), first
     ok/404 wins, 403/429/5xx hands over to the other line at once.
     Third-party mirrors NEVER carry API traffic (token/session
     boundary) — this race is own-lines only. */
  const cached = etagCache.get(etagKey(path));
  const cond = cached ? { "If-None-Match": cached.etag } : {};
  const lines = {
    "api-direct": (signal) => fetchTimeout(
      `https://api.github.com${path}`,
      { headers: { Accept: "application/vnd.github+json", ...cond },
        signal }, 6000),
    "api-relay": (signal) => fetchTimeout(
      `/api/gh?p=${encodeURIComponent(path)}`,
      { headers: cond, signal }, 9000),
  };
  const order = route === "global" ? ["api-direct"]
    : routeRank(["api-direct", "api-relay"]);
  const { value: res } = await hedgeRace(
    order.map((id) => ({ id, run: lines[id] })), {
      hedgeMs: weakNet() ? 1600 : 900, budgetMs: 10000,
      accept: (r) => r.ok || r.status === 404 ||
        (r.status === 304 && !!cached),
      /* both lines answered badly: keep the direct response so
         rate-limit reset headers survive error mapping below */
      fallback: (rej) => ({
        value: (rej.find((x) => x.id === "api-direct") || rej[0]).value,
        id: "fallback" }),
    });
  ghGate.noteRate("core", res.headers, res.status);
  if (res.status === 304 && cached) return cloneJson(cached.data);
  if (res.status === 403 || res.status === 429) throw ghRateError(res);
  if (!res.ok) throw new Error(`github ${res.status}`);
  const data = await res.json();
  etagStore(path, res, data);
  return data;
  }, { kind: "core" });
}
function normalizeRepo(r, sourceChannel) {
  /* v168: upstream shape guard — a non-repo JSON body (error page,
     retargeted path) has no full_name and used to crash on
     r.full_name.split inside the object literal. */
  if (!r || !validFullName(r.full_name)) throw new Error("bad repo shape");
  return {
    full_name: r.full_name,
    name: r.name,
    owner: r.owner?.login || r.full_name.split("/")[0],
    avatar: r.owner?.avatar_url || `https://github.com/${r.full_name.split("/")[0]}.png?size=80`,
    description: r.description || null,
    hook: r.description || null,
    media: null, media_list: [], install: null, summary: null, deploy: [],
    stars: Number.isFinite(r.stargazers_count) ? r.stargazers_count
      : Number.isFinite(r.stars) ? r.stars : null, /* v200 missing != 0 */
    forks: Number.isFinite(r.forks_count) ? r.forks_count
      : Number.isFinite(r.forks) ? r.forks : null,
    language: r.language || null,
    topics: r.topics || [],
    license: r.license?.spdx_id && r.license.spdx_id !== "NOASSERTION" ? r.license.spdx_id : null,
    created_at: r.created_at || null,
    pushed_at: r.pushed_at || null,
    default_branch: r.default_branch || "main",
    url: `https://github.com/${r.full_name}`,
    homepage: r.homepage || null,
    channels: sourceChannel ? [sourceChannel] : [],
    score: Number.isFinite(r.score) ? r.score : 0,
    rank_score: Number.isFinite(r.rank_score) ? r.rank_score : null, /* v200 */
  };
}
/* Borrow hook/media/install from the static pool when we have it. */
function borrowFromPool(it) {
  const hit = feedPool?.byName.get(it.full_name);
  if (!hit) return it;
  return { ...it, hook: hit.hook || it.hook, media: hit.media || it.media, media_list: (hit.media_list || []).length ? hit.media_list : it.media_list,
    install: hit.install || it.install, summary: hit.summary || it.summary, summary_zh: hit.summary_zh || it.summary_zh, hook_zh: hit.hook_zh || it.hook_zh,
    deploy: hit.deploy || it.deploy, score: hit.score || it.score,
    channels: hit.channels || it.channels };
}


/* Repo detail, browser-direct: pool hit first (already enriched hourly), */
/* v155 README language system: manual UI language wins over the OS
   language (system zh + UI English must not pick README.zh-CN.md).
   Content preference = translation target when auto-translate is on,
   otherwise the UI language; localized variants first, then the
   repo default README, then whole-README translation if its actual
   content language still differs. */
function readmePreferredLang() {
  return contentLang(); /* v173 single source, see contentLang */
}
function readmeLocalizedCandidates(base = readmePreferredLang()) {
  /* v293 official-localized first: every common Chinese README
     naming (zh-CN / zh_CN / zh-Hans / CN / cn …) is probed via
     the contents listing + language links before any machine
     translation is offered. */
  if (base === "zh") return ["README.zh-CN.md", "README_CN.md", "README-zh-CN.md",
    "README.zh.md", "README_zh-CN.md", "README-zh.md", "README.zh-Hans.md",
    "README_zh-Hans.md", "README.zh_CN.md", "README-CN.md", "README.cn.md",
    "README_zh.md", "README.zh-Hant.md",
    "docs/README.zh-CN.md", "docs/README.zh.md", "docs/zh-CN/README.md"];
  if (base === "en") return ["README.en.md", "README_EN.md", "README-en.md",
    "README.en-US.md", "README_en-US.md", "docs/README.en.md"];
  return [`README.${base}.md`, `README_${base.toUpperCase()}.md`, `README-${base}.md`,
    `docs/README.${base}.md`];
}
function readmeContentLang(md) {
  const plain = plainMdText(String(md || "").slice(0, 12000)
    .replace(/```[\s\S]*?```/g, " ").replace(/~~~[\s\S]*?~~~/g, " "));
  return textLang(plain.slice(0, 4000));
}
function readmeMeaningful(md) {
  /* v256 JSON leak: an API/proxy JSON body ({"configured":...})
     must never be treated as README markdown — reject JSON-shaped
     payloads outright, whatever route delivered them. */
  const head = String(md || "").trimStart();
  if (/^[{[]/.test(head)) {
    try { JSON.parse(head); return false; } catch { /* not JSON */ }
    if (/^\{\s*"/.test(head)) return false;
  }
  const plain = plainMdText(md).replace(/\s+/g, " ").trim();
  return plain.length >= 60 || /!\[[^\]]*\]\(|<img\b|\|.*\|/i.test(md);
}
function readmeSummaryText(d) { return smartSummaryText(d) || T.noSummary; }
/* v227 raw README CN fallback: direct raw.githubusercontent,
   then same-origin /api/media proxy (allowlisted raw host). */
async function rawTextFetch(url, ms = 6000, signal) {
  const route = netRoutePref();
  /* v293 hedged race over direct / own proxy / public mirrors.
     README text is anonymous public bytes, so mirrors may carry it;
     an HTML content-type from any line is rejected (mirror error
     pages must never be parsed as markdown), 404 is definitive. */
  const mirrors = publicMirrorUrls(url);
  const byId = {
    "raw-direct": (sig) => fetchTimeout(url, { signal: sig }, ms),
    "raw-proxy": (sig) => fetchTimeout(
      "/api/media?u=" + encodeURIComponent(url), { signal: sig }, 9000),
    "raw-ghproxy": (sig) => fetchTimeout(
      mirrors.find((m) => m.id === "ghproxy").url,
      { signal: sig, credentials: "omit" }, 8000),
    "raw-jsd": (sig) => fetchTimeout(
      mirrors.find((m) => m.id === "jsd").url,
      { signal: sig, credentials: "omit" }, 8000),
  };
  let order = route === "global" ? ["raw-direct"]
    : route === "cn" ? ["raw-proxy", "raw-ghproxy", "raw-jsd"]
    : routeRank(["raw-direct", "raw-proxy", "raw-ghproxy", "raw-jsd"]);
  if (!mirrors.length)
    order = order.filter((id) => !id.startsWith("raw-gh") && id !== "raw-jsd");
  const { value } = await hedgeRace(
    order.map((id) => ({ id, run: byId[id] })), {
      hedgeMs: weakNet() ? 1800 : 1000, budgetMs: 11000, signal,
      /* v293: a JSON error body (own /api/media proxy 404/502,
         mirror error page) is not README text and must not win
         the race as a "definitive" answer — the fastest wrong
         line used to poison the whole fetch and the digest
         never painted. Only text-shaped answers accept. */
      accept: (r) => (r.ok || r.status === 404) &&
        !/text\/html|application\/json/i.test(r.headers.get("content-type") || ""),
      fallback: (rej) => ({ value: rej[0].value, id: "fallback" }),
    });
  return value;
}
const readmeLangCache = new Map();
async function fetchLocalizedSummary(full, branch) {
  const pref = readmePreferredLang();
  const key = full + "|" + pref;
  if (readmeLangCache.has(key)) return readmeLangCache.get(key);
  let out = null;
  for (const name of readmeLocalizedCandidates(pref).slice(0, 2)) { /* v257 was 9 serial probes */
    try {
      const res = await rawTextFetch(
        `https://raw.githubusercontent.com/${full}/${branch}/${name}`, 6000);
      if (!res.ok) continue;
      const md = (await res.text()).slice(0, 300000);
      if (!readmeMeaningful(md)) continue;
      const fileLang = readmeContentLang(md);
      if (fileLang && fileLang !== pref) continue; /* misnamed file */
      const paras = [];
      for (const raw of md.replace(/```[\s\S]*?```/g, "\n\n").split(/\n\s*\n/)) {
        const text = plainMdText(raw).replace(/\s+/g, " ").trim();
        if (text.length >= 40 && (text.match(/https?:\/\//g) || []).length <= 2) paras.push(text);
        if (paras.length >= 3) break;
      }
      if (paras.length) {
        out = { summary: paras.map((t) => t.slice(0, 420)).join("\n\n"),
          readmeLang: "localized", readmeFile: name, readmeContentLang: fileLang || pref };
        break;
      }
    } catch { /* try next candidate */ }
  }
  readmeLangCache.set(key, out);
  return out;
}
async function applyReadmeLanguage(item, full) {
  const pref = readmePreferredLang();
  if (pref === "zh" && item.summary_zh) {
    item.summary = item.summary_zh;
    item.readmeLang = "localized"; item.readmeContentLang = "zh";
    return item;
  }
  const summaryLang = textLang(item.summary || "");
  if (!item.summary || (summaryLang && summaryLang !== pref)) {
    const loc = await fetchLocalizedSummary(full, item.default_branch || "main");
    if (loc) return Object.assign(item, loc);
  }
  item.readmeContentLang = summaryLang;
  item.readmeLang = summaryLang && summaryLang !== pref ? "original"
    : (pref === "zh" ? "original" : null);
  return item;
}
/* Browser twin of enrich.js extractMediaList (detail direct chain). */
// Browser copy of the pool extractor. tests/web-experience.mjs checks parity.
function extractMediaClient(md, full, branch, readmeFile = "") {
  const BAD_MEDIA = /(shields\.io|badge|codecov|travis|circleci|appveyor|sponsor|opencollective|star-history|contrib|avatar|favicon|\.svg([?#]|$)|actions\/workflows|wakatime|hits\.|visitor|profile-counter|readme-typing|skillicons|devicon|deploy-on|open-btn|open-in|button|scarf\.sh|buymeacoffee|ko-fi|patreon|discord\.com\/api\/guilds|pixel|tracking|analytics)/i;

  /* v183: encode each path segment separately — a branch like
     "feature/x" or "fix #1" must stay one logical ref in the raw URL
     (segment-wise %XX), not break into extra path parts / a fragment. */
  function encodePathSegments(path) {
    return String(path || "").split("/").filter(Boolean)
      .map((s) => encodeURIComponent(s)).join("/");
  }
  function rawRepoUrl(fullName, branch, path) {
    return `https://raw.githubusercontent.com/${encodePathSegments(fullName)}/` +
      `${encodePathSegments(branch || "main")}/${encodePathSegments(path)}`;
  }
  function resolveMedia(url, fullName, branch) {
    if (!url) return null;
    url = url.trim().replace(/^<|>$/g, "").split(/\s+/)[0];
    if (!url || url.startsWith("data:")) return null;
    if (/^https?:\/\//i.test(url) || url.startsWith("//")) {
      /* v192 same host gate as news cleanNewsImg: README media is
         handed to every visitor's browser; private/credential/
         odd-port/IP-literal hosts are dropped, not rendered. */
      let u;
      try { u = new URL(url.startsWith("//") ? "https:" + url : url); }
      catch { return null; }
      const host = u.hostname.toLowerCase().replace(/\.$/, "");
      if (u.protocol !== "https:" || u.username || u.password ||
          (u.port && u.port !== "443") || !host.includes(".") ||
          host === "localhost" || host.endsWith(".localhost") ||
          host.endsWith(".local") || host.endsWith(".internal") ||
          host === "metadata.google.internal" ||
          host === "songsong.win" || host.endsWith(".songsong.win") || /* v200 own domains, same as news gate */
          /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":"))
        return null;
      return u.href;
    }
    // relative to repo root README
    const clean = url.replace(/^\.\//, "").replace(/^\//, "");
    const parts = [];
    for (const p of clean.split("/")) {
      if (p === "..") parts.pop();
      else if (p && p !== ".") parts.push(p);
    }
    /* keep query/fragment suffixes on the file part intact-ish: only
       the repo/branch segments are re-encoded here, file segments keep
       their original spelling (already-encoded %XX must not double). */
    return `https://raw.githubusercontent.com/${encodePathSegments(fullName)}/` +
      `${encodePathSegments(branch || "main")}/${parts.join("/")}`;
  }

  /* Mine ALL valuable README media, ranked: demo video > demo GIF >
     big screenshot > architecture diagram > other image. Badges, logos,
     sponsor walls, avatars and tiny icons are filtered out. Each entry:
     {t: "video"|"gif"|"img", u: url, k, w?, h?} where k is honest:
     "demo" only on explicit demo evidence, "shot" only on explicit
     screenshot evidence, "arch" diagram, otherwise "image" （配图） —
     never default-label an illustration a screenshot. */
  function mediaKind(hint) {
    const h = String(hint || "").toLowerCase();
    if (/(architecture|diagram|flowchart|pipeline|system[-_ ]?design|架构|流程图|原理图)/.test(h)) return "arch";
    if (/(^|[\/_.\- ])(demo|preview|showcase|walkthrough)([\/_.\- ]|$)|in action|录屏|演示|效果图|实机/.test(h)) return "demo";
    if (/(screenshot|screen[-_ ]?shot|screen[-_ ]?capture|screenshots|界面截图|应用截图|软件截图|(^|[\/_.\- ])screenshots?([\/_.\- ]|$)|(^|[\/_.\- ])(ui|dashboard)([\/_.\- ]|$)|界面|截图)/.test(h)) return "shot";
    return "image";
  }
  const LOGO_MEDIA = /(^|[\/_-])(logo|icon|favicon|avatar|banner|header|cover|og[-_]?image|social[-_]?preview)([\/_.-]|$)/i;
  function extractMediaList(md, fullName, branch, readmeFile) {
    /* v183: collect in DOCUMENT order (pos = match index), filter
       first, cap last. The old per-type caps (40 md images, then refs,
       then html...) let a badge wall at the top exhaust the budget
       before a demo video further down was even seen, and "earlier"
       meant per-type order, not where it sits in the README.
       srcKind records the embedding context: an extension-less
       user-attachments URL is a video in <video>, an image in <img>,
       and unknowable as a bare link (must not default to img). */
    md = String(md || "").replace(/```[\s\S]*?```|<!--[\s\S]*?-->/g, "\n");
    const found = []; // {url, alt, w, h, pos, srcKind}
    let m;
    const mdImg = /!\[([^\]]*)\]\(([^)\s]+(?:\([^)]*\))?[^)\s]*)(?:\s+"[^"]*")?\)/g; /* v181 paren URLs */
    while ((m = mdImg.exec(md)))
      found.push({ url: m[2], alt: m[1] || "", pos: m.index, srcKind: "img" });
    /* v181 reference-style images ![alt][ref] + [ref]: url */
    const refs = Object.create(null);
    for (const rm of md.matchAll(/^\s*\[([^\]]+)\]:\s*(\S+)/gm)) refs[rm[1].toLowerCase()] = rm[2];
    const refImg = /!\[([^\]]*)\]\[([^\]]+)\]/g;
    while ((m = refImg.exec(md))) {
      const u = refs[m[2].toLowerCase()];
      if (u) found.push({ url: u, alt: m[1] || "", pos: m.index, srcKind: "img" });
    }
    const attr = (tag, name) => {
      const m = new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(tag);
      return (m?.[1] ?? m?.[2] ?? m?.[3] ?? "").replace(/&amp;/gi, "&");
    };
    const pixels = (value) => /^\d+(?:px)?$/i.test(value) ? parseInt(value, 10) : null;
    // A <picture> source is not a video. Only video descendants inherit video context.
    let video = false;
    const tags = /<\/?(?:img|video|source)\b[^>]*>/gi;
    while ((m = tags.exec(md))) {
      const tag = m[0];
      if (/^<\/video/i.test(tag)) { video = false; continue; }
      const image = /^<img/i.test(tag);
      if (/^<video/i.test(tag)) video = !/\/>$/.test(tag);
      if (!image && !video && !/^<video/i.test(tag)) continue;
      const url = attr(tag, "src");
      if (!url) continue;
      const w = pixels(attr(tag, "width")), h = pixels(attr(tag, "height"));
      if ((w !== null && w < 240) || (h !== null && h <= 80)) continue;
      found.push({url, alt: attr(tag,"alt"), w, h, pos:m.index, srcKind:image ? "img" : "video"});
    }
    /* bare links: video extensions, plus extension-less
       user-attachments assets (GitHub's uploaded-video URLs) — the
       latter stay srcKind "link" so they are not misread as images */
    const mdVideo = /\[[^\]]*\]\(([^)\s]+(?:\.(?:mp4|webm|mov)(?:\?[^)\s]*)?|user-attachments\/assets\/[0-9a-f-]{36}))\)/gi;
    while ((m = mdVideo.exec(md)))
      found.push({ url: m[1], alt: "", pos: m.index, srcKind: "link" });
    for (const line of md.matchAll(/^\s*(https:\/\/github\.com\/user-attachments\/assets\/[0-9a-f-]{36})\s*$/gim))
      found.push({url:line[1], alt:"", pos:line.index, srcKind:"link"});
    found.sort((a, b) => a.pos - b.pos);
    found.forEach((c, i) => { c.rank = i; });

    const seen = new Set();
    const scored = [];
    for (const c of found) {
      const relative = !/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(c.url);
      const dir = readmeFile.slice(0, readmeFile.lastIndexOf("/") + 1);
      const u = resolveMedia(relative ? dir + c.url : c.url, fullName, branch);
      if (!u || seen.has(u) || BAD_MEDIA.test(u)) continue;
      const extVideo = /\.(mp4|webm|mov)([?#]|$)/i.test(u);
      const isGif = /\.gif([?#]|$)/i.test(u) && c.srcKind !== "video";
      /* v183 context decides extension-less assets: <video>/bare-link
         user-attachments = video, <img>/md-image = image; a bare
         githubusercontent URL with no extension and no img context
         is unknown and dropped, never guessed as an image. */
      const isVideo = extVideo || c.srcKind === "video" ||
        (c.srcKind === "link" && /user-attachments\/assets\//i.test(u));
      const isImg = !isVideo && !isGif &&
        (/\.(png|jpe?g|webp|avif)(\?|$)/i.test(u) ||
          (c.srcKind === "img" && /user-attachments|githubusercontent/i.test(u)));
      if (!isVideo && !isGif && !isImg) continue;
      const hint = `${c.alt} ${u}`.toLowerCase();
      const kind = mediaKind(hint);
      const isDemo = kind === "demo", isShot = kind === "shot", isArch = kind === "arch";
      if (!isVideo && LOGO_MEDIA.test(u)) continue; /* v198 logo is logo even when alt says screenshot */
      if (c.w && c.h && (c.w / c.h > 4 || c.w / c.h < 0.25)) continue; // banner strip
      /* v183 gif gate: a small/unknown gif (spinner, reaction, badge
         animation) must not outrank a real screenshot. Explicit demo/
         shot gifs and large gifs keep the high tier; the rest need
         demo/shot evidence or width >= 480 to enter at all when the
         README also offers stills — handled by demotion below. */
      if (isGif && c.w && c.w < 240) continue;
      seen.add(u);
      let score = isVideo ? 100
        : isGif ? (isDemo || isShot || (c.w && c.w >= 480) ? 90 : 58)
        : 50;
      if (isDemo) score += 30;
      if (isShot) score += 22;
      if (isArch) score += 8;
      if (c.w && c.w >= 800) score += 10;
      else if (c.w && c.w >= 480) score += 5;
      score += Math.max(0, 12 - c.rank); // earlier in README = more central
      scored.push({
        t: isVideo ? "video" : isGif ? "gif" : "img",
        u, k: kind,
        ...(c.w ? { w: c.w } : {}), ...(c.h ? { h: c.h } : {}),
        _s: score, _p: c.pos,
      });
    }
    scored.sort((a, b) => b._s - a._s || a._p - b._p);
    return scored.slice(0, 8).map(({ _s, _p, ...rest }) => rest); /* cap after filtering */
  }
  return extractMediaList(md, full, branch, readmeFile).filter(x => safeMedia(x.u));
}
const detailCache = new Map();
const detailCacheKey = (full) => `${full}|${LANG}|${readmePreferredLang()}`; /* v155 no cross-language cache */
function detailCacheGet(full) {
  const key = detailCacheKey(full);
  const hit = detailCache.get(key);
  if (hit && Date.now() - hit.ts < 3600000) return hit.item;
  const stored = pruneTimedCache(store.getObject("detailCache"), 24, 3600000);
  const rec = stored[key];
  if (rec?.item && typeof rec.item === "object") {
    detailCache.set(key, rec);
    return rec.item;
  }
  return null;
}
function detailCacheSet(full, item) {
  const key = detailCacheKey(full);
  const rec = { ts: Date.now(), item };
  detailCache.set(key, rec);
  if (detailCache.size > 24)
    for (const k of [...detailCache.keys()].slice(0, detailCache.size - 24))
      detailCache.delete(k);
  const stored = pruneTimedCache(store.getObject("detailCache"), 23, 3600000);
  stored[key] = rec;
  store.set("detailCache", stored);
}
/* v184 README/detail in-flight dedup: neighbour prefetch, rail,
   sheet and deep-link all call fetchRepoDetail for the same repo
   within the same second — without this each one re-downloaded
   the repo + README candidates in parallel. One promise per
   cache key; failures evict so a retry can actually retry. */
const detailInflight = new Map();
async function fetchRepoDetail(full) {
  if (!validFullName(full)) throw new Error("invalid repo name");
  const cached = detailCacheGet(full);
  if (cached) return cached;
  const key = detailCacheKey(full);
  if (detailInflight.has(key)) return detailInflight.get(key);
  const p = (async () => {
    const item = await fetchRepoDetailFresh(full);
    if (item) detailCacheSet(full, item);
    return item;
  })();
  detailInflight.set(key, p);
  try { return await p; }
  finally { if (detailInflight.get(key) === p) detailInflight.delete(key); }
}
async function fetchRepoDetailFresh(full) {
  await loadFeedPool().catch(() => null);
  const hit = feedPool?.byName.get(full);
  if (hit && (hit.summary || (hit.media_list || []).length)) { /* v125 slim pool: no enriched_at */
    const item = { ...hit };
    return applyReadmeLanguage(item, full);
  }
  const item = borrowFromPool(normalizeRepo(await ghDirect(`/repos/${full}`)));
  try {
    const res = await rawTextFetch(`https://raw.githubusercontent.com/${full}/${item.default_branch}/README.md`, 8000);
    if (res.ok) {
      const md = (await res.text()).slice(0, 300000);
      const noCode = md.replace(/```[\s\S]*?```/g, "\n\n");
      const paras = [];
      for (const raw of noCode.split(/\n\s*\n/)) {
        const text = plainMdText(raw).replace(/\s+/g, " ").trim();
        if (text.length >= 40 && (text.match(/https?:\/\//g) || []).length <= 2) paras.push(text);
        if (paras.length >= 3) break;
      }
      if (paras.length) {
        item.summary = paras.map((t) => t.slice(0, 420)).join("\n\n");
        if (!item.hook || item.hook === item.description) item.hook = paras[0].slice(0, 112);
      }
      if (!(item.media_list || []).length) {
        item.media_list = extractMediaClient(md, full, item.default_branch);
        if (item.media_list.length) item.media = item.media_list[0].u;
      }
      const installLine = md.split("\n").map((l) => l.trim().replace(/^\$\s*/, ""))
        .find((l) => /^(npm|pnpm|yarn|bun|pip|pipx|uv|brew|cargo|go|docker|git|npx)\b/i.test(l) &&
          /\b(install|add|clone|run|get|create|init|up|pull)\b/i.test(l) && l.length <= 140);
      if (installLine && !item.install) item.install = installLine;
      const deploy = [];
      for (const m of md.matchAll(/https:\/\/(?:deploy\.workers\.cloudflare\.com|vercel\.com\/new|app\.netlify\.com\/start)[^\s)"'<>]*/g)) {
        const label = m[0].includes("cloudflare") ? "Deploy to Cloudflare"
          : m[0].includes("vercel") ? "Deploy to Vercel" : "Deploy to Netlify";
        if (!deploy.some((d) => d.label === label)) deploy.push({ label, url: m[0] });
      }
      if (deploy.length) item.deploy = deploy;
    }
  } catch { /* card data still renders */ }
  return applyReadmeLanguage(item, full);
}

/* static feed pool (GitHub Actions hourly -> feed.json) ---------- */
/* v244 CN direct: same-origin pool FIRST (CF edge, brotli, preloaded
   from <head>, SW stale-while-revalidate). Before, raw.githubusercontent
   went first and every CN first screen paid its slow/blocked connect
   (up to the 2.5s timeout) before even trying the site copy.
   Degrade chain: site -> pages.dev mirror (same deployment, other
   hostname) -> raw (hourly-freshest). If the site copy is stale the
   raw pool upgrades feedPool in the background, never blocking. */
const FEED_URLS = [
  "/feed.json",
  "https://gitgit.pages.dev/feed.json",
  "https://raw.githubusercontent.com/songoao25/gitgit/main/site/feed.json",
  /* v413 #55: the main domain serves the live KV pool (CORS *); the
     pages.dev mirror is a deploy snapshot that can lag hours. Mirror
     visitors race this line so both domains read the same pool. */
  "https://gitgit.songsong.win/feed.json",
];
let feedPool = null;       // {generated_at, items, byName}
let v1PendingItems = [];   // v360 Feed v1 arrivals waiting for the unread area
// The v1 sync loop handles live deltas. Revalidate the static base separately
// after a missed build, including a long sleep or a network reconnect.
let lastPoolCheck = -Infinity;
function checkPoolAge() {
  if (!feedPool || document.hidden || navigator.onLine === false ||
      currentView !== "home" || feedMode !== "home" || sheetOpen ||
      feedBusy() || loadByChannel.has(channel) || feedPoolPromise) return;
  const now = Date.now();
  if (now - lastPoolCheck < 60000 || now - Date.parse(feedPool.generated_at) < 20 * 60000) return;
  lastPoolCheck = now;
  silentPoolRefresh().catch(() => {});
}
setInterval(checkPoolAge, 5 * 60000);
document.addEventListener("visibilitychange", checkPoolAge);
addEventListener("online", checkPoolAge);
let feedPoolPromise = null, forcedPool = null, fetchingFresh = false;
async function loadFeedPool(force = false) {
  if (feedPool && !force) return feedPool;
  if (feedPoolPromise) {
    if (!force || fetchingFresh) return feedPoolPromise;
    // Join one real revalidation behind initial cache hydration.
    if (!forcedPool) forcedPool = feedPoolPromise.catch(() => null)
      .then(() => loadFeedPool(true)).finally(() => { forcedPool = null; });
    return forcedPool;
  }
  fetchingFresh = force;
  feedPoolPromise = (async () => {
    /* v183 sequential sources: raw first (hourly pool, usually
       freshest); the ~600KB site copy is downloaded ONLY when raw
       fails, is invalid, or is stale — never both in parallel.
       A stale-but-valid raw pool still beats nothing if the site
       copy also fails or is older. */
    const FEED_STALE_MS = 6 * 3600000; /* hourly pool: 6 missed runs */
    const validateFeed = (data) => {
      if (!data || typeof data !== "object" || Array.isArray(data))
        throw new Error("feed invalid");
      const gen = Date.parse(data.generated_at || "");
      if (!Number.isFinite(gen) || gen > Date.now() + 3600000)
        throw new Error("feed invalid generated_at");
      if (!Array.isArray(data.items) || data.items.length < 20 ||
          data.items.length > 5000)
        throw new Error("feed invalid items");
      const seenNames = new Set();
      const strArr = (v) => v == null ||
        (Array.isArray(v) && v.every((x) => typeof x === "string"));
      for (const i of data.items) {
        /* v198 aligned with pool validatePool: lowercase dup,
           string-array topics/channels, media entry shape/host */
        if (!i || typeof i !== "object" || !validFullName(i.full_name) ||
            i.owner !== i.full_name.split("/")[0] ||
            i.name !== i.full_name.split("/")[1] ||
            seenNames.has(i.full_name.toLowerCase()) ||
            !Number.isFinite(i.stars) || i.stars < 0 ||
            !Number.isFinite(i.forks) || i.forks < 0 ||
            !strArr(i.topics) || !strArr(i.channels) ||
            (i.media_list != null && (!Array.isArray(i.media_list) ||
              i.media_list.some((m) => !m || typeof m !== "object" ||
                !["img", "gif", "video"].includes(m.t) ||
                typeof m.u !== "string" ||
                !(m.u.startsWith("@") || safeMedia(m.u))))))
          throw new Error("feed invalid item");
        seenNames.add(i.full_name.toLowerCase());
      }
      return data;
    };
    const fetchFeed = async (url, signal) => {
      /* credentials omit matches the <head> preload (anonymous) so the
         preloaded response is reused, not downloaded twice. Mirror
         lines are anonymous public bytes only, same omit. */
      const res = await fetchTimeout(url,
        { credentials: "omit", cache: force ? "reload" : "default",
          signal },
        url.includes("raw.githubusercontent") ? 4000 : 6000);
      if (!res.ok) throw new Error(`feed ${res.status}`);
      return validateFeed(await res.json());
    };
    const applyPool = (data, feedLine) => {
      // A slower cache or an old raw upgrade must not roll back the winner.
      if (feedPool && Date.parse(data.generated_at) < Date.parse(feedPool.generated_at))
        return feedPool;
      /* auditB P0-1: winning line decides trust — third-party
         mirror pools render downgraded (sanitizePoolItem strips
         install/deploy/homepage); own/GitHub lines keep fields.
         @relative expansion + branch validation happen inside
         sanitize for every source. */
      const untrustedMirror = THIRD_PARTY_FEED_LINES.has(feedLine);
      /* v125 slim pool: derive dropped fields client-side */
      for (const i of data.items) {
        sanitizePoolItem(i, untrustedMirror);
        if (!i.media && (i.media_list || []).length) i.media = i.media_list[0].u;
        i.topics = i.topics || []; i.channels = i.channels || [];
        if (!i.description && i.hook) i.description = i.hook;
      }
      const prevPoolGen = feedPool?.generated_at || "";
      feedPool = { generated_at: data.generated_at, items: data.items,
        untrustedMirror,
        byName: new Map(data.items.map((i) => [i.full_name, i])) };
      /* v433 a refreshed pool dirties pool-channel caches; they
         serve the old batch first and refresh behind it. */
      if (prevPoolGen && prevPoolGen !== data.generated_at)
        window.__channelCache?.dirty(CHANNEL_IDS.filter((c) =>
          !["news", "following", "gitcode"].includes(c)), "pool");
      return feedPool;
    };
    /* v293 hedged multi-line race (was serial: worst 6+6+4s of
       blank waiting). Own site first (preload + SW), own mirror
       joins at the hedge, then ranked public lines (raw / gh-proxy
       / jsDelivr) — first structurally-valid pool wins, losers
       aborted. Mirror pools get extra integrity gates: a pool
       older than 26h from a third party is discarded, never
       rendered (stale-cache or tampered mirror cannot pin users
       to an old/fake feed; own lines keep the v244 behaviour),
       and a fresh mirror pool still renders downgraded —
       install/deploy/homepage stripped (auditB P0-1). */
    const feedLines = {
      "feed-site": FEED_URLS[0],
      "feed-mirror": FEED_URLS[1],
      "feed-raw": FEED_URLS[2],
      "feed-main": FEED_URLS[3],
      "feed-ghproxy": MIRROR_PREFIXES[0] + FEED_URLS[2],
      "feed-jsd":
        "https://fastly.jsdelivr.net/gh/songoao25/gitgit@main/site/feed.json",
    };
    /* v360 Feed v1: first paint prefers the last verified healthy snapshot
       stored locally by the sync module; network revalidation still follows
       through the sync loop. Falls through to the legacy pool on no cache. */
    if (!force && window.GitGitFeedV1) {
      try {
        const v1st = window.GitGitFeedV1.getState();
        if (v1st && v1st.healthy && Array.isArray(v1st.items) && v1st.items.length >= 20)
          return applyPool({
            generated_at: v1st.generated_at || new Date().toISOString(),
            items: v1st.items.slice(),
          }, "feed-site");
      } catch { /* cache read never blocks the pool */ }
    }
    const pref = netRoutePref();
    /* v413 #55: on the mirror, same-origin IS the stale snapshot and
       feed-mirror would duplicate it; the live main-domain pool takes
       that slot. On the main domain same-origin already is the KV pool
       and the mirror stays the second own line. */
    const onMirror = globalThis.location?.hostname === "gitgit.pages.dev";
    const secondOwn = onMirror ? "feed-main" : "feed-mirror";
    const order = pref === "global"
      ? ["feed-raw", "feed-site", secondOwn]
      : ["feed-site", secondOwn,
         ...routeRank(["feed-raw", "feed-ghproxy", "feed-jsd"])];
    const { value: data, id: feedLine } = await hedgeRace(
      order.map((id) => ({ id,
        run: (signal) => fetchFeed(feedLines[id], signal) })), {
        hedgeMs: weakNet() ? 2500 : 1200, budgetMs: 9000,
        /* v300 freshness gate: third-party mirror pool older
           than 2h must not beat own lines (measured jsDelivr
           serving a 3h-old pool); if every line is stale/failed
           the freshest rejected pool still renders, no blank. */
        accept: (d, id) => {
          const age = Date.now() - Date.parse(d.generated_at);
          if (THIRD_PARTY_FEED_LINES.has(id)) return age < 2 * 3600000;
          /* v413 #55 freshness over identity: an own snapshot line
             older than 90min must not win on speed alone while a
             fresher own/raw line is still racing. Rejected pools are
             kept by fallback(), so if every line is stale or down
             the freshest one still renders — never a blank feed. */
          if ((id === "feed-site" || id === "feed-mirror") &&
              age > 90 * 60000) return false;
          return true;
        },
        fallback: (rej) => {
          const pools = rej.filter((x) => x.value?.items);
          if (!pools.length) throw new Error("feed failed");
          return pools.sort((a, b) =>
            Date.parse(b.value.generated_at) -
            Date.parse(a.value.generated_at))[0];
        },
      }).catch((e) => { throw e || new Error("feed failed"); });
    const pool = applyPool(data, feedLine);
    /* v244 background freshness upgrade: site copy can lag the hourly
       raw pool between deploys; if >90min old, fetch raw behind the
       already-rendered first screen and swap the pool for the next
       channel/refresh. Never blocks, never throws. */
    if (feedLine !== "feed-raw" && Date.now() - Date.parse(data.generated_at) > 20 * 60000) {
      /* v413 #55: upgrade via the live main-domain pool first (the
         mirror snapshot case), then raw; first newer pool swaps in
         for the next channel/refresh, never blocking first paint. */
      (async () => {
        for (const id of ["feed-main", "feed-raw"]) {
          if (id === feedLine) continue;
          if (id === "feed-main" &&
              globalThis.location?.hostname === "gitgit.songsong.win") continue;
          try {
            const d = await fetchFeed(feedLines[id]);
            if (Date.parse(d.generated_at) > Date.parse(pool.generated_at)) {
              applyPool(d, id);
              return;
            }
          } catch { /* next line; stale pool keeps rendering */ }
        }
      })();
    }
    return pool;
  })();
  try { return await feedPoolPromise; }
  finally { feedPoolPromise = null; fetchingFresh = false; }
}
function hashNum(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 2246822519); h ^= h >>> 16;
  return h >>> 0;
}
const hashRand = (str) => (hashNum(str) % 10000) / 10000;

/* v306 Rust core worker (core-worker.js?v=306) — app.js as DOM
   thin shell: sorting / search order / springs prefer the Rust
   core, JS is the same-semantics fallback, and no frame or
   first paint ever waits on the worker. Pattern everywhere:
   cached Rust result if present -> apply synchronously; else
   JS computes now and the job is dispatched (idle where the
   payload is large) so the next identical call is Rust-served.
   Worker construction is idle-only; failures are silent (a
   per-job {error} reply drops that job, a worker-level error
   marks it dead for the session — no retry spam, JS stands;
   spring curves already built stay valid).
   Real protocol (typed arrays transferred, indices refer to
   the input array order):
     -> {id, type:"mmr", scores:F32, owner:U32, lang:U32,
         topicLo:U32, topicHi:U32, novelty:F32, rand:F32,
         window, outCount, exploreEvery}
     <- {id, type:"mmr", indices:U32, count}
     -> {id, type:"search", tier:I32, score:F32}
     <- {id, type:"search", indices:U32, count}
     -> {id, type:"spring", state:F32 (n*5 x,v,target,k,c), dt}
     <- {id, type:"spring", state:F32}
     <- {id, error:"..."} on any job failure
   Known semantic deltas vs JS, all bounded: f32 vs f64 scores,
   topic overlap via 64-bit mask (top-64 frequent topics get
   bits, rarer topics dropped from overlap), owner/lang 0=none
   never blocks/penalises. Scoring (weight computation in
   scoreLocalItems, search text scoring) has no worker message
   type yet, so it stays JS — but sibling-channel scoring runs
   in idle slices (below) so the switch path hits a Rust order.
   A future {type:"score"} worker job is the remaining step to
   move scoring itself; unknown types error, so none is sent. */
const CORE_MMR_WINDOW = 160, CORE_MMR_SELECT = 120; /* v306 */
let coreWorker = null, coreWorkerReady = false, coreWorkerDead = false;
let coreMsgId = 0, coreIdleQueued = false;
const coreMmrCache = new Map();    /* key -> Uint32Array full perm */
const coreSearchCache = new Map(); /* key -> Uint32Array indices */
const coreSearchInflight = new Set();
let coreShadowQueue = [];          /* [{scored, chan, seed, exploreEvery}] */
let corePrecomputeQueue = null;    /* {seed, chans, active} */
let corePrecomputeSeed = "";
let coreSpringBuild = null;        /* {names, data, step, timer} */
const corePending = new Map(); /* id -> {kind, n?, select?, key?} */
function coreIdle(fn, timeout) {
  (window.requestIdleCallback || ((f) => setTimeout(f, 800)))(fn, { timeout });
}
function coreDictId(map, key, base = 1) {
  let id = map.get(key);
  if (id === undefined) { id = map.size + base; map.set(key, id); }
  return id;
}
/* Fingerprint of everything MMR reads; a hit means the cached
   worker order is for this exact scored array. Collision cost is
   bounded: order is validated as a permutation and applied to
   the fresh items, so worst case is a different sane order. */
function coreMmrKey(scored, chan, seed, exploreEvery) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { h ^= v >>> 0; h = Math.imul(h, 16777619); };
  mix(hashNum(`${chan}:${seed}`)); mix(exploreEvery); mix(scored.length);
  for (const x of scored) {
    mix(hashNum(x.it.full_name || ""));
    mix(Math.round(x.w * 1e6));
    mix(Math.round(x.novelty * 1e6)); mix(Math.round(x.rand * 1e6));
    mix(hashNum(x.owner || "")); mix(hashNum(x.lang || ""));
    mix(x.topics.size);
    for (const t of x.topics) mix(hashNum(t));
  }
  return (h >>> 0).toString(36) + ":" + scored.length;
}
function coreValidOrder(order, n, select) {
  if (!order || typeof order.length !== "number") return null;
  if (order.length !== n && order.length !== select) return null;
  const seenIdx = new Uint8Array(n), out = new Uint32Array(n);
  for (let i = 0; i < order.length; i++) {
    const v = order[i];
    if (!Number.isInteger(v) || v < 0 || v >= n || seenIdx[v]) return null;
    seenIdx[v] = 1; out[i] = v;
  }
  if (order.length === n) return out;
  let p = order.length; /* selected head + score-order rest */
  for (let i = 0; i < n; i++) if (!seenIdx[i]) out[p++] = i;
  return out;
}
function coreCacheSet(map, key, value, cap) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > cap) map.delete(map.keys().next().value);
}
function corePost(msg, transfer, pend) {
  if (!coreWorker || coreWorkerDead) return false;
  const id = ++coreMsgId;
  corePending.set(id, pend);
  try { coreWorker.postMessage({ ...msg, id }, transfer); return true; }
  catch { corePending.delete(id); return false; }
}
function coreWorkerFail() {
  coreWorkerDead = true; coreWorkerReady = false;
  corePending.clear(); coreSearchInflight.clear();
  coreShadowQueue = []; corePrecomputeQueue = null;
  if (coreSpringBuild) { clearTimeout(coreSpringBuild.timer); coreSpringBuild = null; }
  try { coreWorker?.terminate(); } catch {}
  coreWorker = null;
}
function coreDispatchMmr(snap) {
  if (!coreWorker || coreWorkerDead) return;
  const { scored, chan, seed, exploreEvery } = snap;
  const n = scored.length;
  if (n < 2) return;
  const key = coreMmrKey(scored, chan, seed, exploreEvery);
  if (coreMmrCache.has(key)) return;
  let pendingMmr = 0;
  for (const p of corePending.values()) if (p.kind === "mmr") pendingMmr++;
  if (pendingMmr >= 16) return; /* worker wedged: JS keeps serving */
  try {
    const scores = new Float32Array(n), novelty = new Float32Array(n),
      rand = new Float32Array(n);
    const owner = new Uint32Array(n), lang = new Uint32Array(n),
      topicLo = new Uint32Array(n), topicHi = new Uint32Array(n);
    const ownerIds = new Map(), langIds = new Map();
    /* 64-bit topic mask: bits to the most frequent topics among
       entries that can be scanned/picked (window + select);
       rarer topics drop out of overlap instead of colliding */
    const freq = new Map();
    const scanN = Math.min(n, CORE_MMR_WINDOW + CORE_MMR_SELECT);
    for (let i = 0; i < scanN; i++)
      for (const t of scored[i].topics) freq.set(t, (freq.get(t) || 0) + 1);
    const bitOf = new Map([...freq.entries()]
      .sort((a, b) => b[1] - a[1]).slice(0, 64)
      .map(([t], bit) => [t, bit]));
    scored.forEach((x, i) => {
      scores[i] = x.w; novelty[i] = x.novelty; rand[i] = x.rand;
      owner[i] = x.owner ? coreDictId(ownerIds, x.owner) : 0;
      lang[i] = x.lang ? coreDictId(langIds, x.lang) : 0;
      for (const t of x.topics) {
        const bit = bitOf.get(t);
        if (bit === undefined) continue;
        if (bit < 32) topicLo[i] |= 1 << bit;
        else topicHi[i] |= 1 << (bit - 32);
      }
    });
    corePost({ type: "mmr", scores, owner, lang, topicLo, topicHi,
      novelty, rand, window: CORE_MMR_WINDOW,
      outCount: CORE_MMR_SELECT, exploreEvery },
      [scores.buffer, owner.buffer, lang.buffer, topicLo.buffer,
       topicHi.buffer, novelty.buffer, rand.buffer],
      { kind: "mmr", n, select: Math.min(CORE_MMR_SELECT, n), key });
  } catch { /* silent JS fallback */ }
}
function flushCoreShadow() {
  if (!coreWorker || coreWorkerDead) return;
  const queue = coreShadowQueue;
  coreShadowQueue = [];
  for (const snap of queue) coreDispatchMmr(snap);
}
function ensureCoreWorker() { /* idle callbacks only, never a frame */
  if (coreWorker || coreWorkerDead || typeof Worker === "undefined")
    return coreWorker;
  try { coreWorker = new Worker("core-worker.js?v=306"); }
  catch { coreWorkerDead = true; return null; }
  coreWorker.onmessage = (e) => {
    const msg = e.data || {};
    const pend = corePending.get(msg.id);
    if (pend) corePending.delete(msg.id);
    if (msg.error) { /* per-job failure: drop it, JS already served;
                        worker retries wasm load on the next job */
      if (pend?.kind === "spring" && coreSpringBuild) {
        clearTimeout(coreSpringBuild.timer); coreSpringBuild = null;
      }
      if (pend?.kind === "search") coreSearchInflight.delete(pend.key);
      return;
    }
    coreWorkerReady = true;
    if (!pend) return;
    try {
      if (pend.kind === "mmr" && msg.type === "mmr") {
        const order = coreValidOrder(msg.indices, pend.n, pend.select);
        if (order) coreCacheSet(coreMmrCache, pend.key, order, 12);
      } else if (pend.kind === "search" && msg.type === "search") {
        coreSearchInflight.delete(pend.key);
        const order = coreValidOrder(msg.indices, pend.n, pend.n);
        if (order) coreCacheSet(coreSearchCache, pend.key, order, 8);
      } else if (pend.kind === "spring" && msg.type === "spring") {
        coreSpringReply(msg.state);
      }
    } catch { /* silent */ }
  };
  coreWorker.onerror = coreWorkerFail;
  coreWorker.onmessageerror = coreWorkerFail;
  /* spring-curve build doubles as warmup: first job lazy-loads
     the wasm inside the worker, off the main thread entirely */
  coreBuildSpringCurves();
  return coreWorker;
}
/* v306 Rust spring curves: 75 steps of dt=1/60 (1.25s, envelope
   <3e-5 by then), all springs x A/B bodies in one batch state,
   stepped reply-to-reply so nothing piles up in the worker */
const CORE_SPRING_DT = 1 / 60, CORE_SPRING_STEPS = 75;
function coreBuildSpringCurves() {
  if (coreSpringBuild || coreSpringCurves.size ||
      !coreWorker || coreWorkerDead) return;
  const names = Object.keys(SPRINGS);
  const data = new Map(names.map((name) =>
    [name, { ax: [1], av: [0], bx: [0], bv: [1] }]));
  coreSpringBuild = { names, data, step: 0, timer: 0 };
  const state = new Float32Array(names.length * 2 * 5);
  names.forEach((name, i) => {
    const { k, c } = SPRINGS[name];
    state.set([1, 0, 0, k, c], i * 10);     /* A: unit displacement */
    state.set([0, 1, 0, k, c], i * 10 + 5); /* B: unit velocity */
  });
  coreSpringStep(state);
}
function coreSpringStep(state) {
  const build = coreSpringBuild;
  if (!build) return;
  clearTimeout(build.timer);
  build.timer = setTimeout(() => { /* wedged: JS integrator stands */
    if (coreSpringBuild === build) coreSpringBuild = null;
  }, 10000);
  if (!corePost({ type: "spring", state, dt: CORE_SPRING_DT },
      [state.buffer], { kind: "spring" })) coreSpringBuild = null;
}
function coreSpringReply(state) {
  const build = coreSpringBuild;
  if (!build || !state || state.length !== build.names.length * 10) return;
  build.names.forEach((name, i) => {
    const d = build.data.get(name);
    d.ax.push(state[i * 10]); d.av.push(state[i * 10 + 1]);
    d.bx.push(state[i * 10 + 5]); d.bv.push(state[i * 10 + 6]);
  });
  if (++build.step < CORE_SPRING_STEPS) { coreSpringStep(state); return; }
  clearTimeout(build.timer);
  for (const name of build.names) {
    const d = build.data.get(name);
    coreSpringCurves.set(name, { dt: CORE_SPRING_DT,
      ax: Float32Array.from(d.ax), av: Float32Array.from(d.av),
      bx: Float32Array.from(d.bx), bv: Float32Array.from(d.bv) });
  }
  coreSpringBuild = null;
}
function coreQueueIdle() {
  if (coreIdleQueued) return;
  coreIdleQueued = true;
  coreIdle(() => {
    coreIdleQueued = false;
    if (!ensureCoreWorker()) {
      coreShadowQueue = []; corePrecomputeQueue = null; return;
    }
    flushCoreShadow();
    corePrecomputeStep();
  }, 4000);
}
function scheduleCoreShadow(scored, chan, seed, exploreEvery) {
  if (coreWorkerDead || scored.length < 2) return;
  coreShadowQueue = coreShadowQueue
    .filter((s) => !(s.chan === chan && s.seed === seed));
  coreShadowQueue.push({ scored, chan, seed, exploreEvery });
  if (coreShadowQueue.length > 16)
    coreShadowQueue.splice(0, coreShadowQueue.length - 16);
  coreQueueIdle();
}
/* v306 sibling-channel precompute, once per seed: score each
   other local channel in its own idle slice and dispatch its
   MMR to Rust, so a channel switch hits a cached Rust order
   instead of scanning in JS. gitcode/following are not local
   pool partitions. Scoring itself is JS (no worker score job
   yet) — idle slices keep it off the switch/frame path; the
   switch still re-scores to fingerprint-check the cache, so
   prefs/seen drift can never resurrect a stale order. */
function scheduleCorePrecompute(chan, seed) {
  if (coreWorkerDead || seed === corePrecomputeSeed) return;
  corePrecomputeSeed = seed;
  corePrecomputeQueue = { seed, active: false,
    chans: visibleChannels()
      .filter((id) => id !== chan && id !== "gitcode" && id !== "following") };
  coreQueueIdle();
}
function corePrecomputeStep() {
  const job = corePrecomputeQueue;
  if (!job || job.active || !coreWorker || coreWorkerDead) return;
  if (job.seed !== sessionSeed) { corePrecomputeQueue = null; return; }
  const chan = job.chans.shift();
  if (!chan) { corePrecomputeQueue = null; return; }
  job.active = true;
  try {
    if (feedPool?.items?.length) {
      const items = localItemsFor(chan);
      if (items.length >= 2) {
        const { scored, exploreEvery } = scoreLocalItems(items, chan, job.seed);
        coreDispatchMmr({ scored, chan, seed: job.seed, exploreEvery });
      }
    }
  } catch { /* silent: switch path JS-ranks as before */ }
  job.active = false;
  if (job.chans.length) coreIdle(() => corePrecomputeStep(), 4000);
  else if (corePrecomputeQueue === job) corePrecomputeQueue = null;
}
/* v306 Rust-first search order: cached permutation or null
   (caller JS-sorts now); on a miss, dispatch tier/score typed
   arrays to fill the cache. Never awaited, capped in flight so
   typing cannot pile jobs into the worker. Worker construction
   stays idle-only, so a search before prewarm just JS-sorts. */
function coreSearchOrder(entries, q) {
  const n = entries.length;
  if (n < 2) return null;
  let h = 2166136261 >>> 0;
  const mix = (v) => { h ^= v >>> 0; h = Math.imul(h, 16777619); };
  mix(hashNum(q || "")); mix(n);
  for (const x of entries) {
    mix(hashNum(x.it.full_name || ""));
    mix(x.tier); mix(Math.round(x.score * 1e4));
  }
  const key = (h >>> 0).toString(36) + ":" + n;
  const hit = coreSearchCache.get(key);
  if (hit && hit.length === n) return hit;
  if (coreWorker && !coreWorkerDead && n <= 1000 &&
      !coreSearchInflight.has(key)) {
    let pendingSearch = 0;
    for (const p of corePending.values())
      if (p.kind === "search") pendingSearch++;
    if (pendingSearch < 2) {
      try {
        const tier = new Int32Array(n), score = new Float32Array(n);
        entries.forEach((x, i) => { tier[i] = x.tier; score[i] = x.score; });
        if (corePost({ type: "search", tier, score },
            [tier.buffer, score.buffer], { kind: "search", n, key }))
          coreSearchInflight.add(key);
      } catch { /* silent */ }
    }
  }
  return null;
}
/* v306 idle prewarm: registration is parse-time cheap, the
   worker itself is constructed only in idle time */
coreIdle(() => { ensureCoreWorker(); }, 4000);

/* Local ranking v48 (full write-up: ALGORITHM.md). The funnel is
   v306 split: scoreLocalItems (JS scoring — no worker score job
   yet, idle-sliced for sibling channels) -> MMR order, Rust
   cached when available, identical JS sliding-window scan as
   fallback. Neither path waits on the worker. */
function scoreLocalItems(items, chan, seed) {
  const now = Date.now();
  const tasteSignals = Object.keys(langPref).length + Object.keys(topicPref).length;
  const personalScale = recPrefs.personalized
    ? ([0.3, 1, 1.7][recPrefs.personal] ?? 1) : 0;
  const freshScale = [0.3, 1, 1.8][recPrefs.fresh] ?? 1;
  const scored = items.filter((it) => !matchesBlockedKeyword(it)).map((it) => { /* v297 keyword block */
    /* jitter deliberately small (0.82-1.18): order is mostly the */
    let w = (it.score || it.rank_score || 50) * (0.82 + 0.36 * hashRand(`${seed}:${chan}:${it.full_name}`)); /* v200 */
    if (chan === "today" && it.created_at) {
      const age = Math.max(1, (now - Date.parse(it.created_at)) / 86400000);
      w += Math.min(40, Math.log10(it.stars / age + 1) * 18);
    }
    /* freshness: recently pushed repos decay-boost, half-life ~14d */
    if (it.pushed_at || it.updated_at) {
      const ageD = Math.max(0, (now - Date.parse(it.pushed_at || it.updated_at)) / 86400000);
      w *= 1 + 0.12 * freshScale * Math.pow(0.5, ageD / 14);
    }
    /* media quality: a real demo/screenshot beats a bare card */
    const mediaN = (it.media_list || []).length;
    if (mediaN >= 2) w *= 1.06; else if (mediaN === 1 || it.media) w *= 1.03;
    else w *= 0.94;
    /* local taste: language / topic / author preferences */
    if (it.language) {
      const lp = langPref[it.language.toLowerCase()] || 0;
      w *= Math.max(0.4, Math.min(1.5, 1 + lp * 0.06 * personalScale));
    }
    const topics = (it.topics || []).map((t) => String(t).toLowerCase());
    if (topics.length) {
      const tp = topics.reduce((s, t) => s + (topicPref[t] || 0), 0) / topics.length;
      w *= Math.max(0.5, Math.min(1.45, 1 + tp * 0.07 * personalScale));
    }
    if (it.owner) {
      const ap = authorPref[it.owner.toLowerCase()] || 0;
      w *= Math.max(0.5, Math.min(1.4, 1 + ap * 0.05 * personalScale));
    }
    if (seen.has(it.full_name)) w *= 0.35;
    /* v306 novelty/rand precomputed once per item (was
       re-derived + re-hashed per candidate per explore slot);
       topicPref cannot change mid-scoring, so identical. Kept
       separate because the Rust mmr job takes them separately */
    const topicSet = new Set(topics);
    const known = [...topicSet].filter((t) => topicPref[t]).length;
    const novelty = topicSet.size ? 1 - known / topicSet.size : 0.5;
    return { it, w, topics: topicSet, owner: it.owner,
      lang: it.language || "", novelty,
      rand: hashRand(`${seed}:explore:${it.full_name}`) };
  }).sort((a, b) => b.w - a.w);
  scored.forEach((x, i) => { x.idx = i; }); /* v306 scored position */
  const exploreEvery = Math.max(3, ([10, 6, 4][recPrefs.explore] ?? 6) - (tasteSignals ? 0 : 1)); // cold start explores more
  return { scored, exploreEvery };
}
function orderLocal(items, chan, seed) {
  const { scored, exploreEvery } = scoreLocalItems(items, chan, seed);
  /* v306 Rust-first: identical scored array (same seed/prefs/
     seen) reuses the cached Rust MMR order, skipping the JS
     scan; any drift misses the fingerprint and JS runs below */
  if (scored.length > 1) {
    const cached = coreMmrCache.get(
      coreMmrKey(scored, chan, seed, exploreEvery));
    if (cached && cached.length === scored.length) {
      scheduleCorePrecompute(chan, seed);
      return [...cached].map((i) => scored[i].it);
    }
  }
  /* v306 sliding-window MMR + exploration slot, same semantics
     as Rust mmr_window (window = head of remaining pool scanned
     per slot) and as the old full-pool scan except candidates
     beyond the remaining-head 160 cannot win a slot. Full scan
     was O(n^2) (~420^2/2 visits); this is 120 slots x 160.
     Rest past slot 120 keeps score order. Penalty/explore rules
     unchanged; topW identical to old scan (pool head = max
     remaining). First-36 property: simulated on the real
     420-item pool, overlap vs old algorithm was 36/36 — a deep
     candidate needs an explore slot with flat scores + high
     novelty hash, or the whole window same-owner/penalised
     below it; divergence is bounded to score-sane picks. */
  const selN = Math.min(CORE_MMR_SELECT, scored.length);
  const pool = [...scored];
  const picked = new Uint8Array(scored.length);
  const out = [];
  while (out.length < selN) {
    const pos = out.length;
    const recent = out.slice(-3); /* v306 once per slot, not per cand */
    const prevOwner = pos ? out[pos - 1].owner : undefined;
    const exploreSlot = pos % exploreEvery === exploreEvery - 1;
    const scanN = Math.min(CORE_MMR_WINDOW, pool.length);
    let bestIdx = 0, bestVal = -Infinity;
    const topW = pool[0].w || 1;
    for (let i = 0; i < scanN; i++) {
      const cand = pool[i];
      if (pos && cand.owner === prevOwner) continue; // no same author adjacent
      let penalty = 1;
      for (const r of recent) {
        if (cand.lang && cand.lang === r.lang) penalty *= 0.86;
        let overlap = 0;
        for (const t of cand.topics) if (r.topics.has(t)) overlap++;
        if (overlap) penalty *= Math.max(0.7, 1 - overlap * 0.08);
      }
      let val = cand.w * penalty;
      /* exploration: every Nth slot prefers a strong candidate the
         user has no taste signal for yet */
      if (exploreSlot && cand.w >= topW * 0.55)
        val *= 1 + cand.novelty * 0.9 * cand.rand;
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    }
    const chosen = pool.splice(bestIdx, 1)[0];
    picked[chosen.idx] = 1;
    out.push(chosen);
  }
  /* v306 dispatch this queue + precompute siblings in idle time;
     the JS order below is returned now regardless */
  scheduleCoreShadow(scored, chan, seed, exploreEvery);
  scheduleCorePrecompute(chan, seed);
  return out.concat(scored.filter((x) => !picked[x.idx]))
    .map((x) => x.it);
}
function localItemsFor(chan) { /* v306 shared by queue + precompute */
  /* v199 channel label follows content: never whole-pool fallback */
  return feedPool.items
    .filter((it) => chan === "recommend" || (it.channels || []).includes(chan))
    .filter((it) =>
      !notInterested.has(it.full_name) &&
      !blockedAuthors.has(it.owner.toLowerCase()) &&
      !(auth.user && auth.starred.has(it.full_name)));
}
/* v394: the ordered remainder lives in the channel's own queue
   state, not one global list that every channel switch cleared.
   Ranking calibre is unchanged (orderLocal MMR + seen down-weight
   in scoreLocalItems); enqueue preserves that order exactly and
   registers every name, take() rechecks exclusions at hand-out
   (v186: block/not-interested after queue build must not
   resurrect queued works) and registers the session-displayed
   layer. A new seed (manual refresh only) rebuilds this channel;
   other channels keep their queues untouched. */
function feedExcluded(it) {
  return notInterested.has(it.full_name) ||
    blockedAuthors.has(String(it.owner || "").toLowerCase()) ||
    !!(auth.user && auth.starred.has(it.full_name));
}
function ensureLocalQueue(chan) {
  const st = queueState(chan);
  const key = `${chan}:${sessionSeed}`;
  if (st.key !== key || !st.items.length) {
    const ordered = orderLocal(localItemsFor(chan), chan, sessionSeed);
    st.items = []; st.cursor = 0; st.scrollIndex = 0; st.anchor = "";
    st.seen = new Set(); st.displayed = new Set(); st.key = key;
    RC.enqueue(st, ordered, { preserveOrder: true, recentMode: "allow",
      recentSeen: seen });
    st.updatedAt = Date.now();
  }
  return st;
}
function nextLocalBatch(chan, count) {
  const st = ensureLocalQueue(chan);
  return RC.take(st, count, {
    exclude: (it) => rendered.has(it.full_name) || feedExcluded(it),
  });
}

/* Static-pool feed: download once, rank locally, page from the queue. */
/* Realtime feed: per-session seed, every batch is a fresh server draw; */
let sessionSeed = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
function freshSeed() {
  sessionSeed = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
let feedReloadQueued = null; /* v189 {opts,promise,resolve} */
/* v391 load deferred while a channel gesture owns the screen:
   a timer refresh / load-more landing mid-swipe used to clear
   cards and replay feed-enter under the finger. Coalesce to
   the strongest request; MotionState.finish flushes it once.
   Pager commit-load (phase "loading") is exempt — it IS the
   load the gesture asked for. */
let deferredLoad = null;
let prefetchPending = null; /* v394 {chan, ahead} waiting for stillness */
/* v394 prefetch watermark scheduler: below 8 cards ahead, top up
   one 10..20 batch in idle/stopped time. While any swipe owns the
   screen (channel/carousel/ptr gesture, settle, vertical scroll)
   no request is sent and no DOM is built; the pending top-up
   flushes when the feed stops. */
function schedulePrefetch(chan, ahead) {
  if (feedMode !== "home" || chan !== channel || !hasMore) return;
  const plan = RC.prefetchPlan(ahead);
  if (!plan.needed) return;
  if (loadByChannel.has(chan)) {
    prefetchPending = { chan, ahead };
    setTimeout(() => window.__flushDeferredLoad?.(), 300);
    return;
  }
  if (ahead <= 5) { loadFeed(false, { prefetchBatch: plan.batch, appendOnly: true }); return; }
  if (feedBusy()) {
    prefetchPending = { chan, ahead };
    setTimeout(() => window.__flushDeferredLoad?.(), 300);
    return;
  }
  const run = () => {
    if (feedMode !== "home" || chan !== channel || !hasMore) return;
    if (feedBusy() || loadByChannel.has(chan)) {
      prefetchPending = { chan, ahead };
      setTimeout(() => window.__flushDeferredLoad?.(), 300);
      return;
    }
    loadFeed(false, { prefetchBatch: plan.batch });
  };
  if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 600 });
  else setTimeout(run, 60);
}
window.__flushDeferredLoad = () => {
  if (MotionState.phase === "dragging" ||
      MotionState.phase === "settling" || GestureArbiter.owner ||
      document.body.classList.contains("feed-scrolling")) return;
  if (deferredLoad) {
    const d = deferredLoad; deferredLoad = null;
    /* v394 a load deferred for a channel the user has since left
       must not reset the channel now on screen */
    if (d.chan && d.chan !== channel) { d.resolve(false); return; }
    loadFeed(d.reset, d.opts).then(d.resolve, d.resolve);
    return;
  }
  if (prefetchPending) {
    const p = prefetchPending; prefetchPending = null;
    schedulePrefetch(p.chan, p.ahead);
  }
};
/* v391 an in-flight load must not land its DOM commit under a
   live swipe either: wait for the gesture to finish (bounded,
   so a leaked phase can never hang the feed). v394 also waits out
   a carousel/ptr owner: appending cards under an image swipe is
   the same jank the partition exists to prevent. */
async function waitMotionIdle() {
  const t0 = Date.now();
  while ((MotionState.phase === "dragging" ||
      MotionState.phase === "settling" ||
      (GestureArbiter.owner && GestureArbiter.owner !== "sheet")) &&
      Date.now() - t0 < 4000)
    await new Promise((r) => setTimeout(r, 50));
}
/* v394 per-channel in-flight loads: a slow channel (news) loading
   in the background never blocks another channel's load or restore.
   DOM commits still only land on the channel on screen; a batch
   that finishes after the user left is stashed into its own queue. */
const loadByChannel = new Map(); /* chan -> {promise, resolve} */
const reloadQueuedByChannel = new Map(); /* chan -> {opts,promise,resolve} */
function syncLoadingFlags() {
  loadingFeed = loadByChannel.size > 0;
  loadingFeedChan = loadByChannel.has(channel) ? channel
    : (loadByChannel.keys().next().value || "");
  currentLoadPromise = loadByChannel.get(channel)?.promise || null;
}
/* v394 channel restore: rebuild the DOM window from the channel's
   own handed items at its own scroll index. No network, no seed
   change, no clearing of any other channel. Returns false when the
   channel has nothing handed yet (caller loads it normally). */
function tryRestoreChannel(chan, opts = {}) {
  const st = queueState(chan);
  let handed = st.items.slice(0, st.cursor)
    .filter((it) => it?.full_name && !feedExcluded(it));
  if (!handed.length) return false; /* v433 prewarmed batch hits too */
  if (!st.anchor) RC.setScroll(st, 0, handed[0].full_name);
  const unhanded = st.items.slice(st.cursor)
    .filter((it) => !handed.some((h) => h.full_name === it.full_name));
  st.items = [...handed, ...unhanded];
  st.cursor = handed.length;
  let anchorIdx = handed.findIndex((it) => it.full_name === st.anchor);
  if (anchorIdx < 0)
    anchorIdx = Math.max(0, Math.min(handed.length - 1, st.scrollIndex));
  RC.setScroll(st, anchorIdx, handed[anchorIdx].full_name);
  rendered.clear();
  for (const it of handed) {
    rendered.add(it.full_name); itemByFull.set(it.full_name, it);
    st.seen.add(it.full_name); st.displayed.add(it.full_name);
  }
  page = st.page || 1; hasMore = st.hasMore;
  const from = Math.max(0, anchorIdx - 2);
  const to = Math.min(handed.length, anchorIdx + 13);
  prunedFeedItems = handed.slice(0, from);
  feedTailItems = handed.slice(to);
  clearFeedCards();
  if (prunedFeedItems.length) { feedSpacer(); syncFeedSpacer(); }
  const frag = document.createDocumentFragment();
  for (const it of handed.slice(from, to)) frag.appendChild(makeCard(it));
  feedEl.appendChild(frag);
  const cards = [...feedEl.querySelectorAll(".card[data-full]")];
  const anchorCard = cards[anchorIdx - from] || cards[0];
  cards.forEach((c) => c.classList.toggle("settled", c === anchorCard));
  settledFull = handed[anchorIdx].full_name;
  settledSince = Date.now(); settledCardEl = anchorCard;
  feedEl.scrollTop = anchorCard ? anchorCard.offsetTop : 0;
  syncCardInert();
  renderDetailRail(handed[anchorIdx]);
  st.loading = false; st.error = null; st.updatedAt = Date.now();
  /* Silent arrivals join at a safe distance, never before the
     restored card; the receipt still reports them on switch. */
  let inserted = 0;
  if (["recommend", "today", "new"].includes(chan) && newQueue.size)
    inserted += insertSafeDom(drainNewQueue(chan, handed), chan);
  if (v1PendingItems.length) inserted += v1InsertAfterCurrent([], chan);
  if (inserted && opts.refreshReceipt)
    showRefreshNotice(inserted, opts.refreshReceipt);
  const ahead = handed.length - 1 - anchorIdx; /* v437 reachable only */
  if (hasMore && RC.prefetchPlan(ahead).needed)
    schedulePrefetch(chan, ahead);
  /* v433 cache hit rendered synchronously above (same frame, no
     skeleton); a dirty/stale cache refreshes behind the reading
     position, and neighbours prewarm in idle time. */
  const cc = window.__channelCache;
  cc?.touch(chan, true);
  cc?.decode(chan);
  const cm = cc?.metaOf(chan);
  if (cm && (cm.dirty || Date.now() - cm.ts > CHAN_CACHE_STALE_MS))
    cc.refresh(chan);
  cc?.trim();
  cc?.prewarm();
  return true;
}
async function loadFeed(reset, opts = {}) {
  if (!opts.appendOnly && (MotionState.phase === "dragging" ||
      MotionState.phase === "settling")) {
    if (!deferredLoad || deferredLoad.chan !== channel) {
      if (deferredLoad) deferredLoad.resolve(false);
      let resolve; const promise = new Promise((r) => { resolve = r; });
      deferredLoad = { chan: channel, reset: !!reset,
        opts: { ...opts }, promise, resolve };
    } else {
      if (reset) deferredLoad.reset = true;
      if (opts.keep) deferredLoad.opts.keep = true;
      if (opts.restore) deferredLoad.opts.restore = true;
      if (opts.refreshReceipt === "always" ||
          (opts.refreshReceipt && !deferredLoad.opts.refreshReceipt))
        deferredLoad.opts.refreshReceipt = opts.refreshReceipt;
    }
    return deferredLoad.promise;
  }
  const chan = channel;
  const st = queueState(chan);
  if (chan === "news" && reset && opts.refreshReceipt === "always") {
    newsNoticeExplicit = true; newsNoticeKey = "";
  }
  const keepCards = !!(opts.keep && feedEl.querySelector(".card[data-full]"));
  const previousNames = reset && opts.refreshReceipt === "always"
    ? new Set([...feedEl.querySelectorAll(".card[data-full]")].map(c => c.dataset.full)) : null;
  /* v394 channel switch is a pointer switch: a channel with handed
     items restores instantly from its own queue, even while another
     channel is still loading in the background. */
  if (reset && opts.restore && feedMode === "home" &&
      tryRestoreChannel(chan, opts)) {
    window.__pagerHeadItem = null;
    return true;
  }
  /* v177/v370 per channel: a reset for THIS channel joins or queues
     behind this channel's in-flight load; other channels' loads run
     concurrently and never queue this one behind them. */
  /* v394 tail first: handed-but-unrendered cards (restore window /
     gitcode tail) render before any new batch is fetched, so order
     can never scramble around them. */
  if (!reset && feedTailItems.length && !loadByChannel.has(chan)) {
    appendFeedTail(opts.prefetchBatch || 12);
    snapshotChannel(chan);
    return true;
  }
  const inFlight = loadByChannel.get(chan);
  if (inFlight) {
    if (!reset) return inFlight.promise;
    /* v398 #94 a channel switch back (restore) is not a same-channel
       refresh even though it carries a receipt: joining the earlier
       in-flight load left the restored previous channel on screen,
       and that load then appended its batch under it (24 cards,
       first card from the channel just left). Queue a reload
       instead — gen++ makes the in-flight batch stash into its own
       queue, and the queued restore renders only this channel. */
    const sameChanRefresh = feedMode === "home" && !!opts.refreshReceipt &&
      !opts.restore;
    if (sameChanRefresh) return inFlight.promise;
    st.gen++; feedGen++;
    let queued = reloadQueuedByChannel.get(chan);
    if (!queued) {
      let resolve; const promise = new Promise((r) => { resolve = r; });
      queued = { opts: { ...opts }, promise, resolve };
      reloadQueuedByChannel.set(chan, queued);
      feedReloadQueued = queued; /* v189 legacy mirror */
    } else {
      if (opts.keep) queued.opts.keep = true;
      if (opts.restore) queued.opts.restore = true;
      if (opts.refreshReceipt === "always" ||
          (opts.refreshReceipt && !queued.opts.refreshReceipt))
        queued.opts.refreshReceipt = opts.refreshReceipt;
    }
    return queued.promise;
  }
  /* v394 manual refresh grading: snapshot the queue (anchor and
     position included) before any rebuild; old cards stay on screen
     until the new head is ready, and a failure rolls back to this
     snapshot instead of clearing the feed. */
  if (reset && st.items.length) {
    if (opts.refreshReceipt === "always" && chan === channel)
      snapshotChannel(chan);
    st.previous = RC.snapshotState(st);
  }
  st.loading = true; st.error = null;
  let resolveCurrent = null;
  const loadPromise = new Promise((r) => { resolveCurrent = r; });
  loadByChannel.set(chan, { promise: loadPromise, resolve: resolveCurrent });
  syncLoadingFlags();
  let loadOk = false; /* v203 PTR must know failure, not silence */
  const gen = reset ? ++st.gen : st.gen;
  if (reset) feedGen++;
  /* v308 pager commit: preview page's first card heads the batch,
     so the page under the finger is the page that lands */
  const pagerHead = reset ? window.__pagerHeadItem : null;
  if (reset) window.__pagerHeadItem = null;
  let queueConsumed = false;
  const stale = () => gen !== st.gen || feedMode !== "home" || channel !== chan;
  const bailIfStale = (stashItems, stashMore) => {
    if (!stale()) return false;
    /* v394 a batch that lands after the user left is stashed into
       its own channel queue (merged behind its handed history), so
       sliding back restores it; queue items already handed out by
       take() stay registered in that channel, never lost. */
    if (stashItems?.length) {
      stashChannelBatch(chan, stashItems, stashMore);
      loadOk = true;
    }
    return true;
  };
  const loadingTimer = setTimeout(() => {
    if (loadByChannel.has(chan) && chan === channel && !reset
        && MotionState.claimIndicator("loading-pill"))
      $("#loading").hidden = false;
  }, 700);
  $("#loadingText").textContent = chan === "news" ? T.loadingNews : chan === "following" ? T.loadingFollowing : chan === "gitcode" ? (LANG === "zh" ? "正在看 GitCode…" : "Loading GitCode…") : T.loading; /* v207 per-channel loading copy */
  if (reset) {
    /* v434 judge readiness BEFORE the queue is cleared below. */
    const dataReady = chan === "news"
      ? (newsCache || []).some((it) => !feedExcluded(it) &&
          (newsCatFilter === "all" || it.category === newsCatFilter))
      : ["following", "gitcode"].includes(chan)
        ? !!window.__channelCache?.has(chan)
        : !!(feedPool && localItemsFor(chan).length);
    page = 0; hasMore = true; rendered.clear();
    /* Rebuild only this channel's queue; the previous snapshot
       above is the failure rollback. Pool channels rebuild through
       ensureLocalQueue on the (possibly fresh) seed. */
    if (["news", "following", "gitcode"].includes(chan)) {
      st.items = []; st.cursor = 0; st.scrollIndex = 0; st.anchor = "";
      st.displayed = new Set();
    } else st.key = "";
    if (!keepCards) {
      resetFeedWindow(); /* v183 */
      clearFeedCards(); /* v189 */
      /* v391 held preview IS the loading surface; a second
         full-screen skeleton arc behind it = 双转圈/整屏加载.
         v434 data already in hand (pool loaded / news LKG) renders
         in this same turn — a skeleton frame before it is a flash
         of loading that never needed to exist. */
      if (!window.__pagerLoading && !dataReady)
        feedEl.appendChild(skeletonCard($("#loadingText").textContent));
    }
    if (!keepCards) feedEl.scrollTop = 0; /* v434 kept cards keep place */
    /* v391 no whole-feed entrance fade: it started on the
       skeleton and cards landing inside it faded title/intro
       with the page (first-brush disappearance). The complete
       card paints at full opacity; media fills in after. */
    feedEl.classList.remove("feed-enter"); /* F1, see loadFeed */
  }
  try {
    /* v252 following never waits on auth echo: the server cookie
       decides (401 below = signed out). Awaiting ensureAuth here
       froze the horizontal swipe on a skeleton for the whole
       retry ladder on slow links — 关注页横滑卡住. */
    if (chan === "following" && auth.state === "ready" && !auth.user) {
      followingLoginEmpty(); /* v287 A25 empty state, no auto sheet */
      loadOk = true; return true;
    }
    let items;
    let v1HeadCount = 0;
    let supplementFailed = false;
    let liveRateLimited = false, liveRetryAfter = 0;
    if (chan === "gitcode") {
      /* v304 GitCode channel is a swipe feed like every other
         partition (was a row list); cards are source-labelled
         and taps open the original, never GitHub actions */
      const gcItems = await fetchGitcodeFeedItems("AI");
      if (bailIfStale(gcItems, false)) return;
      clearSkeletons();
      clearFeedCards();
      if (!gcItems.length) {
        feedEl.innerHTML = emptyState(ICONS.compass, T.searchEmpty);
      } else {
        for (const it of gcItems) { rendered.add(it.full_name); itemByFull.set(it.full_name, it); }
        for (const it of gcItems.slice(0, 21)) feedEl.appendChild(makeCard(it));
        feedTailItems = gcItems.slice(21);
        stashChannelBatch(chan, gcItems, false);
        RC.setScroll(st, 0, gcItems[0].full_name);
      }
      page = 1; hasMore = false; st.page = 1; st.hasMore = false;
      loadOk = true; return true;
    } else if (chan === "news") {
      const all = await loadNews();
      /* v394 remaining is computed against this channel's own
         displayed layer, not whatever channel is on screen now */
      const remaining = all.filter((it) =>
        (newsCatFilter === "all" || it.category === newsCatFilter) && /* v427 #97 category filter */
        !st.displayed.has(it.full_name) &&
        !notInterested.has(it.full_name)); /* v293 A20 NI news stays gone */
      items = remaining.slice(0, 16);
      if (pagerHead?.kind === "news" && !feedExcluded(pagerHead) &&
          (newsCatFilter === "all" || pagerHead.category === newsCatFilter))
        items = [pagerHead,
          ...items.filter((x) => x.full_name !== pagerHead.full_name)];
      page = 1;
      hasMore = remaining.length > items.length; /* v180 was all>page: never false */
      if (bailIfStale(items, hasMore)) return;
      if (reset && keepCards &&
          feedEl.querySelector(".card[data-full]") &&
          (!items.length ||
           (opts.refreshReceipt === "always" && newsState.kind === "stale"))) {
        /* v434 refresh empty/failed: readable cards stay, queue
           rolls back whole, rendered/page/hasMore resync from the
           DOM and snapshot. Caught-up (list exists, all seen) is
           success; only a truly empty/failed fetch reports fail. */
        if (st.previous) { RC.restoreSnapshot(st, st.previous); st.previous = null; }
        rendered.clear();
        feedEl.querySelectorAll(".card[data-full]")
          .forEach((c) => rendered.add(c.dataset.full));
        page = st.page || 1; hasMore = st.hasMore;
        loadOk = all.length > 0 && newsState.kind !== "stale"; return loadOk;
      }
      if (!items.length && reset) {
        clearSkeletons();
        clearFeedCards();
        /* v411 (#96): a failed/empty fetch with no last-known-good is
           an error with retry, never a fake "no news" result. But a
           non-empty list filtered to nothing (all seen / not
           interested) is "caught up", not a network failure. */
        if (all.length) {
          feedEl.innerHTML = emptyState(ICONS.compass, newsCatFilter === "all" ? T.newsDone : T.newsCatEmpty);
          loadOk = true; return true;
        }
        feedEl.innerHTML = emptyState(ICONS.compass, T.newsEmpty, T.retry, "newsRetry");
        $("#newsRetry")?.addEventListener("click", () => {
          newsFailAt = 0; newsCacheAt = 0; newsForce = true; loadFeed(true, { refreshReceipt: "always" });
        });
        loadOk = false; return true;
      }
    } else if (chan === "following") {
      const res = await fetchTimeout("/api/following-feed", {}, 9000);
      const data = await res.json().catch(() => ({}));
      if (stale()) {
        const stash = (data.items || []).map(borrowFromPool).filter((it) =>
          it?.full_name && !st.displayed.has(it.full_name) &&
          !notInterested.has(it.full_name) &&
          !blockedAuthors.has(String(it.owner || "").toLowerCase()));
        bailIfStale(stash, false);
        return;
      }
      /* v383: classify before rendering — permission, rate limit,
         upstream, bad data, partial and empty are different states
         with different copy; only a network throw is "check your
         connection" (catch below, no userMessage). */
      const fState = followingFeedState(res.status, data);
      if (fState.kind === "signed-out") { /* v254 #12 P1: standard cleanup */
        sessionExpired(null, "following", true);
        followingLoginEmpty(); /* v287 A25 same empty state */
        loadOk = true; return true;
      }
      if (fState.kind !== "items" && fState.kind !== "no-following" &&
          fState.kind !== "no-works" && fState.kind !== "partial-empty") {
        const err = new Error(data.error || "following failed");
        err.userMessage = followingStateMessage(fState);
        throw err;
      }
      /* v198 truncated is internal cap state, never toasted */
      if (fState.partial) toast(T.followingPartial);
      page = 1;
      hasMore = false;
      items = (data.items || []).map(borrowFromPool).filter((it) =>
        !rendered.has(it.full_name) && !notInterested.has(it.full_name) &&
        !blockedAuthors.has(it.owner.toLowerCase()));
      if (!items.length) {
        if (reset) {
          /* Raw items existed but every one was filtered locally:
             that is "nothing to show", never "you follow nobody". */
          const emptyKind = fState.kind === "items" ? "no-works" : fState.kind;
          clearSkeletons();
          clearFeedCards();
          feedEl.innerHTML = emptyState(ICONS.person,
            followingStateMessage({ kind: emptyKind }),
            emptyKind === "no-following" ? "" : T.retry, "followingRetry");
          $("#followingRetry")?.addEventListener("click", () => loadFeed(true));
        }
        loadOk = true; return true; /* v203 empty is a result */
      }
    } else {
      /* v206 first paint never waits on supplements: auth echo,
         live-feed and news used to run SERIALLY before any card
         rendered — signed-in return from OAuth sat on a black
         skeleton for 15s+ (news alone ~7s). Pool cards are the
         product; supplements only join if they land inside a
         short budget, in parallel. Late auth still repaints star
         controls via repaintAuthControls; late news fills the
         cache for the next batch. */
      let discHasMore = false;
      const raceMs = (p, ms, fallback) => Promise.race([
        Promise.resolve(p).catch(() => fallback),
        new Promise((r) => setTimeout(() => r(fallback), ms))]);
      const newsP = chan === "recommend" ? loadNews() : null;
      /* v367 internet mode: initial/reload pulls a live page straight from
         GitHub, so F5 reflects GitHub's current state instead of a stock pool. */
      const bootLiveP = reset && !opts.refreshReceipt
        ? livePullBatch(chan, NEW_DRAIN_MAX, 3200, { proxyFirst: netRoutePref() === "cn" }) : null;
      await loadFeedPool();
      /* v394 first screen waits for the first pool batch only:
         auth echo, live supplement and news mix never hold the
         first card. Late auth repaints star controls in place;
         late live arrivals join at a safe distance (or queue
         silently while the user is elsewhere). Manual refresh is
         the exception: old cards stay up while supplements race. */
      if (auth.state !== "ready") ensureAuth().catch(() => {});
      if (bailIfStale()) return;
      const batchCount = reset ? 12
        : Math.max(10, Math.min(20, opts.prefetchBatch || 12));
      items = nextLocalBatch(chan, batchCount);
      queueConsumed = true;
      if (pagerHead && pagerHead.kind !== "news" && !feedExcluded(pagerHead)) {
        items = [pagerHead,
          ...items.filter((x) => x.full_name !== pagerHead.full_name)];
      }
      if (bootLiveP) {
        bootLiveP.then((late) => {
          if (!late?.items?.length) return;
          v1MergeIntoPool(late.items);
          if (channel === chan && feedMode === "home" &&
              currentView === "home" && !feedBusy())
            insertSafeDom(late.items, chan);
          else queueNewItems(late.items);
        }).catch(() => {});
      }
      // Signed-in realtime supplement on the user's own GitHub quota:
      // live items interleave 1:3 into the pool batch, source-labeled.
      // Any failure/rate-limit silently keeps the pure pool batch.
      /* v300 realtime: late live items queue silently, never
         discarded by the 900ms race (slow networks used to get
         no realtime at all). v302: a user refresh also races
         the anonymous /api/fresh line, so pull-to-refresh
         actually fetches new arrivals instead of only
         reshuffling the pool; winners head the batch via the
         drain below, latecomers wait for the next refresh. */
      /* v360 Feed v1 explicit refresh: await the real delta (up to 5s)
         before reporting; a failure/timeout never claims there is nothing new.
         The v300 legacy fresh/live chain remains as a fallback when v1 is
         unavailable. */
      let v1Mode = false, v1New = [], v1Failed = false, v1Disc = [], v1DiscFailed = false;
      // Navigation reads the warm queue. Only an explicit pull or re-tap
      // should wait for the delta followed by live discovery.
      const manual = reset && opts.refreshReceipt === "always";
      if (manual && window.GitGitFeedV1) {
        const knownIds = new Set((feedPool?.items || []).map((it) => String(it.id)));
        const vr = await window.GitGitFeedV1.refreshNow({ timeoutMs: 5000, knownIds });
        if (bailIfStale()) return;
        if (vr && !vr.unavailable) {
          v1Mode = true;
          v1MergeIntoPool(vr.items || []);
          v1New = Array.isArray(vr.newItems) ? vr.newItems : [];
          if (!vr.ok) { v1Failed = true; supplementFailed = true; }
          else {
            /* v371 a refresh is a pull for NEW projects, not a rewind to the
               already-delivered fresh set. Use any delta arrivals first and
               fill the rest of the batch from the next discovery page. */
            const deltaN = v1FilterForChannel(v1New, chan).slice(0, NEW_DRAIN_MAX).length;
            const need = Math.max(0, NEW_DRAIN_MAX - deltaN);
            if (need > 0 && auth.user) {
              /* v367 internet mode: pull live from GitHub on every refresh;
                 never replay a preloaded corpus as the refresh result. */
              const dr = await livePullBatch(chan, need, 4800, { proxyFirst: netRoutePref() === "cn" });
              if (bailIfStale()) return;
              if (dr && dr.items && dr.items.length) {
                v1Disc = dr.items;
                v1MergeIntoPool(v1Disc);
              }
              if (!dr || (!dr.ok && dr.error !== "empty")) {
                v1DiscFailed = true;
                if (dr && dr.rateLimited) { liveRateLimited = true; liveRetryAfter = dr.retryAfterSec || 30; }
              }
            }
          }
        } // Unsupported v1 delegates the result to the legacy request.
      }
      if (v1Mode) {
        const loadedNews = newsP ? await raceMs(newsP, 900, []) : [];
        if (bailIfStale()) return;
        const latest = v1New.filter((it) => it?.full_name);
        const deltaHead = v1FilterForChannel(latest, chan).slice(0, NEW_DRAIN_MAX);
        const head = [];
        const headNames = new Set();
        for (const it of [...deltaHead, ...(v1Disc || [])]) {
          if (head.length >= NEW_DRAIN_MAX) break;
          if (!it?.full_name || headNames.has(it.full_name)) continue;
          if (rendered.has(it.full_name) || notInterested.has(it.full_name) ||
              blockedAuthors.has(String(it.owner || "").toLowerCase()) ||
              (auth.user && auth.starred.has(it.full_name)) ||
              (chan !== "recommend" && !(it.channels || []).includes(chan)) ||
              matchesBlockedKeyword(it)) continue;
          headNames.add(it.full_name); head.push(it);
        }
        v1HeadCount = head.length;
        if (head.length) {
          items = [...head, ...items.filter((it) => !headNames.has(it.full_name))];
          v1PendingItems = v1PendingItems.filter((p) => !headNames.has(p.full_name));
        }
        if (v1DiscFailed && v1HeadCount === 0) supplementFailed = true;
        const rest = latest.filter((it) => !headNames.has(it.full_name));
        for (const it of rest) {
          if (it?.full_name && !v1PendingItems.some((p) => p.full_name === it.full_name))
            v1PendingItems.push(it);
        }
        /* small news share mixed into Hot, ratio adapts to dwell */
        if (chan === "recommend") {
          const news = loadedNews.filter((it) =>
            it.category !== "community" && it.category !== "welfare" &&
            !rendered.has(it.full_name) && !notInterested.has(it.full_name) &&
            !items.some((x) => x.full_name === it.full_name));
          if (news.length) {
            const every = Math.max(3, Math.round(1 / newsRatio()));
            const merged = [];
            let ni = 0;
            items.forEach((it, i) => {
              merged.push(it);
              if (i >= 2 && (i - 2) % every === every - 1 && ni < news.length)
                merged.push(news[ni++]);
            });
            items = merged;
          }
        }
      } else {
        let liveConsumed = false, liveTimedOut = false, liveFailed = false;
        const liveRawP = (reset &&
          ["recommend", "today", "new"].includes(chan) &&
          (auth.user || opts.refreshReceipt))
          ? (async () => {
              const res = await fetchTimeout(
                auth.user ? "/api/live-feed" : "/api/fresh", {}, 6000);
              if (!res.ok) throw new Error("live feed unavailable");
              const data = await res.json();
              if (!Array.isArray(data.items)) throw new Error("invalid live feed");
              const all = data.items.map(borrowFromPool);
              return auth.user ? all
                : all.filter((it) => !feedPool?.byName.has(it.full_name));
            })().catch(() => { liveFailed = true; return []; })
          : Promise.resolve([]);
        liveRawP.then((all) => {
          if (!liveConsumed && all.length) queueNewItems(all);
        });
        /* v394 only a manual refresh (old cards held) waits on
           supplements; first paint / channel switch renders the
           pool batch and late arrivals queue silently. */
        const liveBudget = manual ? 4500 : 0;
        const liveP = Promise.race([
          liveRawP.then((all) => { if (all.length) liveConsumed = true; return all; }),
          new Promise((r) => setTimeout(() => { liveTimedOut = true; r([]); }, liveBudget)),
        ]);
        let liveAll, loadedNews;
        [liveAll, loadedNews] = await Promise.all([
          liveP, newsP ? raceMs(newsP, manual ? 900 : 0, [])
            : Promise.resolve([])]);
        if (bailIfStale()) return;
        if (opts.refreshReceipt && liveAll.length)
          queueNewItems(liveAll); /* head via drain, no 1:3 mix */
        else if (manual && (liveTimedOut || liveFailed)) {
          supplementFailed = true;
        } else {
          const live = liveAll.filter((it) =>
            !rendered.has(it.full_name) && !notInterested.has(it.full_name) &&
            !blockedAuthors.has(it.owner.toLowerCase()) &&
            !auth.starred.has(it.full_name) &&
            !items.some((x) => x.full_name === it.full_name));
          if (live.length) {
            const merged = [];
            let li = 0;
            items.forEach((it, i) => {
              merged.push(it);
              if (i % 3 === 2 && li < live.length) merged.push(live[li++]);
            });
            while (li < Math.min(live.length, 8)) merged.push(live[li++]);
            items = merged;
          }
        }
        /* small news share mixed into Hot, ratio adapts to dwell */
        if (chan === "recommend") {
          const news = loadedNews.filter((it) =>
            it.category !== "community" && it.category !== "welfare" &&
            !rendered.has(it.full_name) && !notInterested.has(it.full_name) &&
            !items.some((x) => x.full_name === it.full_name)); /* v293 A20 */
          if (news.length) {
            const every = Math.max(3, Math.round(1 / newsRatio()));
            const merged = [];
            let ni = 0;
            items.forEach((it, i) => {
              merged.push(it);
              if (i >= 2 && (i - 2) % every === every - 1 && ni < news.length)
                merged.push(news[ni++]);
            });
            items = merged;
          }
        }
      }
      /* v367 internet mode: at the end of the local pool, pull the next live
         GitHub page; the stream never dead-ends in a static stock. */
      if (!reset && items.length < batchCount) {
        const dr = await livePullBatch(chan, batchCount - items.length, 3600, { queueFirst: true, proxyFirst: netRoutePref() === "cn" });
        if (bailIfStale(items, true)) return;
        if (dr && dr.items && dr.items.length) {
          v1MergeIntoPool(dr.items);
          const have = new Set(items.map((x) => x.full_name));
          for (const it of dr.items) {
            if (have.has(it.full_name)) continue;
            have.add(it.full_name); items.push(it);
            if (items.length >= batchCount) break;
          }
          discHasMore = true;
        } else if (dr && dr.rateLimited) {
          liveRateLimited = true; liveRetryAfter = dr.retryAfterSec || 30;
        }
      }
      page += 1;
      hasMore = RC.unhandedCount(st) > 0 || discHasMore ||
        liveRateLimited || items.length >= batchCount; /* v437 */
      st.page = page; st.hasMore = hasMore;
      if (!items.length && reset) throw new Error("pool exhausted");
    }
    if (bailIfStale(items, hasMore)) return;
    if (supplementFailed && keepCards && opts.refreshReceipt === "always" && !liveRateLimited) {
      // Preserve the currently readable batch on an actual transport failure.
      // PTR owns its own error receipt. A re-tap needs one here.
      const failure = new Error("manual refresh unavailable");
      if (refreshLoaderCount) failure.userMessage = T.refreshFail;
      throw failure;
    }
    /* v302 refresh drain: silent arrivals head the refreshed
       batch directly (Douyin calibre), counted for the receipt
       shown only after this render lands. */
    let drainedNew = 0;
    if (reset) {
      const freshHead = drainNewQueue(chan, items);
      drainedNew = freshHead.length;
      if (freshHead.length) items = [...freshHead, ...items];
    }
    if (!opts.appendOnly) await waitMotionIdle(); /* v437 tail append exempt */
    if (bailIfStale(items, hasMore)) return;
    /* v391 atomic render: build the whole batch off-DOM, then
       skeleton-out + cards-in in one synchronous commit — no
       frame ever shows a half-built card or a vanished title */
    /* v398 #94 a reset commit replaces the feed atomically, never
       appends onto whatever is on screen now: the DOM may have been
       rebuilt for another channel while this load waited out a
       swipe, and appending under it mixed two channels in one feed. */
    /* v440: skeletons leave first — clearSkeletons moves them to
       the fixed crossfade overlay; clearing cards first destroyed
       the cold-start skeleton synchronously, so it hard-cut. */
    if (reset) { resetFeedWindow(); clearSkeletons(); clearFeedCards(); rendered.clear(); }
    const frag = document.createDocumentFragment();
    for (const it of items) {
      rendered.add(it.full_name);
      itemByFull.set(it.full_name, it);
      frag.appendChild(makeCard(it));
    }
    clearSkeletons();
    feedEl.appendChild(frag);
    /* v260 dead rightRail removed (hidden, never shown) */
    if (!feedEl.querySelector(".card[data-full]")) feedEl.appendChild(skeletonCard($("#loadingText").textContent));
    /* v360: arrivals that landed while the feed was still rendering wait here;
       attach them after the current card now that a card exists. */
    if (v1PendingItems.length && currentView === "home" && feedMode === "home")
      v1InsertAfterCurrent([], chan);
    loadOk = items.length > 0; /* v203 */
    /* v394 sync this channel's queue with the committed DOM order
       (supplements included) and drop the rollback snapshot: the
       new head is on screen, the refresh has landed. */
    snapshotChannel(chan);
    st.previous = null; st.error = null; st.updatedAt = Date.now();
    /* Watermark: a short batch that still leaves <8 ahead tops up
       once more in idle time instead of waiting for the next swipe
       to discover the shortfall. */
    if (!loadOk && liveRateLimited && chan === channel)
      setTimeout(() => { if (channel === chan && feedMode === "home")
        schedulePrefetch(chan, 0); },
        Math.min(120, Math.max(5, liveRetryAfter || 30)) * 1000);
    if (hasMore && loadOk) {
      const cardsNow = feedEl.querySelectorAll(".card[data-full]").length;
      const aheadNow = Math.max(0, cardsNow - 1 -
        Math.max(0, st.scrollIndex - prunedFeedItems.length)) +
        feedTailItems.length; /* v437 reachable only */
      if (RC.prefetchPlan(aheadNow).needed)
        schedulePrefetch(chan, aheadNow);
    }
    /* v302 receipt only after a user refresh has rendered */
    if (reset && loadOk && opts.refreshReceipt && !stale()) {
      if (supplementFailed) {
        if (opts.refreshReceipt === "always") {
          if (liveRateLimited) toast(LANG === "zh"
            ? `GitHub 搜索限流了，约 ${liveRetryAfter || 30} 秒后再拉一次`
            : `GitHub search is rate-limited — pull again in ${liveRetryAfter || 30}s`);
          else toast(T.refreshFail);
        }
      } else {
        const newCount = previousNames
          ? new Set(items.filter(it => it.full_name && !previousNames.has(it.full_name) &&
              !seen.has(it.full_name) && it.kind !== "news").map(it => it.full_name)).size
          : drainedNew + v1HeadCount;
        showRefreshNotice(newCount, opts.refreshReceipt);
      }
    }
  } catch (e) {
    window.__feedLoadError = String((e && e.stack) || e).slice(0, 1200);
    /* v394 failure grading: the old queue is restored whole —
       items, cursor, anchor, scroll index — whether the user is
       still on this channel or already slid away. Never a cleared
       feed, never a skeleton replacing readable cards. */
    if (reset && st.previous) {
      RC.restoreSnapshot(st, st.previous);
      st.previous = null;
      page = st.page; hasMore = st.hasMore;
    }
    st.error = e;
    if (!stale()) {
      /* v180 keep-cards refresh failed: rendered was cleared but old
         DOM stayed — rebuild rendered from DOM or next page dupes */
      if (keepCards || feedEl.querySelector(".card[data-full]")) {
        rendered.clear();
        feedEl.querySelectorAll(".card[data-full]")
          .forEach((c) => rendered.add(c.dataset.full));
      }
      clearSkeletons();
      /* v383 keep old cards on a failed refresh, but say why;
         with no cards the error card carries the real reason. */
      if (!feedEl.querySelector(".card[data-full]"))
        feedEl.appendChild(feedErrorCard(e?.userMessage));
      else if (e?.userMessage) toast(e.userMessage);
    }
  } finally {
    if (loadOk) st.previous = null;
    if (loadByChannel.get(chan)?.promise === loadPromise)
      loadByChannel.delete(chan);
    st.loading = loadByChannel.has(chan);
    syncLoadingFlags();
    clearTimeout(loadingTimer);
    if (!loadByChannel.has(channel)) {
      $("#loading").hidden = true;
      MotionState.releaseIndicator("loading-pill");
    }
    /* v177: a queued reset never fires into an author/list feed,
       and v394 it only fires for the channel still on screen */
    const queued = reloadQueuedByChannel.get(chan);
    if (queued) {
      reloadQueuedByChannel.delete(chan);
      if (feedReloadQueued === queued) feedReloadQueued = null;
      if (feedMode === "home" && channel === chan)
        loadFeed(true, queued.opts).then(queued.resolve, queued.resolve);
      else queued.resolve(false);
    }
    if (loadOk && window.__channelCache) {
      /* v433 landed load is a fresh cache entry */
      const cc = window.__channelCache;
      const cm = cc.metaOf(chan);
      cm.ts = Date.now(); cm.dirty = false;
      if (chan === channel) {
        cc.touch(chan, true);
        cc.decode(chan);
        cc.trim();
        cc.prewarm();
      }
    }
    if (resolveCurrent) resolveCurrent(loadOk);
    window.__flushDeferredLoad?.();
  }
  return loadOk; /* v203 */
}

/* actions ---------- */
/* v160 mutation single-flight system: one in-flight mutation per
   target. Rapid double-taps used to race optimistic star/follow
   updates against out-of-order requests (UI ending opposite to
   GitHub, follower counts drifting), and Enter re-entered comment
   send while the button was disabled, posting duplicates. Every
   mutation entry (star/follow/fork/comment/report/delete) claims
   its key here first; a second claim while in flight is a no-op. */
const mutationInFlight = new Set();
function beginMutation(key) {
  if (mutationInFlight.has(key)) return false;
  mutationInFlight.add(key);
  return true;
}
function endMutation(key) { mutationInFlight.delete(key); }
async function toggleStar(it, card, opts = {}) { /* v204 ensure: double-tap never unstars */
  const full = it.full_name;
  const intent = captureAuthIntent(); /* v183 */
  await ensureAuth();
  if (!authIntentCurrent(intent) || !authIntentCardCurrent(it)) return false;
  if (!auth.user) {
    /* No optimistic starred state before login succeeds: remember the */
    savePending("star", it);
    openLoginSheet(it, "star");
    return false; /* v203 no celebration before login+star succeed */
  }
  const state = starState(full);
  if (state !== null) {
    if (opts.ensure && state === true) return false; /* already starred */
    return setStar(it, card, opts.ensure ? true : !state, undefined, opts);
  }
  /* v200 unknown: single-check, then toggle from truth */
  let checked = null;
  try {
    const res = await fetchTimeout(
      `/api/star?full_name=${encodeURIComponent(full)}`, { cache: "no-store" });
    if (res.ok) { const d = await res.json().catch(() => null);
      if (typeof d?.starred === "boolean") checked = d.starred; }
  } catch { /* unresolved below */ }
  if (checked === null) { /* v205 unknown+toggle: direction unknowable, never guess-star */
    if (opts.ensure) return setStar(it, card, true, 0, opts);
    toast(T.starFail); return false; }
  if (opts.ensure && checked === true) return false; /* v204 no unstar */
  return setStar(it, card, opts.ensure ? true : !checked, undefined, opts);
}
async function setStar(it, card, want, delta = want ? 1 : -1, opts = {}) {
  const key = `star:${it.full_name}`;
  if (!beginMutation(key)) return false;
  try { return await setStarOnce(it, card, want, delta, opts); }
  finally { endMutation(key); }
}
async function setStarOnce(it, card, want, delta = want ? 1 : -1, opts = {}) {
  const full = it.full_name;
  const applyDelta = (d) => {
    if (Number.isFinite(it.stars)) it.stars = Math.max(0, it.stars + d);
    const canon = itemByFull.get(full); /* v200 single source */
    if (canon && canon !== it && Number.isFinite(canon.stars))
      canon.stars = Math.max(0, canon.stars + d);
    else if (canon && canon !== it && Number.isFinite(it.stars))
      canon.stars = it.stars;
  };
  // optimistic (delta 0 when prior state was unknown)
  if (want) auth.starred.add(full); else auth.starred.delete(full);
  applyDelta(delta);
  repaintStar(full); /* v192 even with no feed card */
  /* v294 outline->filled morph + spring pop + count roll, both ways */
  document.querySelectorAll(`.card[data-full="${CSS.escape(full)}"] .act-star .rail-icon`)
    .forEach((icon) => fxPop(icon, want ? "fx-pop" : "fx-unpop"));
  document.querySelectorAll("#drStar, #detailStar").forEach((b) => {
    if (!b.dataset.full || b.dataset.full === full) fxPop(b, want ? "fx-pop" : "fx-unpop");
  });
  fxCountTick(full, "star-count"); haptic(want ? 12 : 6);
  if (card) refreshStarBtn(card);
  try {
    const res = await mutationFetch("/api/star",
      { full_name: full, starred: want });
    if (res.status === 401) {
      if (want) auth.starred.delete(full); else auth.starred.add(full);
      applyDelta(-delta);
      repaintStar(full);
      sessionExpired(want ? it : null, want ? "star" : "me");
      return false;
    }
    if (res.status === 429) throw Object.assign(
      new Error("rate"), { rateLimited: true });
    if (!res.ok) throw new Error("star failed");
    learnTaste(it, want ? 2 : -1);
    window.__channelCache?.dirty(CHANNEL_IDS.filter((c) =>
      !["news", "following", "gitcode"].includes(c)), "star"); /* v433 */
    if (want) window.GitGitSelfTrack?.recordAction("star", it);
    /* v301 moose burst on every confirmed star (维护者: 星标改麋鹿
       点赞效果); double-tap passes its tap point, rail/detail
       stars burst from the star button itself. */
    if (want && card?.isConnected) {
      if (opts.burstAt) starBurst(card, opts.burstAt.x, opts.burstAt.y);
      else { const b = card.querySelector(".act-star");
        if (b) { const r = card.getBoundingClientRect(), br = b.getBoundingClientRect();
          starBurst(card, br.left - r.left + br.width / 2, br.top - r.top + br.height / 2); } }
    }
    /* v304 no redundant success toast: star morph/count/burst in place */
    /* v416 detail Star: after starring, pick a GitHub star list */
    if (want && opts.listPicker) openStarLists(it);
    return want; /* v203 celebration only on confirmed star */
  } catch (e) {
    if (want) auth.starred.delete(full); else auth.starred.add(full);
    applyDelta(-delta);
    repaintStar(full);
    toast(e?.rateLimited ? T.rateLimited : T.starFail);
    return false;
  }
}
/* v357 star lists: detail/rail entry into the viewer's GitHub star
   lists. Additive only (server unions with current membership), so
   an unchecked box here can never silently remove a list. */
async function openStarLists(it) {
  const intent = captureAuthIntent();
  await ensureAuth();
  if (!authIntentCurrent(intent)) return;
  if (!auth.user) { openLoginSheet(null, null); return; }
  openSheet(`
    <h2>${T.starListsTitle}</h2>
    <p class="sheet-strong">${esc(it.full_name)}</p>
    <div id="starListsBox" aria-busy="true"><p>${T.loadingShort}</p></div>`);
  const box = $("#starListsBox");
  let data = null;
  try {
    const res = await fetchTimeout(
      `/api/star-lists?full_name=${encodeURIComponent(it.full_name)}`,
      { cache: "no-store" });
    data = await res.json().catch(() => null);
    if (!res.ok) throw Object.assign(new Error("lists"), { status: res.status, data });
  } catch (e) {
    if (!box?.isConnected) return;
    box.removeAttribute("aria-busy");
    box.innerHTML = e?.data?.error === "needs_reauth"
      ? `<p>${T.starListsReauth}</p><div class="sheet-actions"><a class="btn github" href="/api/auth/login?lists=1">${T.reauthorize}</a></div>`
      : `<p>${e?.status === 429 ? T.rateLimited : T.starListsLoadFail}</p>`;
    return;
  }
  if (!box?.isConnected) return;
  box.removeAttribute("aria-busy");
  const lists = Array.isArray(data?.lists) ? data.lists : [];
  const createRow = `<div class="star-list-create">
      <input type="text" id="starListNewName" maxlength="100"
        placeholder="${T.starListsNewName}" aria-label="${T.starListsNewName}">
      <button class="btn" id="starListCreate">${T.starListsCreate}</button>
    </div>`;
  const wireCreate = () => {
    const btn = box.querySelector("#starListCreate");
    const input = box.querySelector("#starListNewName");
    btn?.addEventListener("click", async () => {
      const name = input.value.trim();
      if (!name || btn.disabled) return;
      btn.disabled = true;
      try {
        const res = await mutationFetch("/api/star-lists",
          { full_name: it.full_name, create_name: name });
        const d = await res.json().catch(() => null);
        if (!res.ok) throw Object.assign(new Error("create"), { status: res.status, data: d });
        toast(T.starListsSaved);
        closeSheet();
      } catch (e) {
        btn.disabled = false;
        toast(e?.data?.error === "needs_reauth" ? T.starListsReauth
          : e?.status === 429 ? T.rateLimited : T.starListsFail);
      }
    });
  };
  if (!lists.length) {
    box.innerHTML = `<p>${T.starListsEmpty}</p>${createRow}`;
    wireCreate();
    return;
  }
  box.innerHTML = `
    <p class="sheet-note">${T.starListsHint}</p>
    <div class="star-list-rows">${lists.map((l) => `
      <label class="star-list-row">
        <input type="checkbox" value="${esc(l.id)}" ${l.selected ? "checked disabled" : ""}>
        <span class="star-list-name">${esc(l.name)}</span>
        ${l.isPrivate ? `<span class="star-list-tag">${T.starListsPrivate}</span>` : ""}
        ${l.selected ? `<span class="star-list-tag">${T.starListsAlready}</span>` : ""}
      </label>`).join("")}</div>
    <div class="sheet-actions">
      <button class="btn primary" id="starListsSave" disabled>${T.starListsSave}</button>
    </div>${createRow}`;
  wireCreate();
  const saveBtn = box.querySelector("#starListsSave");
  const picked = () => [...box.querySelectorAll("input[type=checkbox]:checked:not(:disabled)")]
    .map((c) => c.value);
  box.addEventListener("change", () => { saveBtn.disabled = !picked().length; });
  saveBtn.addEventListener("click", async () => {
    const ids = picked();
    if (!ids.length || saveBtn.disabled) return;
    saveBtn.disabled = true;
    saveBtn.setAttribute("aria-busy", "true");
    try {
      const res = await mutationFetch("/api/star-lists",
        { full_name: it.full_name, list_ids: ids });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw Object.assign(new Error("save"), { status: res.status, data: d });
      toast(T.starListsSaved);
      closeSheet();
    } catch (e) {
      saveBtn.disabled = false;
      saveBtn.removeAttribute("aria-busy");
      toast(e?.data?.error === "needs_reauth" ? T.starListsReauth
        : e?.status === 429 ? T.rateLimited : T.starListsFail);
    }
  });
}
openLoginSheet._gen = 0;
function openLoginSheet(it, type) {
  const renewing = type === "reauthorize";
  const mirror = location.hostname === "gitgit.pages.dev";
  if (auth.user && !renewing) { closeSheet(); return; }
  const pendingText = !type || !it ? "" /* v203 null it must not crash sheet */
    : type === "comment" ? T.pendingComment
    : type === "fork" ? T.pendingFork(it.full_name)
    : type === "follow" ? T.pendingFollow(it.login)
    : type === "star" ? T.pendingStar(it.full_name) : "";
  const pendingLine = pendingText
    ? `<p class="sheet-strong">${esc(pendingText)}</p>` : "";
  const loginGen = ++openLoginSheet._gen;
  /* v238 in-app browsers lose the OAuth state cookie across
     webview hops (Douyin/WeChat/QQ/Weibo/Alipay) — guide out
     instead of looping reason=state forever */
  const inAppBrowser = /micromessenger|aweme|douyin|toutiao|qq\/|weibo|alipayclient/i
    .test(navigator.userAgent);
  openSheet(`
    <h2 data-login-sheet="${loginGen}">${renewing ? T.reauthorize : T.loginTitle}</h2>
    ${pendingLine}
    <p>${T.loginBody}</p>
    ${inAppBrowser ? `<p class="sheet-strong">${T.loginInApp}</p>` : ""}
    <p class="sheet-note" id="loginFallbackHint" hidden>${T.loginCnHint}</p>
    <div class="sheet-actions">
      <a class="btn github primary" id="loginGo" href="/api/auth/login">${renewing ? T.reauthorize : T.loginBtn}</a>
      <button class="btn" id="loginDevice">${T.loginDevice}</button>
      ${auth.state === "ready" && !auth.configured
        ? `<button class="btn" id="loginRetry">${T.loginRetry}</button>` : ""}
      ${inAppBrowser
        ? `<button class="btn" id="loginCopy">${T.loginCopyLink}</button>` : ""}
      ${location.hostname === "gitgit.songsong.win"
        ? `<a class="btn" href="https://gitgit.pages.dev/?auth=mirror">${T.loginMirror}</a>` : ""}
      <button class="btn danger-ghost" id="sheetLater">${T.loginLater}</button>
    </div>
    <div id="loginDeviceBox" hidden></div>`);
  $("#sheetLater")?.addEventListener("click", () => { clearPending(); closeSheet(); });
  $("#loginCopy")?.addEventListener("click", async () => {
    await copyText("https://gitgit.songsong.win/", T.loginCopied);
  });
  /* v391 jump feedback: tap must visibly do something; if the
     browser is still here after 8s, say so plainly and re-arm */
  $("#loginGo")?.addEventListener("click", (e) => {
    const a = e.currentTarget;
    if (a.dataset.jumping) { e.preventDefault(); return; }
    a.dataset.jumping = "1";
    a.setAttribute("aria-busy", "true");
    a.textContent = T.loginJumping;
    setTimeout(() => {
      if (!a.isConnected) return;
      delete a.dataset.jumping;
      a.removeAttribute("aria-busy");
      a.textContent = renewing ? T.reauthorize : T.loginBtn;
      /* v392 direct-first: code sign-in is fallback, surfaced
         only after the direct jump actually fails/times out */
      const hint = $("#loginFallbackHint"); if (hint) hint.hidden = false;
      $("#loginDevice")?.classList.add("github");
      toast(T.loginJumpFail);
    }, 8000);
  });
  $("#loginDevice")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    /* #121 device-flow state: idle -> requesting -> waiting, with
       resetBtn as the single way back to idle on expire/error.
       A second tap while a challenge is live must not start a
       competing code. */
    if (btn.dataset.deviceState) return;
    btn.dataset.deviceState = "requesting";
    btn.disabled = true;
    btn.textContent = T.loginDeviceGetting;
    const resetBtn = () => {
      delete btn.dataset.deviceState;
      btn.hidden = false; btn.disabled = false;
      btn.textContent = T.loginDevice;
    };
    try {
      const r = await fetchTimeout("/api/auth/device", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start" }) }, 12000);
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.device_code) {
        toast(d.error === "device_flow_disabled" ? T.loginDeviceOff : T.loginDeviceFail);
        resetBtn(); return;
      }
      /* #121: the sheet may have been closed or replaced while the
         start request was in flight; a stale challenge must not
         render into (or poll from) a sheet that is no longer the
         one that asked for it. */
      if (sheetEl.hidden ||
          !sheetBodyEl.querySelector(`[data-login-sheet="${loginGen}"]`)) return;
      /* #121: a code is ready, so "getting your code" is over.
         Retire the start button instead of leaving it disabled
         beside the code, copy and authorization entry; expire
         and error paths bring it back through resetBtn. */
      btn.dataset.deviceState = "waiting";
      btn.hidden = true; btn.disabled = false;
      btn.textContent = T.loginDevice;
      /* v287 A18: big mono code + copy + open authorization page.
         Never auto-copy. In the shell the native bridge sends the
         device page to the system browser (whitelisted there);
         on the web it is a plain external link. */
      const box = $("#loginDeviceBox");
      const deviceUrl = "https://github.com/login/device";
      if (box) {
        box.hidden = false;
        box.innerHTML = `
          <p class="sheet-note">${esc(T.loginDeviceHint(d.user_code))}</p>
          <p class="device-code" id="loginDeviceCode">${esc(d.user_code)}</p>
          <div class="sheet-actions device-actions">
            <button class="btn" id="loginDeviceCopy">${ICONS.copy}${esc(T.loginDeviceCopy)}</button>
            ${window.GitgitAndroid?.openExternal
              ? `<button class="btn" id="loginDeviceOpen">${ICONS.external}${esc(T.loginDeviceOpen)}</button>`
              : `<a class="btn" href="${deviceUrl}" target="_blank" rel="noopener">${ICONS.external}${esc(T.loginDeviceOpen)}</a>`}
          </div>
          <p class="sheet-note" id="loginDeviceWait">${esc(T.loginDeviceWait)}</p>`;
        box.querySelector("#loginDeviceCopy")?.addEventListener("click", () =>
          copyText(d.user_code, T.loginDeviceCopied));
        box.querySelector("#loginDeviceOpen")?.addEventListener("click", () => {
          try { window.GitgitAndroid.openExternal(deviceUrl); } catch { /* shell gone */ }
        });
      }
      const expireDevice = () => {
        resetBtn();
        const wait = $("#loginDeviceWait");
        if (wait) wait.textContent = T.loginDeviceExpired;
        box?.classList.add("device-expired");
        box?.querySelectorAll("button, a").forEach((el) => {
          el.disabled = true; el.setAttribute("aria-disabled", "true");
          el.removeAttribute("href");
        });
      };
      const deadline = Date.now() + (d.expires_in || 900) * 1000;
      let interval = Math.max(5, d.interval || 5);
      const poll = async () => {
        if (sheetEl.hidden ||
            !sheetBodyEl.querySelector(`[data-login-sheet="${loginGen}"]`)) return;
        if (Date.now() > deadline) { expireDevice(); return; } /* v287 A18 expired state */
        try {
          const pr = await fetchTimeout("/api/auth/device", { method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "poll", device_code: d.device_code }) }, 12000);
          const pd = await pr.json().catch(() => ({}));
          if (pd.ok) { location.href = "/?auth=ok"; return; }
          if (pd.pending) {
            if (pd.interval) interval = Math.max(interval, pd.interval);
            setTimeout(poll, interval * 1000); return;
          }
          if (/expired/.test(String(pd.error || ""))) { expireDevice(); return; }
          toast(pd.error === "device_flow_disabled" ? T.loginDeviceOff : T.loginDeviceFail);
          resetBtn();
        } catch { setTimeout(poll, interval * 1000); }
      };
      setTimeout(poll, interval * 1000);
    } catch { toast(T.loginDeviceFail); resetBtn(); }
  });
  /* v203 login sheet dead-end: unknown/configured=false used to
     leave a permanently disabled button (one auto-retry, then
     nothing). The button itself now re-checks, every tap. */
  $("#loginRetry")?.addEventListener("click", async (e) => {
    e.currentTarget.disabled = true;
    authFailAt = 0;
    await loadAuth(true).catch(() => {});
    if (sheetEl.hidden) return;
    if (!sheetBodyEl.querySelector(`[data-login-sheet="${loginGen}"]`)) return;
    if (auth.user) { closeSheet(); return; }
    openLoginSheet(it, type);
  });
  if (auth.state !== "ready" && !openLoginSheet._retried) {
    openLoginSheet._retried = true;
    loadAuth().then(() => {
      openLoginSheet._retried = false;
      if (sheetEl.hidden) return;
      if (!sheetBodyEl.querySelector(`[data-login-sheet="${loginGen}"]`)) return; /* v180 user moved on */
      if (auth.user) { closeSheet(); return; }
      /* v391 never re-render under a live login attempt */
      if (!$("#loginDeviceBox")?.hidden || $("#loginGo")?.dataset.jumping) return;
      openLoginSheet(it, type);
    });
  }
}
async function openForkSheet(it, opts = {}) {
  const intent = captureAuthIntent(); /* v183 */
  await ensureAuth();
  if (!authIntentCurrent(intent) ||
      (!opts.skipCardCheck && !authIntentCardCurrent(it))) return;
  if (!auth.user) { savePending("fork", it); openLoginSheet(it, "fork"); return; }
  openSheet(`
    <h2>${esc(T.forkTitle(it.full_name))}</h2>
    <p>${T.forkBody}</p>
    <div class="sheet-actions">
      <button class="btn primary" id="forkConfirm">${T.forkBtn}</button>
      <button class="btn danger-ghost" id="sheetLater">${T.cancel}</button>
    </div>`);
  $("#sheetLater")?.addEventListener("click", closeSheet);
  const forkSheetGen = sheetGen; /* v190 late fork must not close a newer sheet */
  $("#forkConfirm").addEventListener("click", async (e) => {
    const key = `fork:${it.full_name}`;
    if (!beginMutation(key)) return;
    const confirm = e.currentTarget;
    confirm.disabled = true;
    try {
      const res = await mutationFetch("/api/fork",
        { full_name: it.full_name });
      /* v218 status before body: a non-JSON 401 (edge error page)
         used to throw in res.json() and never reach sessionExpired */
      if (res.status === 401) { sessionExpired(it, "fork"); return; }
      const data = await res.json().catch(() => ({}));
      if (res.status === 429) throw Object.assign(
        new Error("rate"), { rateLimited: true });
      if (!res.ok) throw new Error(data.error || "fork failed");
      learnTaste(it, 2.5);
      if (!data.already_forked)
        window.GitGitSelfTrack?.recordAction("fork", it);
      /* v203 re-fork of an existing fork must not +1 again */
      if (!data.already_forked) {
        if (Number.isFinite(it.forks)) it.forks += 1; /* v200 */
        const canonF = itemByFull.get(it.full_name);
        if (canonF && canonF !== it && Number.isFinite(canonF.forks)) canonF.forks += 1;
        repaintFork(it.full_name);
      }
      /* v294 fork icon pops, count rolls, state color sticks */
      document.querySelectorAll(`.card[data-full="${CSS.escape(it.full_name)}"] .act-fork`)
        .forEach((b) => { b.classList.add("forked"); fxPop(b.querySelector(".rail-icon")); });
      document.querySelectorAll("#drFork, #detailFork")
        .forEach((b) => { b.classList.add("forked"); fxPop(b); });
      fxCountTick(it.full_name, "fork-count"); haptic(12);
      const active = sheetGen === forkSheetGen;
      if (active) closeSheet();
      toast(data.already_forked ? T.forkAlready : T.forked);
      if (active && safeHref(data.fork_url)) window.open(safeHref(data.fork_url), "_blank", "noopener");
    } catch (err) {
      toast(err.rateLimited ? T.rateLimited
        : err.message === "own_repo" ? T.ownRepo : T.forkFail);
      if (sheetGen === forkSheetGen && err.message !== "own_repo") confirm.disabled = false;
    } finally { endMutation(key); }
  });
}

/* Homepage link label by actual nature — never call an official site a */
function homepageLabel(url) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(url) ? url : "https://" + url); }
  catch { return T.linkHome; }
  const host = u.hostname.toLowerCase(), path = u.pathname.toLowerCase();
  /* v200 platform suffix / app. subdomain is hosting, not demo
     evidence (landing/docs pages matched); HF Spaces stays */
  if (/(^|\.)(demo|play|sandbox|preview)\./.test(host) ||
      /\/(demo|play|playground|sandbox)(\/|$)/.test(path) ||
      /\.hf\.space$/.test(host) ||
      host === "huggingface.co" && path.startsWith("/spaces/"))
    return T.linkDemo;
  if (/(^|\.)(docs|documentation|wiki|learn)\./.test(host) ||
      /\/(docs|documentation|wiki|guide|guides)(\/|$)/.test(path))
    return T.linkDocs;
  if (/(^|\.)(download|downloads|releases)\./.test(host) ||
      /\/(download|downloads|releases)(\/|$)/.test(path))
    return T.linkDownload;
  if (/\.github\.io$/.test(host)) return T.linkHome;
  if (path === "/" || path === "") return T.linkOfficial;
  return T.linkHome;
}
function shareRepo(it) { if (it.kind === "news") return openNewsSharePreview(it); openPosterPreview(it); }

/* v34 desktop detail rail + desk nav + channel boundary ---------- */
const isDesktop = () => matchMedia("(min-width: 1024px)").matches;
/* v290 PR19 local equivalent: the detail rail only EXISTS at
   >=1280px (styles.css hides #detailRail at 1024-1279), but
   isDesktop() flips at 1024 — clicks in that band rendered the
   hidden rail and never opened a sheet (measured 1024/1100/
   1279: railPainted, sheet closed). Rail-vs-sheet decisions
   use hasDetailRail(); layout decisions keep isDesktop(). */
const hasDetailRail = () => matchMedia("(min-width: 1280px)").matches;
let detailRailToken = 0, detailRailFull = "";
function settledItem() {
  const cards = [...feedEl.querySelectorAll(".card[data-full]")];
  /* v177: fallback index must subtract the virtualization spacer,
     same as the depth wire — raw scrollTop/clientHeight overshoots
     by the pruned-card count, so keyboard/resize picked a wrong
     (or no) card after long swiping. */
  const spacerH = feedEl.querySelector(".feed-spacer")?.offsetHeight || 0;
  const idx = Math.min(cards.length - 1, Math.max(0,
    Math.round((feedEl.scrollTop - spacerH) / Math.max(1, feedEl.clientHeight))));
  const card = feedEl.querySelector(".card.settled") || cards[idx];
  return card ? itemByFull.get(card.dataset.full) : null;
}
function renderDetailRail(it) {
  const rail = $("#detailRail");
  if (!rail || !it || !hasDetailRail()) return;
  /* v132 kind split: news NEVER renders project components */
  if (it.kind === "news") return renderNewsRail(it, rail);
  if (isGitcode(it)) { rail.innerHTML = ""; detailRailFull = ""; return; } /* v304 desktop rail is GitHub-only */
  /* v184 rail redraw discipline: same repo already painted (resize
     crossing the breakpoint, observer re-settle) must not rebuild
     the rail and re-fetch README; enriched repaint below preserves
     the loaded README node + focus instead of innerHTML-wiping. */
  if (detailRailFull === it.full_name && rail.dataset.paintedFull === it.full_name) return;
  detailRailFull = it.full_name;
  rail.dataset.enriched = ""; /* v180 new repo must not inherit enriched */
  const token = ++detailRailToken;
  const paint = (d, keepScroll = false) => {
    if (token !== detailRailToken) return;
    const railSwap = rail.dataset.paintedFull !== d.full_name; /* v133 no hard cut */
    const prevScroll = keepScroll && !railSwap ? rail.scrollTop : 0;
    /* v184 same-repo repaint keeps the loaded README node (and the
       focused control) — innerHTML used to wipe both, flashing the
       summary and dropping keyboard focus mid-read. */
    const prevReadme = !railSwap ? rail.querySelector("#drReadme") : null; /* v260 was #drSummary: never kept */
    const keepReadme = prevReadme?.dataset.readmeLoaded === d.full_name ? prevReadme : null;
    const prevFocusId = !railSwap && rail.contains(document.activeElement)
      ? document.activeElement.id : "";
    rail.dataset.paintedFull = d.full_name;
    const slides = carouselSlides(d).filter((x) => x.u);
    rail.innerHTML = `<div class="detail-rail${railSwap ? " rail-enter" : ""}">
      ${authorRowHTML(d, "detail-rail-head")}
      <h2 class="detail-rail-title">${esc(d.owner)} / ${esc(d.name)}</h2>
      ${repositoryLink(d)}
      <p class="detail-rail-hook">${esc(hookPaint(d))}</p>
      <div class="stats"><span class="stat-star">${ICONS.star}<span data-star-count="${esc(d.full_name)}">${fmt(d.stars)}</span></span>
        <span>${T.fork} <span data-fork-count="${esc(d.full_name)}">${fmt(d.forks)}</span></span>${d.language ? `<span><span class="lang-dot"></span>${esc(d.language)}</span>` : ""}
        ${d.license ? `<span>${esc(d.license)}</span>` : ""}${freshness(d) ? `<span>${esc(freshness(d))}</span>` : ""}</div>
      <div class="detail-rail-actions">
        <button class="btn primary${starState(d.full_name) === null ? " unknown" : ""}" id="drStar" data-full="${esc(d.full_name)}" aria-pressed="${starState(d.full_name) === null ? "mixed" : isStarred(d.full_name)}">${isStarred(d.full_name) ? ICONS.star : ICONS.starOutline}${T.save}</button>
        <button class="btn" id="drFork">${ICONS.fork}${T.fork}</button>
        <button class="btn" id="drShare">${ICONS.share}${T.share}</button>
        <button class="btn" id="drLater">${ICONS.bookmark}${laterLabel(d)}</button>
        ${LEGACY_NATIVE_FEATURES ? `<button class="btn" id="drComment">${ICONS.comment}${T.comments}</button>` : ""}
      </div>
      <div class="detail-rail-sec gallery-sec"><h4>${T.gallery}</h4><div class="gallery">${slides.map((x) => `
        <figure class="gallery-item${x.k === "og" ? " slide-og" : ""}">
          ${x.t === "video" ? `<video src="${esc(mediaSrc(x.u))}" muted loop playsinline preload="metadata" data-load="gallery" data-err="gallery"></video>`
            : `<img src="${esc(mediaSrc(x.u))}" alt="" loading="eager" decoding="async" data-load="gallery" data-err="gallery">`}
          <figcaption>${esc(mediaKindLabel(x))}</figcaption></figure>`).join("")}</div></div>
      <div class="detail-rail-sec"><h4>${LANG === "zh" ? "智能总结" : "Summary"}</h4><div id="drSummary" class="readme-summary">${smartSummaryHTML(d)}</div><h4 class="readme-digest-title">README ${LANG === "zh" ? "结构速览" : "at a glance"} ${readmeLabelHtml(d)}</h4><div id="drReadme" class="readme-box" aria-busy="true"><div class="rd-skel"><span></span><span></span><span></span></div></div></div>
      ${displayTopics(d, smartTagEntries(d).map((x) => x.key)).length ? `<div class="detail-rail-sec"><h4>${T.searchTopics}</h4><div class="who-tags">${displayTopics(d, smartTagEntries(d).map((x) => x.key)).slice(0, 8).map((t) => `<button class="topic topic-link" data-topic="${esc(t)}">${esc(t)}</button>`).join("")}</div></div>` : ""}
      ${installCmd(d) ? `<div class="detail-rail-sec"><h4>${T.install}</h4>
        <div class="install-row"><code data-install-cmd>${cmdTokensHTML(installCmd(d))}</code>${copyBtnHTML('id="drCopy"')}</div></div>` : ""}
      <div class="detail-links">
        ${safeHref(d.homepage) ? `<a class="topic topic-link" href="${esc(safeHref(d.homepage))}" target="_blank" rel="noopener">${homepageLabel(d.homepage)}</a>` : ""}
        ${(d.deploy || []).filter((x) => safeHref(x.url)).map((x) => `<a class="topic topic-link" href="${esc(safeHref(x.url))}" target="_blank" rel="noopener">${esc(x.label)}</a>`).join("")}
      </div>
      <div class="kbd-hint"><span><kbd>↑</kbd><kbd>↓</kbd>${LANG === "zh" ? "换项目" : "project"}</span>
        <span><kbd>←</kbd><kbd>→</kbd>${LANG === "zh" ? "项目图片" : "images"}</span>
        <span><kbd>S</kbd>${T.save}</span><span><kbd>F</kbd>${T.fork}</span>
        <span><kbd>L</kbd>${T.later}</span><span><kbd>/</kbd>${T.search}</span></div>
    </div>`;
    const card = feedEl.querySelector(`.card[data-full="${CSS.escape(d.full_name)}"]`);
    wireAuthorRow(rail);
    rail.querySelector("#drStar").addEventListener("click", () => isStarred(d.full_name) ? openStarLists(d) : toggleStar(d, card, { listPicker: true }));
    rail.querySelector("#drFork").addEventListener("click", () => openForkSheet(d));
    rail.querySelector("#drShare").addEventListener("click", () => shareRepo(d));
    rail.querySelector("#drLater").addEventListener("click", () => toggleLater(d));
    rail.querySelector("#drComment")?.addEventListener("click", () => openComments(d));
    rail.querySelectorAll("[data-topic]").forEach((b) => b.addEventListener("click", () => openTopicFeed(b.dataset.topic)));
    wireGalleryImages(rail); /* v287 A23 desktop rail */
    if (keepReadme) rail.querySelector("#drReadme").replaceWith(keepReadme);
    else {
      wireSummaryRows(rail.querySelector("#drSummary")); /* v261 per-row */
      if (!wirePretranslated(rail.querySelector(".detail-rail-hook"),
            shortHook(d), poolZh(d, "hook_zh")))
        wireTranslate(rail.querySelector(".detail-rail-hook"), shortHook(d), null, 0);
      loadReadmeInto(rail.querySelector("#drReadme"), d);
      /* v242 summary + structured README together, full on tap */
    }
    rail.scrollTop = prevScroll; // Restore only after reattaching the full README.
    if (prevFocusId) rail.querySelector(`#${CSS.escape(prevFocusId)}`)?.focus({ preventScroll: true });
    const cp = rail.querySelector("#drCopy");
    if (cp) cp.addEventListener("click", () => copyWithFeedback(cp, installCmd(d)));
  };
  paint(it);
  fetchRepoDetail(it.full_name).then((en) => {
    if (token !== detailRailToken) return;
    rail.dataset.enriched = "1";
    /* v179: identical enriched data must not rebuild the rail
       (scroll/focus/selection loss + README refetch); mobile sheet
       already had this guard, desktop did not. */
    const sig = (x) => JSON.stringify([x.stars, x.forks, x.language, x.license,
      x.hook, x.summary, x.install, (x.topics || []).join(","),
      (x.media_list || []).map((m) => m.u).join(",")]);
    if (sig(en) !== sig(it)) paint({ ...it, ...en }, true);
  }).catch(() => { if (token === detailRailToken) rail.dataset.enriched = "1"; });
}
function renderNewsRail(it, rail) {
  if (detailRailFull === it.full_name && rail.dataset.paintedFull === it.full_name) return; /* v184 no redraw */
  detailRailFull = it.full_name;
  rail.dataset.enriched = "";
  const token = ++detailRailToken;
  const cover = it.image
    ? `<figure class="gallery-item news-rail-cover"><img src="${esc(mediaSrc(it.image))}" alt="" loading="eager" decoding="async" data-load="gallery" data-err="gallery"><figcaption>${esc(T.newsImage)}</figcaption></figure>`
    : `<div class="news-smart-cover" role="img" aria-label="${esc(it.source)}"><span class="nsc-source">${esc(it.source)}</span><span class="nsc-title">${esc(it.title)}</span><span class="nsc-tag">${esc(T.newsTag)}</span></div>`;
  const railSwap = rail.dataset.paintedFull !== it.full_name;
  rail.dataset.paintedFull = it.full_name;
  rail.innerHTML = `<div class="detail-rail news-rail${railSwap ? " rail-enter" : ""}">
    <div class="detail-rail-head news-rail-head">${avatarHTML(it.source, "")}<span>${esc(it.source)}</span><span class="news-when">${esc(newsCatLabel(it))}${it.published ? " · " + esc(relTime(it.published)) : ""}</span>${trToggleHTML()}</div>
    <h2 class="detail-rail-title" id="nrTitle">${esc(it.title)}</h2>
    <div class="detail-rail-actions news-rail-actions">
      ${LEGACY_NATIVE_FEATURES ? `<button class="btn primary" id="nrComment">${ICONS.comment}${T.comments}</button>` : ""}
      <button class="btn" id="nrShare">${ICONS.share}${T.share}</button>
      <button class="btn" id="nrLater">${ICONS.bookmark}${laterLabel(it)}</button>
      <a class="btn${LEGACY_NATIVE_FEATURES ? "" : " primary"}" id="nrOriginal" href="${esc(safeHref(it.url))}" target="_blank" rel="noopener">${T.readOriginal}</a>
    </div>
    <div id="nrGallery">${cover}</div>
    <div class="detail-rail-sec"><h4 id="nrBodyLabel">${esc(LANG === "zh" ? "摘要" : "Summary")}</h4><div class="news-body" id="nrBody">
      ${it.summary ? `<p>${esc(it.summary)}</p>` : ""}
      <p class="news-loading"><span class="spinner"></span><span>${esc(T.newsLoading)}</span></p>
    </div></div>
    <div class="kbd-hint"><span><kbd>↑</kbd><kbd>↓</kbd>${LANG === "zh" ? "换资讯" : "article"}</span>
      <span><kbd>L</kbd>${T.later}</span><span><kbd>O</kbd>${T.readOriginal}</span>
      <span><kbd>/</kbd>${T.search}</span></div>
  </div>`;
  rail.scrollTop = 0;
  wireNewsZh(rail.querySelector("#nrTitle"), it.title, false, 1);
  if (it.summary) wireNewsZh(rail.querySelector("#nrBody p"), it.summary, false, 1);
  rail.querySelector("#nrComment")?.addEventListener("click", () => openComments(it));
  rail.querySelector("#nrShare").addEventListener("click", () => openNewsSharePreview(it));
  rail.querySelector("#nrLater").addEventListener("click", () => toggleLater(it));
  wireGalleryImages(rail); /* v287 A23 news rail cover */
  /* v184 article_ok=false: no signed fetch exists — don't fire a
     doomed request and spin; say so under the summary. */
  if (it.article_ok === false) {
    rail.dataset.enriched = "1";
    const b = rail.querySelector("#nrBody");
    b?.querySelector(".news-loading")?.remove();
    if (b) b.insertAdjacentHTML("beforeend", `<p class="list-note">${esc(T.newsNoArticle)}</p>`);
    return;
  }
  fetchNewsArticle(it) /* v260 cached */
    .then((art) => {
      if (token !== detailRailToken) return;
      rail.dataset.enriched = "1";
      const bodyEl = rail.querySelector("#nrBody");
      const paras = art.paragraphs || [];
      if (bodyEl && paras.length) {
        const lbl = rail.querySelector("#nrBodyLabel"); if (lbl) lbl.textContent = T.newsBody;
        bodyEl.innerHTML = paras.map((t) => `<p>${esc(t)}</p>`).join("");
        bodyEl.querySelectorAll("p").forEach((el, i) => wireNewsZh(el, paras[i], false, i ? 1 : 0));
      } else {
        /* audit P1: empty/failed body must say so — the summary
           sitting under the 正文 heading must not pose as full text */
        bodyEl?.querySelector(".news-loading")?.remove();
        if (bodyEl)
          bodyEl.insertAdjacentHTML("beforeend", `<p class="list-note">${esc(T.newsNoArticle)}</p>`);
      }
      const imgs = (art.images || []).filter(Boolean);
      const gal = rail.querySelector("#nrGallery");
      if (gal && imgs.length && (imgs.length > 1 || !it.image)) {
        gal.innerHTML = `<p class="sheet-label gallery-label">${esc(T.newsImage)}</p><div class="gallery news-gallery">${imgs.map((src) => `<figure class="gallery-item"><img src="${esc(mediaSrc(src))}" alt="" loading="lazy" decoding="async" data-load="gallery" data-err="gallery"><figcaption>${esc(T.newsImage)}</figcaption></figure>`).join("")}</div>`;
        wireGalleryImages(gal); /* v287 A23 news rail */
      }
    })
    .catch(() => { if (token === detailRailToken) { rail.dataset.enriched = "1"; /* v180 no refetch loop */
      const b = rail.querySelector("#nrBody");
      b?.querySelector(".news-loading")?.remove();
      /* audit P1: fetch failure is stated, summary is not the body */
      b?.insertAdjacentHTML("beforeend", `<p class="list-note">${esc(T.newsNoArticle)}</p>`); } });
}
function renderDeskNav() {
  const nav = $("#deskNav");
  if (!nav || nav.dataset.done) return;
  nav.dataset.done = "1";
  document.querySelector(".topbar-shell .topbar-actions")?.before(nav);
  /* v264 settings lives in the avatar menu, search is the topbar
     button — sidebar keeps only the remaining destinations */
  const rows = [
    ["discover", ICONS.compass, T.navDiscover],
    ["stars", ICONS.star, T.myStars],
    ["library", ICONS.clock, `${T.history}`], ["later", ICONS.bookmark, T.later],
    ...(LEGACY_NATIVE_FEATURES ? [["notifications", ICONS.bell, T.notifications], ["selftrack", ICONS.clock, LANG === "zh" ? "自我追踪" : "Self-tracking"]] : []),
    ["guide", ICONS.book, T.guide],
  ];
  nav.innerHTML = rows.map(([id, ic, label]) =>
    `<button class="desk-nav-btn" data-desk="${id}">${ic}<span>${esc(label)}</span></button>`).join("")
    + `<button class="desk-nav-btn" data-desk="download">${ICONS.download}<span>${document.documentElement.lang.startsWith("zh") ? "下载" : "Download"}</span></button>`;
  nav.querySelectorAll("[data-desk]").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.desk;
    if (id === "discover") { showView("discover"); pushRoute("/discover"); renderDiscover(); }
    else if (id === "library") renderLibrary("history", null);
    else if (id === "later") renderLibrary("later", null);
    else if (id === "stars") renderLibrary("stars", null);
    else if (id === "notifications") openNotifications();
    else if (id === "guide") openGuide();
    else if (id === "selftrack") openSelfTrack();
    else if (id === "download") openInstallSheet();
  }));
}
/* v185 arbiter leak guard: any pointer end anywhere releases a
   claim whose feed node was detached by a reset mid-touch. */
for (const ev of ["pointerup", "pointercancel", "touchend", "touchcancel"])
  addEventListener(ev, (e) => {
    /* v189 pointerId isolation: a second finger lifting must not
       release the first finger's claim (early PTR/channel/carousel) */
    const id = e.pointerId ?? e.changedTouches?.[0]?.identifier;
    if (GestureArbiter.owner && GestureArbiter.owner !== "sheet")
      GestureArbiter.release(GestureArbiter.owner, id);
  }, { passive: true, capture: true });
/* Channel tabs (v42 text tabs + sliding underline, free scroll; */
/* Edge fade follows real scrollability only: a side fades
   exactly while more channels lie that way, never at rest
   against that edge. Chips themselves are never hidden. */
function updateChannelFade(nav) {
  const max = nav.scrollWidth - nav.clientWidth;
  nav.dataset.fadeLeft = nav.scrollLeft > 1 ? "1" : "0";
  nav.dataset.fadeRight = max - nav.scrollLeft > 1 ? "1" : "0";
}
function fitChannels() {
  const nav = $("#channels");
  if (!nav || !nav.clientWidth || document.body.classList.contains("pager-active")) return;
  const chips = Array.from(nav.querySelectorAll(".chip"));
  const active = chips.findIndex(c => c.classList.contains("active"));
  if (active < 0) return;
  if (isDesktop()) return;
  /* Minimal scroll: the strip keeps its continuous position
     across taps, swipes and resizes; it moves only far enough
     to bring the active chip fully inside, so neighbouring
     labels stay partly visible under the edge fade instead
     of vanishing or snapping back to a start chip. */
  const current = chips[active];
  const left = current.offsetLeft, right = left + current.offsetWidth;
  if (left < nav.scrollLeft + 2) nav.scrollLeft = Math.max(0, left - 2);
  else if (right > nav.scrollLeft + nav.clientWidth - 2)
    nav.scrollLeft = right - nav.clientWidth + 2;
  updateChannelFade(nav);
}
let railResizeT = 0, lastFeedH = 0;
addEventListener("resize", () => {
  fitChannels();
  /* v185 rotation/resize: card height is 100svh, scrollTop is px —
     re-anchor to the settled card index or position jumps screens. */
  const h = feedEl.clientHeight;
  if (lastFeedH && h && Math.abs(h - lastFeedH) > 40 && currentView === "home") {
    const idx = Math.round(feedEl.scrollTop / lastFeedH);
    requestAnimationFrame(() => { feedEl.scrollTop = idx * feedEl.clientHeight; });
  }
  if (h) lastFeedH = h;
  clearTimeout(railResizeT);
  railResizeT = setTimeout(() => { if (hasDetailRail()) renderDetailRail(settledItem()); }, 180);
}); /* v135/v185 */
lastFeedH = feedEl.clientHeight;

let detailToken = 0;
async function openDetail(it) {
  if (it.kind === "news") return openNewsPost(it);
  if (isGitcode(it)) return openGitcodeOriginal(it); /* v304 */
  if (hasDetailRail() && currentView === "home") { renderDetailRail(it); /* v260 no forced rebuild */ $("#detailRail")?.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }); return; } /* v192 rail hidden off-home: sheet instead; v290 1024-1279 rail hidden by CSS: sheet */
  learnTaste(it, 0.6);
  const token = ++detailToken;
  const t0 = performance.now();
  // Instant first paint from card/pool data already in hand; README and
  // media enrich in the background and only missing blocks update.
  renderDetail(it);
  /* v183 capture THIS sheet's identity: any close/pop/replace/new
     sheet increments sheetGen, so a slow enrich can never repaint
     whatever sheet the user moved to. Marker double-checks repo. */
  const sheetId = sheetGen;
  const stillThisSheet = () => token === detailToken && sheetOpen &&
    sheetId === sheetGen &&
    sheetBodyEl.querySelector("[data-sheet-detail]")?.dataset.sheetDetail === it.full_name;
  requestAnimationFrame(() => {
    window.__detailFirstPaintMs = Math.round(performance.now() - t0);
  });
  let detail = it;
  try {
    detail = { ...it, ...(await fetchRepoDetail(it.full_name)) };
  } catch { return; }
  if (!stillThisSheet()) return;
  itemByFull.set(detail.full_name, detail);
  const enriched = detail.summary !== it.summary ||
    (detail.media_list || []).length !== (it.media_list || []).length ||
    detail.readmeLang !== it.readmeLang;
  if (enriched) renderDetail(detail, true, true); /* replace, no stack */
}
const LICENSE_RE = /(SPDX-License-Identifier|Licensed under|Apache License|MIT License|BSD [23]-Clause|ISC License|Unlicense|GNU (General|Affero|Lesser) Public License|Permission is hereby granted|Copyright \(c\)|©\s*\d{4}|All rights reserved|Redistribution and use|许可证|版权所有)/i;
/* v145 plain-text surfaces (card/detail/rail fallback) never show raw
   markdown: task/list/quote/heading markers stripped per line. */
function plainMdText(t) {
  return decodeEnt(String(t || ""))
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:>\s?)+/, "")
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+\[[ xX]\]\s*/, "")
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "")
      .replace(/^\s*#{1,6}\s+/, ""))
    .join("\n")
    .replace(/(^|\s)(?:[-*+]|\d+[.)])\s+\[[ xX]\]\s+/g, "$1")
    .replace(/^[ \t]{0,3}\[[^\]]+\]:.*$/gm, "")
    .replace(/^(?:=+|-{3,})[ \t]*$/gm, "")
    .replace(/\\?\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/gi, " ") /* v228 alert chrome */
    .replace(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])/g, "")
    .replace(/\[\^[^\]]+\]/g, "")
    .replace(/\[([^\]]+)\](?:\([^)]*\)|\[[^\]]*\])/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/\$\$?([^$]+)\$\$?/g, "$1")
    .replace(/\\([\\`*{}\[\]()#+\-.!_|>~])/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/(^|[^\w*])\*([^*\n]+)\*/g, "$1$2")
    .replace(/(^|[^\w])_([^_\n]+)_(?=$|[^\w])/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1");
}
/* v236 summary is a real summary, never README dumping:
   install commands / PR & contributing policy / license /
   sponsor paragraphs are junk for 是什么/解决什么/适合谁. */
const SUMMARY_JUNK_RE = /(npm (i|install)|pnpm (add|install)|yarn add|pip3? install|uv (add|pip)|cargo (add|install)|brew install|apt(-get)? install|docker (run|pull|compose)|git clone|curl [^\n]*\|\s*(sh|bash)|wget [^\n]*\|\s*(sh|bash)|npx |go install|gem install|composer require|pull request|contributing|code of conduct|contribution guideline|please (open|submit|file) (an? )?(issue|pr)|how to contribute|star this (repo|project)|give (it|us) a star|consider supporting|supporting the project|support (us|me|the project|development)|financial(ly)? support|if you find this useful|sponsors?|sponsorship|donat(e|ion)|backers?|funding|buy me a coffee|open ?collective|patreon|ko-?fi|badge|shields\.io|trending|安装(方法|步骤|命令|脚本)|下载预编|预编译|build\.[a-z0-9-]+\.(so|io|com|dev)|推荐在线阅读|在线阅读|PDF\s*下载|other projects|面试突击|贡献(指南|政策)|提交\s*PR|拉取请求|行为准则|赞助|捐赠|捐款|打赏|请(我|作者)喝(杯)?咖啡|支持(本项目|这个项目|作者|开发)|为爱发电|爱发电|翻译说明|以(英文|英语|原文)[^。]{0,12}为准|本翻译|翻译(可能)?落后|与(英文|原文)版同步|查看差异|同步于\s*commit|translation note|english (readme|version)[^.]{0,30}(authoritative|prevails|source of truth)|this translation (may|might)|synced (with|to)[^.]{0,30}commit|translated (from|by)[^.]{0,30}readme)/i; /* v265 translation-note chrome never summary (book-to-skill) */
function summaryJunk(t) { return SUMMARY_JUNK_RE.test(String(t || "")) || LICENSE_RE.test(String(t || "")) || /^\s*[{[]\s*"/.test(String(t || "")) || /"configured"\s*:/.test(String(t || "")); } /* v256 JSON never summary/digest */
/* v241 summary fragment gate: README list/promo/version-stack
   fragments ("解决什么：0 + Java 21…") are never a summary.
   Decimal points (Spring Boot 4.0) must not split sentences. */
function summaryFragment(t) {
  const s = String(t || "").trim();
  if (!s) return true;
  if (/^[\d+)\]）·•\-–—*]/.test(s)) return true;
  if (/^[^\p{L}\p{N}"“‘「『]/u.test(s)) return true; /* v256 garbled-symbol lead */
  if (/^[a-z]/.test(s) && !/^(iOS|macOS|e\.g\.|etc\.)\b/.test(s)) return true;
  const open = (s.match(/[（(\[【]/g) || []).length;
  const close = (s.match(/[）)\]】]/g) || []).length;
  if (open !== close) return true;
  /* v304 count-plus is content, not a version stack: "100+ viral
     channels" was fragment-killed, emptying the smart plate
     (explainer-video). Decimal version-plus ("4.0 +") and
     "+ Java 21" stacks stay fragments. */
  if (/\b\d+\.\d+\s*\+|\+\s*[A-Z][\w.]*\s+\d|基于[^。]{0,60}\+/.test(s)) return true;
  if (/(实战项目|简历项目|面试突击|在线阅读|精美\s*PDF|⭐|加入(我们|群)|扫码|公众号)/.test(s)) return true;
  if (/^(note|warning|tip|important|caution)[:：]/i.test(s)) return true;
  return false;
}
function polishZh(t) {
  return String(t || "")
    .replace(/向您(的)?/g, "问你$1").replace(/您/g, "你")
    .replace(/应用程序/g, "应用").replace(/软件应用程序/g, "软件")
    .replace(/有关(.{1,24}?)的信息[。．.]?$/g, "关于$1的任何事。")
    .replace(/的编码代理/g, "的编程助手").replace(/编码代理/g, "编程助手")
    /* v243 translation garbage gate: MT renders agent harness as
       特工表面 / shipping as 运送 — dev-context glossary fixes */
    .replace(/特工表面/g, "智能体运行界面").replace(/特工/g, "智能体")
    .replace(/^运送的/, "交付的").replace(/运送(?=最|的)/g, "交付")
    .replace(/\s+([，。；：！？])/g, "$1").trim();
}
function cleanSummary(t) {
  return plainMdText(t)
    .split(/\n{2,}/)
    .map((para) => stripJunkSentences(para.replace(/\s+/g, " ").trim()))
    .filter((para) => para && !summaryJunk(para) && !summaryFragment(para))
    .join("\n\n").trim();
}
function summarySentences(d) {
  const out = [];
  const seen = new Set();
  const zhFirst = contentLang() === "zh";
  const srcs = zhFirst
    ? [d.hook_zh, d.description, d.summary_zh, d.hook, d.summary]
    : [d.description, d.hook, d.summary];
  for (const raw of srcs) {
    for (const para of String(raw || "").split(/\n{2,}/)) {
      if (summaryJunk(para)) continue;
      const text = plainMdText(para).replace(/\s+/g, " ").trim()
        .replace(/(\d)\.(\d)/g, "$1\u0001$2");
      for (const sent of text.match(/[^.!?。！？]+[.!?。！？]?/g) || []) {
        const t = sent.trim().replace(/\u0001/g, ".")
          .replace(/^[-–—·•*]\s*/, "").trim();
        const key = t.toLowerCase().slice(0, 60);
        if (t.length < 18 || t.length > 240 || seen.has(key)
          || summaryJunk(t) || summaryFragment(t)) continue;
        if (/https?:|www\.|\.com\b|\.io\b/.test(t)) continue;
        seen.add(key); out.push(t);
      }
    }
  }
  return out;
}
/* v261 README smart summary redo (维护者: 重做清晰). Was: same
   sentences re-labelled 是什么/解决什么/适合谁, hook repeated
   verbatim, audience invented from language. Now ONE structured
   summary: 它做什么 (what+solve merged, deduped against the
   hook above it by overlap, never repeated) / 适合谁 (evidence
   only, no language fallback) / 上手 (install, evidence only).
   Rows render as label+text; translation wires per row so
   原文/已翻译 are the same fields. */
function sentOverlap(a, b) {
  const norm = (x) => String(x || "").toLowerCase().replace(/[\s，。,.、；;：:！!？?「」『』（）()【】\[\]"'“”‘’·•\-–—_]/g, "");
  const A = norm(a), B = norm(b);
  if (!A || !B) return 0;
  if (A.includes(B) || B.includes(A)) return 1;
  const grams = (s) => { const g = new Set();
    for (let i = 0; i + 2 <= s.length; i++) g.add(s.slice(i, i + 2)); return g; };
  const ga = grams(A), gb = grams(B);
  let hit = 0; ga.forEach((g) => { if (gb.has(g)) hit++; });
  return hit / Math.max(1, Math.min(ga.size, gb.size));
}
/* pool install field sometimes holds a prose sentence, not a
   command (hyperframes zh intro) — only real commands show */
function installCmd(d) {
  const s = String(d?.install || "").trim();
  if (!s || s.length > 160) return "";
  /* v265 same safety gate as pool enrich: stale pool rows still
     hold curl|bash and <placeholder> commands — never offer
     them for one-tap copy on card or detail */
  if (/(\|\s*(sudo\s+)?(ba|z|fi)?sh\b|\|\s*(sudo|python3?|perl|ruby|node|php)\b|^\s*sudo\b|\bsudo\s+(apt|apt-get|pacman|dnf|yum|brew|npm|pip|docker|systemctl|rm|chmod|chown)\b|--privileged\b)/i.test(s)) return "";
  if (/(<[^>\s]+>|\byour[-_ ]|\bYOUR[_-]|XXX+|\btodo\b|example\.(com|org)|\.\.\.|placeholder|\$\{[A-Z_]+\}|\busername\b|\bowner\/repo\b)/i.test(s)) return "";
  return /(^|\s)(npm|pnpm|yarn|npx|pip3?|uv|cargo|brew|apt|docker|git clone|go install|gem|composer|curl|wget|deno|bun)\b/.test(s)
    && !/[。！？]/.test(s) ? s : "";
}
function summaryRows(d) {
  const zh = contentLang() === "zh";
  /* language-pure candidates: zh mode never mixes an English
     description in when Chinese sentences exist (card/detail
     used to disagree on exactly this) */
  let sents = summarySentences(d);
  if (zh) { const z = sents.filter((t) => textLang(t) === "zh");
    if (z.length) sents = z; }
  const rawHook = zh && poolZh(d, "hook_zh") ? polishZh(poolZh(d, "hook_zh")) : shortHook(d);
  const hook = summaryJunk(rawHook) || summaryFragment(rawHook) ? "" : rawHook;
  const trim = (t) => { const s = polishZh(t);
    if (s.length <= 120) return s;
    const cut = s.slice(0, 120);
    const at = Math.max(cut.lastIndexOf("。"), cut.lastIndexOf("；"),
      cut.lastIndexOf(". "), cut.lastIndexOf("，"));
    return (at > 40 ? cut.slice(0, at + 1) : cut.trim()) + (at > 40 ? "" : "…"); };
  /* 它做什么: first solid sentence that adds to the hook, plus
     one distinct value sentence when it truly adds */
  const cands = sents.filter((t) => t.length >= 24);
  const what = cands.find((t) => sentOverlap(t, hook) < 0.55) || "";
  const solveRe = zh
    ? /(解决|帮助|让你|无需|自动|更快|省|替代|生成|管理|搜索|查看|理解|构建|创建|支持)/
    : /\b(helps?|lets?|allows?|without|automat\w*|faster|build|create|manage|search|understand|generate|replace|supports?)\b/i;
  const solve = cands.find((t) => t !== what && solveRe.test(t)
    && sentOverlap(t, hook) < 0.55 && sentOverlap(t, what) < 0.45) || "";
  const does = [what, solve].filter(Boolean).map(trim).join(zh ? "" : " ");
  const who = whoFor(d);
  const rows = [];
  if (does) rows.push([zh ? "它做什么" : "What it does", does]);
  else if (hook && sentOverlap(hook, hookPaint(d)) < 0.55)
    rows.push([zh ? "它做什么" : "What it does", trim(hook)]);
  if (who.length) rows.push([zh ? "适合谁" : "Who it's for",
    who.join(zh ? "、" : ", ")]);
  if (installCmd(d)) rows.push([zh ? "上手" : "Get started", installCmd(d), "code"]);
  return rows;
}
function smartSummaryText(d) {
  const zh = contentLang() === "zh";
  return summaryRows(d).map(([k, v]) => `${k}${zh ? "：" : ": "}${v}`).join("\n");
}
function smartSummaryHTML(d, rows = summaryRows(d)) {
  if (!rows.length) return `<p class="sum-empty">${esc(T.noSummary)}</p>`;
  return rows.map(([k, v, kind]) => `<div class="sum-row"><span class="sum-label">${esc(k)}</span><span class="sum-text${kind === "code" ? " sum-code" : ""}"${kind === "code" ? " data-no-tr" : ""}>${esc(v)}</span></div>`).join("");
}
/* v305 summary batch translation （风：译一半卡半天半屏英文）:
   rows used to race as separate jobs — some landed, some queued
   or failed back to English. Now ONE joined job paints every
   row together; pending shows 正在翻译… (never half English);
   failure retries the batch, then falls back per-row. */
function wireSummaryRows(container) {
  if (!container) return;
  const els = [...container.querySelectorAll(".sum-text:not([data-no-tr])")]
    .filter((el) => needsTranslate(el.textContent) && trSettings().auto);
  if (!els.length) return;
  const originals = els.map((el) => decodeEnt(el.textContent));
  els.forEach((el, i) => {
    el.dataset.trOriginal = originals[i];
    el.dataset.trKey = trCacheKey(textLang(originals[i]) || "", trTargetCode(), originals[i]);
    const hit = trCacheGet(el.dataset.trKey);
    if (hit) { el.dataset.trTranslated = polishZh(decodeEnt(hit));
      trSetState(el, "done"); el.textContent = trShowOriginal() ? originals[i] : el.dataset.trTranslated; }
    else { trSetState(el, "pending");
      el.textContent = LANG === "zh" ? "正在翻译…" : "Translating…"; }
  });
  const pending = els.map((el, i) => [el, i]).filter(([el]) => el.dataset.trState === "pending");
  if (!pending.length) { revealTrToggle(els[0]); return; }
  const attempt = (n) => translateText(
    pending.map(([, i]) => originals[i]).join("\n§\n"),
    { prio: 0, alive: () => pending.some(([el]) => el.isConnected) })
    .then((out) => {
      const parts = String(out).split(/\n?§\n?/).map((x) => x.trim());
      if (parts.length !== pending.length || !parts.every(Boolean))
        throw new Error("summary batch split");
      pending.forEach(([el, i], j) => {
        el.dataset.trTranslated = polishZh(decodeEnt(parts[j]));
        trSetState(el, "done");
        el.textContent = trShowOriginal() ? originals[i] : el.dataset.trTranslated;
      });
      revealTrToggle(els[0]);
    })
    .catch(() => {
      if (n < 2 && pending.some(([el]) => el.isConnected))
        setTimeout(() => attempt(n + 1), 600 * (n + 1));
      else pending.forEach(([el, i]) =>
        wireTranslate(el, originals[i], null, 0, { pendingPlaceholder: true }));
    });
  attempt(0);
}
/* README label, three accurate states (维护者定版): a real Chinese */
function readmeState(d) {
  if (d.readmeLang) return d.readmeLang;
  const pref = readmePreferredLang();
  if (pref === "zh" && d.summary_zh && d.summary === d.summary_zh) return "localized";
  const summaryLang = textLang(d.summary || "");
  if (summaryLang && summaryLang !== pref) return "original";
  return null;
}
function readmeLabelText(st) {
  return st === "localized" ? T.readmeZh
    : st === "translated" ? T.readmeTranslated : T.readmeOrig;
}
function readmeLabelHtml(d) {
  const st = readmeState(d);
  return `<span class="readme-lang" data-readme-for="${esc(d.full_name)}" data-readme-lang="${st || ""}"${st ? "" : " hidden"}>${st ? readmeLabelText(st) : ""}</span>`;
}
function updateReadmeLabels(detail, st) {
  detail.readmeLang = st;
  document.querySelectorAll(`[data-readme-for="${CSS.escape(detail.full_name)}"]`).forEach((el) => {
    el.hidden = !st;
    el.dataset.readmeLang = st || "";
    el.textContent = st ? readmeLabelText(st) : "";
  });
}
/* v200 summary-flip helper deleted: summary completion flipped
   the README label to 已翻译 before the full text was translated */

/* v137 GitHub README full-element renderer (safe GFM subset): */
function readmeResolve(u, detail, raw=true) {
  if (!u) return "";
  u = u.trim().replace(/^<|>$/g, "").replace(/[\u0000-\u0020\u007f]/g, "");
  if (/^(https?:|mailto:|#)/i.test(u)) return u;
  if (/^\/\//.test(u)) return "https:" + u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return "";
  const branch = detail.default_branch || "main";
  let clean = u.replace(/^\.\//, "");
  if (!clean.startsWith("/")) {
    /* v155 localized README may live in docs/: relative links resolve
       from that file's directory, not the repo root. */
    const dir = String(detail.readmeFile || "").split("/").slice(0, -1);
    const parts = [...dir];
    for (const seg of clean.split("/")) {
      if (!seg || seg === ".") continue;
      if (seg === "..") parts.pop(); else parts.push(seg);
    }
    clean = parts.join("/");
  } else clean = clean.replace(/^\//, "");
  return raw ? `https://raw.githubusercontent.com/${detail.full_name}/${branch}/${clean}`
             : `https://github.com/${detail.full_name}/blob/${branch}/${clean}`;
}
/* v152 reference links/images + autolink never nests into code/links:
   generated HTML and code spans are placeholder-sealed before emphasis
   and bare-URL autolinking run.
   v153 GFM completeness: footnotes, heading anchors, safe inline HTML
   links/images, www/email autolinks, underscore emphasis.
   v154 GitHub README remainder: mentions/issues/commits, emoji
   shortcodes, math, escaped punctuation, HTML image size/align,
   picture colour-scheme sources, video, alert same-line text,
   ordered-list start, indented code, hard breaks. */
const MD_EMOJI = { rocket:"🚀", sparkles:"✨", fire:"🔥", star:"⭐", "+1":"👍", "-1":"👎",
  thumbsup:"👍", thumbsdown:"👎", heart:"❤️", tada:"🎉", bug:"🐛", book:"📖", books:"📚",
  wrench:"🔧", hammer:"🔨", gear:"⚙️", warning:"⚠️", x:"❌", white_check_mark:"✅",
  heavy_check_mark:"✔️", check:"✔️", bulb:"💡", zap:"⚡", package:"📦", lock:"🔒",
  unlock:"🔓", key:"🔑", eyes:"👀", wave:"👋", pray:"🙏", clap:"👏", muscle:"💪",
  thinking:"🤔", smile:"😄", laughing:"😆", wink:"😉", cry:"😢", sob:"😭", joy:"😂",
  sunglasses:"😎", partying_face:"🥳", robot:"🤖", whale:"🐳", octocat:"🐙", cat:"🐱",
  dog:"🐶", penguin:"🐧", apple:"🍎", coffee:"☕", beer:"🍺", pizza:"🍕", globe_with_meridians:"🌐",
  earth_americas:"🌎", earth_africa:"🌍", earth_asia:"🌏", sun:"☀️", moon:"🌙", cloud:"☁️",
  rainbow:"🌈", snowflake:"❄️", umbrella:"☂️", anchor:"⚓", airplane:"✈️", car:"🚗",
  bike:"🚲", train:"🚆", house:"🏠", office:"🏢", school:"🏫", hospital:"🏥", bank:"🏦",
  chart_with_upwards_trend:"📈", chart_with_downwards_trend:"📉", bar_chart:"📊", clipboard:"📋",
  calendar:"📅", clock:"🕐", hourglass:"⌛", bell:"🔔", gift:"🎁", trophy:"🏆", medal:"🏅",
  crown:"👑", gem:"💎", moneybag:"💰", dollar:"💵", credit_card:"💳", mag:"🔍", microscope:"🔬",
  telescope:"🔭", satellite:"🛰️", shield:"🛡️", swords:"⚔️", bomb:"💣", dart:"🎯", game_die:"🎲",
  video_game:"🎮", guitar:"🎸", musical_note:"🎵", camera:"📷", movie_camera:"🎥", tv:"📺",
  computer:"💻", iphone:"📱", phone:"☎️", email:"✉️", envelope:"✉️", pencil:"✏️", memo:"📝",
  page_facing_up:"📄", newspaper:"📰", bookmark:"🔖", label:"🏷️", link:"🔗", paperclip:"📎",
  scissors:"✂️", pushpin:"📌", round_pushpin:"📍", recycle:"♻️", construction:"🚧", new:"🆕",
  free:"🆓", cool:"🆒", sos:"🆘", information_source:"ℹ️", question:"❓", exclamation:"❗",
  grey_exclamation:"❕", grey_question:"❔", arrow_up:"⬆️", arrow_down:"⬇️", arrow_left:"⬅️",
  arrow_right:"➡️", arrows_counterclockwise:"🔄", repeat:"🔁", fast_forward:"⏩", rewind:"⏪" };
function mdAttr(tag, name) {
  const m = String(tag).match(new RegExp(name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i"));
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : "";
}
function mdImgAttrs(tag) {
  const dim = (v) => /^(\d{1,4})(%?)$/.test(v || "") ? v : "";
  const w = dim(mdAttr(tag, "width")), h = dim(mdAttr(tag, "height"));
  const align = /^(left|right|center)$/i.test(mdAttr(tag, "align")) ? mdAttr(tag, "align").toLowerCase() : "";
  const style = [w ? `width:${w}${w.endsWith("%") ? "" : "px"}` : "",
    h ? `height:${h}${h.endsWith("%") ? "" : "px"}` : (w ? "height:auto" : "")].filter(Boolean).join(";");
  return { style: style ? ` style="${style};max-width:100%"` : "",
    cls: align ? ` md-img-${align}` : "" };
}
function mdSlug(t) {
  return String(t || "").toLowerCase().trim()
    .replace(/<[^>]+>/g, "").replace(/[!$&'()*+,;=?@[\]^`{|}~"<>#%]/g, "")
    .replace(/[^\p{L}\p{N}_\- ]/gu, "").replace(/ /g, "-");
}
function mdInline(t, detail) {
  const refs = detail._mdRefs || {};
  const sealed = [];
  const seal = (html) => `\u0001${sealed.push(html) - 1}\u0002`;
  const refUrl = (id) => refs[String(id).trim().toLowerCase().replace(/\s+/g, " ")] || "";
  const imgTag = (alt, src, badge, attrs = { style: "", cls: "" }) => `<img class="${badge ? "md-badge" : "md-img"}${attrs.cls}"${attrs.style} src="${esc(mediaSrc(readmeResolve(String(src).replace(/&amp;/g, "&"), detail)))}" alt="${alt}" loading="lazy" data-err="remove">`;
  const imgHtml = (alt, src, badge) => seal(imgTag(alt, src, badge));
  const linkHtml = (txt, href) => {
    const raw = String(href || "").trim().replace(/^<|>$/g, "").replace(/&amp;/g, "&"); /* v232 badge &amp; once */
    if (raw.startsWith("#")) {
      let frag = raw.slice(1); try { frag = decodeURIComponent(frag); } catch { /* v186 malformed % anchor must not kill README */ }
      const slug = mdSlug(frag.replace(/-/g, " "));
      return seal(`<a href="#md-h-${esc(slug)}">${txt}</a>`);
    }
    const u = readmeResolve(raw, detail, false);
    return u ? seal(`<a href="${esc(u)}" target="_blank" rel="noopener">${txt}</a>`) : txt; };
  let out = esc(t);
  out = out.replace(/``([^`]+)``|`([^`]+)`/g, (m, a, b) => seal(`<code>${a ?? b}</code>`));
  /* v154 escaped punctuation + inline math stay literal, sealed */
  out = out.replace(/\\([\\`*{}\[\]()#+\-.!_|~])/g, (m, c) => seal(esc(c)))
           .replace(/\\&gt;/g, () => seal("&gt;"));
  out = out.replace(/\$\$([^$\n]+)\$\$|\$([^$\s][^$\n]*?[^$\s])\$/g, (m, a, b) => {
    const tex = a ?? b;
    return /[\\^_=]/.test(tex) || a ? seal(`<span class="md-math">${esc(tex)}</span>`) : m; });
  /* footnotes [^id]: numbered in first-use order, definitions at end */
  out = out.replace(/\[\^([^\]]+)\]/g, (m, id) => {
    const key = id.trim().toLowerCase();
    if (!detail._mdFootnotes?.[key]) return m;
    detail._mdFootnoteOrder = detail._mdFootnoteOrder || [];
    if (!detail._mdFootnoteOrder.includes(key)) detail._mdFootnoteOrder.push(key);
    const n = detail._mdFootnoteOrder.indexOf(key) + 1;
    return seal(`<sup class="md-fn-ref"><a href="#md-fn-${esc(mdSlug(key))}" aria-label="${esc(T.footnote(n))}">${n}</a></sup>`); });
  /* safe inline HTML: <a href><img></a>, <a href>text</a>, <img>
     v209 unquoted attrs too: <img src=.github/readme.gif width=100%> */
  const htmlImgs = (s) => s.replace(/&lt;img\b(?:[^&]|&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)*?src=(?:&quot;((?:[^&]|&amp;)*?)&quot;|&#39;((?:[^&]|&amp;)*?)&#39;|([^\s&]+?)(?=[\s&]|&gt;))(?:[^&]|&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)*?&gt;/gi,
    (m, q1, q2, q3) => { const src = (q1 ?? q2 ?? q3).replace(/&amp;/g, "&"); /* v232 badge & */ const tag = m.replace(/&quot;/g, '"').replace(/&#39;/g, "'");
      return imgTag(esc(mdAttr(tag, "alt")), src, BADGE_SRC_RE.test(src), mdImgAttrs(tag)); });
  out = out.replace(/&lt;a\b(?:[^&]|&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)*?href=(?:&quot;((?:[^&]|&amp;)*?)&quot;|&#39;((?:[^&]|&amp;)*?)&#39;|([^\s&]+?)(?=[\s&]|&gt;))(?:[^&]|&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)*?&gt;([\s\S]*?)&lt;\/a&gt;/gi,
    (m, q1, q2, q3, inner) => linkHtml(htmlImgs(inner).replace(/&lt;\/?(?:strong|b|em|i|code|s|del|u|span)[^&]*?&gt;/gi, ""), q1 ?? q2 ?? q3));
  out = out.replace(/&lt;img\b(?:[^&]|&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)*?src=(?:&quot;((?:[^&]|&amp;)*?)&quot;|&#39;((?:[^&]|&amp;)*?)&#39;|([^\s&]+?)(?=[\s&]|&gt;))(?:[^&]|&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)*?&gt;/gi,
    (m, q1, q2, q3) => { const src = (q1 ?? q2 ?? q3).replace(/&amp;/g, "&"); /* v232 badge & */ const tag = m.replace(/&quot;/g, '"').replace(/&#39;/g, "'");
      return seal(imgTag(esc(mdAttr(tag, "alt")), src, BADGE_SRC_RE.test(src), mdImgAttrs(tag))); });
  out = out.replace(/\[!\[([^\]]*)\]\((<[^>]+>|(?:\\.|[^()\s]|\([^()\s]*\))+)(?:\s+(?:&quot;[^&]*&quot;|&#39;[^&]*&#39;))?\)\]\((<[^>]+>|(?:\\.|[^()\s]|\([^()\s]*\))+)\)/g,
    (m, alt, src, href) => { const u = readmeResolve(href, detail, false);
      /* v288 P2 A23: a linked screenshot is not a badge — it opens
         the lightbox like any README image; only badge-like
         sources keep the outbound link. */
      if (!BADGE_SRC_RE.test(src)) return imgHtml(alt, src, false);
      return u ? seal(`<a href="${esc(u)}" target="_blank" rel="noopener"><img class="md-badge" src="${esc(mediaSrc(readmeResolve(String(src).replace(/&amp;/g, "&"), detail)))}" alt="${alt}" loading="lazy" data-err="remove"></a>`) : imgHtml(alt, src, true); });
  out = out.replace(/\[!\[([^\]]*)\]\[([^\]]*)\]\]\[([^\]]+)\]/g,
    (m, alt, sid, hid) => { const s = refUrl(sid || alt), h = refUrl(hid);
      if (s && !BADGE_SRC_RE.test(s)) return imgHtml(alt, s, false); /* v288 P2 */
      return s && h ? seal(`<a href="${esc(readmeResolve(h, detail, false))}" target="_blank" rel="noopener"><img class="md-badge" src="${esc(mediaSrc(readmeResolve(s, detail)))}" alt="${alt}" loading="lazy" data-err="remove"></a>`) : m; });
  out = out.replace(/!\[([^\]]*)\]\((<[^>]+>|(?:\\.|[^()\s]|\([^()\s]*\))+)(?:\s+(?:&quot;[^&]*&quot;|&#39;[^&]*&#39;))?\)/g,
    (m, alt, src) => imgHtml(alt, src, BADGE_SRC_RE.test(src)));
  out = out.replace(/!\[([^\]]*)\]\[([^\]]*)\]/g,
    (m, alt, id) => { const s = refUrl(id || alt); return s ? imgHtml(alt, s, BADGE_SRC_RE.test(s)) : m; });
  out = out.replace(/\[([^\]]+)\]\((<[^>]+>|(?:\\.|[^()\s]|\([^()\s]*\))+)(?:\s+(?:&quot;[^&]*&quot;|&#39;[^&]*&#39;))?\)/g,
    (m, txt, href) => linkHtml(txt, href));
  out = out.replace(/\[([^\]]+)\]\[([^\]]*)\]/g,
    (m, txt, id) => { const h = refUrl(id || txt); return h ? linkHtml(txt, h) : m; });
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
           .replace(/__([^_]+)__/g, "<strong>$1</strong>")
           .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
           .replace(/(^|[^\w])_([^_\n]+)_(?=$|[^\w])/g, "$1<em>$2</em>")
           .replace(/~~([^~]+)~~/g, "<del>$1</del>");
  out = out.replace(/&lt;(kbd|sub|sup|strong|b|em|i|s|del|u)&gt;([\s\S]*?)&lt;\/\1&gt;/gi,
    (m, tag, inner) => `<${tag.toLowerCase()}>${inner}</${tag.toLowerCase()}>`)
           .replace(/&lt;br\s*\/?&gt;/gi, "<br>");
  /* v154 GitHub autolinks: emoji, mentions, issues, commits, video */
  out = out.replace(/:([a-z0-9_+-]+):/gi, (m, name) => MD_EMOJI[name.toLowerCase()] || m);
  out = out.replace(/(^|[\s(])((?:https?:\/\/[^\s<]+?\.(?:mp4|webm|mov)(?:\?[^\s<]*)?|https:\/\/github\.com\/user-attachments\/assets\/[a-f0-9-]{36}))/gi,
    (m, pre, url) => { const safeSrc = mediaSrc(url.replace(/[.,;:!?]+$/, ""));
      return safeSrc ? `${pre}${seal(`<video class="md-video" src="${esc(safeSrc)}" controls preload="metadata" playsinline></video>`)}` : m; });
  out = out.replace(/(^|[\s(])([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)#(\d+)\b/g,
    (m, pre, repo, n) => `${pre}${seal(`<a href="https://github.com/${repo}/issues/${n}" target="_blank" rel="noopener">${repo}#${n}</a>`)}`);
  if (detail.full_name) out = out.replace(/(^|[\s(])#(\d+)\b/g,
    (m, pre, n) => `${pre}${seal(`<a href="https://github.com/${detail.full_name}/issues/${n}" target="_blank" rel="noopener">#${n}</a>`)}`);
  out = out.replace(/(^|[\s(])@([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}[A-Za-z0-9])?)(?:\/([A-Za-z0-9_.-]+))?\b/g,
    (m, pre, user, team) => `${pre}${seal(`<a href="https://github.com/${team ? `orgs/${user}/teams/${team}` : user}" target="_blank" rel="noopener">@${user}${team ? "/" + team : ""}</a>`)}`);
  if (detail.full_name) out = out.replace(/(^|[\s(])([0-9a-f]{40})\b/gi,
    (m, pre, sha) => `${pre}${seal(`<a href="https://github.com/${detail.full_name}/commit/${sha}" target="_blank" rel="noopener">${sha.slice(0, 7)}</a>`)}`);
  const autolink = (pre, url, href) => {
    const trail = url.match(/[.,;:!?]+$/)?.[0] || "";
    const clean = trail ? url.slice(0, -trail.length) : url;
    const target = trail ? href.slice(0, -trail.length) : href;
    return `${pre}<a href="${target}" target="_blank" rel="noopener">${clean}</a>${trail}`; };
  out = out.replace(/(^|\s)(https?:\/\/[^\s<]+)/g, (m, pre, url) => autolink(pre, url, url));
  out = out.replace(/(^|\s)(www\.[^\s<]+)/g, (m, pre, url) => autolink(pre, url, "https://" + url));
  out = out.replace(/(^|\s)([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
    (m, pre, mail) => `${pre}<a href="mailto:${mail}">${mail}</a>`);
  out = out.replace(/&lt;((?:https?:\/\/|mailto:)[^&\s]+)&gt;/g,
    (m, url) => seal(`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace(/^mailto:/, ""))}</a>`));
  return out.replace(/\u0001(\d+)\u0002/g, (m, n) => sealed[+n] || "");
}
/* v250 full README: sponsor sections + donation-link lines are
   stripped before render, same gate as every other surface */
function stripSponsorMd(md) {
  const lines = String(md || "").split(/\r?\n/); const out = [];
  let skipLevel = 0, inFence = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const h = !inFence && line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      if (skipLevel && h[1].length <= skipLevel) skipLevel = 0;
      if (!skipLevel && SPONSOR_RE.test(h[2])) { skipLevel = h[1].length; continue; }
    }
    if (skipLevel) continue;
    if (!inFence && /(buymeacoffee|ko-fi\.com|patreon\.com|opencollective\.com|github\.com\/sponsors|afdian)/i.test(line)) continue;
    out.push(line);
  }
  return out.join("\n");
}
function renderMarkdown(md, detail, nested = false) {
  md = stripSponsorMd(md.replace(/<!--[\s\S]*?-->/g, "")).slice(0, 120000);
  /* v153: refs/footnotes reset per README (never leak across repos);
     nested blockquote/details inherit the parent's collections. */
  if (!nested) {
    detail._mdRefs = {}; detail._mdFootnotes = {};
    detail._mdFootnoteOrder = []; detail._mdHeadingSeen = {};
    md = md.replace(/^[ \t]{0,3}\[\^([^\]]+)\]:[ \t]*(.*(?:\n[ \t]{2,}.*)*)/gm,
      (m, id, text) => { detail._mdFootnotes[id.trim().toLowerCase()] =
        text.replace(/\n[ \t]+/g, " ").trim(); return ""; });
  }
  /* v152 link reference definitions: collected, never rendered as text */
  detail._mdRefs = detail._mdRefs || {};
  md = md.replace(/^[ \t]{0,3}\[([^\]]+)\]:[ \t]*<?([^\s>]+)>?(?:[ \t]+(?:"[^"]*"|'[^']*'|\([^)]*\)))?[ \t]*$/gm,
    (m, id, url) => { detail._mdRefs[id.trim().toLowerCase().replace(/\s+/g, " ")] = url; return ""; });
  const lines = md.split(/\r?\n/); const html = []; let i = 0;
  const isBadgeLine = (l) => /^\s*(\[!\[[^\]]*\](?:\([^)]+\)|\[[^\]]*\])\](?:\([^)]+\)|\[[^\]]+\])|!\[[^\]]*\](?:\([^)]+\)|\[[^\]]*\])|\s)+$/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (/^[ \t]{0,3}\$\$[ \t]*$/.test(line)) { const buf=[]; i++;
      while (i<lines.length && !/^[ \t]{0,3}\$\$[ \t]*$/.test(lines[i])) buf.push(lines[i++]);
      i++; html.push(`<div class="md-math-block">${esc(buf.join("\n"))}</div>`); continue; }
    const fence = line.match(/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*([A-Za-z0-9_+-]*)[ \t]*$/);
    if (fence) { const buf=[]; const ch=fence[1][0], len=fence[1].length; i++;
      while (i<lines.length) { const close=lines[i].match(/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/);
        if (close && close[1][0]===ch && close[1].length>=len) { i++; break; }
        buf.push(lines[i++]); }
      html.push(`<pre class="md-code"${fence[2] ? ` data-lang="${esc(fence[2])}"` : ""}><code>${esc(buf.join("\n"))}</code></pre>`); continue; }
    if (/^(?: {4}|\t)\S/.test(line)) { const buf=[];
      while (i<lines.length && (/^(?: {4}|\t)/.test(lines[i]) || !lines[i].trim())) {
        if (!lines[i].trim() && !/^(?: {4}|\t)\S/.test(lines[i+1] || "")) break;
        buf.push(lines[i++].replace(/^(?: {4}|\t)/, "")); }
      html.push(`<pre class="md-code"><code>${esc(buf.join("\n").replace(/\n+$/, ""))}</code></pre>`); continue; }
    if (/^\s*$/.test(line)) { i++; continue; }
    const headingHtml = (level, text) => {
      const clean = text.replace(/[ \t]+#+[ \t]*$/, "").trim();
      const slug = mdSlug(clean.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"));
      detail._mdHeadingSeen = detail._mdHeadingSeen || {};
      const seen = detail._mdHeadingSeen[slug] || 0;
      detail._mdHeadingSeen[slug] = seen + 1;
      return `<h${level} id="md-h-${esc(slug)}${seen ? "-" + seen : ""}">${mdInline(clean, detail)}</h${level}>`; };
    /* v153 Setext headings (Title / === or ---) before hr/list rules */
    if (!/^\s*([-*+]|\d+[.)]|>)\s/.test(line) && /^[ \t]*(=+|-+)[ \t]*$/.test(lines[i+1] || "")) {
      html.push(headingHtml(lines[i+1].trim().startsWith("=") ? 1 : 2, line.trim()));
      i += 2; continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { html.push("<hr>"); i++; continue; }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) { html.push(headingHtml(h[1].length, h[2])); i++; continue; }
    if (line.includes("|") && /^\s*\|?[ \t:|-]+\|?[ \t]*$/.test(lines[i+1]||"") && (lines[i+1]||"").includes("-")) {
      /* v153 table cells: \| and pipes inside code spans never split;
         delimiter alignment honoured, short rows padded. */
      const cells=(l)=>{ const s=l.trim().replace(/^\|/,"").replace(/\|[ \t]*$/,"");
        const out=[]; let cur="", code=false;
        for (let k=0;k<s.length;k++) { const c=s[k];
          if (c==="\\" && s[k+1]==="|") { cur+="|"; k++; continue; }
          if (c==="`") code=!code;
          if (c==="|" && !code) { out.push(cur.trim()); cur=""; continue; }
          cur+=c; }
        out.push(cur.trim()); return out; };
      const head=cells(line);
      const aligns=cells(lines[i+1]).map(c=>/^:-+:$/.test(c)?"center":/^-+:$/.test(c)?"right":/^:-+$/.test(c)?"left":"");
      i+=2; const rows=[];
      while (i<lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(cells(lines[i++]));
      const cell=(tag,c,j)=>`<${tag}${aligns[j]?` class="md-align-${aligns[j]}"`:""}>${mdInline(c??"",detail)}</${tag}>`;
      html.push(`<div class="md-table-wrap"><table><thead><tr>${head.map((c,j)=>cell("th",c,j)).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${head.map((_,j)=>cell("td",r[j],j)).join("")}</tr>`).join("")}</tbody></table></div>`); continue; }
    if (/^\s*>\s?\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/i.test(line)) {
      const kind=line.match(/\[!(\w+)\]/i)[1].toLowerCase();
      const sameLine=line.replace(/^\s*>\s?\[!\w+\][ \t]*/i,"").trim();
      const buf=sameLine?[sameLine]:[]; i++;
      while (i<lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/,""));
      html.push(`<div class="md-alert" data-kind="${kind}"><b>${kind.toUpperCase()}</b><p>${mdInline(buf.join(" "),detail)}</p></div>`); continue; }
    if (/^\s*>/.test(line)) { const buf=[];
      while (i<lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/,""));
      html.push(`<blockquote>${renderMarkdown(buf.join("\n"),detail,true)}</blockquote>`); continue; }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) { const ordered=/^\s*\d/.test(line);
      const startNum=ordered?parseInt(line.match(/^\s*(\d+)/)[1],10):1; const items=[];
      while (i<lines.length && (/^\s*([-*+]|\d+[.)])\s+/.test(lines[i]) ||
             (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        if (/^\s{2,}\S/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
          items[items.length-1].text += " " + lines[i++].trim(); continue; }
        const indent=(lines[i].match(/^\s*/)[0].replace(/\t/g,"  ").length);
        let t=lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/,"");
        const task=t.match(/^\[([ xX])\](?:\s+(.*))?$/);
        items.push({ depth: Math.min(3, Math.floor(indent/2)),
          task: task ? task[1].toLowerCase()==="x" : null,
          text: task ? (task[2]||"") : t }); }
      html.push(`<${ordered?"ol":"ul"} class="md-list"${ordered&&startNum!==1?` start="${startNum}"`:""}>${items.map(it =>
        it.task===null
          ? `<li class="md-li" data-depth="${it.depth}">${mdInline(it.text,detail)}</li>`
          : `<li class="md-task" data-depth="${it.depth}"><input type="checkbox" disabled ${it.task?"checked":""} aria-label="${it.task?T.taskDone:T.taskTodo}"><span>${mdInline(it.text,detail)}</span></li>`).join("")}</${ordered?"ol":"ul"}>`); continue; }
    if (/<details/i.test(line)) { const buf=[];
      while (i<lines.length && !/<\/details>/i.test(lines[i])) buf.push(lines[i++]); i++;
      const sum=(buf.join("\n").match(/<summary>([\s\S]*?)<\/summary>/i)||[])[1]||"Details";
      const body=buf.join("\n").replace(/<\/?details[^>]*>/gi,"").replace(/<summary>[\s\S]*?<\/summary>/i,"");
      html.push(`<details><summary>${mdInline(sum.replace(/<[^>]+>/g,"").trim(),detail)}</summary>${renderMarkdown(body,detail,true)}</details>`); continue; }
    if (/<picture/i.test(line)) { const buf=[];
      while (i<lines.length && !/<\/picture>/i.test(lines[i])) buf.push(lines[i++]);
      if (i<lines.length) buf.push(lines[i++]);
      const joined=buf.join(" ");
      const imgM=joined.match(/<img\b[^>]*>/i);
      const fallback=imgM?mdAttr(imgM[0],"src"):"";
      const alt=imgM?mdAttr(imgM[0],"alt"):"";
      const attrs=imgM?mdImgAttrs(imgM[0]):{style:"",cls:""};
      const sources=[...joined.matchAll(/<source\b[^>]*>/gi)].map(m=>({
        media:mdAttr(m[0],"media"),
        src:(mdAttr(m[0],"srcset").split(",")[0]||"").trim().split(/\s+/)[0]||mdAttr(m[0],"src")}))
        .filter(s=>s.src);
      const dark=sources.find(s=>/prefers-color-scheme\s*:\s*dark/i.test(s.media));
      const light=sources.find(s=>/prefers-color-scheme\s*:\s*light/i.test(s.media));
      const pic=(src,cls)=>{const cn="md-img"+cls+attrs.cls;return `<img class="${cn}"${attrs.style} src="${esc(mediaSrc(readmeResolve(src,detail)))}" alt="${esc(alt)}" loading="lazy" data-err="remove">`;};
      if (dark&&light) html.push(`<p>${pic(light.src," md-pic-light")}${pic(dark.src," md-pic-dark")}</p>`);
      else if (fallback||sources[0]) html.push(`<p>${pic(fallback||sources[0].src,"")}</p>`);
      continue; }
    if (/<video\b/i.test(line)) { const buf=[line]; i++;
      while (i<lines.length && !/<\/video>/i.test(buf.join(" ")) && buf.length<8) buf.push(lines[i++]);
      const joined=buf.join(" ");
      const tag=(joined.match(/<video\b[^>]*>/i)||[""])[0];
      const src=mdAttr(tag,"src")||mdAttr((joined.match(/<source\b[^>]*>/i)||[""])[0],"src");
      const poster=mdAttr(tag,"poster");
      const safe=src && safeMedia(readmeResolve(src,detail)) ? mediaSrc(readmeResolve(src,detail)) : "";
      const posterAttr=poster?' poster="'+esc(mediaSrc(readmeResolve(poster,detail)))+'"':""; // README video poster (v39 guard is carousel-only)
      if (safe) html.push(`<video class="md-video" src="${esc(safe)}"${posterAttr} controls preload="metadata" playsinline></video>`);
      continue; }
    const imgTags=[...line.matchAll(/<img\b[^>]*>/gi)].map(m=>m[0]).filter(t=>mdAttr(t,"src"));
    if (imgTags.length && line.replace(/<[^>]+>/g,"").trim()==="") {
      /* v215 multi-img line: every img renders with its own alt,
         old code kept only the first and dropped the rest */
      const badge=imgTags.every(t=>BADGE_SRC_RE.test(mdAttr(t,"src")));
      html.push(`<p class="${badge?"md-badges":""}">${imgTags.map(t=>{const src=mdAttr(t,"src"),attrs=mdImgAttrs(t);
        return `<img class="${BADGE_SRC_RE.test(src)?"md-badge":"md-img"}${attrs.cls}"${attrs.style} src="${esc(mediaSrc(readmeResolve(src,detail)))}" alt="${esc(mdAttr(t,"alt"))}" loading="lazy" data-err="remove">`;}).join("")}</p>`); i++; continue; }
    const alignBlock=line.match(/^\s*<(p|div|h[1-6]|center)\b([^>]*)>([\s\S]*?)(?:<\/\1>\s*)?$/i);
    if (alignBlock && (/align\s*=/i.test(alignBlock[2]) || alignBlock[1].toLowerCase()==="center")) {
      const align=(mdAttr("<x "+alignBlock[2]+">","align")||"center").toLowerCase();
      const cls=/^(left|right|center)$/.test(align)?` class="md-align-${align}"`:"";
      const inner=alignBlock[3].replace(/<\/?(p|div|span|center)[^>]*>/gi,"").trim();
      if (inner) html.push(`<p${cls}>${mdInline(inner,detail)}</p>`);
      i++; continue; }
    if (isBadgeLine(line)) { html.push(`<p class="md-badges">${mdInline(line.trim(),detail)}</p>`); i++; continue; }
    const hard=(l)=>/(?: {2,}|\\)$/.test(l)?l.trim().replace(/\\$/,"")+"\u0003":l.trim();
    const buf=[hard(line)]; i++;
    while (i<lines.length && lines[i].trim() &&
           !/^(#{1,6}\s|`{3,}|~{3,}|\s*>|\s*([-*+]|\d+[.)])\s)/.test(lines[i]) &&
           !/^[ \t]*(=+|-+)[ \t]*$/.test(lines[i])) buf.push(hard(lines[i++]));
    const text=buf.join(" ").replace(/<\/?(p|div|span|center)[^>]*>/gi,"");
    if (text.trim()) html.push(`<p>${mdInline(text,detail).replace(/ ?\u0003 ?/g,"<br>")}</p>`);
  }
  if (!nested && detail._mdFootnoteOrder?.length) {
    html.push(`<section class="md-footnotes"><hr><ol>${detail._mdFootnoteOrder.map((key) =>
      `<li id="md-fn-${esc(mdSlug(key))}">${mdInline(detail._mdFootnotes[key], detail)}</li>`).join("")}</ol></section>`);
  }
  return html.join("");
}
/* v155 whole-README translation: prose blocks only; code fences,
   inline code, URLs, link destinations, HTML tags and table pipes
   are placeholder-sealed so structure survives the engine.
   v293 progressive system: the README is split into Markdown
   blocks (fences never split), each block translates on its own
   through translateText -> /api/translate, whose edge cache is
   keyed by content hash + language and shared site-wide — the
   first reader pays, everyone after opens it instantly. Code
   blocks, commands, links and the repo name are never sent. */
function splitMdBlocks(md) {
  const blocks = [];
  let cur = [], inFence = false, fenceMark = "";
  const flush = () => {
    const text = cur.join("\n").trim();
    cur = [];
    if (!text) return;
    if (text.length <= 1600 || /^\s*(```|~~~)/.test(text)) {
      blocks.push(text); return;
    }
    /* long prose/list block: split by lines, never mid-line */
    let part = "";
    for (const line of text.split("\n")) {
      if (part && part.length + line.length > 1100) {
        blocks.push(part); part = line;
      } else part = part ? part + "\n" + line : line;
    }
    if (part.trim()) blocks.push(part);
  };
  for (const line of String(md || "").split(/\r?\n/)) {
    const fence = line.match(/^\s*(```+|~~~+)/);
    if (fence && (!inFence || fence[1][0] === fenceMark)) {
      if (!inFence) { flush(); inFence = true; fenceMark = fence[1][0]; }
      else { cur.push(line); inFence = false; flush(); continue; }
    }
    if (inFence) { cur.push(line); continue; }
    if (!line.trim()) { flush(); continue; }
    if (/^#{1,6}\s/.test(line)) { flush(); blocks.push(line.trim()); continue; }
    cur.push(line);
  }
  flush();
  return blocks;
}
const mdBlockTranslatable = (block) =>
  !/^\s*(```|~~~)/.test(block) && needsTranslate(plainMdText(block));
async function translateMdBlock(block, detail, prio = 1) {
  if (!mdBlockTranslatable(block)) return block;
  const sealAll = (text) => {
    const sealed = [];
    const seal = (s) => { sealed.push(s); return `[[GG${sealed.length - 1}]]`; };
    let out = text
      .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, seal)
      .replace(/``[^`\n]+``|`[^`\n]+`/g, seal)
      .replace(/\]\([^)]*\)/g, seal)
      .replace(/https?:\/\/[^\s)<>"']+/g, seal)
      .replace(/<[^>]+>/g, seal)
      .replace(/\|/g, seal)
      .replace(/^([ \t]{0,3}(?:#{1,6}|[-*+]|\d+[.)]|>)[ \t]+)/gm, seal);
    if (detail?.full_name)
      out = out.split(detail.full_name).join(seal(detail.full_name));
    return { out, sealed };
  };
  const unseal = (text, sealed) => text.replace(/\[\[GG(\d+)\]\]/g,
    (_, i) => sealed[Number(i)] ?? _);
  const one = async (text) => {
    if (!needsTranslate(plainMdText(text))) return text;
    const { out, sealed } = sealAll(text);
    return unseal(await translateText(out, { prio }), sealed);
  };
  const lines = block.split("\n");
  const structured = lines.length > 1 && lines.some((l) =>
    /^\s*(?:[-*+]|\d+[.)]|>)\s/.test(l) || l.includes("|"));
  if (!structured) return one(block);
  /* list/table/quote lines translate line-by-line so markers,
     pipes and line breaks survive exactly */
  const done = await Promise.all(lines.map((l) =>
    /^\s*\|?[ \t:|-]+\|?\s*$/.test(l) ? l : one(l)));
  return done.join("\n");
}
/* v293 official localized README: language links inside the main
   README ([中文](README.zh-CN.md), docs/zh-CN/…) and one contents
   listing (every naming variant at once) beat probing filenames
   one by one. Found = shown as 官方中文, no machine translation. */
function parseReadmeLangLinks(md, detail, pref) {
  const head = String(md || "").slice(0, 10000);
  const want = pref === "zh"
    ? /中文|简体|zh[-_]?cn|zh[-_]?hans|readme[_.-]cn\b|\/zh[-_/]/i
    : new RegExp(`\\b${pref}\\b|readme[_.-]${pref}\\b`, "i");
  const links = [
    ...head.matchAll(/\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g),
    ...head.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([^<]*)<\/a>/gi),
  ];
  for (const m of links) {
    const label = m[1] || "", rawHref = m[2] || m[1] || "";
    const href = (m[0].startsWith("<") ? m[1] : m[2]) || "";
    const text = m[0].startsWith("<") ? m[2] : label;
    if (!/\.md(?:[#?]|$)/i.test(href)) continue;
    if (!want.test(text) && !want.test(href)) continue;
    let path = href.split(/[#?]/)[0];
    const blob = path.match(/github\.com\/([^/]+\/[^/]+)\/blob\/[^/]+\/(.+)$/i);
    if (blob) {
      if (blob[1].toLowerCase() !== String(detail.full_name).toLowerCase())
        continue;
      path = blob[2];
    } else if (/^https?:\/\//i.test(path)) continue;
    path = path.replace(/^\.\//, "").replace(/^\//, "");
    if (path && !path.includes("..")) return path;
    void rawHref;
  }
  return null;
}
async function officialReadmeName(detail, pref) {
  try {
    const branch = detail.default_branch || "main";
    const res = await ghDirect(
      `/repos/${detail.full_name}/contents/?ref=${encodeURIComponent(branch)}`);
    if (!res.ok) return null;
    const list = await res.json();
    if (!Array.isArray(list)) return null;
    const cands = new Set(readmeLocalizedCandidates(pref)
      .map((n) => n.toLowerCase()));
    const hit = list.find((f) => f?.type === "file" &&
      cands.has(String(f.name || "").toLowerCase()));
    return hit ? hit.path : null;
  } catch { return null; }
}
/* v184 in-flight README dedup: rail paint + sheet open + enriched
   repaint for the same repo shared nothing — each walked the
   candidate list downloading the same README again. One promise
   per repo|branch|pref; evicted on settle (no stale result cache). */
const readmeInflight = new Map();
const readmeCache = new Map(); /* v257 LRU: reopen = 0 requests */
function fetchReadmeMd(detail) {
  const pref = readmePreferredLang();
  const key = `${detail.full_name}|${detail.default_branch || "main"}|${pref}`;
  if (readmeCache.has(key)) {
    const hit = readmeCache.get(key);
    readmeCache.delete(key); readmeCache.set(key, hit);
    return Promise.resolve(hit);
  }
  if (readmeInflight.has(key)) return readmeInflight.get(key);
  const localized = new Set(readmeLocalizedCandidates(pref));
  const p = (async () => {
    /* v257 request discipline: was 15 parallel candidates waiting
       for the slowest. Now localized[0] vs README.md race, first
       meaningful wins (700ms grace for localized), losers aborted;
       exotic names only if both miss. Max 3 requests. */
    const ctl = new AbortController();
    const tryName = async (name) => {
      const res = await rawTextFetch(`https://raw.githubusercontent.com/${detail.full_name}/${detail.default_branch||"main"}/${name}`, 7000, ctl.signal);
      if (!res.ok) return null;
      const md = (await res.text()).slice(0, 300000);
      if (!readmeMeaningful(md)) return null;
      const fileLang = readmeContentLang(md);
      if (localized.has(name) && fileLang && fileLang !== pref) return null;
      return { name, md, fileLang, localized: localized.has(name), pref };
    };
    const first = readmeLocalizedCandidates(pref)[0];
    const locP = first ? tryName(first).catch(() => null) : Promise.resolve(null);
    const mainP = tryName("README.md").catch(() => null);
    let got = await Promise.race([locP, mainP.then(async (m) => {
      if (!m) return locP;
      const loc = await Promise.race([locP,
        new Promise((r) => setTimeout(() => r(null), 250))]); /* v305 grace 700->250 */
      return loc || m;
    })]);
    if (!got) got = await locP || await mainP;
    if (!got) {
      for (const name of ["docs/README.md", "README.markdown"]) {
        got = await tryName(name).catch(() => null);
        if (got) break;
      }
    }
    /* v293 official-first: main README in another language ->
       language link / contents listing may still hold an
       official localized file under a name we did not race. */
    if (got && !got.localized && got.fileLang && got.fileLang !== pref) {
      const linked = parseReadmeLangLinks(got.md, detail, pref);
      const listed = linked ? null : await Promise.race([
        officialReadmeName(detail, pref),
        new Promise((r) => setTimeout(() => r(null), 1200))]); /* v305 cap 2500->1200 */
      for (const name of [linked, listed].filter(Boolean)) {
        if (name === got.name) continue;
        localized.add(name);
        const official = await tryName(name).catch(() => null);
        if (official) { got = official; break; }
      }
    }
    ctl.abort();
    if (got) {
      readmeCache.set(key, got);
      while (readmeCache.size > 24) readmeCache.delete(readmeCache.keys().next().value);
    }
    return got;
  })();
  readmeInflight.set(key, p);
  p.finally(() => { if (readmeInflight.get(key) === p) readmeInflight.delete(key); });
  return p;
}
/* v242 README structured digest: summary and README show
   TOGETHER. The README is reorganised by user intent
   （概览/功能/安装与上手/使用/原理/文档）, capped to ~10 lines so it
   never fills the screen, never raw-dumped; the full rendered
   README is one tap below for anyone who wants everything. */
function readmeDigestSections(md, detail) {
  const zh = LANG === "zh";
  const classify = (title) => {
    const t = title.toLowerCase();
    if (/contribut|license|sponsor|donat|backer|acknowledg|star history|contributors|贡献|许可证|赞助|捐赠|打赏|致谢/.test(t)) return null;
    if (/^(project|about|overview|introduction|项目|概览|介绍)$/.test(t.trim())) return [0, zh ? "概览" : "Overview"];
    if (/feature|highlight|功能|特性|亮点|特点/.test(t)) return [1, zh ? "功能" : "Features"];
    if (/install|getting started|quick ?start|setup|安装|快速开始|上手|部署/.test(t)) return [2, zh ? "安装与上手" : "Install"];
    if (/usage|example|demo|tutorial|使用|示例|用法|教程/.test(t)) return [3, zh ? "使用" : "Usage"];
    if (/how it works|architecture|design|原理|架构|设计/.test(t)) return [4, zh ? "原理" : "How it works"];
    if (/documentation|docs|api|reference|文档|接口/.test(t)) return [5, zh ? "文档" : "Docs"];
    if (/faq|questions|常见问题/.test(t)) return [6, zh ? "常见问题" : "FAQ"];
    if (/roadmap|路线|计划/.test(t)) return [7, zh ? "路线" : "Roadmap"];
    return [8, plainMdText(title).trim().slice(0, 18)];
  };
  const raw = [{ title: "", lines: [] }];
  let inCode = false;
  for (const line of String(md || "").split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) { inCode = !inCode; continue; }
    if (inCode) continue;
    const h = line.match(/^#{1,3}\s+(.+?)\s*#*\s*$/);
    if (h) { raw.push({ title: h[1], lines: [] }); continue; }
    raw[raw.length - 1].lines.push(line);
  }
  const summaryTexts = [hookPaint(detail),
    ...summaryRows(detail).map(([, v]) => v)]; /* v261 overlap dedupe */
  const seen = new Set();
  const sections = [];
  raw.forEach((sec, order) => {
    const cls = sec.title ? classify(sec.title) : [0, zh ? "概览" : "Overview"];
    if (!cls || !cls[1]) return;
    const items = [];
    for (const para of sec.lines.join("\n").split(/\n{2,}/)) {
      if (items.length >= (cls[0] === 0 ? 2 : 3)) break;
      if (/^\s*\|/.test(para) || /shields\.io|badge/i.test(para)) continue;
      const text = plainMdText(para).replace(/\s+/g, " ").trim();
      if (text.length < 14 || summaryJunk(text) || summaryFragment(text)) continue;
      if (/https?:\/\/\S+$/.test(text) && text.length < 60) continue;
      const item = text.length > 160
        ? text.slice(0, 160).replace(/[^。！？.!?]*$/, "").trim() || text.slice(0, 150) + "…"
        : text;
      const key = item.slice(0, 40);
      if (seen.has(key)
        || summaryTexts.some((t) => sentOverlap(item, t) > 0.6)) continue;
      seen.add(key); items.push(item);
    }
    if (items.length) sections.push({ prio: cls[0], label: cls[1], items, order });
  });
  sections.sort((a, b) => a.prio - b.prio || a.order - b.order);
  const out = [];
  let total = 0;
  for (const sec of sections) {
    if (out.length >= 5 || total >= 10) break;
    const exist = out.find((s) => s.label === sec.label);
    if (exist) {
      for (const it of sec.items)
        if (exist.items.length < 3 && total < 10) { exist.items.push(it); total++; }
    } else {
      sec.items = sec.items.slice(0, Math.min(3, 10 - total));
      total += sec.items.length; out.push(sec);
    }
  }
  return out;
}
function readmeDigestHTML(sections) {
  return `<div class="readme-digest">${sections.map((s) => `
    <div class="rd-row"><span class="rd-label">${esc(s.label)}</span>
    <ul>${s.items.map((it) => `<li>${esc(polishZh(it))}</li>`).join("")}</ul></div>`).join("")}
  </div>`;
}
async function loadReadmeInto(el, detail) {
  if (!el) return;
  const gen = String((Number(el.dataset.readmeGen) || 0) + 1);
  el.dataset.readmeGen = gen;
  const sheetId = sheetBodyEl.contains(el) ? sheetGen : null;
  const stale = () => el.dataset.readmeGen !== gen || !el.isConnected ||
    (sheetId !== null && sheetId !== sheetGen);
  /* v305 digest persistent cache: last generated glance paints
     instantly on reopen (even cold app), fresh README swaps in
     behind. Shape-validated, escaped on render, capped 40. */
  const digestKey = `${detail.full_name}|${detail.default_branch || "main"}|${readmePreferredLang()}`;
  try {
    const cached = store.getObject("readmeDigestCache")[digestKey];
    if (Array.isArray(cached) && cached.length && cached.every((s) =>
        s && typeof s.label === "string" && s.label.length <= 24 &&
        Array.isArray(s.items) && s.items.length <= 3 &&
        s.items.every((x) => typeof x === "string" && x.length <= 200))) {
      el.innerHTML = readmeDigestHTML(cached);
      el.classList.add("readme-ready");
    }
  } catch { /* cache is best-effort */ }
  const got = await Promise.race([fetchReadmeMd(detail).catch(() => null),
    new Promise((r) => setTimeout(() => r(null), 6000))]); /* v256 skeleton never stuck */
  if (stale()) return;
  el.removeAttribute("aria-busy"); /* v257 */
  if (!got) {
    if (el.querySelector(".readme-digest")) return; /* v305 cached glance stays */
    el.innerHTML = `<p class="readme-empty">${LANG === "zh"
      ? "README 暂时无法加载。可重试或打开原仓库。"
      : "Unable to load the README. Retry or open the repository."}</p>
      <button class="readme-expand" type="button" data-readme-retry>${
        LANG === "zh" ? "重试" : "Retry"}</button>`;
    el.querySelector("[data-readme-retry]")?.addEventListener("click", () => {
      readmeCache.delete(`${detail.full_name}|${detail.default_branch || "main"}|${readmePreferredLang()}`);
      el.setAttribute("aria-busy", "true");
      el.innerHTML = `<div class="rd-skel"><span></span><span></span><span></span></div>`;
      loadReadmeInto(el, detail);
    });
    return;
  }
  const { name, md, fileLang, pref } = got;
  const localized = new Set(got.localized ? [name] : []);
  detail.readmeFile = name;
  detail.readmeContentLang = fileLang;
  const mismatch = !!fileLang && fileLang !== pref;
  updateReadmeLabels(detail,
    localized.has(name) || (fileLang && fileLang === pref) ? "localized"
    : mismatch ? "original" : null);
  let sections = readmeDigestSections(md, detail);
  if (stale()) return;
  if (sections.length) { /* v305 save for instant reopen */
    try {
      const all = store.getObject("readmeDigestCache");
      all[digestKey] = sections.map((s) => ({ label: s.label, items: s.items }));
      const keys = Object.keys(all);
      while (keys.length > 40) delete all[keys.shift()];
      store.set("readmeDigestCache", all);
    } catch { /* best-effort */ }
  }
  /* v252 paint-first: digest renders the moment README lands;
     translation swaps in behind with a fade. Awaiting translation
     before first paint made 整理 look slow then pop in abruptly. */
  el.dataset.readmeLoaded = detail.full_name;
  el.innerHTML = `${sections.length ? readmeDigestHTML(sections) : ""}
    <button class="readme-expand" type="button" aria-expanded="false">${
      LANG === "zh" ? "展开完整 README" : "Show full README"}</button>
    <div class="readme-full md-body" hidden></div>`;
  el.classList.add("readme-ready");
  if (mismatch && trSettings().auto && sections.length) {
    (async () => {
      try {
        const flat = sections.flatMap((s) => s.items);
        const out = await translateText(flat.join("\n§\n"), { prio: 0 });
        const parts = out.split(/\n?§\n?/).map((x) => x.trim());
        if (stale() || parts.length !== flat.length || !parts.every(Boolean)) return;
        let i = 0;
        const zhSections = sections.map((s) => ({ ...s,
          items: s.items.map(() => parts[i++]) }));
        const digestEl = el.querySelector(".readme-digest");
        if (digestEl) {
          digestEl.classList.add("rd-swap");
          setTimeout(() => { if (!stale() && digestEl.isConnected)
            digestEl.outerHTML = readmeDigestHTML(zhSections); }, 160);
        }
      } catch { /* original digest stays, label honest */ }
    })();
  }
  const btn = el.querySelector(".readme-expand");
  const full = el.querySelector(".readme-full");
  let fullLoaded = false;
  btn.addEventListener("click", async () => {
    const open = full.hidden;
    full.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open
      ? (LANG === "zh" ? "收起完整 README" : "Hide full README")
      : (LANG === "zh" ? "展开完整 README" : "Show full README");
    if (!open || fullLoaded) return;
    fullLoaded = true;
    /* v293 progressive full-README translation (维护者定版):
       official localized file shows as-is （官方中文）; a foreign
       README expands in the original and only the 翻译全文 tap
       (or the autoFull setting, default off) wakes machine
       translation. Headings + first screen translate first,
       the rest lazily as they scroll near; 已翻译/原文 switches
       every block at once; code/commands/links never translate;
       each block rides the shared server hash cache. */
    const official = localized.has(name) || (fileLang && fileLang === pref);
    renderMarkdown(md, detail); /* prime refs/footnotes for blocks */
    detail._mdHeadingSeen = {};
    const blocks = splitMdBlocks(stripSponsorMd(md)).map((bmd) => ({
      md: bmd,
      originalHtml: renderMarkdown(bmd, detail, true),
      translatedHtml: null,
      translatable: mismatch && mdBlockTranslatable(bmd),
      heading: /^#{1,6}\s/.test(bmd),
      state: "idle",
    }));
    const total = blocks.filter((b) => b.translatable).length;
    const bar = official
      ? `<div class="readme-tr-bar"><span class="readme-official">${
          LANG === "zh" ? "官方中文" : "Official README"}</span>
          <span class="readme-tr-note">${esc(name)}</span></div>`
      : mismatch && total
      ? `<div class="readme-tr-bar">
          <button class="readme-translate-btn" type="button" data-readme-translate>${
            LANG === "zh" ? "翻译全文" : "Translate full README"}</button>
          <span class="readme-tr-seg" hidden>
            <button type="button" data-readme-mode="translated" aria-pressed="true">${
              LANG === "zh" ? "已翻译" : "Translated"}</button>
            <button type="button" data-readme-mode="original" aria-pressed="false">${
              LANG === "zh" ? "原文" : "Original"}</button></span>
          <span class="readme-tr-note" data-readme-progress>${
            LANG === "zh" ? "分段翻译，代码不译" : "Section by section; code stays"}</span>
        </div>`
      : "";
    const footHtml = detail._mdFootnoteOrder?.length
      ? `<section class="md-footnotes"><hr><ol>${detail._mdFootnoteOrder.map((key) =>
          `<li id="md-fn-${esc(mdSlug(key))}">${mdInline(detail._mdFootnotes[key], detail)}</li>`).join("")}</ol></section>`
      : "";
    full.innerHTML = bar + blocks.map((b, i) =>
      `<div class="rd-block" data-rd-block="${i}">${b.originalHtml}</div>`).join("")
      + footHtml;
    wireGalleryImages(full, "img.md-img"); /* v287 A23 README, badges excluded */
    full.dataset.readmeLoaded = detail.full_name;
    if (!mismatch || !total) return;
    const st = { mode: "original", started: false, done: 0, total, blocks };
    readmeTrState.set(full, st);
    full.dataset.readmeTr = "1";
    const note = full.querySelector("[data-readme-progress]");
    const seg = full.querySelector(".readme-tr-seg");
    const startBtn = full.querySelector("[data-readme-translate]");
    const paintNote = () => {
      if (!note) return;
      note.textContent = st.done >= total
        ? (LANG === "zh" ? `已翻译全部 ${total} 段` : `All ${total} sections translated`)
        : (LANG === "zh"
          ? `已翻译 ${st.done}/${total} 段 · 滚动继续`
          : `Translated ${st.done}/${total} · scroll for more`);
    };
    const paintBlock = (i) => {
      const wrap = full.querySelector(`[data-rd-block="${i}"]`);
      const b = blocks[i];
      if (!wrap || !b) return;
      wrap.innerHTML = st.mode === "translated" && b.translatedHtml
        ? b.translatedHtml : b.originalHtml;
      wrap.dataset.tr = b.state;
      wireGalleryImages(wrap, "img.md-img");
    };
    const queue = [];
    let running = 0;
    const pump = () => {
      while (running < 3 && queue.length) {
        const i = queue.shift();
        const b = blocks[i];
        if (!b || b.state !== "queued") continue;
        b.state = "pending"; paintBlock(i); running++;
        translateMdBlock(b.md, detail, b.heading ? 0 : 1)
          .then((tmd) => {
            if (stale()) return;
            b.translatedHtml = renderMarkdown(tmd, detail, true);
            b.state = "done"; st.done++; paintBlock(i); paintNote();
            if (st.done >= total)
              updateReadmeLabels(detail,
                st.mode === "translated" ? "translated" : "original");
          })
          .catch(() => { b.state = "failed"; paintBlock(i); })
          .finally(() => { running--; pump(); });
      }
    };
    const enqueue = (i) => {
      const b = blocks[i];
      if (!b?.translatable || b.state !== "idle") return;
      b.state = "queued"; queue.push(i); pump();
    };
    const start = () => {
      if (st.started) return;
      st.started = true; st.mode = "translated";
      if (startBtn) startBtn.hidden = true;
      if (seg) seg.hidden = false;
      seg?.querySelectorAll("[data-readme-mode]").forEach((b) =>
        b.setAttribute("aria-pressed",
          String(b.dataset.readmeMode === st.mode)));
      updateReadmeLabels(detail, "translated");
      paintNote();
      /* headings + first screen first, rest on scroll approach */
      blocks.forEach((b, i) => { if (b.heading) enqueue(i); });
      const io = new IntersectionObserver((entries) => {
        for (const e of entries)
          if (e.isIntersecting) enqueue(Number(e.target.dataset.rdBlock));
      }, { rootMargin: "900px 0px" });
      full.querySelectorAll("[data-rd-block]").forEach((w) => io.observe(w));
      st.io = io;
    };
    startBtn?.addEventListener("click", start);
    seg?.querySelectorAll("[data-readme-mode]").forEach((b) =>
      b.addEventListener("click", () => {
        st.mode = b.dataset.readmeMode;
        seg.querySelectorAll("[data-readme-mode]").forEach((x) =>
          x.setAttribute("aria-pressed", String(x === b)));
        blocks.forEach((_, i) => paintBlock(i));
        updateReadmeLabels(detail,
          st.mode === "translated" ? "translated" : "original");
        if (st.mode === "translated") start();
      }));
    if (trSettings().autoFull) start();
  });
}

/* v287 A23 in-site lightbox: reuses the sheet stack (Back/close
   pops back to detail/news/rail source), horizontal snap paging,
   count + original-image link. Videos never enter. One wiring for
   detail gallery, desktop rail, news gallery and README images
   (badges excluded: they are links, not pictures to view). */
function openLightbox(srcs, start = 0) {
  const list = [...new Set((srcs || []).filter(Boolean))];
  if (!list.length) return;
  const idx = Math.min(list.length - 1, Math.max(0, start));
  openSheet(`
    <h2>${esc(T.gallery)}</h2>
    <div class="lightbox-track" id="lightboxTrack">
      ${list.map((src) => `<figure class="lightbox-item"><img src="${esc(mediaSrc(src))}" alt="" loading="lazy" decoding="async" data-err="remove"></figure>`).join("")}
    </div>
    <p class="lightbox-meta"><span id="lightboxCount">${esc(T.lightboxCount(idx + 1, list.length))}</span>
      <a class="lightbox-original" id="lightboxOriginal" href="${esc(safeHref(list[idx]) || list[idx])}" target="_blank" rel="noopener">${ICONS.external}${esc(T.lightboxOriginal)}</a></p>`, "lightbox");
  setSheetFull(true);
  const track = sheetBodyEl.querySelector("#lightboxTrack");
  const count = sheetBodyEl.querySelector("#lightboxCount");
  const orig = sheetBodyEl.querySelector("#lightboxOriginal");
  const sync = () => {
    const i = Math.min(list.length - 1, Math.max(0,
      Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
    count.textContent = T.lightboxCount(i + 1, list.length);
    orig.href = safeHref(list[i]) || list[i];
  };
  requestAnimationFrame(() => {
    track.scrollLeft = idx * track.clientWidth; sync();
  });
  track.addEventListener("scroll", () => requestAnimationFrame(sync), { passive: true });
}
/* v288 P2 A23: badge-like sources never enter the lightbox
   (shields was only one of many badge services).
   v289 narrowed: badge SERVICE hosts/paths only. Bare words
   (badge/contrib/avatar/pixel/sponsor/analytics…) also match
   real screenshots — badge-editor.png, contributor-guide.png,
   analytics-dashboard.png must stay viewable pictures.
   v291: deploy-to-<platform>-screenshot.png is a screenshot OF
   the deploy flow, not the button asset — the screenshot/demo/
   preview/editor segment is barred at ANY filename segment,
   not just immediately after deploy-to/open-in-<tool>.
   v292: plural/snapshot spellings too — -screenshots,
   -snapshot(s) were still eaten as button assets. */
const BADGE_SRC_RE = /(?:shields\.io|badge\.fury\.io|codecov\.io\/[^?#]*\/badge|travis-ci\.(?:org|com)\/[^?#]*\.svg|circleci\.com\/[^?#]*\.svg|ci\.appveyor\.com\/api\/projects\/status|opencollective\.com\/[^?#]*\/(?:sponsors?|backers?)(?:\/|\.|$)|star-history\.com|skillicons\.dev|readme-typing-svg|hits\.seeyoufarm\.com|visitor-badge\.|wakatime\.com\/badge|discord\.com\/api\/guilds\/\d+\/widget|buymeacoffee\.com\/button-api|ko-fi\.com\/img\/|patreon\.com\/[^?#]*button|actions\/workflows\/[^?#]*\/badge\.svg|(?:^|\/)(?:badge\.svg|badge-[a-z]+\.svg|badges(?:[-_.][^/?#]*)?\.(?:svg|png))(?:[?#]|$)|(?:^|\/)(?:deploy[-_]?(?:to|on|button)|open[-_]in[-_](?:colab|kaggle|vscode))(?![-_.](?:screenshots?|snapshots?|demos?|previews?|editors?))(?:[-_](?!(?:screenshots?|snapshots?|demos?|previews?|editors?)(?:[-_.]|$))[a-z0-9]+)*\.(?:svg|png)(?:[?#]|$)|colab\.research\.google\.com\/assets\/colab-badge|gitpod\.io\/button|repl\.it\/badge|deepnote\.com\/buttons|streamlit\.io\/images\/badges|(?:vercel|netlify)\.com\/(?:img\/deploy\/)?button)/i;
function wireGalleryImages(scope, selector = ".gallery-item img") {
  const imgs = [...scope.querySelectorAll(selector)]
    .filter((img) => !img.closest("video") &&
      !BADGE_SRC_RE.test(img.currentSrc || img.src || ""));
  imgs.forEach((img) => {
    if (img.dataset.lightboxWired) return;
    img.dataset.lightboxWired = "1";
    img.tabIndex = 0; img.setAttribute("role", "button");
    img.setAttribute("aria-label", T.gallery);
    /* v288 P2: openLightbox dedupes — the start index must be the
       position inside the deduped list, not the raw DOM index. */
    const open = () => {
      const srcs = [...new Set(imgs.map((x) => x.currentSrc || x.src))];
      openLightbox(srcs, Math.max(0,
        srcs.indexOf(img.currentSrc || img.src)));
    };
    img.addEventListener("click", (e) => { e.preventDefault(); open(); });
    img.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
  });
}
function renderDetail(detail, keepScroll = false, replace = false) {
  const rows = summaryRows(detail);
  keepScroll = sameProjectScroll(sheetBodyEl, detail.full_name, keepScroll);
  const scroll = keepScroll ? sheetBodyEl.scrollTop : 0;
  const focusCap = replace && keepScroll ? captureFocus(sheetBodyEl) : null; /* v185 */
  openSheet(`
    <div class="repo-heading"><h2 class="detail-title" data-sheet-detail="${esc(detail.full_name)}">${esc(detail.name)}</h2>
    ${repositoryLink(detail)}</div>
    <p class="detail-hook">${esc(hookPaint(detail))}</p>
    ${whyRecommended(detail) ? `<p class="why-rec">${esc(whyRecommended(detail))}</p>` : ""}
    <p class="detail-meta"><span class="stat-star">${ICONS.star}<span data-star-count="${esc(detail.full_name)}">${fmt(detail.stars)}</span></span><span>${T.fork} <span data-fork-count="${esc(detail.full_name)}">${fmt(detail.forks)}</span></span>${detail.language ? `<span>${esc(detail.language)}</span>` : ""}${detail.license ? `<span>${esc(detail.license)}</span>` : ""}${trToggleHTML()}</p>
    ${authorRowHTML(detail, "author-card")}
    ${(() => { const slides = carouselSlides(detail).filter((x) => x.u); return `
    <p class="sheet-label gallery-label">${T.gallery}</p>
    <div class="gallery">${slides.map((x) => `
      <figure class="gallery-item${x.k === "og" ? " slide-og" : ""}">
        ${x.t === "video"
          ? `<video src="${esc(mediaSrc(x.u))}" muted loop playsinline preload="metadata" data-autoplay-video data-load="gallery" data-err="gallery"></video>`
          : `<img src="${esc(mediaSrc(x.u))}" alt="" loading="eager" decoding="async" data-load="gallery" data-err="gallery">`}
        <figcaption>${esc(mediaKindLabel(x))}</figcaption>
      </figure>`).join("")}</div>`; })()}
    ${rows.length ? `<p class="sheet-label">${LANG === "zh" ? "智能总结" : "Summary"}</p>
    <div id="detailSummary" class="readme-summary">${smartSummaryHTML(detail, rows)}</div>` : ""}
    <p class="sheet-label">README ${LANG === "zh" ? "结构速览" : "at a glance"} ${readmeLabelHtml(detail)}</p>
    <div id="detailReadme" class="readme-box" aria-busy="true"><div class="rd-skel"><span></span><span></span><span></span></div></div>
    ${displayTopics(detail, smartTagEntries(detail).map((x) => x.key)).length ? `<p class="sheet-label">${T.searchTopics}</p><div class="who-tags">${displayTopics(detail, smartTagEntries(detail).map((x) => x.key)).slice(0, 8).map((t) =>
      `<button class="topic topic-link" data-topic="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : ""}
    ${installCmd(detail) ? `
      <p class="sheet-label">${T.install}</p>
      <div class="install-row install-cmd"><code data-install-cmd>${cmdTokensHTML(installCmd(detail))}</code>${copyBtnHTML('id="copyInstall"')}</div>` : ""}
    ${(detail.homepage || (detail.deploy || []).length) ? `<div class="detail-links">
      ${safeHref(detail.homepage) ? `<a class="topic topic-link" href="${esc(safeHref(detail.homepage))}" target="_blank" rel="noopener">${homepageLabel(detail.homepage)}</a>` : ""}
      ${(detail.deploy || []).filter((d) => safeHref(d.url)).map((d) =>
        `<a class="topic topic-link" href="${esc(safeHref(d.url))}" target="_blank" rel="noopener">${esc(d.label)}</a>`).join("")}
    </div>` : ""}
    <div class="sheet-actions">
      <div class="detail-actions4">
        <button class="btn primary${starState(detail.full_name) === null ? " unknown" : ""}" id="detailStar" data-full="${esc(detail.full_name)}" aria-pressed="${starState(detail.full_name) === null ? "mixed" : isStarred(detail.full_name)}">${isStarred(detail.full_name) ? ICONS.star : ICONS.starOutline}${T.save}</button>
        <button class="btn" id="detailFork">${ICONS.fork}${T.fork}</button>
        <button class="btn" id="detailShare">${ICONS.share}${T.share}</button>
        <button class="btn" id="detailLater">${ICONS.bookmark}${laterLabel(detail)}</button>
        ${LEGACY_NATIVE_FEATURES ? `<button class="btn detail-comment" id="detailComment">${ICONS.comment}${T.comments}</button>` : ""}
      </div>
      <button class="btn danger-ghost detail-not-interested" id="detailNotInterested">${ICONS.close}${T.notInterested}</button>
    </div>`, "detail", () => renderDetail(detail, true, true), { replace, keepFull: replace }); /* v183/v185 */
  /* v177: wire ONLY inside this sheet. Document-scope binding
     stacked another click listener on every persistent
     [data-topic]/gallery node (rail, discover, cards) each time a
     detail opened — topic clicks then fired openTopicFeed N times. */
  wireGalleryImages(sheetBodyEl); /* v287 A23 detail gallery */
  const card = feedEl.querySelector(`.card[data-full="${CSS.escape(detail.full_name)}"]`);
  loadReadmeInto(sheetBodyEl.querySelector("#detailReadme"), detail);
  /* v242 summary + structured README together, full on tap */
  /* v233 detail hook translation + v234 detail opens already Chinese: pool summary_zh/hook_zh
     first frame; keep original text readable until translation resolves */
  wireSummaryRows(sheetBodyEl.querySelector("#detailSummary")); /* v261 per-row */
  if (!wirePretranslated(sheetBodyEl.querySelector(".detail-hook"),
        shortHook(detail), poolZh(detail, "hook_zh")))
    wireTranslate(sheetBodyEl.querySelector(".detail-hook"), shortHook(detail), null, 0);
  wireAuthorRow(sheetBodyEl);
  sheetBodyEl.querySelector("#detailStar").addEventListener("click", () => isStarred(detail.full_name) ? openStarLists(detail) : toggleStar(detail, card, { listPicker: true }));
  sheetBodyEl.querySelector("#detailFork").addEventListener("click", () => openForkSheet(detail));
  sheetBodyEl.querySelector("#detailShare").addEventListener("click", () => shareRepo(detail));
  sheetBodyEl.querySelector("#detailLater").addEventListener("click", () => toggleLater(detail));
  sheetBodyEl.querySelector("#detailComment")?.addEventListener("click", () => openComments(detail));
  sheetBodyEl.querySelectorAll("[data-topic]").forEach((b) =>
    b.addEventListener("click", () => openTopicFeed(b.dataset.topic)));
  sheetBodyEl.querySelector("#detailNotInterested").addEventListener("click", () => markNotInterested(detail, card));
  const copyBtn = sheetBodyEl.querySelector("#copyInstall");
  if (copyBtn) copyBtn.addEventListener("click", () =>
    copyWithFeedback(copyBtn, installCmd(detail)));
  if (keepScroll) { sheetScrollGen++; sheetBodyEl.scrollTop = scroll; } /* v180 */
  if (focusCap) restoreFocus(sheetBodyEl, focusCap); /* v185 */
}
function markNotInterested(it, card) {
  fxPop(document.querySelector("#detailNotInterested, #menuNotInterested"), "fx-unpop"); haptic(6); /* v294 */
  addCappedSet(notInterested, it.full_name, 500); /* v200 memory= disk cap */
  /* v293 A20: news owner is the source name — learning it as an
     author taste would pollute repo ranking; tune news ratio. */
  if (it.kind === "news") tuneNewsRatio(-0.02); else learnTaste(it, -1.5);
  closeSheet();
  if (!flushPrefs()) toast(T.storeFail); /* v304 card removal is feedback */
  /* v191 one removal system: re-anchor/refill/empty-state inside */
  removeFeedCardsWhere((ci) => ci?.full_name === it.full_name);
}
/* v301 moose burst: frames cut straight out of the reference video
   (维护者: 直接抠图原素材), 26 frames at the original 30fps played as
   a sprite strip, then a pink star finale.
   scripts/make-moose-sprite.py regenerates site/moose-burst-v301.png.
   Reduced motion = static peak frame, no playback. */
const MOOSE_SPRITE = "/moose-burst-v301.png";
(window.requestIdleCallback || ((f) => setTimeout(f, 800)))(() => { const i = new Image(); i.src = MOOSE_SPRITE; });
function starBurst(card, x, y) {
  const el = document.createElement("div");
  el.className = "star-burst moose-burst";
  el.innerHTML = `<span class="moose-frames" aria-hidden="true"></span>` +
    `<span class="moose-final" aria-hidden="true">★</span>`;
  const r = card.getBoundingClientRect();
  el.style.left = (r.left + x) + "px";
  el.style.top = (r.top + y) + "px";
  document.body.appendChild(el); /* fixed overlay: card stacking/clip must not bury it */
  setTimeout(() => el.remove(), reducedMotion ? 420 : 1050);
}

function wireCard(card, it) {
  /* Gesture zones: double-tap star + long-press not-interested live ONLY on */
  const media = card.querySelector(".media");
  let lastTap = 0;
  let clickTimer = null;
  let pressTimer = null, pressId = null, pressX = 0, pressY = 0; /* v189 single-pointer */
  media.addEventListener("pointerdown", (e) => {
    if (pressId !== null) return;
    pressId = e.pointerId; pressX = e.clientX; pressY = e.clientY;
    media.classList.add("pressing"); /* v313 press feedback at once */
    pressTimer = setTimeout(() => { pressId = null;
      media.classList.remove("pressing");
      media.dataset.longPressedAt = String(Date.now()); /* v197 swallow release click */
      haptic(10);
      openCardMenu(it, card); }, 650);
  });
  const cancelPress = (e) => {
    if (e && pressId !== null && e.pointerId !== pressId) return;
    clearTimeout(pressTimer); pressId = null;
    media.classList.remove("pressing");
  };
  media.addEventListener("pointerup", cancelPress);
  /* v197 1px jitter must not cancel: only real movement (>10px) does */
  media.addEventListener("pointermove", (e) => {
    if (pressId === null || e.pointerId !== pressId) return;
    if (Math.hypot(e.clientX - pressX, e.clientY - pressY) > 10) cancelPress(e);
  });
  media.addEventListener("pointercancel", cancelPress);
  media.addEventListener("contextmenu", (e) => e.preventDefault());
  media.addEventListener("dblclick", (e) => e.preventDefault());
  media.addEventListener("click", (e) => {
    e.preventDefault();
    if (Date.now() - Number(media.dataset.swipedAt || 0) < 260) return; // was a carousel swipe
    if (Date.now() - Number(media.dataset.longPressedAt || 0) < 500) return; /* v197 long-press release */
    const now = Date.now();
    if (now - lastTap < 320) {
      clearTimeout(clickTimer);
      lastTap = 0;
      const rect = card.getBoundingClientRect();
      const bx = e.clientX - rect.left, by = e.clientY - rect.top;
      /* v203 burst AFTER server confirms (was: burst, then maybe
         login sheet / failure toast — celebrating nothing) */
      if (isGitcode(it)) openGitcodeOriginal(it); /* v304 no GitHub star */
      else if (starState(it.full_name) !== true)
        toggleStar(it, card, { ensure: true, burstAt: { x: bx, y: by } });
      return;
    }
    lastTap = now;
    /* v185: single-tap timer must not hijack a view the user already
       left (swiped on / navigated) within the 330ms window. */
    const viewAtTap = currentView, modeAtTap = feedMode;
    clickTimer = setTimeout(() => {
      if (!card.isConnected || currentView !== viewAtTap || feedMode !== modeAtTap) return;
      if (settledItem()?.full_name !== it.full_name) return;
      openDetail(it);
    }, 330);
  });
  wireAuthorRow(card);
  if (!wirePretranslated(card.querySelector(".hook"), shortHook(it), poolZh(it, "hook_zh")))
    wireTranslate(card.querySelector(".hook"), shortHook(it), null, 3);
  if (!wirePretranslated(card.querySelector(".card-summary"),
        (() => { const c = summarySources(it).find((x) => x && textLang(String(x)) !== "zh"); return c ? cleanSummary(c).slice(0, 420) : cardSummary(it); })(),
        poolZh(it, "summary_zh") && textLang(cardSummary(it)) === "zh" ? cardSummary(it) : ""))
    wireTranslate(card.querySelector(".card-summary"), cardSummary(it), null, 3);
  /* v304 GitCode rail counts are the source's; taps open the
     original instead of firing GitHub star/fork on a namesake */
  card.querySelector(".act-star").addEventListener("click", () =>
    isGitcode(it) ? openGitcodeOriginal(it) : toggleStar(it, card));
  card.querySelector(".act-share").addEventListener("click", (e) => { fxTap(e.currentTarget);
    if (isGitcode(it)) shareOrCopy({ title: it.full_name, url: safeHref(it.url) });
    else shareRepo(it); });
  card.querySelector(".act-comment")?.addEventListener("click", (e) => { fxTap(e.currentTarget); openComments(it); });
  card.querySelector(".act-fork").addEventListener("click", () =>
    isGitcode(it) ? openGitcodeOriginal(it) : openForkSheet(it));
  const infoEl = card.querySelector(".card-info");
  let selAtDown = "";
  infoEl?.addEventListener("pointerdown", () => { selAtDown = String(getSelection() || ""); });
  infoEl?.addEventListener("click", (e) => {
    if (performance.now() - (window.__chanSwipedAt || 0) < 350) return; /* v205 swipe != tap */
    if (e.target.closest("[data-author], .topic-chip, a, button")) return;
    const sel = String(getSelection() || "");
    /* v54: only a selection made during THIS press (long-press to */
    if (sel.length > 0 && sel !== selAtDown) return;
    if (sel.length > 0) getSelection()?.removeAllRanges();
    openDetail(it);
  });
  card.querySelectorAll(".topic-chip").forEach((chip) =>
    chip.addEventListener("click", (e) => { e.stopPropagation(); openTopicFeed(chip.dataset.topic); }));
}

/* top bar ---------- */
function moveChipIndicator(nav, animate = true) {
  const active = nav.querySelector(".chip.active");
  const ind = nav.querySelector(".chip-indicator");
  if (!active || !ind) return;
  const w = active.offsetWidth;
  if (!w) { nav.classList.remove("indicator-ready"); return; }
  if (!animate) ind.style.transition = "none";
  if (isDesktop()) {
    ind.style.width = w + "px";
    ind.style.height = active.offsetHeight + "px";
    ind.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
  } else {
    /* underline: text width, 3px, sits under the label */
    ind.style.width = Math.max(16, w - 8) + "px";
    ind.style.height = "3px";
    ind.style.transform = `translate(${active.offsetLeft + 4}px, ${active.offsetTop + active.offsetHeight - 8}px)`; /* v232 underline 5px clear of strip bottom, never clipped */
  }
  nav.classList.add("indicator-ready");
  if (!animate) requestAnimationFrame(() => { ind.style.transition = ""; });
}
/* v427 (#97) news category filter: one row under the channel
   strip, only on the news channel. Choice is local-only and
   remembered; welfare has no admitted source yet, so it is not
   offered as a dead filter. */
const NEWS_CAT_IDS = ["all", "tech", "opensource", "product", "community"];
let newsCatFilter = NEWS_CAT_IDS.includes(store.get("newsCatFilter", "all"))
  ? store.get("newsCatFilter", "all") : "all";
function renderNewsCats() {
  const nav = $("#newsCats");
  if (!nav) return;
  const show = channel === "news" && currentView === "home" && feedMode === "home";
  nav.hidden = !show;
  document.body.classList.toggle("news-cats-on", show);
  if (!show) return;
  const label = (id) => id === "all" ? T.newsAll
    : (NEWS_CAT[id] || NEWS_CAT.tech)[LANG === "zh" ? 0 : 1];
  nav.setAttribute("aria-label", LANG === "zh" ? "资讯分类" : "News categories");
  nav.innerHTML = NEWS_CAT_IDS.map((id) =>
    `<button class="news-cat-chip${id === newsCatFilter ? " active" : ""}" data-news-cat="${id}" aria-pressed="${id === newsCatFilter}">${esc(label(id))}</button>`).join("");
  nav.querySelectorAll("[data-news-cat]").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (chip.dataset.newsCat === newsCatFilter) return;
      newsCatFilter = chip.dataset.newsCat;
      store.set("newsCatFilter", newsCatFilter);
      renderNewsCats();
      if (channel === "news") loadFeed(true);
    });
  });
}
function renderChannels() {
  renderNewsCats(); /* v427 #97 filter row follows channel + language */
  const nav = $("#channels");
  /* v197 discover channels get a temp active chip so the topbar always
     says where you are (was: no active chip, no indicator, no label) */
  const vis = visibleChannels(); const ids = vis.includes(channel) ? vis : [...vis, channel]; /* v231 custom partitions */
  nav.innerHTML = `<span class="chip-indicator" aria-hidden="true"></span>` +
    ids.map((id) =>
    `<button class="chip${id === channel ? " active" : ""}" data-channel="${id}" aria-pressed="${id === channel}">${esc(T.channels[id] || id)}</button>`).join("");
  fitChannels();
  moveChipIndicator(nav, false);
  requestAnimationFrame(() => { fitChannels(); moveChipIndicator(nav, false); });
  document.fonts?.ready.then(() => moveChipIndicator(nav, false));
  if (!nav.dataset.indicatorWatch) {
    nav.dataset.indicatorWatch = "1";
    nav.addEventListener("keydown", e => {
      if (!e.target.matches(".chip") || !["ArrowLeft","ArrowRight","Home","End"].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      const items = Array.from(nav.querySelectorAll(".chip"));
      const i = items.indexOf(e.target);
      const next = items[e.key==="Home"?0:e.key==="End"?items.length-1:i+(e.key==="ArrowRight"?1:-1)];
      if (!next || next===e.target) return;
      next.click();
      next.focus({preventScroll:true});
    });
    const refit = () => { fitChannels(); moveChipIndicator(nav, false); };
    if (typeof ResizeObserver === "function") new ResizeObserver(refit).observe(nav);
    document.fonts?.addEventListener("loadingdone",refit);
    let indRaf = 0;
    nav.addEventListener("scroll", () => {
      updateChannelFade(nav);
      /* F3: paint() scrolls the strip itself mid-swipe; this
         listener used to reset the underline to the current chip
         in the same gesture, so it stopped following the finger. */
      if (document.body.classList.contains("pager-active")) return;
      if (indRaf) return;
      indRaf = requestAnimationFrame(() => {
        indRaf = 0;
        if (!document.body.classList.contains("pager-active")) moveChipIndicator(nav, false);
      });
    }, { passive: true });
    addEventListener("resize", () => moveChipIndicator(nav, false));
    addEventListener("orientationchange", () =>
      setTimeout(() => moveChipIndicator(nav, false), 120));
  }
  requestAnimationFrame(fitChannels);
  document.fonts?.ready.then(fitChannels);
  nav.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", (e) => {
      // Suppress only the compatibility click after a real drag.
      if (e.detail && window.__chanSwipedAt != null &&
          performance.now() - window.__chanSwipedAt < 350) return;
      /* v424 #94 chip tap rides the same pager transition as a
         swipe (preview + settle + finalizeCommit); the pager
         declines same-channel/desktop/reduced-motion/non-home
         and those keep the instant path below. */
      if (window.__selectChannelAnimated?.(chip.dataset.channel)) return;
      selectFeedChannel(nav, chip, false);
    });
  });
}
function selectFeedChannel(nav, chip, fromSwipe) {
  if (chip.dataset.channel === channel && feedMode === "home" && currentView === "home") {
    /* v302 Douyin calibre: tap the active channel = refresh.
       Silent arrivals drain to the head, receipt after render. */
    freshSeed();
    showRefreshLoader();
    Promise.resolve(loadFeed(true, { keep: true, refreshReceipt: "always" }))
      .then((ok) => { if (!ok) toast(T.refreshFail); })
      .catch(() => toast(T.refreshFail)).finally(hideRefreshLoader);
    return;
  }
  /* v394 pointer switch: snapshot the channel being left into
     its own queue, keep the seed, restore the target channel
     at its own position instead of rebuilding it from zero. */
  hideRefreshNotice();
  if (feedMode === "home") snapshotChannel(channel);
  channel = chip.dataset.channel;
  channelQueues.switchTo(channel);
  feedMode = "home";
  renderNewsCats(); /* v427 #97 */
  topicGen++; /* v190 channel switch is navigation: late topic must not hijack */
  bumpAuthIntent(); /* v183 */
  showView("home");
  pushRoute("/");
  nav.querySelectorAll(".chip").forEach((c) => {
    const on = c.dataset.channel === channel;
    c.classList.toggle("active", on);
    c.setAttribute("aria-pressed", String(on)); /* v183 */
  });
  fitChannels();
  moveChipIndicator(nav, !fromSwipe);
  loadFeed(true, { restore: true, refreshReceipt: "newOnly" }); /* v302+v394 */
}
/* v308 whole-page pager (维护者真机: 手势体系有但画面没跟上, 只有
   部分元素在动): the WHOLE page follows the finger as one sheet —
   topbar (brand/channels/search/avatar) + feed translate together,
   and the neighbour is a real full page (cloned topbar with its
   channel active + its actual first card), never a name/hook plate.
   Commit keeps that page on screen until the real first card (the
   same item, forced to the head) renders — no skeleton flash, no
   residue. Geometry is cached at grab; paint writes transforms
   only, zero layout reads per frame. */
(function wireChannelSwipe() {
  /* v387 pager rewrite (真机: 横滑卡死/标签抽搐/硬切):
     Pointer Events unified with sheet/carousel/scrub through
     GestureArbiter; 1:1 follow after an 8px lock (slop consumed
     once, no catch-up debt); paint is synchronous in the move
     handler (no rAF lag) and writes transforms only; neighbour
     pages are prebuilt at idle, never constructed mid-gesture;
     underline, label emphasis and strip scroll interpolate in
     the same paint; settle is apple-motion snappy inheriting
     release velocity and is grab-interruptible with its
     velocity carried into the new drag. */
  let sx = 0, sy = 0, lockX = 0, baseOffset = 0, offset = 0,
      tracking = false, horizontal = false, chanId = null,
      preview = null, previewFor = null, previewItem = null,
      settleAnim = 0, settleVel = 0, geo = null, samples = [],
      committing = false, commitGen = 0, settling = false, settleSince = 0,
      begun = false, mediaOrigin = false, /* v391 gesture partition */
      previewTarget = null, previewDir = 0, /* v424 #94 chip-tap target */
      pendingCommit = null; /* v398 #94 decided switch, animation pending */
  const W = () => innerWidth;
  const neighbour = (dir) => {
    const vis = visibleChannels(), idx = vis.indexOf(channel);
    return idx < 0 ? null : (vis[idx + dir] || null);
  };
  const headCache = new Map();
  const headItemFor = (next) => {
    /* v434 the v433 keep-alive cache IS the preview source: any
       channel with handed items (visited or idle-prewarmed, pool /
       news / following / gitcode alike) previews the exact card it
       will land on. Before, only a visited anchor counted and
       following/gitcode always previewed a skeleton. */
    const st = channelQueues.peek(next);
    if (st?.cursor > 0) {
      const handed = st.items.slice(0, st.cursor)
        .filter((it) => it?.full_name && !feedExcluded(it) &&
          (next !== "news" || newsCatFilter === "all" ||
           it.category === newsCatFilter));
      const anchorItem = handed.find((it) => it.full_name === st.anchor)
        || handed[Math.max(0, Math.min(handed.length - 1,
             st.scrollIndex || 0))] || handed[0];
      if (anchorItem) return anchorItem;
    }
    if (next === "news") return (newsCache || []).find((it) =>
      !feedExcluded(it) &&
      (newsCatFilter === "all" || it.category === newsCatFilter)) || null;
    if (["following", "gitcode"].includes(next) || !feedPool) return null;
    const key = next + ":" + sessionSeed + ":" + feedPool.generated_at;
    if (!headCache.has(key)) {
      if (headCache.size > 24) headCache.clear();
      headCache.set(key,
        scoreLocalItems(localItemsFor(next), next, sessionSeed)
          .scored[0]?.it || null);
    }
    return headCache.get(key);
  };
  /* prebuilt neighbour pages: construction (cardHTML, image
     decode kickoff) happens at idle, gesture only appends. */
  const previewCache = new Map();
  const buildPreview = (next, shellOnly = false) => {
    const item = shellOnly ? null : headItemFor(next);
    const el = document.createElement("div");
    el.className = "chan-preview";
    el.setAttribute("aria-hidden", "true");
    el.inert = true;
    const feed = document.createElement("div");
    feed.className = "chan-preview-feed";
    if (item) {
      const card = document.createElement("section");
      card.className = "card " + densityClass(item)
        + ((item.kind === "news" ? !item.image
          : item.kind !== "news" && !mediaListOf(item).length) ? " cover-typo" : "");
      card.dataset.full = item.full_name;
      card.style.setProperty("--lang",
        LANG_COLORS[item.language] || "#8a8a8a");
      card.innerHTML = item.kind === "news"
        ? newsCardHTML(item) : cardHTML(item);
      feed.appendChild(card);
    } else if (next === "following" && typeof auth !== "undefined" && auth.state === "ready" && !auth.user) {
      /* v434 landing state is the sign-in empty state; previewing
         a skeleton promised content that never arrives. */
      feed.innerHTML = emptyState(ICONS.people, T.followingLogin);
    } else {
      feed.innerHTML = `<section class="card skeleton load-b-card">`
        + `<div class="load-b load-b-inline">`
        + `<span class="load-b-brand">gitgit</span>`
        + `<span class="load-b-hint">${esc(next === "news" ? T.loadingNews : next === "following" ? T.loadingFollowing : T.loading)}</span>`
        + `<span class="load-b-arc"></span></div></section>`;
    }
    el.appendChild(feed);
    return { el, item, key: previewKey(next) };
  };
  const previewKey = (next) => {
    /* v434 every dimension that decides the preview card is in
       the key: category, identity, exclusion-set size, head. */
    const st = channelQueues.peek(next);
    const head = st?.anchor ||
      st?.items?.[Math.max(0, st?.scrollIndex || 0)]?.full_name || "";
    return [next, sessionSeed, feedPool?.generated_at || "", head,
      next === "news" && typeof newsCatFilter !== "undefined"
        ? newsCatFilter : "",
      typeof auth !== "undefined" ? auth.state : "",
      typeof auth !== "undefined" ? auth.user?.login || "" : "",
      typeof notInterested !== "undefined" ? notInterested.size : 0,
      typeof blockedAuthors !== "undefined" ? blockedAuthors.size : 0,
      typeof auth !== "undefined" ? auth.starred?.size || 0 : 0].join(":");
  };
  const prewarmDirs = (dirs) => {
    if (tracking || settling || committing || document.hidden || feedMode !== "home") return;
    for (const dir of dirs) {
      const next = neighbour(dir);
      if (!next) continue;
      const hit = previewCache.get(next);
      if (!hit || hit.key !== previewKey(next))
        previewCache.set(next, buildPreview(next));
    }
    const keep = new Set([-2, -1, 1, 2].map(neighbour).filter(Boolean));
    for (const k of [...previewCache.keys()])
      if (!keep.has(k)) previewCache.delete(k);
  };
  let prewarmQueued = false;
  const schedulePrewarm = () => {
    /* v434 immediate neighbours next frame (before the next
       swipe, ~300ms after landing); second neighbours in idle
       time so the landing frame never builds four cards. */
    if (prewarmQueued) return;
    prewarmQueued = true;
    requestAnimationFrame(() => {
      prewarmQueued = false;
      prewarmDirs([-1, 1]);
      const idle = () => prewarmDirs([-2, 2]);
      if (window.requestIdleCallback)
        requestIdleCallback(idle, { timeout: 600 });
      else setTimeout(idle, 120);
    });
  };
  window.__previewPrewarm = schedulePrewarm;
  const dropPreview = () => { preview?.remove(); preview = null;
    previewFor = null; previewItem = null; };
  const ensurePreview = (dir, explicit = null) => {
    const next = explicit || neighbour(dir);
    if (!next) { dropPreview(); return null; }
    if (previewFor === next && preview) return preview;
    dropPreview();
    let hit = previewCache.get(next);
    /* v434 cache miss mid-drag builds the REAL page once (first
       paint of the gesture, never per frame): the v398 shell-only
       rule made every fast swipe — and every far channel like
       Rust, whose preview idle-prewarm had not reached — slide a
       skeleton for the whole settle. Head lookup is a queue read
       (v433 cache) or one scored head; cardHTML runs once. Only a
       channel with genuinely nothing to show keeps the shell. */
    if (!hit || hit.key !== previewKey(next)) {
      hit = buildPreview(next, false);
      previewCache.set(next, hit);
    }
    preview = hit.el; previewFor = next; previewItem = hit.item;
    document.body.appendChild(preview);
    return preview;
  };
  const cacheGeo = (targetId = null) => {
    const nav = $("#channels");
    const ind = nav?.querySelector(".chip-indicator");
    const cur = nav?.querySelector(".chip.active");
    if (!nav || !ind || !cur || isDesktop()) { geo = null; return; }
    const chips = Array.from(nav.querySelectorAll(".chip"));
    const curIdx = chips.indexOf(cur);
    const box = (id) => {
      const c = id && nav.querySelector(`.chip[data-channel="${id}"]`);
      if (!c) return null;
      /* v456 symmetric edge peek: a target to the right of the
         active chip keeps 60px of the following chip in view on
         the right; a target to the left keeps the same 60px of
         the previous chip on the left. The old fixed 6px left
         margin only auto-revealed to the right, so tapping or
         swiping left never hinted at another chip off-screen. */
      const i = chips.indexOf(c);
      const leftPeek = i < curIdx ? 60 : 6;
      const rightPeek = i > curIdx ? 60 : 6;
      const lo = c.offsetLeft - leftPeek;
      const hi = c.offsetLeft + c.offsetWidth + rightPeek - nav.clientWidth;
      const scroll = nav.scrollLeft > lo ? Math.max(0, lo)
        : nav.scrollLeft < hi ? Math.max(0, hi) : nav.scrollLeft;
      return { el: c, x: c.offsetLeft + 4,
        w: Math.max(16, c.offsetWidth - 8),
        y: cur.offsetTop + cur.offsetHeight - 8, scroll };
    };
    geo = { nav, ind, cur: box(channel), prev: box(neighbour(-1)),
      next: box(neighbour(1)), target: box(targetId),
      scrollFrom: nav.scrollLeft };
    if (geo.cur) {
      ind.style.transition = "none";
      ind.style.width = geo.cur.w + "px";
      ind.style.transformOrigin = "0 50%";
    }
  };
  const paint = (off) => {
    offset = off;
    /* v390 one progress drives page, preview, underline, label
       emphasis and strip scroll — same value, same frame, no
       second clock to drift against (#120: no ambient blend) */
    const progress = Math.max(-1, Math.min(1, off / W()));
    /* v391 whole sheet moves as one: feed-only transform left
       the topbar behind while the preview topbar slid in —
       two misaligned topbars (滑动错位/重影). */
    const sheet = `translate3d(${off}px,0,0)`;
    feedEl.style.transform = sheet;
    const tb = $("#topbar");
    if (tb) tb.style.transform = sheet;
    const nc = $("#newsCats"); /* v427 #97 row rides the sheet */
    if (nc && !nc.hidden) nc.style.transform = sheet;
    /* v424 #94 chip tap: direction is the tapped target's side,
       not the offset sign (offset starts at 0, sign would lie). */
    const dir = previewTarget ? previewDir : (off < 0 ? 1 : -1);
    if (Math.abs(off) <= 2 && !previewTarget) {
      dropPreview();
    }
    const pv = (Math.abs(off) > 2 || previewTarget)
      ? ensurePreview(dir, previewTarget) : null;
    if (pv) pv.style.transform =
      `translate3d(${off + dir * W()}px,0,0)`;
    if (geo?.cur) {
      const nxt = (previewTarget && geo.target) ? geo.target
        : (dir > 0 ? geo.next : geo.prev);
      const k = Math.abs(progress);
      if (nxt) {
        geo.ind.style.transform =
          `translate(${geo.cur.x + (nxt.x - geo.cur.x) * k}px,${geo.cur.y}px)`
          + ` scaleX(${(geo.cur.w + (nxt.w - geo.cur.w) * k) / geo.cur.w})`;
        geo.cur.el.style.opacity = String(1 - 0.45 * k);
        nxt.el.style.opacity = String(0.55 + 0.45 * k);
        for (const other of [geo.prev, geo.next, geo.target])
          if (other && other !== nxt) other.el.style.opacity = "";
        if (Math.abs(nxt.scroll - geo.scrollFrom) > 0.5)
          geo.nav.scrollLeft =
            geo.scrollFrom + (nxt.scroll - geo.scrollFrom) * k;
      } else {
        geo.cur.el.style.opacity = "";
      }
    }
  };
  const settle = (target, velocity, done) => {
    if (MotionState.owner === "channel")
      MotionState.phase = "settling";
    const gen = ++settleAnim;
    /* settling counts as active for the watchdog/sweep: tracking
       is already false in this window, and a 1500ms tick landing
       here used to cleanup() mid-settle, silently swallowing a
       past-threshold channel commit (QAQ watchdog_tick_during_settle). */
    settling = true; settleSince = performance.now();
    const finish = () => { settling = false; done?.(); };
    if (reducedMotion) { settleVel = 0; paint(target); finish(); return; }
    const step = springStepper("snappy", offset, target,
      Math.max(-3000, Math.min(3000, velocity)));
    let last = performance.now(); const t0 = last;
    const frame = (now) => {
      if (gen !== settleAnim) return;
      const dt = Math.min(0.032, (now - last) / 1000); last = now;
      const { x, v } = step(dt);
      settleVel = v;
      paint(x);
      if ((Math.abs(x - target) > 0.5 || Math.abs(v) > 8) &&
          now - t0 < 900) requestAnimationFrame(frame);
      else { settleVel = 0; paint(target); finish(); }
    };
    requestAnimationFrame(frame);
  };
  const cleanup = (keepPreview = false) => {
    /* v398 #94 invariant: pendingCommit is flushed synchronously by
       pointerdown/__cancelChannelPager/watchdog/sweep before cleanup;
       clearing here is the last resort so a decided switch can never
       fire deferred on a later unrelated touch. */
    if (!keepPreview) pendingCommit = null;
    previewTarget = null; previewDir = 0; /* v424 #94 */
    settleAnim++; settleVel = 0; settling = false; begun = false;
    /* Cancel/settle-back ends the machine; commit (keepPreview)
       keeps it in loading until the real first card renders. */
    if (!keepPreview && MotionState.owner === "channel")
      MotionState.finish(false);
    if (!keepPreview) dropPreview();
    document.body.classList.remove("pager-active");
    feedEl.classList.remove("pager-active");
    feedEl.style.transform = ""; feedEl.style.transition = "";
    for (const el of [$("#topbar"), $("#newsCats")])
      if (el) { el.style.transform = ""; el.style.transition = "";
        el.classList.remove("pager-active"); }
    offset = 0;
    const nav = $("#channels");
    if (nav) {
      nav.querySelectorAll(".chip").forEach((c) => c.style.opacity = "");
      const ind = nav.querySelector(".chip-indicator");
      if (ind) { ind.style.transition = ""; ind.style.width = ""; }
      /* commit: underline already rests on the target chip; the
         chip click animates from there. Resetting to the old
         channel here was the label twitch on landing. */
      if (!keepPreview) { fitChannels(); moveChipIndicator(nav, false); }
    }
    geo = null;
    schedulePrewarm();
  };
  /* v398 #94 one drag-position function for lock, move and the
     final pointerup sample, so a fast flick that delivers a
     single coalesced move (or none) still lands at the finger's
     real end position instead of offset 0. */
  const applyDrag = (clientX) => {
    let dx = baseOffset + (clientX - lockX);
    const dir = dx < 0 ? 1 : -1;
    if (!neighbour(dir)) {
      const a = Math.abs(dx), cap = W() * 0.25;
      dx = Math.sign(dx) * cap * (1 - Math.exp(-a / cap));
    } else dx = Math.max(-W(), Math.min(W(), dx));
    paint(dx);
  };
  const finalizeCommit = (next, dir) => {
      const pv = preview, item = previewItem;
      committing = true;
      MotionState.phase = "loading";
      MotionState.progress = -dir;
      window.__pagerLoading = true;
      feedEl.classList.remove("feed-enter");
      if (pv) { pv.classList.add("chan-preview-committed");
        pv.style.transform = "translate3d(0,0,0)"; }
      window.__pagerHeadItem = item || null;
      if (currentView !== "home") showView("home");
      cleanup(true);
      const nav = $("#channels");
      const chip = nav?.querySelector(`.chip[data-channel="${next}"]`);
      if (!chip) {
        committing = false; window.__pagerLoading = false;
        window.__pagerHeadItem = null;
        MotionState.finish(false); dropPreview(); return;
      }
      selectFeedChannel(nav, chip, true);
      previewCache.delete(next);
      const gen = ++commitGen;
      if (!pv) { committing = false; window.__pagerLoading = false;
        MotionState.finish(true); schedulePrewarm(); return; }
      const drop = () => {
        if (gen !== commitGen) return;
        committing = false; window.__pagerLoading = false;
        MotionState.finish(true);
        pv.remove();
        pv.classList.remove("chan-preview-committed");
        if (preview === pv) { preview = null; previewFor = null;
          previewItem = null; }
        schedulePrewarm(); };
      const rendered = () => feedEl.querySelector(
        ".card[data-full], .empty-state, .feed-error, .login-prompt");
      if (rendered()) { drop(); return; }
      const mo = new MutationObserver(() => {
        if (rendered()) { mo.disconnect(); drop(); }
      });
      mo.observe(feedEl, { childList: true, subtree: true });
      const t0 = Date.now();
      const poll = () => {
        if (gen !== commitGen) { mo.disconnect(); return; }
        if (rendered() || (!loadingFeed && Date.now() - t0 > 600)
            || Date.now() - t0 > 20000) { mo.disconnect(); drop(); return; }
        setTimeout(poll, 200);
      };
      setTimeout(poll, 200);
  };
  /* v398 #94 a past-threshold switch is already decided: any path that
     interrupts the settle animation (new touch, sheet open, watchdog,
     blur/resize/tab click) lands it synchronously instead of leaving
     it to fire on the next unrelated touch. */
  const flushPendingCommit = () => {
    if (!pendingCommit) return false;
    const p = pendingCommit; pendingCommit = null;
    settleAnim++; settling = false; paint(-p.dir * W());
    finalizeCommit(p.next, p.dir);
    return true;
  };
  /* v424 #94 chip tap = same navigation as a swipe, minus the
     finger: the target channel's real page slides in on the
     snappy spring, underline/labels/strip interpolate in the
     same paint, and pendingCommit makes it interruptible
     exactly like a decided swipe (new touch or another tap
     lands it synchronously, never swallows the next input).
     Declines (returns false) where the pager does not own the
     surface: same channel (tap = refresh), desktop layout,
     reduced motion, non-home view, open sheet, mid-drag. */
  const selectAnimated = (next) => {
    if (!next || next === channel || tracking) return false;
    if (feedMode !== "home" || currentView !== "home") return false;
    if (sheetOpen || sheetState !== "closed") return false;
    if (isDesktop() || reducedMotion) return false;
    if (GestureArbiter.owner && GestureArbiter.owner !== "ptr")
      return false;
    /* a switch already decided (swipe or earlier tap) lands
       first; tapping its target again is then a no-op here,
       tapping elsewhere retargets from the landed channel. */
    flushPendingCommit();
    if (next === channel) return true;
    const vis = visibleChannels();
    const from = vis.indexOf(channel), to = vis.indexOf(next);
    if (from < 0 || to < 0) return false;
    const dir = to > from ? 1 : -1;
    if (committing) { /* tap during commit-load, as pointerdown */
      committing = false; commitGen++;
      window.__pagerLoading = false; dropPreview();
      if (MotionState.owner === "channel" &&
          MotionState.phase === "loading") MotionState.finish(true);
    }
    settleAnim++; settling = false; /* cancel any settle-back */
    previewTarget = next; previewDir = dir;
    begun = true;
    MotionState.begin("channel");
    document.body.classList.add("pager-active");
    feedEl.classList.add("pager-active");
    $("#topbar")?.classList.add("pager-active");
    feedEl.style.transition = "none";
    cacheGeo(next);
    paint(offset); /* target page mounted at its side, frame one */
    pendingCommit = { next, dir };
    settle(-dir * W(), -dir * 700, () => {
      if (!pendingCommit || pendingCommit.next !== next) return;
      pendingCommit = null;
      finalizeCommit(next, dir);
    });
    return true;
  };
  window.__selectChannelAnimated = selectAnimated;
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || e.isPrimary === false || tracking) return;
    if (feedMode !== "home" || currentView !== "home") return;
    if (sheetOpen || sheetState !== "closed") return;
    const x = e.clientX, edge = x < 28 || x > innerWidth - 28;
    /* Gesture partition by actual capability: a multi-slide
       carousel switches images; everywhere else — tab strip,
       single image, news cover, card text — a horizontal swipe
       switches channel. Direction lock never transfers, so the
       pager does not track a multi-slide-origin touch. A
       mid-settle grab still belongs to the pager. */
    const inTabs = !!e.target.closest("#channels");
    /* Only an actually switchable multi-slide carousel owns the
       horizontal swipe. A single project image and a news cover
       (.media.news-media, no carousel track) belong to the channel
       pager — excluding every .media made those areas a dead zone
       where no swipe could leave AI/News (maintainer iOS report). */
    const mediaEl = inTabs ? null : e.target.closest(".media");
    mediaOrigin = !!mediaEl &&
      mediaEl.querySelectorAll(".carousel > .slide").length > 1;
    /* v398 #98 mid-settle/commit grab belongs to the pager no
       matter what slid under the finger: a fast reverse swipe
       starts on the outgoing page's rail buttons (or its media)
       while the sheet is still moving, and the idle exclusions
       below returned before flushPendingCommit, swallowing the
       whole gesture (QAQ: ai next -> 40/80ms prev lost 6/6).
       Idle taps on rail/buttons/carousel keep their exclusion.
       pagerBusy is decided before the main pointerdown guard so
       a busy pager also bypasses feedEl.contains (the touch can
       land on body/preview mid-settle), while the edge exclusion
       and the settling-at-rest guard from main stay in force. */
    const pagerBusy = !!(pendingCommit || settling || committing);
    if (pagerBusy) mediaOrigin = false; /* carousel already declines while channel owns motion */
    if (mediaOrigin || (settling && Math.abs(offset) <= 2)) return;
    if (!inTabs && (edge || (!pagerBusy && !feedEl.contains(e.target)))) return;
    if (!pagerBusy && !edge && !inTabs && e.target.closest(".topic-row, .rail-actions, button, a, input, textarea, select, #sheet, [data-no-swipe]")) return;
    if (GestureArbiter.owner && GestureArbiter.owner !== "ptr") return;
    /* v398 #94 a switch already decided at pointerup is final:
       grabbing mid-settle completes it instantly (logical channel
       moves now) instead of cancelling the animation and letting
       the next drag compute its neighbour from the old channel,
       which swallowed fast consecutive swipes. */
    flushPendingCommit();
    settleAnim++; settling = false; /* grab mid-settle: offset+velocity carry over */
    /* v390 loading never steals the gesture: grabbing during a
       commit-load drops the held preview and starts a fresh drag
       from the channel already switched to. News (or any
       channel) still loading swipes exactly the same way. */
    if (committing) { committing = false; commitGen++;
      window.__pagerLoading = false; dropPreview();
      /* FAIL-1: grabbing mid commit-load orphaned the machine in
         phase=loading (drop() exits on gen mismatch, a tap or
         vertical scroll never begins, watchdog needs offset).
         The channel already committed, so finish as commit:
         carousel/deferred loads
         resume; a following horizontal lock re-begins cleanly. */
      if (MotionState.owner === "channel" &&
          MotionState.phase === "loading") MotionState.finish(true); }
    chanId = e.pointerId;
    sx = x; sy = e.clientY; lockX = x; baseOffset = offset;
    samples = [{ x, t: performance.now() }];
    tracking = true; horizontal = Math.abs(offset) > 2;
    begun = false;
    if (horizontal) cacheGeo();
    /* v391 tentative until horizontal lock: beginning the
       motion machine on every touch froze carousel advance
       and deferred loads even for image swipes and vertical
       scrolls. Only a won lock (or a mid-settle grab) begins. */
    if (horizontal) {
      if (!GestureArbiter.steal("channel", chanId)) { tracking = false; return; }
      begun = true;
      MotionState.begin("channel");
      MotionState.progress = Math.max(-1, Math.min(1, offset / W()));
      document.body.classList.add("pager-active");
      feedEl.classList.add("pager-active");
      $("#topbar")?.classList.add("pager-active");
      feedEl.style.transition = "none";
    }
  }, { passive: true });
  document.addEventListener("pointermove", (e) => {
    if (!tracking || e.pointerId !== chanId) return;
    const batch = e.getCoalescedEvents?.();
    const evs = batch?.length ? batch : [e];
    for (const ev of evs)
      samples.push({ x: ev.clientX, t: ev.timeStamp || performance.now() });
    while (samples.length > 2 &&
        samples.at(-1).t - samples[0].t > 100) samples.shift();
    const mx = e.clientX - sx, my = e.clientY - sy;
    if (!horizontal) {
      /* v391 partition: carousel claimed this touch first
         (its handler runs before document) — channel yields
         silently, no cleanup, no load flush */
      if (GestureArbiter.owner && GestureArbiter.owner !== "ptr" &&
          GestureArbiter.owner !== "channel") { tracking = false; return; }
      const lock = GestureArbiter.lock(mx, my);
      if (lock === "y") {
        tracking = false; if (begun) cleanup(); return;
      }
      if (lock === "x" && Math.abs(mx) > 8) {
        if (!GestureArbiter.steal("channel", chanId)) {
          tracking = false; if (begun) cleanup(); return;
        }
        horizontal = true; lockX = sx; baseOffset = offset; /* v398 #94 keep pre-lock displacement */
        cacheGeo();
        if (!begun) {
          begun = true;
          MotionState.begin("channel");
          document.body.classList.add("pager-active");
          feedEl.classList.add("pager-active");
          feedEl.style.transition = "none";
        }
        applyDrag(e.clientX);
      }
      return;
    }
    e.preventDefault();
    /* 1:1: page offset moves exactly with the finger from start */
    applyDrag(e.clientX);
  }, { passive: false });
  const end = (cancelled, e) => {
    if (!tracking || (e && e.pointerId !== chanId)) return;
    /* v398 #94 pointerup is a real sample: fast flicks may deliver
       zero/one moves, so decide from the finger's end position and
       velocity, not from wherever the last move happened to land. */
    if (!cancelled && e && !mediaOrigin) {
      samples.push({ x: e.clientX, t: e.timeStamp || performance.now() });
      const mx = e.clientX - sx, my = e.clientY - sy;
      if (!horizontal && Math.abs(mx) > 24 &&
          Math.abs(mx) > Math.abs(my) * 1.5 &&
          !(GestureArbiter.owner && GestureArbiter.owner !== "ptr" &&
            GestureArbiter.owner !== "channel") &&
          GestureArbiter.steal("channel", chanId)) {
        horizontal = true; lockX = sx; baseOffset = offset; cacheGeo();
        if (!begun) { begun = true; MotionState.begin("channel");
          document.body.classList.add("pager-active");
          feedEl.classList.add("pager-active");
          feedEl.style.transition = "none"; }
      }
      if (horizontal) applyDrag(e.clientX);
    }
    tracking = false;
    GestureArbiter.release("channel", chanId); chanId = null;
    if (horizontal) window.__chanSwipedAt = performance.now();
    if (cancelled || !horizontal) {
      if (begun) settle(0, 0, cleanup); /* tentative touch: silent */
      /* FAIL-1 belt: a tentative tap/vertical scroll that grabbed
         a commit-load must not leave phase=loading behind. */
      else if (MotionState.owner === "channel" &&
          MotionState.phase === "loading") MotionState.finish(true);
      return;
    }
    const vel = GestureArbiter.velocityX(samples);
    const dir = offset < 0 ? 1 : -1;
    const next = neighbour(dir);
    const projected = offset + vel * 0.16;
    const commit = next && Math.abs(offset) > 2 && (projected * -dir > W() / 4 ||
      (Math.abs(vel) > 350 && Math.sign(vel) === Math.sign(offset) &&
       Math.abs(offset) > 16));
    if (!commit) { settle(0, vel, cleanup); return; }
    /* v398 #94 decide now, animate after: pendingCommit is the
       logical switch; a new touch during the settle finalizes it
       immediately (see pointerdown) instead of swallowing it. */
    pendingCommit = { next, dir };
    settle(-dir * W(), vel, () => {
      if (!pendingCommit || pendingCommit.next !== next) return;
      pendingCommit = null;
      finalizeCommit(next, dir);
    });
  };
  document.addEventListener("pointerup", (e) => end(false, e),
    { passive: true });
  document.addEventListener("pointercancel", (e) => end(true, e),
    { passive: true });
  window.__cancelChannelPager = () => {
    tracking = false; horizontal = false;
    if (chanId != null) GestureArbiter.release("channel", chanId);
    chanId = null;
    /* Sheet opening cancels the animation, not the decided switch:
       land it now and keep its commit generation alive so the
       committed preview still drops when the new channel renders. */
    if (flushPendingCommit()) return;
    committing = false;
    settling = false; commitGen++; window.__pagerLoading = false;
    window.__pagerHeadItem = null;
    cleanup();
  };
  const sweep = () => {
    if (tracking) end(true);
    else if (!flushPendingCommit() && !committing && !settling &&
        offset !== 0) cleanup();
  };
  setInterval(() => {
    /* watchdog: only a settle stuck past its 900ms cap (plus
       slack) is dead; a live settle must land untouched. */
    if (settling && performance.now() - settleSince > 1500) {
      if (!flushPendingCommit()) cleanup();
    }
    else if (!tracking && !committing && !settling && offset !== 0)
      cleanup();
    else schedulePrewarm();
  }, 1500);
  addEventListener("blur", sweep);
  addEventListener("resize", sweep);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) sweep();
  });
  $("#channels")?.addEventListener("click", sweep, true);
  schedulePrewarm();
})();
$("#searchBtn")?.addEventListener("click", () => openSearch()); /* v264 topbar search button */
/* v351 home download pill: every platform lands on the
   /download page; hidden only inside the Android shell. */
(() => { const b = $("#apkTopBtn"); if (!b) return;
  if (window.GitgitAndroid) { b.hidden = true; return; }
  b.href = "/download"; b.removeAttribute("download"); b.setAttribute("aria-label", T.apkEntry);
  const t = b.querySelector(".apk-top-label"); if (t) t.textContent = T.apkShort; })();
/* v264 settings into the avatar: tapping the avatar opens the me
   menu (profile / notifications / history / settings / about);
   logged out the first row is sign-in and settings stays reachable
   for theme/language/translation without an account. */
async function openMeMenu() {
  /* v391 tap feedback first: sheet opens now, auth verdict
     repaints behind it — awaiting ensureAuth here made the
     main login button look dead on slow networks */
  if (auth.state !== "ready") loadAuth().catch(() => {});
  openSheet(`
    <h2>${auth.user ? "@" + esc(auth.user.login) : T.navMe}</h2>
    <div class="menu-list">
      ${auth.user ? "" : `<button class="menu-row" id="infoLogin">${ICONS.person}<span>${T.login}</span><span class="chev" aria-hidden="true">›</span></button>`}
      <button class="menu-row" id="infoDiscover">${ICONS.compass}<span>${T.navDiscover}</span><span class="chev" aria-hidden="true">›</span></button>
      ${auth.user ? `<button class="menu-row" id="infoMe">${ICONS.person}<span>${T.navMe} · @${esc(auth.user.login)}</span><span class="chev" aria-hidden="true">›</span></button>` : ""}
      ${LEGACY_NATIVE_FEATURES ? `<button class="menu-row" id="infoNotif">${ICONS.bell}<span>${T.notifications}</span><span class="chev" aria-hidden="true">›</span></button>` : ""}
      <button class="menu-row" id="infoStars">${ICONS.star}<span>${T.myStars}</span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-row" id="infoLibrary">${ICONS.clock}<span>${T.history}</span><span class="chev" aria-hidden="true">›</span></button>
      ${LEGACY_NATIVE_FEATURES ? `<button class="menu-row" id="infoSelfTrack">${ICONS.clock}<span>${LANG === "zh" ? "自我追踪" : "Self-tracking"}</span><span class="chev" aria-hidden="true">›</span></button>` : ""}
    </div>
    <div class="menu-list">
      <button class="menu-row" id="infoSettings">${ICONS.gear}<span>${T.settings}</span><span class="chev" aria-hidden="true">›</span></button>
      ${window.GitgitAndroid ? "" : `<button class="menu-row" id="infoInstall">${ICONS.download}<span>${T.apkEntry}</span><span class="chev" aria-hidden="true">›</span></button>`}
      <button class="menu-row" id="infoGuide">${ICONS.book}<span>${T.guide}</span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-row" id="infoAbout">${ICONS.info}<span>${T.about}</span><span class="chev" aria-hidden="true">›</span></button>
    </div>
`);
  $("#sheetLater")?.addEventListener("click", closeSheet);
  $("#infoLogin")?.addEventListener("click", () => { closeSheet(); savePending("me"); openLoginSheet(null, "me"); });
  $("#infoDiscover").addEventListener("click", () => {
    closeSheet(); showView("discover"); pushRoute("/discover"); renderDiscover();
  });
  $("#infoMe")?.addEventListener("click", () => {
    closeSheet();
    if (auth.user) openProfile(auth.user.login);
  });
  $("#infoNotif")?.addEventListener("click", () => { closeSheet(); openNotifications(); });
  $("#infoLibrary").addEventListener("click", () => { closeSheet(); renderLibrary("history", null); });
  $("#infoStars").addEventListener("click", () => { closeSheet(); renderLibrary("stars", null); }); /* v274 was unbound: tap did nothing */
  $("#infoSettings").addEventListener("click", () => { closeSheet(); openSettings(); });
  $("#infoSelfTrack")?.addEventListener("click", () => { closeSheet(); openSelfTrack(); });
  $("#infoInstall")?.addEventListener("click", () => openInstallSheet());
  $("#infoGuide").addEventListener("click", () => openGuide());
  $("#infoAbout").addEventListener("click", () => openAbout());
}
$("#authBtn").addEventListener("click", () => {
  /* v391 logged-out main button goes straight to login */
  if (!auth.user) { savePending("me"); openLoginSheet(null, "me"); return; }
  openMeMenu();
});
/* v298 changelog single source site/changelog.json: web/android/
   dsh/ios-reserved detailed in place (settings + DSH embedded
   page share this surface), GitHub CHANGELOG.md mirrors it,
   guards lock versions so no platform ships without notes. */
let _changelogCache = null;
async function loadChangelog(scope) {
  const card = scope.querySelector("#changelogCard");
  if (!card) return;
  try {
    if (!_changelogCache) {
      const r = await fetch("/changelog.json", { cache: "no-cache" });
      if (!r.ok) throw new Error(String(r.status));
      _changelogCache = await r.json();
    }
    const d = _changelogCache;
    card.innerHTML = d.platforms.map((p) => `
      <h4 class="cl-platform">${esc(p.name[LANG] || p.name.zh)}</h4>
      ${p.entries.map((e) => `
      <div class="cl-entry">
        <p class="cl-ver"><strong>${esc(e.version)}</strong><span>${esc(e.date)}</span></p>
        <ul>${(e.items[LANG] || e.items.zh).map((i) => `<li>${esc(i)}</li>`).join("")}</ul>
      </div>`).join("")}`).join("") +
      `<p class="legal"><a href="https://github.com/songoao25/gitgit/blob/main/CHANGELOG.md" target="_blank" rel="noopener">${T.changelogGithub}</a></p>`;
  } catch {
    card.innerHTML = `<p class="legal">${T.changelogFail}</p>
      <p class="legal"><a href="https://github.com/songoao25/gitgit/blob/main/CHANGELOG.md" target="_blank" rel="noopener">${T.changelogGithub}</a></p>`;
  }
}
function openAbout() {
  if (openNativeSettings("about")) return; /* v274 shell: native about */
  openSheet(`
    <h2 class="brand brand-lg">gitgit</h2>
    <p>${T.aboutWhat}</p>
    <p>${T.aboutHow}</p>
    ${apkDownloadHTML("apk-download-about")}
    <hr>
    <p class="legal">${T.statsNote}</p>
    <p class="legal">${T.disclaimer}</p>
    <p class="legal">${T.disclaimerEn}</p>
    <p class="legal">© 2026 songsong · 保留所有权利。不授权 Anthropic, PBC 及其关联方抓取或使用本站内容（参照 MITNC-1.0）。</p>
`);
  $("#sheetLater")?.addEventListener("click", closeSheet);
}
/* v183 pinch zoom is the user's (accessibility): no gesturestart
   block. Double-tap zoom stays off via touch-action:manipulation
   + the dblclick guard below. */
/* v54: double-tap must never zoom anywhere (iOS ignores */
document.addEventListener("dblclick", (e) => e.preventDefault());

document.addEventListener("keydown", (e) => {
  /* v171 shortcut guard: never hijack browser/OS combos (Cmd/Ctrl+S
     save, Cmd/Ctrl+F find, Ctrl+L…) or IME composition, and never
     fire while typing in any editable surface. */
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  const ae = document.activeElement;
  if (ae?.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(ae?.tagName || "")) return;
  if (e.key === " " && ae && /BUTTON|A/.test(ae.tagName || "")) return; /* v180 space activates focused control */
  /* v189 role=button cover/title: Space activates like Enter,
     never falls through to next-card scroll */
  if ((e.key === " " || e.key === "Enter") && ae?.getAttribute?.("role") === "button" &&
      ae.closest?.(".card[data-full]") && sheetEl.hidden) {
    e.preventDefault();
    const full = ae.closest(".card[data-full]").dataset.full;
    const item = itemByFull.get(full);
    if (item) { if (item.kind === "news") openNewsPost(item); else openDetail(item); }
    return;
  }
  if (!sheetEl.hidden && e.key === "Escape") { closeSheet(); return; }
  if (currentView !== "home" || !sheetEl.hidden) return;
  const it = settledItem();
  const card = it && feedEl.querySelector(`.card[data-full="${CSS.escape(it.full_name)}"]`);
  const k = e.key.toLowerCase();
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const track = card?.querySelector(".carousel");
    if (!track) return;
    e.preventDefault();
    track.dispatchEvent(new WheelEvent("wheel"));
    track.scrollBy({ left: (e.key === "ArrowLeft" ? -1 : 1) * track.clientWidth, behavior: reducedMotion ? "auto" : "smooth" });
    return;
  }
  if (e.key === "Enter" && it && !/BUTTON|A/.test(ae?.tagName || "")) { openDetail(it); return; } /* v185 */
  if (k === "s" && it && it.kind !== "news") { toggleStar(it, card); return; }
  if (k === "f" && it && it.kind !== "news") { openForkSheet(it); return; }
  if (k === "l" && it) { toggleLater(it); return; }
  if (k === "o" && it) { const url=it.kind==="news"?safeHref(it.url):repositoryURL(it); if(url) window.open(url,"_blank","noopener"); return; }
  if (e.key === "/") { e.preventDefault(); openSearch(); return; }
  if (e.key === "?") { openGuide(); return; }
  if (!["ArrowDown", "ArrowUp", " ", "j", "k"].includes(e.key) && k !== "j" && k !== "k") return;
  e.preventDefault();
  const dir = (e.key === "ArrowUp" || k === "k") ? -1 : 1;
  feedEl.scrollBy({ top: dir * feedEl.clientHeight, behavior: reducedMotion ? "auto" : "smooth" });
});
/* v185 iOS keyboard: dvh does not shrink for the soft keyboard;
   track visualViewport and lift the sheet above it. */
if (window.visualViewport) {
  const syncKb = () => {
    /* v270: pinch-zoom shrinks visualViewport too — that is not a
       keyboard; without the scale check the sheet floated up. */
    const kb = visualViewport.scale > 1.01 ? 0
      : Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop);
    document.documentElement.style.setProperty("--kb", kb + "px");
  };
  visualViewport.addEventListener("resize", syncKb);
  visualViewport.addEventListener("scroll", syncKb);
  syncKb();
}
renderDeskNav();
/* v192 breakpoint crossing: channels visibility was computed only
   in showView, so resizing across 1024 left it blank/stale and
   focus stranded in now-hidden desk chrome. */
matchMedia("(min-width: 1024px)").addEventListener?.("change", () => {
  const ch = $("#channels");
  if (ch) ch.style.visibility =
    (currentView === "home" && feedMode === "home") || isDesktop() ? "visible" : "hidden";
  const ae = document.activeElement;
  if (ae && ae !== document.body && ae.offsetParent === null && !sheetOpen)
    VIEW_ELS[currentView]?.focus({ preventScroll: true });
  if (hasDetailRail() && currentView === "home") renderDetailRail(settledItem());
});
/* v290 PR19: crossing INTO the rail band paints the settled
   card's rail without waiting for a settle/resize. */
matchMedia("(min-width: 1280px)").addEventListener?.("change", () => {
  if (hasDetailRail() && currentView === "home") renderDetailRail(settledItem());
});

/* v192 one navigation entry: same-path pushes stacked duplicate
   history entries (Back needed N presses). Route pushes dedupe;
   sheet marker entries keep their own pushState. */
function pushRoute(path) {
  /* v305: never pushState against a sheet-marker traversal —
     consume the marker entry, or queue until it lands */
  if (consumeSheetMarkerForRoute(path)) return;
  const url = new URL(path, location.href);
  if (location.pathname + location.search === url.pathname + url.search) return;
  routeDepth++;
  history.pushState({ ggDepth: routeDepth }, "", path);
}
/* v288 P2: in-page tab switches replace, never stack — Back from
   the library must leave the page, not walk every visited tab. */
function replaceRoute(path) {
  if (consumeSheetMarkerForRoute(path, true)) return;
  history.replaceState({ ggDepth: routeDepth }, "", path);
}
/* v287 A07: ONE back path for every secondary page. depth>0 means
   the source entry is right behind us: history.back() restores it
   (popstate routes + saved scroll). Depth 0 = deep link / refresh:
   replace to home, never push (no home<->page ping-pong). */
function goBackInApp() {
  /* v305: Back pressed while the sheet marker is still settling —
     cancel any queued destination and let the traversal land on
     the source view (popstate routes instead of suppressing) */
  if (sheetMarkerTraversing) {
    queuedRouteAfterSheet = null;
    sheetBackRequested = true;
    return;
  }
  if (sheetMarkerPendingClose) {
    queuedRouteAfterSheet = null;
    sheetBackRequested = true;
    flushSheetMarkerClose();
    return;
  }
  /* v305 desync guard: secondary view over the home URL means the
     entry behind us is NOT ours — history.back() would exit the
     app (the reported dead back button). Heal to home instead. */
  if (routeDepth > 0 && !(currentView !== "home" && location.pathname === "/")) {
    history.back(); return;
  }
  routeDepth = 0;
  feedMode = "home"; listBack = null; authorCtx = null;
  backPill.hidden = true;
  history.replaceState({ ggDepth: 0 }, "", "/");
  showView("home");
  renderChannels();
  if (!feedEl.querySelector(".card[data-full]")) loadFeed(true);
}
/* v306 Android predictive back: the shell asks here first, because
   WebView canGoBack() cannot see SPA state (cold restore / deep link
   lands on a secondary page at depth 0 and side-swipe used to exit
   to the launcher). Priority: sheet level > secondary view > author
   feed > home root (return false; shell then moveTaskToBack). */
window.__gitgitNativeBack = () => {
  if (sheetOpen) { closeSheet(); return true; }
  if (currentView !== "home" || feedMode !== "home") {
    goBackInApp();
    return true;
  }
  return false;
};

/* boot ---------- */

/* views: home / discover / profile / author feed ---------- */
const profileEl = $("#profile");
const discoverEl = $("#discover");
const settingsEl = $("#settings");
const searchEl = $("#search");
const libraryEl = $("#library");
const notifEl = $("#notifications");
const backPill = $("#backPill");
/* currentView declared with sheet/intent state above (v183) */
let profileCtx = null, profileGen = 0; /* v180 A-B-A race token */ // {login, data, tab, scrollTop}
let authorCtx = null;  // {login, tab}

const VIEW_ELS = { home: feedEl, profile: profileEl, discover: discoverEl,
  settings: settingsEl, search: searchEl, library: libraryEl,
  notifications: notifEl }; /* v191 single source (was 3 maps) */
/* v287 A07: leaving a view saves its scrollTop; coming back (Back
   or re-entry) restores it instead of dumping the user at the top.
   Fresh renders that must start at top set scrollTop explicitly. */
const viewScroll = {};
/* audit P1: view switch had an enter animation but the outgoing
   view hard-cut (hidden in the same frame). The outgoing view now
   stays as a fixed, inert, pointer-transparent overlay fading out
   over the entering view, then hides. Re-entering it mid-exit (or
   rapid A->B->C switches) cancels/restarts cleanly per element. */
const viewExitTimers = new Map();
function cancelViewExit(el) {
  if (!viewExitTimers.has(el)) return;
  clearTimeout(viewExitTimers.get(el));
  viewExitTimers.delete(el);
  el.classList.remove("view-exit");
  el.inert = sheetOpen;
}
function startViewExit(el) {
  clearTimeout(viewExitTimers.get(el));
  el.hidden = false;
  el.inert = true;
  el.classList.remove("view-enter");
  el.classList.add("view-exit");
  viewExitTimers.set(el, setTimeout(() => {
    viewExitTimers.delete(el);
    el.classList.remove("view-exit");
    el.inert = sheetOpen;
    if (VIEW_ELS[currentView] !== el) el.hidden = true;
  }, 180)); /* v265 exit fade is 160ms; release the layer promptly */
}
function showView(name) {
  if (!LEGACY_NATIVE_FEATURES && name === "notifications") name = "home";
  /* v394 leaving the home feed snapshots its channel queue so
     coming back restores position instead of reloading */
  if (name !== "home" && currentView === "home" && feedMode === "home")
    snapshotChannel(channel);
  if (name !== currentView) { topicGen++; bumpAuthIntent(); } /* v179+v183 navigation kills late loads/intents */
  const prevView = currentView;
  const activeBefore = document.activeElement; /* v191 focus landing */
  if (currentView === "profile" && name !== "profile" && profileCtx)
    profileCtx.scrollTop = profileEl.scrollTop;
  if (name !== currentView && VIEW_ELS[currentView])
    viewScroll[currentView] = VIEW_ELS[currentView].scrollTop; /* v287 A07 */
  const changed = name !== currentView;
  currentView = name;
  renderNewsCats(); /* v427 #97 filter row follows the view */
  if (name !== "home") hideRefreshNotice(); /* v308 no receipt over secondary headers */
  if (name === "home" && changed && feedDirty && feedMode === "home") {
    feedDirty = false; queueMicrotask(() => loadFeed(true)); }
  document.body.dataset.view = name;
  document.body.dataset.feedMode = feedMode;
  /* audit P1: outgoing view exits animated, never hard-cut */
  if (VIEW_ELS[name]) cancelViewExit(VIEW_ELS[name]);
  for (const [view, el] of Object.entries(VIEW_ELS)) {
    if (view === name) { el.hidden = false; continue; }
    if (changed && el === VIEW_ELS[prevView] && !el.hidden && !reducedMotion)
      startViewExit(el);
    else if (!viewExitTimers.has(el) || reducedMotion) {
      cancelViewExit(el); el.hidden = true;
    }
    /* else: still exiting from an earlier switch; its timer hides it */
  }
  if (changed) { /* v183 unified video pause on view switch */
    if (sheetOpen) pauseVideosOutside(sheetEl);
    else { pauseAllVideos(); if (name === "home") resumeSettledVideo(); }
    syncCardInert();
  }
    $("#channels").style.visibility =
    (name === "home" && feedMode === "home") || matchMedia("(min-width: 1024px)").matches ? "visible" : "hidden";
  if (name !== "home" || feedMode !== "author") backPill.hidden = true;
  if (changed && VIEW_ELS[name])
    VIEW_ELS[name].scrollTop = viewScroll[name] || 0; /* v287 A07 restore */
  if (name === "home" && pendingFeedAnchor) { /* v191 hidden deletion anchor */
    const card = feedEl.querySelector(
      `.card[data-full="${CSS.escape(pendingFeedAnchor)}"]`);
    pendingFeedAnchor = null;
    if (card) feedEl.scrollTop = card.offsetTop;
  }
  /* v191 focus landing: hiding the view that held focus dropped it
     to <body> and reset Tab order. Land on the new landmark only
     when focus was inside the outgoing view (or on chrome that
     this switch hides); persistent deskNav/topbar focus and touch
     (activeElement=body) are never stolen. Sheet owns focus. */
  if (changed && !sheetOpen && activeBefore && activeBefore !== document.body) {
    const channels = $("#channels"), topbar = $("#topbar");
    const stranded = VIEW_ELS[prevView]?.contains(activeBefore) ||
      sheetEl.contains(activeBefore) || /* closing sheet focus */
      activeBefore === backPill || backPill.contains(activeBefore) ||
      (name !== "home" && channels?.contains(activeBefore)) ||
      (prevView === "profile" && topbar?.contains(activeBefore));
    if (stranded) VIEW_ELS[name]?.focus({ preventScroll: true });
  }
  if (changed) /* v304 edge-back residue: no view keeps a drag transform */
    Object.values(VIEW_ELS).forEach((v) => { if (v) { v.style.transform = ""; v.style.opacity = ""; v.style.transition = ""; } });
  if (changed && !reducedMotion) {
    /* v257 secondary motion: no forced reflow, blur paused
       during the single page-shell animation */
    document.body.classList.add("view-switching");
    setTimeout(() => document.body.classList.remove("view-switching"), 240);
    /* v294 entering view slides+fades from nav direction (Apple
       push/pop feel), interruptible: re-switch restarts from the
       live frame via class swap, never a hard cut */
    const order = ["home", "discover", "profile", "library",
      "notifications", "search", "settings"];
    const dir = order.indexOf(name) >= order.indexOf(prevView)
      ? "view-enter-fwd" : "view-enter-back";
    const el = VIEW_ELS[name];
    if (el) {
      el.classList.remove("view-enter-fwd", "view-enter-back");
      void el.offsetWidth;
      el.classList.add(dir);
      setTimeout(() => el.classList.remove(dir), 380);
    }
  }
}
function setNavLabels() { backPill.innerHTML = ICONS.back + `<span>${T.backToProfile}</span>`; }
/* v294 edge back gesture: left-edge drag follows the finger on
   secondary views, release past threshold pops (history route),
   otherwise springs back. Interruptible, reduced-motion off. */
(function wireEdgeBack() {
  let drag = null, dragVel = 0;
  document.addEventListener("pointerdown", (e) => {
    if (reducedMotion || sheetOpen || currentView === "home") return;
    if (e.clientX > 24 || e.button > 0) return;
    drag = { x0: e.clientX, dx: 0, el: VIEW_ELS[currentView], lx: e.clientX, lt: performance.now() }; dragVel = 0;
  }, { passive: true });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const nowB = performance.now(); if (nowB > drag.lt) dragVel = (e.clientX - drag.lx) / (nowB - drag.lt); drag.lx = e.clientX; drag.lt = nowB;
    drag.dx = Math.max(0, e.clientX - drag.x0);
    if (drag.el && drag.dx > 4) {
      /* v313 whole page follows (audit P1): view and topbar
         move as one page, same model as channel pager */
      for (const el of [drag.el, $("#topbar")]) {
        if (!el) continue;
        el.style.transition = "none";
        el.style.transform = `translate3d(${drag.dx}px,0,0)`;
      }
      drag.el.style.opacity = String(1 - Math.min(0.35, drag.dx / 600));
    }
  }, { passive: true });
  const end = () => {
    if (!drag) return;
    const { dx, el } = drag; drag = null;
    if (!el) return;
    const commit = dx > 90 || (dx > 32 && dragVel > 0.45);
    const els = [el, $("#topbar")].filter(Boolean);
    for (const x of els) {
      x.style.transition = "transform 300ms var(--ease-smooth), opacity 300ms var(--ease-smooth)";
      x.style.transform = commit ? "translate3d(100vw,0,0)" : "";
    }
    el.style.opacity = commit ? "0" : "";
    /* v313 spring finishes before the route changes: no hard cut */
    setTimeout(() => {
      for (const x of els) { x.style.transition = ""; x.style.transform = ""; }
      el.style.opacity = "";
      if (commit) { haptic(8); goBackInApp(); }
    }, commit ? 280 : 320);
  };
  document.addEventListener("pointerup", end, { passive: true });
  document.addEventListener("pointercancel", end, { passive: true });
})();
backPill.addEventListener("click", () => {
  if (listBack) { const fn = listBack.fn; listBack = null; backPill.hidden = true; fn(); }
  else if (authorCtx) openProfile(authorCtx.login, false, authorCtx.tab);
});

/* Profile must open even when api.github.com rate-limits the visitor IP */
const profileCacheKey = (login) => `gitgit:profile:${login.toLowerCase()}`;
/* v187 profile cache schema v2: personal fields (is_self /
   is_following) are NEVER cached — the old whole-data cache leaked
   account A's follow/self state to anonymous/account B. Read
   validates version, login match, element shape and 0<=age<=7d
   (read-time TTL; the old code only pruned on writing someone
   else, so a months-old cache painted forever). */
function readProfileCache(login) {
  try {
    const raw = localStorage.getItem(profileCacheKey(login));
    if (!raw) return null;
    const hit = JSON.parse(raw);
    const d = hit?.data;
    const age = Date.now() - hit?.ts;
    const itemOk = (it) => it && typeof it.full_name === "string" &&
      typeof it.owner === "string" && typeof it.name === "string";
    const valid = hit?.v === 2 && Number.isFinite(hit.ts) &&
      age >= 0 && age <= 7 * 86400000 && d && typeof d === "object" &&
      d.user && String(d.user.login).toLowerCase() === login.toLowerCase() &&
      Array.isArray(d.works) && Array.isArray(d.liked) && Array.isArray(d.forks) &&
      [...d.works, ...d.liked, ...d.forks].every(itemOk);
    if (!valid) { localStorage.removeItem(profileCacheKey(login)); return null; }
    return hit;
  } catch { return null; }
}
function writeProfileCache(login, data) {
  /* v187 never cache a failed/partial section over a good cache,
     and never refresh the freshness ts with degraded data. A
     truncated-but-complete section may cache WITH its flag. */
  const sec = data.sections || {};
  if (!sec.user?.ok || !sec.repos?.ok || !sec.starred?.ok ||
      sec.repos?.partial || sec.starred?.partial) return;
  try {
    const prefix = "gitgit:profile:";
    const now = Date.now();
    const entries = [];
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    for (const k of keys) {
      if (!k?.startsWith(prefix) || k === profileCacheKey(login)) continue;
      let ts = 0;
      try { ts = JSON.parse(localStorage.getItem(k))?.ts || 0; } catch { /* prune below */ }
      if (!Number.isFinite(ts) || now - ts > 7 * 86400000 || ts > now)
        localStorage.removeItem(k);
      else entries.push([k, ts]);
    }
    entries.sort((a, b) => b[1] - a[1]);
    const payload = JSON.stringify({ v: 2, ts: now, data: {
      user: data.user, sections: data.sections,
      works: data.works.slice(0, 60), liked: data.liked.slice(0, 60),
      forks: (data.forks || []).slice(0, 60),
      cacheTruncated: data.works.length > 60 || data.liked.length > 60 ||
        (data.forks || []).length > 60,
    } });
    /* write first, evict after: quota failure must not delete the
       old caches and then fail to store the new one */
    try { localStorage.setItem(profileCacheKey(login), payload); }
    catch {
      for (const [k] of entries.slice(5)) localStorage.removeItem(k);
      localStorage.setItem(profileCacheKey(login), payload);
    }
    for (const [k] of entries.slice(11)) localStorage.removeItem(k);
  } catch { /* storage full: profile still works */ }
}
function poolProfile(login) {
  const works = (feedPool?.items || [])
    .filter((it) => it.owner.toLowerCase() === login.toLowerCase())
    .sort((a, b) => b.stars - a.stars);
  return {
    user: { login, name: login, avatar: `https://github.com/${login}.png?size=160`,
      bio: "", followers: null, following: null, public_repos: null, poolOnly: true,
      html_url: `https://github.com/${login}` },
    works, liked: [], forks: [],
    is_self: !!auth.user && auth.user.login.toLowerCase() === login.toLowerCase(),
    is_following: followingSet.has(login.toLowerCase()) ? true
      : auth.followingUnknown ? null : false,
    follow_unknown: !followingSet.has(login.toLowerCase()) && auth.followingUnknown,
    partial: true, /* v180 no fake unfollowed */
  };
}
const profileInflight = new Map(); /* v198 single-flight per login */
async function openProfile(login, push = true, tab = "works", list = null) {
  if (!validLogin(login)) return;
  const key = login.toLowerCase() + ":" + (list || "");
  if (profileInflight.has(key)) return profileInflight.get(key);
  const job = openProfileOnce(login, push, tab, list)
    .finally(() => profileInflight.delete(key));
  profileInflight.set(key, job);
  return job;
}
async function openProfileOnce(login, push = true, tab = "works", list = null) {
  if (profileCtx && profileCtx.login.toLowerCase() === login.toLowerCase() &&
      profileCtx.data && !profileCtx.data.partial &&
      profileCtx.authEpoch === authEpoch &&
      Date.now() - (profileCtx.fetchedAt || 0) < 300000) { /* v187 5min memory TTL */
    profileCtx.tab = tab;
    profileCtx.list = list; /* v287 A04 people sub-state */
    renderProfile();
    showView("profile");
    profileEl.scrollTop = profileCtx.scrollTop || 0;
    if (push) pushRoute(`/@${login}${list ? `?list=${list}` : ""}`);
    return;
  }
  const pgen = ++profileGen;
  const pAuthEpoch = authEpoch, pMutationEpoch = mutationEpoch; /* v187 */
  profileCtx = { login, data: null, tab, list, scrollTop: 0, fetchedAt: 0, authEpoch };
  if (push) pushRoute(`/@${login}${list ? `?list=${list}` : ""}`);
  /* Instant paint: cache first, pool second — never a spinner-only page */
  const cached = readProfileCache(login);
  if (cached) {
    profileCtx.data = { ...cached.data,
      is_self: !!auth.user && auth.user.login.toLowerCase() === login.toLowerCase(),
      /* v204 cached paint must not poison tri-state to false */
      is_following: followingSet.has(login.toLowerCase()) ? true
        : (auth.followingUnknown || auth.state !== "ready") ? null : false,
      follow_unknown: !followingSet.has(login.toLowerCase()) &&
        (auth.followingUnknown || auth.state !== "ready"),
      partial: Date.now() - cached.ts > 3600e3 || !!cached.data.cacheTruncated ||
        !!(cached.data.sections?.repos?.truncated ||
           cached.data.sections?.starred?.truncated) };
    renderProfile();
  } else {
    profileEl.innerHTML = loadingState(T.profileLoading);
  }
  showView("profile");
  profileEl.scrollTop = 0;
  await loadFeedPool().catch(() => null);
  if (!profileCtx || profileCtx.login !== login || pgen !== profileGen) return;
  if (!profileCtx.data) {
    profileCtx.data = poolProfile(login);
    renderProfile();
  }
  const shape = (r) => borrowFromPool(normalizeRepo(r));
  /* Signed-in: profile data rides the user's own 5000/hr quota via */
  await ensureAuth().catch(() => {});
  let uR, reposR, starredR, proxyFollowing = null, proxySections = null, proxyPartial = false;
  /* Proxy whenever signed in OR auth is still unknown (session cookie */
  let useDirect = !auth.user && auth.state === "ready";
  if (!useDirect) {
    try {
      const res = await fetchTimeout(`/api/profile?login=${encodeURIComponent(login)}`, {}, 9000);
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && !auth.user) {
        useDirect = true;
      } else if (!res.ok) {
        throw Object.assign(new Error(`github ${res.status}`),
          { rateLimited: !!data.rate_limited || res.status === 403 || res.status === 429 });
      } else {
        const sec = (ok, value) => ok
          ? { status: "fulfilled", value }
          : { status: "rejected", reason: Object.assign(new Error("section failed"), { rateLimited: !!data.rate_limited }) };
        uR = sec(data.user_ok ?? !!data.user, data.user);
        reposR = sec(data.repos_ok ?? true, data.repos || []);
        starredR = sec(data.starred_ok ?? true, data.starred || []);
        proxyFollowing = data.follow_state !== undefined ? data.follow_state
          : data.follow_unknown ? null : !!data.is_following; /* v187 tri-state */
        proxySections = data.sections || null;
        proxyPartial = !!data.partial;
      }
    } catch (e) {
      uR = reposR = starredR = { status: "rejected", reason: e };
    }
  }
  if (useDirect) {
    [uR, reposR, starredR] = await Promise.allSettled([
      ghDirect(`/users/${login}`),
      ghDirect(`/users/${login}/repos?per_page=100&sort=pushed`),
      ghDirect(`/users/${login}/starred?per_page=100`),
    ]);
    /* v187 anonymous direct is 1 page: a full page is truncated,
       never silently complete (login path pages to 300) */
    const secOf = (r) => ({ ok: r.status === "fulfilled",
      partial: false, truncated: r.status === "fulfilled" &&
        Array.isArray(r.value) && r.value.length >= 100,
      shown: r.status === "fulfilled" && Array.isArray(r.value) ? r.value.length : 0 });
    proxySections = { user: { ok: uR.status === "fulfilled" },
      repos: secOf(reposR), starred: secOf(starredR) };
    proxyPartial = uR.status === "rejected" || reposR.status === "rejected" ||
      starredR.status === "rejected";
  }
  if (!profileCtx || profileCtx.login !== login || pgen !== profileGen) return;
  const prev = profileCtx.data;
  const rateLimited = [uR, reposR, starredR].some(
    (r) => r.status === "rejected" && r.reason?.rateLimited);
  const notFound = uR.status === "rejected" && /github 404/.test(String(uR.reason?.message));
  if (notFound && !prev.works.length && !cached) {
    profileEl.innerHTML = pageShell({ title: "@" + login, backId: "profileErrBack",
      body: errorState(T.profileError, "profileRetry") });
    $("#profileErrBack")?.addEventListener("click", () => goBackInApp()); /* v287 A07 */
    $("#profileRetry")?.addEventListener("click", () => openProfile(login, false, tab));
    return;
  }
  const data = { ...prev, sections: proxySections || prev.sections || null,
    partial: rateLimited || uR.status === "rejected" || proxyPartial ||
      !!(proxySections?.repos?.partial || proxySections?.starred?.partial),
    truncated: !!(proxySections?.repos?.truncated ||
      proxySections?.starred?.truncated) }; /* v187 consume contract */
  if (uR.status === "fulfilled") {
    const u = uR.value;
    data.user = { login: u.login, name: u.name || u.login, avatar: u.avatar_url,
      bio: u.bio || "",
      followers: Number.isFinite(u.followers) ? u.followers : null,
      following: Number.isFinite(u.following) ? u.following : null,
      public_repos: Number.isFinite(u.public_repos) ? u.public_repos : null,
      html_url: u.html_url, created_at: u.created_at };
  }
  if (reposR.status === "fulfilled") {
    const byStars = (a, b) => b.stars - a.stars || Date.parse(b.pushed_at || 0) - Date.parse(a.pushed_at || 0);
    data.works = reposR.value.filter((r) => !r.fork).map(shape).sort(byStars);
    data.forks = reposR.value.filter((r) => r.fork).map(shape).sort(byStars);
  }
  if (starredR.status === "fulfilled") data.liked = starredR.value.map(shape);
  data.is_self = !!auth.user && auth.user.login.toLowerCase() === login.toLowerCase();
  /* v187 follow unknown (null) keeps prior/followingSet truth;
     a follow mutation during the flight wins over stale response */
  if (mutationEpoch !== pMutationEpoch) {
    data.is_following = followingSet.has(login.toLowerCase());
    data.follow_unknown = false;
  } else if (proxyFollowing !== null) {
    data.is_following = proxyFollowing;
    data.follow_unknown = false;
  } else {
    /* v200 unknown stays unknown unless local set proves true */
    data.is_following = followingSet.has(login.toLowerCase()) ? true
      : (prev.is_following ?? null);
    data.follow_unknown = data.is_following === null;
  }
  if (!profileCtx || profileCtx.login !== login || pgen !== profileGen) return;
  if (authEpoch !== pAuthEpoch) { /* account changed mid-flight */
    data.is_self = !!auth.user && auth.user.login.toLowerCase() === login.toLowerCase();
    data.is_following = followingSet.has(login.toLowerCase());
  }
  const keepScroll = profileEl.scrollTop;
  profileCtx.data = data;
  profileCtx.fetchedAt = Date.now(); profileCtx.authEpoch = authEpoch;
  renderProfile();
  profileEl.scrollTop = keepScroll;
  writeProfileCache(login, data); /* v187 gated inside */
}

function wireWorkTiles(root, items) {
  const byFull = new Map(items.map((it) => [it.full_name, it]));
  /* v257 true lazy: was assigning src to every tile immediately
     (100 OG images on profile/search). IO gates the download. */
  const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) {
      io.unobserve(e.target);
      const it = byFull.get(e.target.dataset.full);
      const img = e.target.querySelector(".work-og img");
      if (it && img && !img.src) wireCover(img, coverSources(it), (ok) =>
        e.target.querySelector(".work-og").classList.toggle("has-img", ok));
    }
  }, { rootMargin: "600px" }) : null;
  root.querySelectorAll(".work-tile").forEach((tile) => {
    if (io) io.observe(tile);
    else {
      const it = byFull.get(tile.dataset.full);
      const img = tile.querySelector(".work-og img");
      if (it && img) wireCover(img, coverSources(it), (ok) =>
        tile.querySelector(".work-og").classList.toggle("has-img", ok));
    }
  });
}
function workTile(it) {
  /* OG image IS the cover: shown complete at strict 2:1, never cropped. */
  const langColor = LANG_COLORS[it.language] || "#8a8a8a";
  return `<button class="work-tile" data-full="${esc(it.full_name)}" style="--lang:${langColor}">
    <span class="work-og">
      <span class="work-fallback"><span class="fb-owner">${esc(it.owner)}</span><span class="fb-name">${esc(it.name)}</span>${it.language ? `<span class="fb-lang">${esc(it.language)}</span>` : ""}</span>
      <img alt="" loading="lazy">
    </span>
    <span class="work-info">
      <span class="work-name">${esc(it.owner)} / ${esc(it.name)}</span>
      <span class="work-hook">${esc(shortHook(it))}</span>
      <span class="work-stats"><span class="stat-item">${ICONS.star}${fmt(it.stars)}</span><span class="stat-item">${ICONS.fork}${fmt(it.forks)}</span>${it.language ? `<span class="stat-lang">${esc(it.language)}</span>` : ""}</span>
    </span>
  </button>`;
}

/* Sliding indicators: FLIP from the previous active button so the ink/ */
const inkMemory = {};
function placeInk(container, activeBtn, key, cls) {
  if (!container || !activeBtn) return;
  let ink = container.querySelector("." + cls);
  if (!ink) {
    ink = document.createElement("span");
    ink.className = cls; ink.setAttribute("aria-hidden", "true");
    container.appendChild(ink);
  }
  const prev = inkMemory[key];
  const x = activeBtn.offsetLeft + (activeBtn.offsetWidth - 28) / 2;
  if (cls === "seg-thumb") ink.style.width = activeBtn.offsetWidth + "px";
  const tx = cls === "seg-thumb" ? activeBtn.offsetLeft : x;
  if (prev != null && prev !== tx && !reducedMotion) {
    ink.style.transition = "none";
    ink.style.transform = `translateX(${prev}px)`;
    requestAnimationFrame(() => {
      ink.style.transition = "";
      ink.style.transform = `translateX(${tx}px)`;
    });
  } else {
    ink.style.transition = "none";
    ink.style.transform = `translateX(${tx}px)`;
    requestAnimationFrame(() => { ink.style.transition = ""; });
  }
  inkMemory[key] = tx;
}
function wireSegmented(root, key) {
  root.querySelectorAll(".segmented").forEach((seg, i) =>
    requestAnimationFrame(() =>
      placeInk(seg, seg.querySelector("button.active"), key + i, "seg-thumb")));
}
/* Starred tab: GitHub Lists have no public API, so group locally by */
function starredGroups(items) {
  const groups = new Map();
  for (const it of items) {
    const k = it.language || "—";
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }
  return [...groups.entries()].sort((a, b) => b[1].length - a[1].length)
    .map(([lang, list]) => `<h3 class="star-group-title"><span class="lang-dot" style="--lang:${LANG_COLORS[lang] || "#8a8a8a"}"></span>${esc(lang === "—" ? (LANG === "zh" ? "未标注语言" : "No language") : lang)}</h3>
      <div class="work-grid">${list.map(workTile).join("")}</div>`).join("");
}
/* v287 A04 followers/following list: profile sub-state (?list=),
   paginated via ghDirect (proxy whitelist covers both), three
   states, follow in place without repainting the page, own row
   has no button. Row container splits author-row from the follow
   pill so buttons never nest. */
function peopleState() {
  const kind = profileCtx.list;
  if (!profileCtx.people || profileCtx.people.kind !== kind ||
      profileCtx.people.login !== profileCtx.login)
    profileCtx.people = { kind, login: profileCtx.login, page: 0,
      items: [], hasMore: false, state: "idle" };
  return profileCtx.people;
}
async function loadPeople(more = false) {
  const st = peopleState();
  if (st.state === "loading") return;
  if (!more && st.state === "ready") return;
  st.state = "loading";
  /* v288 B1: repaint at load start — first entry and retry both
     showed the fake empty state until the fetch landed. */
  if (currentView === "profile" && profileCtx.list === st.kind)
    renderProfile();
  const login = profileCtx.login, kind = st.kind;
  const page = more ? st.page + 1 : 1;
  try {
    const raw = await ghDirect(
      `/users/${login}/${kind}?per_page=30&page=${page}`);
    if (!profileCtx || profileCtx.login !== login || profileCtx.list !== kind) return;
    const rows = (Array.isArray(raw) ? raw : [])
      .filter((x) => x && validLogin(x.login || ""))
      .map((x) => ({ login: x.login, avatar: x.avatar_url || "" }));
    const have = new Set(st.items.map((x) => x.login.toLowerCase()));
    st.items = st.items.concat(rows.filter((x) => !have.has(x.login.toLowerCase())));
    st.page = page;
    st.hasMore = rows.length >= 30;
    st.state = "ready";
  } catch {
    if (!profileCtx || profileCtx.login !== login || profileCtx.list !== kind) return;
    st.state = st.items.length ? "ready" : "error";
    if (more) toast(T.peopleLoadFail);
  }
  if (currentView === "profile" && profileCtx.list === kind) renderProfile();
}
function peopleListHTML() {
  const st = peopleState();
  const kind = st.kind;
  const title = kind === "followers" ? T.followers : T.followingCount;
  let body;
  /* v288 B1: idle is not empty — first paint before wirePeopleList
     kicks the load must read as loading, never 暂无关注. */
  if ((st.state === "loading" || st.state === "idle") && !st.items.length)
    body = loadingState();
  else if (st.state === "error") body = errorState(T.peopleLoadFail, "peopleRetry");
  else if (!st.items.length)
    body = emptyState(ICONS.people,
      kind === "followers" ? T.peopleEmptyFollowers : T.peopleEmptyFollowing);
  else body = st.items.map((p) => {
    const self = auth.user &&
      auth.user.login.toLowerCase() === p.login.toLowerCase();
    const following = followState(p.login);
    return `<div class="author-row-wrap">
      <button class="author-row" data-people-login="${esc(p.login)}">
        ${avatarHTML(p.login, p.avatar, "avatar-row")}
        <span class="author-main"><b>@${esc(p.login)}</b></span>
      </button>
      ${self ? "" : `<button class="follow-pill${following ? " on" : following === null ? " unknown" : ""}" data-follow="${esc(p.login)}" aria-pressed="${following === null ? "mixed" : following}">${following ? T.followingBtn : T.follow}</button>`}
    </div>`;
  }).join("") + (st.hasMore
    ? `<button class="btn ghost library-more" id="peopleMore" ${st.state === "loading" ? "disabled" : ""}>${T.loadMore}</button>` : "");
  return `<div class="people-head">
      <button class="icon-btn" id="peopleBack" aria-label="${T.back}">${ICONS.back}</button>
      <span class="people-title">${ICONS.people}${esc(title)}</span>
    </div>
    <div class="people-list">${body}</div>`;
}
function wirePeopleList() {
  const st = peopleState();
  if (st.state === "idle") loadPeople(false);
  $("#peopleBack")?.addEventListener("click", () => {
    if (routeDepth > 0 && new URLSearchParams(location.search).get("list"))
      history.back();
    else {
      profileCtx.list = null;
      history.replaceState({ ggDepth: routeDepth }, "", `/@${profileCtx.login}`);
      renderProfile();
    }
  });
  $("#peopleRetry")?.addEventListener("click", () => {
    /* v288 B1: retry goes straight to loading (loadPeople
       repaints), no idle flash of the empty state. */
    profileCtx.people.state = "error";
    loadPeople(false);
  });
  $("#peopleMore")?.addEventListener("click", () => loadPeople(true));
  profileEl.querySelectorAll("[data-people-login]").forEach((row) =>
    row.addEventListener("click", () => openProfile(row.dataset.peopleLogin)));
  profileEl.querySelectorAll(".people-list [data-follow]").forEach((btn) =>
    btn.addEventListener("click", (e) => {
      e.stopPropagation(); toggleFollow(btn.dataset.follow);
    }));
}
function renderProfile() {
  const focusCap = currentView === "profile" ? captureFocus(profileEl) : null; /* v183 */
  const { data, tab } = profileCtx;
  const hasContent = data.works.length || data.liked.length || (data.forks || []).length;
  /* rate-limit: silent degrade, never a toast (维护者定版) */
  const u = data.user;
  const items = tab === "works" ? data.works : tab === "forks" ? (data.forks || []) : data.liked;
  const worksPartial = !!(data.sections?.repos?.truncated || data.cacheTruncated ||
    (data.sections && data.sections.repos && !data.sections.repos.ok));
  /* v200 获星 = works + forks (forks were split out and silently
     excluded); any incompleteness = —, never a partial sum */
  const allRepos = [...data.works, ...(data.forks || [])];
  const totalStars = (worksPartial || data.user.poolOnly || data.partial && !data.sections ||
      allRepos.some((it) => !Number.isFinite(it.stars))) ? null /* v203 missing stars != 0 */
    : allRepos.reduce((sum, it) => sum + it.stars, 0);
  /* v203 作品 count must match the 作品 tab (non-fork repos):
     public_repos includes forks, so header and tab disagreed.
     Complete section = exact works length; truncated = derive
     only when both totals known; else —, never a sample count. */
  const worksCount = !worksPartial && data.sections?.repos?.ok
    ? data.works.length : null;
  const sec = data.sections || {};
  const tabSec = tab === "liked" ? sec.starred : sec.repos;
  const sectionNote = tabSec?.truncated && !(tabSec && !tabSec.ok)
      ? `<p class="list-note quiet-note">${T.profileTruncated(items.length,
          tab === "works" ? (sec.repos?.total ?? u.public_repos) : null)}</p>` : "";
  const followBtn = data.is_self
    ? `<a class="follow-btn ghost" href="https://github.com/${esc(u.login)}" target="_blank" rel="noopener">${T.editOnGithub}</a>`
    : `<button class="follow-btn${data.is_following ? " ghost" : data.is_following === null ? " unknown" : ""}" id="followBtn" aria-pressed="${data.is_following === null ? "mixed" : !!data.is_following}">${data.is_following ? T.followingBtn : T.follow}</button>
       <a class="follow-btn ghost slim" href="https://github.com/${esc(u.login)}" target="_blank" rel="noopener">${T.githubHome}</a>`;
  profileEl.innerHTML = pageShell({ title: "@" + u.login, backId: "profileBack", wrap: false,
    actions: `<button class="icon-btn" id="profileShare" aria-label="${T.share}">${ICONS.share}</button><button class="icon-btn" id="profileSettings" aria-label="${T.settings}">${ICONS.gear}</button>` }) + `
  <div class="profile-head">
    <div class="profile-row">
      ${avatarHTML(u.login, u.avatar, "profile-avatar-wrap")}
      <div class="profile-counts">
        <span><b>${totalStars == null ? "—" : fmt(totalStars)}</b><small>${T.likesCount}</small></span>
        <button class="profile-count-btn" data-people="following"><b>${fmt(u.following)}</b><small>${T.followingCount}</small></button>
        <button class="profile-count-btn" data-people="followers"><b>${fmt(u.followers)}</b><small>${T.followers}</small></button>
        <span><b>${worksCount == null ? "—" : fmt(worksCount)}</b><small>${T.works}</small></span>
      </div>
    </div>
    <div class="profile-name">${esc(u.name)}</div>
    <div class="profile-login">@${esc(u.login)}</div>
    ${u.bio ? `<p class="profile-bio">${esc(u.bio)}</p>` : ""}
    <div class="profile-actions">${followBtn}</div>
    ${data.is_self ? `<div class="profile-actions">
      <button class="follow-btn ghost" id="profileHistory">${T.history}</button>
      <button class="follow-btn ghost" id="profileStars">${T.myStars}</button>
      <button class="follow-btn ghost" id="profileLater">${T.later}</button>
    </div>` : ""}
  </div>
  ${profileCtx.list ? peopleListHTML() : `
  <div class="profile-tabs">
    <button data-tab="works" class="${tab === "works" ? "active" : ""}" aria-pressed="${tab === "works"}">${T.works}</button>
    <button data-tab="liked" class="${tab === "liked" ? "active" : ""}" aria-pressed="${tab === "liked"}">${T.liked}</button>
    <button data-tab="forks" class="${tab === "forks" ? "active" : ""}" aria-pressed="${tab === "forks"}">${T.forksTab}</button>
  </div>
  ${(data.partial || (tabSec && !tabSec.ok)) && items.length ? `<p class="list-note quiet-note">${T.profilePartial}</p>` : sectionNote}
  ${items.length
    ? (tab === "liked" ? starredGroups(items) : `<div class="work-grid">${items.map(workTile).join("")}</div>`)
    : emptyState(tab === "works" ? ICONS.image : ICONS.starOutline,
        !data.sections ? T.profilePartial : tabSec && !tabSec.ok ? T.profileSectionFail : (tab === "works" ? T.emptyWorks : tab === "forks" ? T.emptyForks : T.emptyLiked))}`}`;
  profileEl.querySelectorAll(".profile-tabs button").forEach((b) => {
    b.addEventListener("click", () => { profileCtx.tab = b.dataset.tab; renderProfile(); });
  });
  profileEl.querySelectorAll("[data-people]").forEach((b) =>
    b.addEventListener("click", () => {
      profileCtx.list = b.dataset.people; /* v287 A04 */
      pushRoute(`/@${u.login}?list=${b.dataset.people}`);
      renderProfile();
      profileEl.scrollTop = 0;
    }));
  if (profileCtx.list) wirePeopleList();
  requestAnimationFrame(() => placeInk(profileEl.querySelector(".profile-tabs"),
    profileEl.querySelector(".profile-tabs button.active"), "profile", "tab-ink"));
  wireWorkTiles(profileEl, items);
  profileEl.querySelectorAll(".work-tile").forEach((tile) => {
    tile.addEventListener("click", () => openAuthorFeed(u.login, items, tile.dataset.full, tab));
  });
  const fb = $("#followBtn");
  if (fb) fb.addEventListener("click", () => toggleFollow(u.login));
  $("#profileSettings")?.addEventListener("click", () => openSettings());
  $("#profileHistory")?.addEventListener("click", () => renderLibrary("history", null)); /* v305 clear stale backFn */
  $("#profileLater")?.addEventListener("click", () => renderLibrary("later", null));
  $("#profileStars")?.addEventListener("click", () => renderLibrary("stars", null));
  $("#profileBack")?.addEventListener("click", () => goBackInApp()); /* v287 A07 */
  $("#profileShare")?.addEventListener("click", async () => {
    const url = `${location.origin}/@${u.login}`;
    shareOrCopy({ title: `@${u.login} — gitgit`, url });
  });
  restoreFocus(profileEl, focusCap); /* v183 */
  if (currentView === "profile") showView("profile");
}

async function toggleFollow(login) {
  const key = `follow:${String(login).toLowerCase()}`;
  if (!beginMutation(key)) return;
  try { await toggleFollowOnce(login); }
  finally { endMutation(key); }
}
async function toggleFollowOnce(login) {
  const intent = captureAuthIntent(); /* v183 */
  await ensureAuth();
  if (!authIntentCurrent(intent)) return;
  if (!auth.user) {
    savePending("follow", { login });
    openLoginSheet({ login }, "follow");
    return;
  }
  /* v200 tri-state: unknown single-checks first; unresolved =
     idempotent follow with zero follower delta */
  let state = followState(login);
  let deltaKnown = true;
  if (state === null) {
    try {
      const r = await fetchTimeout(
        `/api/follow?login=${encodeURIComponent(login)}`, { cache: "no-store" });
      if (r.ok) { const d = await r.json().catch(() => null);
        if (typeof d?.following === "boolean") state = d.following; }
    } catch { /* unresolved */ }
    if (state === null) { /* v205 unknown follow: never guess-follow */
      toast(T.followFail); return; }
  }
  const want = !state;
  /* v218 optimistic like star: follow used to wait for the server
     with zero feedback, reading as a dead button on weak networks.
     Apply now, roll back exactly on any failure. */
  const applyFollow = (v) => {
    if (v) followingSet.add(String(login).toLowerCase());
    else followingSet.delete(String(login).toLowerCase());
    mutationEpoch++;
    persistPrefs();
    refreshFollowBtns(login);
    if (profileCtx?.data &&
        profileCtx.login.toLowerCase() === String(login).toLowerCase()) {
      profileCtx.data.is_following = v;
      profileCtx.data.follow_unknown = false;
      if (deltaKnown && Number.isFinite(profileCtx.data.user.followers))
        profileCtx.data.user.followers = Math.max(0,
          profileCtx.data.user.followers + (v ? 1 : -1));
      renderProfile();
    }
  };
  applyFollow(want);
  /* v294 instant morph feedback on the tapped surfaces */
  document.querySelectorAll(`[data-follow-plus="${CSS.escape(login)}"],[data-follow="${CSS.escape(login)}"]`)
    .forEach((b) => fxPop(b, "fx-pop"));
  fxPop($("#followBtn"), "fx-pop"); haptic(want ? 12 : 6);
  try {
    const res = await mutationFetch("/api/follow",
      { login, following: want });
    if (res.status === 401) { applyFollow(state);
      sessionExpired(null, "me"); return; }
    if (res.status === 429) throw Object.assign(
      new Error("rate"), { rateLimited: true });
    if (!res.ok) throw new Error("follow failed");
    learnTaste({ owner: login }, want ? 1.8 : -1.2); /* v296 follow teaches author taste */
    /* v433 following cache actively invalidated by a follow
       change, then refilled in the background (prewarm when away,
       behind-the-handed refresh when reading it now). */
    window.__channelCache?.invalidate("following", "follow");
    if (channel === "following" && feedMode === "home")
      window.__channelCache?.refresh("following");
    else window.__channelCache?.prewarm();
    if (want) window.GitGitSelfTrack?.recordAction("follow", null, login);
    /* v304 no redundant success toast: follow button morphs in place */
  } catch (e) {
    applyFollow(state); /* exact rollback incl. follower delta */
    toast(e?.rateLimited ? T.rateLimited : T.followFail);
  }
}

function openAuthorFeed(login, items, startFull, tab, push = true) {
  if (feedMode === "home") snapshotChannel(channel); /* v394 restore on back */
  invalidateFeedLoad(); /* v177 in-flight home load must not land here */
  listBack = null;
  if (profileCtx) profileCtx.scrollTop = profileEl.scrollTop; /* v184 */
  authorCtx = { login, tab };
  feedMode = "author";
  hasMore = false;
  rendered.clear();
  resetFeedWindow(); bumpAuthIntent(); /* v183 */
  const start = openWindowedFeed(items, startFull); /* v184 */
  showView("home");
  backPill.hidden = false;
  feedEl.scrollTop = start ? start.offsetTop : 0;
  if (push) pushRoute(`/@${login}?work=${encodeURIComponent(startFull.split("/")[1] || "")}`);
}

let discoverLoaded = false, discoverAt = 0, discoverGen = 0; /* v180 */
/* v287 A26: one chip painter for fresh + cached discover renders;
   ids derive from discoverChannelIds() (non-core visible channels,
   gitcode included, hidden rule = top bar). */
function discoverChipsHTML() {
  return discoverChannelIds().map((id) =>
    `<button class="chip discover-chip${id === channel ? " active" : ""}" data-channel="${id}" aria-pressed="${id === channel}">${esc(T.channels[id] || id)}</button>`).join("");
}
function wireDiscoverChips() {
  discoverEl.querySelectorAll(".discover-chip[data-channel]").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (feedMode === "home") snapshotChannel(channel);
      channel = chip.dataset.channel;
      channelQueues.switchTo(channel);
      feedMode = "home";
      showView("home");
      pushRoute("/");
      renderChannels();
      loadFeed(true, { restore: true, refreshReceipt: "newOnly" }); /* v302+v394 */
    });
  });
}
async function renderDiscover(force = false) {
  if (discoverLoaded && !force && Date.now() - discoverAt < 10*60*1000) {
    /* v287 A26 cached page: repaint chips from the derived list so
       hidden-channel changes in settings show up immediately. */
    const box = discoverEl.querySelector("#discoverChannels");
    if (box) { box.innerHTML = discoverChipsHTML(); wireDiscoverChips(); }
    return;
  }
  discoverLoaded = true; discoverAt = Date.now();
  const dgen = ++discoverGen;
  discoverEl.innerHTML = pageShell({ title: T.navDiscover, backId: "discoverBack", actions: `<button class="btn ghost" id="discoverRefresh">${T.refresh}</button>`, body: `
    <h2 class="discover-title">${LANG === "zh" ? "来源分区" : "Sources"}</h2>
    <div class="discover-channels">
      ${["AI", "鸿蒙", "国产开源", "开发工具"].map((t) =>
        `<button class="chip discover-chip" data-gitcode="${t}" aria-pressed="false">GitCode · ${t}</button>`).join("")}
    </div>
    <h2 class="discover-title">${T.browseChannels}</h2>
    <div class="discover-channels" id="discoverChannels">${discoverChipsHTML()}</div>
    <h2 class="discover-title">${T.topicRank}</h2>
    <div class="discover-channels" id="topicRank"></div>
    <h2 class="discover-title">${T.langRank}</h2>
    <div class="discover-channels" id="langRank"></div>
    <h2 class="discover-title">${T.hotAuthors}</h2>
    <div id="hotAuthors">${loadingState()}</div>
    <button class="about-link" id="aboutLink">${T.settings}</button>` });
  $("#discoverBack")?.addEventListener("click", () => goBackInApp()); /* v287 A07 */
  $("#discoverRefresh")?.addEventListener("click", () => renderDiscover(true));
  $("#aboutLink")?.addEventListener("click", () => openSettings());
  /* v304 source partition tap = swipe that partition's feed
     directly (was: expand a row list under the chips) */
  discoverEl.querySelectorAll("[data-gitcode]").forEach((chip) =>
    chip.addEventListener("click", () => openGitcodeFeed(chip.dataset.gitcode)));
  wireDiscoverChips(); /* v287 A26 */
  try {
    await loadFeedPool(force);
    if (dgen !== discoverGen) return; /* v180 stale render must not rebind */
    const data = { items: feedPool.items };
    const byOwner = new Map();
    for (const it of data.items || []) {
      const cur = byOwner.get(it.owner);
      if (!cur || it.stars > cur.stars) byOwner.set(it.owner, it);
    }
    const authors = [...byOwner.values()].sort((a, b) => b.stars - a.stars).slice(0, 12);
    const topicCount = new Map(); const langCount = new Map();
    for (const it of data.items || []) {
      for (const t of displayTopics(it)) topicCount.set(t, (topicCount.get(t) || 0) + 1);
      if (it.language) langCount.set(it.language, (langCount.get(it.language) || 0) + 1);
    }
    const topTopics = [...topicCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
    const topLangs = [...langCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    /* v198 no pool counts: sample frequency read as GitHub totals
       and disagreed with click results. Ranked chips only. */
    $("#topicRank").innerHTML = topTopics.map(([t]) =>
      `<button class="chip discover-chip" data-topic="${esc(t)}">${esc(t)}</button>`).join("");
    $("#langRank").innerHTML = topLangs.map(([l]) =>
      `<button class="chip discover-chip" data-lang="${esc(l)}">${esc(l)}</button>`).join("");
    discoverEl.querySelectorAll("[data-topic]").forEach((b) =>
      b.addEventListener("click", () => openTopicFeed(b.dataset.topic)));
    discoverEl.querySelectorAll("[data-lang]").forEach((b) =>
      b.addEventListener("click", () => openTopicFeed(`lang:${b.dataset.lang}`)));
    $("#hotAuthors").innerHTML = authors.map((it) => `
      <button class="author-row" data-login="${esc(it.owner)}">
        ${avatarHTML(it.owner, it.avatar, "avatar-row")}
        <span class="author-main"><b>${esc(it.owner)}</b><small>${esc(it.name)}</small></span>
        <span class="author-stars stat-star">${ICONS.star}${fmt(it.stars)}</span>
      </button>`).join(""); /* v198 stars belong to the named repo */
    discoverEl.querySelectorAll(".author-row").forEach((row) => {
      row.addEventListener("click", () => openProfile(row.dataset.login));
    });
  } catch {
    discoverLoaded = false;
    const el = $("#hotAuthors");
    if (el) { el.innerHTML = errorState(T.loadFail, "discoverRetry");
      $("#discoverRetry")?.addEventListener("click", () => renderDiscover()); }
  }
}

/* theme + settings ---------- */
function themePref() { return document.documentElement.dataset.themePref || "system"; }
function applyTheme(pref) {
  try { localStorage.setItem("gitgit:theme", pref); } catch { /* private mode */ }
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const e = document.documentElement;
  e.dataset.theme = dark ? "dark" : "light";
  e.dataset.themePref = pref;
  e.style.backgroundColor = dark ? "#111111" : "#ffffff";
  e.style.colorScheme = dark ? "dark" : "light";
  syncThemeColor(); /* v171 chrome follows manual theme */
}
/* v412 (#107): iOS Safari/WKWebView — older WebKit only has
   MediaQueryList.addListener; system scheme can also change while
   backgrounded or restored from BFCache without a change event, so
   recheck on pageshow and when visible again. */
const schemeMq = matchMedia("(prefers-color-scheme: dark)");
const onSchemeChange = () => { if (themePref() === "system") applyTheme("system"); };
if (schemeMq.addEventListener) schemeMq.addEventListener("change", onSchemeChange);
else if (schemeMq.addListener) schemeMq.addListener(onSchemeChange);
addEventListener("pageshow", onSchemeChange);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") onSchemeChange();
});
/* v157 cross-tab sync: theme/language changed in another tab applies
   here too — theme instantly, language via reload (LANG is boot-time). */
addEventListener("storage", (e) => {
  if (e.key === "gitgit:theme" && ["system", "light", "dark"].includes(e.newValue)) {
    applyTheme(e.newValue);
    if (document.body.dataset.view === "settings") renderSettings();
  } else if (e.key === "gitgit:langPref" && e.newValue !== LANG_PREF) {
    location.reload();
  } else if (e.key === "gitgit:trSettings") {
    location.reload(); /* v173 content language changed in another tab */
  } else if (e.key?.startsWith("gitgit:")) {
    /* v192 merge other-tab pref changes into memory (dirty-key
       writes stop rollback; this stops stale reads). */
    const k = e.key.slice(7);
    const reloadSet = (set, cap, lower) => {
      const fresh = cleanStringSet(k, cap, lower);
      set.clear(); for (const v of fresh) set.add(v);
      prefSnapshot.set(k, JSON.stringify([...set].slice(-cap)));
    };
    if (k === "blockedAuthors") reloadSet(blockedAuthors, 500, true);
    else if (k === "blockedKeywords") reloadSet(blockedKeywords, 100, true);
    else if (k === "following") { reloadSet(followingSet, 500, true); repaintAuthControls?.(); }
    else if (k === "saved") reloadSet(localSaved, 500, false);
    else if (k === "notInterested") reloadSet(notInterested, 500, false);
    else if (k === "seen") reloadSet(seen, 800, false);
    else if (k === "later") { laterList = cleanEntryList("later", 500);
      prefSnapshot.set(k, JSON.stringify(laterList.slice(0, 500))); }
    else if (k === "history") { historyList = cleanEntryList("history", 120);
      prefSnapshot.set(k, JSON.stringify(historyList.slice(0, 120))); }
    else if (k === "topicPref" || k === "authorPref" || k === "langTaste") {
      const target = k === "topicPref" ? topicPref : k === "authorPref" ? authorPref : langPref;
      const fresh = cleanTasteMap(k, 300);
      for (const key of Object.keys(target)) delete target[key];
      Object.assign(target, fresh);
      prefSnapshot.set(k, JSON.stringify(target));
    }
  }
});
let feedDirty = false; /* v180 settings prefs apply on return home, not under settings */
/* v183 ONE path: every feed-affecting settings change marks dirty;
   none resets the feed in the background under the settings page. */
function markFeedDirty() { if (feedMode === "home") feedDirty = true; }

/* v274 native Android settings (维护者: content surfaces transplant the
   web product as-is; settings/about/update/account/preferences are an
   independent native Android page in Apple design language). In the
   shell, openSettings hands a prefs snapshot to SettingsActivity and
   the edited snapshot comes back through __gitgitApplyNativePrefs;
   everywhere else the web settings page below is unchanged. */
function nativeSettingsSnapshot(page) {
  return JSON.stringify({
    page: page || "settings",
    theme: themePref(),
    lang: LANG_PREF,
    login: auth.user?.login || "",
    isOwner: auth.user?.id === OWNER_UID, /* v287 A09 review row gate */
    tr: trSettings(),
    rec: { ...recPrefs },
    channels: CHANNEL_IDS.map((id) => ({
      id, label: T.channels[id] || id,
      core: CORE_CHANNEL_IDS.includes(id),
      on: visibleChannels().includes(id),
    })),
    blockedCount: blockedAuthors.size,
    notInterestedCount: notInterested.size,
  });
}
function openNativeSettings(page) {
  if (!window.GitgitAndroid?.openSettings) return false;
  try { window.GitgitAndroid.openSettings(nativeSettingsSnapshot(page)); return true; }
  catch { return false; }
}
window.__gitgitApplyNativePrefs = (json) => {
  let st; try { st = JSON.parse(json); } catch { return; }
  if (!st || typeof st !== "object") return;
  if (["system", "light", "dark"].includes(st.theme) && st.theme !== themePref())
    applyTheme(st.theme);
  if (st.tr && typeof st.tr === "object") {
    const cur = trSettings();
    const next = { ...cur, ...st.tr };
    if (JSON.stringify(next) !== JSON.stringify(cur)) {
      store.set("trSettings", next); _trCache = null; bumpTrEpoch(); markFeedDirty();
    }
  }
  if (st.rec && typeof st.rec === "object") {
    let changed = false;
    for (const k of ["explore", "fresh", "personal"])
      if ([0, 1, 2].includes(st.rec[k]) && st.rec[k] !== recPrefs[k]) {
        recPrefs[k] = st.rec[k]; changed = true;
      }
    if (typeof st.rec.personalized === "boolean" &&
        st.rec.personalized !== recPrefs.personalized) {
      recPrefs.personalized = st.rec.personalized; changed = true;
    }
    if (changed) { store.set("recPrefs", recPrefs); markFeedDirty(); }
  }
  if (Array.isArray(st.channels)) {
    const hidden = st.channels
      .filter((c) => c && CHANNEL_IDS.includes(c.id)
        && !CORE_CHANNEL_IDS.includes(c.id) && c.on === false)
      .map((c) => c.id);
    const before = store.getArray("hiddenChannels").slice().sort().join(",");
    if (hidden.slice().sort().join(",") !== before) {
      store.set("hiddenChannels", hidden);
      renderChannels();
      if (!visibleChannels().includes(channel)) {
        document.querySelector('#channels .chip[data-channel="recommend"]')?.click();
      }
    }
  }
  const acts = Array.isArray(st.actions) ? st.actions : [];
  for (const a of acts) {
    if (a === "login") { savePending("settings"); openLoginSheet(null, "settings"); }
    else if (a === "logout") nativeLogout();
    else if (a === "guide") openGuide();
    /* v288 B2: native rows open a REAL web sub-page — only the
       named block renders (was: full settings + scrollIntoView,
       blocked did not even scroll). trTest auto-runs the test,
       review auto-loads the queue, blocked lands on the list.
       Owner gate re-checked here, never trusted from native. */
    else if (a === "qr" || a === "trTest" || a === "blocked" ||
        (a === "review" && auth.user?.id === OWNER_UID)) {
      renderSettings(a); showView("settings");
      pushRoute("/settings?section=" + a);
      settingsEl.scrollTop = 0;
    }
    else if (a === "clearNotInterested") { notInterested.clear(); persistPrefs(); markFeedDirty(); }
    else if (a === "resetRec") {
      for (const o of [langPref, topicPref, authorPref])
        for (const k of Object.keys(o)) delete o[k];
      persistPrefs(); markFeedDirty();
    } else if (a === "clearCache") {
      try { caches?.keys?.().then((ks) => ks.forEach((k) => caches.delete(k))); } catch {}
      /* v304 cleared: empty state shows it, no toast */
    }
  }
  if (["system", "zh", "en"].includes(st.lang) && st.lang !== LANG_PREF) {
    try { localStorage.setItem("gitgit:langPref", st.lang); } catch {}
    location.reload(); /* LANG is boot-time, same as web settings */
  }
};
async function nativeLogout() {
  const lr = await fetchTimeout("/api/auth/logout", { method: "POST" }, 8000).catch(() => null);
  if (!lr || !lr.ok) { toast(T.logoutFail); return; }
  const ld = await lr.json().catch(() => null);
  if (ld?.revoke_failed) setTimeout(() => toast(T.revokeFailed), 300);
  clearPending(); authEpoch++;
  auth.user = null; auth.starred = new Set();
  followingSet.clear(); persistPrefs();
  if (profileCtx?.data) { profileCtx.data.is_following = false; profileCtx.data.is_self = false; profileCtx.fetchedAt = 0; }
  repaintAuthControls(); renderAuthBtn();
  document.querySelectorAll(".card[data-full]").forEach((c) => refreshStarBtn(c));
  markFeedDirty();
}
function openSettings() {
  if (openNativeSettings("settings")) return; /* v274 shell: native page */
  renderSettings(null);
  showView("settings");
  pushRoute("/settings");
  settingsEl.scrollTop = 0;
}
/* v288 B2 settings sub-page: null = full settings; qr / review /
   trTest / blocked render ONLY that block under its own title. */
let settingsSection = null;
const SETTINGS_SECTIONS = ["qr", "trTest", "blocked", ...(LEGACY_NATIVE_FEATURES ? ["review", "selftrack"] : [])];
/* v418 self-tracking page: a Settings sub-page (same grouped-card
   system, works in the Android shell too since it is a content
   surface, not a native prefs page). Data lives in selftrack.js. */
function openSelfTrack() {
  if (!LEGACY_NATIVE_FEATURES) return openSettings();
  renderSettings("selftrack");
  showView("settings");
  pushRoute("/settings?section=selftrack");
  settingsEl.scrollTop = 0;
}
function renderSettings(section) {
  if (section !== undefined)
    settingsSection = SETTINGS_SECTIONS.includes(section) ? section : null;
  /* v289 B2: a review deep link can land before auth resolves —
     keep the section while identity is unknown, but once auth is
     ready a non-owner gets full settings, never an empty review
     sub-page. Boot re-renders with the section after auth. */
  const sec = settingsSection === "review" && auth.state === "ready" &&
    auth.user?.id !== OWNER_UID ? null : settingsSection;
  const secTitle = sec === "qr" ? T.qrTitle
    : sec === "review" ? T.reviewTitle
    : sec === "blocked" ? T.blockedManage
    : sec === "trTest" ? T.trSettings
    : sec === "selftrack" ? (LANG === "zh" ? "自我追踪" : "Self-tracking")
    : T.settings;
  const focusCap = currentView === "settings" ? captureFocus(settingsEl) : null; /* v183 */
  settingsEl.innerHTML = `
  <div class="settings-wrap page-shell">
    ${pageShell({ title: secTitle, backId: "settingsBack", wrap: false })}
    ${window.GitgitAndroid ? "" : `<h3 class="settings-title">${T.apkEntry}</h3>
    <div class="settings-card settings-apk">${apkDownloadHTML()}</div>`}
    <h3 class="settings-title">${T.appearance}</h3>
    <div class="settings-card"><div class="segmented" role="group" aria-label="${T.appearance}">${[["system",T.themeSystem],["light",T.themeLight],["dark",T.themeDark]].map(([id,label])=>`<button data-theme="${id}" class="${themePref()===id?"active":""}" aria-pressed="${themePref()===id}">${label}</button>`).join("")}</div></div>
    <h3 class="settings-title">${T.uiLanguage}</h3>
    <div class="settings-card"><div class="segmented" role="group" aria-label="${T.uiLanguage}">${[["system",T.trSystem],["zh","中文"],["en","English"]].map(([id,label])=>`<button data-uilang="${id}" class="${LANG_PREF===id?"active":""}" aria-pressed="${LANG_PREF===id}">${label}</button>`).join("")}</div></div>
    <h3 class="settings-title" data-sec="trTest">${T.trSettings}</h3>
    <div class="settings-card" data-sec="trTest">
      <div class="settings-row settings-switch-row"><span>${T.trSettings}</span>
        <button class="switch${trSettings().auto ? " on" : ""}" id="trAutoSwitch" role="switch" aria-checked="${trSettings().auto}" aria-label="${T.trSettings}"><span class="switch-knob"></span></button></div>
      <div class="settings-row settings-switch-row"><span>${LANG === "zh" ? "自动翻译完整 README" : "Auto-translate full README"}</span>
        <button class="switch${trSettings().autoFull ? " on" : ""}" id="trAutoFullSwitch" role="switch" aria-checked="${trSettings().autoFull}" aria-label="${LANG === "zh" ? "自动翻译完整 README" : "Auto-translate full README"}"><span class="switch-knob"></span></button></div>
      <p class="legal rec-note">${LANG === "zh"
        ? "默认关：展开完整 README 后点「翻译全文」才翻译；有官方中文版时直接显示官方中文。"
        : "Off by default: tap Translate full README after expanding; an official localized README is shown as-is."}</p>
      <div class="segmented lang-grid" role="group" aria-label="${T.trTarget}">
        ${[["system", T.trFollowUi], ["zh", "中文"], ["en", "English"], ["ja", "日本語"], ["ko", "한국어"], ["es", "Español"], ["fr", "Français"], ["de", "Deutsch"], ["ru", "Русский"]].map(([id, label]) =>
          `<button data-trtarget="${id}" class="${trSettings().target === id ? "active" : ""}" aria-pressed="${trSettings().target === id}">${label}</button>`).join("")}
      </div>
      <div class="segmented" role="group" aria-label="${LANG === "zh" ? "翻译服务商" : "Translation provider"}">
        ${[["auto", LANG === "zh" ? "内置自动" : "Built-in"], ["custom", LANG === "zh" ? "自定义服务商" : "Custom provider"]].map(([id, label]) =>
          `<button data-trprovider="${id}" class="${trSettings().provider === id ? "active" : ""}" aria-pressed="${trSettings().provider === id}">${label}</button>`).join("")}
      </div>
      ${trSettings().provider === "custom" || sec === "trTest" ? `
      <label class="settings-field"><span>API ${LANG === "zh" ? "地址" : "URL"} (OpenAI ${LANG === "zh" ? "兼容" : "compatible"})</span>
        <input id="trCustomUrl" type="url" inputmode="url" placeholder="https://api.example.com/v1" value="${esc(trSettings().customUrl)}"></label>
      <label class="settings-field"><span>${LANG === "zh" ? "模型" : "Model"}</span>
        <input id="trCustomModel" type="text" placeholder="gpt-4o-mini" value="${esc(trSettings().customModel)}"></label>
      <label class="settings-field"><span>API Key</span>
        <input id="trCustomKey" type="password" autocomplete="off" placeholder="sk-…" value="${esc(trSettings().customKey)}"></label>
      <button class="settings-row-btn" id="trCustomTest">${LANG === "zh" ? "保存并测试" : "Save and test"}</button>
      <p class="legal rec-note">${LANG === "zh" ? "Key 只存在这台设备，浏览器直连你填的服务商，不经过本站服务器；失败自动回退内置翻译。" : "Key stays on this device; your browser calls the provider directly, never via our server. Failures fall back to built-in."}</p>` : ""}
    </div>
    <h3 class="settings-title">${T.topChannels}</h3>
    <div class="settings-card">
      <div class="partition-grid" role="group" aria-label="${T.topChannels}">
        ${CHANNEL_IDS.map((id) => { const core = CORE_CHANNEL_IDS.includes(id);
          const on = visibleChannels().includes(id);
          return `<button class="partition-chip${on ? " on" : ""}" data-topchan="${id}" aria-pressed="${on}" ${core ? "disabled" : ""}>${esc(T.channels[id] || id)}</button>`; }).join("")}
      </div>
      <p class="legal rec-note">${T.topChannelsNote}</p>
    </div>
    <h3 class="settings-title">${T.recTitle}</h3>
    <div class="settings-card">
      <div class="settings-row settings-switch-row"><span>${LANG === "zh" ? "个性化推荐" : "Personalized recommendations"}</span>
        <button class="switch${recPrefs.personalized ? " on" : ""}" id="recPersonalizedSwitch" role="switch" aria-checked="${recPrefs.personalized}" aria-label="${LANG === "zh" ? "个性化推荐" : "Personalized recommendations"}"><span class="switch-knob"></span></button></div>
      <p class="legal rec-note">${LANG === "zh" ? "关掉后不再记录口味，排序只看热度、新鲜度和探索。口味只存在这台设备，不上传。" : "Off stops taste learning; ranking uses heat, freshness and exploration only. Taste never leaves this device."}</p>
      ${(() => {
        const top = (m, n) => Object.entries(m).filter(([, v]) => v > 0.3)
          .sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
        const langs = top(langPref, 4), topics = top(topicPref, 6);
        return (langs.length || topics.length)
          ? `<div class="settings-row"><span>${LANG === "zh" ? "你的口味" : "Your taste"}</span></div>
             <div class="partition-grid">${[...new Map([...langs, ...topics]
               .map((k) => [k.toLowerCase(), k])).values()].map((k) =>
               `<span class="partition-chip on" title="${esc(k)}"><span class="chip-label">${esc(k)}</span></span>`).join("")}</div>`
          : `<p class="legal rec-note">${LANG === "zh" ? "还没摸清你的口味，先选几个感兴趣的方向，或者正常刷，星标和停留都会慢慢学。" : "No taste profile yet — pick a few interests, or just browse; stars and dwell teach it."}</p>`;
      })()}
      <div class="settings-row"><span>${LANG === "zh" ? "感兴趣的方向" : "Interests"}</span></div>
      <div class="partition-grid" role="group" aria-label="${LANG === "zh" ? "感兴趣的方向" : "Interests"}">
        ${[["ai", "AI"], ["self-hosted", LANG === "zh" ? "自托管" : "Self-hosted"],
           ["developer-tools", LANG === "zh" ? "开发工具" : "Dev tools"],
           ["rust", "Rust"], ["python", "Python"], ["typescript", "TypeScript"],
           ["design", LANG === "zh" ? "设计" : "Design"], ["game", LANG === "zh" ? "游戏" : "Games"]]
          .map(([k, label]) => { const on = (topicPref[k] || 0) >= 1.5;
            return `<button class="partition-chip${on ? " on" : ""}" data-interest="${k}" aria-pressed="${on}">${label}</button>`; }).join("")}
      </div>
      ${(() => { /* v297 manual taste sliders (抖音式手动调节) */
        const merged = new Map();
        for (const [k, v] of [...Object.entries(topicPref), ...Object.entries(langPref)])
          if (Math.abs(v) > Math.abs(merged.get(k) || 0)) merged.set(k, v);
        const rows = [...merged.entries()].filter(([, v]) => Math.abs(v) > 0.3)
          .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 8);
        if (!rows.length) return "";
        return `<div class="settings-row"><span>${LANG === "zh" ? "手动调节口味" : "Tune your taste"}</span></div>` +
          rows.map(([k, v]) => `<label class="taste-row"><span class="taste-name">${esc(k)}</span>
            <input type="range" min="-5" max="8" step="0.5" value="${v}" data-taste="${esc(k)}" aria-label="${esc(k)}">
            <span class="taste-val">${v > 0 ? "+" : ""}${Math.round(v * 10) / 10}</span></label>`).join("") +
          `<p class="legal rec-note">${LANG === "zh" ? "往右多推这类，往左少推，拉到最左基本不推。改完返回主页生效。" : "Right: more like this. Left: less. Applies back on the feed."}</p>`;
      })()}
      <div class="settings-row"><span>${LANG === "zh" ? "关键词屏蔽" : "Blocked keywords"}</span></div>
      <form class="kw-block-form" id="kwBlockForm">
        <input id="kwBlockInput" type="text" maxlength="40" placeholder="${LANG === "zh" ? "输入不想看的词，如 crypto" : "Word you never want, e.g. crypto"}" aria-label="${LANG === "zh" ? "关键词屏蔽" : "Blocked keywords"}">
        <button class="copy-btn" type="submit">${LANG === "zh" ? "屏蔽" : "Block"}</button>
      </form>
      ${[...blockedKeywords].length ? `<div class="partition-grid">${[...blockedKeywords].map((k) =>
        `<button class="partition-chip on" data-unblock-kw="${esc(k)}" title="${LANG === "zh" ? "点按解除屏蔽" : "Tap to unblock"}"><span class="chip-label">${esc(k)} ×</span></button>`).join("")}</div>`
        : `<p class="legal rec-note">${LANG === "zh" ? "屏蔽的词命中的项目不再出现在信息流，只存在这台设备。" : "Matching repos leave your feed. Stored only on this device."}</p>`}
      ${[["explore", T.recExplore], ["fresh", T.recFresh], ["personal", T.recPersonal]].map(([key, label]) => `
      <div class="settings-row"><span>${label}</span></div>
      <div class="segmented" role="group" aria-label="${label}">
        ${[[0, T.recLow], [1, T.recStd], [2, T.recHigh]].map(([v, l]) =>
          `<button data-rec="${key}:${v}" class="${recPrefs[key] === v ? "active" : ""}" aria-pressed="${recPrefs[key] === v}">${l}</button>`).join("")}
      </div>`).join("")}
      <button class="settings-row-btn" id="settingsRecReset">${T.recReset}</button>
      <p class="legal rec-note">${T.recNote}</p>
    </div>
    ${LEGACY_NATIVE_FEATURES ? `
    <h3 class="settings-title" data-sec="selftrack">${LANG === "zh" ? "自我追踪" : "Self-tracking"}</h3>
    <div class="settings-card" data-sec="selftrack">
      <div class="settings-row settings-switch-row"><span>${LANG === "zh" ? "自我追踪" : "Self-tracking"}</span>
        <button class="switch${window.GitGitSelfTrack?.enabled() ? " on" : ""}" id="selfTrackSwitch" role="switch" aria-checked="${!!window.GitGitSelfTrack?.enabled()}" aria-label="${LANG === "zh" ? "自我追踪" : "Self-tracking"}"><span class="switch-knob"></span></button></div>
      <p class="legal rec-note">${LANG === "zh"
        ? "默认开。只在这台设备上记你看过的项目和星标、复刻、评论、关注，搜索只记次数；不上传，运营看不到。关掉即停记，已有记录保留还是清空由你选。"
        : "On by default. Records repos you viewed and your stars, forks, comments and follows on this device only; searches are counted, never stored. Nothing is uploaded. Turning it off stops recording; you choose whether to keep or clear existing records."}</p>
      ${sec === "selftrack" ? `<div id="selfTrackPage"></div>`
        : `<button class="settings-row-btn" id="settingsSelfTrack">${LANG === "zh" ? "查看我的追踪" : "View my tracking"}<span class="chev" aria-hidden="true">›</span></button>`}
    </div>
    ` : ""}
    <h3 class="settings-title">${T.account}</h3>
    <div class="settings-card">
      ${auth.user
        ? `<div class="settings-row">${avatarHTML(auth.user.login, auth.user.avatar, "avatar-settings")}<span>@${esc(auth.user.login)}</span></div>
           <button class="settings-row-btn" id="settingsReauthorize">${T.reauthorize}</button>
           <button class="settings-row-btn row-danger" id="settingsLogout">${T.logout}</button>`
        : auth.state !== "ready"
          /* audit P1: unknown is not "未登录" — say checking, offer re-check */
          ? `<div class="settings-row" aria-busy="true"><span class="spinner"></span><span>${T.loginLoading}</span></div>
             <button class="settings-row-btn" id="settingsAuthRetry">${T.loginRetry}</button>`
          : `<div class="settings-row"><span>${T.notLoggedIn}</span></div>
             <button class="settings-row-btn row-primary" id="settingsLogin">${T.loginBtn}</button>`}
    </div>
    <h3 class="settings-title" data-sec="blocked">${T.blockedManage}</h3>
    <div class="settings-card" data-sec="blocked">
      ${[...blockedAuthors].map((login) =>
        `<div class="settings-row"><span>@${esc(login)}</span>
         <button class="copy-btn" data-unblock="${esc(login)}">${T.restore}</button></div>`).join("")
        || emptyState(ICONS.person, T.blockedEmpty)}
      ${notInterested.size ? `<button class="settings-row-btn" id="settingsClearNI">${T.notInterested} · ${T.clearAll}</button>` : ""}
    </div>
    <h3 class="settings-title">${window.GitgitAndroid ? T.guide : `${T.apkEntry} / ${T.guide}`}</h3>
    <div class="settings-card">
      ${window.GitgitAndroid ? "" : `<button class="settings-row-btn" id="settingsInstall">${ICONS.download}<span>${T.apkEntry}</span></button>`}
      <button class="settings-row-btn" id="settingsGuide">${ICONS.book}${T.guide}</button>
    </div>
    <h3 class="settings-title" data-sec="qr">${T.qrTitle}</h3>
    <div class="settings-card" data-sec="qr">${qrBlock(false)}</div>
    ${LEGACY_NATIVE_FEATURES && auth.user?.id === OWNER_UID ? `
    <h3 class="settings-title" data-sec="review">${T.reviewTitle}</h3>
    <div class="settings-card" id="reviewCard" data-sec="review">
      <button class="settings-row-btn" id="settingsReview">${T.reviewLoad}</button>
    </div>` : ""}
    <h3 class="settings-title">${T.about}</h3>
    <div class="settings-card settings-about">
      <p>${T.aboutWhat}</p>
      <p>${T.aboutHow}</p>
      ${apkDownloadHTML("apk-download-about")}
      <p class="legal">${T.statsNote}</p>
      <p class="legal">${T.disclaimer}</p>
      <p class="legal">© 2026 songsong · 保留所有权利。不授权 Anthropic, PBC 及其关联方抓取或使用本站内容（参照 MITNC-1.0）。</p>
      <p class="legal">${T.languageNote}</p>
      <p class="legal">${T.shortcuts}</p>
    </div>
    <h3 class="settings-title" data-sec="changelog">${T.changelog}</h3>
    <div class="settings-card settings-changelog" data-sec="changelog" id="changelogCard">
      <p class="legal" aria-busy="true">${T.changelogLoading}</p>
    </div>
  </div>`;
  /* v288 B2: sub-page keeps only its block; everything else
     (including unmarked blocks) is removed from layout.
     v289: the section's own <h3> also hides — the page-shell
     head already carries that title, showing both duplicated
     it. Visible result: head title + exactly one card. (The
     [hidden] cascade fix lives in styles.css v289: the card's
     display:flex used to override the hidden attribute.) */
  if (sec) settingsEl.querySelectorAll(".settings-wrap > *").forEach((el) => {
    if (el.classList.contains("page-shell-head")) return;
    if (el.dataset.sec !== sec) el.hidden = true;
    else if (el.classList.contains("settings-title")) el.hidden = true;
  });
  applyQrSquircle(settingsEl);
  loadChangelog(settingsEl); /* v298 changelog in place, all platforms */
  wireSegmented(settingsEl, "settings");
  settingsEl.querySelectorAll("[data-uilang]").forEach((b)=>b.addEventListener("click",()=>{try{localStorage.setItem("gitgit:langPref",b.dataset.uilang)}catch{} location.reload();}));
  settingsEl.querySelectorAll("[data-theme]").forEach((b) => b.addEventListener("click", () => { applyTheme(b.dataset.theme); renderSettings(); }));
  $("#settingsBack")?.addEventListener("click", () => goBackInApp()); /* v287 A07 */
  $("#settingsLogin")?.addEventListener("click", () => { savePending("settings"); openLoginSheet(null, "settings"); });
  $("#settingsAuthRetry")?.addEventListener("click", async (e) => {
    e.currentTarget.disabled = true;
    e.currentTarget.setAttribute("aria-busy", "true");
    authFailAt = 0; /* audit P1: bypass degraded cache, real re-check */
    await loadAuth(true).catch(() => {});
    if (currentView === "settings") renderSettings();
  });
  $("#trAutoSwitch")?.addEventListener("click", () => {
    const cur = trSettings();
    store.set("trSettings", { ...cur, auto: !cur.auto });
    bumpTrEpoch(); /* v187 queued jobs must not backfill after off */
    renderSettings();
    markFeedDirty();
  });
  $("#trAutoFullSwitch")?.addEventListener("click", () => {
    const cur = trSettings();
    store.set("trSettings", { ...cur, autoFull: !cur.autoFull });
    _trCache = null;
    renderSettings();
  });
  settingsEl.querySelectorAll("[data-trtarget]").forEach((b) =>
    b.addEventListener("click", () => {
      store.set("trSettings", { ...trSettings(), target: b.dataset.trtarget });
      bumpTrEpoch(); /* v187 cache-poison guard */
      renderSettings();
      markFeedDirty(); /* v183 was background loadFeed under settings */
    }));
  settingsEl.querySelectorAll("[data-trprovider]").forEach((b) =>
    b.addEventListener("click", () => {
      store.set("trSettings", { ...trSettings(), provider: b.dataset.trprovider });
      _trCache = null; bumpTrEpoch(); renderSettings(); markFeedDirty();
    }));
  $("#trCustomTest")?.addEventListener("click", async (e) => {
    const url = $("#trCustomUrl")?.value.trim() || "";
    const model = $("#trCustomModel")?.value.trim() || "";
    const key = $("#trCustomKey")?.value.trim() || "";
    store.set("trSettings", { ...trSettings(), provider: "custom",
      customUrl: url, customModel: model, customKey: key });
    _trCache = null; bumpTrEpoch();
    e.currentTarget.disabled = true;
    try {
      const out = await customTranslate("Hello, open source world", "en",
        { base: "zh", code: "zh-CN" });
      toast((LANG === "zh" ? "自定义翻译可用：" : "Custom works: ") + out.slice(0, 40));
      markFeedDirty();
    } catch {
      toast(LANG === "zh" ? "自定义服务商没通，已保存，翻译会自动回退内置"
        : "Custom provider unreachable; saved, built-in fallback stays on");
    } finally { e.currentTarget.disabled = false; }
  });
  settingsEl.querySelectorAll("[data-rec]").forEach((b) =>
    b.addEventListener("click", () => {
      const [key, v] = b.dataset.rec.split(":");
      recPrefs[key] = Number(v);
      store.set("recPrefs", recPrefs);
      renderSettings();
      markFeedDirty(); /* v183 was background loadFeed under settings */
    }));
  $("#recPersonalizedSwitch")?.addEventListener("click", () => {
    recPrefs.personalized = !recPrefs.personalized;
    store.set("recPrefs", recPrefs);
    renderSettings(); markFeedDirty();
  });
  settingsEl.querySelectorAll("[data-interest]").forEach((b) =>
    b.addEventListener("click", () => {
      const k = b.dataset.interest;
      if ((topicPref[k] || 0) >= 1.5) delete topicPref[k];
      else topicPref[k] = 2;
      persistPrefs(); renderSettings(); markFeedDirty();
    }));
  settingsEl.querySelectorAll("[data-taste]").forEach((r) =>
    r.addEventListener("input", () => { /* v297 manual taste slider */
      const k = r.dataset.taste, v = Number(r.value);
      if (k in topicPref) topicPref[k] = v;
      if (k in langPref) langPref[k] = v;
      const val = r.parentElement?.querySelector(".taste-val");
      if (val) val.textContent = (v > 0 ? "+" : "") + v;
      persistPrefs(); markFeedDirty();
    }));
  $("#kwBlockForm")?.addEventListener("submit", (e) => { /* v297 keyword block */
    e.preventDefault();
    const input = $("#kwBlockInput");
    const kw = (input?.value || "").trim().toLowerCase().slice(0, 40);
    if (!kw) return;
    addCappedSet(blockedKeywords, kw, 100);
    persistPrefs(); renderSettings(); markFeedDirty();
  });
  settingsEl.querySelectorAll("[data-unblock-kw]").forEach((b) =>
    b.addEventListener("click", () => {
      blockedKeywords.delete(b.dataset.unblockKw);
      persistPrefs(); renderSettings(); markFeedDirty();
    }));
  settingsEl.querySelectorAll("[data-topchan]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.dataset.topchan;
      if (CORE_CHANNEL_IDS.includes(id)) return;
      const hidden = new Set(store.getArray("hiddenChannels"));
      if (hidden.has(id)) hidden.delete(id); else hidden.add(id);
      store.set("hiddenChannels", [...hidden]);
      renderChannels(); renderSettings();
    }));
  $("#settingsRecReset")?.addEventListener("click", () => {
    for (const o of [langPref, topicPref, authorPref])
      for (const k of Object.keys(o)) delete o[k];
    persistPrefs(); renderSettings();
    markFeedDirty();
  });
  $("#settingsSelfTrack")?.addEventListener("click", () => openSelfTrack());
  if (sec === "selftrack") {
    const mountEl = $("#selfTrackPage");
    if (mountEl) window.GitGitSelfTrack?.mount(mountEl, {
      zh: LANG === "zh", channelLabels: T.channels, toast,
      onChange: () => renderSettings("selftrack"),
      confirmSheet: (title) => new Promise((resolve) => {
        openSheet(`
          <h2>${esc(title)}</h2>
          <div class="sheet-actions">
            <button class="btn danger-ghost" id="stConfirmYes">${LANG === "zh" ? "确定删除" : "Delete"}</button>
            <button class="btn ghost" id="sheetLater">${T.cancel}</button>
          </div>`);
        $("#sheetLater")?.addEventListener("click", () => { closeSheet(); resolve(false); });
        $("#stConfirmYes")?.addEventListener("click", () => { closeSheet(); resolve(true); });
      }),
    });
  }
  $("#selfTrackSwitch")?.addEventListener("click", () => {
    const st = window.GitGitSelfTrack;
    if (!st) return;
    if (!st.enabled()) {
      st.setEnabled(true, false).then(() => renderSettings());
      return;
    }
    /* v418 turning off: stop recording either way; existing data
       is the user's call — keep it or clear it, asked explicitly. */
    openSheet(`
      <h2>${LANG === "zh" ? "关掉自我追踪" : "Turn off self-tracking"}</h2>
      <p>${LANG === "zh"
        ? "关掉后立刻停记。已经记下的记录怎么办？"
        : "Recording stops immediately. What about records already on this device?"}</p>
      <div class="sheet-actions">
        <button class="btn primary" id="stOffKeep">${LANG === "zh" ? "关掉，保留已有记录" : "Turn off, keep records"}</button>
        <button class="btn danger-ghost" id="stOffClear">${LANG === "zh" ? "关掉并清空记录" : "Turn off and clear records"}</button>
        <button class="btn ghost" id="sheetLater">${T.cancel}</button>
      </div>`);
    $("#sheetLater")?.addEventListener("click", closeSheet);
    $("#stOffKeep")?.addEventListener("click", async () => {
      await st.setEnabled(false, false); closeSheet(); renderSettings();
    });
    $("#stOffClear")?.addEventListener("click", async () => {
      await st.setEnabled(false, true); closeSheet(); renderSettings();
      toast(LANG === "zh" ? "已关掉并清空" : "Off and cleared");
    });
  });
  $("#settingsReview")?.addEventListener("click", async () => {
    const card = $("#reviewCard");
    try {
      const res = await fetchTimeout("/api/comments?held=1", {}, 9000);
      const data = await res.json();
      card.innerHTML = (data.held_total > (data.held?.length || 0)
        ? `<div class="settings-row"><span>${LANG === "zh" ? `待审核 ${data.held_total} 条` : `${data.held_total} awaiting review`}</span></div>` : "") +
        (data.held?.length ? data.held.map((c) => `
        <div class="settings-row"><span>@${esc(c.login)} · ${esc(c.repo)}<br>${esc(c.body)}</span></div>
        <div class="segmented">
          <button data-review="${c.id}:1" data-review-repo="${esc(c.repo)}">${T.reviewApprove}</button>
          <button data-review="${c.id}:0" data-review-repo="${esc(c.repo)}">${T.commentDelete}</button>
        </div>`).join("") : `<div class="settings-row"><span>${T.reviewEmpty}</span></div>`); /* v290 P2: empty queue in words, not a bare check */
      card.querySelectorAll("[data-review]").forEach((b) => b.addEventListener("click", async () => {
        const [id, approve] = b.dataset.review.split(":");
        await mutationFetch("/api/comments",
          { action: "review", id: Number(id), approve: approve === "1" });
        /* v182: approved/rejected comment changes counts now */
        delete commentCountCache[(b.dataset.reviewRepo || "").toLowerCase()];
        persistCommentCounts(); paintCommentCounts();
        renderSettings();
      }));
    } catch { /* owner only; silent */ }
  });
  $("#settingsInstall")?.addEventListener("click", () => openInstallSheet());
  $("#settingsGuide")?.addEventListener("click", () => openGuide());
  settingsEl.querySelectorAll("[data-unblock]").forEach((b) =>
    b.addEventListener("click", () => {
      blockedAuthors.delete(b.dataset.unblock); persistPrefs(); renderSettings();
      markFeedDirty(); /* v183 */
    }));
  $("#settingsClearNI")?.addEventListener("click", () => {
    notInterested.clear(); persistPrefs(); renderSettings();
    markFeedDirty(); /* v183 */
  });
  $("#settingsReauthorize")?.addEventListener("click", () => openLoginSheet(null, "reauthorize"));
  $("#settingsLogout")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    if (btn.disabled) return;
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    const lr = await fetchTimeout("/api/auth/logout", { method: "POST" }, 8000).catch(() => null);
    /* audit P1: a failed logout must not clear local state or pose
       as success — the session cookie may still be valid, so keep
       user/starred/following and say it failed. Only a confirmed
       server logout clears local state below. */
    if (!lr || !lr.ok) {
      btn.disabled = false;
      btn.removeAttribute("aria-busy");
      toast(T.logoutFail);
      return;
    }
    const ld = await lr.json().catch(() => null);
    /* v184 consume revoke_failed: local sign-out happened, but a
       failed GitHub revocation must be said out loud. */
    if (ld?.revoke_failed) setTimeout(() => toast(T.revokeFailed), 300);
    clearPending();
    authEpoch++; /* v187 */
    auth.user = null;
    auth.starred = new Set();
    followingSet.clear(); persistPrefs(); /* v180 logout clears follow state */
    if (profileCtx?.data) { profileCtx.data.is_following = false; profileCtx.data.is_self = false; profileCtx.fetchedAt = 0; }
    repaintAuthControls(); /* v190 logout repaints + too */
    renderAuthBtn();
    document.querySelectorAll(".card[data-full]").forEach((c) => refreshStarBtn(c));
    renderSettings();
    markFeedDirty(); /* v183 starred/following exclusions changed */
  });
  restoreFocus(settingsEl, focusCap); /* v183 */
  /* v288 B2 auto-trigger on explicit sub-page entry only:
     review loads its queue, trTest runs save-and-test when the
     custom fields are filled (empty fields wait for the user). */
  /* v290 P2: auto-load on ANY review sub-page render — the
     auth-landing re-render passes section=undefined, which used
     to strand the queue behind its own button on cold links. */
  if (sec === "review")
    $("#settingsReview")?.click();
  if (section !== undefined && sec === "trTest" &&
      $("#trCustomUrl")?.value.trim() && $("#trCustomModel")?.value.trim() &&
      $("#trCustomKey")?.value.trim())
    $("#trCustomTest")?.click();
}


/* news （资讯） ---------- */
let newsCache = null, newsCacheAt = 0, newsCachePartial = false; /* v191 */
const newsRatio = () => {
  const r = store.get("newsRatio", 0.12);
  return Number.isFinite(r) ? Math.max(0.03, Math.min(0.3, r)) : 0.12;
};
function tuneNewsRatio(delta) {
  store.set("newsRatio", Math.max(0.03, Math.min(0.3, newsRatio() + delta)));
}
/* v122 news content cleaning ONE system: RSS raw text (HN */
function cleanNewsSummary(t) {
  return String(t || "")
    .replace(/Article URL:\s*\S+/gi, " ")
    .replace(/Comments URL:\s*\S+/gi, " ")
    .replace(/#?\s*Comments:\s*\d+/gi, " ")
    .replace(/Points:\s*\d+/gi, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\s*\[(?:\.\.\.|…)\]\s*$/, "")
    .replace(/\s+/g, " ").trim();
}
/* v178: article fetch carries the list-issued HMAC signature. */
const newsArticleUrl = (it) =>
  `/api/news?article=${encodeURIComponent(it.url)}&exp=${it.exp || 0}&sig=${it.sig || ""}`;
/* v260 news article cache+inflight shared rail/sheet */
const newsArtCache=new Map();
function fetchNewsArticle(it){const u=newsArticleUrl(it);if(!newsArtCache.has(u)){const p=fetchTimeout(u,{},10000).then(r=>{if(!r.ok)throw new Error("article "+r.status);return r.json();});newsArtCache.set(u,p);p.catch(()=>newsArtCache.delete(u));if(newsArtCache.size>40)newsArtCache.delete(newsArtCache.keys().next().value);}return newsArtCache.get(u);}
let newsFailAt = 0, newsPromise = null; /* v183 negative cache + single-flight */
let newsState = { kind: "idle", at: 0 }; /* v411 ok|partial|stale|error */
let newsFullAt = 0, newsForce = false, newsNoticeKey = "";
let newsNoticeExplicit = false; /* v434 background news failure never toasts */
/* v411 (#96): last-known-good survives reloads. Only a non-empty
   success replaces it; empty/partial/error responses keep serving
   the previous list instead of blanking the channel. */
function hydrateNewsLkg() {
  if (newsCache) return;
  const saved = store.getObject("newsLkg");
  if (Array.isArray(saved.items) && saved.items.length &&
      saved.items.every((n) => n && n.kind === "news" &&
        typeof n.url === "string" && safeHref(n.url) &&
        typeof n.title === "string" && n.title.trim())) {
    newsCache = saved.items.slice(0, 48).map((n) => ({ ...n,
      category: ["tech","opensource","product","community","welfare"].includes(n.category)
        ? n.category : (n.source === "Hacker News" || n.source === "V2EX" ? "community" : "tech"),
      lang: n.lang === "zh" ? "zh" : "en" }));
    newsCacheAt = Number.isFinite(saved.at) ? saved.at : 0;
    newsFullAt = Number.isFinite(saved.fullAt) ? saved.fullAt
      : (saved.partial === true ? 0 : newsCacheAt);
    newsCachePartial = saved.partial === true;
    newsState = { kind: "stale", at: newsFullAt || newsCacheAt };
  }
}
/* Partial merge by source coverage, not by list length: fresh
   items win, previous items from sources absent in this response
   (the unavailable ones) are kept, deduped, newest first, capped.
   Equal-size or larger partial responses must not drop them. */
function mergeNewsPartial(fresh, prev) {
  const freshSources = new Set(fresh.map((n) => n.source || n.owner));
  const seen = new Set(fresh.map((n) => n.full_name));
  const kept = (prev || [])
    .filter((n) => !seen.has(n.full_name) &&
      !freshSources.has(n.source || n.owner))
    .sort((a, b) => (b.published || 0) - (a.published || 0));
  return [...fresh, ...kept].slice(0, 48);
}
function newsClock(at) {
  if (!at) return "";
  const d = new Date(at), today = new Date();
  const hm = d.toLocaleTimeString(LANG === "zh" ? "zh-CN" : "en-US",
    { hour: "2-digit", minute: "2-digit", hour12: false });
  return d.toDateString() === today.toDateString() ? hm
    : `${d.toLocaleDateString(LANG === "zh" ? "zh-CN" : "en-US")} ${hm}`;
}
/* Stale/partial is visible, once per state, only on the news
   channel: a short non-blocking notice, never a body-wide pill.
   The time shown is the last FULL update, so a mixed partial
   list never masquerades as fresh. */
function showNewsStateNotice() {
  /* v434 partial/stale is background state, not an interruption:
     only an explicit refresh (PTR / retap / retry) surfaces it,
     once. Entry, prewarm and background refresh stay silent. */
  if (!newsNoticeExplicit) return;
  newsNoticeExplicit = false;
  if (channel !== "news") return;
  const { kind, at } = newsState;
  /* v434 stale = refresh failed: the PTR/retap failure receipt
     already says it once; only partial adds information here. */
  if (kind !== "partial") return;
  const key = `${kind}:${at}`;
  if (key === newsNoticeKey) return;
  newsNoticeKey = key;
  toast(kind === "partial" ? T.newsPartial(newsClock(at))
    : T.newsStale(newsClock(at)));
}
function revalidateNews() {
  if (newsPromise) return newsPromise;
  newsPromise = (async () => {
    try {
      const res = await fetchTimeout("/api/news", {}, 10000);
      if (!res.ok) throw new Error("news failed " + res.status);
      const data = await res.json();
      if (!data || !Array.isArray(data.items)) throw new Error("news invalid");
      const fresh = data.items
        .filter((n) => n && typeof n.url === "string" && safeHref(n.url) &&
          typeof n.title === "string" && n.title.trim() &&
          typeof n.source === "string" && n.source.trim())
        .map((n) => ({
          kind: "news", full_name: "news/" + hashNum(n.url).toString(36), /* comment key is news:<hash>, see commentKey */
          owner: n.source, name: cleanNewsSummary(n.title), title: cleanNewsSummary(n.title), source: n.source,
          url: n.url, sig: n.sig || "", exp: n.exp || 0, /* v178 signed article fetch */
          article_ok: n.article_ok !== false, /* v184 consume article_ok */
          summary: cleanNewsSummary(n.summary), image: n.image, published: n.published,
          category: ["tech","opensource","product","community","welfare"].includes(n.category) ? n.category : "tech",
          lang: n.lang === "zh" ? "zh" : "en",
          stars: 0, forks: 0, topics: [], channels: ["news"],
        }));
      if (!fresh.length) throw new Error("news empty"); /* keep LKG */
      const partial = data.partial === true;
      newsCache = partial ? mergeNewsPartial(fresh, newsCache) : fresh;
      newsCacheAt = Date.now();
      if (!partial) newsFullAt = newsCacheAt;
      newsCachePartial = partial; /* v191 */
      newsFailAt = 0;
      newsState = { kind: partial ? "partial" : "ok",
        at: partial ? newsFullAt : newsCacheAt };
      store.set("newsLkg", { at: newsCacheAt, fullAt: newsFullAt,
        partial: newsCachePartial, items: newsCache });
    } catch {
      newsFailAt = Date.now();
      newsState = { kind: newsCache?.length ? "stale" : "error",
        at: newsFullAt || newsCacheAt };
      newsCache = newsCache || [];
    }
    showNewsStateNotice();
    return newsCache;
  })();
  return newsPromise.finally(() => { newsPromise = null; });
}
async function loadNews() {
  hydrateNewsLkg();
  const force = newsForce; newsForce = false;
  /* v191 partial list (some sources down) caches 60s, not 15min */
  if (!force && newsCache?.length &&
      Date.now() - newsCacheAt < (newsCachePartial ? 60000 : 900000)) {
    showNewsStateNotice();
    return newsCache;
  }
  /* v183 a failing /api/news must not be re-hit on every feed page:
     serve stale/empty for 60s after a failure. */
  if (!force && newsFailAt && Date.now() - newsFailAt < 60000) {
    showNewsStateNotice();
    return newsCache || [];
  }
  /* Expired LKG paints immediately; revalidation runs behind it
     and failure never clears the screen. Only a cold start (no
     LKG) or an explicit retry waits on the network. */
  if (!force && newsCache?.length) {
    showNewsStateNotice();
    revalidateNews();
    return newsCache;
  }
  return revalidateNews();
}
const NEWS_CAT = { tech: ["科技","Tech"], opensource: ["开源","Open source"],
  product: ["产品更新","Product"], community: ["社区","Community"], welfare: ["福利","Deals"] };
const newsCatLabel = (it) => (NEWS_CAT[it.category] || NEWS_CAT.tech)[LANG === "zh" ? 0 : 1];
function newsCardHTML(it) {
  const ageH = it.published ? Math.max(0, (Date.now() - it.published) / 3600000) : null;
  const when = ageH === null ? "" : ageH < 1
    ? (LANG === "zh" ? "刚刚" : "just now")
    : ageH < 24 ? (LANG === "zh" ? `${Math.floor(ageH)} 小时前` : `${Math.floor(ageH)}h ago`)
    : new Date(it.published).toLocaleDateString(LANG === "zh" ? "zh-CN" : "en-US"); /* v171 UI locale, not OS */
  /* v438 (#138): one title per story, media stage restored as a
     switchable card — cover image and smart plate swipe/auto-
     switch like project media; no cover means the smart plate
     is the stage. Fallback carries only the source, never a
     second copy of the title. Empty summary renders nothing. */
  const slides = carouselSlides(it);
  return `
  <div class="card-inner">
    <div class="media news-media" data-act="news" role="button" tabindex="0" aria-label="${esc(T.detailLabel)}">
      <div class="carousel">${slides.map((x, i) => slideHTML(x, i === 0, it)).join("")}</div>
      ${slides.length > 1 ? `<span class="media-badge">${esc(mediaKindLabel(slides[0]))}</span>
      <div class="carousel-dots">${slides.map((_, i) => `<span class="dot${i === 0 ? " on" : ""}"></span>`).join("")}</div>` : ""}
    </div>
    <div class="card-info news-info">
      <div class="meta-author news-source">
        ${avatarHTML(it.source, "")}
        <span class="news-source-name">${esc(it.source)}</span><span class="news-when">${esc(newsCatLabel(it))}${when ? " · " + esc(when) : ""}</span>
        ${trToggleHTML()}
      </div>
      <h2 class="repo-title news-title" data-act="news" role="button" tabindex="0">${esc(it.title)}</h2>
      ${it.summary ? `<p class="card-summary news-summary">${esc(it.summary)}</p>` : ""}
    </div>
  </div>
  <div class="rail-actions">
    ${LEGACY_NATIVE_FEATURES ? `<button class="rail-btn act-comment" aria-label="${T.comments}"><span class="circle"><span class="rail-icon">${ICONS.comment}</span></span><span class="label rail-count" data-comment-count="${esc(commentKey(it))}">${T.comments}</span></button>` : ""}
    <button class="rail-btn act-share" aria-label="${T.share}"><span class="circle"><span class="rail-icon">${ICONS.share}</span></span><span class="label">${T.share}</span></button>
  </div>`;
}
function openNewsPost(it) {
  tuneNewsRatio(0.01);
  if (hasDetailRail() && currentView === "home") { renderDetailRail(it); /* v260 */ $("#detailRail")?.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }); return; } /* v290 PR19: news too */
  const imgLabel = T.newsImage;
  const galleryHTML = (imgs) => imgs.length ? `<p class="sheet-label gallery-label">${imgLabel}</p>
    <div class="gallery news-gallery">${imgs.map((src) => `<figure class="gallery-item">
      <img src="${esc(mediaSrc(src))}" alt="" loading="eager" decoding="async"
        data-load="gallery" data-err="gallery">
      <figcaption>${imgLabel}</figcaption></figure>`).join("")}</div>` : "";
  openSheet(`
    <h2 class="detail-title" id="newsTitle">${esc(it.title)}</h2>
    <p class="detail-meta"><span class="detail-repo">${esc(it.source)}</span><span>${esc(newsCatLabel(it))}</span>${it.published ? `<span>${esc(relTime(it.published))}</span>` : ""}${trToggleHTML()}</p>
    <div id="newsGallery">${galleryHTML(it.image ? [it.image] : [])}</div>
    <p class="sheet-label" id="newsBodyLabel">${esc(LANG === "zh" ? "摘要" : "Summary")}</p>
    <div class="news-body" id="newsBody">
      ${it.summary ? `<p>${esc(it.summary)}</p>` : ""}
      <p class="news-loading"><span class="spinner"></span><span>${esc(T.newsLoading)}</span></p>
    </div>
    <div class="sheet-actions">
      <div class="detail-actions4 news-actions">
        ${LEGACY_NATIVE_FEATURES ? `<button class="btn primary" id="newsComment">${ICONS.comment}${T.comments}</button>` : ""}
        <button class="btn" id="newsShare">${ICONS.share}${T.share}</button>
        <button class="btn" id="newsLater">${ICONS.bookmark}${laterLabel(it)}</button>
      </div>
      <a class="news-read-small" href="${esc(safeHref(it.url))}" target="_blank" rel="noopener">${T.readOriginal}<span aria-hidden="true">›</span></a>
    </div>`, "detail");
  /* v209 news opens half-sheet detent v210 like project detail like project detail; drag up expands full, pull down collapses/closes */
  /* v232 carry the card's finished translation into detail */
  const cardEl = feedEl.querySelector(`.card[data-full="${CSS.escape(it.full_name)}"]`);
  const carry = (sel, el) => { const src = cardEl?.querySelector(sel);
    if (src?.dataset.trTranslated && el) { el.dataset.trOriginal = src.dataset.trOriginal || el.textContent;
      el.dataset.trTranslated = src.dataset.trTranslated; el.dataset.trState = "done";
      el.textContent = trShowOriginal() ? el.dataset.trOriginal : src.dataset.trTranslated;
      revealTrToggle(el); return true; } return false; };
  if (!carry(".news-title", $("#newsTitle"))) wireNewsZh($("#newsTitle"), it.title, false, 0);
  if (it.summary && !carry(".news-summary", $("#newsBody p"))) wireNewsZh($("#newsBody p"), it.summary, false, 0);
  /* Full text in-site: RSS only carries an excerpt ending in [...]; */
  /* v179: was an undefined identifier — mobile news detail threw
     after the sheet opened, killing body fetch + button wiring. */
  const newsToken = (openNewsPost._t = (openNewsPost._t || 0) + 1);
  const sheetId = sheetGen; /* v183 sheet identity */
  const bodyEl0 = $("#newsBody"), galEl0 = $("#newsGallery");
  if (it.article_ok === false) { /* v184 no doomed signed fetch */
    bodyEl0?.querySelector(".news-loading")?.remove();
    bodyEl0?.insertAdjacentHTML("beforeend", `<p class="list-note">${esc(T.newsNoArticle)}</p>`);
  } else fetchNewsArticle(it) /* v260 cached */
    .then((art) => {
      if (newsToken !== openNewsPost._t || sheetId !== sheetGen) return;
      const bodyEl = bodyEl0?.isConnected ? bodyEl0 : null;
      if (!bodyEl) return;
      const paras = art.paragraphs || [];
      if (paras.length) {
        const lbl = document.querySelector("#newsBodyLabel");
        if (lbl) lbl.textContent = T.newsBody; /* v232 正文 only when full text exists */
        bodyEl.innerHTML = paras.map((t) => `<p>${esc(t)}</p>`).join("");
        bodyEl.querySelectorAll("p").forEach((el, i) => wireNewsZh(el, paras[i], false, i ? 1 : 0));
      } else {
        /* audit P1: no full text = say so. The summary (already in
           the DOM) stays labeled by this note; the title must never
           be inserted as a body paragraph posing as the article. */
        bodyEl.querySelector(".news-loading")?.remove();
        bodyEl.insertAdjacentHTML("beforeend", `<p class="list-note">${esc(T.newsNoArticle)}</p>`);
      }
      const imgs = (art.images || []).filter(Boolean);
      const gal = galEl0?.isConnected ? galEl0 : null;
      if (gal && imgs.length > 1) gal.innerHTML = galleryHTML(imgs);
      else if (gal && !it.image && imgs.length) gal.innerHTML = galleryHTML(imgs);
      if (gal) wireGalleryImages(gal); /* v287 A23 news sheet */
    })
    .catch(() => {
      if (sheetId !== sheetGen || !bodyEl0?.isConnected) return;
      bodyEl0.querySelector(".news-loading")?.remove();
      /* audit P1: fetch failure is stated, summary is not the body */
      bodyEl0.insertAdjacentHTML("beforeend", `<p class="list-note">${esc(T.newsNoArticle)}</p>`);
    });
  wireGalleryImages(sheetBodyEl); /* v287 A23 news sheet cover */
  $("#newsComment")?.addEventListener("click", () => openComments(it));
  $("#newsShare")?.addEventListener("click", () => openNewsSharePreview(it));
  $("#newsLater")?.addEventListener("click", () => toggleLater(it));
}
/* Share cards, two types, preview first — never straight to the */
async function buildNewsPosterBlob(it) {
  const url = safeHref(it.url) || it.url;
  const pref = contentLang(), copy = posterCopy(pref);
  /* v218 QR short link: article URLs routinely exceed the QR
     byte capacity (216B) and made the whole poster fail; the
     short link resolves via ?n=<hash> against the news list */
  const qrUrl = `${location.origin}/?n=${hashNum(url).toString(36)}`;
  const canvas = document.createElement("canvas");
  canvas.width = 1080; canvas.height = 1440;
  const ctx = canvas.getContext("2d");
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  const grad = ctx.createLinearGradient(0, 0, 0, 1440);
  grad.addColorStop(0, "#242424"); grad.addColorStop(0.55, "#111111"); grad.addColorStop(1, "#111111");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 1080, 1440);
  drawLogoBadge(ctx, 72, 44);
  ctx.font = "600 30px 'IBM Plex Sans', 'PingFang SC', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillText(copy.brand, 72, 156);
  rr(72, 196, 936, 468, 32); ctx.save(); ctx.clip();
  ctx.fillStyle = "#2c2c2c"; ctx.fillRect(72, 196, 936, 468);
  let covered = false;
  if (it.image) {
    try {
      const img = new Image(); img.crossOrigin = "anonymous";
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { img.onload = img.onerror = null; img.src = ""; reject(new Error("news cover timeout")); }, 8000);
        img.onload = () => { clearTimeout(timer); resolve(); };
        img.onerror = () => { clearTimeout(timer); reject(new Error("news cover")); };
        img.src = mediaSrc(it.image);
      });
      const sc = Math.max(936 / img.naturalWidth, 468 / img.naturalHeight);
      const w = img.naturalWidth * sc, h = img.naturalHeight * sc;
      ctx.drawImage(img, 72 + (936 - w) / 2, 196 + (468 - h) / 2, w, h);
      covered = true;
    } catch { /* typographic fallback */ }
  }
  if (!covered) {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = "600 64px 'EB Garamond', Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText(it.source || "gitgit", 540, 448); ctx.textAlign = "left";
  }
  ctx.restore();
  rr(72, 196, 936, 468, 32);
  ctx.strokeStyle = "rgba(255,255,255,0.16)"; ctx.lineWidth = 2; ctx.stroke();
  /* v208 news share speaks the user's content language, same
     contract as the project poster: translate title+summary */
  let title = it.title, summary = it.summary || "";
  if (textLang(title) && textLang(title) !== pref) {
    try { title = await translateText(title, { prio: 0, target: pref }); } catch { /* keep */ }
  }
  if (summary && textLang(summary) && textLang(summary) !== pref) {
    try { summary = await translateText(summary, { prio: 0, target: pref }); } catch { /* keep */ }
  }
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = "600 34px 'IBM Plex Sans', 'PingFang SC', sans-serif";
  ctx.fillText(`${copy.newsTag} · ${it.source}`, 72, 748);
  ctx.fillStyle = "#fff";
  ctx.font = "800 54px 'IBM Plex Sans', 'PingFang SC', sans-serif";
  let y = wrapPosterText(ctx, title, 72, 824, 936, 70, 964);
  ctx.font = "500 38px 'IBM Plex Sans', 'PingFang SC', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  wrapPosterText(ctx, summary, 72, Math.max(y + 24, 1000), 600, 54, 1150);
  ctx.fillStyle = "#fff"; ctx.font = "700 36px 'IBM Plex Sans', 'PingFang SC', sans-serif";
  ctx.fillText(copy.scanNews, 72, 1288);
  ctx.font = "600 30px 'IBM Plex Sans', 'PingFang SC', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillText("gitgit.songsong.win", 72, 1340);
  await drawGitgitQR(ctx, qrUrl, 1080 - 72, 1440 - 72, 252).catch(() => {}); /* v218 degrade: no QR, poster still ships */
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("news_poster_blob");
  return { blob, title, summary, url };
}
function openNewsSharePreview(it) {
  const url = safeHref(it.url) || it.url;
  openSheet(`
    <h2>${T.posterPreview}</h2>
    ${apkDownloadHTML("apk-download-share")}
    <div class="poster-preview" id="posterPreview">
      <div class="poster-skeleton" aria-label="${T.posterMaking}"></div>
      <p class="poster-status">${T.posterMaking}</p>
    </div>
    <div class="sheet-actions poster-actions">
      <button class="btn primary" id="posterShare" disabled>${ICONS.share}${T.shareNow}</button>
      <button class="btn" id="posterSave" disabled>${ICONS.image}${T.saveImage}</button>
      <button class="btn" id="posterCopy">${ICONS.check}${T.copyLink}</button>
    </div>`);
  const box = $("#posterPreview"), shareBtn = $("#posterShare"),
    saveBtn = $("#posterSave"), copyBtn = $("#posterCopy");
  const gen = (openNewsSharePreview._gen = (openNewsSharePreview._gen || 0) + 1);
  const sheetId = sheetGen;
  const current = () => gen === openNewsSharePreview._gen &&
    sheetId === sheetGen && box?.isConnected;
  let built = null, objUrl = null;
  const fail = () => {
    if (!current()) return;
    box.innerHTML = `<p class="poster-status">${T.posterFail}</p>
      <button class="btn" id="posterRetry">${T.retry}</button>`;
    box.querySelector("#posterRetry")?.addEventListener("click", () => openNewsSharePreview(it));
  };
  (async () => {
    try {
      built = await Promise.race([
        buildNewsPosterBlob(it),
        new Promise((_, reject) => setTimeout(() => reject(new Error("poster timeout")), 15000)),
      ]);
    } catch { fail(); return; }
    if (!current()) return;
    objUrl = URL.createObjectURL(built.blob);
    posterUrls.add(objUrl);
    box.innerHTML = `<img class="poster-img" src="${objUrl}" alt="${esc(built.title)}">`;
    if (shareBtn) shareBtn.disabled = false;
    if (saveBtn) saveBtn.disabled = false;
  })();
  shareBtn?.addEventListener("click", async () => {
    if (!built) return;
    const file = new File([built.blob], "gitgit-news.png", { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] }))
        await navigator.share({ files: [file], title: built.title, text: built.summary });
      else if (navigator.share)
        await navigator.share({ title: built.title, text: built.summary, url });
      else throw new Error("no_share");
    } catch (e) { if (e?.name !== "AbortError") copyText(url, T.shareCopied); }
  });
  saveBtn?.addEventListener("click", () => {
    if (!built || !objUrl) return;
    /* v270: blob download is a dead tap in the Android shell and
       used to toast a fake success; go through the native bridge
       there and only claim saved when it actually saved. */
    if (window.GitgitAndroid?.saveImage) {
      const r = new FileReader();
      r.onload = () => toast(window.GitgitAndroid.saveImage(String(r.result), "gitgit-news.png") ? T.savedImage : T.copyFail);
      r.onerror = () => toast(T.copyFail);
      r.readAsDataURL(built.blob);
      return;
    }
    const a = document.createElement("a");
    a.href = objUrl; a.download = "gitgit-news.png"; a.click();
    toast(T.savedImage);
  });
  copyBtn?.addEventListener("click", () => copyText(url, T.shareCopied));
}
function wireNewsCard(card, it) {
  wireCarousel(card, it);
  const nimg = card.querySelector(".news-img");
  const setAr = () => { /* v256 one plate size, news too */
    card.querySelector(".news-media")?.style.setProperty("--stage-ar", "1.5"); };
  if (nimg?.complete) setAr(); else nimg?.addEventListener("load", setAr);
  /* v293 A20: news media long-press opens the card menu, same
     650ms / 10px-cancel contract as repo cards (wireCard); the
     release click is swallowed so it does not also open detail. */
  const nmedia = card.querySelector(".news-media");
  if (nmedia) {
    let pressTimer = null, pressId = null, pressX = 0, pressY = 0;
    const cancelPress = (e) => {
      if (e && pressId !== null && e.pointerId !== pressId) return;
      clearTimeout(pressTimer); pressId = null;
    };
    nmedia.addEventListener("pointerdown", (e) => {
      if (pressId !== null) return;
      pressId = e.pointerId; pressX = e.clientX; pressY = e.clientY;
      pressTimer = setTimeout(() => { pressId = null;
        nmedia.dataset.longPressedAt = String(Date.now());
        openCardMenu(it, card); }, 650);
    });
    nmedia.addEventListener("pointerup", cancelPress);
    nmedia.addEventListener("pointermove", (e) => {
      if (pressId === null || e.pointerId !== pressId) return;
      if (Math.hypot(e.clientX - pressX, e.clientY - pressY) > 10) cancelPress(e);
    });
    nmedia.addEventListener("pointercancel", cancelPress);
    nmedia.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  card.querySelectorAll('[data-act="news"]').forEach((el) =>
    el.addEventListener("click", () => {
      if (Date.now() - Number(nmedia?.dataset.longPressedAt || 0) < 500) return;
      if (Date.now() - Number(nmedia?.dataset.swipedAt || 0) < 350) return;
      openNewsPost(it);
    }));
  /* v207 whole news info (title+summary+source) opens detail,
     same contract as project cards; buttons/tr-toggle excluded */
  card.querySelector(".news-info")?.addEventListener("click", (e) => {
    if (e.target.closest('button, a, .tr-toggle, [data-act="news"]')) return;
    if (performance.now() - (window.__chanSwipedAt || 0) < 350) return;
    openNewsPost(it);
  });
  card.querySelector(".act-share")?.addEventListener("click", (e) => { fxTap(e.currentTarget); openNewsSharePreview(it); });
  card.querySelector(".act-comment")?.addEventListener("click", (e) => { fxTap(e.currentTarget); openComments(it); });
  /* v435 (#138): single title node, translated once */
  wireNewsZh(card.querySelector(".news-title"), it.title);
  wireNewsZh(card.querySelector(".news-summary"), it.summary || "", true);
}

/* comments (self-hosted, D1) ---------- */
/* v187 merge legacy mixed-case keys into the canonical lower key
   (newest ts wins) — old builds stored both spellings. */
const commentCountCache = pruneTimedCache((() => {
  const merged = {};
  for (const [k, v] of Object.entries(store.getObject("commentCounts"))) {
    if (!v || !Number.isFinite(v.n) || v.n < 0) continue;
    const key = k.toLowerCase();
    if (!merged[key] || (v.ts || 0) > (merged[key].ts || 0)) merged[key] = v;
  }
  return merged;
})(), 300, 86400000);
function persistCommentCounts() {
  const pruned = pruneTimedCache(commentCountCache, 300, 86400000);
  for (const k of Object.keys(commentCountCache)) delete commentCountCache[k];
  Object.assign(commentCountCache, pruned);
  store.set("commentCounts", commentCountCache);
}
/* v167: news comment key uses colon form (news:<hash>) — the old
   news/<hash> collided with a real repo owned by user "news".
   Server read-aliases legacy rows; new writes use the colon key. */
function commentKey(it) {
  /* v187 ONE canonical key everywhere: lower-case; colon form only
     for actual news items (a real repo owned by "news" is a repo).
     History reconstruction already tags news entries kind:"news". */
  return it.kind === "news"
    ? "news:" + String(it.full_name).replace(/^news[/:]/, "").toLowerCase()
    : isGitcode(it) ? "gitcode:" + String(it.full_name).toLowerCase() /* v304 no namesake collision */
    : String(it.full_name).toLowerCase();
}
function paintCommentCounts() {
  document.querySelectorAll("[data-comment-count]").forEach((el) => {
    const c = commentCountCache[el.dataset.commentCount];
    /* v200 stale (>5min) counts don't pose as current; never bare count */
    const fresh = c && Date.now() - (c.ts || 0) < 5 * 60000;
    el.textContent = fresh && c.n > 0 ? `${T.comments} ${fmt(c.n)}` : T.comments;
  });
}
let commentCountsBusy = false, commentCountsDirty = false;
async function refreshCommentCounts() {
  if (!LEGACY_NATIVE_FEATURES) return;
  paintCommentCounts();
  if (commentCountsBusy) { commentCountsDirty = true; return; } /* v198 rerun after */
  const now = Date.now();
  const want = [...new Set([...document.querySelectorAll("[data-comment-count]")]
    .map((el) => el.dataset.commentCount))]
    .filter((r) => !commentCountCache[r] || now - commentCountCache[r].ts > 60000) /* v182 takedown lag */
    .sort().slice(0, 30); /* v187 sorted = one public cache key per set */
  if (!want.length) return;
  commentCountsBusy = true;
  try {
    const res = await fetchTimeout(`/api/comments?counts=${want.map(encodeURIComponent).join(",")}`, {}, 8000);
    if (res.ok) {
      const { counts } = await res.json();
      for (const [repo, n] of Object.entries(counts || {}))
        if (Number.isFinite(n) && n >= 0) commentCountCache[repo] = { n, ts: now };
      persistCommentCounts();
      paintCommentCounts();
    }
  } catch { /* counts are decoration; stay silent */ }
  commentCountsBusy = false;
  if (commentCountsDirty) { commentCountsDirty = false; refreshCommentCounts(); }
}
function relTime(ts) {
  const t = typeof ts === "number" ? ts : Date.parse(ts);
  if (!t) return "";
  const ageH = (Date.now() - t) / 3600000;
  if (ageH < 1) return LANG === "zh" ? "刚刚" : "just now";
  if (ageH < 24) return LANG === "zh" ? `${Math.floor(ageH)} 小时前` : `${Math.floor(ageH)}h ago`;
  return new Date(t).toLocaleDateString(LANG === "zh" ? "zh-CN" : "en-US");
}
/* v184 held-comment delete entry for the AUTHOR: create returns the
   held id, but the client used to drop it after a toast — the author
   had no way to withdraw their own held comment. Remember held ids
   locally (capped, 30d) and render them atop the thread with delete. */
function heldMineList() {
  const raw = store.getArray("heldMine");
  return raw.filter((h) => h && Number.isSafeInteger(h.id) && h.id > 0 &&
    typeof h.repo === "string" && typeof h.body === "string" &&
    Date.now() - (h.ts || 0) < 30 * 86400000).slice(0, 20);
}
function heldMineSave(list) {
  /* v200 returns evicted count so the toast can receipt it */
  const evicted = Math.max(0, list.length - 20);
  store.set("heldMine", list.slice(0, 20));
  return evicted;
}
function heldMineNode(h) {
  return `<div class="comment comment-held-mine">
    <div class="comment-main">
      <div class="comment-head"><b>${esc(T.heldMine)}</b><span>${esc(relTime(h.ts))}</span></div>
      <p class="comment-body">${esc(h.body)}</p>
      <div class="comment-actions">
        <button data-del-held="${h.id}">${T.commentDelete}</button>
      </div>
    </div>
  </div>`;
}
function commentNode(c, depth, rootId) { /* v163 replies attach to root thread */
  const mine = !!(auth.user && Number.isSafeInteger(c.uid) && auth.user.id === c.uid); /* v163 uid */
  return `<div class="comment" style="--depth:${Math.min(depth, 3)}">
    ${avatarHTML(c.login, c.avatar || `https://github.com/${encodeURIComponent(c.login)}.png?size=72`, "avatar-comment")}
    <div class="comment-main">
      <div class="comment-head"><b>@${esc(c.login)}</b><span>${esc(relTime(c.created_at))}</span></div>
      <p class="comment-body">${esc(c.body)}</p>
      <div class="comment-actions">
        ${c.orphan ? "" : `<button data-reply="${rootId || c.id}" data-reply-login="${esc(c.login)}">${T.commentReply}</button>`}
        ${mine
          ? `<button data-del-comment="${c.id}">${T.commentDelete}</button>`
          : `<button data-report-comment="${c.id}">${T.commentReport}</button>`}
      </div>
      ${(c.replies || []).map((r) => commentNode(r, depth + 1, rootId || c.id)).join("")}
    </div>
  </div>`;
}
/* v293 A19 comment drafts: type first, sign in at send. Drafts
   live only on this device (store), keyed by commentKey, capped
   at 20 threads / 7 days so a shared browser does not accumulate
   other people's half-written comments forever. */
function commentDraftsAll(now = Date.now()) {
  const raw = store.getObject("commentDrafts");
  const out = {};
  for (const [k, v] of Object.entries(raw))
    if (v && typeof v.text === "string" && v.text.length <= 500 &&
        Number.isFinite(v.ts) && now - v.ts < 7 * 86400000) out[k] = v;
  const keys = Object.keys(out).sort((a, b) => out[b].ts - out[a].ts);
  for (const k of keys.slice(20)) delete out[k];
  return out;
}
function commentDraftLoad(key) { return commentDraftsAll()[key] || null; }
function commentDraftSave(key, text, replyTo, replyLogin) {
  const all = commentDraftsAll();
  if (!String(text || "").trim() && !replyTo) delete all[key];
  else all[key] = { text: String(text || "").slice(0, 500),
    replyTo: replyTo || null, replyLogin: String(replyLogin || "").slice(0, 64),
    ts: Date.now() };
  store.set("commentDrafts", all);
}
function commentDraftClear(key, sentText) {
  const all = commentDraftsAll();
  if (all[key] && all[key].text.trim() === String(sentText || "").trim()) {
    delete all[key]; store.set("commentDrafts", all);
  }
}
async function openComments(it, opts = {}) {
  if (!LEGACY_NATIVE_FEATURES) return;
  if (it.kind !== "news") learnTaste(it, 0.4);
  const intent = captureAuthIntent(); /* v183 */
  await ensureAuth().catch(() => {});
  if (!authIntentCurrent(intent) ||
      (!opts.skipCardCheck && !authIntentCardCurrent(it))) return;
  // Never guess the owner of an older unscoped draft on a shared browser.
  const owner = auth.user ? "user:" + (auth.user.id || auth.user.login) : "guest";
  const thread = commentKey(it);
  const draftKey = owner + ":" + thread;
  let draft = commentDraftLoad(draftKey);
  if (auth.user && opts.guestDraft && !draft) {
    const all = commentDraftsAll();
    const guestKey = "guest:" + thread;
    if (all[guestKey] && all[guestKey].ts <= opts.guestDraft) {
      draft = all[draftKey] = all[guestKey];
      delete all[guestKey];
      store.set("commentDrafts", all);
    }
  }
  let replyTo = draft?.replyTo || null;
  let replyLogin = draft?.replyLogin || "";
  /* audit P1: unknown auth must not paint as logged out — no
     "登录后评论" placeholder, no login button; checking + re-check */
  const authUnknown = !auth.user && auth.state !== "ready";
  /* Douyin-style half sheet: title is just 评论 (+ count once known), */
  openSheet(`
    <h2 class="comments-title" id="commentsTitle">${T.comments}</h2>
    <div class="comment-list" id="commentList"><p class="comment-empty">…</p></div>
    <div class="comment-composer">
      <span class="comment-reply-tag" id="commentReplyTag" ${replyTo ? "" : "hidden"}>${replyTo ? esc(T.replyTo(replyLogin) + " ×") : ""}</span>
      <input id="commentInput" maxlength="500" value="${esc(draft?.text || "")}" placeholder="${auth.user ? T.commentPlaceholder : authUnknown ? T.loginLoading : T.commentDraftHint}">
      <button class="btn primary" id="commentSend">${T.commentSend}</button>
    </div>
    ${auth.user ? "" : authUnknown
      ? `<div class="sheet-actions comment-login"><button class="btn github" id="commentAuthRetry" aria-busy="true">${T.loginRetry}</button></div>`
      : `<div class="sheet-actions comment-login"><button class="btn github" id="commentLoginBtn">${T.loginBtn}</button></div>`}`,
    "comments", () => openComments(it, { replace: true }), opts); /* v183 restore replaces, never re-stacks */
  $("#commentLoginBtn")?.addEventListener("click", () => {
    commentDraftSave(draftKey, $("#commentInput")?.value || "", replyTo, replyLogin);
    savePending("comment", it, owner === "guest"); openLoginSheet(it, "comment"); });
  $("#commentInput")?.addEventListener("input", (e) =>
    commentDraftSave(draftKey, e.currentTarget.value, replyTo, replyLogin));
  $("#commentAuthRetry")?.addEventListener("click", async (e) => {
    e.currentTarget.disabled = true;
    const genAtClick = sheetGen;
    authFailAt = 0; /* bypass degraded cache, real re-check */
    await loadAuth(true).catch(() => {});
    /* sheet closed/replaced meanwhile: never resurrect it */
    if (sheetGen === genAtClick && sheetMode === "comments")
      openComments(it, { replace: true, skipCardCheck: true });
  });
  const listEl = $("#commentList");
  const titleEl = $("#commentsTitle");
  /* v178 generation token: a slow load for repo A used to rewrite
     repo B's title (global $("#commentsTitle") after await) and
     stack A's retry handler on B's button. Capture this sheet's
     nodes and drop stale completions. */
  const gen = (openComments._gen = (openComments._gen || 0) + 1);
  const sheetId = sheetGen; /* v183 */
  let loadSeq = 0, loadCtl = null, nextCursor = null; /* v260 */
  const load = async () => {
    const seq = ++loadSeq; loadCtl?.abort(); loadCtl = new AbortController();
    try {
      const res = await fetchTimeout(`/api/comments?repo=${encodeURIComponent(commentKey(it))}`, { cache: "no-store", signal: loadCtl.signal }, 9000);
      if (!res.ok) throw new Error("comments " + res.status);
      const data = await res.json();
      if (Number.isFinite(data.count) && data.count >= 0)
        commentCountCache[commentKey(it)] = { n: data.count, ts: Date.now() };
      persistCommentCounts();
      paintCommentCounts();
      if (seq !== loadSeq || gen !== openComments._gen || sheetId !== sheetGen || !listEl.isConnected) return;
      nextCursor = data.next_cursor || null;
      if (titleEl) titleEl.textContent = data.count
        ? `${T.comments} · ${fmt(data.count)}` : T.comments;
      const mineHeld = heldMineList().filter((h) => String(h.repo).toLowerCase() === commentKey(it));
      listEl.innerHTML =
        mineHeld.map(heldMineNode).join("") +
        (data.comments?.length
          ? data.comments.map((c) => commentNode(c, 0)).join("")
          : mineHeld.length ? "" : `<p class="comment-empty">${esc(T.commentEmpty)}</p>`) +
        /* v184 consume truncated: thread cap must be visible */
        (nextCursor
          ? `<button class="btn ghost library-more" id="commentEarlier">${T.loadMore}</button>` : "");
      wireCommentActions();
      listEl.querySelector("#commentEarlier")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget; btn.disabled = true;
        try {
          const r = await fetchTimeout(`/api/comments?repo=${encodeURIComponent(commentKey(it))}&before=${encodeURIComponent(nextCursor)}`, { cache: "no-store" }, 9000);
          if (!r.ok) throw new Error("earlier");
          const d2 = await r.json();
          if (gen !== openComments._gen || sheetId !== sheetGen || !listEl.isConnected) return;
          nextCursor = d2.next_cursor || null;
          const frag = document.createElement("div");
          frag.innerHTML = (d2.comments || []).map((c) => commentNode(c, 0)).join("");
          btn.before(...frag.childNodes);
          wireCommentActions(btn.parentElement, true);
          if (!nextCursor) btn.remove(); else btn.disabled = false;
        } catch { btn.disabled = false; toast(T.loadFail); }
      });
    } catch {
      if (seq !== loadSeq || gen !== openComments._gen || sheetId !== sheetGen || !listEl.isConnected) return;
      listEl.innerHTML = errorState(T.loadFail, "commentRetry");
      listEl.querySelector("#commentRetry")?.addEventListener("click", load); }
  };
  const wireCommentActions = (root = listEl, onlyNew = false) => {
    const qsa = (sel) => [...root.querySelectorAll(sel)].filter((el) => !onlyNew || !el.dataset.wired);
    qsa("[data-del-held],[data-reply],[data-report-comment],[data-del-comment]").forEach((el) => el.dataset.wired = "1");
    qsa("[data-del-held]").forEach((b) =>
      b.addEventListener("click", async () => {
        const id = Number(b.dataset.delHeld);
        const key = `delete:${id}`;
        if (!beginMutation(key)) return;
        b.disabled = true;
        try {
          const r = await mutationFetch("/api/comments", { action: "delete", id }).catch(() => null);
          if (r && r.status === 401) { sessionExpired(it, "comment"); return; }
          if (r && r.ok) {
            heldMineSave(heldMineList().filter((h) => h.id !== id));
            load();
          } else toast(T.commentFail);
        } finally { endMutation(key); b.disabled = false; }
      }));
    qsa("[data-reply]").forEach((b) => b.addEventListener("click", () => {
      replyTo = Number(b.dataset.reply);
      replyLogin = b.dataset.replyLogin || "";
      const tag = $("#commentReplyTag");
      tag.hidden = false;
      tag.textContent = T.replyTo(replyLogin) + " ×";
      commentDraftSave(draftKey, $("#commentInput")?.value || "", replyTo, replyLogin);
      $("#commentInput")?.focus();
    }));
    qsa("[data-report-comment]").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!auth.user) { savePending("comment", it, owner === "guest"); openLoginSheet(it, "comment"); return; }
        const key = `report:${b.dataset.reportComment}`;
        if (!beginMutation(key)) return;
        b.disabled = true;
        try {
          const r = await mutationFetch("/api/comments",
            { action: "report", id: Number(b.dataset.reportComment) }).catch(() => null);
          if (r && r.status === 401) { sessionExpired(it, "comment"); return; }
          const rd = r ? await r.json().catch(() => null) : null;
          toast(r && r.status === 429 && Number.isFinite(rd?.retry_after)
            ? T.commentRateWait(Math.ceil(rd.retry_after)) /* v203 */
            : r && r.ok && rd?.counted ? T.commentReported : T.commentFail); /* v181 honest receipt */
          if (r && r.ok && rd?.counted) load(); /* v182: 3rd report holds it — thread/count refresh now, not after cache expiry */
        } finally { endMutation(key); b.disabled = false; }
      }));
    qsa("[data-del-comment]").forEach((b) =>
      b.addEventListener("click", async () => {
        const key = `delete:${b.dataset.delComment}`;
        if (!beginMutation(key)) return;
        b.disabled = true;
        try {
          const r = await mutationFetch("/api/comments",
            { action: "delete", id: Number(b.dataset.delComment) }).catch(() => null);
          if (r && r.status === 401) { sessionExpired(it, "comment"); return; }
          if (r && r.ok) load(); else toast(T.commentFail);
        } finally { endMutation(key); b.disabled = false; }
      }));
  };
  $("#commentReplyTag")?.addEventListener("click", (e) => {
    replyTo = null; replyLogin = ""; e.currentTarget.hidden = true;
    commentDraftSave(draftKey, $("#commentInput")?.value || "", null, "");
  });
  const send = async () => {
    /* v192 capture THIS sheet's nodes + reply target: a slow send
       must not clear the next draft or another sheet's input. */
    const input = $("#commentInput"), tag = $("#commentReplyTag");
    const sentReplyTo = replyTo, gen = sheetGen;
    const text = input.value.trim();
    if (!text) return;
    /* v293 A19: login is intercepted at send, draft already saved;
       pending resume reopens this thread and the draft restores. */
    if (!auth.user) {
      commentDraftSave(draftKey, input.value, replyTo, replyLogin);
      savePending("comment", it, owner === "guest"); openLoginSheet(it, "comment"); return;
    }
    /* v160: Enter bypassed the disabled button and double-posted */
    const key = `comment:${it.full_name}`;
    if (!beginMutation(key)) return;
    const btn = $("#commentSend");
    btn.disabled = true;
    try {
      /* v221 server dedupes identical create in 120s, so one
         weak-network retry is safe and cannot double-post */
      const res = await mutationFetch("/api/comments",
        { repo: commentKey(it), body: text, parent_id: sentReplyTo });
      if (res.status === 401) {
        sessionExpired(it, "comment");
        return;
      }
      const data = await res.json();
      if (res.status === 429) { /* v203 honest wait from contract */
        const s = Number.isFinite(data.retry_after) && data.retry_after > 0
          ? Math.ceil(data.retry_after) : null;
        toast(s ? T.commentRateWait(s) : T.commentRate); return;
      }
      if (!res.ok) throw new Error(data.error || "failed");
      if (input.value.trim() === text) input.value = "";
      if (replyTo === sentReplyTo) { replyTo = null; replyLogin = ""; if (tag) tag.hidden = true; }
      commentDraftClear(draftKey, text); /* v293 A19 sent draft dies */
      if (it.kind !== "news") learnTaste(it, 1.5);
      window.GitGitSelfTrack?.recordAction("comment", it);
      if (data.held) {
        /* v184 keep the held id so the author can withdraw it */
        let heldEvicted = 0;
        if (Number.isSafeInteger(data.id))
          heldEvicted = heldMineSave([{ id: data.id, repo: commentKey(it), body: text, ts: Date.now() },
            ...heldMineList().filter((h) => h.id !== data.id)]);
        toast(heldEvicted ? T.heldEvicted : T.commentHeld); /* v200 */
        load();
      } else load();
    } catch { toast(T.commentFail); }
    finally { if (gen === sheetGen) btn.disabled = false; endMutation(key); }
  };
  $("#commentSend")?.addEventListener("click", send);
  $("#commentInput")?.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) send(); });
  load();
}

/* search / topic / library / poster ---------- */
let listBack = null; // {label, fn}
function openListFeed(items, startFull, backLabel, backFn) {
  invalidateFeedLoad(); /* v177 in-flight home load must not land here */
  authorCtx = null;
  listBack = { label: backLabel, fn: backFn };
  feedMode = "author";
  hasMore = false;
  rendered.clear();
  resetFeedWindow(); bumpAuthIntent(); /* v183 */
  const start = openWindowedFeed(items, startFull); /* v184 */
  showView("home");
  backPill.innerHTML = ICONS.back + `<span>${esc(backLabel.replace(/^←\s*/, ""))}</span>`;
  backPill.hidden = false;
  feedEl.scrollTop = start ? start.offsetTop : 0;
}
async function openTopicFeed(topic) { /* v179 topicGen token, declared with sheet state */
  const gen = ++topicGen;
  sheetStack.length = 0; closeSheet(); /* close ALL layers, not one */
  try {
    await loadFeedPool().catch(() => null);
    if (gen !== topicGen) return;
    let poolItems = [];
    if (feedPool) {
      poolItems = topic.startsWith("lang:")
        ? feedPool.items.filter((it) => (it.language || "").toLowerCase() === topic.slice(5).toLowerCase())
        : feedPool.items.filter((it) => (it.topics || []).includes(topic.toLowerCase()));
    }
    let items = orderLocal(poolItems, "recommend", sessionSeed);
    if (items.length < 8) {
      /* v160: quote the language qualifier (language:C++/C# is
         invalid GitHub search syntax) and keep topic to its charset */
      const q = topic.startsWith("lang:")
        ? `language:"${topic.slice(5).replace(/"/g, "")}" stars:>50`
        : `topic:${topic.toLowerCase().replace(/[^\w-]+/g, "-")} stars:>20`;
      const data = await ghDirect(`/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=30`);
      if (gen !== topicGen) return; /* late topic must not hijack the view */
      /* v304 no more-results popup over the feed (维护者: 不明所以);
         search page keeps its inline list-note. */
      const seenNames = new Set(items.map((i) => i.full_name));
      items = items.concat((data.items || []).map((r) => borrowFromPool(normalizeRepo(r)))
        .filter((it) => !seenNames.has(it.full_name)));
    }
    items = items.filter((it) => !blockedAuthors.has(it.owner.toLowerCase()));
    if (!items.length) { toast(T.profileError); return; }
    openListFeed(items, items[0].full_name, `← #${topic.replace(/^lang:/, "")}`,
      () => { showView("discover"); renderDiscover(); });
  } catch { toast(T.profileError); }
}

let searchTab = "repos", searchQuery = "";
let lastSearch = null; /* v218 {q, tab, data} — return restores results */
/* v296 history + hot topics + result cache (20 entries, 5min) */
const SEARCH_HIST_KEY = "gg-search-history";
function searchHistory() { try { const v = JSON.parse(localStorage.getItem(SEARCH_HIST_KEY) || "[]"); return Array.isArray(v) ? v.slice(0, 8) : []; } catch { return []; } }
function pushSearchHistory(q) { try { const h = [q, ...searchHistory().filter((x) => x !== q)].slice(0, 8); localStorage.setItem(SEARCH_HIST_KEY, JSON.stringify(h)); } catch {} }
const searchCache = new Map();
/* auditA P1-1: debounce timer is module-scope, never a
   renderSearch closure — a closure timer survived clear/Escape/
   tab-switch re-renders and resurrected the cleared search. */
let searchDebounce = null;
function searchCacheGet(k) { const v = searchCache.get(k); if (!v || Date.now() - v.at > 300000) { searchCache.delete(k); return null; } return v.data; }
function searchCacheSet(k, data) { searchCache.set(k, { at: Date.now(), data }); while (searchCache.size > 20) searchCache.delete(searchCache.keys().next().value); }
function searchHomeHTML() {
  const hist = searchHistory();
  const hot = ["ai-agents", "claude-code", "llm", "self-hosted", "rust", "python"];
  const chip = (t, attr) => `<button class="chip discover-chip" ${attr}="${esc(t)}">${esc(t)}</button>`;
  return `${hist.length ? `<h2 class="discover-title">${LANG === "zh" ? "最近搜索" : "Recent"}</h2><div class="discover-channels">${hist.map((t) => chip(t, "data-search-q")).join("")}<button class="chip discover-chip" id="searchHistClear">${T.clearHistory}</button></div>` : ""}
    <h2 class="discover-title">${LANG === "zh" ? "热门话题" : "Hot topics"}</h2>
    <div class="discover-channels">${hot.map((t) => chip(t, "data-search-topic-home")).join("")}</div>`;
}
function wireSearchHome() {
  const box = $("#searchResults"); if (!box) return;
  box.querySelectorAll("[data-search-q]").forEach((b) => b.addEventListener("click", () => { searchQuery = b.dataset.searchQ; renderSearch(); runSearch(searchQuery); }));
  box.querySelectorAll("[data-search-topic-home]").forEach((b) => b.addEventListener("click", () => openTopicFeed(b.dataset.searchTopicHome)));
  $("#searchHistClear")?.addEventListener("click", () => { try { localStorage.removeItem(SEARCH_HIST_KEY); } catch {} renderSearch(); });
}
function openSearch() {
  renderSearch();
  showView("search");
  pushRoute("/search");
  /* v218 returning with preserved results must not pop the
     keyboard over them; focus only for a fresh empty search */
  if (!lastSearch || lastSearch.q !== searchQuery.trim())
    setTimeout(() => { if (currentView === "search") $("#searchInput")?.focus(); }, 60);
}
function renderSearch() {
  /* auditA P1-1: any re-render (clear/Escape/tab/chip/return)
     kills a pending debounce from the previous DOM generation */
  clearTimeout(searchDebounce); searchDebounce = null;
  searchEl.innerHTML = `
  <div class="settings-wrap page-shell">
    ${pageShell({ title: T.search, backId: "searchBack", wrap: false })}
    <div class="search-box">
      <input id="searchInput" type="search" value="${esc(searchQuery)}" placeholder="${T.searchHint}"
        autocomplete="off" enterkeyhint="search" aria-label="${T.searchHint}">
      <button id="searchClear" class="search-clear" aria-label="${T.clearAll}"
        ${searchQuery ? "" : "hidden"}>${ICONS.close}</button>
    </div>
    <div class="segmented search-tabs" role="group">
      ${[["repos", T.searchRepos], ["users", T.searchUsers], ["topics", T.searchTopics]]
        .map(([id, label]) => `<button data-stab="${id}" class="${searchTab === id ? "active" : ""}" aria-pressed="${searchTab === id}">${label}</button>`).join("")}
    </div>
    <div id="searchResults" aria-live="polite">${searchQuery.trim() ? emptyState(ICONS.search, T.searchHint) : searchHomeHTML()}</div>
  </div>`;
  wireSegmented(searchEl, "search"); wireSearchHome();
  $("#searchBack").addEventListener("click", () => goBackInApp()); /* v287 A07 */
  searchEl.querySelectorAll("[data-stab]").forEach((b) =>
    b.addEventListener("click", () => { searchTab = b.dataset.stab; renderSearch();
      /* v218 tab switch never pops the keyboard */
      if (searchQuery.trim()) runSearch(searchQuery.trim()); }));
  $("#searchClear")?.addEventListener("click", () => {
    searchQuery = ""; lastSearch = null; abortSearch();
    renderSearch(); $("#searchInput")?.focus();
  });
  /* v218 restore preserved results without refetch */
  if (lastSearch && lastSearch.q === searchQuery.trim() &&
      lastSearch.tab === searchTab)
    paintSearchResults(lastSearch.data, lastSearch.tab, lastSearch.q);
  $("#searchInput").addEventListener("input", (e) => {
    clearTimeout(searchDebounce);
    const q = e.target.value.trim(); searchQuery = e.target.value;
    const clr = $("#searchClear"); if (clr) clr.hidden = !e.target.value;
    /* v178: clearing must stale the in-flight request too, or the
       deleted query's results reappear under the empty input. */
    if (!q) { lastSearch = null; abortSearch(); $("#searchResults").innerHTML = searchHomeHTML(); wireSearchHome(); return; }
    abortSearch(); /* v260 stale cannot paint in debounce window */
    searchDebounce = setTimeout(() => runSearch(q), 450);
  });
  $("#searchInput").addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.target.value = ""; searchQuery = ""; lastSearch = null; abortSearch(); renderSearch(); $("#searchInput")?.focus(); return; }
    if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) { clearTimeout(searchDebounce); searchDebounce = null; runSearch(e.target.value.trim()); }
  });
}
let searchToken = 0, searchCtl = null; /* v260 true cancel */
/* auditA P1-1: abort also cancels the pending debounce, so
   clear/Escape/input-clear can never be undone 450ms later */
function abortSearch(){searchToken++;searchCtl?.abort();searchCtl=null;clearTimeout(searchDebounce);searchDebounce=null;}
function gitcodeRows(items) {
  return items.map((it) => `
    <a class="author-row" href="${esc(safeHref(it.url))}" target="_blank" rel="noopener">
      <span class="author-main"><b>${esc(it.full_name)}</b>
      <small>${esc((it.description || "").slice(0, 80))}</small></span>
      <span class="author-stars stat-star">${ICONS.star}${fmt(it.stars)}</span>
    </a>`).join("");
}
async function fetchGitcode(q, page, signal) { /* v260 */
  const r = await fetchTimeout(
    `/api/gitcode?q=${encodeURIComponent(q)}&p=${page}`, signal?{signal}:{}, 10000);
  if (!r.ok) throw new Error(`gitcode ${r.status}`); /* v218 r.ok gate */
  const data = await r.json();
  if (!data || !Array.isArray(data.items)) throw new Error("gitcode shape");
  return data;
}
/* v304 partition = swipe feed (维护者: 点分区直接刷该分区, 不是
   展开列表). One loader for every GitCode partition entry —
   discover source chips and the top GitCode channel alike:
   3 pages in parallel (~60 cards), deduped, shaped as cards. */
async function fetchGitcodeFeedItems(topic) {
  const pages = await Promise.allSettled([1, 2, 3].map((p) => fetchGitcode(topic, p)));
  const seenNames = new Set(); const items = [];
  for (const r of pages) {
    if (r.status !== "fulfilled") continue;
    for (const it of r.value.items || []) {
      const k = it.full_name.toLowerCase();
      if (seenNames.has(k) || notInterested.has(it.full_name) ||
          blockedAuthors.has(String(it.owner || "").toLowerCase())) continue;
      seenNames.add(k);
      items.push({ ...it, hook: it.description || "", summary: it.description || "",
        topics: [topic], channels: ["gitcode"] });
    }
  }
  if (!items.length && pages.every((r) => r.status === "rejected"))
    throw new Error("gitcode unreachable");
  return items;
}
let gitcodeFeedGen = 0;
async function openGitcodeFeed(topic) {
  const gen = ++gitcodeFeedGen;
  sheetStack.length = 0; closeSheet();
  /* v304 no progress toast (维护者: 弹窗不明所以): tap lands on the
     feed itself; empty/failure still toast an actionable reason. */
  try {
    const items = await fetchGitcodeFeedItems(topic);
    if (gen !== gitcodeFeedGen) return;
    if (!items.length) { toast(T.searchEmpty); return; }
    openListFeed(items, items[0].full_name, `← GitCode · ${topic}`,
      () => { showView("discover"); renderDiscover(); });
  } catch { if (gen === gitcodeFeedGen) toast(T.loadFail); }
}
function paintSearchResults(data, tab, q) {
  const box = $("#searchResults");
  if (!box) return;
  const editQuery=()=>emptyState(ICONS.search,T.searchEmpty,LANG==="zh"?"修改搜索词":"Edit search","editSearchQuery");
  const wireEdit=()=>box.querySelector("#editSearchQuery")?.addEventListener("click",()=>{
    const input=$("#searchInput");
    input?.focus(); input?.select();
  });
  const searchNote = (shown) => data.incomplete
    ? `<p class="list-note">${T.searchIncomplete}</p>`
    : Number.isFinite(data.total) && data.total > shown
      ? `<p class="list-note">${T.searchMore}</p>` : "";
  if (tab === "users") {
    box.innerHTML = ((data.users || []).map((u) => `
      <button class="author-row" data-login="${esc(u.login)}">
        ${avatarHTML(u.login, u.avatar, "avatar-row")}
        <span class="author-main"><b>@${esc(u.login)}</b><small>${esc(u.type || "")}</small></span>
      </button>`).join("") || editQuery()) +
      searchNote((data.users || []).length);
    wireEdit();
    box.querySelectorAll(".author-row").forEach((row) =>
      row.addEventListener("click", () => openProfile(row.dataset.login)));
    return;
  }
  const allItems = (data.items || []).filter((it) => !blockedAuthors.has(it.owner.toLowerCase()));
  const shownN = data.shown || 60; const items = allItems.slice(0, shownN); /* v260 slice render */
  const topicChips = (data.topics || []).length
    ? `<div class="discover-channels search-topic-chips">${data.topics.map((t) =>
        `<button class="chip discover-chip" data-search-topic="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : "";
  const gc = data.gitcode;
  const gcHTML = gc && gc.items.length ? `
    <h2 class="discover-title">GitCode</h2>
    <div id="gitcodeSearchList">${gitcodeRows(gc.items)}</div>
    ${gc.has_more ? `<button class="btn ghost library-more" id="gitcodeMore">${T.loadMore}</button>` : ""}` : "";
  box.innerHTML = topicChips + (items.length
    ? `<div class="work-grid search-grid">${items.map(workTile).join("")}</div>`
    : topicChips || gcHTML ? "" : (data.items || []).length
      ? emptyState(ICONS.search,T.searchBlockedAll) : editQuery()) +
    searchNote((data.items || []).length) + (allItems.length > shownN ? `<button class="btn ghost library-more" id="searchMoreLocal">${T.loadMore}</button>` : "") + gcHTML;
  wireEdit();
  box.querySelectorAll("[data-search-topic]").forEach((chip) =>
    chip.addEventListener("click", () => openTopicFeed(chip.dataset.searchTopic)));
  wireWorkTiles(box, items);
  box.querySelectorAll(".work-tile").forEach((tile) =>
    tile.addEventListener("click", () =>
      openListFeed(items, tile.dataset.full, `← ${T.search}`, () => openSearch())));
  $("#searchMoreLocal")?.addEventListener("click", () => { data.shown = shownN + 60; paintSearchResults(data, tab, q); });
  $("#gitcodeMore")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget; btn.disabled = true;
    const tok0 = searchToken; /* v260 guard */
    try {
      const more = await fetchGitcode(q, gc.page + 1);
      if (tok0 !== searchToken || searchQuery.trim() !== q || searchTab !== tab) return;
      const have = new Set(gc.items.map((x) => (x.full_name||"").toLowerCase()));
      gc.items = gc.items.concat(more.items.filter((x) => !have.has((x.full_name||"").toLowerCase())));
      gc.page = more.page; gc.has_more = !!more.has_more;
      paintSearchResults(data, tab, q); /* cache object shared */
    } catch { btn.disabled = false; toast(T.loadFail); }
  });
}
async function runSearch(rawQ) {
  if (!rawQ) return;
  /* auditA P1-1: a direct search (chip/tab/Enter/history)
     supersedes any pending typed debounce */
  clearTimeout(searchDebounce); searchDebounce = null;
  const intent = parseSearchIntent(rawQ); /* v296 */
  const q = intent.q;
  if (intent.kind === "user" && searchTab !== "users") searchTab = "users";
  if (intent.kind === "topic" && searchTab !== "topics") searchTab = "topics";
  pushSearchHistory(rawQ.trim());
  window.GitGitSelfTrack?.recordSearch(); /* v418 count only, never the query */
  /* v297 search signal teaches taste (抖音搜索入推荐): topic/
     language/keyword searches nudge topicPref; exact repo/user
     lookups do not (one-off, not a taste). */
  if (recPrefs.personalized && intent.kind !== "repo" && intent.kind !== "user") {
    const terms = intent.kind === "topic" ? [intent.q]
      : intent.language ? [intent.language]
      : q.toLowerCase().split(/[\s,，、]+/).filter((w) => w.length >= 2 && w.length <= 40).slice(0, 4);
    for (const w of terms) {
      const k = String(w).toLowerCase().replace(/^topic:/, "");
      if (k) topicPref[k] = Math.max(-5, Math.min(8, (topicPref[k] || 0) + 0.35));
    }
    if (terms.length) persistPrefs();
  }
  searchCtl?.abort(); searchCtl = new AbortController(); const signal = searchCtl.signal;
  const token = ++searchToken, tab = searchTab; /* v260 */
  const box = $("#searchResults");
  if (lastSearch && lastSearch.q === q && lastSearch.tab === tab) {
    paintSearchResults(lastSearch.data, tab, q); return;
  }
  const cacheKey = tab + ":" + q.toLowerCase();
  const cached = searchCacheGet(cacheKey); /* v296 */
  if (cached) { lastSearch = { q, tab, data: cached }; paintSearchResults(cached, tab, q); return; }
  box.innerHTML = loadingState();
  try {
    await loadFeedPool().catch(() => null);
    /* auditA P0: serverSignal = the server vetted this query and
       returned something (items or a non-zero total on strict/
       relaxed). A zero-return — sensitive or genuine, by design
       indistinguishable — must not be repopulated from the local
       pool, and must not enter the result cache. */
    let data, serverSignal = false;
    if (tab === "users") {
      /* v295 exact login pinned: direct /users/{login} in parallel,
         exact > prefix > relevance (same class as repo exact) */
      const loginQ = q.trim().replace(/^@/, "");
      const exactUserP = /^[\w-]{1,39}$/.test(loginQ)
        ? ghSearch(`/users/${encodeURIComponent(loginQ)}`, signal).catch(() => null)
        : Promise.resolve(null);
      const r = await ghSearch(`/search/users?q=${encodeURIComponent(q)}&per_page=30`, signal);
      let users = (r.items || []).map((u) => ({ login: u.login, avatar: u.avatar_url, type: u.type, url: u.html_url }));
      const exactUser = await exactUserP;
      if (exactUser?.login && !users.some(
          (u) => u.login.toLowerCase() === exactUser.login.toLowerCase()))
        users.unshift({ login: exactUser.login, avatar: exactUser.avatar_url,
          type: exactUser.type, url: exactUser.html_url });
      serverSignal = users.length > 0 || r.total_count > 0;
      data = { users: rankSearchUsers(users, q),
        total: r.total_count, incomplete: !!r.incomplete_results };
    } else {
      const slug = q.toLowerCase().replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "");
      const ghQ = tab === "topics" && slug ? `topic:${slug}` : searchGhQuery(q.replace(/\b(?:language|lang):[\w+#.-]+/gi, " ").trim() || q) + (intent.language ? ` language:${intent.language}` : "");
      const rankQ = tab === "topics" && slug ? slug : q;
      const safeNorm = (repo) => {
        try { return borrowFromPool(normalizeRepo(repo)); } catch { return null; }
      };
      const seenRaw = new Set(); let raw = [];
      const eat = (items) => {
        for (const repo of items || []) {
          const k = (repo.full_name || "").toLowerCase();
          if (k && !seenRaw.has(k)) { seenRaw.add(k); raw.push(repo); }
        }
      };
      /* v295 owner/repo query: direct repos/{owner}/{repo} lookup
         in parallel and pinned by exact tier — search index order
         alone put a description-mention repo first (HKUDS/nanobot) */
      const exactM = tab === "repos"
        ? q.trim().match(/^([\w-]{1,39})\/([\w.-]{1,100})$/) : null;
      const exactRepoP = exactM
        ? ghSearch(`/repos/${encodeURIComponent(exactM[1])}/${encodeURIComponent(exactM[2])}`, signal)
            .catch(() => null)
        : Promise.resolve(null);
      let r;
      try {
        r = await ghSearch(`/search/repositories?q=${encodeURIComponent(ghQ)}&per_page=50`, signal);
      } catch (e) {
        const exactOnly = await exactRepoP;
        if (!exactOnly?.full_name) throw e;
        r = { items: [exactOnly], total_count: 1, incomplete_results: false };
      }
      eat([await exactRepoP].filter(Boolean));
      eat(r.items);
      let ranked = rankSearchItems(raw.map(safeNorm).filter(Boolean), rankQ);
      /* v218 pagination: page 2 when the first page ranks thin */
      if (ranked.length < 20 && Number.isFinite(r.total_count) &&
          r.total_count > 50 && token === searchToken) {
        const r2 = await ghSearch(
          `/search/repositories?q=${encodeURIComponent(ghQ)}&per_page=50&page=2`, signal)
          .catch(() => null);
        if (r2) { eat(r2.items);
          ranked = rankSearchItems(raw.map(safeNorm).filter(Boolean), rankQ); }
      }
      serverSignal = ranked.length > 0 || r.total_count > 0;
      /* v218 relaxed retry: drop the in: qualifier / OR the
         groups when strict relevance starves the result set.
         auditA P0: groups stay parenthesised — flattening to a
         bare bigram OR-chain (习近 OR 近平)拆词 bypassed the
         server sensitive zero-return. */
      if (ranked.length < 5 && token === searchToken) {
        const relaxed = searchGroups(q)
          .map((g) => g.length > 1 ? `(${g.join(" OR ")})` : g[0])
          .join(" OR ");
        const r3 = await ghSearch(
          `/search/repositories?q=${encodeURIComponent(relaxed)}&per_page=50`, signal)
          .catch(() => null);
        if (r3) { eat(r3.items);
          ranked = rankSearchItems(raw.map(safeNorm).filter(Boolean), rankQ);
          serverSignal = serverSignal || ranked.length > 0 ||
            r3.total_count > 0; }
      }
      /* v218 local pool (Chinese summary_zh/hook) merges in:
         pool hits the GitHub index missed still surface.
         auditA P0: only behind a server signal — an unfiltered
         pool merge repopulated sensitive zero-returns. */
      if (feedPool && serverSignal) {
        const poolRanked = rankSearchItems(feedPool.items, rankQ);
        const have = new Set(ranked.map((it) => it.full_name.toLowerCase()));
        const extra = poolRanked.filter(
          (it) => !have.has(it.full_name.toLowerCase()));
        if (extra.length) ranked = rankSearchItems([...ranked, ...extra], rankQ);
      }
      const poolTopics = tab === "topics"
        ? [...new Set([...(feedPool && serverSignal ? feedPool.items.flatMap((it) => it.topics || []) : []), /* auditA P0 pool gate */
            ...ranked.flatMap((it) => it.topics || [])])]
            .filter((t) => t.includes(slug || q.toLowerCase()))
            .sort((a, b) => (a === slug ? -1 : b === slug ? 1 : a.length - b.length))
            .slice(0, 12) : []; /* v295 exact topic chip first, pool or ranked */
      /* v218 GitCode as a paginated search source (repos tab) */
      let gitcode = null;
      if (tab === "repos" && q.length >= 2 && token === searchToken)
        gitcode = await fetchGitcode(q, 1, signal).catch(() => null);
      data = { items: ranked, topics: poolTopics, gitcode,
        total: r.total_count, incomplete: !!r.incomplete_results };
    }
    if (token !== searchToken) return;
    /* auditA P0 cache gate: zero-signal results never enter the
       cache, so a cache hit can never serve what the server
       would zero-return (GitCode items are server-gated on the
       raw query and may cache). */
    if (serverSignal || data.gitcode?.items?.length)
      searchCacheSet(cacheKey, data); /* v296 */
    lastSearch = { q, tab, data };
    paintSearchResults(data, tab, q);
  } catch (e) {
    if (token !== searchToken) return;
    box.innerHTML = errorState(e && e.rateLimited ? T.rateLimited : T.loadFail, "searchRetry");
    $("#searchRetry")?.addEventListener("click", () => runSearch(q));
  }
}

/* One canonical path to history/later: menu (or desktop nav) -> */

/* v270 star list: my GitHub stars as a first-class list — search,
   language filter, three sorts, unstar in place, tap to swipe.
   Data rides the profile proxy (own quota, 300 cap, shaped items);
   anonymous direct is the fallback and is honestly truncated. */
let starListCache = null; /* {login, items, truncated, at} */
async function renderStarList(box, token) {
  await ensureAuth().catch(() => {});
  if (token !== libraryRenderToken) return;
  if (!auth.user) {
    box.innerHTML = emptyState(ICONS.star, T.starsLogin) +
      `<button class="btn primary library-more" id="starsLogin">${T.login}</button>`;
    $("#starsLogin")?.addEventListener("click", () => { savePending("stars"); openLoginSheet(null, "stars"); });
    return;
  }
  const login = auth.user.login;
  let items, truncated = false;
  if (starListCache && starListCache.login === login && Date.now() - starListCache.at < 5*60*1000) {
    items = starListCache.items; truncated = starListCache.truncated;
  } else {
    try {
      const res = await fetchTimeout(`/api/profile?login=${encodeURIComponent(login)}`, {}, 12000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.starred_ok === false) throw new Error("profile");
      items = (data.starred || []).map((r) => borrowFromPool(normalizeRepo(r)));
      truncated = !!data.sections?.starred?.truncated;
    } catch {
      try {
        const raw = await ghDirect(`/users/${login}/starred?per_page=100`);
        items = raw.map((r) => borrowFromPool(normalizeRepo(r)));
        truncated = raw.length >= 100;
      } catch {
        if (token !== libraryRenderToken) return;
        box.innerHTML = errorState(T.loadFail, "starsRetry");
        $("#starsRetry")?.addEventListener("click", () => renderLibrary("stars"));
        return;
      }
    }
    if (token !== libraryRenderToken) return;
    starListCache = { login, items, truncated, at: Date.now() };
    for (const it of items) { auth.starred.add(it.full_name); itemByFull.set(it.full_name, it); }
  }
  if (!items.length) { box.innerHTML = emptyState(ICONS.starOutline, T.emptyLiked); return; }
  const langs = [...new Set(items.map((it) => it.language).filter(Boolean))];
  let query = "", lang = "", sort = "recent";
  const paint = () => {
    let view = items.filter((it) =>
      (!lang || it.language === lang) &&
      (!query || `${it.full_name} ${it.description || ""} ${it.language || ""} ${(it.topics || []).join(" ")}`
        .toLowerCase().includes(query)));
    if (sort === "most") view = [...view].sort((a, b) => b.stars - a.stars);
    else if (sort === "updated") view = [...view].sort((a, b) =>
      Date.parse(b.pushed_at || 0) - Date.parse(a.pushed_at || 0));
    const grid = box.querySelector("#starsGrid");
    grid.innerHTML = view.length
      ? `<div class="work-grid search-grid">${view.map(workTile).join("")}</div>`
      : emptyState(ICONS.search, T.starsNoMatch);
    box.querySelector("#starsCount").textContent =
      T.starsCount(view.length) + (truncated ? ` · ${T.starsTruncated}` : "");
    wireWorkTiles(grid, view);
    grid.querySelectorAll(".work-tile").forEach((tile) =>
      tile.addEventListener("click", () =>
        openListFeed(view, tile.dataset.full, `← ${T.myStars}`, () => renderLibrary("stars"))));
  };
  box.innerHTML = `
    <div class="stars-tools">
      <input id="starsQuery" type="search" inputmode="search" autocomplete="off"
        placeholder="${esc(T.starsSearch)}" aria-label="${esc(T.starsSearch)}">
      <div class="segmented stars-sort" role="group">
        ${[["recent", T.starsRecent], ["most", T.starsMost], ["updated", T.starsUpdated]]
          .map(([id, label]) => `<button data-ssort="${id}" class="${id === "recent" ? "active" : ""}" aria-pressed="${id === "recent"}">${label}</button>`).join("")}
      </div>
      ${langs.length > 1 ? `<div class="discover-channels stars-langs">
        <button class="chip discover-chip active" data-slang="" aria-pressed="true">${LANG === "zh" ? "全部" : "All"}</button>
        ${langs.map((l) => `<button class="chip discover-chip" data-slang="${esc(l)}" aria-pressed="false">${esc(l)}</button>`).join("")}
      </div>` : ""}
      <p class="list-note" id="starsCount"></p>
    </div>
    <div id="starsGrid"></div>`;
  box.querySelector("#starsQuery").addEventListener("input", (e) => {
    query = e.target.value.trim().toLowerCase(); paint();
  });
  box.querySelectorAll("[data-ssort]").forEach((b) => b.addEventListener("click", () => {
    sort = b.dataset.ssort;
    box.querySelectorAll("[data-ssort]").forEach((x) => {
      x.classList.toggle("active", x === b);
      x.setAttribute("aria-pressed", String(x === b));
    });
    paint();
  }));
  box.querySelectorAll("[data-slang]").forEach((b) => b.addEventListener("click", () => {
    lang = b.dataset.slang;
    box.querySelectorAll("[data-slang]").forEach((x) => {
      x.classList.toggle("active", x === b);
      x.setAttribute("aria-pressed", String(x === b));
    });
    paint();
  }));
  paint();
}

let libraryBackFn = null;
let libraryRenderToken = 0;
async function renderLibrary(tab, backFn, shown = 30, replace = false) {
  const focusCap = currentView === "library" ? captureFocus(libraryEl) : null; /* v183 */
  const token = ++libraryRenderToken;
  if (backFn !== undefined) libraryBackFn = backFn;
  showView("library");
  if (replace) replaceRoute("/library?tab=" + tab);
  else pushRoute("/library?tab=" + tab);
  const list = tab === "stars" ? [] : (tab === "later" ? laterList : historyList)
    .filter((h) => tab === "later" || !String(h.full_name || "").startsWith("news/"));
  libraryEl.innerHTML = `
  <div class="settings-wrap page-shell">
    ${pageShell({ title: tab === "stars" ? T.myStars : tab === "later" ? T.later : T.history, backId: "libraryBack", wrap: false, actions: list.length ? `<button class="btn ghost" id="libraryClear">${tab === "later" ? T.clearLater : T.clearHistory}</button>` : "" })}
    <div class="segmented search-tabs" role="group">
      <button data-ltab="stars" class="${tab === "stars" ? "active" : ""}" aria-pressed="${tab === "stars"}">${T.myStars}</button>
      <button data-ltab="history" class="${tab === "history" ? "active" : ""}" aria-pressed="${tab === "history"}">${T.history}</button>
      <button data-ltab="later" class="${tab === "later" ? "active" : ""}" aria-pressed="${tab === "later"}">${T.later}</button>
    </div>
    <div id="libraryList">${loadingState()}</div>
  </div>`;
  wireSegmented(libraryEl, "library");
  $("#libraryBack").addEventListener("click", () => {
    if (libraryBackFn) { const fn = libraryBackFn; libraryBackFn = null; fn(); }
    else goBackInApp(); /* v287 A07 */
  });
  libraryEl.querySelectorAll("[data-ltab]").forEach((b) =>
    b.addEventListener("click", () =>
      renderLibrary(b.dataset.ltab, undefined, 30, true))); /* v288 P2 */
  restoreFocus(libraryEl, focusCap); /* v183 */
  /* v156 clear is wired immediately (not after async item loading),
     and laterList is reassignable — clearing watch-later used to
     throw on a const assignment. */
  $("#libraryClear")?.addEventListener("click", () => {
    if (tab === "later") laterList = []; else historyList = [];
    persistPrefs(); /* v304 cleared: empty state shows it, no toast */ renderLibrary(tab);
  });
  const box = $("#libraryList");
  if (tab === "stars") { await renderStarList(box, token); return; }
  if (!list.length) {
    box.innerHTML = emptyState(tab === "later" ? ICONS.bookmark : ICONS.clock,
      tab === "later" ? T.emptyLater : T.emptyHistory);
    return;
  }
  await loadFeedPool().catch(() => null);
  if (token !== libraryRenderToken) return;
  /* Parallel resolve (order preserved): out-of-pool entries used to
     fetch one-by-one, so a 30-item history page could take 30 RTTs. */
  const resolved = await Promise.all(list.slice(0, shown).map(async (entry) => {
    if (String(entry.full_name).startsWith("news/")) {
      const ne = entry.title ? entry : (entry.news || {});
      return ne.title ? { kind: "news", full_name: entry.full_name,
        owner: ne.source || "", name: ne.title, title: ne.title,
        source: ne.source || "", url: ne.url || "", sig: ne.sig || "", exp: ne.exp || 0,
        summary: ne.summary || "",
        image: ne.image || "", published: ne.published || 0, stars: 0, forks: 0, topics: [] } : null;
    }
    let it = itemByFull.get(entry.full_name) || feedPool?.byName.get(entry.full_name);
    if (!it) {
      try { it = await fetchRepoDetail(entry.full_name); } catch { it = null; }
    }
    if (it) itemByFull.set(it.full_name, it);
    return it || null;
  }));
  if (token !== libraryRenderToken) return;
  const items = resolved.filter(Boolean);
  box.innerHTML = items.length
    ? `${tab === "history" ? `<p class="list-note">${T.historyNote}</p>` : ""}<div class="work-grid search-grid">${items.map(workTile).join("")}</div>${list.length > shown ? `<button class="btn ghost library-more" id="libraryMore">${T.loadMore}</button>` : ""}`
    : errorState(T.loadFail, "libraryRetry");
  $("#libraryMore")?.addEventListener("click", () => renderLibrary(tab, undefined, shown + 30));
  $("#libraryRetry")?.addEventListener("click", () => renderLibrary(tab));
  wireWorkTiles(box, items);
  box.querySelectorAll(".work-tile").forEach((tile) =>
    tile.addEventListener("click", () =>
      openListFeed(items, tile.dataset.full, `← ${tab === "later" ? T.later : T.history}`,
        () => renderLibrary(tab))));
}

/* v197 later buttons show saved state instead of always 稍后看 */
const laterLabel = (it) => laterList.some((x) => x.full_name === it.full_name)
  ? (LANG === "zh" ? "已在稍后看" : "Saved") : T.later;
function repaintLater(it) {
  const on = laterList.some((x) => x.full_name === it.full_name);
  document.querySelectorAll("#detailLater,#drLater,#nrLater,#newsLater,#menuLater").forEach((b) => {
    b.innerHTML = `${on ? ICONS.bookmarkFill : ICONS.bookmark}${laterLabel(it)}`;
    b.classList.toggle("on", on); /* v294 filled bookmark + state color */
    b.setAttribute("aria-pressed", String(on));
  });
}
function toggleLater(it) {
  const i = laterList.findIndex((x) => x.full_name === it.full_name);
  let msg;
  if (i >= 0) { laterList.splice(i, 1); msg = T.laterRemoved; }
  else { laterList.unshift({ full_name: it.full_name, ts: Date.now(),
      ...(it.kind === "news" ? { title: it.title, source: it.source, url: it.url,
        sig: it.sig || "", exp: it.exp || 0, /* v178 keep signed fetch working from later */
        summary: it.summary, image: it.image, published: it.published } : {}) });
    if (it.kind === "news") tuneNewsRatio(0.02); else learnTaste(it, 1.2);
    /* v200 eviction receipt, no internal cap number */
    msg = laterList.length > 500 ? T.laterEvicted : T.laterDone; }
  if (laterList.length > 500) laterList.length = 500;
  persistPrefs();
  if (!flushPrefs()) toast(T.storeFail);
  else if (msg === T.laterEvicted) toast(msg); /* v304 eviction is invisible, keep receipt */
  repaintLater(it); /* v197 */
  document.querySelectorAll("#detailLater,#drLater,#nrLater,#newsLater")
    .forEach((b) => fxPop(b)); haptic(8); /* v294 */
}
function blockAuthor(it, card) {
  const evicted = addCappedSet(blockedAuthors, it.owner.toLowerCase(), 500);
  persistPrefs();
  closeSheet();
  toast(!flushPrefs() ? T.storeFail
    : evicted.length ? T.blockedEvicted : T.blockedDone); /* v200 */
  /* v191 one removal system: re-anchor/refill/empty-state inside */
  removeFeedCardsWhere((ci) =>
    ci && String(ci.owner || "").toLowerCase() === it.owner.toLowerCase());
}
function openCardMenu(it, card) {
  /* v293 A20: news cards get the same long-press menu minus
     block-author — a news owner is the source name, blocking it
     would collide with repo authors of the same string. Poster
     goes through the news share preview, not the repo poster. */
  const isNews = it.kind === "news";
  openSheet(`
    <h2>${isNews ? esc(it.title) : `${esc(it.owner)} / ${esc(it.name)}`}</h2>
    ${whyRecommended(it) ? `<p class="why-rec">${esc(whyRecommended(it))}</p>` : ""}
    <div class="sheet-actions">
      <button class="btn" id="menuLater">${laterLabel(it)}</button>
      <button class="btn" id="menuPoster">${T.poster}</button>
      <button class="btn" id="menuNotInterested">${T.notInterested}</button>
      ${isNews ? "" : `<button class="btn" id="menuBlock">${T.blockAuthor} @${esc(it.owner)}</button>`}
    </div>`);
  $("#sheetLater")?.addEventListener("click", closeSheet);
  $("#menuLater").addEventListener("click", () => { toggleLater(it); closeSheet(); });
  $("#menuPoster").addEventListener("click", () =>
    isNews ? openNewsSharePreview(it) : makePoster(it));
  $("#menuNotInterested").addEventListener("click", () => markNotInterested(it, card));
  $("#menuBlock")?.addEventListener("click", () => blockAuthor(it, card));
}
/* v252 smart-card command: full command always visible (wraps,
   never truncated), copy button + long-press both copy. One
   delegated wiring for every card/rail/sheet instance. */
document.addEventListener("click", (e) => {
  const btn = e.target.closest?.("[data-copy-install]");
  if (!btn) return;
  e.stopPropagation();
  const code = btn.closest(".install-cmd")?.querySelector("[data-install-cmd]");
  if (code) copyWithFeedback(btn, code.textContent.trim());
});
let installPressT = 0;
document.addEventListener("pointerdown", (e) => {
  const code = e.target.closest?.("[data-install-cmd]");
  if (!code) return;
  clearTimeout(installPressT);
  installPressT = setTimeout(() => copyText(code.textContent.trim()), 550);
}, { passive: true });
for (const ev of ["pointerup", "pointercancel", "pointermove"])
  document.addEventListener(ev, () => clearTimeout(installPressT), { passive: true });


/* logo: software icon = black tile, white git (white tile only on dark ground); brand text gitgit;
   elsewhere serif gitgit text only, no blue background. */
function drawLogoBadge(ctx, x, y) {
  ctx.fillStyle = "#fff"; ctx.font = "400 64px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText("gitgit", x, y + 42);
  ctx.textBaseline = "alphabetic";
}
/* v208 gitgit-styled QR, ONE drawer for project + news share
   cards: white rounded card, ink modules with soft corners,
   rounded finder rings, tiny centre "g" badge on a white halo.
   Scannability contract: quiet zone kept, modules stay on-grid
   (radius <= 22% of cell), badge <= 13% of QR width (ECC M). */
async function drawGitgitQR(ctx, url, right, bottom, box) {
  const { qrMatrix } = await import("/qr.js?v=308");
  const matrix = qrMatrix(url);
  const pad = Math.round(box * 0.09);
  const cell = (box - pad * 2) / matrix.length;
  const x0 = right - box, y0 = bottom - box;
  ctx.beginPath(); ctx.roundRect(x0, y0, box, box, Math.round(box * 0.14));
  ctx.fillStyle = "#fff"; ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.12)"; ctx.lineWidth = 2; ctx.stroke();
  const ink = "#000000", r = cell * 0.22;
  const finder = (fx, fy) => {
    ctx.beginPath(); ctx.roundRect(fx, fy, cell * 7, cell * 7, cell * 1.9);
    ctx.fillStyle = ink; ctx.fill();
    ctx.beginPath(); ctx.roundRect(fx + cell, fy + cell, cell * 5, cell * 5, cell * 1.4);
    ctx.fillStyle = "#fff"; ctx.fill();
    ctx.beginPath(); ctx.roundRect(fx + cell * 2, fy + cell * 2, cell * 3, cell * 3, cell * 0.9);
    ctx.fillStyle = ink; ctx.fill();
  };
  matrix.forEach((row, ri) => row.forEach((dark, ci) => {
    if (!dark) return;
    const inFinder = (ri < 7 && ci < 7) || (ri < 7 && ci >= matrix.length - 7) ||
      (ri >= matrix.length - 7 && ci < 7);
    if (inFinder) return;
    ctx.beginPath();
    ctx.roundRect(x0 + pad + ci * cell, y0 + pad + ri * cell, cell, cell, r);
    ctx.fillStyle = ink; ctx.fill();
  }));
  finder(x0 + pad, y0 + pad);
  finder(x0 + pad + (matrix.length - 7) * cell, y0 + pad);
  finder(x0 + pad, y0 + pad + (matrix.length - 7) * cell);
  const bw = box * 0.13, bx = x0 + box / 2 - bw / 2, by = y0 + box / 2 - bw / 2;
  ctx.beginPath(); ctx.roundRect(bx - 4, by - 4, bw + 8, bw + 8, bw * 0.34);
  ctx.fillStyle = "#fff"; ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bw, bw * 0.3);
  ctx.fillStyle = "#000"; ctx.fill(); /* black tile, white git */
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `600 ${Math.round(bw * 0.36)}px 'EB Garamond', Georgia, serif`; /* v230 git badge */
  ctx.fillText("git", x0 + box / 2, y0 + box / 2 + bw * 0.04);
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
}
/* v218 poster copy speaks ONE language: contentLang() for the
   whole canvas (brand line, tag, fork chip, scan hint), not
   UI LANG for chrome + contentLang for body. */
function posterCopy(pref) {
  return pref === "zh"
    ? { brand: "像刷抖音一样刷 GitHub", newsTag: "资讯",
        scanRepo: "扫码刷这个项目", scanNews: "扫码读这篇资讯", fork: "复刻" }
    : { brand: "Swipe GitHub like a feed", newsTag: "News",
        scanRepo: "Scan to swipe this repo",
        scanNews: "Scan to read this story", fork: "Fork" };
}
function wrapPosterText(ctx, text, x, y, maxW, lineH, maxY) {
  const tokens = String(text || "").match(/[\u2e80-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]|[^\s\u2e80-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]+|\s+/g) || [];
  let line = "";
  for (const w of tokens) {
    if (ctx.measureText(line + w).width > maxW && line.trim()) {
      ctx.fillText(line.trim(), x, y); y += lineH; line = w.trimStart();
      if (y > maxY) return y;
    } else line += w;
  }
  if (line.trim() && y <= maxY) { ctx.fillText(line.trim(), x, y); y += lineH; }
  return y;
}
/* Share poster: preview first, then share/save/copy on confirm. */
async function buildPosterBlob(it) {
  {
    /* v208 QR drawn by drawGitgitQR (styled, shared with news) */
    const url = `${location.origin}/?repo=${encodeURIComponent(it.full_name)}`;
    const pref = contentLang(), copy = posterCopy(pref);
    const canvas = document.createElement("canvas");
    canvas.width = 1080; canvas.height = 1440;
    const ctx = canvas.getContext("2d");
    const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
    /* ambient gradient stage, brand header */
    const grad = ctx.createLinearGradient(0, 0, 0, 1440);
    grad.addColorStop(0, "#242424"); grad.addColorStop(0.55, "#111111"); grad.addColorStop(1, "#111111");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1080, 1440);
    drawLogoBadge(ctx, 72, 44);
    ctx.font = "600 30px 'IBM Plex Sans', 'PingFang SC', sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText(copy.brand, 72, 156);
    /* cover, rounded + hairline */
    rr(72, 196, 936, 468, 32); ctx.save(); ctx.clip();
    ctx.fillStyle = "#2c2c2c"; ctx.fillRect(72, 196, 936, 468);
    try {
      const img = new Image(); img.crossOrigin = "anonymous";
      /* v183 cover timeout: a hung OG image must not hang the poster */
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          img.onload = img.onerror = null; img.src = "";
          reject(new Error("poster cover timeout"));
        }, 8000);
        img.onload = () => { clearTimeout(timer); resolve(); };
        img.onerror = () => { clearTimeout(timer); reject(new Error("poster cover")); };
        img.src = mediaSrc(`https://opengraph.githubassets.com/1/${it.full_name}`); /* v359 CN direct */
      });
      ctx.drawImage(img, 72, 196, 936, 468);
    } catch { /* typographic fallback below still reads */
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.font = "600 72px 'EB Garamond', Georgia, serif"; ctx.textAlign = "center";
      ctx.fillText(it.name, 540, 448); ctx.textAlign = "left";
    }
    ctx.restore();
    rr(72, 196, 936, 468, 32);
    ctx.strokeStyle = "rgba(255,255,255,0.16)"; ctx.lineWidth = 2; ctx.stroke();
    /* repo + hook */
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = "600 34px 'IBM Plex Sans', 'PingFang SC', sans-serif";
    ctx.fillText(`@${it.owner}`, 72, 748);
    ctx.fillStyle = "#fff";
    let nameSize = 64;
    ctx.font = `800 ${nameSize}px 'IBM Plex Sans', 'PingFang SC', sans-serif`;
    while (ctx.measureText(it.name).width > 936 && nameSize > 30) {
      nameSize -= 4; ctx.font = `800 ${nameSize}px 'IBM Plex Sans', 'PingFang SC', sans-serif`; }
    ctx.fillText(it.name, 72, 824); /* v180 long names shrink, never overflow */
    /* v207 poster speaks the user's content language: zh summary
       first, else translate the hook, never raw English for zh */
    let hook = shortHook(it);
    if (pref === "zh" && it.summary_zh && !SPONSOR_RE.test(it.summary_zh)) hook = it.summary_zh;
    else if (textLang(hook) && textLang(hook) !== pref) {
      try { hook = await translateText(hook, { prio: 0, target: pref }); } catch { /* keep hook */ }
    }
    ctx.font = "500 40px 'IBM Plex Sans', 'PingFang SC', sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    let line = "", y = 896;
    /* v180 CJK has no spaces: wrap by measured width per token/char */
    const tokens = hook.match(/[\u2e80-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]|[^\s\u2e80-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]+|\s+/g) || [];
    for (const w of tokens) {
      if (ctx.measureText(line + w).width > 936 && line.trim()) {
        ctx.fillText(line.trim(), 72, y); y += 58; line = w.trimStart();
        if (y > 1010) break;
      } else line += w;
    }
    line = line.trim();
    if (line && y <= 1010) ctx.fillText(line, 72, y);
    /* stat chips */
    const chips = [`★ ${fmt(it.stars)}`, `${copy.fork} ${fmt(it.forks)}`,
      ...(it.language ? [it.language] : [])];
    let cx = 72; ctx.font = "700 32px 'IBM Plex Sans', 'PingFang SC', sans-serif";
    for (const c of chips) {
      const w = ctx.measureText(c).width + 48;
      rr(cx, 1064, w, 60, 30); ctx.fillStyle = "rgba(255,255,255,0.09)"; ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillText(c, cx + 24, 1105); cx += w + 18;
    }
    /* footer: scan hint + QR card */
    ctx.fillStyle = "#fff"; ctx.font = "700 36px 'IBM Plex Sans', 'PingFang SC', sans-serif";
    ctx.fillText(copy.scanRepo, 72, 1288);
    ctx.font = "600 30px 'IBM Plex Sans', 'PingFang SC', sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText("gitgit.songsong.win", 72, 1340);
    await drawGitgitQR(ctx, url, 1080 - 72, 1440 - 72, 252).catch(() => {}); /* v218 degrade no-QR */
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("poster_blob");
    return { blob, hook, url };
  }
}
async function openPosterPreview(it) {
  const url = `${location.origin}/?repo=${encodeURIComponent(it.full_name)}`;
  openSheet(`
    <h2>${T.posterPreview}</h2>
    ${apkDownloadHTML("apk-download-share")}
    <div class="poster-preview" id="posterPreview">
      <div class="poster-skeleton" aria-label="${T.posterMaking}"></div>
      <p class="poster-status">${T.posterMaking}</p>
    </div>
    <div class="sheet-actions poster-actions">
      <button class="btn primary" id="posterShare" disabled>${ICONS.share}${T.shareNow}</button>
      <button class="btn" id="posterSave" disabled>${ICONS.image}${T.saveImage}</button>
      <button class="btn" id="posterCopy">${ICONS.check}${T.copyLink}</button>
    </div>`);
  /* v178 capture THIS sheet's nodes + generation token before the
     await: global lookups after it let a slow poster A paint into
     poster B's sheet and stack A's share handler on B's buttons. */
  const box = $("#posterPreview"), shareBtn = $("#posterShare"),
    saveBtn = $("#posterSave"), copyBtn = $("#posterCopy");
  const gen = (openPosterPreview._gen = (openPosterPreview._gen || 0) + 1);
  const sheetId = sheetGen; /* v183 */
  const current = () => gen === openPosterPreview._gen &&
    sheetId === sheetGen && box?.isConnected;
  let built = null, objUrl = null;
  const fail = () => {
    if (!current()) return;
    box.innerHTML = `<p class="poster-status">${T.posterFail}</p>
      <button class="btn" id="posterRetry">${T.retry}</button>`;
    box.querySelector("#posterRetry")?.addEventListener("click", () => openPosterPreview(it));
  };
  try {
    /* v183 overall poster timeout -> honest fail + retry, no spinner forever */
    built = await Promise.race([
      buildPosterBlob(it),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("poster timeout")), 15000)),
    ]);
    objUrl = URL.createObjectURL(built.blob);
    if (!current()) { URL.revokeObjectURL(objUrl); return; }
    posterUrls.add(objUrl);
    box.innerHTML = `<img class="poster-img" src="${objUrl}" alt="${esc(it.full_name)}">`;
    shareBtn.disabled = false;
    saveBtn.disabled = false;
  } catch { fail(); }
  shareBtn?.addEventListener("click", async () => {
    if (!built) return;
    const file = new File([built.blob], `gitgit-${it.name}.png`, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] }))
        await navigator.share({ files: [file], title: it.full_name, text: built.hook });
      else if (navigator.share)
        await navigator.share({ title: `gitgit · ${it.full_name}`, text: built.hook, url });
      else throw new Error("no_share");
    } catch (e) { if (e?.name !== "AbortError") copyText(url, T.shareCopied); }
  });
  saveBtn?.addEventListener("click", () => {
    if (!built || !objUrl) return;
    /* v270: blob download is a dead tap in the Android shell and
       used to toast a fake success; go through the native bridge
       there and only claim saved when it actually saved. */
    if (window.GitgitAndroid?.saveImage) {
      const r = new FileReader();
      r.onload = () => toast(window.GitgitAndroid.saveImage(String(r.result), `gitgit-${it.name}.png`) ? T.savedImage : T.copyFail);
      r.onerror = () => toast(T.copyFail);
      r.readAsDataURL(built.blob);
      return;
    }
    const a = document.createElement("a");
    a.href = objUrl; a.download = `gitgit-${it.name}.png`; a.click();
    toast(T.savedImage);
  });
  copyBtn?.addEventListener("click", async () => {
    copyText(url, T.shareCopied);
  });
}
function makePoster(it) { openPosterPreview(it); }

function routeFromLocation(fromPop = false) {
  const m = location.pathname.match(/^\/@([^/]+)\/?$/);
  if (m) {
    let login = m[1];
    try { login = decodeURIComponent(login); } catch { /* keep raw */ }
    if (!validLogin(login)) {
      history.replaceState(null, "", "/");
      showView("home");
      return false;
    }
    /* v168: ?work= deep links were pushed by openAuthorFeed but
       never consumed — refresh/share landed on the profile instead
       of the work feed the URL names. Consume it: profile loads,
       then the author feed opens at that work (no extra push, so
       Back returns to the profile and Forward re-enters the feed). */
    const work = new URLSearchParams(location.search).get("work");
    if (work && validFullName(`${login}/${work}`)) {
      (async () => {
        await openProfile(login, false);
        if (location.pathname !== `/@${login}`) return;
        const d = profileCtx?.login === login ? profileCtx.data : null;
        for (const tab of ["works", "forks", "liked"]) {
          const items = Array.isArray(d?.[tab]) ? d[tab] : [];
          const hit = items.find((it) =>
            it.full_name?.toLowerCase() === `${login}/${work}`.toLowerCase());
          if (hit) { openAuthorFeed(login, items, hit.full_name, tab, false); return; }
        }
      })();
    } else {
      const list = new URLSearchParams(location.search).get("list");
      openProfile(login, false, "works",
        ["followers", "following"].includes(list) ? list : null); /* v287 A04 */
    }
    return true;
  }
  if (location.pathname === "/discover") { showView("discover"); renderDiscover(); return true; }
  if (location.pathname === "/settings") {
    /* v288 B2: ?section=qr|review|trTest|blocked is a real web
       sub-page (only that block); bare /settings in the shell is
       the native page. Review re-checks the owner gate here too. */
    const sec = new URLSearchParams(location.search).get("section");
    if (!LEGACY_NATIVE_FEATURES && (sec === "selftrack" || sec === "review")) history.replaceState(history.state, "", "/settings");
    /* v289 B2: review on a cold deep link arrives before auth —
       unknown identity keeps the section (renderSettings gates
       non-owners once ready); dropping it here made the review
       sub-page unreachable by link. */
    const wantSec = SETTINGS_SECTIONS.includes(sec) &&
      (sec !== "review" || auth.user?.id === OWNER_UID ||
       auth.state !== "ready") ? sec : null;
    if (!wantSec && !fromPop && openNativeSettings("settings")) {
      history.replaceState({ ggDepth: 0 }, "", "/");
      routeDepth = 0;
      showView("home");
      if (!feedEl.querySelector(".card[data-full]")) loadFeed(true);
      return true;
    }
    renderSettings(wantSec); showView("settings"); return true;
  }
  if (location.pathname === "/search") { renderSearch(); showView("search"); return true; }
  if (location.pathname === "/library") { const lt = new URLSearchParams(location.search).get("tab"); renderLibrary(["stars","later"].includes(lt) ? lt : "history", null); showView("library"); return true; }
  if (location.pathname === "/notifications") {
    if (!LEGACY_NATIVE_FEATURES) { history.replaceState(history.state, "", "/"); showView("home"); if (!feedEl.querySelector(".card[data-full]")) loadFeed(true); return false; }
    openNotifications(false); return true;
  }
  /* v180 Back to / must leave author/list feed state behind */
  if (feedMode !== "home") { feedMode = "home"; listBack = null; authorCtx = null;
    backPill.hidden = true; renderChannels(); showView("home");
    loadFeed(true, { restore: true }); /* v394 back restores the channel */ }
  else showView("home");
  return false;
}
window.addEventListener("popstate", () => {
  /* v168: a programmatic sheet close syncing its marker entry is
     not a navigation. A user Back while a sheet is open closes one
     sheet level (re-arming the marker if levels remain) instead of
     routing the view underneath the sheet. */
  if (sheetHistSuppress) {
    sheetHistSuppress = false;
    sheetMarkerTraversing = false;
    routeDepth = Number(history.state?.ggDepth) || 0;
    /* v305: Back was pressed mid-settle — this landing IS the
       navigation, route to the source view */
    if (sheetBackRequested) {
      sheetBackRequested = false;
      queuedRouteAfterSheet = null;
      routeFromLocation(true);
      return;
    }
    /* v305: a destination queued during the traversal applies
       now, on top of the source entry (Back returns there) */
    if (queuedRouteAfterSheet) {
      const q = queuedRouteAfterSheet;
      queuedRouteAfterSheet = null;
      if (q.replace) {
        routeDepth++;
        history.replaceState({ ggDepth: routeDepth }, "", q.path);
      } else pushRoute(q.path);
      return;
    }
    /* v305: sheet reopened while its marker was being removed —
       re-arm the marker so browser Back closes the sheet */
    if (sheetOpen && sheetHist && !history.state?.ggSheet) {
      history.pushState({ ggSheet: 1, ggDepth: routeDepth }, "", location.href);
      sheetHistUrl = location.href;
    }
    return;
  }
  sheetMarkerPendingClose = false; /* user traversal consumed it */
  routeDepth = Number(history.state?.ggDepth) || 0; /* v287 A07 */
  if (sheetOpen) {
    sheetHist = false;
    const levelsRemain = sheetStack.length > 0;
    const landedElsewhere = location.href !== sheetHistUrl;
    closeSheet();
    if (levelsRemain && sheetOpen) {
      history.pushState({ ggSheet: 1, ggDepth: routeDepth }, "", location.href);
      sheetHist = true;
      sheetHistUrl = location.href;
    }
    /* marker consumed at the same URL: view already correct.
       Landed on a different URL (navigated under the sheet):
       route to it now that the sheet is closed. */
    if (landedElsewhere && !sheetOpen) routeFromLocation(true);
    return;
  }
  routeFromLocation(true);
});

async function resumePending(pending, execute, authorizedKey = null) {
  /* Restore the exact card the user left from, then run the remembered */
  let it = itemByFull.get(pending.full_name) || pending.item;
  let card = feedEl.querySelector(`.card[data-full="${CSS.escape(pending.full_name)}"]`);
  if (!card) {
    try {
      it = { ...it, ...(await fetchRepoDetail(pending.full_name)) };
    } catch { /* fall back to the remembered snapshot */ }
    /* Late detail return for a held (non-executing) intent: if the
       user cancelled or another page saved a newer intent while
       the detail hung, do not insert/scroll for the stale one. */
    if (!execute) {
      const current = readPending();
      const stillOwns = current &&
        pendingIntentKey(current) === pendingIntentKey(pending);
      if (!stillOwns && !(!current && pending.heldInMemoryOnly)) return;
    }
    if (!it || !it.full_name) return;
    rendered.add(it.full_name);
    itemByFull.set(it.full_name, it);
    card = makeCard(it);
    const cards = [...feedEl.querySelectorAll(".card[data-full]")];
    const ref = cards[Math.min(pending.index || 0, cards.length)] || null;
    feedEl.insertBefore(card, ref);
  }
  feedEl.scrollTop = card.offsetTop;
  refreshStarBtn(card);
  if (!execute) return;
  if (pending.type === "star") {
    /* Latest-state check at write time: only the intent the user
       just confirmed (and already consumed) may write; a record
       still stored is paused/unconsumed and never replays. */
    const current = readPending();
    if (authorizedKey !== pendingIntentKey(pending) ||
        (current && pendingIntentKey(current) === pendingIntentKey(pending)))
      return;
    /* v200 unknown echo: delta 0, never guess-increment */
    if (!auth.starred.has(it.full_name))
      await setStar(it, card, true, auth.starredUnknown ? 0 : 1);
    /* v304 already-starred resume: star state already painted, no toast */
  } else if (pending.type === "fork") {
    openForkSheet(it, { skipCardCheck: true }); /* v183 just restored */
  }
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

/* notifications center (GitHub notifications scope) ---------- */
let notifFilter = "all", notifItems = [], notifGen = 0, notifMarkedAll = false, notifHasMore = false, notifInflight = null;
let notifState = "idle"; /* audit P1: idle|loading|ready|error — filter taps during loading must not render the stale list */
function reasonLabel(r) {
  return { mention: T.reasonMention, team_mention: T.reasonMention,
    participating: T.reasonParticipating, subscribed: T.reasonSubscribed,
    author: T.reasonAuthor, comment: T.reasonComment,
    review_requested: T.reasonReview, ci_activity: T.reasonCi,
    assign: T.reasonAssign, security_alert: LANG === "zh" ? "安全提醒" : "Security alert", state_change: LANG === "zh" ? "状态变更" : "State change" }[r] || (LANG === "zh" ? "通知" : "Notification");
}
async function openNotifications(push = true) {
  if (!LEGACY_NATIVE_FEATURES) { showView("home"); return; }
  if (notifInflight) return notifInflight; /* v198 single-flight */
  notifInflight = openNotificationsOnce(push).finally(() => { notifInflight = null; });
  return notifInflight;
}
async function openNotificationsOnce(push = true) {
  /* v287 A07: returning (Back/popstate) to a ready list reuses it —
     no refetch, scroll and filter stay where the user left them. */
  if (!push && notifState === "ready" && $("#notifList")) {
    showView("notifications");
    renderNotifList();
    return;
  }
  const gen = ++notifGen; notifMarkedAll = false; /* v179 generation token */
  const intent = captureAuthIntent(); /* v183 */
  await ensureAuth();
  if (gen !== notifGen || !authIntentCurrent(intent)) return;
  if (!auth.user) { savePending("notifications"); openLoginSheet(null, "notifications"); return; }
  showView("notifications");
  if (push) pushRoute("/notifications");
  notifEl.innerHTML = pageShell({ title: T.notifications, backId: "notifBack",
    actions: `<button class="btn ghost" id="notifMarkAll">${T.notifMarkAll}</button>`, body: `
    <div class="segmented notif-seg">${[["all", T.notifAll], ["unread", T.notifUnread],
      ["mention", T.notifMention], ["participating", T.notifParticipating]]
      .map(([k, label]) => `<button data-f="${k}" class="${k === notifFilter ? "active" : ""}" aria-pressed="${k === notifFilter}">${label}</button>`).join("")}</div>
    <div id="notifList">${loadingState()}</div>` });
  $("#notifBack")?.addEventListener("click", () => goBackInApp()); /* v287 A07 */
  notifEl.querySelectorAll(".notif-seg button").forEach((btn) =>
    btn.addEventListener("click", () => {
      notifFilter = btn.dataset.f;
      notifEl.querySelectorAll(".notif-seg button").forEach((x) =>
        { x.classList.toggle("active", x === btn); x.setAttribute("aria-pressed", String(x === btn)); });
      renderNotifList();
    }));
  $("#notifMarkAll").addEventListener("click", async (e) => {
    /* audit P1: mark-all shows busy and cannot double-fire */
    const btn = e.currentTarget;
    if (btn.disabled) return;
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    try {
      const r = await fetchTimeout("/api/notifications", { method: "PATCH",
        headers: { "Content-Type": "application/json" }, body: "{}" }, 9000).catch(() => null);
      if (!r || !r.ok) { toast(T.loadFail); return; }
      notifMarkedAll = true; /* v179 in-flight GET must not resurrect unread */
      notifItems.forEach((i) => { i.unread = false; });
      renderNotifList();
    } finally {
      btn.disabled = false;
      btn.removeAttribute("aria-busy");
    }
  });
  notifState = "loading"; /* audit P1 */
  try {
    const res = await fetchTimeout("/api/notifications?all=1", { cache: "no-store" }, 9000);
    if (res.status === 401) { if (gen === notifGen) notifState = "error"; sessionExpired(null, "me"); return; }
    if (!res.ok) throw new Error("notifications " + res.status);
    if (gen !== notifGen) return;
    const nd = await res.json();
    if (gen !== notifGen) return;
    notifItems = nd.items || [];
    notifHasMore = !!nd.has_more; /* v198 has_more != unread overflow */
    if (notifMarkedAll) notifItems.forEach((i) => { i.unread = false; });
    notifState = "ready";
  } catch {
    if (gen !== notifGen) return;
    notifState = "error";
    const l = $("#notifList");
    if (l) { l.innerHTML = errorState(T.loadFail, "notifRetry");
      /* v179 retry must not push another /notifications history entry */
      $("#notifRetry")?.addEventListener("click", () => openNotifications(false)); }
    return;
  }
  renderNotifList();
}
/* v287 A13: main tap opens the repo detail in-site with a
   notification-context banner (title + type + GitHub original as a
   secondary link); the external icon on the right is the way out.
   No repo on the item = fall back to the external page. The sheet
   opens immediately (pool paint or banner+loading), never waits
   for the network. Mark-read behaviour unchanged. */
function notifBannerHTML(item) {
  const url = item.html_url && safeHref(item.html_url);
  return `<div class="notif-banner"><span class="notif-banner-main">
    <small>${esc(T.notifFrom)} · ${esc(reasonLabel(item.reason))}</small>
    <b>${esc(item.title)}</b></span>
    ${url ? `<a class="notif-banner-link" href="${esc(url)}" target="_blank" rel="noopener">${ICONS.external}${esc(T.notifOriginal)}</a>` : ""}
  </div>`;
}
async function openNotifDetail(item, tok, retry = false) {
  if (!item) return;
  if (!validFullName(item.repo || "")) {
    if (item.html_url && safeHref(item.html_url))
      window.open(safeHref(item.html_url), "_blank", "noopener");
    return;
  }
  const pool = itemByFull.get(item.repo) || feedPool?.byName.get(item.repo);
  /* v289 A13: retry may reuse only THIS notification's sheet.
     sheetOpen alone reused whatever sheet happened to be open
     (another detail, lightbox…), painting the banner over it
     without a stack level to return to. The marker is set on
     every paint below and cleared by openSheet for any other
     sheet, so identity — not mere openness — decides. */
  const notifKey = String(item.id ?? `${item.repo}|${item.title || ""}`);
  if (pool && !retry) {
    renderDetail(borrowFromPool(pool));
    sheetBodyEl.insertAdjacentHTML("afterbegin", notifBannerHTML(item));
  } else if (retry && sheetOpen &&
      sheetBodyEl.dataset.notifDetail === notifKey) {
    /* v288 P2 A13: retry reuses the open sheet — openSheet again
       stacked one history/sheet level per retry tap. */
    sheetBodyEl.innerHTML = notifBannerHTML(item) + loadingState();
  } else {
    openSheet(notifBannerHTML(item) + loadingState(), "detail");
  }
  sheetBodyEl.dataset.notifDetail = notifKey;
  const sheetId = sheetGen;
  try {
    const en = borrowFromPool(normalizeRepo(await ghDirect(`/repos/${item.repo}`)));
    if (tok !== renderNotifList._t || !sheetOpen || sheetGen !== sheetId) return;
    itemByFull.set(en.full_name, en);
    renderDetail(en, true, true);
    sheetBodyEl.insertAdjacentHTML("afterbegin", notifBannerHTML(item));
    sheetBodyEl.dataset.notifDetail = notifKey; /* v289 enrich redraw cleared it */
  } catch {
    if (tok !== renderNotifList._t || !sheetOpen || sheetGen !== sheetId) return;
    if (!pool) sheetBodyEl.innerHTML = notifBannerHTML(item) +
      errorState(T.loadFail, "notifDetailRetry");
    const retry = sheetBodyEl.querySelector("#notifDetailRetry");
    retry?.addEventListener("click", () => openNotifDetail(item, tok, true));
  }
}
function markNotifRead(item, row) {
  if (!item?.unread) return;
  item.unread = false;
  row?.classList.remove("unread");
  row?.querySelector(".notif-dot")?.remove();
  /* v198 mark-read failure rolls back instead of resurrecting */
  fetchTimeout("/api/notifications", { method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: item.id }) }, 9000)
    .then((r) => { if (!r.ok) throw new Error("mark"); })
    .catch(() => { item.unread = true; renderNotifList(); toast(T.loadFail); });
}
function renderNotifList() {
  const list = $("#notifList");
  if (!list) return;
  /* audit P1: during load (or after error) a filter tap only moves
     the segmented selection — it must not paint the previous
     visit's items as if they were the fresh result. The pending
     load renders with the then-current filter when it lands. */
  if (notifState === "loading") { list.innerHTML = loadingState(); return; }
  if (notifState !== "ready") return;
  const items = notifItems.filter((i) =>
    notifFilter === "all" ? true
    : notifFilter === "unread" ? i.unread
    : notifFilter === "mention" ? /mention/.test(i.reason)
    : ["participating", "comment", "author", "review_requested",
       "assign", "mention", "team_mention"].includes(i.reason)); /* v198 GitHub participating */
  const emptyCopy = { all: T.notifEmpty, unread: T.notifEmptyUnread,
    mention: T.notifEmptyMention, participating: T.notifEmptyParticipating }[notifFilter];
  /* v200 has_more declared under EVERY filter; empty state
     downgrades to "none in this batch" instead of asserting none */
  list.innerHTML = (notifHasMore
      ? `<p class="list-note">${esc(T.notifMore)}</p>` : "") +
    (items.length ? items.map((i) => `
    <div class="notif-row-wrap">
    <button class="notif-row${i.unread ? " unread" : ""}" data-id="${esc(i.id)}" data-repo="${esc(i.repo)}">
      ${avatarHTML(i.repo, i.avatar, "avatar-notif")}
      <span class="notif-main"><b>${esc(i.title)}</b>
      <small>${esc(i.repo)} · ${esc(reasonLabel(i.reason))}${relTime(i.updated_at) ? " · " + esc(relTime(i.updated_at)) : ""}</small></span>
      ${i.unread ? `<span class="notif-dot" aria-label="${T.notifUnread}"></span>` : ""}
    </button>
    ${i.html_url && safeHref(i.html_url) ? `<button class="notif-external" data-ext="${esc(i.id)}" aria-label="${esc(T.notifOpenExternal)}">${ICONS.external}</button>` : ""}
    </div>`).join("")
    : emptyState(ICONS.bell, notifHasMore ? T.notifEmptyBatch : emptyCopy));
  list.querySelectorAll(".notif-row").forEach((row) =>
    row.addEventListener("click", () => {
      const tok = (renderNotifList._t = (renderNotifList._t || 0) + 1); /* v185 */
      const item = notifItems.find((x) => String(x.id) === row.dataset.id);
      if (item && row.dataset.repo && !validFullName(row.dataset.repo))
        item.repo = ""; /* v168 shape gate before any repo route */
      markNotifRead(item, row);
      openNotifDetail(item, tok); /* v287 A13 in-site first */
    }));
  list.querySelectorAll(".notif-external").forEach((btn) =>
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const item = notifItems.find((x) => String(x.id) === btn.dataset.ext);
      markNotifRead(item, btn.closest(".notif-row-wrap")?.querySelector(".notif-row"));
      if (item?.html_url && safeHref(item.html_url))
        window.open(safeHref(item.html_url), "_blank", "noopener");
    }));
}

/* #28: boot routes synchronously (cold /settings, pending
   notifications) into showView -> hideRefreshNotice, which reads
   these timers; they must initialize before boot runs, not after. */

(async function boot() {
  let pending = readPending();
  /* Claim write intents synchronously, before auth/feed waits:
     a concurrent page or refresh then sees held=true and can
     only prompt, never replay the stored record as a write. */
  if (pending && pendingIsWrite(pending)) {
    const claimed = holdPending(pending, authHint?.login || null);
    pending = claimed.superseded ? null : claimed;
  }
  try { if (window.GitGitFeedV1) await window.GitGitFeedV1.init(); } catch { /* local snapshot optional */ }
  if (pending && CHANNEL_IDS.includes(pending.channel)) channel = pending.channel;
  setNavLabels();
  renderChannels();
  renderAuthBtn();
  /* Anonymous visit counter: once per browser session, no payload. */
  try {
    if (!sessionStorage.getItem("gitgit:counted")) {
      sessionStorage.setItem("gitgit:counted", "1");
      navigator.sendBeacon?.("/api/stats") ||
        fetch("/api/stats", { method: "POST", keepalive: true }).catch(() => {});
    }
  } catch { /* stats never block the feed */ }
  const params = new URLSearchParams(location.search);
  const authParam = params.get("auth");
  const authReason = params.get("reason");
  const repoParam = params.get("repo");
  const newsParam = params.get("n"); /* v218 poster QR short link */
  if (authParam || repoParam || newsParam) {
    /* strip auth/repo but keep ?work= deep-link state */
    const keep = new URLSearchParams();
    if (params.get("work")) keep.set("work", params.get("work"));
    const qs = keep.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
  }
  /* v183 route FIRST, pending never blocks first paint:
     - non-home deep link renders its view immediately and does
       NOT download the home feed behind it;
     - destination pendings (settings/follow/me/notifications)
       paint their destination shell immediately, no home feed;
     - feed pendings/repo/home paint the feed skeleton, auth and
       feed resolve in parallel, resume runs after — and only if
       the user has not navigated away meanwhile. */
  const homePath = location.pathname === "/";
  let feedP = null, profileP = null;
  if (!homePath) {
    routeFromLocation();
  } else if (pending?.type === "settings") {
    openSettings();
  } else if (pending?.type === "follow" && validLogin(pending.login)) {
    profileP = openProfile(pending.login, false);
  } else if (pending?.type === "me") {
    profileEl.innerHTML = loadingState(T.profileLoading);
    showView("profile");
  } else if (LEGACY_NATIVE_FEATURES && pending?.type === "notifications") {
    notifEl.innerHTML = loadingState();
    showView("notifications");
  } else {
    /* v436: a stale Following pending intent lands on Hot —
       the partition entry is hidden, its code is retained. */
    showView("home");
    feedP = loadFeed(true);
  }
  const bootIntent = authIntentGen;
  const userMoved = () => authIntentGen !== bootIntent;
  const authP = loadAuth();
  /* #28 login return: auth retries can take ~14s; the 6s race
     dropped the resume/toast on slow networks. When returning
     from sign-in (or resuming a pending action) wait for the
     verdict; plain cold start keeps the race so first paint
     never hangs on auth. */
  if (authParam || pending) await authP.catch(() => {});
  else await Promise.race([authP, new Promise((r) => setTimeout(r, 6000))]);
  if (feedP) await Promise.race([feedP, new Promise((r) => setTimeout(r, 8000))]);
  if (profileP) await profileP.catch(() => {});
  /* v360: start realtime sync only after the first feed batch is rendered */
  if (window.GitGitFeedV1) {
    window.__gitgitV1OnNew = v1OnNew;
    window.__gitgitV1KnownIds = () => new Set((feedPool?.items || []).map((it) => String(it.id)));
    Promise.resolve(window.GitGitFeedV1.init())
      .then(() => window.GitGitFeedV1.start())
      .catch(() => { /* fallback chain stays usable */ });
  }
  /* v289 B2: auth landing re-renders settings; a review section
     kept through the unknown-identity window must now render its
     card and auto-load the queue (section arg = explicit entry). */
  if (currentView === "settings" && !userMoved())
    renderSettings(settingsSection === "review" ? "review" : undefined);
  /* resume dispatch through the pending-intent registry: */
  /* #28 a cached avatar hint paints the button but is NOT a
     confirmed session: only a ready identity verdict may execute
     a pending write or claim sign-in success. Unknown identity
     keeps the intent behind an explicit retry/cancel notice. */
  const confirmedUser = () => auth.state === "ready" && auth.user ? auth.user : null;
  let canExecute = !!confirmedUser() && authParam !== "error" && authParam !== "soon";
  let authorizedIntentKey = null; /* set only by explicit confirm */
  Object.assign(PENDING_RESUME, {
    star: (p) => resumePending(p, canExecute, authorizedIntentKey),
    fork: (p) => resumePending(p, canExecute),
    follow: async (p) => {
      if (profileCtx?.login !== p.login) await openProfile(p.login, false);
      const storedFollow = readPending();
      if (canExecute && authorizedIntentKey === pendingIntentKey(p) &&
          !(storedFollow && pendingIntentKey(storedFollow) === pendingIntentKey(p)) &&
          !userMoved() && profileCtx?.data && !profileCtx.data.is_following)
        await toggleFollow(p.login);
    },
    /* v436: Following entry hidden — a stale pending intent
       resolves to staying home; feed code retained below. */
    following: async () => {},
    comment: async (p) => {
      const it = p.item?.kind === "news" || isGitcode(p.item) ? p.item : itemByFull.get(p.full_name) || p.item;
      if (it) openComments(it, { skipCardCheck: true, guestDraft: p.guestDraft ? p.ts : 0 });
    },
    notifications: async () => {
      if (LEGACY_NATIVE_FEATURES && confirmedUser()) openNotifications(false);
      else { routeFromLocation(); if (!feedEl.querySelector(".card[data-full]")) loadFeed(true); }
    },
    settings: async () => { if (currentView !== "settings") openSettings(); },
    stars: async () => { if (confirmedUser()) renderLibrary("stars", null); },
    home: async () => { showView("home"); },
    me: async () => {
      const me = confirmedUser();
      if (me) await openProfile(me.login, false);
      else { routeFromLocation(); if (!feedEl.querySelector(".card[data-full]")) loadFeed(true); }
    },
  });
  const routeMatchesPending = (p) => homePath ||
    (p.type === "settings" && location.pathname === "/settings") ||
    (p.type === "notifications" && location.pathname === "/notifications") ||
    (p.type === "stars" && location.pathname === "/library") ||
    (p.type === "follow" &&
      location.pathname.toLowerCase() === "/@" + String(p.login || "").toLowerCase()) ||
    (p.type === "me" && confirmedUser() &&
      location.pathname.toLowerCase() === "/@" + confirmedUser().login.toLowerCase());
  /* Intent types that write or open personal data; the rest
     (comment/settings/home) never needed a session to resume. */
  const AUTH_GATED = ["star", "fork", "follow", "notifications", "stars", "me"];
  let authNoticeShown = false;
  function showAuthRetryNotice(p) {
    authNoticeShown = true;
    let ownedIntent = null;
    if (p) {
      /* Synchronous, before any detail fetch: revoke auto-execute
         eligibility in storage first; the prompt never waits on
         the target card/detail returning. */
      p = holdPending(p, authHint?.login || null);
      if (p.superseded) { authNoticeShown = false; return null; }
      ownedIntent = p;
      if (p.heldUnsafe) p = null; /* cannot make storage safe: no recovery,
         but cancel/leave may still clear this page's own record */
    }
    document.querySelector(".auth-retry-notice")?.remove();
    const el = document.createElement("div");
    el.className = "auth-retry-notice";
    el.setAttribute("role", "alert");
    el.innerHTML = `<span class="auth-retry-text">${esc(p ? T.authUnconfirmed : T.authUnconfirmedPlain)}</span>` +
      `<button class="btn primary auth-retry-btn">${esc(T.loginRetry)}</button>` +
      `<button class="btn auth-retry-cancel">${esc(T.cancel)}</button>`;
    document.body.appendChild(el);
    const retryBtn = el.querySelector(".auth-retry-btn");
    const cancelBtn = el.querySelector(".auth-retry-cancel");
    let busy = false, done = false, cancelled = false, confirmAccount = null;
    const intentKey = pendingIntentKey(p);
    /* The confirm prompt names the exact write: action + target. */
    const actionDetail = !p ? "" :
      p.type === "star" ? T.authStarTarget(p.full_name) :
      p.type === "follow" ? T.authFollowTarget(p.login) : "";
    const confirmText = (login) => {
      const hintLogin = p?.holdHint || authHint?.login || null;
      return hintLogin && hintLogin.toLowerCase() !== login.toLowerCase() ?
        T.authAccountChanged(login, actionDetail) :
        T.authHeldConfirm(login, actionDetail);
    };
    /* Held intent reopened with a confirmed session (refresh / new
       page): prompt for that exact account, execute nothing yet. */
    const bootMe = p ? confirmedUser() : null;
    if (bootMe) {
      confirmAccount = bootMe.login;
      el.querySelector(".auth-retry-text").textContent =
        confirmText(bootMe.login);
      retryBtn.textContent = T.authConfirmAction;
    }
    cancelBtn.addEventListener("click", () => {
      if (done) return;
      cancelled = true; clearPendingIfOwner(ownedIntent); el.remove();
    });
    retryBtn.addEventListener("click", async () => {
      if (busy || done) return; /* double-tap never double-executes */
      busy = true; retryBtn.disabled = true; retryBtn.setAttribute("aria-busy", "true");
      const verdictSeqBefore = auth.verdictSeq || 0;
      const expectedAccount = confirmAccount;
      /* force: manual retry revalidates now, never sits out the
         60s failure cooldown or a stale in-flight verdict */
      await loadAuth(true).catch(() => {});
      busy = false; retryBtn.disabled = false; retryBtn.removeAttribute("aria-busy");
      if (cancelled || done) return;
      if (userMoved()) { /* left/channel-switched: late verdict must not hijack or write */
        done = true; clearPendingIfOwner(ownedIntent); el.remove(); return;
      }
      if (document.hidden) return; /* background late result: wait for a foreground retry */
      /* Intent superseded/cleared elsewhere (another page): this
         prompt no longer owns it; write nothing, keep the newer one.
         A held-in-memory intent owns the empty slot only. */
      if (p) {
        const storedNow = readPending();
        const stillOwns = storedNow && pendingIntentKey(storedNow) === intentKey;
        if (!stillOwns && !(!storedNow && p.heldInMemoryOnly)) {
          done = true; el.remove(); return;
        }
      }
      const me = confirmedUser();
      const verdict = auth.verdict;
      const decision = authRetryDecision({
        fresh: !!(verdict && verdict.seq > verdictSeqBefore && verdict.ok),
        verdictLogin: verdict?.login || null,
        meLogin: me?.login || null,
        expectedAccount,
        hintLogin: p?.holdHint || authHint?.login || null,
        writeType: !!(p && (p.type === "star" || p.type === "follow")),
      });
      if (decision === "hold") return; /* this request did not confirm: keep intent + notice */
      if (decision === "signed-out") { /* fresh verdict: signed out, not a failure */
        done = true; clearPendingIfOwner(ownedIntent); el.remove(); toast(T.authErr); return;
      }
      if (decision === "reconfirm") { /* first reveal, or account
         differs from the one this prompt named: show account +
         action + target, keep the intent, zero writes */
        confirmAccount = me.login;
        el.querySelector(".auth-retry-text").textContent =
          confirmText(me.login);
        retryBtn.textContent = T.authConfirmAction;
        return;
      }
      done = true; el.remove();
      /* Consume-and-verify before executing: paused, superseded
         or unremovable records write nothing. At most once. */
      if (p && !consumePending(ownedIntent)) return;
      authorizedIntentKey = intentKey;
      /* Explicit confirm + this click's fresh verdict is the
         authorization; a stale ?auth= marker no longer vetoes. */
      canExecute = true;
      if (p) { if (routeMatchesPending(p)) await PENDING_RESUME[p.type](p); }
      else toast(T.authOk);
    });
    return p;
  }
  const identityUnknown = auth.state !== "ready" && authParam !== "error" && authParam !== "soon";
  if (pending && PENDING_RESUME[pending.type]) {
    if ((identityUnknown ||
         pendingNeedsConfirm(pending, AUTH_GATED.includes(pending.type))) &&
        AUTH_GATED.includes(pending.type) &&
        !userMoved() && routeMatchesPending(pending)) {
      /* Hold + prompt synchronously first: a hanging detail fetch
         must not leave the intent auto-executable for a refresh.
         Card restore follows without blocking the prompt. */
      const held = showAuthRetryNotice(pending);
      if (held && (held.type === "star" || held.type === "fork"))
        resumePending(held, false).catch(() => {});
    } else {
      /* user navigated away while auth/feed resolved: pending dies
         here instead of hijacking their new view (or a future boot);
         only this page's own intent dies, never a newer one */
      const ownedPending = clearPendingIfOwner(pending);
      /* v183 deep link wins: on a non-home route only a pending whose
         destination IS that route resumes; the rest die here. A
         superseded/cancelled intent never auto-executes late. */
      if (ownedPending && !userMoved() && routeMatchesPending(pending))
        await PENDING_RESUME[pending.type](pending);
      if (authParam === "ok" && auth.state === "ready" && !confirmedUser() && !userMoved())
        toast(T.authErr); /* returned signed out: say so, never authOk */
    }
  } else if (authParam === "ok" && identityUnknown && !userMoved()) {
    showAuthRetryNotice(null);
  }
  if (repoParam && homePath && validFullName(repoParam) &&
      !userMoved() && currentView === "home" && !sheetOpen) {
    try {
      const item = await fetchRepoDetail(repoParam);
      if (userMoved() || currentView !== "home" || sheetOpen) { /* moved on */ }
      else if (item && !rendered.has(item.full_name)) {
        rendered.add(item.full_name);
        itemByFull.set(item.full_name, item);
        const spacer = feedEl.querySelector(".feed-spacer");
        if (spacer) spacer.after(makeCard(item));
        else feedEl.prepend(makeCard(item));
        feedEl.scrollTop = 0;
      } else if (item) { /* v180 already rendered: go to it */
        const c = feedEl.querySelector(`.card[data-full="${CSS.escape(item.full_name)}"]`);
        if (c) feedEl.scrollTop = c.offsetTop;
      }
    } catch { /* ignore deep link failure */ }
  }
  if (newsParam && homePath && !userMoved() && currentView === "home" && !sheetOpen) {
    const items = await loadNews().catch(() => []);
    const hit = items.find((n) => hashNum(n.url).toString(36) === newsParam);
    if (hit && !userMoved() && currentView === "home") openNewsPost(hit);
    else if (!userMoved()) toast(T.searchEmpty);
  }
  if (authParam === "mirror" && location.hostname === "gitgit.pages.dev" && !userMoved()) {
    openLoginSheet(null, auth.user ? "reauthorize" : "home");
  } else if (!repoParam && !newsParam && !pending && homePath) { maybeShowGuide(); maybeShowFirstLoginGuide(); }
  if (authParam === "ok" && !pending && confirmedUser()) toast(T.authOk); /* v199 URL/hint alone is not proof */
  else if (authParam === "ok" && !pending && !authNoticeShown && auth.state === "ready") toast(T.authErr);
  else if (authParam === "soon") toast(T.authSoon);
  else if (authParam === "error") {
    toast(T.authReason[authReason] || T.authErr);
    if (!auth.user && authReason !== "denied" && authReason !== "secret")
      setTimeout(() => {
        if (!userMoved() && currentView === "home" && !sheetOpen) {
          savePending("home"); openLoginSheet(null, "home");
        }
      }, 650);
  }
})();

/* continuous curvature fallback (browsers without corner-shape): the same
   design-system cubic curve becomes a clip-path sized to the real box.
   Pills and circles keep their native round shape; zero radius clears stale clips. */
(function squircleFallback() {
  const forced = new URLSearchParams(location.search).has("squircle-fallback");
  if (!forced && CSS.supports("corner-shape: superellipse(1.5)")) return;
  document.body.classList.add("squircle-fallback");
  const SEL = ".card .media,.news-media,.skeleton .sk-media,.skeleton .sk," +
    ".work-tile,.work-og,.author-row,.settings-card,.settings-row-btn," +
    ".segmented,.segmented button,.btn,.follow-btn,.search-box input," +
    ".sheet-cover,.sheet-media,.install-row,.copy-btn,.profile-partial," +
    "#sheet,.sk-retry,.poster-img,.poster-skeleton,.gallery-item," +
    ".guide-ic,.guide-terms,.mirror-link,.menu-list,.partition-chip," +
    ".topic-chip,.topic-link,.smart-chip,.switch,.profile-tabs," +
    ".page-shell-title,.people-title,.page-shell-head>button.icon-btn,.people-head>button.icon-btn,.sheet-close";
  const seen = new WeakSet();
  const apply = (el) => {
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) { el.style.clipPath = ""; return; }
    const cs = getComputedStyle(el);
    const rad = (v) => Math.min(parseFloat(v) || 0, w / 2, h / 2);
    const radii = [
      rad(cs.borderTopLeftRadius), rad(cs.borderTopRightRadius),
      rad(cs.borderBottomRightRadius), rad(cs.borderBottomLeftRadius),
    ];
    applyCurveToElement(el, radii);
  };
  const ro = new ResizeObserver((es) => es.forEach((e) => apply(e.target)));
  const scan = (root) => {
    const els = root.matches?.(SEL) ? [root, ...(root.querySelectorAll?.(SEL) || [])]
      : [...(root.querySelectorAll?.(SEL) || [])];
    els.forEach((el) => { if (!seen.has(el)) { seen.add(el); ro.observe(el); apply(el); } });
  };
  const unscan = (root) => {
    const els = root.matches?.(SEL) ? [root, ...(root.querySelectorAll?.(SEL) || [])]
      : [...(root.querySelectorAll?.(SEL) || [])];
    els.forEach((el) => ro.unobserve(el));
  };
  scan(document);
  new MutationObserver((ms) => ms.forEach((m) => {
    m.addedNodes.forEach((n) => { if (n.nodeType === 1) scan(n); });
    m.removedNodes.forEach((n) => { if (n.nodeType === 1) unscan(n); });
  })).observe(document.body, { childList: true, subtree: true });
})();
if(/Android/i.test(navigator.userAgent))document.body.classList.add('is-android');
window.__gitgitBooted = true; /* v270 boot watchdog handshake */
/* feed watchdog: a skeleton must never sit forever */
setInterval(() => {
  const sk = feedEl?.querySelector(".skeleton, .loading-card");
  if (sk && !feedEl.querySelector(".card[data-full]")) {
    if (!window.__skSince) window.__skSince = Date.now();
    else if (Date.now() - window.__skSince > 10000) {
      window.__skSince = 0; loadingFeed = false; feedReloadQueued = null;
      loadByChannel.clear(); reloadQueuedByChannel.clear();
      channel = "recommend"; channelQueues.switchTo(channel);
      renderChannels(); loadFeed(true);
    }
  } else window.__skSince = 0;
}, 2000);
scheduleRouteProbe(); /* v293 idle line probe, never blocks paint */
/* v293 hot README prewarm: at idle, the two hottest pool repos'
   heading + first prose blocks translate into the shared server
   hash cache, so the first reader who taps 翻译全文 on a hot
   project opens it instantly. Bounded (2 repos, <=6 blocks,
   prio 3, weak-net/hidden/offline skip, once per session);
   official localized READMEs need no warming and are skipped. */
setTimeout(() => {
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 500));
  idle(async () => {
    try {
      if (document.hidden || !navigator.onLine || weakNet()) return;
      if (readmePreferredLang() !== "zh" || !trSettings().auto) return;
      await loadFeedPool().catch(() => null);
      const hot = (feedPool?.items || [])
        .filter((it) => it.kind !== "news" && it.full_name)
        .sort((a, b) => (b.stars || 0) - (a.stars || 0)).slice(0, 2);
      for (const it of hot) {
        if (document.hidden) return;
        const got = await fetchReadmeMd(it).catch(() => null);
        if (!got || got.localized || !got.fileLang ||
            got.fileLang === got.pref) continue;
        const blocks = splitMdBlocks(stripSponsorMd(got.md))
          .filter(mdBlockTranslatable)
          .filter((b, i) => /^#{1,6}\s/.test(b) || i < 4).slice(0, 6);
        for (const b of blocks)
          await translateMdBlock(b, it, 3).catch(() => null);
      }
    } catch { /* prewarm is best-effort, never user-visible */ }
  }, { timeout: 8000 });
}, 20000);

/* v300 realtime feed (维护者: hourly is not realtime) ----------
   Three layers, latency written down in design/realtime-feed-v299.md:
   signed-in /api/live-feed on the user's own quota, anonymous
   /api/fresh edge-cached <=3min, pool rebuilt every 15min and
   revalidated in background. Poll only while visible/online/
   not weak.
   v302 (维护者: 顶部胶囊不是行业规范, 只有刷新后才应提示):
   Douyin/TikTok calibre — arrivals while browsing queue
   SILENTLY, no floating pill interrupting the card being read.
   A user refresh (pull-to-refresh / channel switch / tap the
   active channel) drains the queue straight to the head of the
   refreshed batch, and only AFTER that refresh renders does a
   brief non-interactive receipt show ("为你更新了 N 个新项目",
   explicit pull with none: "暂无新项目"), auto-dismissing.
   Channel switch receipts only when something actually arrived;
   switching itself is already feedback. */
const REALTIME_POLL_MS = 180000; /* v300 3min */
const NEW_QUEUE_CAP = 30;   /* v302 long sessions cannot hoard */
const NEW_DRAIN_MAX = 12;   /* one refresh batch worth at the head */
/* v360 Feed v1 → UI bridge. New arrivals are merged into the unread area
   directly after the current card; current card, scroll position and already
   rendered cards stay put. No pull-to-refresh is required. */
function v1MergeIntoPool(items) {
  if (!feedPool || !Array.isArray(items)) return;
  for (const it of items) {
    if (!it || !it.full_name) continue;
    const cur = feedPool.byName.get(it.full_name);
    if (cur) Object.assign(cur, it);
    else { feedPool.byName.set(it.full_name, it); feedPool.items.push(it); }
  }
}
function v1FilterForChannel(items, chan) {
  const out = [];
  const st = queueState(chan);
  for (const it of items || []) {
    /* v394 dedupe is per channel: another channel's rendered set
       must not filter this channel's arrivals */
    if (!it?.full_name || st.displayed.has(it.full_name) ||
        (chan === channel && rendered.has(it.full_name))) continue;
    if (chan !== "recommend" && !(it.channels || []).includes(chan)) continue;
    if (notInterested.has(it.full_name) ||
        blockedAuthors.has(String(it.owner || "").toLowerCase()) ||
        (auth.user && auth.starred.has(it.full_name)) ||
        matchesBlockedKeyword(it)) continue;
    out.push(it);
  }
  return out;
}
/* v367 internet-mode bridge: the live engine fetches GitHub per user pull;
   this helper applies feed filters/exclusions and reports rate-limit state. */
async function livePullBatch(chan, limit, timeoutMs = 4800, opts = {}) {
  const api = window.GitGitLiveFeed;
  if (!api || typeof api.pull !== "function") return { ok: false, items: [], error: "unavailable" };
  /* v394 every live search attempt joins the one serial gate as
     incremental work: signed-out supplement sends zero search
     requests (static pool + cached fresh line serve instead),
     core-low and 403/429 backoff refuse before any request. */
  const pullOpts = { channel: chan, limit, timeoutMs,
    queueFirst: !!opts.queueFirst, proxyFirst: !!opts.proxyFirst,
    signedIn: !!auth.user,
    searchGate: (task) => ghGate.run(task,
      { kind: "search", incremental: true, signedIn: !!auth.user }),
    noteRate: (kind, headers, status) =>
      ghGate.noteRate(kind, headers, status) };
  let r = null;
  try {
    r = await api.pull(pullOpts);
  } catch { r = null; }
  if (!r) return { ok: false, items: [], error: "network" };
  let items = v1FilterForChannel(Array.isArray(r.items) ? r.items : [], chan)
    .filter((it) => !itemByFull.has(it.full_name));
  if (!items.length && r.ok) {
    /* everything in that page was already on screen: take one more live pull */
    try {
      const r2 = await api.pull({ ...pullOpts,
        timeoutMs: Math.min(timeoutMs, 3400) });
      if (r2 && r2.ok) {
        items = v1FilterForChannel(r2.items || [], chan)
          .filter((it) => !itemByFull.has(it.full_name));
        if (items.length) return { ok: true, items, rateLimited: !!r2.rateLimited, retryAfterSec: r2.retryAfterSec || 0, source: r2.source };
        return { ok: false, items: [], rateLimited: !!r2.rateLimited, retryAfterSec: r2.retryAfterSec || 0, error: r2.error || "empty" };
      }
    } catch { /* fall through to r's error */ }
  }
  if (items.length) return { ok: true, items, rateLimited: !!r.rateLimited, retryAfterSec: r.retryAfterSec || 0, source: r.source };
  return { ok: false, items: [], rateLimited: !!r.rateLimited, retryAfterSec: r.retryAfterSec || 0, error: r.error || "empty" };
}
/* v394 safe insertion (issue #80): silent arrivals never land
   before the current card or within the next three. They insert
   into the DOM at the first slot >= anchor+4 that keeps same-author
   and topic spacing, append at the tail when nothing is queued
   behind, or enqueue into the channel queue at a safe distance.
   Three-layer dedupe: session displayed (channel), recent seen
   800, batch/queue existing. While a swipe owns the screen no DOM
   is built; callers keep the items pending/queued instead. */
function insertSafeDom(items, chan) {
  if (chan !== channel || feedMode !== "home" ||
      currentView !== "home" || sheetOpen || document.hidden ||
      feedBusy()) return 0;
  const st = queueState(chan);
  const candidates = v1FilterForChannel(items, chan)
    .filter((it) => !st.seen.has(it.full_name) && !seen.has(it.full_name));
  if (!candidates.length) return 0;
  const cards = [...feedEl.querySelectorAll(".card[data-full]")];
  if (!cards.length)
    return RC.enqueue(st, candidates, { recentSeen: seen }).length;
  const anchorIdx = Math.max(0, cards.findIndex((c) =>
    c.classList.contains("settled") || c.dataset.full === settledFull));
  let inserted = 0, domInserted = 0;
  for (const it of candidates.slice(0, NEW_DRAIN_MAX)) {
    const domItems = cards.map((c) => itemByFull.get(c.dataset.full) ||
      { full_name: c.dataset.full,
        owner: c.dataset.full.split("/")[0], topics: [] });
    const earliest = anchorIdx + 1 + RC.INSERT_GAP;
    const idx = RC.placeIndex(domItems, it, earliest);
    if (idx < cards.length ||
        (!feedTailItems.length && !RC.unhandedCount(st))) {
      const card = makeCard(it);
      if (idx < cards.length) cards[idx].insertAdjacentElement("beforebegin", card);
      else feedEl.appendChild(card);
      cards.splice(Math.min(idx, cards.length), 0, card);
      rendered.add(it.full_name);
      itemByFull.set(it.full_name, it);
      st.seen.add(it.full_name); st.displayed.add(it.full_name);
      domInserted++;
    } else {
      /* Queued behind the handed region at a safe distance; it
         renders when the watermark top-up reaches it. */
      if (!RC.enqueue(st, [it], { recentSeen: seen }).length) continue;
    }
    inserted++;
  }
  if (domInserted) {
    syncCardInert(); /* current card/scroll untouched */
    snapshotChannel(chan);
  }
  return inserted;
}
function v1InsertAfterCurrent(items, chan) {
  v1MergeIntoPool(items);
  for (const it of items || []) {
    if (it?.full_name && !v1PendingItems.some((p) => p.full_name === it.full_name))
      v1PendingItems.push(it);
  }
  if (currentView !== "home" || feedMode !== "home" || sheetOpen || document.hidden)
    return 0;
  const st = queueState(chan);
  const inserted = insertSafeDom(v1PendingItems, chan);
  v1PendingItems = v1PendingItems.filter((p) =>
    !rendered.has(p.full_name) && !st.seen.has(p.full_name) &&
    !seen.has(p.full_name));
  return inserted;
}
function v1OnNew(items) {
  if (!Array.isArray(items) || !items.length) return;
  v1InsertAfterCurrent(items, channel);
}
/* Pending v1 arrivals may have landed while a sheet (onboarding/detail) or
   another view covered the feed. Attach them once the unread area is back. */
setInterval(() => {
  if (!v1PendingItems.length || currentView !== "home" || feedMode !== "home" ||
      sheetOpen || document.hidden) return;
  v1InsertAfterCurrent([], channel);
}, 2000);
const newQueue = new Map(); /* full_name -> item, unshown, silent */
const newSeen = new Set();  /* already queued once */
function queueNewItems(items) {
  let added = 0;
  for (const it of items || []) {
    const name = it?.full_name;
    if (!name || newSeen.has(name) || rendered.has(name) ||
        seen.has(name) || /* v394 recent-seen layer (800) */
        notInterested.has(name) ||
        blockedAuthors.has((it.owner || "").toLowerCase()) ||
        (auth.user && auth.starred.has(name)) ||
        matchesBlockedKeyword(it)) continue;
    newSeen.add(name);
    newQueue.set(name, borrowFromPool(it));
    while (newQueue.size > NEW_QUEUE_CAP)
      newQueue.delete(newQueue.keys().next().value); /* oldest out */
    added++;
  }
  /* v302 silent: no pill, no badge, nothing over the card */
  return added;
}
/* v302 drain on refresh only: fresh/live arrivals head the batch
   in arrival order; duplicates against the batch itself and
   exclusions rechecked at drain time (block/star since queueing
   must not resurrect). Other channels keep the queue untouched —
   fresh/live semantics belong to recommend/today/new. */
function drainNewQueue(chan, batch) {
  if (!["recommend", "today", "new"].includes(chan) || !newQueue.size)
    return [];
  const inBatch = new Set((batch || []).map((x) => x.full_name));
  const out = [];
  for (const [name, it] of newQueue) {
    if (out.length >= NEW_DRAIN_MAX) break;
    newQueue.delete(name);
    if (inBatch.has(name) || notInterested.has(name) ||
        blockedAuthors.has((it.owner || "").toLowerCase()) ||
        (auth.user && auth.starred.has(name)) ||
        matchesBlockedKeyword(it)) continue;
    out.push(it);
  }
  return out;
}
/* v394 silent refresh grading: a stale pool revalidates in the
   background and only the unhanded tail of the current channel is
   re-ranked. Handed cards, cursor, anchor and scroll position are
   untouched — no flash, no jump, no repeat. Failure keeps the old
   queue exactly as it was. */
async function silentPoolRefresh() {
  const requested = channel;
  const pool = await loadFeedPool(true).catch(() => null);
  if (channel !== requested || feedBusy() || document.hidden || sheetOpen) return;
  if (!pool || feedMode !== "home" || currentView !== "home") return;
  const chan = channel;
  if (["news", "following", "gitcode"].includes(chan)) return;
  const st = queueState(chan);
  if (!st.items.length || loadByChannel.has(chan)) return;
  const ordered = orderLocal(localItemsFor(chan), chan, sessionSeed);
  RC.silentRefresh(st, ordered, { preserveOrder: true,
    recentMode: "allow", recentSeen: seen, exclude: feedExcluded });
  if (RC.unhandedCount(st) > 0) hasMore = true;
  st.hasMore = hasMore;
}
/* v369: desktop clicks on the active channel keep the cards on screen while
   the live GitHub pull runs, so show a spinning ring immediately (same visual
   language as pull-to-refresh) and count overlapping clicks. */
let refreshLoaderCount = 0;
function showRefreshLoader() {
  if (!MotionState.claimIndicator("refresh-loader")) return;
  refreshLoaderCount++;
  hideRefreshNotice(); /* old "N new projects" pill must not sit on top of the ring */
  const el = document.getElementById("refreshLoader");
  if (el) el.hidden = false;
}
function hideRefreshLoader() {
  refreshLoaderCount = Math.max(0, refreshLoaderCount - 1);
  if (refreshLoaderCount === 0) {
    const el = document.getElementById("refreshLoader");
    if (el) el.hidden = true;
    MotionState.releaseIndicator("refresh-loader");
  }
}
function hideRefreshNotice() {
  dismissNotice($("#refreshNotice"));
}
function showRefreshNotice(count, mode) {
  /* v302 receipt AFTER refresh renders, never during browsing.
     mode "always" = explicit pull/tap-active (receipt either way);
     "newOnly" = channel switch (only when new items landed). */
  if (mode !== "always" && mode !== "newOnly") return;
  /* v308: refresh finishing after the user left home stays
     silent there; the items are already in the feed. */
  if (currentView !== "home" || feedMode !== "home" || sheetOpen) return;
  if (count <= 0 && mode === "newOnly") return;
  const el = $("#refreshNotice");
  if (!el) return;
  /* v391 receipt replaces every spinner/toast in the strip:
     PTR settling ring + receipt pill overlapped as ghost. */
  refreshLoaderCount = 0; hideRefreshLoader();
  MotionState.releaseIndicator("ptr");
  // Automatic receipts never overwrite an action result.
  if (noticeActive && noticeActive !== el && mode === "newOnly") return;
  const msg = channel === "news" ? (LANG === "zh" ? "资讯已刷新" : "News refreshed") : count > 0
    ? (LANG === "zh" ? `新增 ${count} 个项目` : `${count} new project${count === 1 ? "" : "s"}`)
    : (LANG === "zh" ? "暂时没有新项目" : "No new projects yet");
  el.querySelector(".refresh-notice-ic").hidden = count <= 0;
  presentNotice(el, el.querySelector(".refresh-notice-text"), msg, 2400);
}
let realtimeBusy = false;
async function realtimeTick() {
  if (window.GitGitFeedV1 && window.GitGitFeedV1.getState()?.supported !== false) return;
  if (feedBusy() || sheetOpen || currentView !== "home") return;
  if (realtimeBusy || document.hidden || !navigator.onLine ||
      weakNet() || feedMode !== "home") return;
  realtimeBusy = true;
  try {
    if (auth.user) {
      const res = await fetchTimeout("/api/live-feed", {}, 6000);
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        queueNewItems((data.items || []).filter((it) =>
          !feedPool?.byName.has(it.full_name)));
      }
    } else {
      const res = await fetchTimeout("/api/fresh", {}, 6000);
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        queueNewItems((data.items || []).filter((it) =>
          !feedPool?.byName.has(it.full_name)));
      }
    }
    /* pool increment: age >20min -> background multi-line
       revalidate; genuinely new names join the silent queue */
    const poolAge = feedPool
      ? Date.now() - Date.parse(feedPool.generated_at) : 0;
    if (poolAge > 20 * 60000) {
      const oldNames = new Set(feedPool.byName.keys());
      const pool = await loadFeedPool(true).catch(() => null);
      if (pool && pool.generated_at !== undefined)
        queueNewItems(pool.items.filter((it) =>
          !oldNames.has(it.full_name)));
    }
  } catch { /* supplement only: silent */ }
  finally { realtimeBusy = false; }
}
setTimeout(realtimeTick, 25000);
setInterval(realtimeTick, REALTIME_POLL_MS);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) realtimeTick(); /* v302 silent, no pill */
});
/* v360: Feed v1 sync is started by boot after the first feed batch is on
   screen (so the first snapshot is diffed against the real pool, not an
   empty one and never mistakes the whole pool for new arrivals). */

/* v306 right-edge scroll scrubber （流千川：右侧进度条特别难选，
   拖了半天也没选中）: the native thumb is a few px wide and every
   list view hides its scrollbar, so there was nothing grabbable.
   One scrubber follows the active list view / sheet / desktop rail:
   44px touch strip (Apple minimum), thin visual thumb that widens
   while scrubbing, 1:1 finger follow (thumb displacement maps
   linearly to scrollTop, no animation in between), tap on the
   revealed track jumps, keyboard slider semantics. The feed is
   excluded on purpose: snap swipe is its navigation and the rail
   buttons own its right edge. */
(function wireScrollScrubber() {
  const bar = document.createElement("div");
  bar.id = "scrollScrubber";
  bar.setAttribute("role", "slider");
  bar.setAttribute("aria-label",
    LANG === "zh" ? "页面进度，拖动快速滚动" : "Page progress, drag to scroll");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", "100");
  bar.setAttribute("aria-valuenow", "0");
  bar.tabIndex = 0;
  bar.innerHTML = '<span class="scrub-thumb"></span>';
  document.body.appendChild(bar);
  const thumb = bar.firstElementChild;
  GestureArbiter.rank.scrub = 6; /* explicit grab beats sheet/channel */
  let target = null, drag = null, raf = 0, hideT = 0, moT = 0;
  const activeTarget = () => {
    if (sheetOpen) {
      const cl = sheetEl.classList.contains("sheet-comments")
        ? sheetBodyEl.querySelector(".comment-list") : null;
      return cl || sheetBodyEl;
    }
    if (currentView !== "home") return VIEW_ELS[currentView] || null;
    const rail = $("#detailRail");
    return rail && hasDetailRail() ? rail : null;
  };
  const geometry = () => {
    if (!target) return null;
    const max = target.scrollHeight - target.clientHeight;
    if (max < 24) return null;
    const r = target.getBoundingClientRect();
    if (r.width < 80 || r.height < 160) return null;
    const inSheet = sheetOpen && (target === sheetBodyEl ||
      target.classList.contains("comment-list"));
    const desktop = matchMedia("(min-width: 1024px)").matches;
    // Reserve the full hit area of the close control, including during sheet motion.
    const insetTop = inSheet
      ? Math.max(4, Math.ceil($("#sheetClose").getBoundingClientRect().bottom - r.top) + 4)
      : currentView === "home" ? 16 : 64;
    const insetBottom = inSheet ? 12 : desktop ? 20 : 96;
    const trackH = Math.max(80, r.height - insetTop - insetBottom);
    const thumbH = Math.min(trackH, Math.max(56, Math.min(180,
      trackH * target.clientHeight / target.scrollHeight)));
    return { max, r, insetTop, trackH, thumbH };
  };
  function paint(show) {
    target = activeTarget();
    const g = geometry();
    if (!g) { bar.classList.remove("on", "show"); return; }
    const y = (target.scrollTop / g.max) * (g.trackH - g.thumbH);
    bar.style.left = (g.r.right - 44) + "px";
    bar.style.top = (g.r.top + g.insetTop) + "px";
    bar.style.height = g.trackH + "px";
    thumb.style.height = g.thumbH + "px";
    thumb.style.transform = `translateY(${y}px)`;
    bar.setAttribute("aria-valuenow",
      String(Math.round(target.scrollTop / g.max * 100)));
    bar.classList.add("on");
    if (show || drag) {
      bar.classList.add("show");
      clearTimeout(hideT);
      if (!drag) hideT = setTimeout(() => {
        if (!drag && document.activeElement !== bar)
          bar.classList.remove("show");
      }, 1600);
    }
  }
  const schedule = (show) => {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; paint(show); });
  };
  const applyY = (clientY) => {
    const g = geometry(); if (!g || !drag) return;
    const trackTop = g.r.top + g.insetTop;
    const thumbY = Math.min(g.trackH - g.thumbH,
      Math.max(0, clientY - trackTop - drag.grab));
    target.scrollTop = thumbY / Math.max(1, g.trackH - g.thumbH) * g.max;
    paint(true); /* thumb under the finger this frame, no lag */
  };
  bar.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    target = activeTarget();
    const g = geometry(); if (!g) return;
    if (!GestureArbiter.claim("scrub", e.pointerId)) return;
    const thumbTop = g.r.top + g.insetTop +
      (target.scrollTop / g.max) * (g.trackH - g.thumbH);
    const inThumb = e.clientY >= thumbTop &&
      e.clientY <= thumbTop + g.thumbH;
    drag = { id: e.pointerId,
      grab: inThumb ? e.clientY - thumbTop : g.thumbH / 2 };
    bar.classList.add("scrubbing");
    try { bar.setPointerCapture(e.pointerId); } catch { /* noop */ }
    e.preventDefault();
    applyY(e.clientY); /* tap on track: thumb centres on the finger */
  });
  bar.addEventListener("pointermove", (e) => {
    if (drag && e.pointerId === drag.id) applyY(e.clientY);
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    bar.classList.remove("scrubbing");
    GestureArbiter.release("scrub", e.pointerId);
    paint(true);
  };
  bar.addEventListener("pointerup", endDrag);
  bar.addEventListener("pointercancel", endDrag);
  bar.addEventListener("wheel", (e) => {
    target = activeTarget();
    if (!target) return;
    target.scrollTop += e.deltaY;
    paint(true);
    e.preventDefault();
  }, { passive: false });
  bar.addEventListener("keydown", (e) => {
    target = activeTarget();
    const g = geometry(); if (!g) return;
    const page = target.clientHeight * 0.9;
    const step = { ArrowDown: g.max * 0.1, ArrowUp: -g.max * 0.1,
      PageDown: page, PageUp: -page }[e.key];
    if (e.key === "Home") target.scrollTop = 0;
    else if (e.key === "End") target.scrollTop = g.max;
    else if (step !== undefined) target.scrollTop += step;
    else return;
    e.preventDefault();
    paint(true);
  });
  bar.addEventListener("focus", () => paint(true));
  bar.addEventListener("blur", () => bar.classList.remove("show"));
  document.addEventListener("scroll", (e) => {
    if (e.target === activeTarget()) schedule(true);
  }, { capture: true, passive: true });
  addEventListener("resize", () => schedule(false));
  addEventListener("orientationchange",
    () => setTimeout(() => paint(false), 160));
  /* view/sheet switches and content growth re-aim the scrubber */
  new MutationObserver(() => {
    clearTimeout(moT);
    moT = setTimeout(() => paint(false), 120);
  }).observe(document.body, { attributes: true,
    attributeFilter: ["data-view", "class"] });
  new MutationObserver(() => {
    clearTimeout(moT);
    moT = setTimeout(() => paint(false), 200);
  }).observe(sheetEl, { attributes: true,
    attributeFilter: ["class", "hidden"] });
  paint(false);
  window.__scrubber = { paint, bar }; /* shot/guard probe */
})();

/* v368: auto-pick up a newer web build when one is deployed while this page
   stays open (stale JS was why a reload kept showing the old feed). */
(function watchWebBuildUpdate() {
  const m = [...document.scripts].map((x) => x.src || "").join(" ").match(/\/app\.js\?v=(\d+)/);
  const mine = m ? Number(m[1]) : 0;
  if (!mine) return;
  const K = "gitgit:autoReloadFor";
  async function check() {
    if (document.hidden || !navigator.onLine) return;
    try {
      const res = await fetch("/", { cache: "no-store", credentials: "omit" });
      if (!res.ok) return;
      const html = await res.text();
      const mm = html.match(/\/app\.js\?v=(\d+)/);
      if (!mm) return;
      const remote = Number(mm[1]);
      if (remote > mine) {
        try {
          if (sessionStorage.getItem(K) === String(remote)) return;
          sessionStorage.setItem(K, String(remote));
        } catch { /* private mode */ }
        location.reload();
      }
    } catch { /* offline/flaky: try on next visibility */ }
  }
  setTimeout(check, 6000);
  setInterval(check, 120000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
  addEventListener("pageshow", () => setTimeout(check, 1500));
})();

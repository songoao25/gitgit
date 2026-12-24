"use strict";
/* gitgit — swipe GitHub like a short-video feed. */

/* v163 identity-by-uid: logins are renameable/re-registerable, so owner
   and "my comment" checks compare the immutable numeric GitHub id. */
const OWNER_UID = 269614376; /* songoao25 */
/* v268 android version single source (松松真机: 安装页还写 1.0.0):
   install copy, button and download href all derive from this one
   constant; guards lock it to AndroidManifest + app-version.json +
   push FILES + the built APK, so a stale version cannot ship. */
const APK_VERSION = "1.0.43";

/* v137 manual language: system | zh | en, persisted, applies on reload */
/* v243 DSH native host can pass its own UI language: ?gglang=zh|en (stored pref still wins) */
const GGLANG = (()=>{try{return new URLSearchParams(location.search).get("gglang")||""}catch{return ""}})();
/* DSH embedded webview: hide host-redundant scrollbars and skip first-run onboarding. */
const GGEMBED = (()=>{try{return new URLSearchParams(location.search).get("ggembed")==="1"}catch{return false}})();
if (GGEMBED) { try { document.documentElement.classList.add("gg-embed"); } catch {} }
const LANG_PREF = (()=>{try{return localStorage.getItem("gitgit:langPref")||"system"}catch{return "system"}})();
const LANG = LANG_PREF==="zh"||LANG_PREF==="en" ? LANG_PREF : (GGLANG==="zh"||GGLANG==="en" ? GGLANG : ((navigator.language || "en").toLowerCase().startsWith("zh") ? "zh" : "en"));
document.documentElement.lang = LANG==="zh" ? "zh-CN" : "en";
const STR = {
  zh: {
    channels: { following: "关注", recommend: "热门", news: "资讯", today: "近期热门", new: "新项目", ai: "AI", selfhosted: "自托管", tools: "开发工具", fun: "有趣", gitcode: "GitCode", python: "Python", typescript: "TypeScript", rust: "Rust", go: "Go" },
    loading: "正在为你挑仓库…", loadingFollowing: "正在看你关注作者的新作…", loadingNews: "正在为你整理资讯…", loadingShort: "加载中…", loadFail: "没连上 GitHub，检查一下网络", retry: "再试一次", star: "星标", fork: "复刻", share: "分享", detail: "详情",
    save: "星标", saved: "已星标", login: "登录", loginSoon: "登录即将开放", loginLoading: "正在确认登录状态…",
    loginTitle: "用 GitHub 登录",
    loginBody: "在 GitHub 官方页面授权，gitgit 不碰你的密码。申请的权限用于星标/复刻公开仓库、关注作者和处理你的 GitHub 通知；不申请私有仓库权限。登录凭证加密保存在你浏览器里，你随时可以在 GitHub 设置里撤销授权。",
    pendingStar: (n) => `登录回来会自动帮你星标 ${n}，不用再点一次。`,
    pendingFork: (n) => `登录回来会回到这张卡片，确认后帮你复刻 ${n}。`,
    loginBtn: "用 GitHub 登录", loginLater: "以后再说",
    loginInApp: "你现在在应用内浏览器里，跳转授权很容易丢登录状态。推荐复制链接到系统浏览器打开再登录，或者用验证码登录。",
    loginCopyLink: "复制链接", loginCopied: "链接已复制，去浏览器打开",
    loginMirror: "国内打不开？用备用入口", loginCnHint: "国内直连打不开 GitHub 时，用验证码登录：在任意能打开 GitHub 的浏览器输码授权，这边自动登录。",
    loginDevice: "用验证码登录",
    loginDeviceHint: (c) => `在任意浏览器打开 github.com/login/device，输入验证码 ${c} 并授权，这边会自动登录。`,
    loginDeviceWait: "等待授权中…",
    loginDeviceOff: "验证码登录还没开通，先用上面的方式登录",
    loginDeviceFail: "验证码登录没成功，再试一次",
    savedLocal: "已星标到本地，登录后同步到 GitHub",
    starred: "已星标到你的 GitHub", unstarred: "已取消星标", starFail: "星标没成功，稍后再试",
    forkTitle: (n) => `复刻 ${n}？`,
    forkBody: "复刻（Fork）会把这个仓库复制一份到你的 GitHub 账号下，随时可以在 GitHub 里删掉。",
    forkBtn: "确认复刻", cancel: "取消",
    forked: "复刻成功", forkAlready: "你已经复刻过了", forkFail: "复刻没成功，稍后再试", ownRepo: "这是你自己的仓库", refreshFail: "没刷出来，先看现在的，稍后再下拉试试", loginRetry: "重新确认登录状态", commentRateWait: (s) => s > 90 ? `发太快了，约 ${Math.ceil(s / 60)} 分钟后再发` : `发太快了，${s} 秒后再发`,
    copied: "已复制", copyFail: "没复制上，长按选中手动复制", savedImage: "图片已保存", copy: "复制", install: "安装 / 使用",
    whoFor: "适合谁", openGithub: "去 GitHub 看", notInterested: "不感兴趣",
    notInterestedDone: "好，以后少推这类",
    detailLoading: "正在拉详情…", noSummary: "这个仓库没写详细介绍，点下面去 GitHub 看原文。",
    shareCopied: "链接已复制",
    authOk: "登录成功，星标和复刻都是真的了", authErr: "登录没成功，再试一次", authReason: { state: "登录校验过期了，重新点一次登录就好", token: "GitHub 授权没完成，重新点一次登录", secret: "登录配置有问题，我们正在修，稍后再试", user: "没拿到你的 GitHub 资料，重新点一次登录", denied: "你取消了授权，想登录时再点一次", scope: "GitHub 授权权限不全，重新点一次登录并同意全部权限", rate: "登录的人有点多，稍等一分钟再点登录" }, authSoon: "GitHub 登录即将开放",
    logout: "退出登录", logoutFail: "退出没成功，还保持登录，再试一次", myStars: "我的星标", starsSearch: "搜我的星标", starsRecent: "最近星标", starsMost: "星标最多", starsUpdated: "最近更新", starsLogin: "登录后这里就是你在 GitHub 上的全部星标，能搜、能按语言筛、点开直接刷", starsCount: (n) => `共 ${n} 个`, starsTruncated: "只显示最近 300 个，更早的在 GitHub 上看", starsNoMatch: "没搜到，换个关键词", loggedInAs: (u) => `已登录 @${u}`,
    aboutWhat: "gitgit 把 GitHub 做成竖刷信息流：一屏一个仓库，先用一句话和项目图片告诉你它在干啥，感兴趣再点开详情、星标或复刻。",
    aboutHow: "推荐池每小时自动更新：热门、新项目、AI、自托管等频道的仓库连同项目图片和钩子句一起备好，你的手机本地按热度、活跃度和口味排序洗牌，刷到的顺序人人不同。",
    statsNote: "匿名统计：只记访问、登录完成、星标、复刻的总次数（同日去重防刷）；去重只存短期过期的不可逆哈希，不保存原始 IP、个人信息、账号或仓库。",
    disclaimer: "gitgit 是独立小工具，和 GitHub 官方没关系。",
    disclaimerEn: "gitgit is a small independent tool, not affiliated with GitHub.",
    close: "关闭", back: "返回", menu: "菜单", channelsLabel: "频道", detailLabel: "详情", desktopNav: "桌面导航", skipToFeed: "跳到信息流", footnote: (n) => `脚注 ${n}`, taskDone: "已完成", taskTodo: "待办",
    navHome: "首页", navDiscover: "发现", navMe: "个人主页", notifications: "通知", notifAll: "全部", notifUnread: "未读", notifMention: "提及我", notifParticipating: "我参与的", notifMarkAll: "全部标为已读", notifEmpty: "没有通知", notifEmptyUnread: "没有未读通知", notifEmptyMention: "没有提及你的通知", notifEmptyParticipating: "没有你参与的通知", notifMore: "只显示最近一批", notifEmptyBatch: "这一批里没有，更早的可能有", notifLogin: "登录后看 GitHub 通知", reasonMention: "提及", reasonParticipating: "参与", reasonSubscribed: "订阅", reasonAuthor: "作者", reasonComment: "评论", reasonReview: "评审", reasonCi: "CI", reasonAssign: "指派",
    works: "作品", liked: "星标", forksTab: "复刻", followers: "粉丝", followingCount: "关注", likesCount: "获星", githubHome: "GitHub 主页",
    follow: "关注", followingBtn: "已关注", followed: "已关注", unfollowed: "已取消关注", followFail: "关注没成功，稍后再试",
    pendingFollow: (n) => `登录回来会自动帮你关注 @${n}，不用再点一次。`,
    profileLoading: "正在打开主页…", profileError: "主页没打开，GitHub 可能忙，稍后再试", profilePartial: "先显示能拿到的内容，稍后刷新补全", profileRate: "GitHub 限流了，等一会儿再试，或先刷推荐", rateLimited: "GitHub 限流了，过一会儿再试",
    emptyWorks: "还没有公开作品", emptyLiked: "还没有星标的仓库", emptyForks: "还没有复刻的仓库", profileSectionFail: "这一栏没刷出来，先看其他的", profileTruncated: ()=>"还有更多，去 GitHub 看全部",
    backToProfile: "主页", hotAuthors: "近期高星项目作者", browseChannels: "刷频道",
    editOnGithub: "在 GitHub 编辑资料", settings: "设置", appearance: "外观", themeSystem: "跟随系统", themeLight: "浅色", themeDark: "深色", account: "账号", about: "关于 gitgit", languageNote: "界面语言可在设置里手动切换", uiLanguage: "界面语言", refresh: "刷新", loadMore: "加载更多", clearHistory: "清除历史", clearLater: "清空稍后看", cleared: "已清除", notLoggedIn: "未登录", search: "搜索", searchHint: "搜仓库、用户、话题", searchEmpty: "没搜到，换个关键词试试", searchMore: "还有更多结果，换个更具体的关键词", searchIncomplete: "结果可能不完整，稍后再试", searchBlockedAll: "这一批结果都被你屏蔽了，换个关键词", searchRepos: "仓库", searchUsers: "用户", searchTopics: "话题", history: "历史", later: "稍后看", laterDone: "已放进稍后看", laterRemoved: "已移出稍后看", laterEvicted: "已放进稍后看，最早一条已移出", blockedEvicted: "已屏蔽；最早屏蔽的一位将恢复显示", heldEvicted: "已提交审核；最早一条的撤回入口已移出", storeFail: "没存上，浏览器存储不可用", blockAuthor: "屏蔽作者", blockedDone: "已屏蔽，以后不推 TA 的作品", blockedManage: "屏蔽与不感兴趣", blockedEmpty: "没有屏蔽任何作者，刷到不感兴趣的长按封面就能屏蔽", restore: "恢复", clearAll: "全部清除", poster: "生成分享海报", posterPreview: "分享海报", shareNow: "分享", saveImage: "保存图片", copyLink: "复制链接", posterMaking: "正在生成海报…", posterFail: "海报没生成出来，检查网络再试一次", readmeZh: "中文 README", readmeTranslated: "已翻译", readmeOrig: "原文 README", linkOfficial: "项目官网", linkDemo: "在线演示", linkDocs: "文档", linkDownload: "下载页", linkHome: "项目主页", demo: "在线演示", mediaDemo: "演示", mediaVideo: "视频", mediaGif: "动图", mediaShot: "截图", mediaImage: "配图", mediaInfo: "介绍", mediaArch: "架构图", mediaOg: "项目卡片", gallery: "项目图片", tagSelfHost: "可自托管", tagDemo: "有在线演示", tagDeploy: "一键部署", tagBeginner: "新手友好", tagActive: "活跃更新", topicRank: "常见话题", langRank: "常见语言", shortcuts: "快捷键：↑↓/空格 刷 · S 星标 · F 复刻", emptyHistory: "还没刷过，去首页刷两个", historyNote: "只保留最近看过的一批", emptyLater: "稍后看是空的，详情里点「稍后看」放进来", followingEmpty: "你还没关注作者，刷到想看的点头像旁的 + 关注", feedEmpty: "这里刷完了，刷新看看新的",
    evNew: (d) => `上线 ${d} 天`, evToday: "今天刚上线", evStars: (s) => `星标 ${s}`,
    evForks: (s) => `复刻 ${s}`, evPushedToday: "今天还在更新", evPushedYday: "昨天还在更新",
    evPushedDays: (d) => `${d} 天前更新`, evVelocity: (v) => `约每天 +${v} star`,
    translate: "译", translating: "翻译中…", showOriginal: "原文", showTranslation: "译文",
    translateFail: "没译出来，网络或翻译服务忙，再点一次试试", translateAuto: "已记住，以后自动翻译简介", trSettings: "自动翻译", trTarget: "目标语言", trZh: "中文", trEn: "English", trSystem: "跟随系统", trFollowUi: "跟随界面", trMark: "译文", recTitle: "推荐偏好", topChannels: "顶栏分区", topChannelsNote: "热门、关注、资讯固定显示，其余分区自由开关；手机顶栏横滑、桌面左侧栏同步", recExplore: "探索新领域", recFresh: "新鲜度", recPersonal: "按我的口味", recLow: "少", recStd: "标准", recHigh: "多", recReset: "重置口味记录", recNote: "口味只记在这台设备上，不上传。算法全开源，见仓库 ALGORITHM.md。", comments: "评论", commentPlaceholder: "说点什么…", commentSend: "发送", commentReply: "回复", commentEmpty: "还没有评论，来抢沙发", commentHeld: "已提交审核，通过后显示", commentRate: "发太快了，稍等一下", commentReport: "举报", commentReported: "已举报，谢谢", commentDelete: "删除", commentLogin: "登录后评论", commentFail: "没发出去，再试一次", replyTo: (u) => `回复 @${u}`, reviewTitle: "待审核评论", newsTag: "资讯", newsImage: "资讯配图", newsBody: "正文", newsLoading: "正在加载全文…", readOriginal: "阅读原文", newsEmpty: "资讯暂时没刷出来，稍后再试", reviewApprove: "通过", reviewReject: "拒绝", heldMine: "审核中，通过后公开显示", newsNoArticle: "全文未抓到，以下为摘要；完整内容见阅读原文", commentsTruncated: () => "更早的评论还没显示", followingPartial: "部分关注作者没刷出来，先看这些", revokeFailed: "已退出本站，但 GitHub 授权没撤掉，去 GitHub 设置里手动撤销",
    addHome: "添加到主屏幕", addHomeShort: "装到桌面",
    addHomeBody: "gitgit 是网页版，把它添加到手机主屏幕，图标和打开方式就和 App 一样，还不占存储。安卓也可以直接装下面的官方 APK。",
    apkTitle: "gitgit 安卓 APK（官方）",
    apkBody: (v) => `安卓专属安装包，包名 win.songsong.gitgit，全屏打开、深链直达作者主页。下载后点开安装，系统若拦「未知来源」，允许浏览器安装即可。当前版本 ${v}，装好后有新版会在 App 里自动提示更新。`,
    apkBtn: (v) => `下载 gitgit APK · v${v}`,
    xapkSteps: "XAPK 安装教程：先装一个 XAPK 安装器（如 APKPure 客户端或 SAI），用它打开下载的 .xapk 文件，按提示完成；普通 .apk 直接点开装。装完核对包名 com.github.android 再登录。",
    addHomeNow: "现在添加到主屏幕", addHomeDone: "已经在主屏幕上了",
    addHomeIos: "iPhone（Safari）：点底部「分享」按钮 → 向下找到「添加到主屏幕」→ 点「添加」。",
    addHomeAndroid: "安卓（Chrome）：点右上角「⋮」菜单 → 点「安装应用」或「添加到主屏幕」。",
    addHomeWechat: "在微信/抖音里打开的：先点右上角「…」选「在浏览器打开」，再按上面步骤添加。",
    ghAppTitle: "想要 GitHub 官方 App？",
    ghAppBody: "上面是 gitgit 本身（网页加主屏幕或官方 APK，优先推荐）。如果你还想装 GitHub 官方安卓 App，它的包名是 com.github.android。Google Play 打不开时可以用下面镜像站下载，多个链接防挂，点开跳转镜像站：",
    ghAppWarn: "镜像站是第三方网站，不是 GitHub 官方托管；XAPK 格式需要安装器才能装。下载后请核对包名 com.github.android，签名与来源风险自担。",
    guide: "新手引导", guideTitle: "30 秒看懂 gitgit",
    guideWhat: "这里刷的是 GitHub 上的开源项目：一屏一个，图和一句话先告诉你它能干啥。",
    guideDirect: "不用登录也能刷。国内直连打不开本站时换备用入口 gitgit.pages.dev；打不开 GitHub 时登录选「用验证码登录」，在任意能打开 GitHub 的浏览器输码。微信/抖音里打开的，先用系统浏览器打开再登录。",
    guideSwipe: "上下滑换仓库；标题简介区左右滑切热门/关注/资讯，图上左右滑看项目图片；点图或标题看详情，长按封面出菜单。",
    guideStar: "点星星「星标」就是给它 Star；双击图也可以。详情里「复刻」是把仓库复制到自己账号。",
    guideAuthor: "点头像看作者主页和 TA 的全部作品；英文简介会自动译成中文。",
    guideTerms: "仓库＝一个开源项目 · 星标 Star＝存进星标列表 · 复刻 Fork＝复制一份到自己账号",
    guideDismiss: "轻点任意处，开始刷", qrTitle: "进群一起聊", qrDouyin: "抖音群", qrWechatGroup: "微信群", qrPersonal: "个人微信", qrValid: "12月31日前有效", qrSave: "长按保存图片，再扫码加入", qrExpired: "群码已过期，待更新", qrFail: "图片没加载出来，刷新试试",
    srcMentioned: "与你相关", srcFollowing: "关注的人更新", srcRelated: "星标相关", srcLiveNew: "实时新项目",
  },
  en: {
    channels: { following: "Following", recommend: "Hot", news: "News", today: "Recent hits", new: "New", ai: "AI", selfhosted: "Self-hosted", tools: "Dev Tools", fun: "Fun", gitcode: "GitCode", python: "Python", typescript: "TypeScript", rust: "Rust", go: "Go" },
    loading: "Picking repos for you…", loadingFollowing: "Checking new work from authors you follow…", loadingNews: "Gathering the latest news for you…", loadingShort: "Loading…", loadFail: "Could not reach GitHub. Check your connection.", retry: "Try again", star: "Star", fork: "Fork", share: "Share", detail: "Detail",
    save: "Star", saved: "Starred", login: "Sign in", loginSoon: "Sign-in coming soon", loginLoading: "Checking sign-in status…",
    loginTitle: "Sign in with GitHub",
    loginBody: "You authorize on GitHub's official page — gitgit never touches your password. Scopes are used to star/fork public repos, follow authors, and handle your GitHub notifications. No private-repo scope. Your credential is stored encrypted in your browser; revoke anytime in GitHub settings.",
    pendingStar: (n) => `When you come back, we'll star ${n} for you automatically — no second tap.`,
    pendingFork: (n) => `When you come back, you'll land on this card to confirm forking ${n}.`,
    loginBtn: "Sign in with GitHub", loginLater: "Later",
    loginInApp: "You're in an in-app browser, where redirect sign-in often loses its state. Copy the link into your system browser, or use a device code.",
    loginCopyLink: "Copy link", loginCopied: "Link copied — open it in your browser",
    loginMirror: "Can't reach it? Use the mirror", loginCnHint: "If GitHub won't open on your network, use code sign-in: enter the code in any browser that can reach GitHub.",
    loginDevice: "Sign in with a code",
    loginDeviceHint: (c) => `Open github.com/login/device in any browser, enter code ${c} and authorize — this page signs in automatically.`,
    loginDeviceWait: "Waiting for authorization…",
    loginDeviceOff: "Code sign-in isn't enabled yet — use the button above",
    loginDeviceFail: "Code sign-in failed, try again",
    savedLocal: "Saved locally — sign in to sync as a GitHub star",
    starred: "Starred on your GitHub", unstarred: "Star removed", starFail: "Star failed, try again",
    forkTitle: (n) => `Fork ${n}?`,
    forkBody: "This forks the repo to your GitHub account. You can delete it on GitHub anytime.",
    forkBtn: "Fork it", cancel: "Cancel",
    forked: "Forked", forkAlready: "You already forked this", forkFail: "Fork failed, try again", ownRepo: "This is your own repo", refreshFail: "Refresh failed — showing what you have, pull again in a bit", loginRetry: "Check sign-in status again", commentRateWait: (s) => s > 90 ? `Too fast — try again in about ${Math.ceil(s / 60)} min` : `Too fast — try again in ${s}s`,
    copied: "Copied", copyFail: "Copy failed — long-press to select and copy manually", savedImage: "Image saved", copy: "Copy", install: "Install / use",
    whoFor: "Who it's for", openGithub: "Open on GitHub", notInterested: "Not interested",
    notInterestedDone: "Got it, less like this",
    detailLoading: "Loading detail…", noSummary: "No README summary here — open it on GitHub.",
    shareCopied: "Link copied",
    authOk: "Signed in — stars and forks are real now", authErr: "Sign-in failed, try again", authReason: { state: "Sign-in check expired — tap sign in again", token: "GitHub authorization didn't finish — tap sign in again", secret: "Sign-in is misconfigured on our side — try again later", user: "Couldn't load your GitHub profile — tap sign in again", denied: "You cancelled authorization", scope: "GitHub grant is missing permissions — sign in again and allow all", rate: "Too many sign-ins right now — wait a minute and retry" }, authSoon: "GitHub sign-in coming soon",
    logout: "Sign out", logoutFail: "Sign-out failed — you're still signed in, try again", myStars: "My stars", starsSearch: "Search my stars", starsRecent: "Recently starred", starsMost: "Most stars", starsUpdated: "Recently updated", starsLogin: "Sign in and this becomes all your GitHub stars — searchable, filterable, one tap to swipe", starsCount: (n) => `${n} starred`, starsTruncated: "Showing the latest 300 — older ones live on GitHub", starsNoMatch: "No match — try another keyword", loggedInAs: (u) => `Signed in as @${u}`,
    aboutWhat: "gitgit turns GitHub into a vertical feed: one repo per screen, a one-line hook and project images first, detail/star/fork when it grabs you.",
    aboutHow: "The recommendation pool refreshes hourly: hot, new, AI, self-hosted and more channels arrive with project images and hooks ready, and your phone ranks and shuffles locally by heat, activity and your taste — no two feeds alike.",
    statsNote: "Anonymous stats: only total counts of visits, sign-ins, stars and forks (deduped per day against inflation). Dedupe keeps only an irreversible hash that expires within a day; no personal data, accounts, repos or IPs are stored.",
    disclaimer: "gitgit is a small independent tool, not affiliated with GitHub.",
    disclaimerEn: "gitgit 是独立小工具，和 GitHub 官方没关系。",
    close: "Close", back: "Back", menu: "Menu", channelsLabel: "Channels", detailLabel: "Detail", desktopNav: "Desktop navigation", skipToFeed: "Skip to feed", footnote: (n) => `Footnote ${n}`, taskDone: "Done", taskTodo: "To do",
    navHome: "Home", navDiscover: "Discover", navMe: "Profile", notifications: "Notifications", notifAll: "All", notifUnread: "Unread", notifMention: "Mentions", notifParticipating: "Participating", notifMarkAll: "Mark all read", notifEmpty: "No notifications", notifEmptyUnread: "No unread notifications", notifEmptyMention: "No mentions", notifEmptyParticipating: "Nothing you're participating in", notifMore: "Showing the latest batch", notifEmptyBatch: "None in this batch — older ones may exist", notifLogin: "Sign in to see GitHub notifications", reasonMention: "Mention", reasonParticipating: "Participating", reasonSubscribed: "Subscribed", reasonAuthor: "Author", reasonComment: "Comment", reasonReview: "Review", reasonCi: "CI", reasonAssign: "Assigned",
    works: "Works", liked: "Starred", forksTab: "Forks", followers: "Followers", followingCount: "Following", likesCount: "Stars", githubHome: "GitHub",
    follow: "Follow", followingBtn: "Following", followed: "Following", unfollowed: "Unfollowed", followFail: "Follow failed, try again",
    pendingFollow: (n) => `When you come back, we'll follow @${n} for you automatically.`,
    profileLoading: "Opening profile…", profileError: "Couldn't open this profile — GitHub may be busy, try again", profilePartial: "Showing what we have for now — refresh to complete", profileRate: "GitHub rate limit hit — wait a bit, or keep swiping the feed", rateLimited: "GitHub rate limit hit — try again in a bit",
    emptyWorks: "No public works yet", emptyLiked: "Nothing starred yet", emptyForks: "Nothing forked yet", profileSectionFail: "This tab did not load — showing what we have", profileTruncated: ()=>"More on GitHub",
    backToProfile: "Profile", hotAuthors: "Authors of recent top-starred projects", browseChannels: "Browse channels",
    editOnGithub: "Edit profile on GitHub", settings: "Settings", appearance: "Appearance", themeSystem: "System", themeLight: "Light", themeDark: "Dark", account: "Account", about: "About gitgit", languageNote: "Interface language can be changed in Settings", uiLanguage: "Interface language", refresh: "Refresh", loadMore: "Load more", clearHistory: "Clear history", clearLater: "Clear watch later", cleared: "Cleared", notLoggedIn: "Not signed in", search: "Search", searchHint: "Search repos, users, topics", searchEmpty: "Nothing found — try another keyword", searchMore: "More results exist — try a more specific keyword", searchIncomplete: "Results may be incomplete — try again later", searchBlockedAll: "This batch is all blocked by you — try another keyword", searchRepos: "Repos", searchUsers: "Users", searchTopics: "Topics", history: "History", later: "Watch later", laterDone: "Saved to watch later", laterRemoved: "Removed from watch later", laterEvicted: "Saved — the oldest entry was removed", blockedEvicted: "Blocked — your earliest block will show again", heldEvicted: "Submitted — the oldest withdraw entry was removed", storeFail: "Could not save — browser storage unavailable", blockAuthor: "Block author", blockedDone: "Blocked — no more works from them", blockedManage: "Blocked & not interested", blockedEmpty: "No blocked authors — long-press a cover to block", restore: "Restore", clearAll: "Clear all", poster: "Share poster", posterPreview: "Share poster", shareNow: "Share", saveImage: "Save image", copyLink: "Copy link", posterMaking: "Making your poster…", posterFail: "Poster failed to generate — check your connection and retry", readmeZh: "English README", readmeTranslated: "Translated", readmeOrig: "Original README", linkOfficial: "Official site", linkDemo: "Live demo", linkDocs: "Docs", linkDownload: "Download", linkHome: "Project homepage", demo: "Live demo", mediaDemo: "Demo", mediaVideo: "Video", mediaGif: "GIF", mediaShot: "Screenshot", mediaImage: "Image", mediaInfo: "Overview", mediaArch: "Diagram", mediaOg: "Project card", gallery: "Project images", tagSelfHost: "Self-hostable", tagDemo: "Live demo", tagDeploy: "One-click deploy", tagBeginner: "Beginner friendly", tagActive: "Actively updated", topicRank: "Common topics", langRank: "Common languages", shortcuts: "Keys: ↑↓/Space swipe · S star · F fork", emptyHistory: "Nothing watched yet", historyNote: "Only your recent viewing is kept", emptyLater: "Watch later is empty", followingEmpty: "You follow nobody yet — tap + on an author", feedEmpty: "Nothing left here — refresh for more",
    evNew: (d) => `${d}d old`, evToday: "launched today", evStars: (s) => `${s} stars`,
    evForks: (s) => `${s} forks`, evPushedToday: "updated today", evPushedYday: "updated yesterday",
    evPushedDays: (d) => `updated ${d}d ago`, evVelocity: (v) => `~+${v} stars/day`,
    translate: "Translate", translating: "Translating…", showOriginal: "Original", showTranslation: "Translation",
    translateFail: "Translation failed — check your connection and tap again", translateAuto: "Saved — hooks will auto-translate", trSettings: "Auto-translate", trTarget: "Target language", trZh: "中文", trEn: "English", trSystem: "System", trFollowUi: "Match UI", trMark: "Translated", recTitle: "Recommendation", topChannels: "Top partitions", topChannelsNote: "Hot, Following and News always show; toggle the rest. Phone strip and desktop sidebar stay in sync", recExplore: "Explore new areas", recFresh: "Freshness", recPersonal: "Match my taste", recLow: "Less", recStd: "Standard", recHigh: "More", recReset: "Reset taste profile", recNote: "Taste is stored only on this device, never uploaded. The algorithm is fully open source — see ALGORITHM.md in the repo.", comments: "Comments", commentPlaceholder: "Say something…", commentSend: "Post", commentReply: "Reply", commentEmpty: "No comments yet — be the first", commentHeld: "Submitted for review", commentRate: "Too fast — wait a moment", commentReport: "Report", commentReported: "Reported, thanks", commentDelete: "Delete", commentLogin: "Sign in to comment", commentFail: "Could not post, try again", replyTo: (u) => `Reply to @${u}`, reviewTitle: "Comments awaiting review", newsTag: "News", newsImage: "News image", newsBody: "Article", newsLoading: "Loading full text…", readOriginal: "Read original", newsEmpty: "News unavailable right now", reviewApprove: "Approve", reviewReject: "Reject", heldMine: "In review — public after approval", newsNoArticle: "Full text unavailable — summary below; see the original for the full article", commentsTruncated: () => "Earlier comments aren't shown yet", followingPartial: "Some followed authors failed to load", revokeFailed: "Signed out here, but GitHub authorization was not revoked — revoke it in GitHub settings",
    addHome: "Add to Home Screen", addHomeShort: "Install",
    addHomeBody: "gitgit is a web app: add it to your home screen and it opens like an app, without taking storage. On Android you can also install the official APK below.",
    apkTitle: "gitgit Android APK (official)",
    apkBody: (v) => `Android package win.songsong.gitgit, fullscreen with deep links to author pages. If Android blocks unknown sources, allow your browser to install. Current version ${v}; once installed, the app prompts you when a new version ships.`,
    apkBtn: (v) => `Download gitgit APK · v${v}`,
    xapkSteps: "XAPK guide: install an XAPK installer first (e.g. the APKPure app or SAI), open the downloaded .xapk with it and follow the prompts; plain .apk files install directly. Verify package com.github.android before signing in.",
    addHomeNow: "Add to Home Screen now", addHomeDone: "Already on your home screen",
    addHomeIos: "iPhone (Safari): tap Share → scroll to “Add to Home Screen” → Add.",
    addHomeAndroid: "Android (Chrome): tap the ⋮ menu → “Install app” or “Add to Home screen”.",
    addHomeWechat: "Opened inside WeChat/Douyin: use “…” → “Open in browser” first, then follow the steps above.",
    ghAppTitle: "Want the official GitHub app?",
    ghAppBody: "Above is gitgit itself (home-screen web app or official APK, recommended). For GitHub's official Android app (package com.github.android), if Google Play is unreachable these mirror sites host it — several links in case one is down:",
    ghAppWarn: "Mirrors are third-party sites, not official GitHub hosting; XAPK files need an installer. Verify the package name com.github.android after downloading; signature and source are at your own risk.",
    guide: "Getting started", guideTitle: "gitgit in 30 seconds",
    guideWhat: "You are swiping open-source projects from GitHub: one per screen, picture and one line first.",
    guideDirect: "No sign-in needed to browse. If this site won't open on your network, use the mirror gitgit.pages.dev; if GitHub won't open, sign in with a code in any browser that can reach GitHub. Inside WeChat/Douyin, open in your system browser first.",
    guideSwipe: "Swipe up/down for projects; swipe left/right on the title area to switch Hot/Following/News, on the picture for demo shots; tap picture or title for detail, long-press the cover for the menu.",
    guideStar: "Tap the star to Star it (save it); double-tap the picture works too. Fork in detail copies it to your account.",
    guideAuthor: "Tap an avatar for the author's page and all their works; tap Translate on hooks you can't read.",
    guideTerms: "Glossary: repo = one open-source project · Star = save it · Fork = copy it to your account",
    guideDismiss: "Tap anywhere to start swiping", qrTitle: "Join the community", qrDouyin: "Douyin group", qrWechatGroup: "WeChat group", qrPersonal: "Personal WeChat", qrValid: "Valid until Dec 31", qrSave: "Long-press to save, then scan to join", qrExpired: "Group code expired, update pending", qrFail: "Image failed to load, try refreshing",
    srcMentioned: "For you", srcFollowing: "From people you follow", srcRelated: "Starred-related", srcLiveNew: "Live new",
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
    .forEach((m) => { m.content = dark ? "#010409" : "#ffffff"; });
  /* v270: Android shell bars/root follow the web theme (black bands
     around a light page otherwise). No-op outside the shell. */
  try { window.GitgitAndroid?.setTheme(dark); } catch { /* not the shell */ }
}
syncThemeColor();

/* v230 top partitions: 热门/关注/资讯 first, then discover
   partitions in one horizontally swipeable strip; content-area
   horizontal swipe walks the same order. GitCode is a list
   partition (no OG/README without token, never faked as cards). */
const CHANNEL_IDS = ["recommend", "following", "news", "ai", "new",
  "fun", "today", "gitcode", "selfhosted", "tools",
  "python", "typescript", "rust", "go"];
const CORE_CHANNEL_IDS = ["recommend", "following", "news"];
/* v231 partition customisation: settings choose which partitions
   show in the top strip / desktop sidebar; core three locked.
   Swipe order = visible order, every size same system. */
function visibleChannels() {
  let hidden = [];
  try { hidden = store.getArray("hiddenChannels"); } catch { hidden = []; }
  const set = new Set(hidden.filter((id) => CHANNEL_IDS.includes(id) &&
    !CORE_CHANNEL_IDS.includes(id)));
  return CHANNEL_IDS.filter((id) => !set.has(id));
}
const DISCOVER_CHANNEL_IDS = ["today", "new", "ai", "selfhosted", "tools", "fun", "python", "typescript", "rust", "go"];
const LANG_COLORS = { Python: "#3572A5", TypeScript: "#3178c6", JavaScript: "#f1e05a", Rust: "#dea584", Go: "#00ADD8", Java: "#b07219", "C++": "#f34b7d", C: "#555555", Swift: "#F05138", Kotlin: "#A97BFF", Ruby: "#701516", PHP: "#4F5D95", Shell: "#89e051", Vue: "#41b883", Dart: "#00B4AB", Zig: "#ec915c", Lua: "#000080", Haskell: "#5e5086", Elixir: "#6e4a7e" };

const $ = (s) => document.querySelector(s);
const feedEl = $("#feed");
/* v140 CSP: no inline handlers; media load/error via capture delegation */
document.addEventListener("error", (e) => {
  const t = e.target, k = t && t.dataset && t.dataset.err;
  /* v227 CN fallback: direct GitHub media failed -> retry once
     via same-origin /api/media proxy before giving up to the
     typographic/initial fallback. */
  if (t && (t.tagName === "IMG" || t.tagName === "VIDEO") && !t.dataset.proxied) {
    const src = t.getAttribute("src") || "";
    if (/^https:\/\/(avatars\.githubusercontent\.com|raw\.githubusercontent\.com|user-attachments\.githubusercontent\.com|private-user-images\.githubusercontent\.com|opengraph\.githubassets\.com|camo\.githubusercontent\.com)\//.test(src) ||
        /^https:\/\/github\.com\/[\w-]+\.png/.test(src)) {
      t.dataset.proxied = "1";
      t.src = "/api/media?u=" + encodeURIComponent(src);
      return;
    }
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
  if (!k) return;
  /* v198 intrinsic size gate for every surface: stored w/h exists
     on 2% of pool media, so badges/tracking pixels (1x1, 88x31)
     loaded as covers. Reject tiny/strip images, keep fallback. */
  const iw = t.naturalWidth || t.videoWidth || 0, ih = t.naturalHeight || t.videoHeight || 0;
  const tiny = iw > 0 && (iw < 240 || ih < 120 || iw / Math.max(1, ih) > 4 || iw / Math.max(1, ih) < 0.25);
  if (k === "news") { if (t.naturalWidth >= 600 && t.naturalHeight >= 300) t.classList.add("loaded"); else t.remove(); }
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
const mediaSrc = (u) => safeMedia(u) || MEDIA_FALLBACK;
const cssMediaUrl = (u) => { const v = safeMedia(u); return v ? `url(${JSON.stringify(v)})` : "none"; };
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
  toast(ok ? (okMsg || T.copied) : T.copyFail);
  return ok;
}
async function shareOrCopy(data) {
  if (navigator.share) {
    try { await navigator.share(data); return true; }
    catch (e) { if (e?.name === "AbortError") return false; /* else copy */ }
  }
  return data?.url ? copyText(data.url, T.shareCopied) : false;
}

/* apple-motion springs (sampled, WAAPI) ---------- */
const SPRINGS = {
  smooth: { k: 157.9, c: 25.13 },
  snappy: { k: 157.91, c: 21.36 },
  bouncy: { k: 157.91, c: 17.59 },
};
/* v183: reduced-motion is live state, not a boot snapshot — toggling
   the OS setting mid-session must stop carousel/video/depth motion
   (and re-enabling motion resumes only the settled slide). */
const reducedMotionMq = matchMedia("(prefers-reduced-motion: reduce)");
let reducedMotion = reducedMotionMq.matches;
/* change listener registered with sheet/video state below (v183:
   registering here could fire before sheetOpen/currentView exist) */
function springAnimate(el, from, to, springName, apply) {
  if (reducedMotion) { apply(to); return; }
  const { k, c } = SPRINGS[springName] || SPRINGS.smooth;
  const start = performance.now();
  let x = from, v = 0, last = start;
  function frame(now) {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    const steps = Math.max(1, Math.round(dt / 0.004));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const a = -k * (x - to) - c * v;
      v += a * h; x += v * h;
    }
    apply(x);
    if (Math.abs(x - to) > 0.001 || Math.abs(v) > 0.01) requestAnimationFrame(frame);
    else apply(to);
  }
  apply(from);
  requestAnimationFrame(frame);
}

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
  const out = { explore: 1, fresh: 1, personal: 1 };
  if (raw && typeof raw === "object" && !Array.isArray(raw))
    for (const k of Object.keys(out)) if ([0, 1, 2].includes(raw[k])) out[k] = raw[k];
  return out;
})();
const blockedAuthors = cleanStringSet("blockedAuthors", 500, true);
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
  persistTimer = setTimeout(() => { persistTimer = 0; if (persistDirty) writePrefs(); }, 500);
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
function learnTaste(it, weight) {
  if (!it || !weight) return;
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
if (/Android|gitgit-android/i.test(navigator.userAgent)) document.documentElement.classList.add("perf-lite"); /* v210 */
const authHint = (() => { try { return JSON.parse(localStorage.getItem("gg-auth-hint") || "null"); } catch { return null; } })();
const auth = { state: "unknown", configured: null, user: authHint?.login ? authHint : null, starred: new Set(),
  starredUnknown: false, followingUnknown: false }; /* v200 tri-state flags */
let authEpoch = 0, mutationEpoch = 0; /* v187 profile/auth race guard */
let authPromise = null; let authFailAt = 0; /* v186 degraded negative cache */
let authPromiseEpoch = -1; /* v190 in-flight loadAuth identity */
/* v190 single auth repaint landing: every auth mutation (echo /
   logout / expired) repaints authBtn + stars + follow pills + rail +
   or the controls disagree with followingSet and a visible + unfollows. */
function repaintAuthControls() {
  renderAuthBtn();
  document.querySelectorAll(".card[data-full]").forEach((c) => refreshStarBtn(c));
  /* v286: refreshStarBtn only paints its card; repaint the single detail
     star once per distinct repo instead of rescanning every card per card. */
  const detailFulls = new Set();
  document.querySelectorAll("#drStar, #detailStar").forEach((b) => detailFulls.add(b.dataset.full || ""));
  detailFulls.forEach((full) => repaintStar(full));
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
        auth.configured = data.configured;
        auth.user = data.user || null;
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
           松松: 内部阈值/里程碑不得原样展示、为什么要提示. The flag
           stays for state logic; tapping star is idempotent. */
        auth.state = "ready"; authFailAt = 0;
        /* v252 signed-in identity paints now; starred/following
           echo revalidates behind without blocking any action */
        if (!echo && auth.user)
          setTimeout(() => loadAuth(true, true).catch(() => {}), 60);
        break;
      } catch { /* retry with backoff */ }
    }
    if (epoch !== authEpoch) return auth; /* v190 */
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
    btn.innerHTML = `<span class="avatar-fallback">${esc((auth.user.login||"?")[0].toUpperCase())}</span><img src="${esc(mediaSrc(auth.user.avatar))}" alt="" data-err="remove"><span class="auth-name">${esc(auth.user.login)}</span>`;
    btn.setAttribute("aria-label", T.loggedInAs(auth.user.login));
  } else if (auth.state !== "ready") {
    /* audit P1: unknown must not paint as logged out — neutral
       pending skeleton, no "登录" text until the verdict lands */
    btn.innerHTML = `<span class="auth-pending" aria-hidden="true"></span>`;
    btn.setAttribute("aria-label", T.loginLoading);
    btn.setAttribute("aria-busy", "true");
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
  try { localStorage.removeItem("gg-auth-hint"); } catch {}
  authEpoch++; followingSet.clear(); persistPrefs(); /* v187 no cross-account residue */
  if (profileCtx?.data) { profileCtx.data.is_following = false;
    profileCtx.data.is_self = false; profileCtx.fetchedAt = 0; }
  repaintAuthControls(); /* v190 */
  if (!quiet) toast(T.authReason.state);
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
  comment: { valid: (p) => !!p.full_name },
  notifications: { valid: () => true },
  stars: { valid: () => true },
  settings: { valid: () => true },
  home: { valid: () => true },
};
const PENDING_RESUME = {}; // type -> async (pending, ctx) => void
function savePending(type, it) {
  if (!PENDING_INTENTS[type]) return;
  if (type === "star" || type === "fork" || type === "comment") {
    const cards = [...feedEl.querySelectorAll(".card[data-full]")];
    const index = Math.max(0, cards.findIndex((c) => c.dataset.full === it.full_name));
    store.set("pendingAction", {
      type, full_name: it.full_name, channel, index,
      item: { full_name: it.full_name, name: it.name, owner: it.owner, avatar: it.avatar,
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

/* Empty state component: icon + human line + optional action. */
function emptyState(icon, text, actionLabel = "", actionId = "") {
  return `<div class="empty-state" data-state="empty"><span class="empty-ic">${icon}</span>
    <p>${esc(text)}</p>
    ${actionLabel ? `<button class="btn empty-action" id="${actionId}">${esc(actionLabel)}</button>` : ""}</div>`;
}
/* v125 state system: loading / empty / error are three distinct */
function loadingState(text) {
  return `<div class="page-msg state-loading" data-state="loading" role="status"><span class="spinner"></span>${esc(text || T.loadingShort)}</div>`;
}
function errorState(text, retryId) {
  return `<div class="empty-state state-error" data-state="error" role="alert"><span class="empty-ic">${ICONS.info || ""}</span>
    <p>${esc(text)}</p>
    ${retryId ? `<button class="btn empty-action" id="${retryId}">${esc(T.retry)}</button>` : ""}</div>`;
}
/* v125 PageShell: every secondary page (profile/settings/search/ */
function pageShell({ title, backId, actions = "", body = "", wrap = true }) {
  const head = `<div class="profile-topbar page-shell-head">
      ${backId ? `<button class="icon-btn" id="${backId}" aria-label="${T.back}">${ICONS.back}</button>` : `<span class="icon-btn" aria-hidden="true"></span>`}
      <span class="profile-top-name page-shell-title">${esc(title)}</span>
      <span class="profile-top-actions">${actions || `<span class="icon-btn" aria-hidden="true"></span>`}</span>
    </div>`;
  return wrap ? `<div class="settings-wrap page-shell">${head}${body}</div>` : head + body;
}

/* toast / sheet ---------- */
let toastTimer = null, toastHideTimer = null; /* v180 inner hide must not kill next toast */
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add("show"));
  clearTimeout(toastTimer); clearTimeout(toastHideTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove("show");
    toastHideTimer = setTimeout(() => { el.hidden = true; }, 260);
  }, Math.min(8000, Math.max(2600, String(msg).length * 140))); /* v257 read time */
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
    if (this.owner && this.pointerId !== id) return false;
    /* v122 priority enforced in arbiter: lower rank never steals */
    if (this.owner && this.owner !== name &&
        (this.rank[name] || 0) < (this.rank[this.owner] || 0)) return false;
    this.owner = name; this.pointerId = id; this.claimedAt = Date.now(); return true;
  },
  release(name, id) {
    if (this.owner === name && (id === undefined || this.pointerId === id)) {
      this.owner = null; this.pointerId = null;
    }
  },
  heldBy(name) { return this.owner === name; },
  /* horizontal lock steals from a not-yet-committed ptr claim */
  steal(name, id) {
    if (this.owner === "ptr" && this.pointerId === id) {
      this.owner = name; return true;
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
};
window.__gesture = GestureArbiter;
const sheetEl = $("#sheet");
const backdropEl = $("#sheetBackdrop");
const sheetBodyEl = $("#sheetBody");
/* Apple sheet: sticky handle head, independent content scroll, 1:1 drag */
let sheetY = 0, sheetBaseH = 0, sheetAnim = 0, sheetOpen = false, sheetFull = false;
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
/* v286: measure once per height epoch (open / detent / drag start). Reading
   offsetHeight inside every spring frame forced a layout after each style
   write; the base height stays fixed while transform springs. */
function sheetHeight() {
  if (!sheetBaseH) sheetBaseH = sheetEl.offsetHeight || innerHeight * 0.6;
  return sheetBaseH;
}
function applySheetY(y) {
  sheetY = y;
  const p = Math.min(1, Math.max(0, 1 - y / Math.max(1, sheetHeight())));
  sheetEl.style.transform = `translateY(${y}px)`;
  backdropEl.style.opacity = String(p);
  document.body.style.setProperty("--sheet-p", String(p));
}
function springSheetTo(target, velocity, springName, onDone) {
  const token = ++sheetAnim;
  sheetState = target === 0 ? "opening" : "closing";
  if (reducedMotion) { applySheetY(target);
    sheetState = target === 0 ? "open" : "closed"; onDone?.(); return; }
  const { k, c } = SPRINGS[springName] || SPRINGS.smooth;
  let x = sheetY, v = velocity || 0, last = performance.now();
  function frame(now) {
    if (token !== sheetAnim) return;
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    const steps = Math.max(1, Math.round(dt / 0.004)), h = dt / steps;
    for (let i = 0; i < steps; i++) { const a = -k * (x - target) - c * v; v += a * h; x += v * h; }
    if (target === 0 && x < 0) x = x * 0.35; // rubber-band past rest
    applySheetY(x);
    if (Math.abs(x - target) > 1.5 || Math.abs(v) > 30) requestAnimationFrame(frame);
    else { applySheetY(target);
      sheetState = target === 0 ? "open" : "closed"; onDone?.(); }
  }
  requestAnimationFrame(frame);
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
  sheetBaseH = 0; /* detent changed the box: measure once on next apply */
}
function openSheet(html, mode = "", reopen = null, opts = {}) {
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
  syncSheetLabel();
  sheetBodyEl.scrollTop = 0;
  const scrollGen = ++sheetScrollGen;
  requestAnimationFrame(() => { if (scrollGen === sheetScrollGen && sheetBodyEl.scrollTop < 2) sheetBodyEl.scrollTop = 0; });
  if (sheetOpen) { if (!opts.keepFull) setSheetFull(false); syncSheetInert(); syncCardInert(); focusSheet(); return sheetGen; } /* v185 enrich redraw keeps full */
  if (!sheetHist) {
    /* adopt a still-current marker (reopen during closing spring,
       before the sync history.back() lands) instead of stacking one */
    if (!history.state?.ggSheet)
      history.pushState({ ggSheet: 1 }, "", location.href);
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
  sheetEl.hidden = false;
  document.body.classList.add("sheet-open");
  sheetBaseH = 0; /* unhidden + current mode: fresh one-shot measurement */
  sheetHeight();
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
  syncCardInert();
  for (const u of posterUrls) URL.revokeObjectURL(u); /* v178 final close only */
  posterUrls.clear();
  if (sheetHist) {
    sheetHist = false;
    if (history.state?.ggSheet) { sheetHistSuppress = true; history.back(); }
  }
  springSheetTo(sheetHeight() + 24, Math.max(velocity, 0), "snappy", () => {
    sheetMode = ""; sheetEl.classList.remove("sheet-comments", "sheet-detail", "full"); sheetFull = false;
    sheetEl.hidden = true;
    backdropEl.hidden = true;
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
    sheetBaseH = 0; /* drag starts a fresh height epoch */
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
        sheetBaseH = 0;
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
    /* path/attachment fragments never read as a hook (松松定版) */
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
  swipe: _oct("M5.22 14.78a.75.75 0 0 0 1.06-1.06L4.56 12h8.69a.75.75 0 0 0 0-1.5H4.56l1.72-1.72a.75.75 0 0 0-1.06-1.06l-3 3a.75.75 0 0 0 0 1.06l3 3Zm5.56-6.5a.75.75 0 1 1-1.06-1.06l1.72-1.72H2.75a.75.75 0 0 1 0-1.5h8.69L9.72 2.28a.75.75 0 0 1 1.06-1.06l3 3a.75.75 0 0 1 0 1.06l-3 3Z"),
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
        const a = await fetchTimeout("https://edge.microsoft.com/translate/auth", signal?{signal}:{}, 8000);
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
        "Content-Type": "application/json" }, body: JSON.stringify([{ Text: text }]) }, 9000);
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
      signal?{signal}:{}, 8000);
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
    body: JSON.stringify({ text, src, to: target.code }) }, 10000);
  if (!r.ok) throw new Error("proxy http");
  const out = (await r.json())?.text;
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
async function translateChunk(text, src, target) {
  if (trSettings().provider === "custom" && trSettings().customUrl) {
    try { return await customTranslate(text, src, target); }
    catch { /* fall back to built-in chain, never dead-end */ }
  }
  try { return await serverTranslate(text, src, target); }
  catch { /* direct engines below as fallback */ }
  if ("Translator" in window) {
    try {
      /* v155 browser Translator can hang on model download: hard
         timeout, then fall through to the free engines. */
      const withTimeout = (p, ms) => Promise.race([p,
        new Promise((_, reject) => setTimeout(() => reject(new Error("translator timeout")), ms))]);
      const avail = await withTimeout(
        Translator.availability({ sourceLanguage: src, targetLanguage: target.code }), 4000);
      if (avail === "available") {
        const tr = await withTimeout(
          Translator.create({ sourceLanguage: src, targetLanguage: target.code }), 6000);
        try {
          const out = await withTimeout(tr.translate(text), 8000);
          if (out) return out;
        } finally { tr.destroy?.(); } /* v187 timeout also destroys */
      }
    } catch { /* fall through to free endpoint */ }
  }
  /* v54 engines race: Edge + Google in parallel, first success */
  const race = [], racers = [], raceCtl = new AbortController(); /* v260 loser abort */
  if (Date.now() > TR_ENGINES.edge.coolUntil) {
    race.push(edgeTranslate(text, src, target, raceCtl.signal)); racers.push("edge"); }
  if (Date.now() > TR_ENGINES.google.coolUntil) {
    race.push(googleTranslate(text, src, target, raceCtl.signal)); racers.push("google"); }
  if (race.length) {
    try { const won = await Promise.any(race); raceCtl.abort(); return won; }
    catch { /* v187 only a lost race cools engines, never the loser
               of a won race (slow failure used to disable a good
               engine for 10 minutes) */
      for (const n of racers) TR_ENGINES[n].coolUntil = Date.now() + 600000; }
  }
  const pair = `${src}|${target.code}`;
  const res = await fetchTimeout(
    `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(pair)}`,
    {}, 9000);
  if (!res.ok) throw new Error("translate http " + res.status);
  const data = await res.json();
  const out = data?.responseData?.translatedText;
  if (!out || /QUERY LENGTH LIMIT|INVALID|NO QUERY|MYMEMORY WARNING/i.test(out)) throw new Error("translate empty");
  return out;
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
  while (trActive < 4 && trQueue.length) {
    trQueue.sort((a, b) => a.prio - b.prio || a.seq - b.seq);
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
/* Auto-translate by default, zero trace on the card (松松定版: no */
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
  /* v241 card summary: reserve its box, never flash English */
  if (opts.pendingHide) textEl.style.visibility = "hidden";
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
/* v141 label = current state （松松定版）: showing translation reads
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
/* News is Chinese-only on card AND detail (松松定版): English */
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
function openInstallSheet() {
  const ua = navigator.userAgent || "";
  const ios = /iphone|ipad|ipod/i.test(ua);
  const inApp = /micromessenger|aweme|douyin|toutiao/i.test(ua);
  const steps = ios
    ? [T.addHomeIos, T.addHomeAndroid]
    : [T.addHomeAndroid, T.addHomeIos];
  openSheet(`
    <h2>${ICONS.homePlus}${T.addHome}</h2>
    <p>${T.addHomeBody}</p>
    ${isStandaloneApp()
      ? `<p class="sheet-strong">${T.addHomeDone}</p>`
      : `<ol class="install-steps">${steps.map((s) => `<li>${esc(s)}</li>`).join("")}
         ${inApp ? `<li>${esc(T.addHomeWechat)}</li>` : ""}</ol>`}
    <h3 class="install-sub">${esc(T.apkTitle)}</h3>
    <p>${esc(T.apkBody(APK_VERSION))}</p>
    <div class="mirror-list">
      <a class="mirror-link" href="/download/gitgit-${APK_VERSION}.apk">${esc(T.apkBtn(APK_VERSION))}<span aria-hidden="true">↓</span></a>
    </div>
    <h3 class="install-sub">${esc(T.ghAppTitle)}</h3>
    <p>${esc(T.ghAppBody)}</p>
    <div class="mirror-list">
      ${[
        ["Uptodown · 1.289.1 XAPK", "https://github-android.en.uptodown.com/android/download"],
        ["APKMirror · 1.287.0 APK", "https://www.apkmirror.com/apk/github/github-2/github-1-287-0-release/github-1-287-0-4-android-apk-download/"],
        ["APKPure", "https://apkpure.net/github/com.github.android/download"],
        ["AndroidPot", "https://androidpot.net/apps/github-apk"],
      ].map(([label, url]) =>
        `<a class="mirror-link" href="${url}" target="_blank" rel="noopener noreferrer">${esc(label)}<span aria-hidden="true">↗</span></a>`).join("")}
    </div>
    <p>${esc(T.xapkSteps)}</p>
    <p class="install-warn">${esc(T.ghAppWarn)}</p>
    <div class="sheet-actions">
      ${deferredInstall && !isStandaloneApp()
        ? `<button class="btn primary" id="installNow">${ICONS.homePlus}${T.addHomeNow}</button>` : ""}
    </div>`);
  $("#sheetLater")?.addEventListener("click", closeSheet);
  $("#installNow")?.addEventListener("click", async () => {
    const ev = deferredInstall;
    deferredInstall = null;
    if (!ev) return;
    ev.prompt();
    const choice = await ev.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") closeSheet();
  });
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
    ${qrBlock()}
    <p class="guide-dismiss">${esc(T.guideDismiss)}</p>`, "guide");
  applyQrSquircle(sheetEl);
  /* v243 guide once: ANY dismissal (X/backdrop/drag/back) marks
     seen via closeSheet sheetMode check; webapp storage is a
     separate container from Safari, so logged-in/returning
     users never re-see it there either */
  store.set("guideSeen", true);
  if (guideDismiss) sheetEl.removeEventListener("click", guideDismiss);
  guideDismiss = (e) => { if (e.target.closest(".qr-block")) return; closeSheet(); };
  sheetEl.addEventListener("click", guideDismiss);
}

/* community QR codes (guide + settings) — system, one place:
   form: iOS grouped list, big squircle radius, one row per code;
   places: first-login guide sheet + settings (same block);
   states: first-login once per uid / seen never again / guest
   first-visit guide / returning users get it once after launch;
   fallback: group codes expire 2026-12-31 (Asia/Shanghai) — after
   that they render dimmed with an expired note instead of a dead
   code presented as live; renewal = replace the two jpg files and
   QR_GROUP_EXPIRES below, same filenames, no other change;
   image failure marks the row (data-err="qr") with a retry note;
   guards: no group numbers anywhere (images cropped to code only),
   radius clips white padding only (img padding >= 8px), long-press
   save kept (-webkit-touch-callout default, no drag).
   v271 true continuous curvature: corner-shape:squircle does not
   render on iOS Safari (plain circular arc fallback), so the group
   card and code images get a superellipse clip-path generated from
   their real pixel size (ResizeObserver keeps it exact at every
   width); the group hairline is an SVG stroke on the same path. */
const QR_GROUP_EXPIRES = Date.parse("2027-01-01T00:00:00+08:00");
/* superellipse (exponent 4) rounded-rect path, Apple continuous
   corner: curve extent = 1.57 * radius, fuller than a circular arc
   of the same radius, tangent-continuous into both edges. */
function squirclePath(w, h, r, ox = 0, oy = 0) {
  const e = Math.min(r * 1.57, w / 2, h / 2), n = 4, seg = 20;
  const pt = (cx, cy, t) => {
    const c = Math.cos(t), s = Math.sin(t);
    return [cx + e * Math.sign(c) * Math.abs(c) ** (2 / n),
            cy + e * Math.sign(s) * Math.abs(s) ** (2 / n)];
  };
  const corner = (cx, cy, a0) => {
    const pts = [];
    for (let i = 1; i <= seg; i++)
      pts.push(pt(cx, cy, a0 + (i / seg) * Math.PI / 2));
    return pts;
  };
  const f = (v) => Math.round(v * 100) / 100;
  const pts = [
    [ox + e, oy], [ox + w - e, oy],
    ...corner(ox + w - e, oy + e, -Math.PI / 2),
    [ox + w, oy + h - e],
    ...corner(ox + w - e, oy + h - e, 0),
    [ox + e, oy + h],
    ...corner(ox + e, oy + h - e, Math.PI / 2),
    [ox, oy + e],
    ...corner(ox + e, oy + e, Math.PI),
  ];
  return "M" + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L") + "Z";
}
function applyQrSquircle(root) {
  root.querySelectorAll(".qr-grid, .qr-item img").forEach((el) => {
    if (el.dataset.squircle) return;
    el.dataset.squircle = "1";
    const r = el.classList.contains("qr-grid") ? 28 : 18;
    const outline = el.querySelector(":scope > .qr-outline");
    const update = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) return;
      el.style.clipPath = `path("${squirclePath(w, h, r)}")`;
      if (outline) {
        outline.setAttribute("viewBox", `0 0 ${w} ${h}`);
        outline.firstElementChild.setAttribute(
          "d", squirclePath(w - 1, h - 1, r - 0.5, 0.5, 0.5));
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
  const expired = Date.now() >= QR_GROUP_EXPIRES;
  const item = (src, title, sub, group = false) => `
    <figure class="qr-item${group && expired ? " qr-expired" : ""}">
      <img src="${src}" alt="${esc(title)}" loading="lazy" draggable="false" data-err="qr">
      <figcaption><span class="qr-name">${esc(title)}</span><span class="qr-sub">${esc(group && expired ? T.qrExpired : sub)}</span></figcaption>
    </figure>`;
  return `<div class="qr-block">
    ${showTitle ? `<div class="qr-head"><h3 class="qr-title">${esc(T.qrTitle)}</h3><p class="qr-save">${esc(T.qrSave)}</p></div>` : `<p class="qr-save qr-save-top">${esc(T.qrSave)}</p>`}
    <div class="qr-grid">
      ${item("/qr-douyin-group.jpg", T.qrDouyin, T.qrValid, true)}
      ${item("/qr-wechat-group.jpg", T.qrWechatGroup, T.qrValid, true)}
      ${item("/qr-wechat-friend.jpg", T.qrPersonal, "SongSong0A0")}
      <svg class="qr-outline" aria-hidden="true"><path d=""/></svg>
    </div>
  </div>`;
}
/* first-login guide: once per account (local marker keyed by uid;
   no server-side flag exists, so a new device/browser may show it
   once more — settings always has the codes) */
function maybeShowFirstLoginGuide() {
  if (GGEMBED) return;
  if (!auth.user || location.pathname !== "/" || sheetOpen) return;
  const seen = store.getArray("qrGuideSeenUids");
  if (seen.includes(auth.user.id)) return;
  store.set("qrGuideSeenUids", [...seen, auth.user.id].slice(-20));
  setTimeout(() => { if (!sheetOpen && currentView === "home") openGuide(); }, 700);
}
function maybeShowGuide() {
  if (GGEMBED) { store.set("guideSeen", true); return; }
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
let feedEnterTimer = 0; /* v286: one-shot class cleanup; no replay on unhide */
/* v177 feed generation system: every home-feed load captures the
   generation + channel it started for. Entering an author/list feed
   (or a newer reset) bumps the generation, so a slow in-flight
   loadFeed that returns afterwards is discarded whole — it must
   never append home cards into the author feed or overwrite
   rendered/page/hasMore that the author feed now owns. */
let feedGen = 0;
function invalidateFeedLoad() { feedGen++; if (feedReloadQueued) { feedReloadQueued.resolve(); feedReloadQueued = null; } }
const rendered = new Set();
const itemByFull = new Map();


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
  const k = mediaKindOf(x);
  let s = x.t === "video" ? 100 : x.t === "gif" ? 90
    : k === "demo" ? 80 : k === "shot" ? 60 : k === "arch" ? 45 : 55;
  if (x.w >= 800) s += 10; else if (x.w >= 480) s += 5;
  return s;
}
function mediaListOf(it) {
  const list = (Array.isArray(it.media_list) ? it.media_list : [])
    .map((x, i) => {
      const derived = mediaKindOf(x);
      /* stored demo/arch came from alt-text evidence; stored shot was */
      const k = derived === "image" && (x.k === "demo" || x.k === "arch") ? x.k : derived;
      return { x: { ...x, k }, i, q: mediaQuality(x) };
    })
    .filter((r) => r.q >= 0)
    .sort((a, b) => b.q - a.q || a.i - b.i).map((r) => r.x);
  if (list.length) return list.slice(0, 6);
  if (it.media && mediaQuality({ u: it.media }) >= 0)
    return [{ t: /\.gif(\?|$)/i.test(it.media) ? "gif" : "img", u: it.media,
      k: mediaKindOf({ u: it.media }) }];
  return [];
}
function carouselSlides(it) {
  if (it.kind === "news") return it.image ? [{ t: "img", u: it.image, k: "news" }] : [];
  const og = { t: "img", u: `https://opengraph.githubassets.com/1/${it.full_name}`, k: "og" };
  const list = mediaListOf(it);
  /* v265 ONE smart plate (松松真机 book-to-skill: 数据页/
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
    : x.k === "arch" ? T.mediaArch : x.k === "demo" ? T.mediaDemo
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
function smartTags(it) { return smartTagEntries(it).map((x) => x.label); }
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
  return String(cmd || "").trim().split(/\s+/).filter(Boolean)
    .map((t) => `<span class="cmd-tok">${esc(t)}</span>`).join(" ");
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
  const thin = !installCmd(it) || wlen(showDoes) < 96;
  const year = it.created_at ? new Date(it.created_at).getFullYear() : "";
  const home = (() => { try {
    return it.homepage ? new URL(it.homepage).hostname.replace(/^www\./, "") : "";
  } catch { return ""; } })();
  const meta = [
    `${fmt(it.stars)} ${T.save}`, `${fmt(it.forks)} ${T.fork}`,
    it.language || "", it.license ? `${it.license} License` : "",
    freshness(it),
    year ? (LANG === "zh" ? `${year} 年创建` : `Since ${year}`) : "",
    home,
  ].filter(Boolean);
  const chips = [...whoFor(it), ...displayTopics(it).slice(0, 5)]
    .filter((v, i, a) => a.indexOf(v) === i).slice(0, 6);
  const cmd = installCmd(it);
  return `<div class="info-slide info-smart${cmd ? "" : " info-sparse"}${thin ? " info-thin" : ""}">
    <span class="info-label">${ICONS.compass}${LANG === "zh" ? "项目速览" : "At a glance"}</span>
    ${showDoes ? `<p class="smart-does">${esc(showDoes)}</p>` : ""}
    <div class="smart-meta">${meta.map((m) => `<span>${esc(m)}</span>`).join("")}</div>
    ${chips.length ? `<div class="info-topics">${chips.map((t) => `<span class="topic-chip">${esc(t)}</span>`).join("")}</div>` : ""}
    ${cmd ? `<div class="install-cmd"><code data-install-cmd>${cmdTokensHTML(cmd)}</code><button class="copy-btn install-copy" type="button" data-copy-install aria-label="${T.copy}">${T.copy}</button></div>` : ""}
    </div>`;
}
function slideHTML(x, first, it) {
  if (x.t === "info") return `<div class="slide slide-info">${infoSlideHTML(x, it)}</div>`;
  if (x.t === "video") return `<div class="slide slide-demo">${slideFallbackHTML(it)}<video class="slide-media" src="${esc(mediaSrc(x.u))}" muted loop playsinline preload="metadata" /* v185 windowed cards: no eager video */ data-load="slide" data-err="slide"></video></div>`;
  /* v257 blur-fill bg only on first slide: --slide-img on every
     slide bypassed lazy loading (all originals downloaded) */
  return `<div class="slide${x.k === "og" ? " slide-og" : x.k === "demo" || x.t === "gif" ? " slide-demo" : " slide-shot"}"${first ? ` style="--slide-img:${esc(cssMediaUrl(x.u))}"` : ""}>${slideFallbackHTML(it)}<img class="slide-media" src="${esc(mediaSrc(x.u))}" alt="" loading="lazy" decoding="async" data-load="slide" data-err="slide"></div>`;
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
    <button class="meta-author" data-author="${esc(it.owner)}" aria-label="${esc(it.owner)}">
      <span class="avatar-wrap"><span class="avatar-fallback">${esc((it.owner || "?")[0].toUpperCase())}</span><img src="${esc(mediaSrc(it.avatar))}" alt="" loading="lazy" data-err="remove"></span><span class="author-name">${esc(it.owner)}</span><span class="chev" aria-hidden="true">›</span>
    </button>
    ${!withFollow || self ? "" : `<button class="follow-pill${following ? " on" : following === null ? " unknown" : ""}" data-follow="${esc(it.owner)}" aria-pressed="${following === null ? "mixed" : following}">${following ? T.followingBtn : T.follow}</button>`}
  </div>`;
}
/* Rail top: author avatar (homepage entry) with Douyin-style + */
function railAuthorHTML(it) {
  const self = auth.user &&
    auth.user.login.toLowerCase() === String(it.owner).toLowerCase();
  const following = followState(it.owner); /* v203 */
  return `<div class="rail-author">
    <button class="rail-avatar-btn" data-author="${esc(it.owner)}" aria-label="${esc(it.owner)}">
      <span class="avatar-fallback">${esc((it.owner || "?")[0].toUpperCase())}</span><img src="${esc(mediaSrc(it.avatar))}" alt="" loading="lazy" data-err="remove">
    </button>
    ${self ? "" :
      `<button class="rail-plus${following === null ? " unknown" : ""}" data-follow-plus="${esc(it.owner)}" aria-label="${T.follow} ${esc(it.owner)}"${following ? " hidden" : ""}>+</button>`}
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
    .forEach((b) => { b.hidden = following === true;
      b.classList.toggle("unknown", following === null); }); /* v180 unfollow restores + */
}
function wireAuthorRow(scope) {
  scope.querySelectorAll("[data-author]").forEach((el) =>
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      closeSheet();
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
  const fresh = freshness(it);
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
        ${it.source_label ? `<span class="source-label">${esc({ mentioned: T.srcMentioned, following: T.srcFollowing, related: T.srcRelated, live_new: T.srcLiveNew }[it.source_label] || "")}</span>` : ""}
        <span class="stat-star">${ICONS.star}<span data-star-count="${esc(it.full_name)}">${fmt(it.stars)}</span></span>
        <span class="stat-fork">${ICONS.fork}<span data-fork-count="${esc(it.full_name)}">${fmt(it.forks)}</span></span>
        ${it.language ? `<span><span class="lang-dot"></span>${esc(it.language)}</span>` : ""}
        ${fresh ? `<span>${esc(fresh)}</span>` : ""}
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
    <button class="rail-btn act-comment" aria-label="${T.comments}"><span class="circle"><span class="rail-icon">${ICONS.comment}</span></span><span class="label rail-count" data-comment-count="${esc(commentKey(it))}">${T.comments}</span></button>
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
}
/* v286: restart the star pop with WAAPI instead of remove-class -> forced
   offsetWidth reflow -> add-class; repeated taps cancel/retarget the one
   animation and leave no persistent .pop class to replay on unhide. */
function popStarIcon(icon) {
  if (!icon || reducedMotion) return;
  if (typeof icon.animate === "function") {
    icon.getAnimations().forEach((a) => { if (a.id === "gg-star-pop") a.cancel(); });
    icon.animate([
      { transform: "scale(0.6)" },
      { transform: "scale(1.35)", offset: 0.55 },
      { transform: "scale(1)" },
    ], { duration: 420, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)", id: "gg-star-pop" });
    return;
  }
  icon.classList.remove("pop"); void icon.offsetWidth; icon.classList.add("pop");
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
function makeCard(it) {
  const card = document.createElement("section");
  /* v121: no README visuals = typographic-cover card; its stage is */
  card.className = "card " + densityClass(it)
    + ((it.kind === "news" ? !it.image : !mediaListOf(it).length) ? " cover-typo" : "");
  card.dataset.full = it.full_name;
  card.style.setProperty("--lang", LANG_COLORS[it.language] || "#2f81f7");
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
  if (!media) return;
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
    if (img.naturalWidth) { img.classList.add("loaded"); slide.classList.add("slide-loaded"); }
    else slide.classList.add("slide-broken");
  });
  track.querySelectorAll("video.slide-media").forEach((vid) => {
    if (vid.readyState >= 2) { vid.classList.add("loaded"); vid.closest(".slide").classList.add("slide-loaded"); }
  });
  const syncBadge = (idx) => {
    if (!badge) return;
    badge.textContent = mediaKindLabel(slides[idx]);
    const el = track.children[idx];
    badge.classList.toggle("show", !!badge.textContent &&
      el?.classList.contains("slide-loaded"));
  };
  syncBadge(0);
  track.children[0]?.classList.add("slide-on"); /* v250 current covers neighbour edge */
  track.addEventListener("load", () => {
    const i = Math.min(slides.length - 1,
      Math.max(0, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
    syncBadge(i); stageAspect(media, track.children[i]);
  }, true);
  if (slides.length < 2) return;
  let raf = 0;
  track.addEventListener("scroll", () => {
    media.dataset.swipedAt = String(Date.now());
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const idx = Math.min(slides.length - 1,
        Math.max(0, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
      dots.forEach((d, i) => d.classList.toggle("on", i === idx));
      [...track.children].forEach((s, i) => s.classList.toggle("slide-on", i === idx));
      syncBadge(idx);
      /* v183 judge by SLIDE index, not video index: with info/OG
         slides mixed in, the Nth video is rarely the Nth slide. */
      [...track.children].forEach((slide, si) => {
        const v = slide.querySelector("video");
        if (!v) return;
        if (si === idx && card.classList.contains("settled") &&
            !sheetOpen && currentView === "home" && !document.hidden && !reducedMotion)
          v.play().catch(() => {});
        else if (!v.paused) v.pause();
      });
      stageAspect(media, track.children[idx]);
      if (card.classList.contains("settled")) {
        ambCarouselFollow(card, track);
        ambFromCard(card);
      }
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
  let pauseUntil = 0, held = false; /* v183 focus/hover hold */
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
  const curIdx = () => Math.min(slides.length - 1, Math.max(0, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
  /* v184 registered state for the single carousel scheduler */
  card._car = {
    canRun: () => card.isConnected && card.classList.contains("settled") &&
      !document.hidden && !held && Date.now() >= pauseUntil &&
      currentView === "home" && !sheetOpen && !reducedMotion, /* v135+v183 carousel pauses under sheet/other views/focus/hover */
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
      const cur = curIdx();
      if (cur >= slides.length - 1) { /* v205 wrap crossfades, never hard-cuts; no rewind replay */
        if (reducedMotion) track.scrollTo({ left: 0, behavior: "auto" });
        else { track.style.transition = "opacity 240ms var(--ease-smooth)";
          track.style.opacity = "0";
          setTimeout(() => { track.scrollTo({ left: 0, behavior: "auto" });
            track.style.opacity = ""; setTimeout(() => { track.style.transition = ""; }, 260); }, 250); } }
      else track.scrollTo({ left: (cur + 1) * track.clientWidth, behavior: "smooth" });
    },
  };
  kickCarousel();
  /* v127 manual carousel drag (松松: 图片滑不动): native h-scroll was */
  let drag = null;
  track.addEventListener("touchstart", (e) => {
    if (drag) return; /* v189 second finger never hijacks */
    /* v232 zone map: screen-edge touches belong to channel swipe,
       carousel must not also track them (mutual exclusion) */
    const ex = e.touches[0].clientX;
    if (ex < 28 || ex > innerWidth - 28) return;
    pauseUntil = Date.now() + 7000;
    const t = e.touches[0];
    drag = { id: t.identifier, x: t.clientX, y: t.clientY, sl: track.scrollLeft, horiz: false, t0: performance.now(), lx: t.clientX, vel: 0 };
  }, { passive: true });
  track.addEventListener("touchmove", (e) => {
    if (!drag) return;
    const t = [...e.touches].find((x) => x.identifier === drag.id); if (!t) return;
    let dx = t.clientX - drag.x; const dy = t.clientY - drag.y;
    if (!drag.horiz) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
      drag.horiz = true; GestureArbiter.steal("carousel", drag.id); /* v190 claim only on horizontal lock */ drag.x = t.clientX; drag.sl = track.scrollLeft; /* v136 lock compensation: no jump */
      dx = 0; /* v179: dx was pre-reset — lock frame jumped a full dx then back */
      track.classList.add("dragging");
    }
    e.preventDefault();
    const now = performance.now();
    if (now > drag.t0) drag.vel = (t.clientX - drag.lx) / Math.max(1, now - drag.t0);
    drag.lx = t.clientX; drag.t0 = now;
    let target = drag.sl - dx;
    const max = (slides.length - 1) * track.clientWidth;
    if (target < 0) target *= 0.35; else if (target > max) target = max + (target - max) * 0.35; /* rubber band */
    track.scrollLeft = target;
    media.dataset.swipedAt = String(Date.now());
  }, { passive: false });
  const endDrag = (e) => {
    if (!drag) return;
    if (e && ![...e.changedTouches].some((x) => x.identifier === drag.id)) return; /* v189 */
    /* v179: held still then released must not fling on stale velocity */
    GestureArbiter.release("carousel", drag.id); const was = drag.horiz, vel = performance.now() - drag.t0 > 80 ? 0 : drag.vel; drag = null;
    track.classList.remove("dragging");
    if (!was) return;
    media.dataset.swipedAt = String(Date.now());
    let idx = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
    if (Math.abs(vel) > 0.45) idx += vel < 0 ? 1 : -1;
    idx = Math.max(0, Math.min(slides.length - 1, idx));
    /* v136 spring snap (snappy): velocity-carrying, interruptible, */
    const from = track.scrollLeft, to = idx * track.clientWidth, t0 = performance.now();
    track.classList.add("snapping");
    const tick = (now) => {
      if (drag) { track.classList.remove("snapping"); return; }
      const k = Math.min(1, (now - t0) / 380);
      const e = 1 - Math.pow(1 - k, 3);
      track.scrollLeft = from + (to - from) * e;
      if (k < 1) requestAnimationFrame(tick);
      else { track.scrollLeft = to; track.classList.remove("snapping"); }
    };
    requestAnimationFrame(tick);
  };
  track.addEventListener("touchend", endDrag, { passive: true });
  track.addEventListener("touchcancel", endDrag, { passive: true });
  track.addEventListener("wheel", () => { pauseUntil = Date.now() + 7000; }, { passive: true });
}
function skeletonCard() {
  const card = document.createElement("section");
  card.className = "card skeleton";
  card.setAttribute("aria-label", T.loading);
  card.innerHTML = `
    <div class="card-inner" aria-hidden="true">
      <div class="sk sk-media"></div> <!-- v234 loading restored: feed+rail grey placeholders only, no centre block -->
      <div class="card-info">
        <span class="sk sk-author"></span>
        <span class="sk sk-title"></span>
        <span class="sk sk-hook"></span>
        <span class="sk sk-stats"></span>
      </div>
    </div>
    <div class="rail-actions sk-rail" aria-hidden="true">
      <span class="sk sk-circle"></span><span class="sk sk-circle"></span><span class="sk sk-circle"></span>
    </div>`;
  return card;
}
function feedErrorCard() {
  const card = document.createElement("section");
  card.className = "card skeleton";
  card.innerHTML = `
    <div class="sk-stage">
      <span class="sk-brand">gitgit</span>
      <p class="sk-error">${T.loadFail}</p>
      <button class="sk-retry" type="button">${T.retry}</button>
    </div>`;
  card.querySelector(".sk-retry").addEventListener("click", () => loadFeed(true));
  return card;
}


/* v111 intelligent ambient color system ---------- */
const ambCache = new Map();       // url -> palette [[r,g,b]x3] | null
const ambCardPalette = new Map(); // full_name -> palette (feed lerp)
const ambInflight = new Map();    /* v190 url -> [done...] probe dedup */
function ambTrim(map, cap) { /* v190 LRU-ish cap, oldest evicted */
  while (map.size > cap) map.delete(map.keys().next().value);
}
let ambLast = null;
const ambClamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function ambRgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function ambHslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}
/* tone: role 0 primary glow, 1 secondary, 2 deep base. Lightness is */
function ambTone([r, g, b], dark, role) {
  let [h, s, l] = ambRgbToHsl(r, g, b);
  const neutral = s < 0.10;
  if (neutral) { h = 222; s = 0.10; } // clean blue-gray, not dirty brown
  if (dark) {
    s = ambClamp(s * 0.60, neutral ? 0.06 : 0.16, [0.38, 0.32, 0.26][role]);
    l = [0.21, 0.165, 0.125][role] + ambClamp((l - 0.5) * 0.05, -0.02, 0.02);
  } else {
    s = ambClamp(s * 0.50, neutral ? 0.05 : 0.14, [0.34, 0.28, 0.22][role]);
    l = [0.895, 0.925, 0.95][role];
  }
  return ambHslToRgb(h, s, l);
}
function ambApply(colors, instant) {
  if (!colors?.length) return;
  ambLast = colors;
  const dark = document.documentElement.dataset.theme !== "light";
  const root = document.documentElement;
  root.classList.toggle("amb-instant", !!instant);
  [0, 1, 2].forEach((i) => {
    const c = colors[i] || colors[0];
    root.style.setProperty(`--amb-${"abc"[i]}`,
      `rgb(${ambTone(c, dark, i).join(",")})`);
  });
  if (instant) requestAnimationFrame(() => root.classList.remove("amb-instant"));
}
/* v114 interpolation in HSL along the shortest hue arc with */
let ambLerpLastAt = -1e9;
function ambLerpApply(c1, c2, t) {
  if (!c1 || !c2) return false;
  /* v286: every call writes root --amb-* (whole-tree RecalcStyle). Cap
     root writes to ~20Hz; swipe-linked color still steps smoothly, and the
     settle ambApply() supersedes the last step. */
  const now = performance.now();
  if (now - ambLerpLastAt < 50) return false;
  ambLerpLastAt = now;
  const e = t * t * (3 - 2 * t);
  const mix = (a, b) => {
    const [h1, s1, l1] = ambRgbToHsl(a[0], a[1], a[2]);
    const [h2, s2, l2] = ambRgbToHsl(b[0], b[1], b[2]);
    let dh = ((h2 - h1 + 540) % 360) - 180;
    if (s1 < 0.08) dh = 0; /* neutral endpoint: keep hue, fade saturation */
    return ambHslToRgb(h1 + dh * e, s1 + (s2 - s1) * e, l1 + (l2 - l1) * e);
  };
  ambApply([0, 1, 2].map((i) => mix(c1[i] || c1[0], c2[i] || c2[0])), true);
  return true;
}
function ambSample(src) {
  const sw = src.videoWidth || src.naturalWidth || src.width;
  const sh = src.videoHeight || src.naturalHeight || src.height;
  if (!sw || !sh) return null;
  const N = 48, cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  const side = Math.min(sw, sh);
  ctx.drawImage(src, (sw - side) / 2, (sh - side) / 2, side, side, 0, 0, N, N);
  const d = ctx.getImageData(0, 0, N, N).data;
  const hues = new Map(); let neutral = { r: 0, g: 0, b: 0, w: 0 }, totalW = 0, chromaW = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
    if (d[i + 3] < 200) continue;
    const [h, s, l] = ambRgbToHsl(r, g, b);
    const center = 1 - 0.45 * Math.hypot(x / N - 0.5, y / N - 0.5) * 2;
    const lightPen = l > 0.93 ? 0.10 : l < 0.05 ? 0.18 : 1 - Math.abs(l - 0.5) * 0.55;
    const w = center * lightPen * (0.22 + Math.pow(s, 1.4) * 2.6);
    totalW += w;
    if (s < 0.12) { neutral.r += r * w; neutral.g += g * w; neutral.b += b * w; neutral.w += w; continue; }
    chromaW += w;
    const key = Math.floor(h / 12);
    const cur = hues.get(key) || { r: 0, g: 0, b: 0, w: 0, h: 0 };
    cur.r += r * w; cur.g += g * w; cur.b += b * w; cur.w += w; cur.h += h * w;
    hues.set(key, cur);
  }
  if (!totalW) return null;
  const avg = (c) => [c.r / c.w, c.g / c.w, c.b / c.w];
  /* neutral image (white OG, grayscale shot): clean neutral palette, */
  if (chromaW / totalW < 0.16 || !hues.size) {
    const base = neutral.w ? avg(neutral) : [120, 130, 145];
    const [h, s] = ambRgbToHsl(...base);
    return [base,
      ambHslToRgb(h + 24, Math.max(s, 0.14), 0.5),
      ambHslToRgb(h - 18, Math.max(s, 0.10), 0.42)];
  }
  const ranked = [...hues.values()].sort((a, b) => b.w - a.w)
    .map((c) => ({ rgb: avg(c), h: c.h / c.w, w: c.w }));
  const picks = [];
  for (const c of ranked) {
    if (picks.every((p) => {
      const dh = Math.abs(p.h - c.h) % 360;
      return Math.min(dh, 360 - dh) >= 30;
    })) picks.push(c);
    if (picks.length === 3) break;
  }
  const [ph, ps] = ambRgbToHsl(...picks[0].rgb);
  while (picks.length < 3) {
    const shift = picks.length === 1 ? 32 : -28;
    picks.push({ rgb: ambHslToRgb(ph + shift, ps * 0.85, 0.48), h: ph + shift });
  }
  return picks.map((p) => p.rgb);
}
function ambSlideUrl(slide) {
  const vid = slide?.querySelector("video"), img = slide?.querySelector("img");
  return vid?.currentSrc || vid?.src || img?.currentSrc || img?.src || "";
}
const ambNegAt = new Map(); /* v198 short negative cache */
function ambEnsure(url, vid, done) {
  url = safeMedia(url);
  if (!url) return;
  if (ambCache.has(url)) { const c = ambCache.get(url); if (c) done(c); return; }
  if (Date.now() - (ambNegAt.get(url) || 0) < 60000) return;
  /* v198 keep only latest waiter: carousel rAF pushed noop waiters
     unbounded on a hung probe; probe has a timeout now. */
  if (ambInflight.has(url)) { ambInflight.set(url, done); return; }
  ambInflight.set(url, done);
  let settled = false;
  const finish = (colors) => {
    if (settled) return; settled = true;
    const waiter = ambInflight.get(url); ambInflight.delete(url);
    if (colors) { ambCache.set(url, colors); ambTrim(ambCache, 240); ambNegAt.delete(url); }
    else { ambNegAt.set(url, Date.now()); ambTrim(ambNegAt, 240); }
    if (colors && waiter) { try { waiter(colors); } catch {} }
  };
  if (vid && vid.readyState >= 2) {
    try { finish(ambSample(vid)); return; } catch { /* tainted */ }
  }
  const probe = new Image();
  probe.crossOrigin = "anonymous";
  const timer = setTimeout(() => { probe.src = ""; finish(null); }, 4000);
  probe.onload = () => { clearTimeout(timer); try { finish(ambSample(probe)); } catch { finish(null); } };
  probe.onerror = () => { clearTimeout(timer); finish(null); };
  probe.src = url;
}
function ambFromCard(card, prefetchOnly) {
  const track = card.querySelector(".carousel");
  let slide = null, url = "", vid = null;
  if (track) {
    const idx = Math.min(track.children.length - 1,
      Math.max(0, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
    slide = track.children[idx];
    vid = slide?.querySelector("video");
    url = ambSlideUrl(slide);
  } else {
    const img = card.querySelector(".news-img");
    url = img?.currentSrc || img?.src || "";
  }
  if (!url) return;
  ambEnsure(url, vid, (colors) => {
    if (card.dataset.full) { ambCardPalette.set(card.dataset.full, colors); ambTrim(ambCardPalette, 160); } /* v190 */
    if (!prefetchOnly && card.classList.contains("settled")) ambApply(colors);
  });
}
/* carousel follow: palette interpolates with scroll fraction */
function ambCarouselFollow(card, track) {
  const _pos = track.scrollLeft / Math.max(1, track.clientWidth);
  for (const j of [Math.floor(_pos) + 1, Math.floor(_pos) + 2]) {
    const u = ambSlideUrl(track.children[j]);
    if (u && !ambCache.has(u)) ambEnsure(u, null, () => {});
  }
  const pos = track.scrollLeft / Math.max(1, track.clientWidth);
  const i = Math.floor(pos), frac = pos - i;
  const c1 = ambCache.get(ambSlideUrl(track.children[i]));
  const c2 = ambCache.get(ambSlideUrl(track.children[i + 1]));
  if (c1 && c2 && frac > 0.01) ambLerpApply(c1, c2, frac);
  else if (c1) ambApply(c1, frac > 0.01);
}
new MutationObserver(() => { if (ambLast) ambApply(ambLast); })
  .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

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
    settledFull = anchor.dataset.full; settledSince = Date.now();
    if (currentView === "home" && !feedEl.hidden)
      feedEl.scrollTop = anchor.offsetTop; /* above-deletions follow */
    else pendingFeedAnchor = anchor.dataset.full; /* hidden: offsetTop is 0 */
    syncCardInert();
    renderDetailRail(itemByFull.get(anchor.dataset.full));
    ambFromCard(anchor);
    const rest = [...feedEl.querySelectorAll(".card[data-full]")];
    if (feedMode === "home" && hasMore && !loadingFeed &&
        rest.length - rest.indexOf(anchor) <= 4) loadFeed(false);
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
    else { freshSeed(); loadFeed(true); }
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
function appendFeedTail() {
  if (!feedTailItems.length) return;
  for (const it of feedTailItems.splice(0, 12)) {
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
let settledFull = null, settledSince = 0;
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
    }
    const cards = [...feedEl.querySelectorAll(".card[data-full]")];
    const idx = cards.indexOf(card);
    cards.forEach((c, ci) => {
      c.classList.toggle("settled", ci === idx);
      c.querySelectorAll(".carousel video").forEach((v) => {
        const tr = v.closest(".carousel");
        const cur = tr ? Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)) : 0;
        const mine = [...tr.children].indexOf(v.closest(".slide"));
        if (ci === idx && mine === cur && !sheetOpen &&
            currentView === "home" && !document.hidden && !reducedMotion)
          v.play().catch(() => {});
        else if (!v.paused) v.pause(); /* v135+v183 only current slide plays */
      });
    });
    syncCardInert(); /* v183 only settled card interactive */
    /* v187 promote what the user is actually looking at */
    card.querySelectorAll("[data-tr-key]").forEach((el, i) => {
      trPromote(el.dataset.trKey, i ? 1 : 0);
      /* v187 shed/dropped offscreen jobs re-enqueue on settle —
         shedding must never strand the card the user lands on */
      if (el.dataset.trState === "failed" && el.dataset.trOriginal) {
        if (itemByFull.get(full)?.kind === "news")
          wireNewsZh(el, el.dataset.trOriginal,
            el.classList.contains("news-summary"), i ? 1 : 0);
        else wireTranslate(el, el.dataset.trOriginal, null, i ? 1 : 0,
          { pendingHide: true });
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
          else wireTranslate(el, el.dataset.trOriginal, null, 1,
            { pendingHide: true });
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
    kickCarousel(60); /* v184 new settled card: dwell starts now */
    ambFromCard(card);
    /* v207 settle heavy work (rail rebuild/counts) deferred past
       the snap frame; stale settle never paints */
    /* v118c prefetch neighbour palettes so swipe interpolation */
    for (const near of [cards[idx - 1], cards[idx + 1], cards[idx + 2]])
      if (near) ambFromCard(near, true);
    refreshCommentCounts();
    renderDetailRail(itemByFull.get(full));
    /* v198 preload only next card's first image; settled first
       image is the LCP candidate, rest stay lazy (was: next 3
       cards x all slides eager + duplicate Image() preloads). */
    const firstImg = card.querySelector(".media img");
    if (firstImg) { firstImg.loading = "eager"; firstImg.fetchPriority = "high"; }
    const nextCard = cards[idx + 1];
    const nextImg = nextCard?.querySelector(".media img");
    if (nextImg && nextImg.loading === "lazy") nextImg.loading = "eager";
    for (const near of [cards[idx + 1], cards[idx - 1]]) {
      const nFull = near?.dataset.full;
      if (nFull && near && itemByFull.get(nFull)?.kind !== "news" && !detailCacheGet(nFull) && feedPool?.byName.has(nFull))
        fetchRepoDetail(nFull).catch(() => {});
    }
    if (feedMode === "home" && idx >= cards.length - 4 && hasMore && !loadingFeed) loadFeed(false);
    if (idx >= cards.length - 6) appendFeedTail(); /* v184 author/list tail */
    pruneFeedWindow(idx);
  }
}, { root: feedEl, threshold: 0.6 });


/* Swipe depth: the card leaving the snap point shrinks/fades a touch, */
/* v284 scroll perf: cache the card list + geometry instead of re-querying /
   force-reading layout every frame; toggle feed-scrolling only on change. */
(function wireFeedDepth() {
  let ticking = false;
  let scrollEndT = 0;
  let scrolling = false;
  let cards = [];             // cached direct-child cards: { el, inner, full }
  let cardsDirty = true;
  let metricsDirty = true;
  let cardH = 0;
  let spacerH = 0;
  let lastKidCount = -1;
  let lastPruned = -1;

  const rebuildCards = () => {
    const next = [];
    for (const el of feedEl.children) {
      if (el.classList.contains("card") && el.dataset.full) {
        next.push({ el, inner: el.querySelector(".card-inner"), full: el.dataset.full });
      }
    }
    cards = next;
    lastKidCount = feedEl.children.length;
    lastPruned = prunedFeedItems.length;
    cardsDirty = false;
    metricsDirty = true;
  };
  const refreshMetrics = () => {
    if (cardsDirty || feedEl.children.length !== lastKidCount || prunedFeedItems.length !== lastPruned) rebuildCards();
    cardH = cards[0]?.el.offsetHeight || feedEl.clientHeight || 1;
    const first = feedEl.firstElementChild;
    spacerH = first && first.classList.contains("feed-spacer") ? first.offsetHeight : 0;
    metricsDirty = false;
  };
  new MutationObserver(() => { cardsDirty = true; }).observe(feedEl, { childList: true });
  window.addEventListener("resize", () => { metricsDirty = true; });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { metricsDirty = true; }).observe(feedEl);

  const setScrolling = (on) => {
    if (scrolling === on) return;
    scrolling = on;
    document.body.classList.toggle("feed-scrolling", on);
  };

  feedEl.addEventListener("scroll", () => {
    maybeRestorePruned(); /* v183 back-scroll restores pruned cards */
    if (!scrolling) setScrolling(true);
    clearTimeout(scrollEndT);
    scrollEndT = setTimeout(() => setScrolling(false), 140);
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      if (metricsDirty || cardsDirty || feedEl.children.length !== lastKidCount || prunedFeedItems.length !== lastPruned) refreshMetrics();
      /* v207 twitch root: pos divided by clientHeight while cards
         are 100svh — residual d at snap point left scale<1, then
         scroll-end cleared it in one frame = visible抽搐. Measure
         the real card box; settled pos is exactly integer. */
      const pos = (feedEl.scrollTop - spacerH) / cardH;
      for (let i = Math.max(0, Math.floor(pos) - 1);
           i <= Math.min(cards.length - 1, Math.ceil(pos) + 1); i++) {
        const c = cards[i];
        if (!c) continue;
        let inner = c.inner;
        if (!inner) { inner = c.inner = c.el.querySelector(".card-inner"); if (!inner) continue; }
        const d = Math.min(1, Math.abs(pos - i));
        const next = reducedMotion ? "" : `scale(${1 - d * 0.02})`; /* v180 */
        if (inner.style.transform !== next) inner.style.transform = next;
      }
      if (reducedMotion) return;
      const i0 = Math.floor(pos), frac = pos - i0;
      const p1 = ambCardPalette.get(cards[Math.max(0,i0)]?.full);
      const p2 = ambCardPalette.get(cards[i0 + 1]?.full);
      if (p1 && p2 && frac > 0.01 && frac < 0.99 &&
          Math.abs(frac - (wireFeedDepth._lf ?? -1)) > 0.03) {
        if (ambLerpApply(p1, p2, frac)) wireFeedDepth._lf = frac;
      }
    });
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
  };
  const hide = () => {
    ind.classList.add("settling");
    ind.style.transform = "translate(-50%, -56px) scale(0.7)";
    ind.style.opacity = "0";
    setTimeout(() => {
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
        const ok = await loadFeed(true, { keep: true });
        /* v203 PTR failure was silent: cards stayed, user told
           nothing. Toast once, only if still on the pulled feed. */
        if (!ok && currentView === "home" && feedMode === "home" &&
            channel === chanAtPull) toast(T.refreshFail);
      } catch {
        if (currentView === "home" && feedMode === "home" &&
            channel === chanAtPull) toast(T.refreshFail);
      }
      refreshing = false;
    }
    pull = 0;
    hide();
  };
  feedEl.addEventListener("touchend", (e) => finish(false, e), { passive: true });
  feedEl.addEventListener("touchcancel", (e) => finish(true, e), { passive: true });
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
function rankSearchItems(items, q) {
  const groups = searchGroups(q), phrase = q.toLowerCase().replace(/\s+/g, "");
  return items.map((it) => {
    const name = (it.full_name || "").toLowerCase(),
      desc = [it.description, it.summary, it.summary_zh, it.hook]
        .filter(Boolean).join(" ").toLowerCase(),
      topics = (it.topics || []).join(" ").toLowerCase();
    const nameTok = searchTokens(it.full_name),
      descTok = searchTokens(desc), topicTok = searchTokens(topics);
    let score = 0, matched = 0;
    if (phrase && name.replace(/[^\p{L}\p{N}]/gu, "").includes(phrase)) score += 100;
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
    const tier = score >= 100 ? 3
      : matched === groups.length ? 2
      : matched >= Math.ceil(groups.length * 2 / 3) && matched > 0 ? 1 : 0;
    return { it, score, matched, tier };
  }).filter((x) => x.tier > 0)
    .sort((a, b) => b.tier - a.tier || b.score - a.score)
    .map((x) => x.it);
}
async function ghSearch(path, signal) { /* v260 */
  const res = await fetchTimeout(`/api/gh?p=${encodeURIComponent(path)}`, signal?{signal}:{}, 9000);
  if (res.status === 403 || res.status === 429) {
    const err = new Error("rate_limited"); err.rateLimited = true; throw err;
  }
  if (!res.ok) throw new Error(`github ${res.status}`);
  return res.json();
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
  let res;
  try {
    res = await fetchTimeout(`https://api.github.com${path}`, {
      headers: { Accept: "application/vnd.github+json" },
    }, 6000);
  } catch (error) {
    if (route === "global") throw error;
    res = await fetchTimeout(`/api/gh?p=${encodeURIComponent(path)}`, {}, 9000);
  }
  /* v227 CN fallback also on direct 403/429/5xx: visitor-IP rate
     limit or flaky direct route must not dead-end when the
     server proxy (edge cache + token fallback) can answer. */
  if (route !== "global" && [403, 429, 500, 502, 503, 504].includes(res.status)) {
    try {
      const proxied = await fetchTimeout(`/api/gh?p=${encodeURIComponent(path)}`, {}, 9000);
      if (proxied.ok) res = proxied;
    } catch { /* keep direct answer for error mapping below */ }
  }
  if (res.status === 403 || res.status === 429) {
    const err = new Error("rate_limited");
    err.rateLimited = true;
    err.resetAt = Number(res.headers.get("x-ratelimit-reset")) * 1000 || 0;
    throw err;
  }
  if (!res.ok) throw new Error(`github ${res.status}`);
  return res.json();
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
  if (base === "zh") return ["README.zh-CN.md", "README_CN.md", "README-zh-CN.md",
    "README.zh.md", "README_zh-CN.md", "README-zh.md", "README.zh-Hans.md",
    "docs/README.zh-CN.md", "docs/README.zh.md"];
  if (base === "en") return ["README.en.md", "README_EN.md", "README-en.md",
    "README.en-US.md", "README_en-US.md", "docs/README.en.md"];
  return [`README.${base}.md`, `README_${base.toUpperCase()}.md`, `README-${base}.md`,
    `docs/README.${base}.md`];
}
function readmeCandidates() {
  return [...readmeLocalizedCandidates(),
    "README.md", "README.markdown", "README.txt", "README.rst", "README",
    "docs/README.md"];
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
  if (route === "cn") return fetchTimeout("/api/media?u=" + encodeURIComponent(url), { signal }, 9000);
  try {
    const res = await fetchTimeout(url, { signal }, ms);
    if (res.ok) return res;
    if (res.status === 404) return res;
    if (route === "global") return res;
  } catch (error) {
    if (route === "global") throw error;
  }
  return fetchTimeout("/api/media?u=" + encodeURIComponent(url), { signal }, 9000);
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
function extractMediaClient(md, full, branch) {
  const BAD = /(shields\.io|badge|codecov|travis|circleci|appveyor|sponsor|opencollective|star-history|contrib|avatar|favicon|\.svg([?#]|$)|actions\/workflows|wakatime|hits\.|visitor|profile-counter|readme-typing|skillicons|devicon|deploy-on|open-btn|open-in|button|scarf\.sh|buymeacoffee|ko-fi|patreon|discord\.com\/api\/guilds|pixel|tracking|analytics)/i;
  const LOGO = /(^|[\/_-])(logo|icon|favicon|avatar|banner|header|cover|og[-_]?image)([\/_.-]|$)/i;
  const found = []; let m, pos = 0;
  const mdImg = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  while ((m = mdImg.exec(md)) && found.length < 40) found.push({ url: m[2], alt: m[1] || "", pos: pos++ });
  const htmlImg = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  while ((m = htmlImg.exec(md)) && found.length < 56) {
    const w = m[0].match(/width=["']?(\d+)(?!%)/i);
    const h = m[0].match(/height=["']?(\d+)(?!%)/i);
    if (w && parseInt(w[1], 10) < 240) continue;
    if (h && parseInt(h[1], 10) <= 80) continue;
    found.push({ url: m[1], alt: "", w: w ? +w[1] : null, h: h ? +h[1] : null, pos: pos++ });
  }
  const vid = /<(?:video|source)[^>]+src=["']([^"']+)["'][^>]*>|\[[^\]]*\]\(([^)\s]+\.(?:mp4|webm|mov)(?:\?[^)\s]*)?)\)/gi;
  while ((m = vid.exec(md)) && found.length < 64) found.push({ url: m[1] || m[2], alt: "", pos: pos++ });
  const seen = new Set(), scored = [];
  for (const c of found) {
    let u = c.url.trim();
    if (!u || u.startsWith("data:")) continue;
    if (!/^https?:\/\//i.test(u)) {
      if (u.startsWith("//")) u = "https:" + u;
      else u = `https://raw.githubusercontent.com/${full}/${branch}/${u.replace(/^\.\//, "").replace(/^\//, "")}`;
    }
    if (seen.has(u) || BAD.test(u)) continue;
    const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(u);
    const isGif = /\.gif(\?|$)/i.test(u);
    const isImg = /\.(png|jpe?g|webp|avif)(\?|$)/i.test(u) || /user-attachments|githubusercontent/i.test(u);
    if (!isVideo && !isGif && !isImg) continue;
    const hint = `${c.alt} ${u}`.toLowerCase();
    const kind = mediaKindOf({ u: hint });
    const isDemo = kind === "demo", isShot = kind === "shot", isArch = kind === "arch";
    if (!isVideo && LOGO.test(u)) continue; /* v198 logo incl gif */
    if (!safeMedia(u)) continue;
    seen.add(u);
    let score = isVideo ? 100 : isGif ? 58 : 50; /* v198 align server */
    if (isDemo) score += 30; if (isShot) score += 22; if (isArch) score += 8;
    if (c.w >= 800) score += 10;
    score += Math.max(0, 12 - c.pos);
    scored.push({ t: isVideo ? "video" : isGif ? "gif" : "img", u,
      k: kind, _s: score, _p: c.pos });
  }
  return scored.sort((a, b) => b._s - a._s || a._p - b._p).slice(0, 8)
    .map(({ _s, _p, ...r }) => r);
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
];
let feedPool = null;       // {generated_at, items, byName}
let feedPoolPromise = null, feedPoolForceQueued = false;
async function loadFeedPool(force = false) {
  if (feedPool && !force) return feedPool;
  /* v198 force during a plain load queues a real refresh after it
     instead of silently returning the in-flight promise. */
  if (feedPoolPromise) {
    if (!force) return feedPoolPromise;
    if (!feedPoolForceQueued) {
      feedPoolForceQueued = true;
      feedPoolPromise.catch(() => {}).then(() => {
        feedPoolForceQueued = false; loadFeedPool(true).catch(() => {});
      });
    }
    return feedPoolPromise;
  }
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
    const fetchFeed = async (url) => {
      /* credentials omit matches the <head> preload (anonymous) so the
         preloaded response is reused, not downloaded twice. */
      const res = await fetchTimeout(url,
        { credentials: "omit", cache: force ? "reload" : "default" },
        url.includes("raw.githubusercontent") ? 4000 : 6000);
      if (!res.ok) throw new Error(`feed ${res.status}`);
      return validateFeed(await res.json());
    };
    const applyPool = (data) => {
      /* v125 slim pool: derive dropped fields client-side */
      for (const i of data.items) {
        if (!i.url) i.url = "https://github.com/" + i.full_name;
        if (!i.media && (i.media_list || []).length) i.media = i.media_list[0].u;
        i.topics = i.topics || []; i.channels = i.channels || [];
        const pre = `https://raw.githubusercontent.com/${i.full_name}/${i.default_branch || "main"}/`;
        for (const m of i.media_list || []) if (m.u?.startsWith("@")) m.u = pre + m.u.slice(1);
        if (i.media?.startsWith("@")) i.media = pre + i.media.slice(1);
        if (!i.description && i.hook) i.description = i.hook;
      }
      feedPool = { generated_at: data.generated_at, items: data.items,
        byName: new Map(data.items.map((i) => [i.full_name, i])) };
      return feedPool;
    };
    let data = null, lastErr = null;
    const feedOrder = netRoutePref() === "global"
      ? [FEED_URLS[2], FEED_URLS[1], FEED_URLS[0]] : FEED_URLS;
    for (const url of feedOrder) {
      try { data = await fetchFeed(url); break; }
      catch (e) { lastErr = e; /* degrade to next hostname */ }
    }
    if (!data) throw lastErr || new Error("feed failed");
    const pool = applyPool(data);
    /* v244 background freshness upgrade: site copy can lag the hourly
       raw pool between deploys; if >90min old, fetch raw behind the
       already-rendered first screen and swap the pool for the next
       channel/refresh. Never blocks, never throws. */
    if (Date.now() - Date.parse(data.generated_at) > 90 * 60000) { /* v257 any age upgrades */
      fetchFeed(FEED_URLS[2]).then((raw) => {
        if (Date.parse(raw.generated_at) > Date.parse(pool.generated_at))
          applyPool(raw);
      }).catch(() => {});
    }
    return pool;
  })();
  try { return await feedPoolPromise; }
  finally { feedPoolPromise = null; }
}
function hashNum(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 2246822519); h ^= h >>> 16;
  return h >>> 0;
}
const hashRand = (str) => (hashNum(str) % 10000) / 10000;

/* Local ranking v48 (full write-up: ALGORITHM.md). The funnel is */
function orderLocal(items, chan, seed) {
  const now = Date.now();
  const tasteSignals = Object.keys(langPref).length + Object.keys(topicPref).length;
  const personalScale = [0.3, 1, 1.7][recPrefs.personal] ?? 1;
  const freshScale = [0.3, 1, 1.8][recPrefs.fresh] ?? 1;
  const scored = items.map((it) => {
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
    return { it, w, topics: new Set(topics) };
  }).sort((a, b) => b.w - a.w);
  /* MMR re-ranking + exploration slot */
  const out = [];
  const pool = [...scored];
  const exploreEvery = Math.max(3, ([10, 6, 4][recPrefs.explore] ?? 6) - (tasteSignals ? 0 : 1)); // cold start explores more
  while (pool.length) {
    const pos = out.length;
    let bestIdx = 0, bestVal = -Infinity;
    const topW = pool[0].w || 1;
    for (let i = 0; i < pool.length; i++) {
      const cand = pool[i];
      const prev = out[pos - 1];
      if (prev && cand.it.owner === prev.it.owner) continue; // no same author adjacent
      let penalty = 1;
      for (const recent of out.slice(-3)) {
        if (cand.it.language && cand.it.language === recent.it.language) penalty *= 0.86;
        let overlap = 0;
        for (const t of cand.topics) if (recent.topics.has(t)) overlap++;
        if (overlap) penalty *= Math.max(0.7, 1 - overlap * 0.08);
      }
      let val = cand.w * penalty;
      /* exploration: every Nth slot prefers a strong candidate the */
      if (pos % exploreEvery === exploreEvery - 1 && cand.w >= topW * 0.55) {
        const known = [...cand.topics].filter((t) => topicPref[t]).length;
        const novelty = cand.topics.size ? 1 - known / cand.topics.size : 0.5;
        val *= 1 + novelty * 0.9 * hashRand(`${seed}:explore:${cand.it.full_name}`);
      }
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    }
    out.push(pool.splice(bestIdx, 1)[0]);
  }
  return out.map((x) => x.it);
}
let localQueue = [];   // ordered remainder for current channel+seed
let localQueueKey = "";
function nextLocalBatch(chan, count) {
  const key = `${chan}:${sessionSeed}`;
  if (localQueueKey !== key) {
    localQueueKey = key;
    let items = feedPool.items.filter((it) =>
      chan === "recommend" || (it.channels || []).includes(chan));
    /* v199 channel label follows content: never whole-pool fallback */
    items = items.filter((it) =>
      !notInterested.has(it.full_name) &&
      !blockedAuthors.has(it.owner.toLowerCase()) &&
      !(auth.user && auth.starred.has(it.full_name)));
    localQueue = orderLocal(items, chan, sessionSeed);
  }
  const batch = [];
  while (localQueue.length && batch.length < count) {
    const it = localQueue.shift();
    /* v186 recheck exclusions at dequeue: block/not-interested after
       queue build must not resurrect queued works. */
    if (!rendered.has(it.full_name) && !notInterested.has(it.full_name) &&
        !blockedAuthors.has(it.owner.toLowerCase()) &&
        !(auth.user && auth.starred.has(it.full_name))) batch.push(it);
  }
  return batch;
}

/* Static-pool feed: download once, rank locally, page from the queue. */
/* Realtime feed: per-session seed, every batch is a fresh server draw; */
let sessionSeed = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
function freshSeed() {
  sessionSeed = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
let feedReloadQueued = null; /* v189 {opts,promise,resolve} */
async function loadFeed(reset, opts = {}) {
  const keepCards = !!(opts.keep && feedEl.querySelector(".card[data-full]"));
  /* v177: a queued reset stales the in-flight load immediately, so
     its late return cannot append the old channel's cards first.
     v189: queue keeps opts (keep!) and the caller promise resolves
     only when the queued reset actually ran — PTR used to finish
     instantly and the rerun cleared cards it meant to keep. */
  if (loadingFeed) {
    if (!reset) return;
    feedGen++;
    if (!feedReloadQueued) {
      let resolve; const promise = new Promise((r) => { resolve = r; });
      feedReloadQueued = { opts: { ...opts }, promise, resolve };
    } else if (opts.keep) feedReloadQueued.opts.keep = true;
    return feedReloadQueued.promise;
  }
  loadingFeed = true;
  let loadOk = false; /* v203 PTR must know failure, not silence */
  const gen = reset ? ++feedGen : feedGen;
  const chan = channel;
  let queueConsumed = false;
  const stale = () => gen !== feedGen || feedMode !== "home" || channel !== chan;
  const bailIfStale = () => {
    if (!stale()) return false;
    /* items already shifted out of the local queue were never
       rendered; force a rebuild so they are not lost for the session */
    if (queueConsumed) { localQueue = []; localQueueKey = ""; }
    return true;
  };
  const loadingTimer = setTimeout(() => { if (loadingFeed && !reset) $("#loading").hidden = false; }, 700);
  $("#loadingText").textContent = chan === "news" ? T.loadingNews : chan === "following" ? T.loadingFollowing : chan === "gitcode" ? (LANG === "zh" ? "正在看 GitCode…" : "Loading GitCode…") : T.loading; /* v207 per-channel loading copy */
  if (reset) {
    page = 0; hasMore = true; rendered.clear();
    localQueue = []; localQueueKey = "";
    if (!keepCards) {
      resetFeedWindow(); /* v183 */
      clearFeedCards(); /* v189 */
      feedEl.appendChild(skeletonCard());
    }
    feedEl.scrollTop = 0;
    /* v286: feed-enter is a one-shot home-refresh animation. Never leave
       the class on #feed (hiding/unhiding a secondary view used to replay
       it), never run it under view-switching (view-in owns entry, and
       #feed.feed-enter outranked .view-exit), and never force layout on
       the normal first/reset paint. */
    clearTimeout(feedEnterTimer); feedEnterTimer = 0;
    const replayFeedEnter = feedEl.classList.contains("feed-enter");
    feedEl.classList.remove("feed-enter");
    if (!reducedMotion && !document.body.classList.contains("view-switching")) {
      if (replayFeedEnter) void feedEl.offsetWidth; /* only restart if still running */
      feedEl.classList.add("feed-enter");
      feedEnterTimer = setTimeout(() => {
        feedEnterTimer = 0; feedEl.classList.remove("feed-enter");
      }, 400);
    }
  }
  try {
    /* v252 following never waits on auth echo: the server cookie
       decides (401 below = signed out). Awaiting ensureAuth here
       froze the horizontal swipe on a skeleton for the whole
       retry ladder on slow links — 关注页横滑卡住. */
    if (chan === "following" && auth.state === "ready" && !auth.user) {
      savePending("following");
      openLoginSheet(null, "following");
      feedEl.querySelectorAll(".skeleton").forEach((x) => x.remove());
      loadOk = true; return true;
    }
    let items;
    if (chan === "gitcode") {
      /* v230 GitCode partition: real anonymous search rows,
         attribution + original link; no card impersonation */
      const data = await fetchGitcode("AI", 1);
      if (bailIfStale()) return;
      feedEl.querySelectorAll(".skeleton").forEach((x) => x.remove());
      clearFeedCards();
      feedEl.innerHTML = `<div class="gitcode-feed">
        <h2 class="gitcode-feed-title">GitCode</h2>
        <p class="list-note">${LANG === "zh" ? "国产开源平台 GitCode 的项目，点开去原站看" : "Projects from GitCode, tap to open the original"}</p>
        ${gitcodeRows(data.items || [])}</div>`;
      page = 1; hasMore = false; loadOk = true; return true;
    } else if (chan === "news") {
      const all = await loadNews();
      if (bailIfStale()) return;
      const remaining = all.filter((it) => !rendered.has(it.full_name));
      items = remaining.slice(0, 16);
      page = 1;
      hasMore = remaining.length > items.length; /* v180 was all>page: never false */
      if (!items.length && reset) {
        feedEl.querySelectorAll(".skeleton").forEach((x) => x.remove());
        clearFeedCards(); feedEl.innerHTML = emptyState(ICONS.compass, T.newsEmpty);
        loadOk = true; return true; /* v203 empty is a result */
      }
    } else if (chan === "following") {
      const res = await fetchTimeout("/api/following-feed", {}, 9000);
      const data = await res.json().catch(() => ({}));
      if (bailIfStale()) return;
      if (res.status === 401) { /* v254 #12 P1: standard cleanup */
        sessionExpired(null, "following", true);
        feedEl.querySelectorAll(".skeleton").forEach((x) => x.remove());
        loadOk = true; return true;
      }
      if (!res.ok) throw new Error(data.error || "following failed");
      /* v198 truncated is internal cap state, never toasted */
      if (data.partial) toast(T.followingPartial);
      page = 1;
      hasMore = false;
      items = (data.items || []).map(borrowFromPool).filter((it) =>
        !rendered.has(it.full_name) && !notInterested.has(it.full_name) &&
        !blockedAuthors.has(it.owner.toLowerCase()));
      if (!items.length && reset) {
        feedEl.querySelectorAll(".skeleton").forEach((x) => x.remove());
        clearFeedCards(); feedEl.innerHTML = emptyState(ICONS.person, T.followingEmpty);
        loadOk = true; return true; /* v203 */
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
      const raceMs = (p, ms, fallback) => Promise.race([
        Promise.resolve(p).catch(() => fallback),
        new Promise((r) => setTimeout(() => r(fallback), ms))]);
      const newsP = chan === "recommend" ? loadNews() : null;
      await loadFeedPool();
      if (auth.state !== "ready")
        await raceMs(ensureAuth(), 1500, null);
      if (bailIfStale()) return;
      items = nextLocalBatch(chan, 12);
      queueConsumed = true;
      // Signed-in realtime supplement on the user's own GitHub quota:
      // live items interleave 1:3 into the pool batch, source-labeled.
      // Any failure/rate-limit silently keeps the pure pool batch.
      const liveP = (reset && auth.user &&
        ["recommend", "today", "new"].includes(chan))
        ? raceMs((async () => {
            const res = await fetchTimeout("/api/live-feed", {}, 6000);
            if (!res.ok) return [];
            const data = await res.json();
            return (data.items || []).map(borrowFromPool);
          })(), 900, [])
        : Promise.resolve([]);
      const [liveAll, loadedNews] = await Promise.all([
        liveP, newsP ? raceMs(newsP, 900, []) : Promise.resolve([])]);
      if (bailIfStale()) return;
      {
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
          !rendered.has(it.full_name) && !items.some((x) => x.full_name === it.full_name));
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
      page += 1;
      hasMore = localQueue.length > 0;
      if (!items.length && reset) throw new Error("pool exhausted");
    }
    if (bailIfStale()) return;
    feedEl.querySelectorAll(".skeleton").forEach((x) => x.remove());
    if (keepCards) { resetFeedWindow(); clearFeedCards(); } /* v183+v189 */
    for (const it of items) {
      rendered.add(it.full_name);
      itemByFull.set(it.full_name, it);
      feedEl.appendChild(makeCard(it));
    }
    /* v260 dead rightRail removed (hidden, never shown) */
    if (!feedEl.querySelector(".card[data-full]")) feedEl.appendChild(skeletonCard());
    loadOk = items.length > 0; /* v203 */
  } catch {
    if (!stale()) {
      /* v180 keep-cards refresh failed: rendered was cleared but old
         DOM stayed — rebuild rendered from DOM or next page dupes */
      if (keepCards) feedEl.querySelectorAll(".card[data-full]")
        .forEach((c) => rendered.add(c.dataset.full));
      feedEl.querySelectorAll(".skeleton").forEach((x) => x.remove());
      if (!feedEl.querySelector(".card[data-full]")) feedEl.appendChild(feedErrorCard());
    }
  } finally {
    loadingFeed = false;
    clearTimeout(loadingTimer);
    $("#loading").hidden = true;
    /* v177: a queued home reset never fires into an author/list feed */
    if (feedReloadQueued) {
      const q = feedReloadQueued; feedReloadQueued = null;
      if (feedMode === "home") loadFeed(true, q.opts).then(q.resolve, q.resolve);
      else q.resolve(false);
    }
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
    return setStar(it, card, opts.ensure ? true : !state);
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
    if (opts.ensure) return setStar(it, card, true, 0);
    toast(T.starFail); return false; }
  if (opts.ensure && checked === true) return false; /* v204 no unstar */
  return setStar(it, card, opts.ensure ? true : !checked);
}
async function setStar(it, card, want, delta = want ? 1 : -1) {
  const key = `star:${it.full_name}`;
  if (!beginMutation(key)) return false;
  try { return await setStarOnce(it, card, want, delta); }
  finally { endMutation(key); }
}
async function setStarOnce(it, card, want, delta = want ? 1 : -1) {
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
  if (card && want) popStarIcon(card.querySelector(".act-star .rail-icon"));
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
    toast(want ? T.starred : T.unstarred);
    return want; /* v203 celebration only on confirmed star */
  } catch (e) {
    if (want) auth.starred.delete(full); else auth.starred.add(full);
    applyDelta(-delta);
    repaintStar(full);
    toast(e?.rateLimited ? T.rateLimited : T.starFail);
    return false;
  }
}
openLoginSheet._gen = 0;
function openLoginSheet(it, type) {
  if (auth.user) { closeSheet(); return; } // logged-in: never a login sheet
  const pendingText = !type || !it ? "" /* v203 null it must not crash sheet */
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
    <h2 data-login-sheet="${loginGen}">${T.loginTitle}</h2>
    ${pendingLine}
    <p>${T.loginBody}</p>
    ${inAppBrowser ? `<p class="sheet-strong">${T.loginInApp}</p>` : ""}
    <p class="sheet-note">${T.loginCnHint}</p>
    <div class="sheet-actions">
      ${auth.state !== "ready"
        ? `<button class="btn github" id="loginRetry" aria-busy="true">${T.loginLoading}</button>`
        : auth.configured
          ? `<a class="btn github" href="/api/auth/login">${T.loginBtn}</a>`
          : `<button class="btn github" id="loginRetry">${T.loginRetry}</button>`}
      ${auth.configured && auth.state === "ready"
        ? `<button class="btn" id="loginDevice">${T.loginDevice}</button>` : ""}
      ${inAppBrowser
        ? `<button class="btn" id="loginCopy">${T.loginCopyLink}</button>` : ""}
      ${location.hostname === "gitgit.songsong.win"
        ? `<a class="btn" href="https://gitgit.pages.dev/?auth=mirror">${T.loginMirror}</a>` : ""}
      <button class="btn danger-ghost" id="sheetLater">${T.loginLater}</button>
    </div>
    <p id="loginDeviceHint" hidden></p>`);
  $("#sheetLater")?.addEventListener("click", () => { clearPending(); closeSheet(); });
  $("#loginCopy")?.addEventListener("click", async () => {
    await copyText("https://gitgit.songsong.win/", T.loginCopied);
  });
  $("#loginDevice")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget; btn.disabled = true;
    try {
      const r = await fetchTimeout("/api/auth/device", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start" }) }, 12000);
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.device_code) {
        toast(d.error === "device_flow_disabled" ? T.loginDeviceOff : T.loginDeviceFail);
        btn.disabled = false; return;
      }
      const hint = $("#loginDeviceHint");
      if (hint) { hint.hidden = false;
        hint.textContent = T.loginDeviceHint(d.user_code) + " " + T.loginDeviceWait; }
      const deadline = Date.now() + (d.expires_in || 900) * 1000;
      let interval = Math.max(5, d.interval || 5);
      const poll = async () => {
        if (sheetEl.hidden ||
            !sheetBodyEl.querySelector(`[data-login-sheet="${loginGen}"]`)) return;
        if (Date.now() > deadline) { toast(T.loginDeviceFail); btn.disabled = false; return; }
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
          toast(pd.error === "device_flow_disabled" ? T.loginDeviceOff : T.loginDeviceFail);
          btn.disabled = false;
        } catch { setTimeout(poll, interval * 1000); }
      };
      setTimeout(poll, interval * 1000);
    } catch { toast(T.loginDeviceFail); btn.disabled = false; }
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
      openLoginSheet(it, type); /* v203 re-render even if still unknown: retry button live */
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
    e.currentTarget.disabled = true;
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
      /* v203 re-fork of an existing fork must not +1 again */
      if (!data.already_forked) {
        if (Number.isFinite(it.forks)) it.forks += 1; /* v200 */
        const canonF = itemByFull.get(it.full_name);
        if (canonF && canonF !== it && Number.isFinite(canonF.forks)) canonF.forks += 1;
        repaintFork(it.full_name);
      }
      if (sheetGen === forkSheetGen) closeSheet(); /* v190 */
      toast(data.already_forked ? T.forkAlready : T.forked);
      if (sheetGen === forkSheetGen && safeHref(data.fork_url)) window.open(safeHref(data.fork_url), "_blank", "noopener");
    } catch (err) {
      toast(err.rateLimited ? T.rateLimited
        : err.message === "own_repo" ? T.ownRepo : T.forkFail);
      if (sheetGen === forkSheetGen) closeSheet(); /* v190 */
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
/* Detail rail is hidden by CSS below 1280 (1024-1279 uses the sheet). */
const hasDetailRail = () => matchMedia("(min-width: 1280px)").matches;
let detailRailToken = 0, detailRailFull = "", railEnterTimer = 0;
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
function armRailEnter(rail) {
  /* v286: rail-enter is one-shot. Leaving it on the persistent .detail-rail
     node replayed the 440ms slide whenever #detailRail was unhidden after a
     secondary view; clear the class after the animation has finished. */
  clearTimeout(railEnterTimer);
  const node = rail.firstElementChild;
  if (!node || !node.classList.contains("rail-enter")) return;
  railEnterTimer = setTimeout(() => {
    railEnterTimer = 0; node.classList.remove("rail-enter");
  }, 470);
}
function renderDetailRail(it) {
  const rail = $("#detailRail");
  if (!rail || !it || !hasDetailRail()) return;
  /* v132 kind split: news NEVER renders project components */
  if (it.kind === "news") return renderNewsRail(it, rail);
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
    rail.innerHTML = `<div class="detail-rail${railSwap && !reducedMotion ? " rail-enter" : ""}">
      ${authorRowHTML(d, "detail-rail-head")}
      <h2 class="detail-rail-title">${esc(d.owner)} / ${esc(d.name)}</h2>
      <p class="detail-rail-hook">${esc(hookPaint(d))}</p>
      <div class="stats"><span class="stat-star">${ICONS.star}<span data-star-count="${esc(d.full_name)}">${fmt(d.stars)}</span></span>
        <span>${T.fork} <span data-fork-count="${esc(d.full_name)}">${fmt(d.forks)}</span></span>${d.language ? `<span><span class="lang-dot"></span>${esc(d.language)}</span>` : ""}
        ${d.license ? `<span>${esc(d.license)}</span>` : ""}${freshness(d) ? `<span>${esc(freshness(d))}</span>` : ""}</div>
      <div class="detail-rail-actions">
        <button class="btn primary${starState(d.full_name) === null ? " unknown" : ""}" id="drStar" data-full="${esc(d.full_name)}" aria-pressed="${starState(d.full_name) === null ? "mixed" : isStarred(d.full_name)}">${isStarred(d.full_name) ? ICONS.star : ICONS.starOutline}${T.save}</button>
        <button class="btn" id="drFork">${ICONS.fork}${T.fork}</button>
        <button class="btn" id="drShare">${ICONS.share}${T.share}</button>
        <button class="btn" id="drLater">${ICONS.bookmark}${laterLabel(d)}</button>
      </div>
      <div class="detail-rail-sec gallery-sec"><h4>${T.gallery}</h4><div class="gallery">${slides.map((x) => `
        <figure class="gallery-item${x.k === "og" ? " slide-og" : ""}">
          ${x.t === "video" ? `<video src="${esc(mediaSrc(x.u))}" muted loop playsinline preload="metadata" data-load="gallery" data-err="gallery"></video>`
            : `<img src="${esc(mediaSrc(x.u))}" alt="" loading="eager" decoding="async" data-load="gallery" data-err="gallery">`}
          <figcaption>${esc(mediaKindLabel(x))}</figcaption></figure>`).join("")}</div></div>
      <div class="detail-rail-sec"><h4>${LANG === "zh" ? "智能总结" : "Summary"}</h4><div id="drSummary" class="readme-summary">${smartSummaryHTML(d)}</div><h4 class="readme-digest-title">README ${LANG === "zh" ? "结构速览" : "at a glance"} ${readmeLabelHtml(d)}</h4><div id="drReadme" class="readme-box" aria-busy="true"><div class="rd-skel"><span></span><span></span><span></span></div></div></div>
      ${displayTopics(d, smartTagEntries(d).map((x) => x.key)).length ? `<div class="detail-rail-sec"><div class="who-tags">${displayTopics(d, smartTagEntries(d).map((x) => x.key)).slice(0, 8).map((t) => `<button class="topic topic-link" data-topic="${esc(t)}">${esc(t)}</button>`).join("")}</div></div>` : ""}
      ${installCmd(d) ? `<div class="detail-rail-sec"><h4>${T.install}</h4>
        <div class="install-row"><code>${cmdTokensHTML(installCmd(d))}</code><button class="copy-btn" id="drCopy">${T.copy}</button></div></div>` : ""}
      <div class="detail-links">
        <a class="topic topic-link" href="https://github.com/${esc(d.full_name)}" target="_blank" rel="noopener">${T.openGithub}</a>
        ${safeHref(d.homepage) ? `<a class="topic topic-link" href="${esc(safeHref(d.homepage))}" target="_blank" rel="noopener">${homepageLabel(d.homepage)}</a>` : ""}
        ${(d.deploy || []).filter((x) => safeHref(x.url)).map((x) => `<a class="topic topic-link" href="${esc(safeHref(x.url))}" target="_blank" rel="noopener">${esc(x.label)}</a>`).join("")}
      </div>
      <div class="kbd-hint"><span><kbd>↑</kbd><kbd>↓</kbd>${LANG === "zh" ? "换项目" : "project"}</span>
        <span><kbd>←</kbd><kbd>→</kbd>${LANG === "zh" ? "项目图片" : "images"}</span>
        <span><kbd>S</kbd>${T.save}</span><span><kbd>F</kbd>${T.fork}</span>
        <span><kbd>L</kbd>${T.later}</span><span><kbd>/</kbd>${T.search}</span></div>
    </div>`;
    rail.scrollTop = prevScroll; /* v179 enriched repaint must not yank scroll */
    armRailEnter(rail);
    const card = feedEl.querySelector(`.card[data-full="${CSS.escape(d.full_name)}"]`);
    wireAuthorRow(rail);
    rail.querySelector("#drStar").addEventListener("click", () => toggleStar(d, card));
    rail.querySelector("#drFork").addEventListener("click", () => openForkSheet(d));
    rail.querySelector("#drShare").addEventListener("click", () => shareRepo(d));
    rail.querySelector("#drLater").addEventListener("click", () => toggleLater(d));
    rail.querySelectorAll("[data-topic]").forEach((b) => b.addEventListener("click", () => openTopicFeed(b.dataset.topic)));
    rail.querySelectorAll(".gallery-item img").forEach((img) => img.addEventListener("click", () => window.open(img.src, "_blank", "noopener")));
    if (keepReadme) rail.querySelector("#drReadme").replaceWith(keepReadme);
    else {
      wireSummaryRows(rail.querySelector("#drSummary")); /* v261 per-row */
      if (!wirePretranslated(rail.querySelector(".detail-rail-hook"),
            shortHook(d), poolZh(d, "hook_zh")))
        wireTranslate(rail.querySelector(".detail-rail-hook"), shortHook(d), null, 0,
          { pendingPlaceholder: true });
      loadReadmeInto(rail.querySelector("#drReadme"), d);
      /* v242 summary + structured README together, full on tap */
    }
    if (prevFocusId) rail.querySelector(`#${CSS.escape(prevFocusId)}`)?.focus({ preventScroll: true });
    const cp = rail.querySelector("#drCopy");
    if (cp) cp.addEventListener("click", () => copyText(installCmd(d)));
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
  rail.innerHTML = `<div class="detail-rail news-rail${railSwap && !reducedMotion ? " rail-enter" : ""}">
    <div class="detail-rail-head news-rail-head"><span class="avatar-wrap"><span class="avatar-fallback">${esc((it.source || "?")[0].toUpperCase())}</span></span><span>${esc(it.source)}</span><span class="news-when">${it.published ? esc(relTime(it.published)) : ""}</span>${trToggleHTML()}</div>
    <h2 class="detail-rail-title" id="nrTitle">${esc(it.title)}</h2>
    <div class="detail-rail-actions news-rail-actions">
      <button class="btn primary" id="nrComment">${ICONS.comment}${T.comments}</button>
      <button class="btn" id="nrShare">${ICONS.share}${T.share}</button>
      <button class="btn" id="nrLater">${ICONS.bookmark}${laterLabel(it)}</button>
      <a class="btn" id="nrOriginal" href="${esc(safeHref(it.url))}" target="_blank" rel="noopener">${T.readOriginal}</a>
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
  armRailEnter(rail);
  wireNewsZh(rail.querySelector("#nrTitle"), it.title, false, 1);
  if (it.summary) wireNewsZh(rail.querySelector("#nrBody p"), it.summary, false, 1);
  rail.querySelector("#nrComment").addEventListener("click", () => openComments(it));
  rail.querySelector("#nrShare").addEventListener("click", () => openNewsSharePreview(it));
  rail.querySelector("#nrLater").addEventListener("click", () => toggleLater(it));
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
      if (gal && imgs.length && (imgs.length > 1 || !it.image))
        gal.innerHTML = `<p class="sheet-label gallery-label">${esc(T.newsImage)}</p><div class="gallery news-gallery">${imgs.map((src) => `<figure class="gallery-item"><img src="${esc(mediaSrc(src))}" alt="" loading="lazy" decoding="async" data-load="gallery" data-err="gallery"><figcaption>${esc(T.newsImage)}</figcaption></figure>`).join("")}</div>`;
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
    ["notifications", ICONS.bell, T.notifications], ["guide", ICONS.book, T.guide],
  ];
  nav.innerHTML = rows.map(([id, ic, label]) =>
    `<button class="desk-nav-btn" data-desk="${id}">${ic}<span>${esc(label)}</span></button>`).join("");
  nav.querySelectorAll("[data-desk]").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.desk;
    if (id === "discover") { showView("discover"); pushRoute("/discover"); renderDiscover(); }
    else if (id === "library") renderLibrary("history", null);
    else if (id === "later") renderLibrary("later", null);
    else if (id === "stars") renderLibrary("stars", null);
    else if (id === "notifications") openNotifications();
    else if (id === "guide") openGuide();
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
function chanHint() { /* v127: no arrow, no fade mask — tabs plain */ }
function fitChannels() {
  const nav = $("#channels");
  if (!nav) return;
  nav.style.width = "";
  /* v236 resting strip never half-cuts a chip: snap strip width
     to the last whole chip boundary (next partition fully
     hidden until swipe), all phone/tablet widths/locales. */
  if (innerWidth < 1024) {
    const nr = nav.getBoundingClientRect();
    let whole = 0;
    for (const c of nav.querySelectorAll(".chip")) {
      const r = c.getBoundingClientRect();
      if (r.right <= nr.right + 1) whole = r.right - nr.left;
      else break;
    }
    if (whole > 80) nav.style.width = Math.ceil(whole) + "px";
  }
  chanHint();
}
$("#channels")?.addEventListener("scroll", chanHint, { passive: true });
/* v122 fade semantics: initial position shows tabs complete, no */
for (const ev of ["touchmove", "wheel", "pointerdown"])
  $("#channels")?.addEventListener(ev, (e) => {
    if (ev === "pointerdown" && e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.dataset.userScrolled = "1";
  }, { passive: true });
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
  if (hasDetailRail() && currentView === "home") { renderDetailRail(it); /* v260 no forced rebuild */ $("#detailRail")?.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }); return; } /* v192 rail hidden off-home: sheet instead */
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
  if (/\b\d+(\.\d+)?\s*\+|\+\s*[A-Z][\w.]*\s+\d|基于[^。]{0,60}\+/.test(s)) return true;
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
/* v261 README smart summary redo (松松: 重做清晰). Was: same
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
function smartSummaryHTML(d) {
  const rows = summaryRows(d);
  if (!rows.length) return `<p class="sum-empty">${esc(T.noSummary)}</p>`;
  return rows.map(([k, v, kind]) => `<div class="sum-row"><span class="sum-label">${esc(k)}</span><span class="sum-text${kind === "code" ? " sum-code" : ""}"${kind === "code" ? " data-no-tr" : ""}>${esc(v)}</span></div>`).join("");
}
/* per-row translation: same fields, labels never translated */
function wireSummaryRows(container) {
  container?.querySelectorAll(".sum-text:not([data-no-tr])").forEach((el) =>
    wireTranslate(el, el.textContent, null, 0, { pendingHide: true }));
}
/* README label, three accurate states (松松定版): a real Chinese */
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
      return imgTag(esc(mdAttr(tag, "alt")), src, /shields\.io|badge/i.test(src), mdImgAttrs(tag)); });
  out = out.replace(/&lt;a\b(?:[^&]|&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)*?href=(?:&quot;((?:[^&]|&amp;)*?)&quot;|&#39;((?:[^&]|&amp;)*?)&#39;|([^\s&]+?)(?=[\s&]|&gt;))(?:[^&]|&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)*?&gt;([\s\S]*?)&lt;\/a&gt;/gi,
    (m, q1, q2, q3, inner) => linkHtml(htmlImgs(inner).replace(/&lt;\/?(?:strong|b|em|i|code|s|del|u|span)[^&]*?&gt;/gi, ""), q1 ?? q2 ?? q3));
  out = out.replace(/&lt;img\b(?:[^&]|&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)*?src=(?:&quot;((?:[^&]|&amp;)*?)&quot;|&#39;((?:[^&]|&amp;)*?)&#39;|([^\s&]+?)(?=[\s&]|&gt;))(?:[^&]|&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)*?&gt;/gi,
    (m, q1, q2, q3) => { const src = (q1 ?? q2 ?? q3).replace(/&amp;/g, "&"); /* v232 badge & */ const tag = m.replace(/&quot;/g, '"').replace(/&#39;/g, "'");
      return seal(imgTag(esc(mdAttr(tag, "alt")), src, /shields\.io|badge/i.test(src), mdImgAttrs(tag))); });
  out = out.replace(/\[!\[([^\]]*)\]\((<[^>]+>|(?:\\.|[^()\s]|\([^()\s]*\))+)(?:\s+(?:&quot;[^&]*&quot;|&#39;[^&]*&#39;))?\)\]\((<[^>]+>|(?:\\.|[^()\s]|\([^()\s]*\))+)\)/g,
    (m, alt, src, href) => { const u = readmeResolve(href, detail, false);
      return u ? seal(`<a href="${esc(u)}" target="_blank" rel="noopener"><img class="md-badge" src="${esc(mediaSrc(readmeResolve(String(src).replace(/&amp;/g, "&"), detail)))}" alt="${alt}" loading="lazy" data-err="remove"></a>`) : imgHtml(alt, src, true); });
  out = out.replace(/\[!\[([^\]]*)\]\[([^\]]*)\]\]\[([^\]]+)\]/g,
    (m, alt, sid, hid) => { const s = refUrl(sid || alt), h = refUrl(hid);
      return s && h ? seal(`<a href="${esc(readmeResolve(h, detail, false))}" target="_blank" rel="noopener"><img class="md-badge" src="${esc(mediaSrc(readmeResolve(s, detail)))}" alt="${alt}" loading="lazy" data-err="remove"></a>`) : m; });
  out = out.replace(/!\[([^\]]*)\]\((<[^>]+>|(?:\\.|[^()\s]|\([^()\s]*\))+)(?:\s+(?:&quot;[^&]*&quot;|&#39;[^&]*&#39;))?\)/g,
    (m, alt, src) => imgHtml(alt, src, /shields\.io|badge/i.test(src)));
  out = out.replace(/!\[([^\]]*)\]\[([^\]]*)\]/g,
    (m, alt, id) => { const s = refUrl(id || alt); return s ? imgHtml(alt, s, false) : m; });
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
  out = out.replace(/(^|[\s(])((?:https?:\/\/[^\s<]+?\.(?:mp4|webm|mov)(?:\?[^\s<]*)?))/gi,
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
      const safe=mediaSrc(readmeResolve(src,detail));
      const posterAttr=poster?' poster="'+esc(mediaSrc(readmeResolve(poster,detail)))+'"':""; // README video poster (v39 guard is carousel-only)
      if (safe) html.push(`<video class="md-video" src="${esc(safe)}"${posterAttr} controls preload="metadata" playsinline></video>`);
      continue; }
    const imgTags=[...line.matchAll(/<img\b[^>]*>/gi)].map(m=>m[0]).filter(t=>mdAttr(t,"src"));
    if (imgTags.length && line.replace(/<[^>]+>/g,"").trim()==="") {
      /* v215 multi-img line: every img renders with its own alt,
         old code kept only the first and dropped the rest */
      const badge=imgTags.every(t=>/shields\.io|badge/i.test(mdAttr(t,"src")));
      html.push(`<p class="${badge?"md-badges":""}">${imgTags.map(t=>{const src=mdAttr(t,"src"),attrs=mdImgAttrs(t);
        return `<img class="${/shields\.io|badge/i.test(src)?"md-badge":"md-img"}${attrs.cls}"${attrs.style} src="${esc(mediaSrc(readmeResolve(src,detail)))}" alt="${esc(mdAttr(t,"alt"))}" loading="lazy" data-err="remove">`;}).join("")}</p>`); i++; continue; }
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
   are placeholder-sealed so structure survives the engine. */
async function translateMarkdown(md) {
  const blocks = String(md).split(/\n{2,}/);
  let budget = 24000;
  const out = [];
  for (const block of blocks) {
    const plain = plainMdText(block);
    if (budget <= 0 || /^\s*(```|~~~)/.test(block) || !needsTranslate(plain)) {
      out.push(block); continue;
    }
    budget -= block.length;
    const sealed = [];
    const seal = (s) => { sealed.push(s); return `[[GG${sealed.length - 1}]]`; };
    const protectedBlock = block
      .replace(/`[^`\n]+`/g, seal)
      .replace(/\]\([^)]*\)/g, seal)
      .replace(/https?:\/\/[^\s)<>"']+/g, seal)
      .replace(/<[^>]+>/g, seal)
      .replace(/\|/g, seal);
    let translated = await translateText(protectedBlock, { prio: 1 });
    translated = translated.replace(/\[\[GG(\d+)\]\]/g,
      (_, i) => sealed[Number(i)] ?? _);
    out.push(translated);
  }
  return out.join("\n\n");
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
        new Promise((r) => setTimeout(() => r(null), 700))]);
      return loc || m;
    })]);
    if (!got) got = await locP || await mainP;
    if (!got) {
      for (const name of ["docs/README.md", "README.markdown"]) {
        got = await tryName(name).catch(() => null);
        if (got) break;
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
  const got = await Promise.race([fetchReadmeMd(detail).catch(() => null),
    new Promise((r) => setTimeout(() => r(null), 6000))]); /* v256 skeleton never stuck */
  if (stale()) return;
  el.removeAttribute("aria-busy"); /* v257 */
  if (!got) {
    el.innerHTML = `<p class="readme-empty">${LANG === "zh"
      ? "README 暂时没加载出来，智能总结在上面。"
      : "README could not load right now; the summary above still works."}</p>
      <button class="readme-expand" type="button" data-readme-retry>${
        LANG === "zh" ? "重试" : "Retry"}</button>`;
    el.querySelector("[data-readme-retry]")?.addEventListener("click", () => {
      readmeCache.delete(`${detail.full_name}|${detail.default_branch || "main"}|${readmePreferredLang()}`);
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
  updateReadmeLabels(detail, localized.has(name) ? "localized"
    : mismatch ? "original" : (pref === "zh" ? "original" : null));
  let sections = readmeDigestSections(md, detail);
  if (stale()) return;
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
    const originalHtml = renderMarkdown(md, detail);
    full.innerHTML = originalHtml;
    full.dataset.readmeLoaded = detail.full_name;
    if (mismatch && trSettings().auto) {
      try {
        const translatedMd = await translateMarkdown(md);
        if (stale()) return;
        const translatedHtml = renderMarkdown(translatedMd, detail);
        readmeTrState.set(full, { originalHtml, translatedHtml });
        full.dataset.readmeTr = "1";
        full.innerHTML = trShowOriginal() ? originalHtml : translatedHtml;
        updateReadmeLabels(detail, trShowOriginal() ? "original" : "translated");
      } catch { /* original stays */ }
    }
  });
}

function renderDetail(detail, keepScroll = false, replace = false) {
  const scroll = keepScroll ? sheetBodyEl.scrollTop : 0;
  const focusCap = replace ? captureFocus(sheetBodyEl) : null; /* v185 */
  openSheet(`
    <h2 class="detail-title" data-sheet-detail="${esc(detail.full_name)}">${esc(detail.name)}</h2>
    <p class="detail-hook">${esc(hookPaint(detail))}</p>
    <p class="detail-meta"><span class="detail-repo">${esc(detail.owner)} / ${esc(detail.name)}</span><span class="stat-star">${ICONS.star}<span data-star-count="${esc(detail.full_name)}">${fmt(detail.stars)}</span></span><span>${T.fork} <span data-fork-count="${esc(detail.full_name)}">${fmt(detail.forks)}</span></span>${detail.language ? `<span>${esc(detail.language)}</span>` : ""}${detail.license ? `<span>${esc(detail.license)}</span>` : ""}${trToggleHTML()}</p>
    ${authorRowHTML(detail, "author-card")}
    ${(() => { const slides = carouselSlides(detail).filter((x) => x.u); return `
    <p class="sheet-label gallery-label">${T.gallery}</p>
    <div class="gallery">${slides.map((x) => `
      <figure class="gallery-item${x.k === "og" ? " slide-og" : ""}">
        ${x.t === "video"
          ? `<video src="${esc(mediaSrc(x.u))}" muted loop playsinline preload="none" data-autoplay-video data-load="gallery" data-err="gallery"></video>`
          : `<img src="${esc(mediaSrc(x.u))}" alt="" loading="lazy" decoding="async" data-load="gallery" data-err="gallery">`}
        <figcaption>${esc(mediaKindLabel(x))}</figcaption>
      </figure>`).join("")}</div>`; })()}
    <p class="sheet-label">${LANG === "zh" ? "智能总结" : "Summary"}</p>
    <div id="detailSummary" class="readme-summary">${smartSummaryHTML(detail)}</div>
    <p class="sheet-label">README ${LANG === "zh" ? "结构速览" : "at a glance"} ${readmeLabelHtml(detail)}</p>
    <div id="detailReadme" class="readme-box" aria-busy="true"><div class="rd-skel"><span></span><span></span><span></span></div></div>
    ${displayTopics(detail, smartTagEntries(detail).map((x) => x.key)).length ? `<div class="who-tags">${displayTopics(detail, smartTagEntries(detail).map((x) => x.key)).slice(0, 8).map((t) =>
      `<button class="topic topic-link" data-topic="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : ""}
    ${installCmd(detail) ? `
      <p class="sheet-label">${T.install}</p>
      <div class="install-row install-cmd"><code data-install-cmd>${cmdTokensHTML(installCmd(detail))}</code><button class="copy-btn" id="copyInstall">${T.copy}</button></div>` : ""}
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
      </div>
      <button class="btn danger-ghost detail-not-interested" id="detailNotInterested">${ICONS.close}${T.notInterested}</button>
    </div>`, "detail", () => renderDetail(detail, true, true), { replace, keepFull: replace }); /* v183/v185 */
  /* v177: wire ONLY inside this sheet. Document-scope binding
     stacked another click listener on every persistent
     [data-topic]/gallery node (rail, discover, cards) each time a
     detail opened — topic clicks then fired openTopicFeed N times. */
  sheetBodyEl.querySelectorAll(".gallery-item img").forEach((img) => {
    img.tabIndex = 0; img.setAttribute("role", "button"); /* v185 keyboard */
    img.setAttribute("aria-label", T.gallery);
    const openImg = () => window.open(img.src, "_blank", "noopener");
    img.addEventListener("click", openImg);
    img.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openImg(); } });
  });
  const card = feedEl.querySelector(`.card[data-full="${CSS.escape(detail.full_name)}"]`);
  loadReadmeInto(sheetBodyEl.querySelector("#detailReadme"), detail);
  /* v242 summary + structured README together, full on tap */
  /* v233 detail hook translation + v234 detail opens already Chinese: pool summary_zh/hook_zh
     first frame; else P0 translate with honest pending placeholder */
  wireSummaryRows(sheetBodyEl.querySelector("#detailSummary")); /* v261 per-row */
  if (!wirePretranslated(sheetBodyEl.querySelector(".detail-hook"),
        shortHook(detail), poolZh(detail, "hook_zh")))
    wireTranslate(sheetBodyEl.querySelector(".detail-hook"), shortHook(detail), null, 0,
      { pendingPlaceholder: true });
  wireAuthorRow(sheetBodyEl);
  sheetBodyEl.querySelector("#detailStar").addEventListener("click", () => toggleStar(detail, card));
  sheetBodyEl.querySelector("#detailFork").addEventListener("click", () => openForkSheet(detail));
  sheetBodyEl.querySelector("#detailShare").addEventListener("click", () => shareRepo(detail));
  sheetBodyEl.querySelector("#detailLater").addEventListener("click", () => toggleLater(detail));
  sheetBodyEl.querySelectorAll("[data-topic]").forEach((b) =>
    b.addEventListener("click", () => openTopicFeed(b.dataset.topic)));
  sheetBodyEl.querySelector("#detailNotInterested").addEventListener("click", () => markNotInterested(detail, card));
  const copyBtn = sheetBodyEl.querySelector("#copyInstall");
  if (copyBtn) copyBtn.addEventListener("click", async () => {
    copyText(installCmd(detail));
  });
  if (keepScroll) { sheetScrollGen++; sheetBodyEl.scrollTop = scroll; } /* v180 */
  if (focusCap) restoreFocus(sheetBodyEl, focusCap); /* v185 */
}
function markNotInterested(it, card) {
  addCappedSet(notInterested, it.full_name, 500); /* v200 memory= disk cap */
  learnTaste(it, -1.5);
  closeSheet();
  toast(flushPrefs() ? T.notInterestedDone : T.storeFail);
  /* v191 one removal system: re-anchor/refill/empty-state inside */
  removeFeedCardsWhere((ci) => ci?.full_name === it.full_name);
}
function starBurst(card, x, y) {
  const el = document.createElement("div");
  el.className = "star-burst";
  el.innerHTML = ICONS.star;
  el.style.left = x + "px";
  el.style.top = y + "px";
  card.appendChild(el);
  if (!reducedMotion) {
    for (let i = 0; i < 6; i++) {
      const dot = document.createElement("span");
      dot.className = "star-particle";
      const a = (i / 6) * Math.PI * 2 + 0.4;
      dot.style.setProperty("--px", `${Math.cos(a) * 52}px`);
      dot.style.setProperty("--py", `${Math.sin(a) * 52}px`);
      el.appendChild(dot);
    }
  }
  springAnimate(el, 0, 1, "bouncy", (v) => {
    el.style.transform = `translate(-50%,-50%) scale(${0.4 + v * 0.75}) rotate(${(1 - v) * -8}deg)`;
    el.style.opacity = v < 0.7 ? 1 : 1 - (v - 0.7) / 0.3;
  });
  setTimeout(() => el.remove(), 900);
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
    pressTimer = setTimeout(() => { pressId = null;
      media.dataset.longPressedAt = String(Date.now()); /* v197 swallow release click */
      openCardMenu(it, card); }, 650);
  });
  const cancelPress = (e) => {
    if (e && pressId !== null && e.pointerId !== pressId) return;
    clearTimeout(pressTimer); pressId = null;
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
      if (starState(it.full_name) !== true)
        toggleStar(it, card, { ensure: true }).then((ok) => {
          if (ok && card.isConnected) starBurst(card, bx, by);
        });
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
    wireTranslate(card.querySelector(".hook"), shortHook(it), null, 3,
      { pendingHide: true }); /* reserve exact box, no English flash */
  if (!wirePretranslated(card.querySelector(".card-summary"),
        (() => { const c = summarySources(it).find((x) => x && textLang(String(x)) !== "zh"); return c ? cleanSummary(c).slice(0, 420) : cardSummary(it); })(),
        poolZh(it, "summary_zh") && textLang(cardSummary(it)) === "zh" ? cardSummary(it) : ""))
    wireTranslate(card.querySelector(".card-summary"), cardSummary(it), null, 3,
      { pendingHide: true });
  card.querySelector(".act-star").addEventListener("click", () => toggleStar(it, card));
  card.querySelector(".act-share").addEventListener("click", () => shareRepo(it));
  card.querySelector(".act-comment")?.addEventListener("click", () => openComments(it));
  card.querySelector(".act-fork").addEventListener("click", () => openForkSheet(it));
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
function renderChannels() {
  const nav = $("#channels");
  /* v197 discover channels get a temp active chip so the topbar always
     says where you are (was: no active chip, no indicator, no label) */
  const vis = visibleChannels(); const ids = vis.includes(channel) ? vis : [...vis, channel]; /* v231 custom partitions */
  nav.innerHTML = `<span class="chip-indicator" aria-hidden="true"></span>` +
    ids.map((id) =>
    `<button class="chip${id === channel ? " active" : ""}" data-channel="${id}" aria-pressed="${id === channel}">${esc(T.channels[id] || id)}</button>`).join("");
  /* Position synchronously first — rAF can be throttled on iOS when the */
  /* v48 safe zone: the active label + underline must rest fully */
  const activeChip = nav.querySelector(".chip.active");
  if (activeChip && !isDesktop()) {
    const lo = activeChip.offsetLeft - 6;
    const hi = activeChip.offsetLeft + activeChip.offsetWidth + 60 - nav.clientWidth;
    if (nav.scrollLeft > lo) nav.scrollLeft = Math.max(0, lo);
    else if (nav.scrollLeft < hi) nav.scrollLeft = Math.max(0, hi);
  }
  fitChannels();
  moveChipIndicator(nav, false);
  requestAnimationFrame(() => { fitChannels(); moveChipIndicator(nav, false); });
  document.fonts?.ready.then(() => moveChipIndicator(nav, false));
  if (!nav.dataset.indicatorWatch) {
    nav.dataset.indicatorWatch = "1";
    let indRaf = 0;
    nav.addEventListener("scroll", () => {
      if (indRaf) return;
      indRaf = requestAnimationFrame(() => { indRaf = 0; moveChipIndicator(nav, false); });
    }, { passive: true });
    addEventListener("resize", () => moveChipIndicator(nav, false));
    addEventListener("orientationchange", () =>
      setTimeout(() => moveChipIndicator(nav, false), 120));
  }
  requestAnimationFrame(fitChannels);
  document.fonts?.ready.then(fitChannels);
  nav.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (chip.dataset.channel === channel && feedMode === "home" && currentView === "home") return;
      channel = chip.dataset.channel;
      feedMode = "home";
      topicGen++; /* v190 channel switch is navigation: late topic must not hijack */
      bumpAuthIntent(); /* v183 */
      freshSeed();
      showView("home");
      pushRoute("/");
      nav.querySelectorAll(".chip").forEach((c) => {
        const on = c.dataset.channel === channel;
        c.classList.toggle("active", on);
        c.setAttribute("aria-pressed", String(on)); /* v183 */
      });
      moveChipIndicator(nav);
      chanHint();
      const sl = nav.scrollLeft, vw = nav.clientWidth;
      const fullyVisible = chip.offsetLeft >= sl + 6 && chip.offsetLeft + chip.offsetWidth <= sl + vw - 60;
      if (!fullyVisible) nav.scrollTo({
        left: Math.max(0, chip.offsetLeft + chip.offsetWidth + 60 - vw),
        behavior: reducedMotion ? "auto" : "smooth" });
      loadFeed(true);
    });
  });
}
/* Horizontal swipe switches 热门/关注/资讯. Direction-locked so it */
(function wireChannelSwipe() {
  /* Zones: media carousel = swipe images; info area + screen edges */
  let sx = 0, sy = 0, dx = 0, base = 0, tracking = false, horizontal = false, lastX = 0, lastT = 0, vel = 0, chanId = null; /* v189 */
  const curOffset = () => {
    const m = /translateX\(([\-\d.]+)px\)/.exec(feedEl.style.transform || "");
    return m ? parseFloat(m[1]) : 0;
  };
  feedEl.addEventListener("touchstart", (e) => {
    if (currentView !== "home" || feedMode !== "home") return;
    const x = e.touches[0].clientX, edge = x < 28 || x > innerWidth - 28;
    /* v119 zone map: carousel/tags/rail/controls ALWAYS own their */
    /* v190: carousel must not claim at touchstart — it stole ptr
       (rank 4>2) and killed pull-refresh over the cover, the largest
       card area. Carousel drag claims on horizontal direction lock
       in its own handler; vertical pull stays ptr/feed. */
    if (!edge && e.target.closest(".carousel")) return; /* v220 edge zone reachable */
    if (!edge && e.target.closest(".topic-row, .rail-actions, button, a, input")) return; /* v232 edge always channel, even over empty-state buttons */
    if (!edge && e.target.closest(".media")) return;
    if (tracking) return; /* v189 second finger */
    if (GestureArbiter.owner && GestureArbiter.owner !== "ptr") return;
    chanId = e.touches[0].identifier;
    sx = x; sy = e.touches[0].clientY; lastX = x; lastT = performance.now(); vel = 0;
    dx = 0; base = curOffset(); tracking = true; horizontal = false;
    feedEl.style.transition = "none"; /* grab mid-animation: interruptible */
  }, { passive: true });
  feedEl.addEventListener("touchmove", (e) => {
    if (!tracking) return;
    const t = [...e.touches].find((v) => v.identifier === chanId); if (!t) return; /* v189 */
    const x = t.clientX, mx = x - sx, my = t.clientY - sy;
    const now = performance.now();
    if (now > lastT) vel = (x - lastX) / (now - lastT);
    lastX = x; lastT = now;
    if (!horizontal) {
      const lock = GestureArbiter.lock(mx, my);
      if (lock === "y" && Math.abs(my) > 24 && Math.abs(my) > Math.abs(mx) * 1.5) { tracking = false; feedEl.style.transform = ""; return; } /* v215 diagonal swipe not killed early */
      if (lock === "x" && Math.abs(mx) > 16) {
        if (!GestureArbiter.steal("channel", chanId)) {
          tracking = false; return;
        }
        horizontal = true;
        sx = x; dx = 0; /* v220 lock frame dx=0, no 15px jump */
        feedEl.style.transform = `translateX(${base}px)`; return;
      } else return;
    }
    /* v232 one owner: once channel locks horizontal, native
       vertical feed scroll must not fight the transform */
    e.preventDefault();
    dx = mx;
    const idx = visibleChannels().indexOf(channel);
    /* v197 discover channels (ai/new/python...) are not in CHANNEL_IDS:
       idx=-1 made left-swipe jump to 热门 and right-swipe dead. Treat
       as edge both ways (rubber band, no jump); chip tap exits. */
    const atEdge = idx < 0 || (dx > 0 && idx <= 0) || (dx < 0 && idx >= visibleChannels().length - 1);
    feedEl.style.transform = `translateX(${base + dx * (atEdge ? 0.25 : 0.92)}px)`;
  }, { passive: false }); /* v232 preventDefault after x-lock */
  const end = (cancelled, e) => {
    if (!tracking) return;
    if (e && ![...e.changedTouches].some((v) => v.identifier === chanId)) return; /* v189 */
    tracking = false;
    GestureArbiter.release("channel", chanId); chanId = null;
    feedEl.style.transition = "transform 300ms var(--ease-smooth)";
    feedEl.style.transform = "";
    setTimeout(() => { if (!tracking) feedEl.style.transition = ""; }, 320);
    if (horizontal) window.__chanSwipedAt = performance.now(); /* v205 suppress synthetic click */
    if (cancelled || !horizontal) return;
    if (performance.now() - lastT > 80) vel = 0; /* v179 stale-velocity decay */
    if (Math.abs(dx) < 56 && Math.abs(vel) < 0.45) return; /* v232 reachable threshold, from where it came back it goes */
    const dir = Math.abs(dx) >= 56 ? (dx < 0 ? 1 : -1) : (vel < 0 ? 1 : -1);
    const vis = visibleChannels();
    const idx = vis.indexOf(channel);
    if (idx < 0) return;
    const next = vis[idx + dir];
    if (next) document.querySelector(`#channels .chip[data-channel="${next}"]`)?.click();
  };
  feedEl.addEventListener("touchend", (e) => { GestureArbiter.release("carousel", e.changedTouches[0]?.identifier); end(false, e); }, { passive: true });
  feedEl.addEventListener("touchcancel", (e) => { GestureArbiter.release("carousel", e.changedTouches[0]?.identifier); end(true, e); }, { passive: true });
})();
$("#searchBtn")?.addEventListener("click", () => openSearch()); /* v264 topbar search button */
/* v264 settings into the avatar: tapping the avatar opens the me
   menu (profile / notifications / history / settings / about);
   logged out the first row is sign-in and settings stays reachable
   for theme/language/translation without an account. */
async function openMeMenu() {
  const intent = captureAuthIntent(); /* v183 */
  await ensureAuth();
  if (!authIntentCurrent(intent)) return;
  openSheet(`
    <h2>${auth.user ? "@" + esc(auth.user.login) : T.navMe}</h2>
    <div class="menu-list">
      ${auth.user ? "" : `<button class="menu-row" id="infoLogin">${ICONS.person}<span>${T.login}</span><span class="chev" aria-hidden="true">›</span></button>`}
      <button class="menu-row" id="infoDiscover">${ICONS.compass}<span>${T.navDiscover}</span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-row" id="infoMe">${ICONS.person}<span>${T.navMe}${auth.user ? " · @" + esc(auth.user.login) : ""}</span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-row" id="infoNotif">${ICONS.bell}<span>${T.notifications}</span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-row" id="infoStars">${ICONS.star}<span>${T.myStars}</span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-row" id="infoLibrary">${ICONS.clock}<span>${T.history}</span><span class="chev" aria-hidden="true">›</span></button>
    </div>
    <div class="menu-list">
      <button class="menu-row" id="infoSettings">${ICONS.gear}<span>${T.settings}</span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-row" id="infoInstall">${ICONS.homePlus}<span>${T.addHome}</span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-row" id="infoGuide">${ICONS.book}<span>${T.guide}</span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-row" id="infoAbout">${ICONS.info}<span>${T.about}</span><span class="chev" aria-hidden="true">›</span></button>
    </div>
`);
  $("#sheetLater")?.addEventListener("click", closeSheet);
  $("#infoLogin")?.addEventListener("click", () => { closeSheet(); savePending("me"); openLoginSheet(null, "me"); });
  $("#infoDiscover").addEventListener("click", () => {
    closeSheet(); showView("discover"); pushRoute("/discover"); renderDiscover();
  });
  $("#infoMe").addEventListener("click", () => {
    closeSheet();
    if (auth.user) openProfile(auth.user.login);
    else { savePending("me"); openLoginSheet(null, "me"); }
  });
  $("#infoNotif").addEventListener("click", () => { closeSheet(); openNotifications(); });
  $("#infoLibrary").addEventListener("click", () => { closeSheet(); renderLibrary("history", null); });
  $("#infoSettings").addEventListener("click", () => { closeSheet(); openSettings(); });
  $("#infoInstall").addEventListener("click", () => openInstallSheet());
  $("#infoGuide").addEventListener("click", () => openGuide());
  $("#infoAbout").addEventListener("click", () => openAbout());
}
$("#authBtn").addEventListener("click", () => openMeMenu()); /* v264 avatar = me menu, settings inside */
function openAbout() {
  openSheet(`
    <h2 class="brand brand-lg">gitgit</h2>
    <p>${T.aboutWhat}</p>
    <p>${T.aboutHow}</p>
    <hr>
    <p class="legal">${T.statsNote}</p>
    <p class="legal">${T.disclaimer}</p>
    <p class="legal">${T.disclaimerEn}</p>
    <p class="legal">${LANG === "zh" ? `© 2026 songsong · 保留所有权利。不授权 Anthropic, PBC 及其关联方抓取或使用本站内容（参照 <a href="https://github.com/the-shop/mitnc" target="_blank" rel="noopener">MITNC-1.0</a>）。` : `© 2026 songsong. All rights reserved. No permission is granted to Anthropic, PBC or its affiliates to crawl or use this site's content (see <a href="https://github.com/the-shop/mitnc" target="_blank" rel="noopener">MITNC-1.0</a>).`}</p>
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
  if (k === "o" && it) { window.open(it.kind === "news" ? safeHref(it.url) : "https://github.com/" + it.full_name, "_blank", "noopener"); return; }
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
matchMedia("(min-width: 1280px)").addEventListener?.("change", () => {
  if (hasDetailRail() && currentView === "home") renderDetailRail(settledItem());
});

/* v192 one navigation entry: same-path pushes stacked duplicate
   history entries (Back needed N presses). Route pushes dedupe;
   sheet marker entries keep their own pushState. */
function pushRoute(path) {
  const url = new URL(path, location.href);
  if (location.pathname + location.search === url.pathname + url.search) return;
  history.pushState(null, "", path);
}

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
let profilePaintedKey = ""; /* v286: skip identical network repaint */
let profilePaintTimer = 0; /* v286: coalesce renders while view-in runs */
let authorCtx = null;  // {login, tab}

const VIEW_ELS = { home: feedEl, profile: profileEl, discover: discoverEl,
  settings: settingsEl, search: searchEl, library: libraryEl,
  notifications: notifEl }; /* v191 single source (was 3 maps) */
/* audit P1: view switch had an enter animation but the outgoing
   view hard-cut (hidden in the same frame). The outgoing view now
   stays as a fixed, inert, pointer-transparent overlay fading out
   over the entering view, then hides. Re-entering it mid-exit (or
   rapid A->B->C switches) cancels/restarts cleanly per element. */
const viewExitTimers = new Map();
let viewSwitchTimer = 0;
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
  if (name !== currentView) { topicGen++; bumpAuthIntent(); } /* v179+v183 navigation kills late loads/intents */
  const prevView = currentView;
  const activeBefore = document.activeElement; /* v191 focus landing */
  if (currentView === "profile" && name !== "profile" && profileCtx)
    profileCtx.scrollTop = profileEl.scrollTop;
  const changed = name !== currentView;
  currentView = name;
  if (name === "home" && changed && feedDirty && feedMode === "home") {
    feedDirty = false; queueMicrotask(() => loadFeed(true)); }
  document.body.dataset.view = name;
  document.body.dataset.feedMode = feedMode;
  if (changed && prevView === "home" && name !== "home") {
    clearTimeout(feedEnterTimer); feedEnterTimer = 0;
    feedEl.classList.remove("feed-enter"); /* let the outgoing fade play */
  }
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
  if (changed && ["discover","search","library","notifications","settings"].includes(name))
    VIEW_ELS[name].scrollTop = 0;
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
  if (changed) {
    /* v286: one switch window for every entry animation (view-in + mobile
       topbar are both 220ms). A new switch must clear the previous timer so
       a rapid A->B->C never strips .view-switching mid-animation. */
    clearTimeout(viewSwitchTimer); viewSwitchTimer = 0;
    if (!reducedMotion) {
      document.body.classList.add("view-switching");
      viewSwitchTimer = setTimeout(() => {
        viewSwitchTimer = 0; document.body.classList.remove("view-switching");
      }, 240);
    } else {
      document.body.classList.remove("view-switching");
    }
  }
}
function setNavLabels() { backPill.innerHTML = ICONS.back + `<span>${T.backToProfile}</span>`; }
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
async function openProfile(login, push = true, tab = "works") {
  if (!validLogin(login)) return;
  const key = login.toLowerCase();
  if (profileInflight.has(key)) return profileInflight.get(key);
  const job = openProfileOnce(login, push, tab)
    .finally(() => profileInflight.delete(key));
  profileInflight.set(key, job);
  return job;
}
async function openProfileOnce(login, push = true, tab = "works") {
  if (profileCtx && profileCtx.login.toLowerCase() === login.toLowerCase() &&
      profileCtx.data && !profileCtx.data.partial &&
      profileCtx.authEpoch === authEpoch &&
      Date.now() - (profileCtx.fetchedAt || 0) < 300000) { /* v187 5min memory TTL */
    profileCtx.tab = tab;
    renderProfile();
    showView("profile");
    profileEl.scrollTop = profileCtx.scrollTop || 0;
    if (push) pushRoute(`/@${login}`);
    return;
  }
  const pgen = ++profileGen;
  const pAuthEpoch = authEpoch, pMutationEpoch = mutationEpoch; /* v187 */
  profileCtx = { login, data: null, tab, scrollTop: 0, fetchedAt: 0, authEpoch };
  if (push) pushRoute(`/@${login}`);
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
    /* v286: paint the pool seed before showView so profile content is what
       slides/fades in; network changes coalesce after the entry finishes. */
    const seed = poolProfile(login);
    if (seed.works.length) {
      profileCtx.data = seed;
      renderProfile();
    } else {
      profileEl.innerHTML = loadingState(T.profileLoading);
      profilePaintedKey = "";
    }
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
    profilePaintedKey = "";
    $("#profileErrBack")?.addEventListener("click", () => {
      feedMode = "home"; showView("home"); pushRoute("/");
    });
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
  renderProfile(); /* v286: coalesces while #profile view-in is running */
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
  const langColor = LANG_COLORS[it.language] || "#2f81f7";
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
    .map(([lang, list]) => `<h3 class="star-group-title"><span class="lang-dot" style="--lang:${LANG_COLORS[lang] || "#8b949e"}"></span>${esc(lang === "—" ? (LANG === "zh" ? "未标注语言" : "No language") : lang)}</h3>
      <div class="work-grid">${list.map(workTile).join("")}</div>`).join("");
}
function profileViewKey(d) {
  const u = d?.user || {};
  return JSON.stringify([u.login, u.name, u.avatar, u.bio, u.followers,
    u.following, u.public_repos, u.poolOnly, d.works, d.liked, d.forks,
    d.is_self, d.is_following, d.follow_unknown, d.partial, d.sections,
    profileCtx?.tab]);
}
function renderProfile(force = false) {
  if (!profileCtx?.data) return;
  /* v286: cache/pool/network used to replace the entire page during the
     220ms view-in (network at ~160ms was the visible twitch). Any render
     requested while #profile is entering coalesces into one paint after
     the animation finishes; identical data paints are skipped. */
  if (!force && currentView === "profile" && typeof profileEl.getAnimations === "function") {
    const entry = profileEl.getAnimations().find((a) =>
      a.animationName === "view-in" && a.playState !== "finished" && a.playState !== "idle");
    if (entry) {
      if (!profilePaintTimer) {
        const run = () => {
          clearTimeout(profilePaintTimer); profilePaintTimer = 0;
          if (currentView !== "profile") return;
          const keep = profileEl.scrollTop;
          renderProfile(true);
          profileEl.scrollTop = keep;
        };
        let done = false;
        const once = () => { if (done) return; done = true; run(); };
        try { entry.finished.then(once, once); } catch { once(); }
        profilePaintTimer = setTimeout(once, 260);
      }
      return;
    }
  }
  if (profileViewKey(profileCtx.data) === profilePaintedKey && profileEl.firstElementChild) return;
  const focusCap = currentView === "profile" ? captureFocus(profileEl) : null; /* v183 */
  const { data, tab } = profileCtx;
  const hasContent = data.works.length || data.liked.length || (data.forks || []).length;
  /* rate-limit: silent degrade, never a toast (松松定版) */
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
      <span class="avatar-wrap profile-avatar-wrap"><span class="avatar-fallback">${esc((u.login||"?")[0].toUpperCase())}</span><img class="profile-avatar" src="${esc(mediaSrc(u.avatar))}" alt="" data-err="remove"></span>
      <div class="profile-counts">
        <span><b>${totalStars == null ? "—" : fmt(totalStars)}</b><small>${T.likesCount}</small></span>
        <span><b>${fmt(u.following)}</b><small>${T.followingCount}</small></span>
        <span><b>${fmt(u.followers)}</b><small>${T.followers}</small></span>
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
  <div class="profile-tabs">
    <button data-tab="works" class="${tab === "works" ? "active" : ""}" aria-pressed="${tab === "works"}">${T.works}</button>
    <button data-tab="liked" class="${tab === "liked" ? "active" : ""}" aria-pressed="${tab === "liked"}">${T.liked}</button>
    <button data-tab="forks" class="${tab === "forks" ? "active" : ""}" aria-pressed="${tab === "forks"}">${T.forksTab}</button>
  </div>
  ${(data.partial || (tabSec && !tabSec.ok)) && items.length ? `<p class="list-note quiet-note">${T.profilePartial}</p>` : sectionNote}
  ${items.length
    ? (tab === "liked" ? starredGroups(items) : `<div class="work-grid">${items.map(workTile).join("")}</div>`)
    : emptyState(tab === "works" ? ICONS.image : ICONS.starOutline,
        !data.sections ? T.profilePartial : tabSec && !tabSec.ok ? T.profileSectionFail : (tab === "works" ? T.emptyWorks : tab === "forks" ? T.emptyForks : T.emptyLiked))}`;
  profileEl.querySelectorAll(".profile-tabs button").forEach((b) => {
    b.addEventListener("click", () => { profileCtx.tab = b.dataset.tab; renderProfile(); });
  });
  requestAnimationFrame(() => placeInk(profileEl.querySelector(".profile-tabs"),
    profileEl.querySelector(".profile-tabs button.active"), "profile", "tab-ink"));
  wireWorkTiles(profileEl, items);
  profileEl.querySelectorAll(".work-tile").forEach((tile) => {
    tile.addEventListener("click", () => openAuthorFeed(u.login, items, tile.dataset.full, tab));
  });
  const fb = $("#followBtn");
  if (fb) fb.addEventListener("click", () => toggleFollow(u.login));
  $("#profileSettings")?.addEventListener("click", () => openSettings());
  $("#profileHistory")?.addEventListener("click", () => renderLibrary("history"));
  $("#profileLater")?.addEventListener("click", () => renderLibrary("later"));
  $("#profileStars")?.addEventListener("click", () => renderLibrary("stars"));
  $("#profileBack")?.addEventListener("click", () => {
    feedMode = "home"; showView("home"); pushRoute("/");
  });
  $("#profileShare")?.addEventListener("click", async () => {
    const url = `${location.origin}/@${u.login}`;
    shareOrCopy({ title: `@${u.login} — gitgit`, url });
  });
  restoreFocus(profileEl, focusCap); /* v183 */
  profilePaintedKey = profileViewKey(profileCtx.data);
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
  try {
    const res = await mutationFetch("/api/follow",
      { login, following: want });
    if (res.status === 401) { applyFollow(state);
      sessionExpired(null, "me"); return; }
    if (res.status === 429) throw Object.assign(
      new Error("rate"), { rateLimited: true });
    if (!res.ok) throw new Error("follow failed");
    $("#followBtn")?.classList.add("follow-pop");
    toast(want ? T.followed : T.unfollowed);
  } catch (e) {
    applyFollow(state); /* exact rollback incl. follower delta */
    toast(e?.rateLimited ? T.rateLimited : T.followFail);
  }
}

function openAuthorFeed(login, items, startFull, tab, push = true) {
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
async function renderDiscover(force = false) {
  if (discoverLoaded && !force && Date.now() - discoverAt < 10*60*1000) {
    /* v198 cached data, but chip active state always syncs */
    discoverEl.querySelectorAll("[data-channel]").forEach((chip) => {
      const on = chip.dataset.channel === channel;
      chip.classList.toggle("active", on);
      chip.setAttribute("aria-pressed", String(on));
    });
    return;
  }
  discoverLoaded = true; discoverAt = Date.now();
  const dgen = ++discoverGen;
  discoverEl.innerHTML = pageShell({ title: T.navDiscover, backId: "discoverBack", actions: `<button class="btn ghost" id="discoverRefresh">${T.refresh}</button>`, body: `
    <h2 class="discover-title">${LANG === "zh" ? "来源分区" : "Sources"}</h2>
    <div class="discover-channels">
      <button class="chip discover-chip active" data-source="github" aria-pressed="true">GitHub</button>
      ${["AI", "鸿蒙", "国产开源", "开发工具"].map((t) =>
        `<button class="chip discover-chip" data-gitcode="${t}" aria-pressed="false">GitCode · ${t}</button>`).join("")}
    </div>
    <div id="gitcodeList"></div>
    <h2 class="discover-title">${T.browseChannels}</h2>
    <div class="discover-channels">${DISCOVER_CHANNEL_IDS.map((id) =>
      `<button class="chip discover-chip${id === channel ? " active" : ""}" data-channel="${id}" aria-pressed="${id === channel}">${T.channels[id]}</button>`).join("")}</div>
    <h2 class="discover-title">${T.topicRank}</h2>
    <div class="discover-channels" id="topicRank"></div>
    <h2 class="discover-title">${T.langRank}</h2>
    <div class="discover-channels" id="langRank"></div>
    <h2 class="discover-title">${T.hotAuthors}</h2>
    <div id="hotAuthors">${loadingState()}</div>
    <button class="about-link" id="aboutLink">gitgit · ${T.settings}</button>` });
  $("#discoverBack")?.addEventListener("click", () => { showView("home"); pushRoute("/"); });
  $("#discoverRefresh")?.addEventListener("click", () => renderDiscover(true));
  $("#aboutLink")?.addEventListener("click", () => openSettings());
  discoverEl.querySelectorAll("[data-gitcode]").forEach((chip) => {
    chip.addEventListener("click", async () => {
      const box = $("#gitcodeList");
      box.innerHTML = loadingState();
      /* v218 r.ok + shape gate (fetchGitcode) and pagination */
      const state = { items: [], page: 0, has_more: false };
      const paint = () => {
        box.innerHTML = state.items.length
          ? gitcodeRows(state.items) + (state.has_more
            ? `<button class="btn ghost library-more" id="gitcodeDiscoverMore">${T.loadMore}</button>` : "")
          : emptyState(ICONS.search, T.searchEmpty);
        $("#gitcodeDiscoverMore")?.addEventListener("click", async (e) => {
          e.currentTarget.disabled = true;
          try {
            const more = await fetchGitcode(chip.dataset.gitcode, state.page + 1);
            state.items = state.items.concat(more.items);
            state.page = more.page; state.has_more = !!more.has_more;
            paint();
          } catch { e.currentTarget.disabled = false; toast(T.loadFail); }
        });
      };
      try {
        const data = await fetchGitcode(chip.dataset.gitcode, 1);
        state.items = data.items; state.page = data.page;
        state.has_more = !!data.has_more; paint();
      } catch { box.innerHTML = errorState(T.loadFail, "gitcodeRetry");
        $("#gitcodeRetry")?.addEventListener("click", () => chip.click()); }
    });
  });
  discoverEl.querySelectorAll(".discover-chip[data-channel]").forEach((chip) => {
    chip.addEventListener("click", () => {
      channel = chip.dataset.channel;
      feedMode = "home";
      freshSeed();
      freshSeed();
      showView("home");
      pushRoute("/");
      renderChannels();
      loadFeed(true);
    });
  });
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
        <img src="${esc(mediaSrc(it.avatar))}" alt="" loading="lazy" data-err="hide">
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
  e.style.backgroundColor = dark ? "#010409" : "#ffffff";
  e.style.colorScheme = dark ? "dark" : "light";
  syncThemeColor(); /* v171 chrome follows manual theme */
}
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
  if (themePref() === "system") applyTheme("system");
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
function openSettings() {
  renderSettings();
  showView("settings");
  pushRoute("/settings");
  settingsEl.scrollTop = 0;
}
function renderSettings() {
  const focusCap = currentView === "settings" ? captureFocus(settingsEl) : null; /* v183 */
  settingsEl.innerHTML = `
  <div class="settings-wrap page-shell">
    ${pageShell({ title: T.settings, backId: "settingsBack", wrap: false })}
    <h3 class="settings-title">${T.appearance}</h3>
    <div class="settings-card"><div class="segmented" role="group" aria-label="${T.appearance}">${[["system",T.themeSystem],["light",T.themeLight],["dark",T.themeDark]].map(([id,label])=>`<button data-theme="${id}" class="${themePref()===id?"active":""}" aria-pressed="${themePref()===id}">${label}</button>`).join("")}</div></div>
    <h3 class="settings-title">${T.uiLanguage}</h3>
    <div class="settings-card"><div class="segmented" role="group" aria-label="${T.uiLanguage}">${[["system",T.trSystem],["zh","中文"],["en","English"]].map(([id,label])=>`<button data-uilang="${id}" class="${LANG_PREF===id?"active":""}" aria-pressed="${LANG_PREF===id}">${label}</button>`).join("")}</div></div>
    <h3 class="settings-title">${T.trSettings}</h3>
    <div class="settings-card">
      <div class="settings-row settings-switch-row"><span>${T.trSettings}</span>
        <button class="switch${trSettings().auto ? " on" : ""}" id="trAutoSwitch" role="switch" aria-checked="${trSettings().auto}" aria-label="${T.trSettings}"><span class="switch-knob"></span></button></div>
      <div class="segmented lang-grid" role="group" aria-label="${T.trTarget}">
        ${[["system", T.trFollowUi], ["zh", "中文"], ["en", "English"], ["ja", "日本語"], ["ko", "한국어"], ["es", "Español"], ["fr", "Français"], ["de", "Deutsch"], ["ru", "Русский"]].map(([id, label]) =>
          `<button data-trtarget="${id}" class="${trSettings().target === id ? "active" : ""}" aria-pressed="${trSettings().target === id}">${label}</button>`).join("")}
      </div>
      <div class="segmented" role="group" aria-label="${LANG === "zh" ? "翻译服务商" : "Translation provider"}">
        ${[["auto", LANG === "zh" ? "内置自动" : "Built-in"], ["custom", LANG === "zh" ? "自定义服务商" : "Custom provider"]].map(([id, label]) =>
          `<button data-trprovider="${id}" class="${trSettings().provider === id ? "active" : ""}" aria-pressed="${trSettings().provider === id}">${label}</button>`).join("")}
      </div>
      ${trSettings().provider === "custom" ? `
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
      ${[["explore", T.recExplore], ["fresh", T.recFresh], ["personal", T.recPersonal]].map(([key, label]) => `
      <div class="settings-row"><span>${label}</span></div>
      <div class="segmented" role="group" aria-label="${label}">
        ${[[0, T.recLow], [1, T.recStd], [2, T.recHigh]].map(([v, l]) =>
          `<button data-rec="${key}:${v}" class="${recPrefs[key] === v ? "active" : ""}" aria-pressed="${recPrefs[key] === v}">${l}</button>`).join("")}
      </div>`).join("")}
      <button class="settings-row-btn" id="settingsRecReset">${T.recReset}</button>
      <p class="legal rec-note">${T.recNote}</p>
    </div>
    <h3 class="settings-title">${T.account}</h3>
    <div class="settings-card">
      ${auth.user
        ? `<div class="settings-row"><img class="settings-avatar" src="${esc(mediaSrc(auth.user.avatar))}" alt="" data-err="hide"><span>@${esc(auth.user.login)}</span></div>
           <button class="settings-row-btn row-danger" id="settingsLogout">${T.logout}</button>`
        : auth.state !== "ready"
          /* audit P1: unknown is not "未登录" — say checking, offer re-check */
          ? `<div class="settings-row" aria-busy="true"><span class="spinner"></span><span>${T.loginLoading}</span></div>
             <button class="settings-row-btn" id="settingsAuthRetry">${T.loginRetry}</button>`
          : `<div class="settings-row"><span>${T.notLoggedIn}</span></div>
             <button class="settings-row-btn row-primary" id="settingsLogin">${T.loginBtn}</button>`}
    </div>
    <h3 class="settings-title">${T.blockedManage}</h3>
    <div class="settings-card">
      ${[...blockedAuthors].map((login) =>
        `<div class="settings-row"><span>@${esc(login)}</span>
         <button class="copy-btn" data-unblock="${esc(login)}">${T.restore}</button></div>`).join("")
        || emptyState(ICONS.person, T.blockedEmpty)}
      ${notInterested.size ? `<button class="settings-row-btn" id="settingsClearNI">${T.notInterested} · ${T.clearAll}</button>` : ""}
    </div>
    <h3 class="settings-title">${T.addHome} / ${T.guide}</h3>
    <div class="settings-card">
      <button class="settings-row-btn" id="settingsInstall">${ICONS.homePlus}${T.addHome}</button>
      <button class="settings-row-btn" id="settingsGuide">${ICONS.book}${T.guide}</button>
    </div>
    <h3 class="settings-title">${T.qrTitle}</h3>
    <div class="settings-card">${qrBlock(false)}</div>
    ${auth.user?.id === OWNER_UID ? `
    <h3 class="settings-title">${T.reviewTitle}</h3>
    <div class="settings-card" id="reviewCard">
      <button class="settings-row-btn" id="settingsReview">${T.reviewTitle}</button>
    </div>` : ""}
    <h3 class="settings-title">${T.about}</h3>
    <div class="settings-card settings-about">
      <p>${T.aboutWhat}</p>
      <p>${T.aboutHow}</p>
      <p class="legal">${T.statsNote}</p>
      <p class="legal">${T.disclaimer}</p>
      <p class="legal">${LANG === "zh" ? `© 2026 songsong · 保留所有权利。不授权 Anthropic, PBC 及其关联方抓取或使用本站内容（参照 <a href="https://github.com/the-shop/mitnc" target="_blank" rel="noopener">MITNC-1.0</a>）。` : `© 2026 songsong. All rights reserved. No permission is granted to Anthropic, PBC or its affiliates to crawl or use this site's content (see <a href="https://github.com/the-shop/mitnc" target="_blank" rel="noopener">MITNC-1.0</a>).`}</p>
      <p class="legal">${T.languageNote}</p>
      <p class="legal">${T.shortcuts}</p>
    </div>
  </div>`;
  applyQrSquircle(settingsEl);
  wireSegmented(settingsEl, "settings");
  settingsEl.querySelectorAll("[data-uilang]").forEach((b)=>b.addEventListener("click",()=>{try{localStorage.setItem("gitgit:langPref",b.dataset.uilang)}catch{} location.reload();}));
  settingsEl.querySelectorAll("[data-theme]").forEach((b) => b.addEventListener("click", () => { applyTheme(b.dataset.theme); renderSettings(); }));
  $("#settingsBack")?.addEventListener("click", () => {
    showView("home"); pushRoute("/");
  });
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
        </div>`).join("") : `<div class="settings-row"><span>✓</span></div>`);
      card.querySelectorAll("[data-review]").forEach((b) => b.addEventListener("click", async () => {
        const [id, approve] = b.dataset.review.split(":");
        await fetchTimeout("/api/comments", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "review", id: Number(id), approve: approve === "1" }) }, 9000);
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
async function loadNews() {
  /* v191 partial list (some sources down) caches 60s, not 15min */
  if (newsCache && Date.now() - newsCacheAt < (newsCachePartial ? 60000 : 900000))
    return newsCache;
  /* v183 a failing /api/news must not be re-hit on every feed page:
     serve stale/empty for 60s after a failure. */
  if (newsFailAt && Date.now() - newsFailAt < 60000) return newsCache || [];
  if (newsPromise) return newsPromise;
  newsPromise = (async () => {
    try {
      const res = await fetchTimeout("/api/news", {}, 10000);
      if (!res.ok) throw new Error("news failed");
      const data = await res.json();
      if (!data || !Array.isArray(data.items)) throw new Error("news invalid");
      newsCache = data.items
        .filter((n) => n && typeof n.url === "string" && safeHref(n.url) &&
          typeof n.title === "string" && n.title.trim() &&
          typeof n.source === "string" && n.source.trim())
        .map((n) => ({
          kind: "news", full_name: "news/" + hashNum(n.url).toString(36), /* comment key is news:<hash>, see commentKey */
          owner: n.source, name: cleanNewsSummary(n.title), title: cleanNewsSummary(n.title), source: n.source,
          url: n.url, sig: n.sig || "", exp: n.exp || 0, /* v178 signed article fetch */
          article_ok: n.article_ok !== false, /* v184 consume article_ok */
          summary: cleanNewsSummary(n.summary), image: n.image, published: n.published,
          stars: 0, forks: 0, topics: [], channels: ["news"],
        }));
      newsCacheAt = Date.now();
      newsCachePartial = data.partial === true; /* v191 */
      newsFailAt = 0;
    } catch {
      newsFailAt = Date.now();
      newsCache = newsCache || [];
    }
    return newsCache;
  })();
  try { return await newsPromise; }
  finally { newsPromise = null; }
}
function newsCardHTML(it) {
  const ageH = it.published ? Math.max(0, (Date.now() - it.published) / 3600000) : null;
  const when = ageH === null ? "" : ageH < 1
    ? (LANG === "zh" ? "刚刚" : "just now")
    : ageH < 24 ? (LANG === "zh" ? `${Math.floor(ageH)} 小时前` : `${Math.floor(ageH)}h ago`)
    : new Date(it.published).toLocaleDateString(LANG === "zh" ? "zh-CN" : "en-US"); /* v171 UI locale, not OS */
  return `
  <div class="card-inner">
    <div class="media news-media${it.image ? "" : " news-noimg"}" data-act="news" role="button" tabindex="0" aria-label="${esc(T.detailLabel)}" style="--slide-img:${esc(cssMediaUrl(it.image))}">
      <div class="slide-fallback news-fallback"><span class="fb-owner">${esc(it.source)} · ${esc(T.newsTag)}</span><span class="fb-name news-fb-title">${esc(it.title)}</span></div>
      ${it.image ? `<img class="news-img" src="${esc(mediaSrc(it.image))}" alt="" loading="lazy" data-load="news" data-err="remove">` : ""}
      <span class="media-badge">${esc(T.newsTag)}</span>
    </div>
    <div class="card-info news-info">
      <div class="meta-author news-source">
        <span class="avatar-wrap"><span class="avatar-fallback">${esc((it.source || "?")[0].toUpperCase())}</span></span>
        <span>${esc(it.source)}</span><span class="news-when">${esc(when)}</span>
        ${trToggleHTML()}
      </div>
      <h2 class="repo-title news-title" data-act="news" role="button" tabindex="0">${esc(it.title)}</h2>
      <p class="card-summary news-summary">${esc(it.summary || "")}</p>
    </div>
  </div>
  <div class="rail-actions">
    <button class="rail-btn act-comment" aria-label="${T.comments}"><span class="circle"><span class="rail-icon">${ICONS.comment}</span></span><span class="label rail-count" data-comment-count="${esc(commentKey(it))}">${T.comments}</span></button>
    <button class="rail-btn act-share" aria-label="${T.share}"><span class="circle"><span class="rail-icon">${ICONS.share}</span></span><span class="label">${T.share}</span></button>
  </div>`;
}
function openNewsPost(it) {
  tuneNewsRatio(0.01);
  if (hasDetailRail() && currentView === "home") { renderDetailRail(it); /* v260 */ $("#detailRail")?.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }); return; }
  const imgLabel = T.newsImage;
  const galleryHTML = (imgs) => imgs.length ? `<p class="sheet-label gallery-label">${imgLabel}</p>
    <div class="gallery news-gallery">${imgs.map((src) => `<figure class="gallery-item">
      <img src="${esc(mediaSrc(src))}" alt="" loading="eager" decoding="async"
        data-load="gallery" data-err="gallery">
      <figcaption>${imgLabel}</figcaption></figure>`).join("")}</div>` : "";
  openSheet(`
    <h2 class="detail-title" id="newsTitle">${esc(it.title)}</h2>
    <p class="detail-meta"><span class="detail-repo">${esc(it.source)}</span><span>${esc(T.newsTag)}</span>${it.published ? `<span>${esc(relTime(it.published))}</span>` : ""}${trToggleHTML()}</p>
    <div id="newsGallery">${galleryHTML(it.image ? [it.image] : [])}</div>
    <p class="sheet-label" id="newsBodyLabel">${esc(LANG === "zh" ? "摘要" : "Summary")}</p>
    <div class="news-body" id="newsBody">
      ${it.summary ? `<p>${esc(it.summary)}</p>` : ""}
      <p class="news-loading"><span class="spinner"></span><span>${esc(T.newsLoading)}</span></p>
    </div>
    <div class="sheet-actions">
      <div class="detail-actions4 news-actions">
        <button class="btn primary" id="newsComment">${ICONS.comment}${T.comments}</button>
        <button class="btn" id="newsShare">${ICONS.share}${T.share}</button>
        <button class="btn" id="newsLater">${ICONS.bookmark}${laterLabel(it)}</button>
      </div>
      <a class="news-read-small" href="${esc(safeHref(it.url))}" target="_blank" rel="noopener">${T.readOriginal}<span aria-hidden="true">›</span></a>
    </div>`, "detail");
  /* v209 news opens half-sheet detent v210 like project detail like project detail; drag up expands full, pull down collapses/closes */
  requestAnimationFrame(() => { sheetBodyEl.scrollTop = 0; });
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
    })
    .catch(() => {
      if (sheetId !== sheetGen || !bodyEl0?.isConnected) return;
      bodyEl0.querySelector(".news-loading")?.remove();
      /* audit P1: fetch failure is stated, summary is not the body */
      bodyEl0.insertAdjacentHTML("beforeend", `<p class="list-note">${esc(T.newsNoArticle)}</p>`);
    });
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
  grad.addColorStop(0, "#161b22"); grad.addColorStop(0.55, "#0d1117"); grad.addColorStop(1, "#010409");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 1080, 1440);
  drawLogoBadge(ctx, 72, 44);
  ctx.font = "600 30px -apple-system, 'PingFang SC', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillText(copy.brand, 72, 156);
  rr(72, 196, 936, 468, 32); ctx.save(); ctx.clip();
  ctx.fillStyle = "#21262d"; ctx.fillRect(72, 196, 936, 468);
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
    ctx.font = "800 64px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText(it.source || "gitgit", 540, 448); ctx.textAlign = "left";
  }
  ctx.restore();
  rr(72, 196, 936, 468, 32);
  ctx.strokeStyle = "rgba(240,246,252,0.16)"; ctx.lineWidth = 2; ctx.stroke();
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
  ctx.font = "600 34px -apple-system, 'PingFang SC', sans-serif";
  ctx.fillText(`${copy.newsTag} · ${it.source}`, 72, 748);
  ctx.fillStyle = "#fff";
  ctx.font = "800 54px -apple-system, 'PingFang SC', sans-serif";
  let y = wrapPosterText(ctx, title, 72, 824, 936, 70, 964);
  ctx.font = "500 38px -apple-system, 'PingFang SC', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  wrapPosterText(ctx, summary, 72, Math.max(y + 24, 1000), 600, 54, 1150);
  ctx.fillStyle = "#fff"; ctx.font = "700 36px -apple-system, 'PingFang SC', sans-serif";
  ctx.fillText(copy.scanNews, 72, 1288);
  ctx.font = "600 30px -apple-system, sans-serif";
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
  const nimg = card.querySelector(".news-img");
  const setAr = () => { /* v256 one plate size, news too */
    card.querySelector(".news-media")?.style.setProperty("--stage-ar", "1.5"); };
  if (nimg?.complete) setAr(); else nimg?.addEventListener("load", setAr);
  card.querySelectorAll('[data-act="news"]').forEach((el) =>
    el.addEventListener("click", () => openNewsPost(it)));
  /* v207 whole news info (title+summary+source) opens detail,
     same contract as project cards; buttons/tr-toggle excluded */
  card.querySelector(".news-info")?.addEventListener("click", (e) => {
    if (e.target.closest("button, a, .tr-toggle")) return;
    if (performance.now() - (window.__chanSwipedAt || 0) < 350) return;
    openNewsPost(it);
  });
  card.querySelector(".act-share")?.addEventListener("click", () =>
    openNewsSharePreview(it));
  card.querySelector(".act-comment")?.addEventListener("click", () =>
    openComments(it));
  /* v235 cover title same language as card title, never raw English big type */
  wireNewsZh(card.querySelector(".news-fb-title"), it.title, true, 1);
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
    <img class="comment-avatar" src="${esc(mediaSrc(c.avatar || `https://github.com/${encodeURIComponent(c.login)}.png?size=72`))}" alt="" loading="lazy" data-err="hide">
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
async function openComments(it, opts = {}) {
  if (it.kind !== "news") learnTaste(it, 0.4);
  const intent = captureAuthIntent(); /* v183 */
  await ensureAuth().catch(() => {});
  if (!authIntentCurrent(intent) ||
      (!opts.skipCardCheck && !authIntentCardCurrent(it))) return;
  let replyTo = null;
  /* audit P1: unknown auth must not paint as logged out — no
     "登录后评论" placeholder, no login button; checking + re-check */
  const authUnknown = !auth.user && auth.state !== "ready";
  /* Douyin-style half sheet: title is just 评论 (+ count once known), */
  openSheet(`
    <h2 class="comments-title" id="commentsTitle">${T.comments}</h2>
    <div class="comment-list" id="commentList"><p class="comment-empty">…</p></div>
    <div class="comment-composer">
      <span class="comment-reply-tag" id="commentReplyTag" hidden></span>
      <input id="commentInput" maxlength="500" placeholder="${auth.user ? T.commentPlaceholder : authUnknown ? T.loginLoading : T.commentLogin}" ${auth.user ? "" : "disabled"}>
      <button class="btn primary" id="commentSend" ${auth.user ? "" : "disabled"}>${T.commentSend}</button>
    </div>
    ${auth.user ? "" : authUnknown
      ? `<div class="sheet-actions comment-login"><button class="btn github" id="commentAuthRetry" aria-busy="true">${T.loginRetry}</button></div>`
      : `<div class="sheet-actions comment-login"><button class="btn github" id="commentLoginBtn">${T.loginBtn}</button></div>`}`,
    "comments", () => openComments(it, { replace: true }), opts); /* v183 restore replaces, never re-stacks */
  $("#commentLoginBtn")?.addEventListener("click", () => { savePending("comment", it); openLoginSheet(it, "comment"); });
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
          const r = await fetchTimeout("/api/comments", { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "delete", id }) }, 9000).catch(() => null);
          if (r && r.ok) {
            heldMineSave(heldMineList().filter((h) => h.id !== id));
            load();
          } else toast(T.commentFail);
        } finally { endMutation(key); b.disabled = false; }
      }));
    qsa("[data-reply]").forEach((b) => b.addEventListener("click", () => {
      replyTo = Number(b.dataset.reply);
      const tag = $("#commentReplyTag");
      tag.hidden = false;
      tag.textContent = T.replyTo(b.dataset.replyLogin) + " ×";
      $("#commentInput")?.focus();
    }));
    qsa("[data-report-comment]").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!auth.user) { savePending("comment", it); openLoginSheet(it, "comment"); return; }
        const key = `report:${b.dataset.reportComment}`;
        if (!beginMutation(key)) return;
        b.disabled = true;
        try {
          const r = await fetchTimeout("/api/comments", { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "report", id: Number(b.dataset.reportComment) }) }, 9000).catch(() => null);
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
          const r = await fetchTimeout("/api/comments", { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "delete", id: Number(b.dataset.delComment) }) }, 9000).catch(() => null);
          if (r && r.ok) load(); else toast(T.commentFail);
        } finally { endMutation(key); b.disabled = false; }
      }));
  };
  $("#commentReplyTag")?.addEventListener("click", (e) => {
    replyTo = null; e.currentTarget.hidden = true;
  });
  const send = async () => {
    /* v192 capture THIS sheet's nodes + reply target: a slow send
       must not clear the next draft or another sheet's input. */
    const input = $("#commentInput"), tag = $("#commentReplyTag");
    const sentReplyTo = replyTo, gen = sheetGen;
    const text = input.value.trim();
    if (!text) return;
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
      const data = await res.json();
      if (res.status === 429) { /* v203 honest wait from contract */
        const s = Number.isFinite(data.retry_after) && data.retry_after > 0
          ? Math.ceil(data.retry_after) : null;
        toast(s ? T.commentRateWait(s) : T.commentRate); return;
      }
      if (res.status === 401) { sessionExpired(it, null); return; }
      if (!res.ok) throw new Error(data.error || "failed");
      if (input.value.trim() === text) input.value = "";
      if (replyTo === sentReplyTo) { replyTo = null; if (tag) tag.hidden = true; }
      if (it.kind !== "news") learnTaste(it, 1.5);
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
      if (data.incomplete_results ||
          (Number.isFinite(data.total_count) && data.total_count > (data.items || []).length))
        toast(data.incomplete_results ? T.searchIncomplete : T.searchMore); /* v200 */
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
  searchEl.innerHTML = `
  <div class="settings-wrap page-shell">
    ${pageShell({ title: T.search, backId: "searchBack", wrap: false })}
    <div class="search-box">
      <input id="searchInput" type="search" value="${esc(searchQuery)}" placeholder="${T.searchHint}"
        autocomplete="off" enterkeyhint="search">
      <button id="searchClear" class="search-clear" aria-label="${T.clearAll}"
        ${searchQuery ? "" : "hidden"}>${ICONS.close}</button>
    </div>
    <div class="segmented search-tabs" role="group">
      ${[["repos", T.searchRepos], ["users", T.searchUsers], ["topics", T.searchTopics]]
        .map(([id, label]) => `<button data-stab="${id}" class="${searchTab === id ? "active" : ""}" aria-pressed="${searchTab === id}">${label}</button>`).join("")}
    </div>
    <div id="searchResults">${emptyState(ICONS.search, T.searchHint)}</div>
  </div>`;
  wireSegmented(searchEl, "search");
  $("#searchBack").addEventListener("click", () => { showView("home"); pushRoute("/"); });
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
  let timer = null;
  $("#searchInput").addEventListener("input", (e) => {
    clearTimeout(timer);
    const q = e.target.value.trim(); searchQuery = e.target.value;
    const clr = $("#searchClear"); if (clr) clr.hidden = !e.target.value;
    /* v178: clearing must stale the in-flight request too, or the
       deleted query's results reappear under the empty input. */
    if (!q) { lastSearch = null; abortSearch(); $("#searchResults").innerHTML = emptyState(ICONS.search, T.searchHint); return; }
    abortSearch(); /* v260 stale cannot paint in debounce window */
    timer = setTimeout(() => runSearch(q), 450);
  });
  $("#searchInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) { clearTimeout(timer); runSearch(e.target.value.trim()); }
  });
}
let searchToken = 0, searchCtl = null; /* v260 true cancel */
function abortSearch(){searchToken++;searchCtl?.abort();searchCtl=null;}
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
function paintSearchResults(data, tab, q) {
  const box = $("#searchResults");
  if (!box) return;
  const searchNote = (shown) => data.incomplete
    ? `<p class="list-note">${T.searchIncomplete}</p>`
    : Number.isFinite(data.total) && data.total > shown
      ? `<p class="list-note">${T.searchMore}</p>` : "";
  if (tab === "users") {
    box.innerHTML = ((data.users || []).map((u) => `
      <button class="author-row" data-login="${esc(u.login)}">
        <img src="${esc(mediaSrc(u.avatar))}" alt="" loading="lazy" data-err="hide">
        <span class="author-main"><b>@${esc(u.login)}</b><small>${esc(u.type || "")}</small></span>
      </button>`).join("") || emptyState(ICONS.search, T.searchEmpty)) +
      searchNote((data.users || []).length);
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
    : topicChips || gcHTML ? "" : emptyState(ICONS.search,
        (data.items || []).length ? T.searchBlockedAll : T.searchEmpty)) +
    searchNote((data.items || []).length) + (allItems.length > shownN ? `<button class="btn ghost library-more" id="searchMoreLocal">${T.loadMore}</button>` : "") + gcHTML;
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
async function runSearch(q) {
  if (!q) return;
  searchCtl?.abort(); searchCtl = new AbortController(); const signal = searchCtl.signal;
  const token = ++searchToken, tab = searchTab; /* v260 */
  const box = $("#searchResults");
  if (lastSearch && lastSearch.q === q && lastSearch.tab === tab) {
    paintSearchResults(lastSearch.data, tab, q); return;
  }
  box.innerHTML = loadingState();
  try {
    await loadFeedPool().catch(() => null);
    let data;
    if (tab === "users") {
      const r = await ghSearch(`/search/users?q=${encodeURIComponent(q)}&per_page=30`, signal);
      data = { users: (r.items || []).map((u) => ({ login: u.login, avatar: u.avatar_url, type: u.type, url: u.html_url })),
        total: r.total_count, incomplete: !!r.incomplete_results };
    } else {
      const slug = q.toLowerCase().replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "");
      const ghQ = tab === "topics" && slug ? `topic:${slug}` : searchGhQuery(q);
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
      const r = await ghSearch(`/search/repositories?q=${encodeURIComponent(ghQ)}&per_page=50`, signal);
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
      /* v218 relaxed retry: drop the in: qualifier / OR the
         groups when strict relevance starves the result set */
      if (ranked.length < 5 && token === searchToken) {
        const relaxed = searchGroups(q).flat().join(" OR ");
        const r3 = await ghSearch(
          `/search/repositories?q=${encodeURIComponent(relaxed)}&per_page=50`, signal)
          .catch(() => null);
        if (r3) { eat(r3.items);
          ranked = rankSearchItems(raw.map(safeNorm).filter(Boolean), rankQ); }
      }
      /* v218 local pool (Chinese summary_zh/hook) merges in:
         pool hits the GitHub index missed still surface */
      if (feedPool) {
        const poolRanked = rankSearchItems(feedPool.items, rankQ);
        const have = new Set(ranked.map((it) => it.full_name.toLowerCase()));
        const extra = poolRanked.filter(
          (it) => !have.has(it.full_name.toLowerCase()));
        if (extra.length) ranked = rankSearchItems([...ranked, ...extra], rankQ);
      }
      const poolTopics = tab === "topics" && feedPool
        ? [...new Set(feedPool.items.flatMap((it) => it.topics || []))]
            .filter((t) => t.includes(slug || q.toLowerCase()))
            .sort((a, b) => (a === slug ? -1 : b === slug ? 1 : a.length - b.length))
            .slice(0, 12) : [];
      /* v218 GitCode as a paginated search source (repos tab) */
      let gitcode = null;
      if (tab === "repos" && q.length >= 2 && token === searchToken)
        gitcode = await fetchGitcode(q, 1, signal).catch(() => null);
      data = { items: ranked, topics: poolTopics, gitcode,
        total: r.total_count, incomplete: !!r.incomplete_results };
    }
    if (token !== searchToken) return;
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
async function renderLibrary(tab, backFn, shown = 30) {
  const focusCap = currentView === "library" ? captureFocus(libraryEl) : null; /* v183 */
  const token = ++libraryRenderToken;
  if (backFn !== undefined) libraryBackFn = backFn;
  showView("library");
  if (location.pathname !== "/library") pushRoute("/library");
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
    else { showView("home"); pushRoute("/"); }
  });
  libraryEl.querySelectorAll("[data-ltab]").forEach((b) =>
    b.addEventListener("click", () => renderLibrary(b.dataset.ltab)));
  restoreFocus(libraryEl, focusCap); /* v183 */
  /* v156 clear is wired immediately (not after async item loading),
     and laterList is reassignable — clearing watch-later used to
     throw on a const assignment. */
  $("#libraryClear")?.addEventListener("click", () => {
    if (tab === "later") laterList = []; else historyList = [];
    persistPrefs(); toast(T.cleared); renderLibrary(tab);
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
  document.querySelectorAll("#detailLater,#drLater,#nrLater,#newsLater,#menuLater").forEach((b) => {
    b.innerHTML = `${ICONS.bookmark}${laterLabel(it)}`;
    b.setAttribute("aria-pressed", String(laterList.some((x) => x.full_name === it.full_name)));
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
  toast(flushPrefs() ? msg : T.storeFail);
  repaintLater(it); /* v197 */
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
  if (it.kind === "news") return;
  openSheet(`
    <h2>${esc(it.owner)} / ${esc(it.name)}</h2>
    <div class="sheet-actions">
      <button class="btn" id="menuLater">${laterLabel(it)}</button>
      <button class="btn" id="menuPoster">${T.poster}</button>
      <button class="btn" id="menuNotInterested">${T.notInterested}</button>
      <button class="btn" id="menuBlock">${T.blockAuthor} @${esc(it.owner)}</button>
    </div>`);
  $("#sheetLater")?.addEventListener("click", closeSheet);
  $("#menuLater").addEventListener("click", () => { toggleLater(it); closeSheet(); });
  $("#menuPoster").addEventListener("click", () => makePoster(it));
  $("#menuNotInterested").addEventListener("click", () => markNotInterested(it, card));
  $("#menuBlock").addEventListener("click", () => blockAuthor(it, card));
}
/* v252 smart-card command: full command always visible (wraps,
   never truncated), copy button + long-press both copy. One
   delegated wiring for every card/rail/sheet instance. */
document.addEventListener("click", (e) => {
  const btn = e.target.closest?.("[data-copy-install]");
  if (!btn) return;
  e.stopPropagation();
  const code = btn.closest(".install-cmd")?.querySelector("[data-install-cmd]");
  if (code) copyText(code.textContent.trim());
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


/* v230 logo: software icon = blue-purple git; brand text gitgit;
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
  const { qrMatrix } = await import("/qr.js?v=286");
  const matrix = qrMatrix(url);
  const pad = Math.round(box * 0.09);
  const cell = (box - pad * 2) / matrix.length;
  const x0 = right - box, y0 = bottom - box;
  ctx.beginPath(); ctx.roundRect(x0, y0, box, box, Math.round(box * 0.14));
  ctx.fillStyle = "#fff"; ctx.fill();
  ctx.strokeStyle = "rgba(13,17,23,0.12)"; ctx.lineWidth = 2; ctx.stroke();
  const ink = "#0d1117", r = cell * 0.22;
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
  const lg = ctx.createLinearGradient(bx, by, bx + bw, by + bw);
  lg.addColorStop(0, "#0265ff"); lg.addColorStop(0.55, "#2b1ed7"); lg.addColorStop(1, "#9144ce");
  ctx.fillStyle = lg; ctx.fill(); /* v224 logo gradient badge */
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `800 ${Math.round(bw * 0.36)}px Georgia, serif`; /* v230 git badge */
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
    grad.addColorStop(0, "#161b22"); grad.addColorStop(0.55, "#0d1117"); grad.addColorStop(1, "#010409");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1080, 1440);
    drawLogoBadge(ctx, 72, 44);
    ctx.font = "600 30px -apple-system, 'PingFang SC', sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText(copy.brand, 72, 156);
    /* cover, rounded + hairline */
    rr(72, 196, 936, 468, 32); ctx.save(); ctx.clip();
    ctx.fillStyle = "#21262d"; ctx.fillRect(72, 196, 936, 468);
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
        img.src = `https://opengraph.githubassets.com/1/${it.full_name}`;
      });
      ctx.drawImage(img, 72, 196, 936, 468);
    } catch { /* typographic fallback below still reads */
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.font = "800 72px Georgia, serif"; ctx.textAlign = "center";
      ctx.fillText(it.name, 540, 448); ctx.textAlign = "left";
    }
    ctx.restore();
    rr(72, 196, 936, 468, 32);
    ctx.strokeStyle = "rgba(240,246,252,0.16)"; ctx.lineWidth = 2; ctx.stroke();
    /* repo + hook */
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = "600 34px -apple-system, 'PingFang SC', sans-serif";
    ctx.fillText(`@${it.owner}`, 72, 748);
    ctx.fillStyle = "#fff";
    let nameSize = 64;
    ctx.font = `800 ${nameSize}px -apple-system, 'PingFang SC', sans-serif`;
    while (ctx.measureText(it.name).width > 936 && nameSize > 30) {
      nameSize -= 4; ctx.font = `800 ${nameSize}px -apple-system, 'PingFang SC', sans-serif`; }
    ctx.fillText(it.name, 72, 824); /* v180 long names shrink, never overflow */
    /* v207 poster speaks the user's content language: zh summary
       first, else translate the hook, never raw English for zh */
    let hook = shortHook(it);
    if (pref === "zh" && it.summary_zh && !SPONSOR_RE.test(it.summary_zh)) hook = it.summary_zh;
    else if (textLang(hook) && textLang(hook) !== pref) {
      try { hook = await translateText(hook, { prio: 0, target: pref }); } catch { /* keep hook */ }
    }
    ctx.font = "500 40px -apple-system, 'PingFang SC', sans-serif";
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
    let cx = 72; ctx.font = "700 32px -apple-system, 'PingFang SC', sans-serif";
    for (const c of chips) {
      const w = ctx.measureText(c).width + 48;
      rr(cx, 1064, w, 60, 30); ctx.fillStyle = "rgba(255,255,255,0.09)"; ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillText(c, cx + 24, 1105); cx += w + 18;
    }
    /* footer: scan hint + QR card */
    ctx.fillStyle = "#fff"; ctx.font = "700 36px -apple-system, 'PingFang SC', sans-serif";
    ctx.fillText(copy.scanRepo, 72, 1288);
    ctx.font = "600 30px -apple-system, sans-serif";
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

function routeFromLocation() {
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
    } else openProfile(login, false);
    return true;
  }
  if (location.pathname === "/discover") { showView("discover"); renderDiscover(); return true; }
  if (location.pathname === "/settings") { renderSettings(); showView("settings"); return true; }
  if (location.pathname === "/search") { renderSearch(); showView("search"); return true; }
  if (location.pathname === "/library") { renderLibrary(new URLSearchParams(location.search).get("tab")==="later"?"later":"history"); showView("library"); return true; }
  if (location.pathname === "/notifications") { openNotifications(false); return true; }
  /* v180 Back to / must leave author/list feed state behind */
  if (feedMode !== "home") { feedMode = "home"; listBack = null; authorCtx = null;
    backPill.hidden = true; renderChannels(); showView("home"); loadFeed(true); }
  else showView("home");
  return false;
}
window.addEventListener("popstate", () => {
  /* v168: a programmatic sheet close syncing its marker entry is
     not a navigation. A user Back while a sheet is open closes one
     sheet level (re-arming the marker if levels remain) instead of
     routing the view underneath the sheet. */
  if (sheetHistSuppress) { sheetHistSuppress = false; return; }
  if (sheetOpen) {
    sheetHist = false;
    const levelsRemain = sheetStack.length > 0;
    const landedElsewhere = location.href !== sheetHistUrl;
    closeSheet();
    if (levelsRemain && sheetOpen) {
      history.pushState({ ggSheet: 1 }, "", location.href);
      sheetHist = true;
      sheetHistUrl = location.href;
    }
    /* marker consumed at the same URL: view already correct.
       Landed on a different URL (navigated under the sheet):
       route to it now that the sheet is closed. */
    if (landedElsewhere && !sheetOpen) routeFromLocation();
    return;
  }
  routeFromLocation();
});

async function resumePending(pending, execute) {
  /* Restore the exact card the user left from, then run the remembered */
  let it = itemByFull.get(pending.full_name) || pending.item;
  let card = feedEl.querySelector(`.card[data-full="${CSS.escape(pending.full_name)}"]`);
  if (!card) {
    try {
      it = { ...it, ...(await fetchRepoDetail(pending.full_name)) };
    } catch { /* fall back to the remembered snapshot */ }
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
  if (card.dataset.full) repaintStar(card.dataset.full);
  if (!execute) return;
  if (pending.type === "star") {
    /* v200 unknown echo: delta 0, never guess-increment */
    if (!auth.starred.has(it.full_name))
      await setStar(it, card, true, auth.starredUnknown ? 0 : 1);
    else toast(T.starred);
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
  if (notifInflight) return notifInflight; /* v198 single-flight */
  notifInflight = openNotificationsOnce(push).finally(() => { notifInflight = null; });
  return notifInflight;
}
async function openNotificationsOnce(push = true) {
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
  $("#notifBack")?.addEventListener("click", () => { showView("home"); pushRoute("/"); });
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
    <button class="notif-row${i.unread ? " unread" : ""}" data-id="${esc(i.id)}" data-repo="${esc(i.repo)}">
      <span class="avatar-wrap"><span class="avatar-fallback">${esc((i.repo || "?")[0].toUpperCase())}</span>${i.avatar ? `<img src="${esc(mediaSrc(i.avatar))}" alt="" loading="lazy" data-err="remove">` : ""}</span>
      <span class="notif-main"><b>${esc(i.title)}</b>
      <small>${esc(i.repo)} · ${esc(reasonLabel(i.reason))}${relTime(i.updated_at) ? " · " + esc(relTime(i.updated_at)) : ""}</small></span>
      ${i.unread ? `<span class="notif-dot" aria-label="${T.notifUnread}"></span>` : ""}
    </button>`).join("")
    : emptyState(ICONS.bell, notifHasMore ? T.notifEmptyBatch : emptyCopy));
  list.querySelectorAll(".notif-row").forEach((row) =>
    row.addEventListener("click", async () => {
      const tok = (renderNotifList._t = (renderNotifList._t || 0) + 1); /* v185 */
      const item = notifItems.find((x) => String(x.id) === row.dataset.id);
      if (item?.unread) {
        item.unread = false; row.classList.remove("unread");
        row.querySelector(".notif-dot")?.remove();
        /* v198 mark-read failure rolls back instead of resurrecting */
        fetchTimeout("/api/notifications", { method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }) }, 9000)
          .then((r) => { if (!r.ok) throw new Error("mark"); })
          .catch(() => { item.unread = true; renderNotifList(); toast(T.loadFail); });
      }
      if (item?.html_url && safeHref(item.html_url)) {
        window.open(safeHref(item.html_url), "_blank", "noopener");
        return; /* v198 subject first, repo detail is secondary */
      }
      if (row.dataset.repo && validFullName(row.dataset.repo)) {
        try {
          const repo = normalizeRepo(await ghDirect(`/repos/${row.dataset.repo}`));
          if (tok !== renderNotifList._t || currentView !== "notifications") return;
          openDetail(borrowFromPool(repo));
        } catch {
          if (tok !== renderNotifList._t) return;
          toast(T.loadFail); /* v186 key exists */ /* v185 popup-blocked window.open after await = silent */
        }
      }
    }));
}

(async function boot() {
  const pending = readPending();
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
    profilePaintedKey = "";
    showView("profile");
  } else if (pending?.type === "notifications") {
    notifEl.innerHTML = loadingState();
    showView("notifications");
  } else {
    if (pending?.type === "following") { channel = "following"; renderChannels(); }
    showView("home");
    feedP = loadFeed(true);
  }
  const bootIntent = authIntentGen;
  const userMoved = () => authIntentGen !== bootIntent &&
    !(pending?.type === "following" && sheetOpen); /* login sheet is ours */
  const authP = loadAuth();
  await authP;
  if (feedP) await feedP;
  if (profileP) await profileP.catch(() => {});
  if (currentView === "settings" && !userMoved()) renderSettings();
  /* resume dispatch through the pending-intent registry: */
  const canExecute = !!auth.user && authParam !== "error" && authParam !== "soon";
  Object.assign(PENDING_RESUME, {
    star: (p) => resumePending(p, canExecute),
    fork: (p) => resumePending(p, canExecute),
    follow: async (p) => {
      if (profileCtx?.login !== p.login) await openProfile(p.login, false);
      if (canExecute && !userMoved() && profileCtx?.data && !profileCtx.data.is_following)
        await toggleFollow(p.login);
    },
    following: async () => {
      if (auth.user) {
        if (channel !== "following") { channel = "following"; renderChannels(); await loadFeed(true); }
      } else if (!sheetOpen) routeFromLocation();
    },
    comment: async (p) => { const it = itemByFull.get(p.full_name) || p.item; if (it) openComments(it, { skipCardCheck: true }); },
    notifications: async () => {
      if (auth.user) openNotifications(false);
      else { routeFromLocation(); if (!feedEl.querySelector(".card[data-full]")) loadFeed(true); }
    },
    settings: async () => { if (currentView !== "settings") openSettings(); },
    stars: async () => { if (auth.user) renderLibrary("stars", null); },
    home: async () => { showView("home"); },
    me: async () => {
      if (auth.user) await openProfile(auth.user.login, false);
      else { routeFromLocation(); if (!feedEl.querySelector(".card[data-full]")) loadFeed(true); }
    },
  });
  if (pending && PENDING_RESUME[pending.type]) {
    /* user navigated away while auth/feed resolved: pending dies
       here instead of hijacking their new view (or a future boot) */
    clearPending();
    /* v183 deep link wins: on a non-home route only a pending whose
       destination IS that route resumes; the rest die here. */
    const routeMatchesPending = homePath ||
      (pending.type === "settings" && location.pathname === "/settings") ||
      (pending.type === "notifications" && location.pathname === "/notifications") ||
      (pending.type === "stars" && location.pathname === "/library") ||
      (pending.type === "follow" &&
        location.pathname.toLowerCase() === "/@" + String(pending.login || "").toLowerCase()) ||
      (pending.type === "me" && auth.user &&
        location.pathname.toLowerCase() === "/@" + auth.user.login.toLowerCase());
    if (!userMoved() && routeMatchesPending)
      await PENDING_RESUME[pending.type](pending);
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
  if (!repoParam && !newsParam && !pending && homePath) { maybeShowGuide(); maybeShowFirstLoginGuide(); }
  if (authParam === "ok" && !pending && auth.user) toast(T.authOk); /* v199 URL alone is not proof */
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

/* continuous curvature fallback ---------- */
(function squircleFallback() {
  const forced = new URLSearchParams(location.search).has("squircle-fallback");
  if (!forced && CSS.supports("corner-shape: squircle")) return;
  document.body.classList.add("squircle-fallback");
  /* v218 selector single-source: mirrors the CSS
     @supports (corner-shape: squircle) list in styles.css —
     drift meant some surfaces got clip without radius (or
     radius without clip) in fallback browsers */
  const SEL = ".card .media,.news-media,.skeleton .sk-media,.skeleton .sk," +
    ".work-tile,.work-og,.author-row,.settings-card,.settings-row-btn," +
    ".segmented,.segmented button,.btn,.follow-btn,.search-box input," +
    ".sheet-cover,.sheet-media,.install-row,.copy-btn,.profile-partial," +
    "#sheet,.sk-retry,.poster-img,.poster-skeleton,.gallery-item," +
    ".guide-ic,.guide-terms,.mirror-link";
  const seen = new WeakSet();
  const corner = (cx, cy, r, a0) => {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const a = a0 + (i / 8) * Math.PI / 2;
      const c = Math.cos(a), s = Math.sin(a), e = 0.5; // 2/n, n=4
      pts.push([cx + r * Math.sign(c) * Math.abs(c) ** e,
                cy + r * Math.sign(s) * Math.abs(s) ** e]);
    }
    return pts;
  };
  const apply = (el) => {
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) { el.style.clipPath = ""; return; } /* v218 no stale clip */
    const cs = getComputedStyle(el);
    const rad = (v) => Math.min(parseFloat(v) || 0, w / 2, h / 2);
    const tl = rad(cs.borderTopLeftRadius), tr = rad(cs.borderTopRightRadius);
    const br = rad(cs.borderBottomRightRadius), bl = rad(cs.borderBottomLeftRadius);
    /* v218 all-zero radius (breakpoint/theme change) must CLEAR
       a previously applied clip, not leave a squircle silhouette
       on a now-square element */
    if (!tl && !tr && !br && !bl) { el.style.clipPath = ""; return; }
    const pts = [
      ...corner(tl, tl, tl, Math.PI), ...corner(w - tr, tr, tr, -Math.PI / 2),
      ...corner(w - br, h - br, br, 0), ...corner(bl, h - bl, bl, Math.PI / 2),
    ];
    el.style.clipPath = "polygon(" +
      pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(",") + ")";
  };
  const ro = new ResizeObserver((es) => es.forEach((e) => apply(e.target)));
  /* v179: apply only to NEW elements (RO handles resizes), and
     unobserve removed subtrees — RO strong-refs observed nodes, so
     pruned feed cards (with media) were pinned forever and every
     DOM batch re-measured hundreds of already-seen elements. */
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
window.__gitgitBooted = true; /* v270 boot watchdog handshake */

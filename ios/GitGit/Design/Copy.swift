import Foundation

enum Copy {
    static var zh: Bool {
        if let forced = UserDefaults.standard.string(forKey: "gg.lang") {
            if forced == "zh" { return true }
            if forced == "en" { return false }
        }
        return Locale.preferredLanguages.first?.hasPrefix("zh") ?? true
    }

    static func t(_ zh: String, _ en: String) -> String { Self.zh ? zh : en }

    static var brand: String { "gitgit" }
    static var star: String { t("星标", "Star") }
    static var starred: String { t("已星标", "Starred") }
    static var fork: String { t("复刻", "Fork") }
    static var follow: String { t("关注", "Follow") }
    static var following: String { t("已关注", "Following") }
    static var comment: String { t("评论", "Comment") }
    static var share: String { t("分享", "Share") }
    static var search: String { t("搜索", "Search") }
    static var feed: String { t("刷", "Feed") }
    static var notices: String { t("通知", "Inbox") }
    static var me: String { t("我的", "Me") }
    static var later: String { t("稍后看", "Watch later") }
    static var history: String { t("历史", "History") }
    static var report: String { t("举报", "Report") }
    static var block: String { t("拉黑", "Block") }
    static var blocked: String { t("已拉黑", "Blocked") }
    static var login: String { t("用 GitHub 登录", "Sign in with GitHub") }
    static var logout: String { t("退出登录", "Sign out") }
    static var unofficial: String {
        t("gitgit 是独立项目，与 GitHub, Inc. 及 Git 项目无隶属或背书关系。",
          "gitgit is an independent project, not affiliated with or endorsed by GitHub, Inc. or the Git project.")
    }
    static var retry: String { t("再试一次", "Try again") }
    static var emptyFeed: String { t("这一栏暂时没有项目，换个频道试试。", "Nothing in this channel yet. Try another one.") }
    static var searchHint: String { t("搜仓库、用户、话题", "Search repos, users, topics") }
    static var searchEmpty: String { t("没搜到，换个关键词试试", "Nothing found — try another keyword") }
    static var approve: String { t("批准", "Approve") }
    static var requestChanges: String { t("请求修改", "Request changes") }
    static var commentReview: String { t("评论评审", "Comment") }
    static var issues: String { t("Issue", "Issues") }
    static var pulls: String { t("拉取请求", "Pull requests") }
    static var settings: String { t("设置", "Settings") }
    static var about: String { t("关于 gitgit", "About gitgit") }
    static var appearance: String { t("外观", "Appearance") }
    static var watchLaterDone: String { t("已放进稍后看", "Saved for later") }
}

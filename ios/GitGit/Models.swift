import Foundation

struct FeedDocument: Codable, Equatable {
    var schemaVersion: Int?
    var generatedAt: String?
    var count: Int?
    var items: [FeedItem]
    var sample: Bool?

    enum CodingKeys: String, CodingKey {
        case schemaVersion = "schema_version"
        case generatedAt = "generated_at"
        case count, items, sample
    }
}

struct FeedMedia: Codable, Equatable, Hashable {
    var t: String?
    var u: String
    var k: String?
    var w: Int?
    var h: Int?
}

struct FeedItem: Codable, Equatable, Identifiable, Hashable {
    var id: String { fullName }
    var fullName: String
    var name: String?
    var owner: String?
    var avatar: String?
    var description: String?
    var stars: Int?
    var forks: Int?
    var language: String?
    var topics: [String]?
    var license: String?
    var createdAt: String?
    var pushedAt: String?
    var defaultBranch: String?
    var homepage: String?
    var channels: [String]?
    var hook: String?
    var hookZh: String?
    var summary: String?
    var summaryZh: String?
    var install: String?
    var media: String?
    var mediaList: [FeedMedia]?

    enum CodingKeys: String, CodingKey {
        case fullName = "full_name"
        case name, owner, avatar, description, stars, forks, language, topics, license
        case createdAt = "created_at"
        case pushedAt = "pushed_at"
        case defaultBranch = "default_branch"
        case homepage, channels, hook, summary, install, media
        case hookZh = "hook_zh"
        case summaryZh = "summary_zh"
        case mediaList = "media_list"
    }

    var ownerLogin: String {
        if let owner, !owner.isEmpty { return owner }
        return fullName.split(separator: "/").first.map(String.init) ?? ""
    }

    var repoName: String {
        if let name, !name.isEmpty { return name }
        return fullName.split(separator: "/").last.map(String.init) ?? fullName
    }

    func displayHook(chinese: Bool) -> String {
        if chinese, let hookZh, !hookZh.isEmpty { return hookZh }
        if let hook, !hook.isEmpty { return hook }
        return description ?? fullName
    }

    func displaySummary(chinese: Bool) -> String {
        if chinese, let summaryZh, !summaryZh.isEmpty { return summaryZh }
        if let summary, !summary.isEmpty { return summary }
        return description ?? ""
    }
}

struct GitHubUser: Codable, Equatable, Identifiable {
    var id: Int
    var login: String
    var avatarUrl: String?
    var name: String?
    var bio: String?
    var followers: Int?
    var following: Int?
    var publicRepos: Int?

    enum CodingKeys: String, CodingKey {
        case id, login, name, bio, followers, following
        case avatarUrl = "avatar_url"
        case publicRepos = "public_repos"
    }
}

struct GitHubRepo: Codable, Equatable, Identifiable {
    var id: Int
    var fullName: String
    var name: String
    var description: String?
    var stargazersCount: Int?
    var forksCount: Int?
    var language: String?
    var pushedAt: String?
    var owner: Owner?

    struct Owner: Codable, Equatable {
        var login: String
        var avatarUrl: String?
        enum CodingKeys: String, CodingKey {
            case login
            case avatarUrl = "avatar_url"
        }
    }

    enum CodingKeys: String, CodingKey {
        case id, name, description, language, owner
        case fullName = "full_name"
        case stargazersCount = "stargazers_count"
        case forksCount = "forks_count"
        case pushedAt = "pushed_at"
    }

    func asFeedItem() -> FeedItem {
        FeedItem(
            fullName: fullName,
            name: name,
            owner: owner?.login,
            avatar: owner?.avatarUrl,
            description: description,
            stars: stargazersCount,
            forks: forksCount,
            language: language,
            topics: nil,
            license: nil,
            createdAt: nil,
            pushedAt: pushedAt,
            defaultBranch: "main",
            homepage: nil,
            channels: nil,
            hook: description,
            hookZh: nil,
            summary: description,
            summaryZh: nil,
            install: nil,
            media: nil,
            mediaList: nil
        )
    }
}

struct SearchRepos: Codable {
    var totalCount: Int?
    var items: [GitHubRepo]
    enum CodingKeys: String, CodingKey {
        case items
        case totalCount = "total_count"
    }
}

struct SearchUsers: Codable {
    var items: [SearchUser]
}

struct SearchUser: Codable, Identifiable, Equatable {
    var id: Int
    var login: String
    var avatarUrl: String?
    enum CodingKeys: String, CodingKey {
        case id, login
        case avatarUrl = "avatar_url"
    }
}

struct DeviceStart: Codable, Equatable {
    var deviceCode: String
    var userCode: String
    var verificationUri: String
    var expiresIn: Int?
    var interval: Int?

    enum CodingKeys: String, CodingKey {
        case deviceCode = "device_code"
        case userCode = "user_code"
        case verificationUri = "verification_uri"
        case expiresIn = "expires_in"
        case interval
    }
}

struct DevicePoll: Codable, Equatable {
    var pending: Bool?
    var interval: Int?
    var ok: Bool?
    var error: String?
    var accessToken: String?
    var user: DeviceUser?

    enum CodingKeys: String, CodingKey {
        case pending, interval, ok, error, user
        case accessToken = "access_token"
    }
}

struct DeviceUser: Codable, Equatable {
    var id: Int
    var login: String
    var avatar: String?
}

struct SessionUser: Codable, Equatable {
    var id: Int
    var login: String
    var avatar: String?
}

struct MeResponse: Codable {
    var configured: Bool?
    var user: SessionUser?
}

struct CommentThread: Codable {
    var repo: String?
    var count: Int?
    var comments: [CommentItem]
}

struct CommentItem: Codable, Identifiable, Equatable {
    var id: Int
    var parentId: Int?
    var uid: Int?
    var login: String
    var avatar: String?
    var body: String
    var createdAt: Int?
    var replies: [CommentItem]?

    enum CodingKeys: String, CodingKey {
        case id, uid, login, avatar, body, replies
        case parentId = "parent_id"
        case createdAt = "created_at"
    }
}

struct TranslateResponse: Codable {
    var text: String
}

struct NotificationItem: Codable, Identifiable, Equatable {
    var id: String
    var unread: Bool?
    var reason: String?
    var updatedAt: String?
    var title: String
    var repo: String
    var htmlUrl: String?

    enum CodingKeys: String, CodingKey {
        case id, unread, reason, title, repo
        case updatedAt = "updated_at"
        case htmlUrl = "html_url"
    }
}

enum Channel: String, CaseIterable, Identifiable {
    case recommend, today, new, ai, tools, following, news
    var id: String { rawValue }
    var title: String {
        switch self {
        case .recommend: return "热门"
        case .today: return "今日"
        case .new: return "新项目"
        case .ai: return "AI"
        case .tools: return "工具"
        case .following: return "关注"
        case .news: return "资讯"
        }
    }
}

struct NewsDocument: Codable, Equatable {
    var items: [NewsItem]
    var partial: Bool?
    var sample: Bool?
}

struct NewsItem: Codable, Equatable, Identifiable, Hashable {
    var id: String { url }
    var title: String
    var url: String
    var summary: String?
    var image: String?
    var source: String
    var published: Double?
    var sig: String?
    var exp: Int?
    var articleOk: Bool?

    enum CodingKeys: String, CodingKey {
        case title, url, summary, image, source, published, sig, exp
        case articleOk = "article_ok"
    }
}

struct NewsArticle: Codable {
    var paragraphs: [String]?
    var image: String?
    var articleOk: Bool?
    enum CodingKeys: String, CodingKey {
        case paragraphs, image
        case articleOk = "article_ok"
    }
}

struct RepoContent: Codable, Identifiable, Hashable {
    var name: String
    var path: String
    var type: String
    var size: Int?
    var downloadUrl: String?
    var id: String { path }
    enum CodingKeys: String, CodingKey {
        case name, path, type, size
        case downloadUrl = "download_url"
    }
}

struct RepoBranch: Codable, Identifiable, Hashable {
    var name: String
    var id: String { name }
}

struct RepoRelease: Codable, Identifiable, Hashable {
    var id: Int
    var tagName: String
    var name: String?
    var body: String?
    var publishedAt: String?
    enum CodingKeys: String, CodingKey {
        case id, name, body
        case tagName = "tag_name"
        case publishedAt = "published_at"
    }
}

struct IssueItem: Codable, Identifiable, Hashable {
    var id: Int
    var number: Int
    var title: String
    var body: String?
    var state: String
    var user: IssueUser?
    var comments: Int?
    var pullRequest: PullMarker?
    var htmlUrl: String?
    enum CodingKeys: String, CodingKey {
        case id, number, title, body, state, user, comments
        case pullRequest = "pull_request"
        case htmlUrl = "html_url"
    }
    var isPull: Bool { pullRequest != nil }
}

struct IssueUser: Codable, Hashable {
    var login: String
    var avatarUrl: String?
    enum CodingKeys: String, CodingKey {
        case login
        case avatarUrl = "avatar_url"
    }
}

struct PullMarker: Codable, Hashable {
    var url: String?
}

struct IssueComment: Codable, Identifiable, Hashable {
    var id: Int
    var body: String
    var user: IssueUser?
    var createdAt: String?
    enum CodingKeys: String, CodingKey {
        case id, body, user
        case createdAt = "created_at"
    }
}

enum AppTab: String, Hashable {
    case feed, search, me
}

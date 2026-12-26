import Foundation

struct FeedPool: Codable {
    var generated_at: String?
    var items: [RepoItem]
}

struct MediaRef: Codable, Hashable {
    var t: String?
    var u: String
    var k: String?
}

struct RepoItem: Codable, Identifiable, Hashable {
    var githubId: Int?
    var full_name: String
    var name: String?
    var owner: String?
    var avatar: String?
    var description: String?
    var stars: Int?
    var forks: Int?
    var language: String?
    var topics: [String]?
    var license: String?
    var created_at: String?
    var pushed_at: String?
    var default_branch: String?
    var homepage: String?
    var channels: [String]?
    var hook: String?
    var hook_zh: String?
    var summary: String?
    var summary_zh: String?
    var install: String?
    var media_list: [MediaRef]?
    var score: Double?

    var id: String { full_name.lowercased() }
    var ident: String { id }

    enum CodingKeys: String, CodingKey {
        case githubId = "id"
        case full_name, name, owner, avatar, description, stars, forks, language
        case topics, license, created_at, pushed_at, default_branch, homepage
        case channels, hook, hook_zh, summary, summary_zh, install, media_list, score
    }

    init(
        githubId: Int? = nil, full_name: String, name: String? = nil, owner: String? = nil,
        avatar: String? = nil, description: String? = nil, stars: Int? = nil, forks: Int? = nil,
        language: String? = nil, topics: [String]? = nil, license: String? = nil,
        created_at: String? = nil, pushed_at: String? = nil, default_branch: String? = nil,
        homepage: String? = nil, channels: [String]? = nil, hook: String? = nil,
        hook_zh: String? = nil, summary: String? = nil, summary_zh: String? = nil,
        install: String? = nil, media_list: [MediaRef]? = nil, score: Double? = nil
    ) {
        self.githubId = githubId
        self.full_name = full_name
        self.name = name
        self.owner = owner
        self.avatar = avatar
        self.description = description
        self.stars = stars
        self.forks = forks
        self.language = language
        self.topics = topics
        self.license = license
        self.created_at = created_at
        self.pushed_at = pushed_at
        self.default_branch = default_branch
        self.homepage = homepage
        self.channels = channels
        self.hook = hook
        self.hook_zh = hook_zh
        self.summary = summary
        self.summary_zh = summary_zh
        self.install = install
        self.media_list = media_list
        self.score = score
    }
    init(repo: GHRepo) {
        self.init(
            githubId: repo.id, full_name: repo.full_name, name: repo.name,
            owner: repo.owner?.login, avatar: repo.owner?.avatar_url,
            description: repo.description, stars: repo.stargazers_count,
            forks: repo.forks_count, language: repo.language,
            default_branch: repo.default_branch, homepage: repo.homepage
        )
    }

    var ownerLogin: String { owner ?? full_name.split(separator: "/").first.map(String.init) ?? "" }
    var repoName: String { name ?? full_name.split(separator: "/").last.map(String.init) ?? full_name }

    var displayHook: String {
        if Copy.zh, let hook_zh, !hook_zh.isEmpty { return hook_zh }
        if let hook, !hook.isEmpty { return hook }
        return description ?? ""
    }

    var displaySummary: String {
        if Copy.zh, let summary_zh, !summary_zh.isEmpty { return summary_zh }
        return summary ?? description ?? ""
    }

    func mediaURLs() -> [URL] {
        let branch = (default_branch?.isEmpty == false) ? default_branch! : "main"
        let prefix = "https://raw.githubusercontent.com/\(full_name)/\(branch)/"
        var urls: [URL] = []
        for media in media_list ?? [] {
            var raw = media.u
            if raw.hasPrefix("@") { raw = prefix + String(raw.dropFirst()) }
            if let url = URL(string: raw) { urls.append(url) }
        }
        if urls.isEmpty, let og = URL(string: "https://opengraph.githubassets.com/1/\(full_name)") {
            urls.append(og)
        }
        return urls
    }
}

struct GHUser: Codable, Identifiable, Hashable {
    var id: Int
    var login: String
    var avatar_url: String?
    var name: String?
    var bio: String?
    var followers: Int?
    var following: Int?
    var public_repos: Int?
    var html_url: String?
}

struct GHRepo: Codable, Identifiable, Hashable {
    var id: Int
    var full_name: String
    var name: String?
    var description: String?
    var stargazers_count: Int?
    var forks_count: Int?
    var language: String?
    var owner: GHUser?
    var html_url: String?
    var default_branch: String?
    var homepage: String?
}

struct SearchRepos: Codable { var items: [GHRepo] }
struct SearchUsers: Codable { var items: [GHUser] }

struct GHIssue: Codable, Identifiable, Hashable {
    var id: Int
    var number: Int
    var title: String
    var body: String?
    var state: String
    var user: GHUser?
    var comments: Int?
    var pull_request: PullMarker?
    var created_at: String?
    var html_url: String?
    var isPull: Bool { pull_request != nil }
}

struct PullMarker: Codable, Hashable { var url: String? }

struct GHPull: Codable, Identifiable, Hashable {
    var id: Int
    var number: Int
    var title: String
    var body: String?
    var state: String
    var user: GHUser?
    var created_at: String?
    var html_url: String?
    var additions: Int?
    var deletions: Int?
    var changed_files: Int?
    var head: PullRef?
    var base: PullRef?
}

struct PullRef: Codable, Hashable {
    var ref: String?
    var sha: String?
}

struct GHFile: Codable, Identifiable, Hashable {
    var filename: String
    var status: String?
    var additions: Int?
    var deletions: Int?
    var patch: String?
    var id: String { filename }
}

struct GHComment: Codable, Identifiable, Hashable {
    var id: Int
    var body: String?
    var user: GHUser?
    var created_at: String?
}

struct GHNotification: Codable, Identifiable, Hashable {
    var id: String
    var unread: Bool
    var reason: String?
    var updated_at: String?
    var subject: NoticeSubject
    var repository: NoticeRepo
}

struct NoticeSubject: Codable, Hashable {
    var title: String
    var type: String
    var url: String?
}

struct NoticeRepo: Codable, Hashable {
    var full_name: String
}

struct SiteComment: Codable, Identifiable, Hashable {
    var id: Int
    var parent_id: Int?
    var uid: Int?
    var login: String
    var avatar: String?
    var body: String
    var created_at: Int?
    var replies: [SiteComment]?
}

struct SiteCommentList: Codable {
    var repo: String?
    var count: Int?
    var comments: [SiteComment]
}

struct DeviceStart: Codable {
    var device_code: String
    var user_code: String
    var verification_uri: String
    var expires_in: Int?
    var interval: Int?
}

struct IOSAuthPoll: Codable {
    var pending: Bool?
    var interval: Int?
    var ok: Bool?
    var access_token: String?
    var user: IOSAuthUser?
    var error: String?
}

struct IOSAuthUser: Codable {
    var id: Int
    var login: String
    var avatar: String?
}

enum FeedChannel: String, CaseIterable, Identifiable {
    case recommend, today, new, ai, selfhosted, tools, fun
    case python, typescript, rust, go, following
    var id: String { rawValue }
    var title: String {
        switch self {
        case .recommend: return Copy.t("推荐", "For You")
        case .today: return Copy.t("今日", "Today")
        case .new: return Copy.t("新项目", "New")
        case .ai: return "AI"
        case .selfhosted: return Copy.t("自托管", "Self-hosted")
        case .tools: return Copy.t("工具", "Tools")
        case .fun: return Copy.t("好玩", "Fun")
        case .python: return "Python"
        case .typescript: return "TypeScript"
        case .rust: return "Rust"
        case .go: return "Go"
        case .following: return Copy.t("关注", "Following")
        }
    }
}

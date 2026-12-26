import Foundation

/// 一个仓库。
///
/// 服务端会用两种形状返回同一个东西：
/// - feed.json / /api/fresh 的归一化形状：owner 是字符串，字段叫 stars / forks / url；
/// - /api/gh 透传的 GitHub 原始形状：owner 是对象，字段叫 stargazers_count /
///   forks_count / html_url，license 也是对象。
///
/// 两种都解码到这一个类型，列表和详情不用关心数据从哪条路来。
struct Repo: Codable, Sendable, Hashable, Identifiable {
    let fullName: String
    let name: String
    let owner: String
    let avatarURL: URL?
    let descriptionText: String?
    let stars: Int
    let forks: Int
    let language: String?
    var topics: [String]
    let license: String?
    let createdAt: String?
    let pushedAt: String?
    let defaultBranch: String?
    let webURL: URL?
    let homepage: URL?
    let channels: [String]
    let hook: String?
    let summary: String?
    let score: Double?
    let githubID: Int?

    var id: String { fullName }

    /// feed 池里没有 url 字段，回退到 github.com 的仓库地址。
    var githubURL: URL {
        webURL ?? URL(string: "https://github.com/\(fullName)")!
    }

    /// 卡片描述：优先 GitHub description，其次 feed 的 hook / summary。
    var cardSummary: String? {
        for value in [descriptionText, hook, summary] {
            if let text = value?.trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty {
                return text
            }
        }
        return nil
    }

    /// "2026-12-25T14:21:24Z" -> "2026-12-25"
    static func dayString(_ timestamp: String?) -> String? {
        guard let timestamp, timestamp.count >= 10 else { return timestamp }
        return String(timestamp.prefix(10))
    }

    private enum CodingKeys: String, CodingKey {
        case fullName = "full_name"
        case name
        case owner
        case avatar
        case description
        case stars
        case forks
        case language
        case topics
        case license
        case createdAt = "created_at"
        case pushedAt = "pushed_at"
        case defaultBranch = "default_branch"
        case url
        case htmlURL = "html_url"
        case homepage
        case channels
        case hook
        case summary
        case score
        case id
        case stargazersCount = "stargazers_count"
        case forksCount = "forks_count"
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)

        let fullName = try container.decode(String.self, forKey: .fullName)
        guard !fullName.isEmpty else {
            throw DecodingError.dataCorruptedError(
                forKey: .fullName,
                in: container,
                debugDescription: "repo.full_name is empty"
            )
        }
        self.fullName = fullName

        let parts = fullName.split(separator: "/", maxSplits: 1).map(String.init)
        let ownerValue = try? container.decode(OwnerValue.self, forKey: .owner)
        self.owner = ownerValue?.login ?? parts.first ?? ""
        self.name = (try? container.decode(String.self, forKey: .name)) ?? parts.last ?? fullName

        let avatarString = try? container.decode(String.self, forKey: .avatar)
        self.avatarURL = (avatarString ?? ownerValue?.avatarURL).flatMap(URL.init(string:))

        self.descriptionText = try? container.decode(String.self, forKey: .description)
        self.stars = (try? container.decode(Int.self, forKey: .stars))
            ?? (try? container.decode(Int.self, forKey: .stargazersCount))
            ?? 0
        self.forks = (try? container.decode(Int.self, forKey: .forks))
            ?? (try? container.decode(Int.self, forKey: .forksCount))
            ?? 0
        self.language = try? container.decode(String.self, forKey: .language)
        self.topics = (try? container.decode([String].self, forKey: .topics)) ?? []
        self.license = (try? container.decode(LicenseValue.self, forKey: .license))?.text

        self.createdAt = try? container.decode(String.self, forKey: .createdAt)
        self.pushedAt = try? container.decode(String.self, forKey: .pushedAt)
        self.defaultBranch = try? container.decode(String.self, forKey: .defaultBranch)

        let htmlString = try? container.decode(String.self, forKey: .htmlURL)
        let urlString = try? container.decode(String.self, forKey: .url)
        if let htmlString, !htmlString.isEmpty {
            self.webURL = URL(string: htmlString)
        } else if let urlString, !urlString.isEmpty {
            self.webURL = URL(string: urlString)
        } else {
            self.webURL = nil
        }

        if let rawHomepage = try? container.decode(String.self, forKey: .homepage),
           let parsed = URL(string: rawHomepage),
           let scheme = parsed.scheme?.lowercased(),
           scheme == "http" || scheme == "https" {
            self.homepage = parsed
        } else {
            self.homepage = nil
        }

        self.channels = (try? container.decode([String].self, forKey: .channels)) ?? []
        self.hook = try? container.decode(String.self, forKey: .hook)
        self.summary = try? container.decode(String.self, forKey: .summary)
        self.score = try? container.decode(Double.self, forKey: .score)
        self.githubID = try? container.decode(Int.self, forKey: .id)
    }

    /// 缓存只写公开归一化字段（供 Feed v1 公开快照缓存使用），不携带任何凭据。
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(fullName, forKey: .fullName)
        try container.encode(name, forKey: .name)
        try container.encode(owner, forKey: .owner)
        try container.encodeIfPresent(avatarURL?.absoluteString, forKey: .avatar)
        try container.encodeIfPresent(descriptionText, forKey: .description)
        try container.encode(stars, forKey: .stars)
        try container.encode(forks, forKey: .forks)
        try container.encodeIfPresent(language, forKey: .language)
        try container.encode(topics, forKey: .topics)
        try container.encodeIfPresent(license, forKey: .license)
        try container.encodeIfPresent(createdAt, forKey: .createdAt)
        try container.encodeIfPresent(pushedAt, forKey: .pushedAt)
        try container.encodeIfPresent(defaultBranch, forKey: .defaultBranch)
        try container.encodeIfPresent(webURL?.absoluteString, forKey: .url)
        try container.encodeIfPresent(homepage?.absoluteString, forKey: .homepage)
        try container.encode(channels, forKey: .channels)
        try container.encodeIfPresent(hook, forKey: .hook)
        try container.encodeIfPresent(summary, forKey: .summary)
        try container.encodeIfPresent(score, forKey: .score)
        try container.encodeIfPresent(githubID, forKey: .id)
    }
}

/// GitHub 的 owner 是对象；feed 的 owner 是字符串。两种都能解。
private struct OwnerValue: Decodable {
    let login: String?
    let avatarURL: String?

    private enum CodingKeys: String, CodingKey {
        case login
        case avatarURL = "avatar_url"
    }

    init(from decoder: Decoder) throws {
        if let login = try? decoder.singleValueContainer().decode(String.self) {
            self.login = login
            self.avatarURL = nil
            return
        }
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.login = try? container.decode(String.self, forKey: .login)
        self.avatarURL = try? container.decode(String.self, forKey: .avatarURL)
    }
}

/// GitHub 的 license 是对象，feed 的 license 是字符串（SPDX 名）。
private struct LicenseValue: Decodable {
    let text: String?

    private enum CodingKeys: String, CodingKey {
        case spdxID = "spdx_id"
        case name
        case key
    }

    init(from decoder: Decoder) throws {
        if let text = try? decoder.singleValueContainer().decode(String.self) {
            self.text = text.isEmpty ? nil : text
            return
        }
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let raw = (try? container.decode(String.self, forKey: .spdxID))
            ?? (try? container.decode(String.self, forKey: .name))
            ?? (try? container.decode(String.self, forKey: .key))
        self.text = (raw == "NOASSERTION" || raw?.isEmpty == true) ? nil : raw
    }
}

import Foundation

struct FeedEnvelope: Decodable, Sendable {
    let source: String?
    let generatedAt: String?
    let items: [Repo]
    let partial: Bool?

    private enum CodingKeys: String, CodingKey {
        case source
        case generatedAt = "generated_at"
        case items
        case partial
    }
}

struct SearchEnvelope: Decodable, Sendable {
    let totalCount: Int
    let incompleteResults: Bool?
    let items: [Repo]
    let filteredCount: Int?
    let hasMore: Bool?

    private enum CodingKeys: String, CodingKey {
        case totalCount = "total_count"
        case incompleteResults = "incomplete_results"
        case items
        case filteredCount = "filtered_count"
        case hasMore = "has_more"
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let items = try container.decode([Repo].self, forKey: .items)
        self.items = items
        self.totalCount = (try? container.decode(Int.self, forKey: .totalCount)) ?? items.count
        self.incompleteResults = try? container.decode(Bool.self, forKey: .incompleteResults)
        self.filteredCount = try? container.decode(Int.self, forKey: .filteredCount)
        self.hasMore = try? container.decode(Bool.self, forKey: .hasMore)
    }
}

struct ErrorEnvelope: Decodable, Sendable {
    let error: String?
    let retryAfter: TimeInterval?

    private enum CodingKeys: String, CodingKey {
        case error
        case retryAfter = "retry_after"
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.error = try? container.decode(String.self, forKey: .error)
        if let value = try? container.decode(Double.self, forKey: .retryAfter) {
            self.retryAfter = value
        } else if let value = try? container.decode(Int.self, forKey: .retryAfter) {
            self.retryAfter = TimeInterval(value)
        } else if let value = try? container.decode(String.self, forKey: .retryAfter) {
            self.retryAfter = RetryPolicy.parseRetryAfter(value)
        } else {
            self.retryAfter = nil
        }
    }
}

struct AuthUser: Decodable, Sendable, Hashable, Identifiable {
    let id: Int
    let login: String
    let avatar: String?

    var avatarURL: URL? { avatar.flatMap(URL.init(string:)) }

    private enum CodingKeys: String, CodingKey {
        case id
        case login
        case avatar
    }

    /// 服务端契约：`id` 为正整数，`login` 符合 GitHub 用户名规则。
    /// 畸形 user（空 login / 非正 id）直接解码失败，不能当成已登录用户提交。
    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let id = try container.decode(Int.self, forKey: .id)
        let login = try container.decode(String.self, forKey: .login)
        guard id > 0, Self.isValidLogin(login) else {
            throw DecodingError.dataCorruptedError(
                forKey: .login,
                in: container,
                debugDescription: "invalid auth user id/login"
            )
        }
        self.id = id
        self.login = login
        self.avatar = try? container.decode(String.self, forKey: .avatar)
    }

    static func isValidLogin(_ login: String) -> Bool {
        login.range(
            of: #"^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$"#,
            options: .regularExpression
        ) != nil
    }
}

struct IdentityEnvelope: Decodable, Sendable {
    let configured: Bool?
    let identity: Bool?
    let user: AuthUser?
}

/// `/api/auth/me?mode=identity` 的语义分类。真实服务端匿名响应是
/// `{configured, user:null, ...}`（没有 `identity` 字段），登录响应有
/// `{configured, identity:true, user:{...}}`。字段全 Optional 的 `{}` / 截断对象
/// 不是权威匿名，不能用来清掉本地凭证。
enum IdentityOutcome: Equatable, Sendable {
    case signedIn(AuthUser)
    case anonymous(configured: Bool)
    case invalid
}

extension IdentityEnvelope {
    var outcome: IdentityOutcome {
        if let user {
            return identity == false ? .invalid : .signedIn(user)
        }
        // user == nil：必须能确认 configured 字段且不是自相矛盾的 identity:true。
        guard let configured else { return .invalid }
        if identity == true { return .invalid }
        return .anonymous(configured: configured)
    }
}

struct DeviceStartResponse: Decodable, Sendable, Equatable {
    let deviceCode: String
    let userCode: String
    let verificationURI: String
    let expiresIn: Int
    let interval: Int

    private enum CodingKeys: String, CodingKey {
        case deviceCode = "device_code"
        case userCode = "user_code"
        case verificationURI = "verification_uri"
        case expiresIn = "expires_in"
        case interval
    }

    var isValid: Bool {
        !deviceCode.isEmpty && !userCode.isEmpty && !verificationURI.isEmpty
            && expiresIn > 0 && interval > 0
    }
}

struct DevicePollResponse: Decodable, Sendable {
    let ok: Bool?
    let pending: Bool?
    let user: AuthUser?
    let error: String?
    let interval: Int?
}

struct LogoutResponse: Decodable, Sendable {
    let ok: Bool?
    let revoked: Bool?
    let revokeFailed: Bool?

    private enum CodingKeys: String, CodingKey {
        case ok
        case revoked
        case revokeFailed = "revoke_failed"
    }
}

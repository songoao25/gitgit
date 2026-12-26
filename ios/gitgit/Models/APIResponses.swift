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
        // avatar 允许缺省或显式 null；出现时必须是字符串，错类型视为畸形用户。
        self.avatar = try container.decodeIfPresent(String.self, forKey: .avatar)
    }

    static func isValidLogin(_ login: String) -> Bool {
        login.range(
            of: #"^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$"#,
            options: .regularExpression
        ) != nil
    }
}

/// 记录字段在原始 JSON 里是缺失、显式 null、合法值还是类型错误。
/// 合成的 `Optional` 解码会把 missing 与 null 混为一谈，截断的 200
/// （如 `{"configured":true}`）就会被误判成权威匿名并清掉本地凭证。
private enum IdentityField<Value: Sendable>: Sendable {
    case missing
    case null
    case value(Value)
    case malformed

    var value: Value? {
        if case .value(let value) = self { return value }
        return nil
    }
}

struct IdentityEnvelope: Decodable, Sendable {
    let configured: Bool?
    let identity: Bool?
    let user: AuthUser?

    private let configuredField: IdentityField<Bool>
    private let identityField: IdentityField<Bool>
    private let userField: IdentityField<AuthUser>

    private enum CodingKeys: String, CodingKey {
        case configured
        case identity
        case user
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        configuredField = Self.field(Bool.self, .configured, from: container)
        identityField = Self.field(Bool.self, .identity, from: container)
        userField = Self.field(AuthUser.self, .user, from: container)
        configured = configuredField.value
        identity = identityField.value
        user = userField.value
    }

    private static func field<Value: Decodable>(
        _ type: Value.Type,
        _ key: CodingKeys,
        from container: KeyedDecodingContainer<CodingKeys>
    ) -> IdentityField<Value> {
        guard container.contains(key) else { return .missing }
        if (try? container.decodeNil(forKey: key)) == true { return .null }
        if let value = try? container.decode(Value.self, forKey: key) { return .value(value) }
        return .malformed
    }
}

/// `/api/auth/me?mode=identity` 的语义分类。真实服务端匿名响应是
/// `{configured, user:null, ...}`（没有 `identity` 字段），登录响应有
/// `{configured, identity:true, user:{...}}`。区分 missing / null 后：
/// - 权威匿名：`configured` 是显式 Bool，`user` 显式 null，`identity` 缺省或显式 false；
/// - 已登录：`configured` 是显式 Bool，`identity` 显式 true，`user` 是合法 AuthUser；
/// - 其余（`{}`、缺 user 的 `{"configured":true}`、缺 identity/configured 的 user 对象、
///   类型错误、自相矛盾）一律 `.invalid`，绝不能当成权威匿名清凭证。
enum IdentityOutcome: Equatable, Sendable {
    case signedIn(AuthUser)
    case anonymous(configured: Bool)
    case invalid
}

extension IdentityEnvelope {
    var outcome: IdentityOutcome {
        guard case .value(let configured) = configuredField else { return .invalid }
        switch userField {
        case .missing, .malformed:
            return .invalid
        case .null:
            switch identityField {
            case .missing, .value(false):
                return .anonymous(configured: configured)
            case .value(true), .null, .malformed:
                return .invalid
            }
        case .value(let user):
            guard case .value(true) = identityField else { return .invalid }
            return .signedIn(user)
        }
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

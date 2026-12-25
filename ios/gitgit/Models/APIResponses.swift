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
}

struct IdentityEnvelope: Decodable, Sendable {
    let configured: Bool?
    let identity: Bool?
    let user: AuthUser?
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

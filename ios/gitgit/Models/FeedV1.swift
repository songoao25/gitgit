import CoreFoundation
import Foundation

/// Feed v1 公共数据协议（与 `site/feed-v1.js` 及 #34 2026-12-26 协议对齐）。
///
/// - `GET /api/feed/v1` 返回快照；`?since=<revision>` 返回增量。
/// - 字段：schema=1、revision（单调安全整数）、base_revision（快照为 null）、
///   generated_at、checked_at、stale、items、removed_ids。
/// - 合并按稳定 repo id；版本相同不重排、低版本丢弃、基线错位补全量；
///   失败/坏包绝不覆盖最后一份健康状态。
enum FeedV1Error: Error, Equatable, Sendable {
    case malformed(String)
    case badPayload
    case unavailable(status: Int)
    case rateLimited(retryAfter: TimeInterval?)
    case http(status: Int)
    case timeout
    case offline
    case cancelled
    case crossOrigin

    var isUnavailable: Bool {
        if case .unavailable = self { return true }
        return false
    }

    var status: Int? {
        switch self {
        case .unavailable(let status): return status
        case .http(let status): return status
        default: return nil
        }
    }

    var retryAfter: TimeInterval? {
        if case .rateLimited(let retryAfter) = self { return retryAfter }
        return nil
    }

    var code: String {
        switch self {
        case .malformed: return "malformed"
        case .badPayload: return "bad_payload"
        case .unavailable: return "unavailable"
        case .rateLimited: return "rate_limited"
        case .http(let status): return "http_\(status)"
        case .timeout: return "timeout"
        case .offline: return "network"
        case .cancelled: return "aborted"
        case .crossOrigin: return "cross_origin"
        }
    }

    var message: String {
        switch self {
        case .malformed, .badPayload:
            return "信息流数据校验失败，已保留当前内容，请稍后重试。"
        case .unavailable:
            return "信息流服务暂不可用，已保留当前内容，请稍后重试。"
        case .rateLimited:
            return "请求太频繁，请稍后再试。"
        case .http(let status):
            return "信息流请求失败（HTTP \(status)），已保留当前内容，请稍后重试。"
        case .timeout:
            return "网络超时，已保留当前内容，请稍后重试。"
        case .offline:
            return "网络不可用，请检查网络后重试。"
        case .cancelled:
            return "请求已取消。"
        case .crossOrigin:
            return "信息流请求被重定向到未授权站点，已拒绝。"
        }
    }
}

struct FeedV1Envelope: Sendable, Equatable {
    let schema: Int
    let revision: Int
    let baseRevision: Int?
    let generatedAt: String
    let checkedAt: String
    let stale: Bool
    let items: [Repo]
    let removedIDs: [String]
}

struct FeedV1State: Sendable, Equatable {
    var revision: Int = 0
    var items: [Repo] = []
    var generatedAt: String?
    var checkedAt: String?
    var stale: Bool = true
    var healthy: Bool = false
}

struct FeedV1ApplyResult: Sendable, Equatable {
    let ignored: Bool
    let changed: Bool
    let needSnapshot: Bool
    let revision: Int
    let items: [Repo]
    let newItems: [Repo]
}

enum FeedV1 {
    static let schemaVersion = 1
    static let pollInterval: TimeInterval = 20
    static let initialDelay: TimeInterval = 1.2
    static let minGap: TimeInterval = 5
    static let catchUpDelay: TimeInterval = 0.15
    static let requestTimeout: TimeInterval = 6
    static let backoff: [TimeInterval] = [5, 15, 30, 60, 120, 180]
    static let unsupportedPoll: TimeInterval = 300
    static let jitter: Double = 0.1
    static let maxSafeInteger = 9_007_199_254_740_991

    static func id(of repo: Repo) -> String {
        if let githubID = repo.githubID { return String(githubID) }
        return repo.fullName
    }

    // MARK: - Validation

    static func validate(_ data: Data) -> Result<FeedV1Envelope, FeedV1Error> {
        guard let root = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            return .failure(.malformed("不是合法的 JSON 对象"))
        }
        guard let schema = intValue(root["schema"]), schema == schemaVersion else {
            return .failure(.malformed("schema 不是受支持的版本"))
        }
        guard let revision = intValue(root["revision"]), revision >= 0 else {
            return .failure(.malformed("revision 非法"))
        }
        guard let rawBase = root["base_revision"] else {
            return .failure(.malformed("base_revision 缺失"))
        }
        let baseRevision: Int?
        if !(rawBase is NSNull) {
            guard let parsed = intValue(rawBase) else {
                return .failure(.malformed("base_revision 非法"))
            }
            baseRevision = parsed
        } else {
            baseRevision = nil
        }
        guard let generatedAt = root["generated_at"] as? String,
              FeedContract.parseGeneratedAt(generatedAt) != nil
        else { return .failure(.malformed("generated_at 非法")) }
        let checkedAt: String
        if let rawChecked = root["checked_at"], !(rawChecked is NSNull) {
            guard let text = rawChecked as? String, FeedContract.parseGeneratedAt(text) != nil else {
                return .failure(.malformed("checked_at 非法"))
            }
            checkedAt = text
        } else {
            checkedAt = generatedAt
        }
        guard let stale = boolValue(root["stale"]) else {
            return .failure(.malformed("stale 非法"))
        }
        guard let rawItems = root["items"] as? [Any] else {
            return .failure(.malformed("items 缺失或不是数组"))
        }
        for rawItem in rawItems where !validItem(rawItem) {
            return .failure(.malformed("items 条目非法"))
        }
        guard let rawRemoved = root["removed_ids"] as? [Any] else {
            return .failure(.malformed("removed_ids 缺失或不是数组"))
        }
        var removedIDs: [String] = []
        removedIDs.reserveCapacity(rawRemoved.count)
        for raw in rawRemoved {
            guard let id = removedIDValue(raw) else {
                return .failure(.malformed("removed_ids 条目非法"))
            }
            removedIDs.append(id)
        }
        let items: [Repo]
        do {
            let itemsData = try JSONSerialization.data(withJSONObject: rawItems)
            items = try JSONDecoder().decode([Repo].self, from: itemsData)
        } catch {
            return .failure(.malformed("items 解码失败"))
        }
        return .success(FeedV1Envelope(
            schema: schema,
            revision: revision,
            baseRevision: baseRevision,
            generatedAt: generatedAt,
            checkedAt: checkedAt,
            stale: stale,
            items: items,
            removedIDs: removedIDs
        ))
    }

    // MARK: - Pure transition

    static func apply(
        state: FeedV1State,
        envelope env: FeedV1Envelope,
        knownIDs: Set<String> = []
    ) -> FeedV1ApplyResult {
        let prevRev = max(state.revision, 0)
        let prevItems = state.items
        if env.revision < prevRev {
            return FeedV1ApplyResult(
                ignored: true, changed: false, needSnapshot: false,
                revision: prevRev, items: prevItems, newItems: []
            )
        }
        if let base = env.baseRevision {
            if prevRev == 0 || base != prevRev {
                return FeedV1ApplyResult(
                    ignored: false, changed: false, needSnapshot: true,
                    revision: prevRev, items: prevItems, newItems: []
                )
            }
            if env.revision == prevRev {
                return FeedV1ApplyResult(
                    ignored: false, changed: false, needSnapshot: false,
                    revision: prevRev, items: prevItems, newItems: []
                )
            }
            var order: [String] = []
            var byID: [String: Repo] = [:]
            for repo in prevItems {
                let key = id(of: repo)
                if byID[key] == nil { order.append(key) }
                byID[key] = repo
            }
            let had = Set(byID.keys)
            var added: [Repo] = []
            for repo in env.items {
                let key = id(of: repo)
                if !had.contains(key), !knownIDs.contains(key) { added.append(repo) }
                if byID[key] == nil { order.append(key) }
                byID[key] = repo
            }
            for removed in env.removedIDs {
                if byID.removeValue(forKey: removed) != nil {
                    order.removeAll { $0 == removed }
                }
            }
            let merged = order.compactMap { byID[$0] }
            let changed = env.revision != prevRev || !env.items.isEmpty || !env.removedIDs.isEmpty
            return FeedV1ApplyResult(
                ignored: false, changed: changed, needSnapshot: false,
                revision: env.revision, items: merged, newItems: added
            )
        }

        // Snapshot：按服务端顺序去重；已在旧状态或 knownIDs 里的条目不报新卡。
        let oldIDs = Set(prevItems.map(id(of:)))
        var seen = Set<String>()
        var fresh: [Repo] = []
        var snapshot: [Repo] = []
        for repo in env.items {
            let key = id(of: repo)
            if seen.contains(key) { continue }
            seen.insert(key)
            snapshot.append(repo)
            if !oldIDs.contains(key), !knownIDs.contains(key) { fresh.append(repo) }
        }
        let changed = env.revision != prevRev || !fresh.isEmpty || seen.count != oldIDs.count
        return FeedV1ApplyResult(
            ignored: false, changed: changed, needSnapshot: false,
            revision: env.revision, items: snapshot, newItems: fresh
        )
    }

    // MARK: - Local public cache (no credentials / private fields)

    private struct CacheEnvelope: Encodable {
        let revision: Int
        let generatedAt: String
        let checkedAt: String?
        let stale: Bool
        let items: [Repo]

        enum CodingKeys: String, CodingKey {
            case schema
            case revision
            case baseRevision = "base_revision"
            case generatedAt = "generated_at"
            case checkedAt = "checked_at"
            case stale
            case items
            case removedIDs = "removed_ids"
        }

        func encode(to encoder: Encoder) throws {
            var container = encoder.container(keyedBy: CodingKeys.self)
            try container.encode(1, forKey: .schema)
            try container.encode(revision, forKey: .revision)
            try container.encodeNil(forKey: .baseRevision)
            try container.encode(generatedAt, forKey: .generatedAt)
            if let checkedAt {
                try container.encode(checkedAt, forKey: .checkedAt)
            } else {
                try container.encodeNil(forKey: .checkedAt)
            }
            try container.encode(stale, forKey: .stale)
            try container.encode(items, forKey: .items)
            try container.encode([String](), forKey: .removedIDs)
        }
    }

    /// 只持久化公开快照字段；绝不写入 cookie、token、账号或请求头。
    static func encodeSnapshot(_ state: FeedV1State) -> Data? {
        guard state.healthy, state.revision > 0, !state.items.isEmpty,
              let generatedAt = state.generatedAt
        else { return nil }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return try? encoder.encode(CacheEnvelope(
            revision: state.revision,
            generatedAt: generatedAt,
            checkedAt: state.checkedAt,
            stale: state.stale,
            items: state.items
        ))
    }

    static func parseCache(_ data: Data) -> FeedV1State? {
        guard case .success(let env) = validate(data),
              env.baseRevision == nil,
              env.revision > 0,
              !env.items.isEmpty
        else { return nil }
        return FeedV1State(
            revision: env.revision,
            items: env.items,
            generatedAt: env.generatedAt,
            checkedAt: env.checkedAt,
            stale: env.stale,
            healthy: true
        )
    }

    // MARK: - Helpers

    private static func validItem(_ raw: Any) -> Bool {
        guard let item = raw as? [String: Any] else { return false }
        guard let idValue = item["id"], let id = intValue(idValue), id >= 0 else { return false }
        guard let fullName = item["full_name"] as? String,
              fullName.range(
                  of: #"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$"#,
                  options: .regularExpression
              ) != nil
        else { return false }
        for field in ["name", "owner"] {
            if let value = item[field], !(value is NSNull), !(value is String) { return false }
        }
        if let channels = item["channels"], !(channels is NSNull) {
            guard let array = channels as? [Any], array.allSatisfy({ $0 is String }) else { return false }
        }
        return true
    }

    private static func removedIDValue(_ raw: Any) -> String? {
        if let value = intValue(raw), value >= 0 { return String(value) }
        if let text = raw as? String,
           text.range(of: #"^\d+$"#, options: .regularExpression) != nil {
            return text
        }
        return nil
    }

    private static func intValue(_ value: Any?) -> Int? {
        guard let value, !(value is NSNull), let number = value as? NSNumber,
              CFGetTypeID(number) != CFBooleanGetTypeID()
        else { return nil }
        let double = number.doubleValue
        guard double.isFinite,
              double == double.rounded(),
              abs(double) <= Double(maxSafeInteger)
        else { return nil }
        return Int(double)
    }

    private static func boolValue(_ value: Any?) -> Bool? {
        guard let value, !(value is NSNull), let number = value as? NSNumber,
              CFGetTypeID(number) == CFBooleanGetTypeID()
        else { return nil }
        return number.boolValue
    }
}

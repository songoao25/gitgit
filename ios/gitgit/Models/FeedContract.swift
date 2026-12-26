import CoreFoundation
import Foundation

/// 主池 / 增量 / seed / cache 的数据契约校验。
///
/// 契约权威来源（只读对照，不修改共享 Web）：
/// - `scripts/feed-logic.mjs` 的 `validatePool` / `poolStats` / `publishDecision`
///   （schema_version=1、50..420 条、count/meta 一致性、item 字段与 URL 约束、
///   enriched/media 硬下限、generated_at/last_seen 不得超前 5 分钟）；
/// - `site/functions/api/fresh.js`（`{source:"fresh", generated_at, items<=30, partial?}`，
///   增量失败可空且静默）；
/// - 打包的 `seed-feed.json` 是早期瘦身快照（没有 schema_version/media_list/last_seen/
///   声明计数），按 legacy seed 口径只做结构 + 大小 + 时间边界 + 基础 enriched 品质校验。
///
/// 这里只实现客户端消费数据所必须、且在服务端契约里有明确边界的校验，不复制会随
/// 服务端演进而漂移的启发式 compositon 规则；任何一项不满足都拒绝整个候选，由
/// FeedStore 保留最后一份通过校验的数据与真实更新时间。
enum FeedContractError: Error, Equatable, Sendable {
    case malformed(String)
    case poolEmpty
    case poolTooOldOrFuture
    case freshTooOldOrFuture

    var message: String {
        switch self {
        case .malformed(let detail):
            return "主源数据校验失败（\(detail)），已保留当前内容，请稍后重试。"
        case .poolEmpty:
            return "主源返回了空列表，已保留当前内容，请稍后重试。"
        case .poolTooOldOrFuture:
            return "主源 generated_at 不合理（超前当前时间或超出允许范围），已保留当前内容，请稍后重试。"
        case .freshTooOldOrFuture:
            return "增量数据时间不合理，已忽略。"
        }
    }
}

struct ValidatedFeed: Sendable {
    let envelope: FeedEnvelope
    let generatedAt: Date
}

struct FeedQualityStats: Equatable, Sendable {
    var enriched = 0
    var media = 0
    var demo = 0
}

enum FeedContract {
    static let poolSchemaVersion = 1
    static let poolSizeRange = 50...420
    static let freshMaxItems = 30
    static let maxFutureSkew: TimeInterval = 5 * 60
    static let maxFreshAge: TimeInterval = 24 * 60 * 60
    /// 对齐服务端 `publishDecision` 在 stale-escape 下仍会阻断的绝对硬下限
    /// （enriched < 15% 或 media < 5% 的池不会被发布）；不复制更激进的相对 prev
    /// 启发式，避免误杀服务端合法发布的 best-effort/stale 池。
    static let poolMinEnrichedRatio = 0.15
    static let poolMinMediaRatio = 0.05
    /// 瘦身 seed 没有 media_list；至少保留基础 enriched 覆盖，防止空壳 seed 被当成好快照。
    static let seedMinEnrichedRatio = 0.15

    static let fullNamePattern = #"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?/[A-Za-z0-9._-]{1,100}$"#
    static let branchPattern = #"^(?!.*\.\.)(?!\/)(?!.*\/$)[\w./-]+$"#
    static let channelPattern = #"^[\w#+ .-]+$"#
    static let allowedMediaKinds: Set<String> = ["demo", "shot", "arch", "image", "og", "info"]
    static let allowedMediaTypes: Set<String> = ["img", "gif", "video"]

    private static let poolCaps: [String: Int] = [
        "description": 600, "hook": 300, "summary": 600, "summary_zh": 600,
        "hook_zh": 300, "install": 400, "language": 40, "license": 60,
        "default_branch": 200, "homepage": 2048, "avatar": 2048, "media": 2048
    ]
    private static let seedCaps: [String: Int] = poolCaps
    private static let freshCaps: [String: Int] = [
        "description": 2048, "hook": 2048, "summary": 2048, "summary_zh": 2048,
        "hook_zh": 2048, "install": 2048, "language": 80, "license": 120,
        "default_branch": 200, "homepage": 2048, "avatar": 2048, "media": 2048
    ]

    // MARK: - Public validators

    static func validatePool(_ data: Data, now: Date) -> Result<ValidatedFeed, FeedContractError> {
        guard let root = jsonObject(data) else { return .failure(.malformed("不是合法的 JSON 对象")) }
        guard let schema = intValue(root["schema_version"]), schema == poolSchemaVersion else {
            return .failure(.malformed("schema_version 不是受支持的版本"))
        }
        guard let itemsValue = root["items"], let items = arrayValue(itemsValue) else {
            return .failure(.malformed("items 缺失或不是数组"))
        }
        if items.isEmpty { return .failure(.poolEmpty) }
        guard poolSizeRange.contains(items.count) else {
            return .failure(.malformed("items 数量 \(items.count) 不在 \(poolSizeRange.lowerBound)..\(poolSizeRange.upperBound)"))
        }
        guard let generatedAt = validGeneratedAt(root, now: now, kind: .pool) else {
            return .failure(.poolTooOldOrFuture)
        }
        guard let count = intValue(root["count"]), count == items.count else {
            return .failure(.malformed("count 与 items 数量不一致"))
        }
        guard let errors = stringArrayValue(root["errors"]) else {
            return .failure(.malformed("errors 不是字符串数组"))
        }
        if errors.count > 50 { return .failure(.malformed("errors 数组过长")) }
        if let warnings = root["warnings"], !(warnings is NSNull) {
            guard let parsed = stringArrayValue(warnings) else {
                return .failure(.malformed("warnings 不是字符串数组"))
            }
            _ = parsed
        }
        if let partial = boolValue(root["partial"]), partial {
            return .failure(.malformed("主池不应标记 partial"))
        }

        let stats: FeedQualityStats
        do {
            stats = try validateItems(items, now: now, kind: .pool, caps: poolCaps)
        } catch let error as FeedContractError {
            return .failure(error)
        } catch {
            return .failure(.malformed("items 校验失败"))
        }

        // 声明的品质计数若存在必须与实际 items 一致（防止截断/拼装池仍带着旧 meta）。
        // 对齐服务端 validatePool：meta 缺失不单独判失败，但品质硬下限仍会拦空壳池。
        do {
            try verifyOptionalMeta(root, key: "enriched_count", expected: stats.enriched)
            try verifyOptionalMeta(root, key: "with_media", expected: stats.media)
            try verifyOptionalMeta(root, key: "with_demo", expected: stats.demo)
        } catch let error as FeedContractError {
            return .failure(error)
        } catch {
            return .failure(.malformed("品质计数校验失败"))
        }
        guard ratio(stats.enriched, items.count) >= poolMinEnrichedRatio,
              ratio(stats.media, items.count) >= poolMinMediaRatio
        else {
            return .failure(.malformed("enriched/media 覆盖率低于下限"))
        }

        guard let envelope = decodeEnvelope(data) else {
            return .failure(.malformed("items 解码失败"))
        }
        return .success(ValidatedFeed(envelope: envelope, generatedAt: generatedAt))
    }

    static func validateSeed(_ data: Data, now: Date) -> Result<ValidatedFeed, FeedContractError> {
        guard let root = jsonObject(data) else { return .failure(.malformed("seed 不是合法的 JSON 对象")) }
        guard let itemsValue = root["items"], let items = arrayValue(itemsValue) else {
            return .failure(.malformed("seed items 缺失或不是数组"))
        }
        if items.isEmpty { return .failure(.poolEmpty) }
        guard poolSizeRange.contains(items.count) else {
            return .failure(.malformed("seed items 数量 \(items.count) 不在允许范围"))
        }
        guard let generatedAt = validGeneratedAt(root, now: now, kind: .seed) else {
            return .failure(.poolTooOldOrFuture)
        }
        if let countValue = root["count"], !(countValue is NSNull) {
            guard let count = intValue(countValue), count == items.count else {
                return .failure(.malformed("seed count 与 items 数量不一致"))
            }
        }
        let stats: FeedQualityStats
        do {
            stats = try validateItems(items, now: now, kind: .seed, caps: seedCaps)
        } catch let error as FeedContractError {
            return .failure(error)
        } catch {
            return .failure(.malformed("seed items 校验失败"))
        }
        guard ratio(stats.enriched, items.count) >= seedMinEnrichedRatio else {
            return .failure(.malformed("seed enriched 覆盖率过低"))
        }
        guard let envelope = decodeEnvelope(data) else {
            return .failure(.malformed("seed 解码失败"))
        }
        return .success(ValidatedFeed(envelope: envelope, generatedAt: generatedAt))
    }

    static func validateFresh(_ data: Data, now: Date) -> Result<ValidatedFeed, FeedContractError> {
        guard let root = jsonObject(data) else { return .failure(.malformed("fresh 不是合法的 JSON 对象")) }
        if let source = stringValue(root["source"]), !source.isEmpty, source != "fresh" {
            return .failure(.malformed("fresh source 不是 fresh"))
        }
        guard let itemsValue = root["items"], let items = arrayValue(itemsValue) else {
            return .failure(.malformed("fresh items 缺失或不是数组"))
        }
        guard items.count <= freshMaxItems else {
            return .failure(.malformed("fresh items 超过 \(freshMaxItems)"))
        }
        guard let generatedAt = validGeneratedAt(root, now: now, kind: .fresh) else {
            return .failure(.freshTooOldOrFuture)
        }
        if let partialValue = root["partial"], !(partialValue is NSNull), boolValue(partialValue) == nil {
            return .failure(.malformed("fresh partial 不是布尔值"))
        }
        if !items.isEmpty {
            do {
                _ = try validateItems(items, now: now, kind: .fresh, caps: freshCaps)
            } catch let error as FeedContractError {
                return .failure(error)
            } catch {
                return .failure(.malformed("fresh items 校验失败"))
            }
        }
        guard let envelope = decodeEnvelope(data) else {
            return .failure(.malformed("fresh 解码失败"))
        }
        return .success(ValidatedFeed(envelope: envelope, generatedAt: generatedAt))
    }

    // MARK: - Item validation

    private enum ItemKind {
        case pool
        case seed
        case fresh
    }

    private static func validateItems(
        _ items: [Any],
        now: Date,
        kind: ItemKind,
        caps: [String: Int]
    ) throws -> FeedQualityStats {
        var stats = FeedQualityStats()
        var names = Set<String>()
        var ids = Set<Int>()
        let nowMs = now.timeIntervalSince1970 * 1000

        for rawItem in items {
            guard let object = rawItem as? [String: Any] else {
                throw FeedContractError.malformed("存在非对象 item")
            }
            guard let fullName = stringValue(object["full_name"]), isValidFullName(fullName) else {
                throw FeedContractError.malformed("full_name 非法")
            }
            let parts = fullName.split(separator: "/", maxSplits: 1).map(String.init)
            guard parts.count == 2 else { throw FeedContractError.malformed("full_name 非法") }
            let owner = parts[0], name = parts[1]
            guard stringValue(object["owner"]) == owner, stringValue(object["name"]) == name else {
                throw FeedContractError.malformed("owner/name 与 full_name 不一致")
            }
            let key = fullName.lowercased()
            guard names.insert(key).inserted else {
                throw FeedContractError.malformed("full_name 重复")
            }
            if let idValue = object["id"], !(idValue is NSNull) {
                guard let id = intValue(idValue), id > 0, ids.insert(id).inserted else {
                    throw FeedContractError.malformed("id 非法或重复")
                }
            }
            guard let stars = intValue(object["stars"]), stars >= 0,
                  intValue(object["forks"]).map({ $0 >= 0 }) == true
            else {
                throw FeedContractError.malformed("stars/forks 非法")
            }

            // 字符串字段类型/长度
            for (field, cap) in caps {
                if let value = nonNull(object[field]) {
                    guard let string = value as? String, string.count <= cap else {
                        throw FeedContractError.malformed("\(field) 类型或长度非法")
                    }
                }
            }
            if let scoreValue = nonNull(object["score"]) {
                guard let score = doubleValue(scoreValue), score >= 0, score <= 1000 else {
                    throw FeedContractError.malformed("score 非法")
                }
            }

            // URL 字段
            if let avatar = stringValue(object["avatar"]), !isValidMediaURL(avatar) {
                throw FeedContractError.malformed("avatar 非法")
            }
            if let homepage = stringValue(object["homepage"]), !isValidHomepage(homepage) {
                throw FeedContractError.malformed("homepage 非法")
            }
            if let media = stringValue(object["media"]), !isValidMediaURL(media) {
                throw FeedContractError.malformed("media 非法")
            }
            if let urlValue = nonNull(object["url"]) {
                guard let urlString = urlValue as? String, urlString == "https://github.com/\(fullName)" else {
                    throw FeedContractError.malformed("url 非法")
                }
            }
            if let branch = stringValue(object["default_branch"]), !matches(branch, branchPattern) {
                throw FeedContractError.malformed("default_branch 非法")
            }

            // 数组字段
            if let topicsValue = nonNull(object["topics"]) {
                _ = try validateStringArray(topicsValue, field: "topics")
            }
            if let topicsAllValue = nonNull(object["topics_all"]) {
                _ = try validateStringArray(topicsAllValue, field: "topics_all")
            }
            if let channelsValue = nonNull(object["channels"]) {
                let channels = try validateStringArray(channelsValue, field: "channels")
                guard channels.allSatisfy({ matches($0, channelPattern) && $0 == $0.lowercased() }) else {
                    throw FeedContractError.malformed("channels 非法")
                }
            }

            // 时间字段
            for field in ["enriched_at", "verified_at", "zh_checked_at", "created_at", "pushed_at"] {
                if let raw = nonNull(object[field]) {
                    guard let string = raw as? String, let date = parseISO8601(string) else {
                        throw FeedContractError.malformed("\(field) 不可解析")
                    }
                    guard date.timeIntervalSince(now) <= maxFutureSkew else {
                        throw FeedContractError.malformed("\(field) 超前当前时间")
                    }
                }
            }
            if let lastSeenValue = nonNull(object["last_seen"]) {
                guard let lastSeen = doubleValue(lastSeenValue), lastSeen > 0,
                      lastSeen <= nowMs + maxFutureSkew * 1000
                else {
                    throw FeedContractError.malformed("last_seen 非法或超前当前时间")
                }
            } else if kind == .pool {
                // 主池契约要求 last_seen；缺失通常意味着截断/拼装池。
                throw FeedContractError.malformed("last_seen 缺失")
            }

            // 下架/删除状态
            for field in ["archived", "disabled", "private", "fork"] {
                if let raw = nonNull(object[field]) {
                    guard let flag = boolValue(raw), flag == false else {
                        throw FeedContractError.malformed("\(field) 处于不可展示状态")
                    }
                }
            }

            // media_list
            let mediaList: [Any]
            if let mediaValue = nonNull(object["media_list"]) {
                guard let parsed = arrayValue(mediaValue), parsed.count <= 12 else {
                    throw FeedContractError.malformed("media_list 非法")
                }
                mediaList = parsed
                for entry in parsed {
                    guard let media = entry as? [String: Any],
                          let type = stringValue(media["t"]), allowedMediaTypes.contains(type),
                          let url = stringValue(media["u"]), isValidMediaURL(url)
                    else {
                        throw FeedContractError.malformed("media_list 条目非法")
                    }
                    if let kindValue = stringValue(media["k"]), !allowedMediaKinds.contains(kindValue) {
                        throw FeedContractError.malformed("media_list k 非法")
                    }
                    for dim in ["w", "h"] {
                        if let raw = nonNull(media[dim]) {
                            guard let value = doubleValue(raw), value > 0 else {
                                throw FeedContractError.malformed("media_list 尺寸非法")
                            }
                        }
                    }
                }
            } else {
                mediaList = []
            }
            if kind == .pool && object["media_list"] == nil {
                // 主池允许缺失？服务端 validatePool 允许，但 quality media 下限会拦住空壳池。
                _ = stats
            }

            let summaryNonEmpty = (stringValue(object["summary"])?.isEmpty == false)
            if summaryNonEmpty || !mediaList.isEmpty { stats.enriched += 1 }
            if !mediaList.isEmpty { stats.media += 1 }
            if mediaList.contains(where: { ($0 as? [String: Any]).flatMap { stringValue($0["t"]) } != "img" }) {
                stats.demo += 1
            }
        }
        return stats
    }

    private static func validateStringArray(_ value: Any, field: String) throws -> [String] {
        guard let array = arrayValue(value), array.count <= 40 else {
            throw FeedContractError.malformed("\(field) 不是数组或过长")
        }
        var seen = Set<String>()
        var result: [String] = []
        for element in array {
            guard let string = element as? String, !string.isEmpty, string.count <= 80 else {
                throw FeedContractError.malformed("\(field) 元素非法")
            }
            guard seen.insert(string.lowercased()).inserted else {
                throw FeedContractError.malformed("\(field) 存在重复元素")
            }
            result.append(string)
        }
        return result
    }

    // MARK: - Shared helpers

    private static func jsonObject(_ data: Data) -> [String: Any]? {
        guard let object = try? JSONSerialization.jsonObject(with: data) else { return nil }
        return object as? [String: Any]
    }

    private static func decodeEnvelope(_ data: Data) -> FeedEnvelope? {
        try? JSONDecoder().decode(FeedEnvelope.self, from: data)
    }

    private static func validGeneratedAt(_ root: [String: Any], now: Date, kind: ItemKind) -> Date? {
        guard let raw = root["generated_at"] as? String, let date = parseISO8601(raw) else { return nil }
        let delta = date.timeIntervalSince(now)
        guard delta <= maxFutureSkew else { return nil }
        if kind == .fresh, delta < -maxFreshAge { return nil }
        return date
    }

    static func parseGeneratedAt(_ raw: String?) -> Date? {
        guard let raw else { return nil }
        return parseISO8601(raw)
    }

    static func parseISO8601(_ raw: String) -> Date? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let date = formatter.date(from: trimmed) { return date }
        formatter.formatOptions = [.withInternetDateTime]
        return formatter.date(from: trimmed)
    }

    static func isValidFullName(_ fullName: String) -> Bool {
        fullName.range(of: fullNamePattern, options: .regularExpression) != nil
            && !fullName.contains("..")
            && fullName.split(separator: "/", maxSplits: 1).last.map(String.init) != "."
    }

    static func isValidHomepage(_ raw: String) -> Bool {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed.count <= 2048,
              trimmed.rangeOfCharacter(from: CharacterSet(charactersIn: "\u{0000}")) == nil,
              trimmed.unicodeScalars.allSatisfy({ !($0.value <= 0x20 || $0.value == 0x7f) })
        else { return false }
        let withScheme: String
        if trimmed.range(of: #"^https?://"#, options: [.regularExpression, .caseInsensitive]) != nil {
            withScheme = trimmed
        } else if trimmed.range(of: #"^[a-z][a-z0-9+.-]*:"#, options: [.regularExpression, .caseInsensitive]) != nil
                    || trimmed.hasPrefix("//") {
            return false
        } else {
            withScheme = "https://" + trimmed
        }
        guard let url = URL(string: withScheme),
              let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https",
              let host = url.host?.lowercased(),
              url.user == nil, url.password == nil,
              url.port == nil || url.port == 80 || url.port == 443,
              ExternalLinkPolicy.isPublicHost(host)
        else { return false }
        return true
    }

    static func isValidMediaURL(_ raw: String) -> Bool {
        guard !raw.isEmpty, raw.count <= 2048,
              raw.unicodeScalars.allSatisfy({ !($0.value <= 0x20 || $0.value == 0x7f) })
        else { return false }
        if raw.hasPrefix("@") {
            let rel = String(raw.dropFirst())
            guard !rel.isEmpty, !rel.hasPrefix("/"), !rel.contains("\\"),
                  !rel.contains(".."), !rel.contains("./"),
                  !rel.contains("%2e"), !rel.contains("%2E"),
                  !rel.contains("%2f"), !rel.contains("%2F"),
                  !rel.contains("%5c"), !rel.contains("%5C")
            else { return false }
            if let q = rel.firstIndex(of: "?") {
                let query = String(rel[q...])
                guard query.range(of: #"^\?(?:raw=true|v=\d+)$"#, options: .regularExpression) != nil else { return false }
            }
            if let hash = rel.firstIndex(of: "#") {
                let fragment = String(rel[hash...])
                guard fragment == "#gh-light-mode-only" || fragment == "#gh-dark-mode-only" else { return false }
            }
            return true
        }
        guard let url = URL(string: raw),
              url.scheme?.lowercased() == "https",
              url.user == nil, url.password == nil,
              url.port == nil || url.port == 443,
              let host = url.host?.lowercased()
        else { return false }
        let normalized = host.trimmingCharacters(in: CharacterSet(charactersIn: "."))
        guard !normalized.hasSuffix("songsong.win"), ExternalLinkPolicy.isPublicHost(normalized) else { return false }
        return true
    }

    private static func ratio(_ count: Int, _ total: Int) -> Double {
        total > 0 ? Double(count) / Double(total) : 0
    }

    private static func verifyOptionalMeta(
        _ root: [String: Any],
        key: String,
        expected: Int
    ) throws {
        guard let raw = nonNull(root[key]) else { return }
        guard let value = intValue(raw), value == expected else {
            throw FeedContractError.malformed("\(key) 与实际数据不一致")
        }
    }

    private static func matches(_ string: String, _ pattern: String) -> Bool {
        string.range(of: pattern, options: .regularExpression) != nil
    }

    private static func nonNull(_ value: Any?) -> Any? {
        guard let value, !(value is NSNull) else { return nil }
        return value
    }

    private static func stringValue(_ value: Any?) -> String? {
        nonNull(value) as? String
    }

    private static func stringArrayValue(_ value: Any?) -> [String]? {
        guard let value = nonNull(value), let array = arrayValue(value) else { return nil }
        var result: [String] = []
        for element in array {
            guard let string = element as? String else { return nil }
            result.append(string)
        }
        return result
    }

    private static func arrayValue(_ value: Any?) -> [Any]? {
        guard let value = nonNull(value) else { return nil }
        return value as? [Any]
    }

    private static func boolValue(_ value: Any?) -> Bool? {
        guard let value = nonNull(value), let number = value as? NSNumber,
              CFGetTypeID(number) == CFBooleanGetTypeID()
        else { return nil }
        return number.boolValue
    }

    private static func intValue(_ value: Any?) -> Int? {
        guard let value = nonNull(value), let number = value as? NSNumber,
              CFGetTypeID(number) != CFBooleanGetTypeID()
        else { return nil }
        let d = number.doubleValue
        guard d.isFinite, d >= Double(Int.min), d <= Double(Int.max),
              d == Double(number.int64Value)
        else { return nil }
        return Int(number.int64Value)
    }

    private static func doubleValue(_ value: Any?) -> Double? {
        guard let value = nonNull(value), let number = value as? NSNumber,
              CFGetTypeID(number) != CFBooleanGetTypeID()
        else { return nil }
        let d = number.doubleValue
        return d.isFinite ? d : nil
    }
}

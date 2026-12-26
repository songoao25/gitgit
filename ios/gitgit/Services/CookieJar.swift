import Foundation

/// 一份按 origin 隔离的 cookie。只接受当前配置 origin 的 host-only cookie，
/// 不再读写 `HTTPCookieStorage.shared`，因此预览/测试候选不会碰到生产会话。
struct StoredCookie: Codable, Equatable, Sendable {
    var name: String
    var value: String
    var domain: String
    var path: String
    var expiresAt: Date?
    var secure: Bool
    var httpOnly: Bool

    var isExpired: Bool {
        guard let expiresAt else { return false }
        return expiresAt <= Date()
    }
}

/// 解析后的单条 Set-Cookie 变更（未写入前的表示），供会话 CAS 先检查再提交。
struct ParsedCookieUpdate: Equatable, Sendable {
    var name: String
    var value: String
    var domain: String
    var path: String
    var expiresAt: Date?
    var secure: Bool
    var httpOnly: Bool
    var expired: Bool

    var storageKey: String {
        "\(name)|\(domain)|\(path)"
    }

    var stored: StoredCookie {
        StoredCookie(
            name: name,
            value: value,
            domain: domain,
            path: path,
            expiresAt: expiresAt,
            secure: secure,
            httpOnly: httpOnly
        )
    }
}

/// 线程安全的进程内 cookie jar。APIClient 手动附带 Cookie 头并解析 Set-Cookie，
/// 所以每个配置的请求/cookie 命名空间彼此完全隔离，也便于用 mock/真实 HTTP 测试。
final class CookieJar: @unchecked Sendable {
    private let lock = NSLock()
    private var storage: [Origin: [String: StoredCookie]] = [:]

    /// 服务端 v162 迁移后只写 `__Host-gg_session`，但每次写会话都会附带清除这些旧名。
    static let legacySessionCookieNames: Set<String> = ["gg_session", "__Host-gg_oauth", "gg_oauth"]

    private static func key(_ cookie: StoredCookie) -> String {
        "\(cookie.name)|\(cookie.domain)|\(cookie.path)"
    }

    // MARK: - Set-Cookie parsing

    /// URLSession 在 Apple 平台上会把多个 `Set-Cookie` 头合并成逗号分隔的一个字符串；
    /// 而 `Expires=Wed, 25 Dec 2026 ...` 自身也含逗号，不能按逗号简单切分。
    /// 这里只在“逗号 + 可选的空格 + 新 cookie 的 `name=`”处切分，再逐条交给 HTTPCookie 解析。
    static func splitCombinedSetCookieHeader(_ raw: String) -> [String] {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return [] }
        let ns = trimmed as NSString
        let pattern = ",\\s*(?=[A-Za-z0-9!#$%&'*+\\-.^_`|~]+=)"
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return [trimmed] }
        let matches = regex.matches(in: trimmed, range: NSRange(location: 0, length: ns.length))
        var parts: [String] = []
        var start = 0
        for match in matches {
            let piece = ns.substring(with: NSRange(location: start, length: match.range.location - start))
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if !piece.isEmpty { parts.append(piece) }
            start = match.range.location + match.range.length
        }
        let tail = ns.substring(from: start).trimmingCharacters(in: .whitespacesAndNewlines)
        if !tail.isEmpty { parts.append(tail) }
        return parts
    }

    /// 从 HTTPURLResponse 提取所有 Set-Cookie（按单条 cookie 拆分；兼容合并头与数组头）。
    static func setCookieHeaders(from response: HTTPURLResponse) -> [String] {
        var rawHeaders: [String] = []
        for (key, value) in response.allHeaderFields {
            guard let name = key as? String,
                  name.caseInsensitiveCompare("Set-Cookie") == .orderedSame
            else { continue }
            if let single = value as? String {
                rawHeaders.append(single)
            } else if let list = value as? [String] {
                rawHeaders.append(contentsOf: list)
            } else if let list = value as? [Any] {
                rawHeaders.append(contentsOf: list.map { String(describing: $0) })
            } else {
                rawHeaders.append(String(describing: value))
            }
        }
        return rawHeaders.flatMap { splitCombinedSetCookieHeader($0) }
    }

    /// 解析响应里的 Set-Cookie，只接受当前 URL origin 的 host-only cookie；
    /// `__Host-` 必须 Secure + Path=/，防止 cookie tossing。
    /// 回环地址用于本机受控 fixture：允许 Secure cookie（生产 origin 仍是 HTTPS-only）。
    static func parseSetCookies(
        setCookieHeaders: [String],
        for url: URL,
        now: Date = Date()
    ) -> [ParsedCookieUpdate] {
        guard let origin = Origin(url: url) else { return [] }
        let individual = setCookieHeaders.flatMap { splitCombinedSetCookieHeader($0) }
        var updates: [ParsedCookieUpdate] = []
        for header in individual {
            let cookies = HTTPCookie.cookies(
                withResponseHeaderFields: ["Set-Cookie": header],
                for: url
            )
            if cookies.isEmpty, origin.isLoopback, !origin.isSecure,
               let fallback = loopbackCookie(header, origin: origin, now: now) {
                // Foundation's HTTPCookie refuses Secure cookies over http:// even
                // for loopback, so the local fixture server needs its own parser.
                updates.append(fallback)
                continue
            }
            for cookie in cookies {
                let name = cookie.name
                let domain = cookie.domain.lowercased()
                let path = cookie.path.isEmpty ? "/" : cookie.path
                let value = cookie.value

                guard !name.isEmpty, name.count <= 128,
                      !domain.hasPrefix("."), domain == origin.host,
                      path.hasPrefix("/"),
                      value.count <= 8192,
                      !hasExplicitDomainAttribute(header)
                else { continue }

                if cookie.isSecure && !origin.isSecure && !origin.isLoopback { continue }

                if name.hasPrefix("__Host-") {
                    guard cookie.isSecure, path == "/", domain == origin.host else { continue }
                }

                let expired = value.isEmpty || (cookie.expiresDate.map { $0 <= now } ?? false)
                updates.append(ParsedCookieUpdate(
                    name: name,
                    value: value,
                    domain: domain,
                    path: path,
                    expiresAt: cookie.expiresDate,
                    secure: cookie.isSecure,
                    httpOnly: cookie.isHTTPOnly,
                    expired: expired
                ))
            }
        }
        return updates
    }

    /// Minimal Set-Cookie parser for the loopback http fixture only. Reuses the
    /// same host-only / __Host- / expiry rules as the HTTPCookie path.
    private static func loopbackCookie(_ header: String, origin: Origin, now: Date) -> ParsedCookieUpdate? {
        let parts = header.split(separator: ";").map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
        guard let first = parts.first, let eq = first.firstIndex(of: "=") else { return nil }
        let name = String(first[..<eq]).trimmingCharacters(in: .whitespaces)
        let value = String(first[first.index(after: eq)...]).trimmingCharacters(in: .whitespaces)
        guard !name.isEmpty, name.count <= 128, value.count <= 8192 else { return nil }
        if hasExplicitDomainAttribute(header) { return nil }
        var path = "/"
        var secure = false
        var httpOnly = false
        var expiresAt: Date? = nil
        for attr in parts.dropFirst() {
            let kv = attr.split(separator: "=", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            let key = kv[0].lowercased()
            let val = kv.count > 1 ? kv[1] : ""
            switch key {
            case "path": if val.hasPrefix("/") { path = val }
            case "secure": secure = true
            case "httponly": httpOnly = true
            case "max-age": if let secs = Int(val) { expiresAt = now.addingTimeInterval(TimeInterval(secs)) }
            case "expires": if let date = parseCookieDate(val) { expiresAt = date }
            default: break
            }
        }
        if name.hasPrefix("__Host-") && !(secure && path == "/") { return nil }
        let expired = value.isEmpty || (expiresAt.map { $0 <= now } ?? false)
        return ParsedCookieUpdate(name: name, value: value, domain: origin.host, path: path,
                                  expiresAt: expiresAt, secure: secure, httpOnly: httpOnly, expired: expired)
    }

    private static func parseCookieDate(_ raw: String) -> Date? {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(secondsFromGMT: 0)
        f.dateFormat = "EEE, dd MMM yyyy HH:mm:ss zzz"
        return f.date(from: raw)
    }

    /// 客户端 jar 只接受 host-only cookie：任何显式 `Domain=` 属性都拒绝
    /// （`__Host-` 前缀本身也不允许 Domain；HTTPCookie 会把缺省 Domain 填成 URL host，
    /// 所以必须看原始 header 才能区分显式 Domain 与 host-only）。
    private static func hasExplicitDomainAttribute(_ header: String) -> Bool {
        for attribute in header.split(separator: ";").dropFirst() {
            let name = attribute.split(separator: "=", maxSplits: 1).first?
                .trimmingCharacters(in: .whitespacesAndNewlines)
                .lowercased()
            if name == "domain" { return true }
        }
        return false
    }

    /// 从 Cookie 请求头取 `__Host-gg_session` 的值（仅用于显式凭证覆盖/校验）。
    static func sessionCookieValue(fromCookieHeader header: String) -> String? {
        for part in header.split(separator: ";") {
            let trimmed = part.trimmingCharacters(in: .whitespacesAndNewlines)
            guard let eq = trimmed.firstIndex(of: "=") else { continue }
            let name = trimmed[..<eq].trimmingCharacters(in: .whitespaces)
            if name == CookieVault.sessionCookieName {
                let value = trimmed[trimmed.index(after: eq)...].trimmingCharacters(in: .whitespaces)
                return value.isEmpty ? nil : value
            }
        }
        return nil
    }

    // MARK: - Ingestion

    func ingest(response: HTTPURLResponse, now: Date = Date()) {
        guard let url = response.url else { return }
        ingest(setCookieHeaders: Self.setCookieHeaders(from: response), for: url, now: now)
    }

    func ingest(setCookieHeaders: [String], for url: URL, now: Date = Date()) {
        guard let origin = Origin(url: url) else { return }
        let updates = Self.parseSetCookies(setCookieHeaders: setCookieHeaders, for: url, now: now)
        apply(updates, for: origin)
    }

    /// 提交解析后的变更。无效/过期 cookie 删除；有效会话写入时顺带清掉旧名
    /// （`gg_session` / `gg_oauth`），保证 jar 里只保留当前 `__Host-gg_session`。
    /// 调用方必须显式给出经校验的 origin，避免把 cookie 写到响应 URL 之外的数据域。
    func apply(_ updates: [ParsedCookieUpdate], for origin: Origin) {
        guard !updates.isEmpty else { return }
        lock.lock()
        defer { lock.unlock() }
        for update in updates {
            guard update.domain == origin.host else { continue }
            if update.expired {
                storage[origin]?[update.storageKey] = nil
                if update.name == CookieVault.sessionCookieName {
                    removeLegacyCookiesLocked(for: origin)
                }
            } else {
                storage[origin, default: [:]][update.storageKey] = update.stored
                if update.name == CookieVault.sessionCookieName {
                    removeLegacyCookiesLocked(for: origin)
                }
            }
        }
    }

    private func removeLegacyCookiesLocked(for origin: Origin) {
        guard var cookies = storage[origin] else { return }
        for (key, cookie) in cookies where Self.legacySessionCookieNames.contains(cookie.name) {
            cookies[key] = nil
        }
        storage[origin] = cookies
    }

    // MARK: - Reading

    /// 给发往指定 URL 的请求生成 Cookie 头；跨 origin 一律不附带。
    func cookieHeader(for url: URL) -> String? {
        guard let origin = Origin(url: url) else { return nil }
        let now = Date()
        lock.lock()
        defer { lock.unlock() }
        guard let cookies = storage[origin]?.values else { return nil }
        let matching = cookies
            .filter { !$0.value.isEmpty && ($0.expiresAt.map { $0 > now } ?? true) }
            .filter { cookiePathMatches(requestPath: url.path.isEmpty ? "/" : url.path, cookiePath: $0.path) }
            .sorted { $0.name < $1.name }
        guard !matching.isEmpty else { return nil }
        return matching.map { "\($0.name)=\($0.value)" }.joined(separator: "; ")
    }

    /// 一次加锁同时取出发往 URL 的 Cookie 头与当前会话 cookie 值，避免两次读取之间
    /// 被并发 cookie 提交撕裂（会话 CAS 需要两者来自同一快照）。
    func credentialSnapshot(for url: URL) -> (cookieHeader: String?, sessionValue: String?) {
        guard let origin = Origin(url: url) else { return (nil, nil) }
        let now = Date()
        lock.lock()
        defer { lock.unlock() }
        let all = Array((storage[origin] ?? [:]).values)
        let valid = all.filter { !$0.value.isEmpty && ($0.expiresAt.map { $0 > now } ?? true) }
        let sessionValue = valid.first { $0.name == CookieVault.sessionCookieName }?.value
        let matching = valid
            .filter { cookiePathMatches(requestPath: url.path.isEmpty ? "/" : url.path, cookiePath: $0.path) }
            .sorted { $0.name < $1.name }
        let header = matching.isEmpty ? nil : matching.map { "\($0.name)=\($0.value)" }.joined(separator: "; ")
        return (header, sessionValue)
    }

    func cookies(for origin: Origin) -> [StoredCookie] {
        lock.lock()
        defer { lock.unlock() }
        let cookies = storage[origin] ?? [:]
        let now = Date()
        return cookies.values
            .filter { $0.expiresAt.map { $0 > now } ?? true }
            .sorted { $0.name < $1.name }
    }

    func sessionCookie(for origin: Origin) -> StoredCookie? {
        sessionCookie(for: origin, now: Date())
    }

    /// 按调用方给定的当前时间判断会话 cookie 是否仍有效（会话提交/恢复用于统一时钟）。
    func sessionCookie(for origin: Origin, now: Date) -> StoredCookie? {
        lock.lock()
        defer { lock.unlock() }
        let cookies = storage[origin] ?? [:]
        return cookies.values.first {
            $0.name == CookieVault.sessionCookieName
                && !$0.value.isEmpty
                && ($0.expiresAt.map { $0 > now } ?? true)
        }
    }

    /// 测试/恢复路径直接写入一条已校验的 cookie。
    func set(_ cookie: StoredCookie, for origin: Origin) {
        lock.lock()
        defer { lock.unlock() }
        storage[origin, default: [:]][Self.key(cookie)] = cookie
    }

    /// 回滚/替换当前 origin 的会话 cookie：移除现有 `__Host-gg_session` 后按需写回旧快照，
    /// 保留同一 origin 的非会话 cookie。用于持久化失败时把 jar 恢复到与 Keychain 一致的状态。
    func setSessionCookie(_ cookie: StoredCookie?, for origin: Origin) {
        lock.lock()
        defer { lock.unlock() }
        storage[origin] = storage[origin]?.filter { $0.value.name != CookieVault.sessionCookieName }
        if let cookie {
            storage[origin, default: [:]][Self.key(cookie)] = cookie
        }
    }

    /// 只清掉指定 origin 的全部 cookie；不会按名字子串误删其他 domain 的 cookie。
    func clear(origin: Origin) {
        lock.lock()
        defer { lock.unlock() }
        storage[origin] = nil
    }

    private func cookiePathMatches(requestPath: String, cookiePath: String) -> Bool {
        if cookiePath == "/" { return true }
        if requestPath == cookiePath { return true }
        let prefix = cookiePath.hasSuffix("/") ? cookiePath : cookiePath + "/"
        return requestPath.hasPrefix(prefix)
    }
}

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

/// 线程安全的进程内 cookie jar。APIClient 手动附带 Cookie 头并解析 Set-Cookie，
/// 所以每个配置的请求/cookie 命名空间彼此完全隔离，也便于用 mock transport 精确测试。
final class CookieJar: @unchecked Sendable {
    private let lock = NSLock()
    private var storage: [Origin: [String: StoredCookie]] = [:]

    private static func key(_ cookie: StoredCookie) -> String {
        "\(cookie.name)|\(cookie.domain)|\(cookie.path)"
    }

    static func setCookieHeaders(from response: HTTPURLResponse) -> [String] {
        response.allHeaderFields.reduce(into: [String: String]()) { result, pair in
            guard let key = pair.key as? String else { return }
            result[key] = String(describing: pair.value)
        }
        .filter { $0.key.caseInsensitiveCompare("Set-Cookie") == .orderedSame }
        .map(\.value)
    }

    /// 解析响应里的 Set-Cookie。只接受 host-only（domain 不含前导点且必须等于
    /// URL host）cookie；`__Host-` 还必须 Secure + Path=/，防止 cookie tossing。
    func ingest(response: HTTPURLResponse) {
        guard let url = response.url else { return }
        ingest(setCookieHeaders: Self.setCookieHeaders(from: response), for: url)
    }

    /// 供会话流程延迟提交 Set-Cookie：只有调用方确认响应仍属当前代际后才写入。
    func ingest(setCookieHeaders: [String], for url: URL) {
        guard let origin = Origin(url: url), !setCookieHeaders.isEmpty else { return }
        let parsed = HTTPCookie.cookies(
            withResponseHeaderFields: ["Set-Cookie": setCookieHeaders.joined(separator: ", ")],
            for: url
        )
        for cookie in parsed {
            ingest(cookie: cookie, for: origin)
        }
    }

    private func ingest(cookie: HTTPCookie, for origin: Origin) {
        let name = cookie.name
        let domain = cookie.domain.lowercased()
        let path = cookie.path.isEmpty ? "/" : cookie.path
        let value = cookie.value

        guard !name.isEmpty, name.count <= 128,
              !domain.hasPrefix("."), domain == origin.host,
              path.hasPrefix("/"),
              value.count <= 8192
        else { return }

        // 明确加密的 cookie 不能来自非 HTTPS 响应。
        if cookie.isSecure && !origin.isSecure { return }

        if name.hasPrefix("__Host-") {
            guard cookie.isSecure, path == "/", domain == origin.host else { return }
        }

        let expired = value.isEmpty || (cookie.expiresDate.map { $0 <= Date() } ?? false)
        let stored = StoredCookie(
            name: name,
            value: value,
            domain: domain,
            path: path,
            expiresAt: cookie.expiresDate,
            secure: cookie.isSecure,
            httpOnly: cookie.isHTTPOnly
        )
        lock.lock()
        defer { lock.unlock() }
        if expired {
            storage[origin]?[Self.key(stored)] = nil
        } else {
            storage[origin, default: [:]][Self.key(stored)] = stored
        }
    }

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

    func cookies(for origin: Origin) -> [StoredCookie] {
        lock.lock()
        defer { lock.unlock() }
        let cookies = storage[origin] ?? [:]
        return cookies.values.sorted { $0.name < $1.name }
    }

    func sessionCookie(for origin: Origin) -> StoredCookie? {
        lock.lock()
        defer { lock.unlock() }
        let cookies = storage[origin] ?? [:]
        return cookies.values.first {
            $0.name == CookieVault.sessionCookieName
                && !$0.value.isEmpty
                && ($0.expiresAt.map { $0 > Date() } ?? true)
        }
    }

    func set(_ cookie: StoredCookie, for origin: Origin) {
        lock.lock()
        defer { lock.unlock() }
        storage[origin, default: [:]][Self.key(cookie)] = cookie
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

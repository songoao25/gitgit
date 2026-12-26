import Foundation

/// 线上接口的 URL 拼装。base 一律由 `AppConfiguration` 注入，这里不保存
/// 任何生产地址常量，避免预览/测试路径偷偷回落到生产。
enum APIURL {
    /// 按 JavaScript 的 encodeURIComponent 规则编码。
    ///
    /// 服务端 strictQuery 会检查 ?p= 的值必须严格等于 encodeURIComponent(原值)，
    /// 所以不能直接用 URLComponents 默认的 query 编码（它不会编码 / ? & 等）。
    static func encodeURIComponent(_ value: String) -> String {
        var allowed = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789")
        allowed.insert(charactersIn: "-_.!~*'()")
        return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
    }

    /// GET /api/gh?p=<encodeURIComponent(path)>
    static func ghURL(path: String, base: URL) -> URL? {
        URL(string: base.absoluteString + "/api/gh?p=" + encodeURIComponent(path))
    }

    /// /api/gh 允许的仓库搜索路径，按星标降序。
    static func searchPath(query: String, perPage: Int = 20) -> String {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        let encoded = encodeURIComponent(trimmed)
        return "/search/repositories?q=\(encoded)&sort=stars&order=desc&per_page=\(perPage)"
    }

    static func repoDetailPath(fullName: String) -> String {
        "/repos/\(fullName)"
    }

    static func apiURL(_ path: String, base: URL) -> URL {
        base.appending(path: path)
    }

    static func feedPoolURL(base: URL) -> URL { apiURL("feed.json", base: base) }
    static func freshURL(base: URL) -> URL { apiURL("api/fresh", base: base) }
    /// Feed v1：无 since 取快照，有 since 取该 revision 之后的增量。
    static func feedV1URL(base: URL, since: Int? = nil) -> URL {
        let baseURL = apiURL("api/feed/v1", base: base)
        guard let since else { return baseURL }
        var components = URLComponents(url: baseURL, resolvingAgainstBaseURL: false)
        components?.queryItems = [URLQueryItem(name: "since", value: String(since))]
        return components?.url ?? baseURL
    }
    static func deviceURL(base: URL) -> URL { apiURL("api/auth/device", base: base) }
    static func logoutURL(base: URL) -> URL { apiURL("api/auth/logout", base: base) }

    static func identityURL(base: URL) -> URL {
        var components = URLComponents(url: apiURL("api/auth/me", base: base), resolvingAgainstBaseURL: false)!
        components.queryItems = [URLQueryItem(name: "mode", value: "identity")]
        return components.url!
    }
}

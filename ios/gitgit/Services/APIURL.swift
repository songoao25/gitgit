import Foundation

/// 线上接口的 URL 拼装。单独抽出来，方便用 XCTest 锁住格式。
enum APIURL {
    static let base = APIClient.baseURL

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
    static func ghURL(path: String, base: URL = APIClient.baseURL) -> URL? {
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

    static func apiURL(_ path: String, base: URL = APIClient.baseURL) -> URL {
        base.appending(path: path)
    }

    static var feedPoolURL: URL { apiURL("feed.json") }
    static var freshURL: URL { apiURL("api/fresh") }
    static var deviceURL: URL { apiURL("api/auth/device") }
    static var logoutURL: URL { apiURL("api/auth/logout") }

    static var identityURL: URL {
        var components = URLComponents(url: apiURL("api/auth/me"), resolvingAgainstBaseURL: false)!
        components.queryItems = [URLQueryItem(name: "mode", value: "identity")]
        return components.url!
    }
}

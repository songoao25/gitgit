import Foundation

enum APIError: Error, LocalizedError, Equatable, Sendable {
    case network
    case decoding
    case invalidURL
    case http(status: Int, code: String?)

    var errorDescription: String? { message }

    var message: String {
        switch self {
        case .network:
            return "网络不可用，请检查网络后重试。"
        case .decoding:
            return "服务器返回的数据无法识别。"
        case .invalidURL:
            return "请求地址不正确。"
        case .http(let status, let code):
            return APIClient.message(forCode: code, status: status)
        }
    }
}

extension URLSession {
    /// 和 URLSession.shared 一样用共享 HTTPCookieStorage，但显式放开 cookie 接受策略：
    /// 登录成功的 Set-Cookie（__Host-gg_session）必须能落进共享存储。
    static let gitgit: URLSession = {
        let configuration = URLSessionConfiguration.default
        configuration.httpCookieStorage = .shared
        configuration.httpShouldSetCookies = true
        configuration.httpCookieAcceptPolicy = .always
        return URLSession(configuration: configuration)
    }()
}

struct APIClient: Sendable {
    static let baseURL = URL(string: "https://gitgit.songsong.win")!

    let baseURL: URL
    let session: URLSession

    init(baseURL: URL = APIClient.baseURL, session: URLSession = URLSession.gitgit) {
        self.baseURL = baseURL
        self.session = session
    }

    /// 所有请求都带 x-gitgit-fetch: 1。服务端的 same-origin / privateGetAllowed
    /// 校验在 URLSession 不带 Origin / Sec-Fetch-Site 时认这个头。
    static func request(url: URL, method: String = "GET", jsonObject: [String: String]? = nil) -> URLRequest {
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.timeoutInterval = 25
        request.setValue("1", forHTTPHeaderField: "x-gitgit-fetch")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let jsonObject {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try? JSONSerialization.data(withJSONObject: jsonObject)
        }
        return request
    }

    static func message(forCode code: String?, status: Int) -> String {
        switch code {
        case "rate_limited":
            return "请求太频繁，请稍后再试。"
        case "github_unreachable":
            return "GitHub 暂时无法访问，请稍后再试。"
        case "not_configured":
            return "服务端的登录功能尚未配置。"
        case "device_flow_disabled":
            return "GitHub 应用尚未开启设备码登录。"
        case "expired_token":
            return "设备码已过期，请重新获取。"
        case "access_denied":
            return "已取消 GitHub 授权。"
        case "cross-origin":
            return "请求被服务端拒绝（来源校验失败）。"
        case "bad path", "bad param", "bad request":
            return "请求参数不合法。"
        case "github":
            return "GitHub 没有返回可用的数据。"
        case "scope", "token", "user":
            return "GitHub 登录没能完成，请重试。"
        default:
            if status == 404 { return "没有找到这个仓库。" }
            if status == 429 { return "请求太频繁，请稍后再试。" }
            return "请求失败（HTTP \(status)）。"
        }
    }

    // MARK: - Endpoints

    /// 静态 feed 池（420 条左右）。返回原始 Data 以便写入本地缓存。
    func feedPool() async throws -> (envelope: FeedEnvelope, raw: Data) {
        let request = APIClient.request(url: baseURL.appending(path: "feed.json"))
        let data = try await load(request)
        return (try decode(FeedEnvelope.self, from: data), data)
    }

    /// 分钟级增量（可能为空，partial: true）。
    func freshFeed() async throws -> FeedEnvelope {
        let request = APIClient.request(url: baseURL.appending(path: "api/fresh"))
        return try decode(FeedEnvelope.self, from: try await load(request))
    }

    func searchRepositories(query: String) async throws -> SearchEnvelope {
        let path = APIURL.searchPath(query: query)
        guard let url = APIURL.ghURL(path: path, base: baseURL) else { throw APIError.invalidURL }
        let request = APIClient.request(url: url)
        return try decode(SearchEnvelope.self, from: try await load(request))
    }

    func repoDetail(fullName: String) async throws -> Repo {
        let path = APIURL.repoDetailPath(fullName: fullName)
        guard let url = APIURL.ghURL(path: path, base: baseURL) else { throw APIError.invalidURL }
        let request = APIClient.request(url: url)
        return try decode(Repo.self, from: try await load(request))
    }

    /// 登录态由 __Host-gg_session cookie 决定；这个接口永远 200。
    func identity() async throws -> IdentityEnvelope {
        var components = URLComponents(url: baseURL.appending(path: "api/auth/me"), resolvingAgainstBaseURL: false)!
        components.queryItems = [URLQueryItem(name: "mode", value: "identity")]
        guard let url = components.url else { throw APIError.invalidURL }
        let request = APIClient.request(url: url)
        return try decode(IdentityEnvelope.self, from: try await load(request))
    }

    func deviceStart() async throws -> DeviceStartResponse {
        let request = APIClient.request(
            url: baseURL.appending(path: "api/auth/device"),
            method: "POST",
            jsonObject: ["action": "start"]
        )
        return try decode(DeviceStartResponse.self, from: try await load(request))
    }

    func devicePoll(deviceCode: String) async throws -> DevicePollResponse {
        let request = APIClient.request(
            url: baseURL.appending(path: "api/auth/device"),
            method: "POST",
            jsonObject: ["action": "poll", "device_code": deviceCode]
        )
        return try decode(DevicePollResponse.self, from: try await load(request))
    }

    func logout() async throws -> LogoutResponse {
        let request = APIClient.request(url: baseURL.appending(path: "api/auth/logout"), method: "POST")
        return try decode(LogoutResponse.self, from: try await load(request))
    }

    // MARK: - Transport

    /// 非 2xx 时解析服务端的 {error: "..."}，抛 APIError.http。
    private func load(_ request: URLRequest) async throws -> Data {
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch is CancellationError {
            throw CancellationError()
        } catch let error as URLError where error.code == .cancelled {
            throw CancellationError()
        } catch {
            throw APIError.network
        }
        guard let http = response as? HTTPURLResponse else { throw APIError.network }
        guard (200..<300).contains(http.statusCode) else {
            let code = (try? JSONDecoder().decode(ErrorEnvelope.self, from: data))?.error
            throw APIError.http(status: http.statusCode, code: code)
        }
        return data
    }

    private func decode<T: Decodable>(_ type: T.Type, from data: Data) throws -> T {
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw APIError.decoding
        }
    }
}

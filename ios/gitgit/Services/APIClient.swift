import Foundation

enum APIError: Error, LocalizedError, Equatable, Sendable {
    case network
    case decoding
    case invalidURL
    case crossOriginRedirect
    case http(status: Int, code: String?, retryAfter: TimeInterval? = nil)
    case sessionPersistence

    var errorDescription: String? { message }

    var message: String {
        switch self {
        case .network:
            return "网络不可用，请检查网络后重试。"
        case .decoding:
            return "服务器返回的数据无法识别。"
        case .invalidURL:
            return "请求地址不正确。"
        case .crossOriginRedirect:
            return "请求被重定向到其他站点，已拒绝。"
        case .sessionPersistence:
            return "本机登录凭证保存失败，请重试。"
        case .http(let status, let code, let retryAfter):
            if status == 429 || code == "rate_limited" {
                return RetryPolicy.rateLimitedMessage(retryAfter: retryAfter)
            }
            return APIClient.message(forCode: code, status: status)
        }
    }

    var retryAfter: TimeInterval? {
        if case .http(_, _, let retryAfter) = self { return retryAfter }
        return nil
    }

    var isRateLimited: Bool {
        if case .http(let status, let code, _) = self {
            return status == 429 || code == "rate_limited"
        }
        return false
    }
}

/// APIClient 的传输层抽象。生产用 `URLSessionTransport`；测试用 mock transport
/// 精确控制延迟、乱序、Set-Cookie 与 429 响应，不触网、不会误打生产。
protocol HTTPTransport: Sendable {
    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse)
}

/// 拒绝跨 origin 重定向的 URLSession 代理。
final class RedirectGuard: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    static func allowsRedirect(to url: URL?, baseOrigin: Origin) -> Bool {
        guard let url,
              url.user == nil,
              url.password == nil,
              let origin = Origin(url: url)
        else { return false }
        return origin == baseOrigin
    }

    private let baseOrigin: Origin

    init(baseOrigin: Origin) {
        self.baseOrigin = baseOrigin
    }

    func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void
    ) {
        if Self.allowsRedirect(to: request.url, baseOrigin: baseOrigin) {
            completionHandler(request)
        } else {
            // 返回 nil 表示不跟随：跨 origin 请求不会发出，302 响应本身返回给调用方。
            completionHandler(nil)
        }
    }
}

/// 生产传输层：ephemeral 会话 + 禁用系统 cookie 自动处理（cookie 由 `CookieJar`
/// 按配置手动管理）；跨 origin 重定向在代理里直接拒绝。
final class URLSessionTransport: HTTPTransport, @unchecked Sendable {
    private let session: URLSession
    private let redirectGuard: RedirectGuard

    init(configuration: AppConfiguration) {
        let guardObject = RedirectGuard(baseOrigin: configuration.origin)
        let sessionConfiguration = URLSessionConfiguration.ephemeral
        sessionConfiguration.httpShouldSetCookies = false
        sessionConfiguration.httpCookieAcceptPolicy = .never
        sessionConfiguration.httpCookieStorage = nil
        sessionConfiguration.urlCache = nil
        sessionConfiguration.requestCachePolicy = .reloadIgnoringLocalCacheData
        sessionConfiguration.timeoutIntervalForRequest = 25
        sessionConfiguration.timeoutIntervalForResource = 60
        self.redirectGuard = guardObject
        self.session = URLSession(
            configuration: sessionConfiguration,
            delegate: guardObject,
            delegateQueue: nil
        )
    }

    deinit {
        session.invalidateAndCancel()
    }

    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw APIError.network }
        return (data, http)
    }
}

/// 会话接口的延迟 cookie 响应：SessionStore 只在代际仍匹配、且语义上接受该响应时
/// 才通过 `SessionGate` 提交 Set-Cookie，避免取消/登出后的迟到响应改写当前会话。
struct SessionResponse<Value: Sendable>: Sendable {
    let value: Value
    let setCookieHeaders: [String]
    let responseURL: URL
    let requestCredentials: RequestCredentials
}

struct APIClient: Sendable {
    let configuration: AppConfiguration
    let cookieJar: CookieJar
    /// 与 SessionStore 共享的会话代际/凭证 CAS 协调器。
    let sessionGate: SessionGate
    private let transport: any HTTPTransport

    var baseURL: URL { configuration.baseURL }

    init(configuration: AppConfiguration, transport: (any HTTPTransport)? = nil) {
        self.configuration = configuration
        let jar = CookieJar()
        self.cookieJar = jar
        self.sessionGate = SessionGate(jar: jar, origin: configuration.origin)
        self.transport = transport ?? URLSessionTransport(configuration: configuration)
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
        let request = APIClient.request(url: APIURL.feedPoolURL(base: baseURL))
        let data = try await load(request)
        return (try decode(FeedEnvelope.self, from: data), data)
    }

    /// 分钟级增量（可能为空，partial: true）。
    func freshFeed() async throws -> FeedEnvelope {
        let request = APIClient.request(url: APIURL.freshURL(base: baseURL))
        return try decode(FeedEnvelope.self, from: try await load(request))
    }

    /// 原始增量响应字节，供 FeedStore 按 fresh 契约做结构/时间校验。
    func freshFeedRaw() async throws -> Data {
        let request = APIClient.request(url: APIURL.freshURL(base: baseURL))
        return try await load(request)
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
    /// 直接调用版只用于契约探测/隔离测试；App 的 SessionStore 走延迟提交版本。
    func identity() async throws -> IdentityEnvelope {
        let response = try await identityWithCookies()
        _ = sessionGate.applyAuthResponseCookies(
            setCookieHeaders: response.setCookieHeaders,
            responseURL: response.responseURL,
            sent: response.requestCredentials
        )
        return response.value
    }

    func deviceStart() async throws -> DeviceStartResponse {
        let response = try await deviceStartWithCookies()
        _ = sessionGate.applyAuthResponseCookies(
            setCookieHeaders: response.setCookieHeaders,
            responseURL: response.responseURL,
            sent: response.requestCredentials
        )
        return response.value
    }

    func devicePoll(deviceCode: String) async throws -> DevicePollResponse {
        let response = try await devicePollWithCookies(deviceCode: deviceCode)
        _ = sessionGate.applyAuthResponseCookies(
            setCookieHeaders: response.setCookieHeaders,
            responseURL: response.responseURL,
            sent: response.requestCredentials
        )
        return response.value
    }

    func logout() async throws -> LogoutResponse {
        let response = try await logoutWithCookies()
        _ = sessionGate.applyAuthResponseCookies(
            setCookieHeaders: response.setCookieHeaders,
            responseURL: response.responseURL,
            sent: response.requestCredentials
        )
        return response.value
    }

    // MARK: - Session endpoints with deferred cookie commit

    /// `cookieOverride` 只用于设备码确认：用隔离的 provisional cookie 发 identity 请求。
    func identityWithCookies(cookieOverride: String? = nil) async throws -> SessionResponse<IdentityEnvelope> {
        let request = APIClient.request(url: APIURL.identityURL(base: baseURL))
        return try await loadSession(request, as: IdentityEnvelope.self, cookieOverride: cookieOverride)
    }

    func deviceStartWithCookies() async throws -> SessionResponse<DeviceStartResponse> {
        let request = APIClient.request(
            url: APIURL.deviceURL(base: baseURL),
            method: "POST",
            jsonObject: ["action": "start"]
        )
        return try await loadSession(request, as: DeviceStartResponse.self)
    }

    func devicePollWithCookies(deviceCode: String) async throws -> SessionResponse<DevicePollResponse> {
        let request = APIClient.request(
            url: APIURL.deviceURL(base: baseURL),
            method: "POST",
            jsonObject: ["action": "poll", "device_code": deviceCode]
        )
        return try await loadSession(request, as: DevicePollResponse.self)
    }

    func logoutWithCookies() async throws -> SessionResponse<LogoutResponse> {
        let request = APIClient.request(url: APIURL.logoutURL(base: baseURL), method: "POST")
        return try await loadSession(request, as: LogoutResponse.self)
    }

    private func loadSession<T: Decodable & Sendable>(
        _ request: URLRequest,
        as type: T.Type,
        cookieOverride: String? = nil
    ) async throws -> SessionResponse<T> {
        let (data, http, credentials) = try await perform(request, cookieOverride: cookieOverride)
        if let error = error(for: http, data: data) { throw error }
        let value = try decode(T.self, from: data)
        return SessionResponse(
            value: value,
            setCookieHeaders: CookieJar.setCookieHeaders(from: http),
            responseURL: http.url ?? request.url ?? baseURL,
            requestCredentials: credentials
        )
    }

    // MARK: - Transport

    /// 普通 API（feed / fresh / 搜索 / 详情）响应可能附带会话轮换 cookie
    /// （gh.js 登录态在 200/404/429 上都会 attachGate）。这里统一经 SessionGate 做
    /// 代际与当前凭证 CAS；错误响应也先提交合法轮换再抛出，避免丢轮换。
    private func load(_ originalRequest: URLRequest) async throws -> Data {
        let (data, http, credentials) = try await perform(originalRequest)
        let commit = sessionGate.commitNonSessionCookies(
            setCookieHeaders: CookieJar.setCookieHeaders(from: http),
            responseURL: http.url ?? originalRequest.url ?? baseURL,
            sent: credentials
        )
        if case .persistenceFailed = commit {
            throw APIError.sessionPersistence
        }
        if case .applied(_, let persistencePending) = commit, persistencePending != nil {
            throw APIError.sessionPersistence
        }
        if let error = error(for: http, data: data) { throw error }
        return data
    }

    /// 所有请求先校验 origin，再附带当前 origin 的 cookie；响应只接受配置 origin，
    /// 跨 origin 重定向直接拒绝。这里不写 cookie，由 `load` 或 SessionStore 经
    /// `SessionGate` 在代际/凭证校验后提交。
    private func perform(
        _ originalRequest: URLRequest,
        cookieOverride: String? = nil
    ) async throws -> (Data, HTTPURLResponse, RequestCredentials) {
        guard let url = originalRequest.url,
              let requestOrigin = Origin(url: url),
              requestOrigin == configuration.origin
        else { throw APIError.invalidURL }

        let credentials = sessionGate.prepareRequest(for: url, cookieOverride: cookieOverride)
        var request = originalRequest
        if let cookie = credentials.cookieHeader {
            request.setValue(cookie, forHTTPHeaderField: "Cookie")
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await transport.send(request)
        } catch is CancellationError {
            throw CancellationError()
        } catch let error as URLError where error.code == .cancelled {
            throw CancellationError()
        } catch let error as APIError {
            throw error
        } catch {
            throw APIError.network
        }
        guard let http = response as? HTTPURLResponse else { throw APIError.network }

        // 即使传输层没有拦住重定向，这里也拒绝跨 origin 的最终响应，且不处理其 Set-Cookie。
        if let responseURL = http.url, Origin(url: responseURL) != configuration.origin {
            throw APIError.crossOriginRedirect
        }
        if (300..<400).contains(http.statusCode) {
            throw APIError.crossOriginRedirect
        }
        return (data, http, credentials)
    }

    /// 非 2xx 统一映射为 APIError（保留 Retry-After / retry_after 契约）。
    private func error(for http: HTTPURLResponse, data: Data) -> APIError? {
        guard !(200..<300).contains(http.statusCode) else { return nil }
        let envelope = try? JSONDecoder().decode(ErrorEnvelope.self, from: data)
        let retryAfter: TimeInterval?
        if http.statusCode == 429 || envelope?.error == "rate_limited" {
            let headerValue = RetryPolicy.parseRetryAfter(http.value(forHTTPHeaderField: "Retry-After"))
            let bodyValue = envelope?.retryAfter.map {
                min(max(0, $0), RetryPolicy.maxServerRetryAfter)
            }
            retryAfter = headerValue ?? bodyValue
        } else {
            retryAfter = nil
        }
        return APIError.http(status: http.statusCode, code: envelope?.error, retryAfter: retryAfter)
    }

    private func decode<T: Decodable>(_ type: T.Type, from data: Data) throws -> T {
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw APIError.decoding
        }
    }
}

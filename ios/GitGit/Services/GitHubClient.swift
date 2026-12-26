import Foundation

enum APIError: LocalizedError {
    case message(String)
    var errorDescription: String? {
        switch self { case .message(let s): return s }
    }
}

final class GitHubClient {
    static let shared = GitHubClient()
    private let session: URLSession
    private let decoder = JSONDecoder()

    init() {
        let cfg = URLSessionConfiguration.default
        cfg.timeoutIntervalForRequest = 20
        cfg.waitsForConnectivity = true
        cfg.urlCache = URLCache(memoryCapacity: 32_000_000, diskCapacity: 200_000_000)
        session = URLSession(configuration: cfg)
    }

    var token: String? { KeychainStore.readToken() }

    func get<T: Decodable>(_ path: String, as type: T.Type = T.self) async throws -> T {
        try await send(path, method: "GET", body: nil, as: type)
    }

    func send<T: Decodable>(_ path: String, method: String, body: Data?, as type: T.Type) async throws -> T {
        let data = try await raw(path, method: method, body: body)
        do { return try decoder.decode(T.self, from: data) }
        catch { throw APIError.message(Copy.t("数据读不出来", "Could not read the response")) }
    }

    func raw(_ path: String, method: String = "GET", body: Data? = nil) async throws -> Data {
        let url: URL
        if path.hasPrefix("https://") {
            guard let u = URL(string: path) else { throw APIError.message("bad url") }
            url = u
        } else {
            guard let u = URL(string: "https://api.github.com" + path) else { throw APIError.message("bad url") }
            url = u
        }
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("gitgit-ios", forHTTPHeaderField: "User-Agent")
        req.setValue("2022-11-28", forHTTPHeaderField: "X-GitHub-Api-Version")
        if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body {
            req.httpBody = body
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        do {
            let (data, resp) = try await session.data(for: req)
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            if code == 401 { throw APIError.message(Copy.t("登录已失效，请重新登录", "Sign-in expired. Please sign in again.")) }
            if code == 403 || code == 429 { throw APIError.message(Copy.t("GitHub 额度用完了，稍后再试", "GitHub rate limit hit. Try later.")) }
            if code == 404 { throw APIError.message(Copy.t("找不到这个内容", "Not found")) }
            if code >= 400 { throw APIError.message(Copy.t("GitHub 暂时不可用", "GitHub is unavailable")) }
            return data
        } catch let err as APIError {
            throw err
        } catch {
            return try await proxy(path: path, method: method, body: body)
        }
    }

    func empty(_ path: String, method: String) async throws {
        _ = try await raw(path, method: method, body: Data())
    }

    func exists(_ path: String) async -> Bool {
        guard let url = URL(string: "https://api.github.com" + path) else { return false }
        var req = URLRequest(url: url)
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("gitgit-ios", forHTTPHeaderField: "User-Agent")
        if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        guard let (_, resp) = try? await session.data(for: req) else { return false }
        return (resp as? HTTPURLResponse)?.statusCode == 204
    }

    private func proxy(path: String, method: String, body: Data?) async throws -> Data {
        guard method == "GET", path.hasPrefix("/") else {
            throw APIError.message(Copy.t("网络不通，请检查连接", "Network unavailable"))
        }
        var comps = URLComponents(string: "https://gitgit.songsong.win/api/gh")!
        comps.queryItems = [URLQueryItem(name: "p", value: path)]
        var req = URLRequest(url: comps.url!)
        req.setValue("1", forHTTPHeaderField: "X-Gitgit-Fetch")
        req.setValue("gitgit-ios", forHTTPHeaderField: "User-Agent")
        let (data, resp) = try await session.data(for: req)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        if code >= 400 { throw APIError.message(Copy.t("网络不通，请检查连接", "Network unavailable")) }
        return data
    }

    func siteJSON<T: Decodable>(_ path: String, method: String = "GET", body: Data? = nil, as type: T.Type) async throws -> T {
        guard let url = URL(string: "https://gitgit.songsong.win" + path) else { throw APIError.message("bad url") }
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("1", forHTTPHeaderField: "X-Gitgit-Fetch")
        req.setValue("gitgit-ios", forHTTPHeaderField: "User-Agent")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body {
            req.httpBody = body
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let (data, resp) = try await session.data(for: req)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        if code >= 400 {
            throw APIError.message(Copy.t("请求失败，请稍后重试", "Request failed. Try again."))
        }
        return try decoder.decode(T.self, from: data)
    }
}

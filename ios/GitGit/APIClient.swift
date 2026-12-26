import Foundation

enum APIError: LocalizedError, Equatable {
    case badURL
    case http(Int, String)
    case decoding
    case offline
    case unauthorized
    case rateLimited
    case message(String)

    var errorDescription: String? {
        switch self {
        case .badURL: return "地址无效"
        case .http(_, let m): return m
        case .decoding: return "数据格式不对"
        case .offline: return "网络不可用"
        case .unauthorized: return "请先登录 GitHub"
        case .rateLimited: return "请求太频繁，稍后再试"
        case .message(let m): return m
        }
    }
}

final class APIClient {
    static let shared = APIClient()

    let siteHosts = [
        "https://gitgit.songsong.win",
        "https://gitgit.pages.dev",
    ]
    let github = "https://api.github.com"
    private(set) var siteBase = "https://gitgit.pages.dev"
    private let session: URLSession
    var token: String?

    init(session: URLSession? = nil) {
        if let session {
            self.session = session
        } else {
            let cfg = URLSessionConfiguration.default
            cfg.httpCookieAcceptPolicy = .always
            cfg.httpShouldSetCookies = true
            cfg.httpCookieStorage = .shared
            cfg.timeoutIntervalForRequest = 20
            cfg.waitsForConnectivity = true
            self.session = URLSession(configuration: cfg)
        }
        self.token = KeychainStore.loadToken()
    }

    func resolveSite() async {
        for host in siteHosts {
            if await pingFeed(host) {
                siteBase = host
                return
            }
        }
    }

    private func pingFeed(_ host: String) async -> Bool {
        guard let url = URL(string: host + "/feed.json") else { return false }
        var req = URLRequest(url: url)
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.setValue(ua, forHTTPHeaderField: "User-Agent")
        do {
            let (data, resp) = try await session.data(for: req)
            guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { return false }
            return (try? FeedParser.decode(data)) != nil
        } catch {
            return false
        }
    }

    var ua: String {
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) gitgit-ios/1.0"
    }

    func loadFeed() async throws -> (FeedDocument, Data, String) {
        await resolveSite()
        let urls = [
            siteBase + "/feed.json",
            "https://gitgit.pages.dev/feed.json",
            "https://raw.githubusercontent.com/songoao25/gitgit/main/site/feed.json",
        ]
        var last: Error = APIError.offline
        for raw in urls {
            do {
                let data = try await getData(raw, github: raw.contains("api.github.com") || raw.contains("raw.githubusercontent.com"))
                let doc = try FeedParser.decode(data)
                if !doc.items.isEmpty { return (doc, data, raw) }
            } catch {
                last = error
            }
        }
        throw last
    }

    func startDeviceFlow() async throws -> DeviceStart {
        await resolveSite()
        if let start = try? await postSite("/api/auth/ios", body: ["action": "start"], as: DeviceStart.self) {
            return start
        }
        return try await postSite("/api/auth/device", body: ["action": "start"], as: DeviceStart.self)
    }

    func pollDeviceFlow(deviceCode: String, preferIOS: Bool) async throws -> DevicePoll {
        let path = preferIOS ? "/api/auth/ios" : "/api/auth/device"
        do {
            return try await postSite(path, body: ["action": "poll", "device_code": deviceCode], as: DevicePoll.self)
        } catch APIError.http(let code, _) where preferIOS && (code == 404 || code == 405) {
            return try await postSite("/api/auth/device", body: ["action": "poll", "device_code": deviceCode], as: DevicePoll.self)
        }
    }

    func me() async throws -> MeResponse {
        try await getSite("/api/auth/me?mode=identity", as: MeResponse.self, privateGet: true)
    }

    func searchRepos(_ q: String) async throws -> [GitHubRepo] {
        let encoded = q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? q
        if let res: SearchRepos = try? await getGitHub("/search/repositories?q=\(encoded)&per_page=20", as: SearchRepos.self) {
            return res.items
        }
        let path = "/search/repositories?q=\(encoded)&per_page=20"
        let p = path.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? path
        let res: SearchRepos = try await getSite("/api/gh?p=\(p)", as: SearchRepos.self, privateGet: true)
        return res.items
    }

    func searchUsers(_ q: String) async throws -> [SearchUser] {
        let encoded = q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? q
        if let res: SearchUsers = try? await getGitHub("/search/users?q=\(encoded)&per_page=20", as: SearchUsers.self) {
            return res.items
        }
        let path = "/search/users?q=\(encoded)&per_page=20"
        let p = path.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? path
        let res: SearchUsers = try await getSite("/api/gh?p=\(p)", as: SearchUsers.self, privateGet: true)
        return res.items
    }

    func user(_ login: String) async throws -> GitHubUser {
        if let user: GitHubUser = try? await getGitHub("/users/\(login)", as: GitHubUser.self) {
            return user
        }
        let p = "/users/\(login)".addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? login
        return try await getSite("/api/gh?p=\(p)", as: GitHubUser.self, privateGet: true)
    }

    func userRepos(_ login: String) async throws -> [GitHubRepo] {
        if let repos: [GitHubRepo] = try? await getGitHub("/users/\(login)/repos?per_page=30&sort=updated", as: [GitHubRepo].self) {
            return repos
        }
        let path = "/users/\(login)/repos?per_page=30&sort=updated"
        let p = path.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? path
        return try await getSite("/api/gh?p=\(p)", as: [GitHubRepo].self, privateGet: true)
    }

    func starredRepos(_ login: String) async throws -> [GitHubRepo] {
        if let repos: [GitHubRepo] = try? await getGitHub("/users/\(login)/starred?per_page=30", as: [GitHubRepo].self) {
            return repos
        }
        let path = "/users/\(login)/starred?per_page=30"
        let p = path.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? path
        return try await getSite("/api/gh?p=\(p)", as: [GitHubRepo].self, privateGet: true)
    }

    func readmeHTML(fullName: String) async throws -> String {
        let url = "\(github)/repos/\(fullName)/readme"
        var req = URLRequest(url: URL(string: url)!)
        req.setValue("application/vnd.github.html", forHTTPHeaderField: "Accept")
        req.setValue("gitgit-ios", forHTTPHeaderField: "User-Agent")
        if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        do {
            let (data, resp) = try await session.data(for: req)
            guard let http = resp as? HTTPURLResponse else { throw APIError.offline }
            if http.statusCode == 404 { return "<p>这个仓库没有 README。</p>" }
            if (200..<300).contains(http.statusCode) {
                return String(data: data, encoding: .utf8) ?? ""
            }
        } catch {
            // Fall through to the site proxy when GitHub is unreachable or rate-limited.
        }
        let path = "/repos/\(fullName)/readme"
        let encoded = path.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? path
        guard let proxy = URL(string: siteBase + "/api/gh?p=\(encoded)") else { throw APIError.badURL }
        var preq = URLRequest(url: proxy)
        preq.setValue("application/vnd.github.html", forHTTPHeaderField: "Accept")
        preq.setValue(ua, forHTTPHeaderField: "User-Agent")
        let (pdata, presp) = try await session.data(for: preq)
        guard let phttp = presp as? HTTPURLResponse else { throw APIError.offline }
        if phttp.statusCode == 404 { return "<p>这个仓库没有 README。</p>" }
        guard (200..<300).contains(phttp.statusCode) else { throw APIError.http(phttp.statusCode, "README 加载失败") }
        return String(data: pdata, encoding: .utf8) ?? ""
    }

    func isStarred(_ fullName: String) async -> Bool {
        guard token != nil else { return false }
        do {
            _ = try await githubStatus("/user/starred/\(fullName)", method: "GET")
            return true
        } catch {
            return false
        }
    }

    func setStar(_ fullName: String, starred: Bool) async throws {
        if token != nil {
            let code = try await githubStatus("/user/starred/\(fullName)", method: starred ? "PUT" : "DELETE")
            if code != 204 { throw APIError.http(code, "星标失败") }
            return
        }
        _ = try await postSite("/api/star", body: ["full_name": fullName, "starred": starred], as: OkBox.self)
    }

    func fork(_ fullName: String) async throws {
        if token != nil {
            let code = try await githubStatus("/repos/\(fullName)/forks", method: "POST", body: [:])
            if code != 202 && code != 200 { throw APIError.http(code, "复刻失败") }
            return
        }
        _ = try await postSite("/api/fork", body: ["full_name": fullName], as: OkBox.self)
    }

    func setFollow(_ login: String, following: Bool) async throws {
        if token != nil {
            let code = try await githubStatus("/user/following/\(login)", method: following ? "PUT" : "DELETE")
            if code != 204 { throw APIError.http(code, "关注失败") }
            return
        }
        _ = try await postSite("/api/follow", body: ["login": login, "following": following], as: OkBox.self)
    }

    func comments(repo: String) async throws -> CommentThread {
        let key = repo.lowercased().addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? repo
        return try await getSite("/api/comments?repo=\(key)", as: CommentThread.self, privateGet: false)
    }

    func postComment(repo: String, body: String) async throws {
        _ = try await postSite("/api/comments", body: ["repo": repo.lowercased(), "body": body], as: OkBox.self)
    }

    func reportComment(id: Int) async throws {
        _ = try await postSite("/api/comments", body: ["action": "report", "id": id], as: OkBox.self)
    }

    func translate(_ text: String) async throws -> String {
        let clipped = String(text.prefix(1800))
        if let res = try? await postSite("/api/translate", body: ["text": clipped, "src": "en", "to": "zh-CN"], as: TranslateResponse.self) {
            return res.text
        }
        var comps = URLComponents(string: "https://api.mymemory.translated.net/get")!
        comps.queryItems = [
            URLQueryItem(name: "q", value: clipped),
            URLQueryItem(name: "langpair", value: "en|zh-CN"),
        ]
        struct MM: Codable { struct D: Codable { var translatedText: String? }; var responseData: D? }
        let data = try await getData(comps.url!.absoluteString, github: false)
        let mm = try JSONDecoder().decode(MM.self, from: data)
        guard let out = mm.responseData?.translatedText, !out.isEmpty else { throw APIError.message("翻译失败") }
        return out
    }

    func notifications() async throws -> [NotificationItem] {
        if token != nil {
            struct Raw: Codable {
                var id: String
                var unread: Bool?
                var reason: String?
                var updated_at: String?
                var subject: Sub?
                var repository: Repo?
                struct Sub: Codable { var title: String?; var url: String? }
                struct Repo: Codable { var full_name: String? }
            }
            let raw: [Raw] = try await getGitHub("/notifications?per_page=30", as: [Raw].self)
            return raw.map {
                NotificationItem(
                    id: $0.id,
                    unread: $0.unread,
                    reason: $0.reason,
                    updatedAt: $0.updated_at,
                    title: $0.subject?.title ?? "",
                    repo: $0.repository?.full_name ?? "",
                    htmlUrl: $0.subject?.url
                )
            }
        }
        struct Box: Codable { var items: [NotificationItem]? }
        let box = try await getSite("/api/notifications", as: Box.self, privateGet: true)
        return box.items ?? []
    }

    func loadNews() async throws -> (NewsDocument, Data) {
        await resolveSite()
        let data = try await getData(siteBase + "/api/news", github: false)
        return (try NewsParser.decode(data), data)
    }

    func newsArticle(_ item: NewsItem) async throws -> NewsArticle {
        await resolveSite()
        var comps = URLComponents(string: siteBase + "/api/news")!
        comps.queryItems = [
            URLQueryItem(name: "article", value: item.url),
            URLQueryItem(name: "exp", value: String(item.exp ?? 0)),
            URLQueryItem(name: "sig", value: item.sig ?? ""),
        ]
        let data = try await getData(comps.url!.absoluteString, github: false)
        return try JSONDecoder().decode(NewsArticle.self, from: data)
    }

    func contents(fullName: String, path: String = "") async throws -> [RepoContent] {
        let suffix = path.isEmpty ? "" : "/\(path)"
        return try await githubGet("/repos/\(fullName)/contents\(suffix)", as: [RepoContent].self)
    }

    func branches(fullName: String) async throws -> [RepoBranch] {
        try await githubGet("/repos/\(fullName)/branches?per_page=30", as: [RepoBranch].self)
    }

    func releases(fullName: String) async throws -> [RepoRelease] {
        try await githubGet("/repos/\(fullName)/releases?per_page=20", as: [RepoRelease].self)
    }

    func issues(fullName: String, pulls: Bool) async throws -> [IssueItem] {
        if pulls {
            return try await githubGet("/repos/\(fullName)/pulls?state=open&per_page=30", as: [IssueItem].self)
        }
        let all: [IssueItem] = try await githubGet("/repos/\(fullName)/issues?state=open&per_page=30", as: [IssueItem].self)
        return all.filter { !$0.isPull }
    }

    func issueComments(fullName: String, number: Int) async throws -> [IssueComment] {
        try await githubGet("/repos/\(fullName)/issues/\(number)/comments?per_page=50", as: [IssueComment].self)
    }

    func postIssueComment(fullName: String, number: Int, body: String) async throws {
        _ = try await githubSend("/repos/\(fullName)/issues/\(number)/comments", method: "POST", body: ["body": body])
    }

    func setIssueState(fullName: String, number: Int, open: Bool) async throws {
        _ = try await githubSend("/repos/\(fullName)/issues/\(number)", method: "PATCH", body: ["state": open ? "open" : "closed"])
    }

    func pullDiff(fullName: String, number: Int) async throws -> String {
        try await githubText("/repos/\(fullName)/pulls/\(number)", accept: "application/vnd.github.diff")
    }

    func markNotificationRead(id: String) async throws {
        if token != nil {
            _ = try await githubStatus("/notifications/threads/\(id)", method: "PATCH")
            return
        }
        throw APIError.unauthorized
    }

    func markAllNotificationsRead() async throws {
        if token != nil {
            _ = try await githubSend("/notifications", method: "PUT", body: ["read": true])
            return
        }
        throw APIError.unauthorized
    }

    func searchCode(_ q: String) async throws -> [GitHubRepo] {
        let encoded = q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? q
        struct CodeHit: Codable { var repository: GitHubRepo? }
        struct CodeSearch: Codable { var items: [CodeHit] }
        let res: CodeSearch = try await githubGet("/search/code?q=\(encoded)&per_page=20", as: CodeSearch.self)
        var seen = Set<String>()
        return res.items.compactMap { hit in
            guard let repo = hit.repository, seen.insert(repo.fullName).inserted else { return nil }
            return repo
        }
    }

    func logout() async {
        token = nil
        KeychainStore.deleteToken()
        if let cookies = HTTPCookieStorage.shared.cookies {
            for c in cookies where c.domain.contains("gitgit") || c.domain.contains("songsong") || c.domain.contains("pages.dev") {
                HTTPCookieStorage.shared.deleteCookie(c)
            }
        }
        _ = try? await postSite("/api/auth/logout", body: [:], as: OkBox.self)
    }

    // MARK: - transport

    private struct OkBox: Codable { var ok: Bool? }

    private func getData(_ raw: String, github: Bool) async throws -> Data {
        guard let url = URL(string: raw) else { throw APIError.badURL }
        var req = URLRequest(url: url)
        req.setValue(ua, forHTTPHeaderField: "User-Agent")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        if github, let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        let (data, resp) = try await session.data(for: req)
        try throwIfNeeded(resp, data: data)
        return data
    }

    private func getSite<T: Decodable>(_ path: String, as: T.Type, privateGet: Bool) async throws -> T {
        guard let url = URL(string: siteBase + path) else { throw APIError.badURL }
        var req = URLRequest(url: url)
        req.setValue(ua, forHTTPHeaderField: "User-Agent")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        if privateGet {
            req.setValue(siteBase, forHTTPHeaderField: "Origin")
            req.setValue("1", forHTTPHeaderField: "x-gitgit-fetch")
        }
        let (data, resp) = try await session.data(for: req)
        try throwIfNeeded(resp, data: data)
        do { return try JSONDecoder().decode(T.self, from: data) }
        catch { throw APIError.decoding }
    }

    func postSiteExposed<T: Decodable>(_ path: String, body: [String: Any], as: T.Type) async throws -> T {
        try await postSite(path, body: body, as: T.self)
    }

    private func postSite<T: Decodable>(_ path: String, body: [String: Any], as: T.Type) async throws -> T {
        guard let url = URL(string: siteBase + path) else { throw APIError.badURL }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue(ua, forHTTPHeaderField: "User-Agent")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(siteBase, forHTTPHeaderField: "Origin")
        req.setValue("1", forHTTPHeaderField: "x-gitgit-fetch")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, resp) = try await session.data(for: req)
        if let http = resp as? HTTPURLResponse, http.statusCode == 409,
           let poll = try? JSONDecoder().decode(DevicePoll.self, from: data),
           T.self == DevicePoll.self {
            return poll as! T
        }
        try throwIfNeeded(resp, data: data)
        if T.self == OkBox.self, data.isEmpty { return OkBox(ok: true) as! T }
        do { return try JSONDecoder().decode(T.self, from: data) }
        catch {
            if T.self == OkBox.self { return OkBox(ok: true) as! T }
            throw APIError.decoding
        }
    }

    private func githubGet<T: Decodable>(_ path: String, as: T.Type) async throws -> T {
        do { return try await getGitHub(path, as: T.self) }
        catch {
            if path.hasPrefix("/search/") || path.hasPrefix("/users/") || path.hasPrefix("/repos/") {
                let p = path.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? path
                return try await getSite("/api/gh?p=\(p)", as: T.self, privateGet: true)
            }
            throw error
        }
    }

    private func githubText(_ path: String, accept: String) async throws -> String {
        guard let url = URL(string: github + path) else { throw APIError.badURL }
        var req = URLRequest(url: url)
        req.setValue(accept, forHTTPHeaderField: "Accept")
        req.setValue("gitgit-ios", forHTTPHeaderField: "User-Agent")
        if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        let (data, resp) = try await session.data(for: req)
        try throwIfNeeded(resp, data: data)
        return String(data: data, encoding: .utf8) ?? ""
    }

    @discardableResult
    private func githubSend(_ path: String, method: String, body: [String: Any]) async throws -> Data {
        guard token != nil else { throw APIError.unauthorized }
        guard let url = URL(string: github + path) else { throw APIError.badURL }
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("gitgit-ios", forHTTPHeaderField: "User-Agent")
        req.setValue("Bearer \(token!)", forHTTPHeaderField: "Authorization")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, resp) = try await session.data(for: req)
        try throwIfNeeded(resp, data: data)
        return data
    }

    private func getGitHub<T: Decodable>(_ path: String, as: T.Type) async throws -> T {
        guard let url = URL(string: github + path) else { throw APIError.badURL }
        var req = URLRequest(url: url)
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("gitgit-ios", forHTTPHeaderField: "User-Agent")
        if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        let (data, resp) = try await session.data(for: req)
        try throwIfNeeded(resp, data: data)
        do { return try JSONDecoder().decode(T.self, from: data) }
        catch { throw APIError.decoding }
    }

    @discardableResult
    private func githubStatus(_ path: String, method: String, body: [String: Any]? = nil) async throws -> Int {
        guard let url = URL(string: github + path) else { throw APIError.badURL }
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("gitgit-ios", forHTTPHeaderField: "User-Agent")
        req.setValue("0", forHTTPHeaderField: "Content-Length")
        if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, resp) = try await session.data(for: req)
        guard let http = resp as? HTTPURLResponse else { throw APIError.offline }
        if http.statusCode == 401 { throw APIError.unauthorized }
        if http.statusCode == 404 && method == "GET" { throw APIError.http(404, "not found") }
        if !(200..<300).contains(http.statusCode) && http.statusCode != 404 {
            try throwIfNeeded(resp, data: data)
        }
        return http.statusCode
    }

    private func throwIfNeeded(_ resp: URLResponse, data: Data) throws {
        guard let http = resp as? HTTPURLResponse else { throw APIError.offline }
        if (200..<300).contains(http.statusCode) { return }
        if http.statusCode == 401 { throw APIError.unauthorized }
        if http.statusCode == 429 || http.statusCode == 403 { throw APIError.rateLimited }
        let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["error"] as? String
        throw APIError.http(http.statusCode, msg ?? "请求失败 \(http.statusCode)")
    }
}

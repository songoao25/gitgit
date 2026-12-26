import Foundation
import SwiftUI
import UIKit

@MainActor
final class AppModel: ObservableObject {
    @Published var items: [FeedItem] = []
    @Published var news: [NewsItem] = []
    @Published var selectedNews: NewsItem?
    @Published var channel: Channel = .recommend
    @Published var launchStarted = Date()
    @Published var loading = true
    @Published var errorText: String?
    @Published var sourceLabel = ""
    @Published var user: SessionUser?
    @Published var starred: Set<String> = []
    @Published var watching: Set<String> = []
    @Published var toast: String?
    @Published var showOnboarding = !Persistence.onboarded
    @Published var showSignIn = false
    @Published var chinese = true
    @Published var selected: FeedItem?
    @Published var profileLogin: String?

    let uitest: Bool
    let api = APIClient.shared

    init() {
        let args = ProcessInfo.processInfo.arguments
        uitest = args.contains("-uitest")
        if args.contains("-skipOnboarding") {
            showOnboarding = false
        }
        watching = Set(Persistence.watchLater().map(\.fullName))
        if uitest {
            loadSample(reason: "测试数据")
        }
    }

    var visibleItems: [FeedItem] {
        FeedParser.filter(
            items,
            channel: channel,
            blockedOwners: Persistence.blockedOwners(),
            blockedRepos: Persistence.blockedRepos()
        )
    }

    func bootstrap() async {
        if uitest {
            loadSample(reason: "测试数据")
            loadNewsSample()
            loading = false
            return
        }
        await refreshFeed()
        await refreshNews()
        await refreshIdentity()
        prefetchCovers()
    }

    func refreshNews() async {
        do {
            let (doc, data) = try await api.loadNews()
            news = doc.items
            Persistence.saveNewsCache(data)
        } catch {
            if let cache = Persistence.loadNewsCache(), let doc = try? NewsParser.decode(cache), !doc.items.isEmpty {
                news = doc.items
            } else {
                loadNewsSample()
            }
        }
    }

    func loadNewsSample() {
        if let data = Persistence.bundledNews(), let doc = try? NewsParser.decode(data) {
            news = doc.items
        }
    }

    func prefetchCovers() {
        let urls = visibleItems.prefix(4).compactMap { FeedParser.coverURL(for: $0) }
        Task { await ImageStore.shared.prefetch(urls) }
    }

    func openDeepLink(_ url: URL) {
        let parts: [String]
        if url.scheme == "gitgit" {
            parts = url.pathComponents.filter { $0 != "/" }
            if url.host == "repo", parts.count >= 2 {
                selected = stubRepo("\(parts[0])/\(parts[1])")
            } else if url.host == "user", let login = parts.first {
                profileLogin = login
            } else if parts.count >= 2 {
                selected = stubRepo("\(parts[0])/\(parts[1])")
            }
            return
        }
        guard url.host == "github.com" else { return }
        parts = url.pathComponents.filter { $0 != "/" }
        if parts.count >= 2, FeedParser.validFullName("\(parts[0])/\(parts[1])") {
            selected = items.first(where: { $0.fullName.lowercased() == "\(parts[0])/\(parts[1])".lowercased() })
                ?? stubRepo("\(parts[0])/\(parts[1])")
        } else if parts.count == 1, FeedParser.validLogin(parts[0]) {
            profileLogin = parts[0]
        }
    }

    private func stubRepo(_ full: String) -> FeedItem {
        FeedItem(fullName: full, name: full.split(separator: "/").last.map(String.init), owner: full.split(separator: "/").first.map(String.init), avatar: nil, description: nil, stars: nil, forks: nil, language: nil, topics: nil, license: nil, createdAt: nil, pushedAt: nil, defaultBranch: "main", homepage: nil, channels: nil, hook: full, hookZh: nil, summary: nil, summaryZh: nil, install: nil, media: nil, mediaList: nil)
    }

    func refreshFeed() async {
        loading = items.isEmpty
        errorText = nil
        do {
            let (doc, data, source) = try await api.loadFeed()
            items = doc.items
            Persistence.saveFeedCache(data)
            sourceLabel = source.contains("sample") ? "示例" : "实时"
            loading = false
        } catch {
            if let cache = Persistence.loadFeedCache(), let doc = try? FeedParser.decode(cache), !doc.items.isEmpty {
                items = doc.items
                sourceLabel = "离线缓存"
                errorText = nil
            } else {
                loadSample(reason: "离线示例")
                errorText = items.isEmpty ? (error.localizedDescription) : nil
            }
            loading = false
        }
    }

    func loadSample(reason: String) {
        if let data = Persistence.bundledSample(), let doc = try? FeedParser.decode(data) {
            items = doc.items
            sourceLabel = reason
        }
        loading = false
    }

    func refreshIdentity() async {
        if let token = api.token, !token.isEmpty {
            do {
                let me: GitHubUser = try await {
                    var req = URLRequest(url: URL(string: "https://api.github.com/user")!)
                    req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
                    req.setValue("gitgit-ios", forHTTPHeaderField: "User-Agent")
                    req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
                    let (data, _) = try await URLSession.shared.data(for: req)
                    return try JSONDecoder().decode(GitHubUser.self, from: data)
                }()
                user = SessionUser(id: me.id, login: me.login, avatar: me.avatarUrl)
                return
            } catch { /* fall through to cookie session */ }
        }
        if let me = try? await api.me(), let u = me.user {
            user = u
        }
    }

    func finishOnboarding() {
        Persistence.onboarded = true
        showOnboarding = false
    }

    func toggleStar(_ item: FeedItem) async {
        guard user != nil || api.token != nil else {
            showSignIn = true
            return
        }
        let want = !starred.contains(item.fullName)
        if want { starred.insert(item.fullName) } else { starred.remove(item.fullName) }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        do {
            try await api.setStar(item.fullName, starred: want)
            toast = want ? "已星标" : "已取消星标"
        } catch {
            if want { starred.remove(item.fullName) } else { starred.insert(item.fullName) }
            toast = error.localizedDescription
            if case APIError.unauthorized = error { showSignIn = true }
        }
    }

    func fork(_ item: FeedItem) async {
        guard user != nil || api.token != nil else {
            showSignIn = true
            return
        }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        do {
            try await api.fork(item.fullName)
            toast = "已复刻"
        } catch {
            toast = error.localizedDescription
            if case APIError.unauthorized = error { showSignIn = true }
        }
    }

    func toggleWatch(_ item: FeedItem) {
        let on = Persistence.toggleWatch(item)
        if on { watching.insert(item.fullName) } else { watching.remove(item.fullName) }
        toast = on ? "已加入稍后看" : "已移出稍后看"
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    func hide(_ item: FeedItem) {
        Persistence.block(repo: item.fullName)
        items.removeAll { $0.fullName == item.fullName }
        toast = "已隐藏这个仓库"
    }

    func block(owner: String) {
        Persistence.block(owner: owner)
        items.removeAll { $0.ownerLogin.lowercased() == owner.lowercased() }
        toast = "已屏蔽 \(owner)"
    }

    func signOut() async {
        await api.logout()
        user = nil
        starred = []
        toast = "已退出"
    }
}

import Foundation
import SwiftUI
import UIKit
import UserNotifications
import WidgetKit

@MainActor
final class AppModel: ObservableObject {
    @Published var channel: FeedChannel = .recommend
    @Published var items: [RepoItem] = []
    @Published var index: Int = 0
    @Published var loading = false
    @Published var errorText: String?
    @Published var me: GHUser?
    @Published var starred: Set<String> = []
    @Published var later: [RepoItem] = []
    @Published var history: [RepoItem] = []
    @Published var blockedUsers: Set<String> = []
    @Published var blockedAuthors: Set<String> = []
    @Published var toast: String?
    @Published var unread = 0
    @Published var showLogin = false
    @Published var openedRepo: RepoItem?
    @Published var themeOverride: String = UserDefaults.standard.string(forKey: "gg.theme") ?? "system"

    let api = GitHubClient.shared
    private let poolKey = "gg.feed.pool"
    private let laterKey = "gg.later"
    private let historyKey = "gg.history"
    private let blockUserKey = "gg.block.users"
    private let blockAuthorKey = "gg.block.authors"

    var current: RepoItem? {
        guard items.indices.contains(index) else { return nil }
        return items[index]
    }

    var preferredScheme: ColorScheme? {
        switch themeOverride {
        case "light": return .light
        case "dark": return .dark
        default: return nil
        }
    }

    init() {
        later = loadItems(laterKey)
        history = loadItems(historyKey)
        blockedUsers = Set(UserDefaults.standard.stringArray(forKey: blockUserKey) ?? [])
        blockedAuthors = Set(UserDefaults.standard.stringArray(forKey: blockAuthorKey) ?? [])
        if let data = UserDefaults.standard.data(forKey: poolKey),
           let pool = try? JSONDecoder().decode(FeedPool.self, from: data) {
            items = pool.items
        }
    }

    func bootstrap() async {
        await refreshMe()
        await loadFeed()
        await refreshUnread()
        WidgetCenter.shared.reloadAllTimelines()
        persistWidgetSnapshot()
    }

    func open(url: URL) async {
        guard let fullName = Self.repoFullName(from: url) else { return }
        do {
            let repo: GHRepo = try await api.get("/repos/\(fullName)")
            openedRepo = RepoItem(repo: repo)
        } catch {
            toast = error.localizedDescription
        }
    }

    static func repoFullName(from url: URL) -> String? {
        if url.scheme == "gitgit" {
            if url.host == "share" {
                let raw = URLComponents(url: url, resolvingAgainstBaseURL: false)?
                    .queryItems?.first(where: { $0.name == "u" })?.value
                if let raw, let inner = URL(string: raw) { return repoFullName(from: inner) }
                return repoFullName(fromPath: raw ?? "")
            }
            if url.host == "repo" {
                return repoFullName(fromPath: url.path)
            }
            return repoFullName(fromPath: url.path)
        }
        if let host = url.host?.lowercased(), host == "github.com" || host == "www.github.com" {
            return repoFullName(fromPath: url.path)
        }
        if url.host == "gitgit.songsong.win" {
            let repo = URLComponents(url: url, resolvingAgainstBaseURL: false)?
                .queryItems?.first(where: { $0.name == "repo" })?.value
            return repoFullName(fromPath: repo ?? "")
        }
        return nil
    }

    private static func repoFullName(fromPath path: String) -> String? {
        let parts = path.split(separator: "/").map(String.init).filter { !$0.isEmpty }
        guard parts.count >= 2 else { return nil }
        let owner = parts[0]
        let repo = parts[1].replacingOccurrences(of: ".git", with: "")
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_."))
        guard owner.unicodeScalars.allSatisfy({ allowed.contains($0) }),
              repo.unicodeScalars.allSatisfy({ allowed.contains($0) }),
              !owner.isEmpty, !repo.isEmpty else { return nil }
        return "\(owner)/\(repo)"
    }

    func loadFeed() async {
        loading = items.isEmpty
        errorText = nil
        do {
            let pool = try await fetchPool()
            if let data = try? JSONEncoder().encode(pool) {
                UserDefaults.standard.set(data, forKey: poolKey)
            }
            applyChannel(pool.items)
        } catch {
            if items.isEmpty { errorText = error.localizedDescription }
        }
        loading = false
    }

    func applyChannel(_ pool: [RepoItem]? = nil) {
        let source = pool ?? items
        var next = source.filter { item in
            if blockedAuthors.contains(item.ownerLogin.lowercased()) { return false }
            if channel == .recommend || channel == .following { return true }
            return (item.channels ?? []).contains(channel.rawValue)
        }
        if channel == .following, let me {
            next = source.filter { ($0.owner ?? "").lowercased() != me.login.lowercased() }
        }
        next.sort { ($0.score ?? 0) > ($1.score ?? 0) }
        items = next
        index = 0
        persistWidgetSnapshot()
    }

    func move(_ delta: Int) {
        let n = index + delta
        guard items.indices.contains(n) else { return }
        index = n
        remember(items[n])
        persistWidgetSnapshot()
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    func remember(_ item: RepoItem) {
        history.removeAll { $0.ident == item.ident }
        history.insert(item, at: 0)
        if history.count > 80 { history = Array(history.prefix(80)) }
        saveItems(history, historyKey)
    }

    func toggleLater(_ item: RepoItem) {
        if later.contains(where: { $0.ident == item.ident }) {
            later.removeAll { $0.ident == item.ident }
        } else {
            later.insert(item, at: 0)
            toast = Copy.watchLaterDone
        }
        saveItems(later, laterKey)
        persistWidgetSnapshot()
    }

    func toggleStar(_ item: RepoItem) async {
        guard api.token != nil else { showLogin = true; return }
        let key = item.ident
        let want = !starred.contains(key)
        do {
            if want {
                try await api.empty("/user/starred/\(item.full_name)", method: "PUT")
                starred.insert(key)
            } else {
                try await api.empty("/user/starred/\(item.full_name)", method: "DELETE")
                starred.remove(key)
            }
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        } catch {
            toast = error.localizedDescription
        }
    }

    func fork(_ item: RepoItem) async {
        guard api.token != nil else { showLogin = true; return }
        do {
            _ = try await api.raw("/repos/\(item.full_name)/forks", method: "POST", body: Data("{}".utf8))
            toast = Copy.t("已复刻", "Forked")
        } catch {
            toast = error.localizedDescription
        }
    }

    func toggleFollow(_ login: String) async -> Bool {
        guard api.token != nil else { showLogin = true; return false }
        do {
            let following = await api.exists("/user/following/\(login)")
            if following {
                try await api.empty("/user/following/\(login)", method: "DELETE")
            } else {
                try await api.empty("/user/following/\(login)", method: "PUT")
            }
            return !following
        } catch {
            toast = error.localizedDescription
            return false
        }
    }

    func refreshMe() async {
        guard api.token != nil else { me = nil; starred = []; return }
        do {
            me = try await api.get("/user")
            if let repos: [GHRepo] = try? await api.get("/user/starred?per_page=100") {
                starred = Set(repos.map { $0.full_name.lowercased() })
            }
        } catch {
            me = nil
        }
    }

    func refreshUnread() async {
        guard api.token != nil else { unread = 0; return }
        if let notes: [GHNotification] = try? await api.get("/notifications?per_page=50") {
            unread = notes.filter(\.unread).count
            await scheduleLocalNoticeIfNeeded(notes)
        }
    }

    func signOut() {
        KeychainStore.deleteToken()
        me = nil
        starred = []
        unread = 0
    }

    func blockUser(_ login: String) {
        blockedUsers.insert(login.lowercased())
        UserDefaults.standard.set(Array(blockedUsers), forKey: blockUserKey)
        toast = Copy.blocked
    }

    func blockAuthor(_ login: String) {
        blockedAuthors.insert(login.lowercased())
        UserDefaults.standard.set(Array(blockedAuthors), forKey: blockAuthorKey)
        applyChannel()
        toast = Copy.t("已屏蔽，以后不推 TA 的作品", "Blocked. Their repos will stay out of the feed.")
    }

    func setTheme(_ value: String) {
        themeOverride = value
        UserDefaults.standard.set(value, forKey: "gg.theme")
    }

    private func fetchPool() async throws -> FeedPool {
        let urls = [
            "https://raw.githubusercontent.com/songoao25/gitgit/main/site/feed.json",
            "https://gitgit.songsong.win/feed.json",
        ]
        var last: Error = APIError.message(Copy.t("推荐池加载失败", "Could not load the feed"))
        for raw in urls {
            do {
                guard let url = URL(string: raw) else { continue }
                let (data, _) = try await URLSession.shared.data(from: url)
                return try JSONDecoder().decode(FeedPool.self, from: data)
            } catch { last = error }
        }
        throw last
    }

    private func loadItems(_ key: String) -> [RepoItem] {
        guard let data = UserDefaults.standard.data(forKey: key) else { return [] }
        return (try? JSONDecoder().decode([RepoItem].self, from: data)) ?? []
    }

    private func saveItems(_ items: [RepoItem], _ key: String) {
        if let data = try? JSONEncoder().encode(items) {
            UserDefaults.standard.set(data, forKey: key)
        }
    }

    private func persistWidgetSnapshot() {
        let suite = UserDefaults(suiteName: "group.win.songsong.gitgit")
        if let item = current, let data = try? JSONEncoder().encode(item) {
            suite?.set(data, forKey: "widget.item")
        }
        if let data = try? JSONEncoder().encode(Array(later.prefix(8))) {
            suite?.set(data, forKey: "widget.later")
        }
        suite?.set(unread, forKey: "widget.unread")
    }

    private func scheduleLocalNoticeIfNeeded(_ notes: [GHNotification]) async {
        let fresh = notes.filter(\.unread)
        guard let first = fresh.first else { return }
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        if settings.authorizationStatus == .notDetermined {
            _ = try? await center.requestAuthorization(options: [.alert, .badge, .sound])
        }
        let content = UNMutableNotificationContent()
        content.title = first.repository.full_name
        content.body = first.subject.title
        content.sound = .default
        content.badge = NSNumber(value: unread)
        let req = UNNotificationRequest(identifier: "gg.notice.\(first.id)", content: content, trigger: nil)
        try? await center.add(req)
        UIApplication.shared.applicationIconBadgeNumber = unread
    }
}

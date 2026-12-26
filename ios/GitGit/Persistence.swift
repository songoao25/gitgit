import Foundation
import Security

enum Persistence {
    private static let defaults = UserDefaults.standard
    private static let watchKey = "gitgit.watchLater"
    private static let blockOwnerKey = "gitgit.blockedOwners"
    private static let blockRepoKey = "gitgit.blockedRepos"
    private static let onboardKey = "gitgit.onboarded"
    private static let cacheName = "feed-cache.json"

    static var onboarded: Bool {
        get { defaults.bool(forKey: onboardKey) }
        set { defaults.set(newValue, forKey: onboardKey) }
    }

    static func watchLater() -> [FeedItem] {
        guard let data = defaults.data(forKey: watchKey) else { return [] }
        return (try? JSONDecoder().decode([FeedItem].self, from: data)) ?? []
    }

    static func setWatchLater(_ items: [FeedItem]) {
        defaults.set(try? JSONEncoder().encode(items), forKey: watchKey)
    }

    static func toggleWatch(_ item: FeedItem) -> Bool {
        var items = watchLater()
        if let idx = items.firstIndex(where: { $0.fullName == item.fullName }) {
            items.remove(at: idx)
            setWatchLater(items)
            return false
        }
        items.insert(item, at: 0)
        setWatchLater(items)
        return true
    }

    static func isWatching(_ fullName: String) -> Bool {
        watchLater().contains { $0.fullName == fullName }
    }

    static func blockedOwners() -> Set<String> {
        Set(defaults.stringArray(forKey: blockOwnerKey) ?? [])
    }

    static func blockedRepos() -> Set<String> {
        Set(defaults.stringArray(forKey: blockRepoKey) ?? [])
    }

    static func block(owner: String) {
        var s = blockedOwners()
        s.insert(owner.lowercased())
        defaults.set(Array(s), forKey: blockOwnerKey)
    }

    static func block(repo: String) {
        var s = blockedRepos()
        s.insert(repo.lowercased())
        defaults.set(Array(s), forKey: blockRepoKey)
    }

    static func cacheURL() -> URL {
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        return dir.appendingPathComponent(cacheName)
    }

    static func saveFeedCache(_ data: Data) {
        try? data.write(to: cacheURL(), options: .atomic)
    }

    static func loadFeedCache() -> Data? {
        try? Data(contentsOf: cacheURL())
    }

    static func bundledSample() -> Data? {
        Bundle.main.url(forResource: "sample-feed", withExtension: "json").flatMap { try? Data(contentsOf: $0) }
    }

    static func bundledNews() -> Data? {
        Bundle.main.url(forResource: "sample-news", withExtension: "json").flatMap { try? Data(contentsOf: $0) }
    }

    static func saveNewsCache(_ data: Data) {
        let url = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("news-cache.json")
        try? data.write(to: url, options: .atomic)
    }

    static func loadNewsCache() -> Data? {
        let url = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("news-cache.json")
        return try? Data(contentsOf: url)
    }
}

enum KeychainStore {
    private static let service = "win.songsong.gitgit"
    private static let account = "github.token"

    static func saveToken(_ token: String) {
        deleteToken()
        let data = Data(token.utf8)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        SecItemAdd(query as CFDictionary, nil)
    }

    static func loadToken() -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var out: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &out)
        guard status == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func deleteToken() {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
    }
}

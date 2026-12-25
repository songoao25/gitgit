import Foundation
import Security

/// 一份会话 cookie 的快照。HTTPCookieStorage 自己会持久化，但 App 结束后
/// 落盘时机并不完全可控；这里把 __Host-gg_session 再存一份到 Keychain，
/// 下次启动如果 HTTPCookieStorage 里没有它，就还原回去。
struct StoredSessionCookie: Codable, Sendable {
    var name: String
    var value: String
    var domain: String
    var path: String
    var expiresAt: Date?
    var secure: Bool
}

enum CookieVault {
    static let sessionCookieName = "__Host-gg_session"

    private static let service = "win.songsong.gitgit.cookie"
    private static let account = "session"

    static func saveFromSharedStorage(for url: URL) {
        guard let cookie = HTTPCookieStorage.shared.cookies(for: url)?.first(where: { $0.name == sessionCookieName }) else {
            return
        }
        let stored = StoredSessionCookie(
            name: cookie.name,
            value: cookie.value,
            domain: cookie.domain,
            path: cookie.path,
            expiresAt: cookie.expiresDate,
            secure: cookie.isSecure
        )
        write(stored)
    }

    /// 启动时调用：HTTPCookieStorage 里没有会话 cookie 时，从 Keychain 还原。
    static func restoreIfNeeded(for url: URL) {
        let storage = HTTPCookieStorage.shared
        if storage.cookies(for: url)?.contains(where: { $0.name == sessionCookieName }) == true { return }
        guard let stored = read() else { return }
        if let expiresAt = stored.expiresAt, expiresAt < Date() {
            delete()
            return
        }
        var properties: [HTTPCookiePropertyKey: Any] = [
            .name: stored.name,
            .value: stored.value,
            .domain: stored.domain,
            .path: stored.path
        ]
        if let expiresAt = stored.expiresAt { properties[.expires] = expiresAt }
        if stored.secure { properties[.secure] = "TRUE" }
        if let cookie = HTTPCookie(properties: properties) {
            storage.setCookie(cookie)
        }
    }

    static func clear() {
        let storage = HTTPCookieStorage.shared
        for cookie in storage.cookies ?? [] where cookie.name.contains("gg_session") || cookie.name.contains("gg_oauth") {
            storage.deleteCookie(cookie)
        }
        delete()
    }

    // MARK: - Keychain

    private static func baseQuery() -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
    }

    private static func write(_ cookie: StoredSessionCookie) {
        guard let data = try? JSONEncoder().encode(cookie) else { return }
        let query = baseQuery()
        let attributes: [String: Any] = [kSecValueData as String: data]
        let status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            var add = query
            add[kSecValueData as String] = data
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            SecItemAdd(add as CFDictionary, nil)
        }
    }

    private static func read() -> StoredSessionCookie? {
        var query = baseQuery()
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return try? JSONDecoder().decode(StoredSessionCookie.self, from: data)
    }

    private static func delete() {
        SecItemDelete(baseQuery() as CFDictionary)
    }
}

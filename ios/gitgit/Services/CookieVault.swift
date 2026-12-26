import Foundation
import Security

/// 一份 `__Host-gg_session` 的 Keychain 快照。带 origin 与命名空间校验，
/// 只有服务器确认会话有效时才写入；权威匿名/登出时只清当前 origin 的凭证。
struct StoredSessionCookie: Codable, Equatable, Sendable {
    var origin: String
    var name: String
    var value: String
    var domain: String
    var path: String
    var expiresAt: Date?
    var secure: Bool
    var httpOnly: Bool
}

/// 把 Keychain 访问抽象出来：生产用 `SecurityKeychainStore`，测试用内存实现，
/// 从而既不复用全局 account，也能验证预览/测试命名空间不会碰生产 keychain。
protocol KeychainStore: Sendable {
    func read(service: String, account: String) -> Data?
    func write(_ data: Data, service: String, account: String)
    func delete(service: String, account: String)
}

struct SecurityKeychainStore: KeychainStore {
    func read(service: String, account: String) -> Data? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return data
    }

    func write(_ data: Data, service: String, account: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        let attributes: [String: Any] = [kSecValueData as String: data]
        let status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            var add = query
            add[kSecValueData as String] = data
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            _ = SecItemAdd(add as CFDictionary, nil)
        }
    }

    func delete(service: String, account: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        _ = SecItemDelete(query as CFDictionary)
    }
}

/// 会话 cookie 的持久化层。不再使用全局 `HTTPCookieStorage.shared` 或固定
/// keychain account：service 来自 `AppConfiguration.keychainNamespace`，account
/// 包含 origin，restore 时逐项校验 origin/domain/path/Secure/HttpOnly。
///
/// 并发/原子性约定：生产路径里 restore / save / syncRotation / clear 都由
/// `SessionGate` 在持有同一把锁时同步调用，和代际校验、jar 修改、响应 CAS 组成
/// 一个临界区（不跨 await），因此旧代际不会在登出/新登录之后晚写或晚删 Keychain。
/// 直接单线程调用这些方法只用于 `CookieVaultTests` / 诊断。
final class CookieVault: Sendable {
    static let sessionCookieName = "__Host-gg_session"

    let origin: Origin
    let namespace: String
    private let keychain: any KeychainStore
    private let jar: CookieJar

    init(
        origin: Origin,
        namespace: String,
        keychain: any KeychainStore = SecurityKeychainStore(),
        jar: CookieJar
    ) {
        self.origin = origin
        self.namespace = namespace
        self.keychain = keychain
        self.jar = jar
    }

    /// keychain account 按 origin 区分，不同环境再用 service namespace 隔离。
    var account: String {
        "session|\(origin.description)"
    }

    /// jar 里已经有当前 origin 的有效会话就直接用；否则从当前命名空间的 keychain
    /// 还原，并校验它确实属于这个 origin 且符合 `__Host-` 约束。
    func restoreIfNeeded(now: Date = Date()) {
        if jar.sessionCookie(for: origin) != nil { return }
        guard let data = keychain.read(service: namespace, account: account),
              let snapshot = try? JSONDecoder().decode(StoredSessionCookie.self, from: data)
        else { return }

        guard snapshot.origin == origin.description,
              snapshot.name == Self.sessionCookieName,
              snapshot.domain == origin.host,
              snapshot.path == "/",
              snapshot.secure,
              snapshot.httpOnly,
              !snapshot.value.isEmpty,
              snapshot.value.count <= 8192
        else {
            keychain.delete(service: namespace, account: account)
            return
        }
        if let expiresAt = snapshot.expiresAt, expiresAt <= now {
            keychain.delete(service: namespace, account: account)
            return
        }
        jar.set(
            StoredCookie(
                name: snapshot.name,
                value: snapshot.value,
                domain: snapshot.domain,
                path: snapshot.path,
                expiresAt: snapshot.expiresAt,
                secure: snapshot.secure,
                httpOnly: snapshot.httpOnly
            ),
            for: origin
        )
    }

    /// 只在服务端确认会话有效后调用。只有 jar 中确实是当前 origin 的合法
    /// `__Host-gg_session` 才落盘；否则什么也不写。
    func saveFromJar() {
        guard let cookie = jar.sessionCookie(for: origin),
              cookie.name == Self.sessionCookieName,
              cookie.domain == origin.host,
              cookie.path == "/",
              cookie.secure,
              cookie.httpOnly,
              !cookie.value.isEmpty,
              cookie.value.count <= 8192
        else { return }

        let snapshot = StoredSessionCookie(
            origin: origin.description,
            name: cookie.name,
            value: cookie.value,
            domain: cookie.domain,
            path: cookie.path,
            expiresAt: cookie.expiresAt,
            secure: cookie.secure,
            httpOnly: cookie.httpOnly
        )
        guard let data = try? JSONEncoder().encode(snapshot) else { return }
        keychain.write(data, service: namespace, account: account)
    }

    /// 非登录 API 的轮换 cookie 被当前代际 CAS 接受后由 `SessionGate` 在锁内调用：
    /// 只有 keychain 里已经存在已确认会话快照（即用户已登录并持久化过）时才把新值
    /// 同步进 keychain；未确认的 provisional cookie 不会进 jar，也不会触发落盘。
    func syncRotationFromJar() {
        guard keychain.read(service: namespace, account: account) != nil else { return }
        if jar.sessionCookie(for: origin) != nil {
            saveFromJar()
        } else {
            keychain.delete(service: namespace, account: account)
        }
    }

    /// 权威匿名/登出：只清当前 origin 的 cookie 与 keychain 里该 origin 的快照。
    func clear() {
        jar.clear(origin: origin)
        keychain.delete(service: namespace, account: account)
    }
}

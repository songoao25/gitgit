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

/// Keychain 操作结果。显式区分 `notFound` 与 I/O 失败：只有真正的 `notFound`
/// 才能当作“本来就没有”，任何非成功状态都必须向调用方报告，不能假装清除/持久化成功。
enum KeychainError: Error, Equatable, Sendable {
    case readFailed(Int32)
    case writeFailed(Int32)
    case deleteFailed(Int32)
}

enum KeychainReadResult: Equatable, Sendable {
    case found(Data)
    case notFound
    case failure(KeychainError)
}

enum KeychainWriteResult: Equatable, Sendable {
    case written
    case failure(KeychainError)
}

enum KeychainDeleteResult: Equatable, Sendable {
    case deleted
    case notFound
    case failure(KeychainError)
}

/// 把 Keychain 访问抽象出来：生产用 `SecurityKeychainStore`，测试用内存/故障注入实现，
/// 从而既不复用全局 account，也能验证预览/测试命名空间不会碰生产 keychain。
protocol KeychainStore: Sendable {
    func read(service: String, account: String) -> KeychainReadResult
    func write(_ data: Data, service: String, account: String) -> KeychainWriteResult
    func delete(service: String, account: String) -> KeychainDeleteResult
}

struct SecurityKeychainStore: KeychainStore {
    func read(service: String, account: String) -> KeychainReadResult {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        switch status {
        case errSecSuccess:
            guard let data = result as? Data else {
                return .failure(.readFailed(status))
            }
            return .found(data)
        case errSecItemNotFound:
            return .notFound
        default:
            return .failure(.readFailed(status))
        }
    }

    func write(_ data: Data, service: String, account: String) -> KeychainWriteResult {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        let attributes: [String: Any] = [kSecValueData as String: data]
        let updateStatus = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if updateStatus == errSecItemNotFound {
            var add = query
            add[kSecValueData as String] = data
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            let addStatus = SecItemAdd(add as CFDictionary, nil)
            return addStatus == errSecSuccess ? .written : .failure(.writeFailed(addStatus))
        }
        return updateStatus == errSecSuccess ? .written : .failure(.writeFailed(updateStatus))
    }

    func delete(service: String, account: String) -> KeychainDeleteResult {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        let status = SecItemDelete(query as CFDictionary)
        switch status {
        case errSecSuccess:
            return .deleted
        case errSecItemNotFound:
            return .notFound
        default:
            return .failure(.deleteFailed(status))
        }
    }
}

/// 删除失败后覆盖写入同一 Keychain account 的持久失效标记。它必须能覆盖旧快照，
/// 且 `restoreIfNeeded` 解码到它时拒绝还原，从而失败清除不会在冷启动复活旧凭证。
struct InvalidatedSessionMarker: Codable, Equatable, Sendable {
    var invalidatedOrigin: String
    var invalidatedAt: Date
}

enum SessionRestoreResult: Equatable, Sendable {
    case restored
    case nothingToRestore
    /// 快照已过期/非法，或存在失效标记：冷启动不还原，也不会发送旧凭证。
    case invalidated
    /// 读取 Keychain 的 I/O 失败：fail closed，不还原、不清空，调用方应露出可重试错误。
    case failed(KeychainError)
}

enum SessionPersistResult: Equatable, Sendable {
    case persisted
    case nothingToPersist
    case failed(KeychainError)
}

enum CredentialClearResult: Equatable, Sendable {
    /// 确认 Keychain 中已没有该 origin 的快照（删除成功或本来就不存在）。
    case cleared
    /// 物理删除失败，但已写入并确认持久失效标记；冷启动受保护，仍需重试删除。
    case invalidatedPendingDeletion(KeychainError)
    /// 删除与失效标记都失败：无法确认本地凭证已失效，调用方不得当作已退出。
    case failed(KeychainError)
}

enum PersistedJarMatch: Equatable, Sendable {
    case matches
    case mismatch
    case failed(KeychainError)
}

/// 会话 cookie 的持久化层。不再使用全局 `HTTPCookieStorage.shared` 或固定
/// keychain account：service 来自 `AppConfiguration.keychainNamespace`，account
/// 包含 origin，restore 时逐项校验 origin/domain/path/Secure/HttpOnly。
///
/// 并发/原子性约定：生产路径里 restore / save / clear 都由 `SessionGate` 在持有
/// 同一把锁时同步调用，和代际校验、jar 修改、响应 CAS 组成一个临界区（不跨 await），
/// 因此旧代际不会在登出/新登录之后晚写或晚删 Keychain。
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
    @discardableResult
    func restoreIfNeeded(now: Date = Date()) -> SessionRestoreResult {
        if jar.sessionCookie(for: origin) != nil { return .restored }
        switch keychain.read(service: namespace, account: account) {
        case .failure(let error):
            return .failed(error)
        case .notFound:
            return .nothingToRestore
        case .found(let data):
            if (try? JSONDecoder().decode(InvalidatedSessionMarker.self, from: data)) != nil {
                // 失效标记保留在原处，直到删除成功或新登录写回新快照；期间冷启动不还原。
                return .invalidated
            }
            guard let snapshot = try? JSONDecoder().decode(StoredSessionCookie.self, from: data) else {
                // 损坏/未知格式数据不可用，尽力清理但绝不还原。
                _ = keychain.delete(service: namespace, account: account)
                return .invalidated
            }
            guard snapshot.origin == origin.description,
                  snapshot.name == Self.sessionCookieName,
                  snapshot.domain == origin.host,
                  snapshot.path == "/",
                  snapshot.secure,
                  snapshot.httpOnly,
                  !snapshot.value.isEmpty,
                  snapshot.value.count <= 8192
            else {
                _ = keychain.delete(service: namespace, account: account)
                return .invalidated
            }
            if let expiresAt = snapshot.expiresAt, expiresAt <= now {
                _ = keychain.delete(service: namespace, account: account)
                return .invalidated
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
            return .restored
        }
    }

    /// 只在服务端确认会话有效后调用。只有 jar 中确实是当前 origin 的合法
    /// `__Host-gg_session` 才落盘；先读旧快照，相同则无需重写，否则写入并返回确认结果。
    @discardableResult
    func saveFromJar() -> SessionPersistResult {
        guard let cookie = jar.sessionCookie(for: origin),
              cookie.name == Self.sessionCookieName,
              cookie.domain == origin.host,
              cookie.path == "/",
              cookie.secure,
              cookie.httpOnly,
              !cookie.value.isEmpty,
              cookie.value.count <= 8192
        else { return .nothingToPersist }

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
        guard let data = try? JSONEncoder().encode(snapshot) else {
            return .failed(.writeFailed(errSecInternalError))
        }

        // 已落盘且内容一致时无需重写；读取失败则继续尝试写入，由写入结果决定是否确认。
        if case .found(let existingData) = keychain.read(service: namespace, account: account),
           let existing = try? JSONDecoder().decode(StoredSessionCookie.self, from: existingData),
           existing == snapshot {
            return .persisted
        }
        switch keychain.write(data, service: namespace, account: account) {
        case .written:
            return .persisted
        case .failure(let error):
            return .failed(error)
        }
    }

    /// 清除当前 origin 的 Keychain 快照。删除失败时用失效标记覆盖旧快照，
    /// 保证随后冷启动不会还原旧会话；标记写入也失败时返回 `.failed`，绝不冒充成功。
    func clearStoredCredential() -> CredentialClearResult {
        switch keychain.delete(service: namespace, account: account) {
        case .deleted, .notFound:
            return .cleared
        case .failure(let deleteError):
            let marker = InvalidatedSessionMarker(
                invalidatedOrigin: origin.description,
                invalidatedAt: Date()
            )
            guard let markerData = try? JSONEncoder().encode(marker) else {
                return .failed(deleteError)
            }
            switch keychain.write(markerData, service: namespace, account: account) {
            case .written:
                return .invalidatedPendingDeletion(deleteError)
            case .failure:
                return .failed(deleteError)
            }
        }
    }

    /// 权威匿名/登出：只有在确认清除或写入持久失效标记后才清空 jar；
    /// 彻底失败时保留 jar，调用方不得把 UI 切到已退出而冷启动又能还原旧凭证。
    @discardableResult
    func clear() -> CredentialClearResult {
        let result = clearStoredCredential()
        switch result {
        case .cleared, .invalidatedPendingDeletion:
            jar.clear(origin: origin)
        case .failed:
            break
        }
        return result
    }

    /// 校验当前 jar 的有效会话是否与 Keychain 持久化状态一致（用于失败回滚后确认）。
    func persistedStateMatchesJar() -> PersistedJarMatch {
        let jarSession = jar.sessionCookie(for: origin)
        switch keychain.read(service: namespace, account: account) {
        case .failure(let error):
            return .failed(error)
        case .notFound:
            return jarSession == nil ? .matches : .mismatch
        case .found(let data):
            if (try? JSONDecoder().decode(InvalidatedSessionMarker.self, from: data)) != nil {
                return jarSession == nil ? .matches : .mismatch
            }
            guard let snapshot = try? JSONDecoder().decode(StoredSessionCookie.self, from: data),
                  let jarSession
            else { return .mismatch }
            let matches = snapshot.name == jarSession.name
                && snapshot.value == jarSession.value
                && snapshot.domain == jarSession.domain
                && snapshot.path == jarSession.path
                && snapshot.secure == jarSession.secure
                && snapshot.httpOnly == jarSession.httpOnly
                && snapshot.expiresAt == jarSession.expiresAt
            return matches ? .matches : .mismatch
        }
    }
}

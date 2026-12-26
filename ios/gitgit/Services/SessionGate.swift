import Foundation
import Security

/// 一次请求发出时捕获的会话快照，用于响应回来后的 CAS 校验。
struct RequestCredentials: Equatable, Sendable {
    let generation: Int
    let sessionCookieValue: String?
    let cookieHeader: String?
}

enum CookieCommitResult: Equatable, Sendable {
    case applied(sessionChanged: Bool, persistencePending: KeychainError?)
    case noCookies
    case rejectedStaleGeneration
    case rejectedCredentialMismatch
    /// 持久化或清除未确认：轮换写入失败时 jar 回滚到旧会话；服务端已清除会话而本地
    /// 清理/失效标记也失败时 jar 保持清空，绝不回滚已失效凭证；调用方不得当成功。
    case persistenceFailed(KeychainError)
}

enum IdentityCommitResult: Equatable, Sendable {
    case committed(persistenceWarning: KeychainError?)
    case missingSession
    case rejectedStaleGeneration
    case persistenceFailed(KeychainError)
}

enum ConfirmedLoginCommitResult: Equatable, Sendable {
    case committed
    case missingSession
    case rejectedStaleGeneration
    case persistenceFailed(KeychainError)
}

enum ClearSessionResult: Equatable, Sendable {
    case cleared
    case invalidatedPendingDeletion(KeychainError)
    case failed(KeychainError)
    case rejected
}

/// 会话代际、cookie 写入与 Keychain 持久化的唯一协调者，被 `APIClient` 与
/// `SessionStore` 共享。
///
/// 原子性规则：
/// 1. 任何会建立/作废权威会话、或开启新的确认流程的转换都推进 `generation`；
/// 2. 普通 API（feed / fresh / 搜索 / 详情）在发送时捕获 `(generation, 会话 cookie 值)`，
///    响应回来只有代际仍匹配、且 jar 里当前会话 cookie 仍等于发出时的那一份，才允许
///    提交 `Set-Cookie`（包括 gh.js 在 200/404/429 上附带的轮换 cookie）；
/// 3. 代际校验、jar 会话修改、Keychain 持久化/清除都在同一把锁内同步完成
///    （不跨 await 持锁）：旧代际/旧凭证不可能在登出、新登录或更新轮换之后晚写或晚删；
/// 4. 权威匿名 identity 的清除同样走凭证 CAS：同代际里已有更新轮换时，旧匿名响应
///    不会清掉新的 jar/Keychain 会话；
/// 5. 被拒绝的迟到响应没有任何副作用（不清 jar、不删新代际凭证、不写 keychain）；
/// 6. 已登录用户的轮换 cookie 提交后同步 keychain 快照；provisional/未确认 cookie
///    不进 jar，因此不会被普通请求携带，也不会落盘；
/// 7. Keychain I/O 失败不得冒充成功：写入失败时回滚 jar 到旧会话（保持 jar/Keychain 一致）
///    并返回 `.persistenceFailed`；清除失败时先写持久失效标记，仍无法确认时返回
///    `.failed`（登出保留会话由 SessionStore 露出可重试失败态；服务端已清除会话时 jar
///    保持清空且进程内禁止还原旧凭证）。
final class SessionGate: @unchecked Sendable {
    private let lock = NSLock()
    private let jar: CookieJar
    private let origin: Origin
    private weak var vault: CookieVault?
    private var generation = 0

    init(jar: CookieJar, origin: Origin) {
        self.jar = jar
        self.origin = origin
    }

    /// 由 SessionStore 在初始化时挂上当前配置的 CookieVault（弱引用，避免环）。
    func attach(vault: CookieVault) {
        lock.lock()
        self.vault = vault
        lock.unlock()
    }

    var currentGeneration: Int {
        lock.lock()
        defer { lock.unlock() }
        return generation
    }

    @discardableResult
    func advanceGeneration() -> Int {
        lock.lock()
        defer { lock.unlock() }
        generation += 1
        return generation
    }

    /// 发送前捕获请求上下文。显式 `cookieOverride` 仅用于设备码确认：
    /// 用隔离的 provisional cookie 发 identity 请求，不读取也不写入主 jar。
    func prepareRequest(for url: URL, cookieOverride: String? = nil) -> RequestCredentials {
        lock.lock()
        defer { lock.unlock() }
        guard Origin(url: url) == origin else {
            return RequestCredentials(generation: generation, sessionCookieValue: nil, cookieHeader: nil)
        }
        if let cookieOverride {
            return RequestCredentials(
                generation: generation,
                sessionCookieValue: CookieJar.sessionCookieValue(fromCookieHeader: cookieOverride),
                cookieHeader: cookieOverride
            )
        }
        let snapshot = jar.credentialSnapshot(for: url)
        return RequestCredentials(
            generation: generation,
            sessionCookieValue: snapshot.sessionValue,
            cookieHeader: snapshot.cookieHeader
        )
    }

    /// 冷启动/进入“我的”时从 Keychain 还原，并把代际读取放在同一临界区，
    /// 避免与并发轮换的持久化交错。
    func restoreSessionIfNeeded(now: Date) -> SessionRestoreOutcome {
        lock.lock()
        defer { lock.unlock() }
        let result: SessionRestoreResult
        if let vault {
            result = vault.restoreIfNeeded(now: now)
        } else {
            result = jar.sessionCookie(for: origin) != nil ? .restored : .nothingToRestore
        }
        return SessionRestoreOutcome(generation: generation, result: result)
    }

    /// 显式重试清理失败清除留下的 Keychain 快照/失效标记。只允许在 jar 无会话时调用，
    /// 避免与刚建立的新登录会话竞争；不会推进代际。
    func retryClearLocalCredentials() -> ClearSessionResult {
        lock.lock()
        defer { lock.unlock() }
        guard currentSessionValueLocked() == nil else { return .rejected }
        guard let vault else { return .cleared }
        switch vault.clearStoredCredential() {
        case .cleared:
            return .cleared
        case .invalidatedPendingDeletion(let error):
            return .invalidatedPendingDeletion(error)
        case .failed(let error):
            return .failed(error)
        }
    }

    // MARK: - Under-lock helpers

    /// 调用方必须已持有 `lock`。
    private func currentSessionValueLocked() -> String? {
        jar.sessionCookie(for: origin)?.value
    }

    /// 调用方必须已持有 `lock`。清除当前 origin 的 jar 与 Keychain 凭证；
    /// 只有 Keychain 确认清除/失效（或本来没有凭证）才清空 jar，失败时保留 jar。
    /// `invalidatingValue` 用于服务端已清除会话 cookie 时把实际失效值绑定到文件失效标记。
    private func clearSessionLocked(invalidatingValue: String? = nil) -> CredentialClearResult {
        guard let vault else {
            jar.clear(origin: origin)
            return .cleared
        }
        return vault.clear(invalidatingValue: invalidatingValue)
    }

    // MARK: - Ordinary API commits

    /// 普通 API 响应的 Set-Cookie 提交（含非 2xx 错误响应上的轮换 cookie）。
    ///
    /// - 代际不匹配：整份响应丢弃，零副作用；
    /// - 代际匹配但请求发出时没带会话 cookie：忽略会话语义 cookie，避免匿名响应把用户登录；
    /// - 代际匹配且当前 jar 会话值仍等于发出值：提交会话 cookie（及旧名清除等非会话 cookie），
    ///   并在同一临界区内同步 Keychain；轮换持久化失败时回滚 jar 会话并返回
    ///   `.persistenceFailed`，服务端清除会话而本地清理失败时 jar 保持清空并返回失败；
    /// - 代际匹配但 jar 会话值已被同一代际的其他响应轮换/清除：保留 jar 里较新的值，
    ///   只提交非会话 cookie（如旧名清除），不把会话回退到旧值。
    @discardableResult
    func commitNonSessionCookies(
        setCookieHeaders: [String],
        responseURL: URL,
        sent: RequestCredentials,
        now: Date = Date()
    ) -> CookieCommitResult {
        guard Origin(url: responseURL) == origin else { return .rejectedStaleGeneration }
        let updates = CookieJar.parseSetCookies(setCookieHeaders: setCookieHeaders, for: responseURL, now: now)
        guard !updates.isEmpty else { return .noCookies }

        lock.lock()
        defer { lock.unlock() }
        guard sent.generation == generation else { return .rejectedStaleGeneration }

        let sessionUpdates = updates.filter { $0.name == CookieVault.sessionCookieName }
        let otherUpdates = updates.filter { $0.name != CookieVault.sessionCookieName }

        let otherApplied: Bool
        if !otherUpdates.isEmpty {
            jar.apply(otherUpdates, for: origin)
            otherApplied = true
        } else {
            otherApplied = false
        }

        guard !sessionUpdates.isEmpty else {
            return .applied(sessionChanged: false, persistencePending: nil)
        }
        guard let sentValue = sent.sessionCookieValue,
              currentSessionValueLocked() == sentValue else {
            // 匿名请求不注册会话语义 cookie；或同代际已有更新轮换/清除，保留 jar 里的较新值。
            return otherApplied
                ? .applied(sessionChanged: false, persistencePending: nil)
                : .rejectedCredentialMismatch
        }

        let previousSession = jar.sessionCookie(for: origin)
        jar.apply(sessionUpdates, for: origin)
        let newSession = jar.sessionCookie(for: origin)
        let sessionValueChanged = newSession?.value != sentValue

        if newSession == nil {
            guard let vault else {
                return .applied(sessionChanged: true, persistencePending: nil)
            }
            switch vault.clearStoredCredential(invalidatingValue: sentValue) {
            case .cleared:
                return .applied(sessionChanged: true, persistencePending: nil)
            case .invalidatedPendingDeletion(let error):
                return .applied(sessionChanged: true, persistencePending: error)
            case .failed(let error):
                // 服务端已清除会话、本地也未能写入持久失效标记：jar 保持清空，绝不回滚
                // 恢复已被权威判定失效的凭证；vault 已记录进程内失效，调用方收到明确失败。
                return .persistenceFailed(error)
            }
        }

        guard sessionValueChanged else {
            return .applied(sessionChanged: false, persistencePending: nil)
        }
        guard let vault else {
            return .applied(sessionChanged: true, persistencePending: nil)
        }
        switch vault.saveFromJar() {
        case .persisted:
            return .applied(sessionChanged: true, persistencePending: nil)
        case .nothingToPersist:
            jar.setSessionCookie(previousSession, for: origin)
            return .persistenceFailed(.writeFailed(errSecInternalError))
        case .failed(let error):
            jar.setSessionCookie(previousSession, for: origin)
            return .persistenceFailed(error)
        }
    }

    // MARK: - Auth endpoint commits

    /// 认证端点（identity / device / logout）在代际与发送时凭证 CAS 通过后提交响应
    /// cookie，并在会话变化时同步 Keychain。允许匿名请求（sent nil 且 jar 为空）建立会话
    /// （例如契约探测直接调用 devicePoll）；调用方负责语义校验。
    @discardableResult
    func applyAuthResponseCookies(
        setCookieHeaders: [String],
        responseURL: URL,
        sent: RequestCredentials,
        now: Date = Date()
    ) -> Bool {
        guard Origin(url: responseURL) == origin else { return false }
        let updates = CookieJar.parseSetCookies(setCookieHeaders: setCookieHeaders, for: responseURL, now: now)
        lock.lock()
        defer { lock.unlock() }
        guard sent.generation == generation else { return false }
        guard !updates.isEmpty else { return true }
        let current = currentSessionValueLocked()
        let sessionMatches = current == sent.sessionCookieValue
        if sessionMatches {
            let previousSession = jar.sessionCookie(for: origin)
            jar.apply(updates, for: origin)
            let newSession = jar.sessionCookie(for: origin)
            if newSession != nil {
                if newSession?.value != current, let vault {
                    switch vault.saveFromJar() {
                    case .persisted:
                        break
                    case .nothingToPersist, .failed:
                        jar.setSessionCookie(previousSession, for: origin)
                        return false
                    }
                }
            } else if previousSession != nil, let vault {
                switch vault.clearStoredCredential(invalidatingValue: current) {
                case .cleared, .invalidatedPendingDeletion:
                    break
                case .failed:
                    // 服务端响应已清除会话：保持 jar 清空，不回滚旧凭证。
                    return false
                }
            }
        } else {
            // 同代际已有更新轮换/清除：只应用非会话 cookie，不把会话回退到旧值。
            let otherUpdates = updates.filter { $0.name != CookieVault.sessionCookieName }
            if !otherUpdates.isEmpty { jar.apply(otherUpdates, for: origin) }
        }
        return true
    }

    /// identity 返回已登录时的提交：只在代际仍匹配且 jar 当前会话仍等于请求发出时
    /// 那一份时，才应用响应附带的续期/轮换 cookie 并落盘；随后要求 jar 确有有效会话。
    /// 迟到响应或截断/空会话返回 `.missingSession`/`.rejectedStaleGeneration`；
    /// 未确认持久化/清除时返回失败，绝不无确认地报告已提交。
    @discardableResult
    func commitIdentitySignedIn(
        sent: RequestCredentials,
        setCookieHeaders: [String],
        responseURL: URL,
        now: Date = Date()
    ) -> IdentityCommitResult {
        let updates = Origin(url: responseURL) == origin
            ? CookieJar.parseSetCookies(setCookieHeaders: setCookieHeaders, for: responseURL, now: now)
            : []
        lock.lock()
        defer { lock.unlock() }
        guard sent.generation == generation else { return .rejectedStaleGeneration }
        let current = currentSessionValueLocked()
        let casMatches = current == sent.sessionCookieValue
        if casMatches {
            let previousSession = jar.sessionCookie(for: origin)
            if !updates.isEmpty { jar.apply(updates, for: origin) }
            if jar.sessionCookie(for: origin, now: now) != nil {
                // identity 已确认会话有效：续期/轮换直接落盘（即使此前快照缺失）。
                guard let vault else { return .committed(persistenceWarning: nil) }
                switch vault.saveFromJar() {
                case .persisted:
                    return .committed(persistenceWarning: nil)
                case .nothingToPersist:
                    jar.setSessionCookie(previousSession, for: origin)
                    return .persistenceFailed(.writeFailed(errSecInternalError))
                case .failed(let error):
                    // 写入失败：回滚到请求前会话。若旧会话仍与 Keychain 一致，登录本身
                    // 仍成立但本次续期未落盘，返回 warning；否则不得把未确认持久化当成功。
                    jar.setSessionCookie(previousSession, for: origin)
                    guard previousSession != nil else {
                        // 请求前 jar 没有会话（匿名请求收到违约的 signedIn+cookie）：不能
                        // 因“空+空一致”就报 committed，否则 UI 已登录但无任何可用凭证。
                        return .persistenceFailed(error)
                    }
                    switch vault.persistedStateMatchesJar() {
                    case .matches:
                        return .committed(persistenceWarning: error)
                    case .mismatch, .failed:
                        return .persistenceFailed(error)
                    }
                }
            } else {
                // 响应清掉了会话（或本来就没有）：同一临界区内清掉 jar/Keychain 残留。
                let clearResult = clearSessionLocked(
                    invalidatingValue: sent.sessionCookieValue ?? previousSession?.value
                )
                switch clearResult {
                case .cleared, .invalidatedPendingDeletion:
                    return .missingSession
                case .failed(let error):
                    // 响应已清除会话：保持 jar 清空，不回滚旧凭证。
                    return .persistenceFailed(error)
                }
            }
        }
        guard let committed = jar.sessionCookie(for: origin, now: now),
              !(committed.expiresAt.map { $0 <= now } ?? false)
        else {
            return .rejectedStaleGeneration
        }
        return .committed(persistenceWarning: nil)
    }

    /// 普通 identity 的权威匿名清除：必须同时满足代际一致、且 jar 当前会话仍是
    /// 请求发出时那一份（同代际并发的轮换不能被旧匿名响应抹掉）。服务端已确认匿名，
    /// 所以 jar 必须清空；Keychain 删除失败时用失效标记兜底，两者都失败则返回 `.failed`
    /// 露出可重试失败态，而不是静默冒充已清理。
    func clearSessionIfCurrent(sent: RequestCredentials) -> ClearSessionResult {
        lock.lock()
        defer { lock.unlock() }
        guard sent.generation == generation else { return .rejected }
        guard currentSessionValueLocked() == sent.sessionCookieValue else { return .rejected }
        let result: ClearSessionResult
        if let vault {
            switch vault.clearStoredCredential(invalidatingValue: sent.sessionCookieValue) {
            case .cleared:
                result = .cleared
            case .invalidatedPendingDeletion(let error):
                result = .invalidatedPendingDeletion(error)
            case .failed(let error):
                result = .failed(error)
            }
        } else {
            result = .cleared
        }
        // 服务端权威匿名：jar 必须清空，避免继续携带旧凭证。
        jar.clear(origin: origin)
        generation += 1
        return result
    }

    /// 登出 `ok:true` 的原子提交：代际仍匹配时清空当前 origin 的 jar 与 Keychain，
    /// 并推进代际；登出期间或之后的旧代际轮换/清除都不可能晚写。
    /// Keychain 清除未确认时不推进、不清 jar，返回 `.failed` 由调用方保留登录态并提示重试。
    @discardableResult
    func commitLogout(
        expectedGeneration: Int,
        setCookieHeaders: [String],
        responseURL: URL,
        now: Date = Date()
    ) -> ClearSessionResult {
        guard Origin(url: responseURL) == origin else { return .rejected }
        lock.lock()
        defer { lock.unlock() }
        guard expectedGeneration == generation else { return .rejected }
        switch clearSessionLocked() {
        case .cleared:
            generation += 1
            return .cleared
        case .invalidatedPendingDeletion(let error):
            generation += 1
            return .invalidatedPendingDeletion(error)
        case .failed(let error):
            // 清除与失效标记都失败：保留 jar/Keychain 与登录态，不冒充已退出。
            return .failed(error)
        }
    }

    /// 设备码确认成功时的原子提交：同一临界区内校验代际、提交 poll 附带的 provisional
    /// cookie 与确认 identity 响应附带的轮换/清除、校验 jar 确有有效会话并落盘，
    /// 推进代际。任一步不满足则整份丢弃/回滚或清理残留，不产生半提交。
    @discardableResult
    func commitConfirmedLogin(
        expectedGeneration: Int,
        pollSetCookieHeaders: [String],
        pollResponseURL: URL,
        confirmSetCookieHeaders: [String],
        confirmResponseURL: URL,
        now: Date = Date()
    ) -> ConfirmedLoginCommitResult {
        guard Origin(url: pollResponseURL) == origin,
              Origin(url: confirmResponseURL) == origin
        else { return .rejectedStaleGeneration }
        let pollUpdates = CookieJar.parseSetCookies(
            setCookieHeaders: pollSetCookieHeaders,
            for: pollResponseURL,
            now: now
        )
        let confirmUpdates = CookieJar.parseSetCookies(
            setCookieHeaders: confirmSetCookieHeaders,
            for: confirmResponseURL,
            now: now
        )
        lock.lock()
        defer { lock.unlock() }
        guard expectedGeneration == generation else { return .rejectedStaleGeneration }
        let previousSession = jar.sessionCookie(for: origin)
        if !pollUpdates.isEmpty { jar.apply(pollUpdates, for: origin) }
        if !confirmUpdates.isEmpty { jar.apply(confirmUpdates, for: origin) }
        guard let committed = jar.sessionCookie(for: origin, now: now),
              !(committed.expiresAt.map { $0 <= now } ?? false)
        else {
            let clearResult = clearSessionLocked(invalidatingValue: previousSession?.value)
            switch clearResult {
            case .cleared, .invalidatedPendingDeletion:
                return .missingSession
            case .failed(let error):
                // 响应已清除会话：保持 jar 清空，不回滚旧凭证。
                return .persistenceFailed(error)
            }
        }
        guard let vault else {
            generation += 1
            return .committed
        }
        switch vault.saveFromJar() {
        case .persisted:
            generation += 1
            return .committed
        case .nothingToPersist:
            jar.setSessionCookie(previousSession, for: origin)
            return .persistenceFailed(.writeFailed(errSecInternalError))
        case .failed(let error):
            // 未确认持久化：回滚新提交到 jar，保留原隔离状态，不得切到已登录。
            jar.setSessionCookie(previousSession, for: origin)
            return .persistenceFailed(error)
        }
    }
}

struct SessionRestoreOutcome: Equatable, Sendable {
    let generation: Int
    let result: SessionRestoreResult
}

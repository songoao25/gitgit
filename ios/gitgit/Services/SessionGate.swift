import Foundation

/// 一次请求发出时捕获的会话快照，用于响应回来后的 CAS 校验。
struct RequestCredentials: Equatable, Sendable {
    let generation: Int
    let sessionCookieValue: String?
    let cookieHeader: String?
}

enum CookieCommitResult: Equatable, Sendable {
    case applied(sessionChanged: Bool)
    case noCookies
    case rejectedStaleGeneration
    case rejectedCredentialMismatch
}

enum ConfirmedLoginCommitResult: Equatable, Sendable {
    case committed
    case missingSession
    case rejectedStaleGeneration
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
///    不进 jar，因此不会被普通请求携带，也不会落盘。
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
    func restoreSessionIfNeeded(now: Date) -> Int {
        lock.lock()
        defer { lock.unlock() }
        vault?.restoreIfNeeded(now: now)
        return generation
    }

    // MARK: - Under-lock helpers

    /// 调用方必须已持有 `lock`。
    private func currentSessionValueLocked() -> String? {
        jar.sessionCookie(for: origin)?.value
    }

    /// 调用方必须已持有 `lock`。按 Keychain 是否已有已确认快照来同步轮换/清除。
    private func persistRotationLocked() {
        vault?.syncRotationFromJar()
    }

    /// 调用方必须已持有 `lock`。清空当前 origin 的 jar 与 Keychain 快照。
    private func clearSessionLocked() {
        if let vault {
            vault.clear()
        } else {
            jar.clear(origin: origin)
        }
    }

    // MARK: - Ordinary API commits

    /// 普通 API 响应的 Set-Cookie 提交（含非 2xx 错误响应上的轮换 cookie）。
    ///
    /// - 代际不匹配：整份响应丢弃，零副作用；
    /// - 代际匹配但请求发出时没带会话 cookie：忽略会话语义 cookie，避免匿名响应把用户登录；
    /// - 代际匹配且当前 jar 会话值仍等于发出值：提交会话 cookie（及旧名清除等非会话 cookie），
    ///   并在同一临界区内同步 Keychain；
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

        var outcome: CookieCommitResult = .noCookies
        if !otherUpdates.isEmpty {
            jar.apply(otherUpdates, for: origin)
            outcome = .applied(sessionChanged: false)
        }
        var sessionChanged = false
        if !sessionUpdates.isEmpty {
            if let sentValue = sent.sessionCookieValue,
               currentSessionValueLocked() == sentValue {
                jar.apply(sessionUpdates, for: origin)
                sessionChanged = currentSessionValueLocked() != sentValue
                outcome = .applied(sessionChanged: sessionChanged)
            } else {
                // 匿名请求不注册会话语义 cookie；或同代际已有更新轮换/清除，保留 jar 里的较新值。
                if outcome == .noCookies { outcome = .rejectedCredentialMismatch }
            }
        }
        // 关键：持久化在锁内完成，旧代际/旧快照没有机会在登出或新代际写入之后落盘。
        if sessionChanged {
            persistRotationLocked()
        }
        return outcome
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
            jar.apply(updates, for: origin)
            if currentSessionValueLocked() != current {
                persistRotationLocked()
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
    /// 迟到响应或截断/空会话返回 false，调用方不得据此改变已登录态。
    @discardableResult
    func commitIdentitySignedIn(
        sent: RequestCredentials,
        setCookieHeaders: [String],
        responseURL: URL,
        now: Date = Date()
    ) -> Bool {
        let updates = Origin(url: responseURL) == origin
            ? CookieJar.parseSetCookies(setCookieHeaders: setCookieHeaders, for: responseURL, now: now)
            : []
        lock.lock()
        defer { lock.unlock() }
        guard sent.generation == generation else { return false }
        let current = currentSessionValueLocked()
        let casMatches = current == sent.sessionCookieValue
        if casMatches {
            if !updates.isEmpty { jar.apply(updates, for: origin) }
            if jar.sessionCookie(for: origin, now: now) != nil {
                // identity 已确认会话有效：续期/轮换直接落盘（即使此前快照缺失）。
                vault?.saveFromJar()
            } else {
                // 响应清掉了会话（或本来就没有）：同一临界区内清掉 Keychain 残留。
                persistRotationLocked()
            }
        }
        guard let committed = jar.sessionCookie(for: origin, now: now),
              !(committed.expiresAt.map { $0 <= now } ?? false)
        else {
            return false
        }
        return true
    }

    /// 普通 identity 的权威匿名清除：必须同时满足代际一致、且 jar 当前会话仍是
    /// 请求发出时那一份（同代际并发的轮换不能被旧匿名响应抹掉）。清空 jar/Keychain
    /// 后推进代际，使其它在途响应全部失效。
    @discardableResult
    func clearSessionIfCurrent(sent: RequestCredentials) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        guard sent.generation == generation else { return false }
        guard currentSessionValueLocked() == sent.sessionCookieValue else { return false }
        clearSessionLocked()
        generation += 1
        return true
    }

    /// 登出 `ok:true` 的原子提交：代际仍匹配时清空当前 origin 的 jar 与 Keychain，
    /// 并推进代际；登出期间或之后的旧代际轮换/清除都不可能晚写。
    @discardableResult
    func commitLogout(
        expectedGeneration: Int,
        setCookieHeaders: [String],
        responseURL: URL,
        now: Date = Date()
    ) -> Bool {
        guard Origin(url: responseURL) == origin else { return false }
        let updates = CookieJar.parseSetCookies(setCookieHeaders: setCookieHeaders, for: responseURL, now: now)
        lock.lock()
        defer { lock.unlock() }
        guard expectedGeneration == generation else { return false }
        if !updates.isEmpty { jar.apply(updates, for: origin) }
        clearSessionLocked()
        generation += 1
        return true
    }

    /// 设备码确认成功时的原子提交：同一临界区内校验代际、提交 poll 附带的 provisional
    /// cookie 与确认 identity 响应附带的轮换/清除、校验 jar 确有有效会话、同步 Keychain
    /// 并推进代际。任一步不满足则整份丢弃或清理残留，不产生半提交。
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
        if !pollUpdates.isEmpty { jar.apply(pollUpdates, for: origin) }
        if !confirmUpdates.isEmpty { jar.apply(confirmUpdates, for: origin) }
        guard let committed = jar.sessionCookie(for: origin, now: now),
              !(committed.expiresAt.map { $0 <= now } ?? false)
        else {
            clearSessionLocked()
            return .missingSession
        }
        vault?.saveFromJar()
        generation += 1
        return .committed
    }
}

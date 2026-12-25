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

/// 会话代际与 cookie 写入的唯一协调者，被 `APIClient` 与 `SessionStore` 共享。
///
/// 规则：
/// 1. 任何会建立/作废权威会话、或开启新的确认流程的转换都推进 `generation`；
/// 2. 普通 API（feed / fresh / 搜索 / 详情）在发送时捕获 `(generation, 会话 cookie 值)`，
///    响应回来只有代际仍匹配、且 jar 里当前会话 cookie 仍等于发出时的那一份，才允许
///    提交 `Set-Cookie`（包括 gh.js 在 200/404/429 上附带的轮换 cookie）；
/// 3. 被拒绝的迟到响应没有任何副作用（不清 jar、不删新代际凭证、不写 keychain）；
/// 4. 已登录用户的轮换 cookie 提交后同步 keychain 快照；provisional/未确认 cookie 不进
///    jar，因此不会被普通请求携带，也不会落盘。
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

    /// 普通 API 响应的 Set-Cookie 提交（含非 2xx 错误响应上的轮换 cookie）。
    ///
    /// - 代际不匹配：整份响应丢弃，零副作用；
    /// - 代际匹配但请求发出时没带会话 cookie：忽略会话语义 cookie，避免匿名响应把用户登录；
    /// - 代际匹配且当前 jar 会话值仍等于发出值：提交会话 cookie（及旧名清除等非会话 cookie）；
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
        guard sent.generation == generation else {
            lock.unlock()
            return .rejectedStaleGeneration
        }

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
               jar.sessionCookie(for: origin)?.value == sentValue {
                jar.apply(sessionUpdates, for: origin)
                let newValue = jar.sessionCookie(for: origin)?.value
                sessionChanged = newValue != sentValue
                outcome = .applied(sessionChanged: sessionChanged)
            } else {
                // 匿名请求不注册会话语义 cookie；或同代际已有更新轮换/清除，保留 jar 里的较新值。
                if outcome == .noCookies { outcome = .rejectedCredentialMismatch }
            }
        }
        let vaultRef = vault
        lock.unlock()

        if sessionChanged {
            vaultRef?.syncRotationFromJar()
        }
        return outcome
    }

    /// 认证端点（identity / device / logout）在代际校验通过后提交响应 cookie。
    /// 允许匿名请求建立会话（例如设备码 poll 成功）；调用方负责语义校验。
    @discardableResult
    func applyAuthResponseCookies(
        setCookieHeaders: [String],
        responseURL: URL,
        expectedGeneration: Int,
        now: Date = Date()
    ) -> Bool {
        guard Origin(url: responseURL) == origin else { return false }
        let updates = CookieJar.parseSetCookies(setCookieHeaders: setCookieHeaders, for: responseURL, now: now)
        lock.lock()
        defer { lock.unlock() }
        guard expectedGeneration == generation else { return false }
        if !updates.isEmpty { jar.apply(updates, for: origin) }
        return true
    }

    /// 设备码确认成功时的原子提交：同一代际下先提交 poll 附带的 provisional cookie，
    /// 再提交确认 identity 响应附带的轮换/清除，再统一落盘。任何一步代际不匹配则整份丢弃。
    @discardableResult
    func commitConfirmedLogin(
        expectedGeneration: Int,
        pollSetCookieHeaders: [String],
        pollResponseURL: URL,
        confirmSetCookieHeaders: [String],
        confirmResponseURL: URL,
        now: Date = Date()
    ) -> Bool {
        guard Origin(url: pollResponseURL) == origin,
              Origin(url: confirmResponseURL) == origin
        else { return false }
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
        guard expectedGeneration == generation else { return false }
        if !pollUpdates.isEmpty { jar.apply(pollUpdates, for: origin) }
        if !confirmUpdates.isEmpty { jar.apply(confirmUpdates, for: origin) }
        return true
    }

    /// 轮换 cookie 提交后把 jar 的新会话同步到 keychain（仅已存在已确认快照时）。
    func syncVaultAfterRotation() {
        lock.lock()
        let vault = self.vault
        lock.unlock()
        vault?.syncRotationFromJar()
    }
}

import Foundation
import Observation

/// 登录态与设备码流程的唯一状态机。
///
/// 所有异步操作（identity / device start / poll / confirm / logout）都在 await
/// 之后检查会话代际与取消状态；任何被取消/作废的迟到响应都**没有副作用**：
/// 不清 jar、不删新代际凭证、不改 phase、不写 keychain。会话 cookie 的所有写入
/// 都经共享的 `SessionGate` 做代际 + 当前请求凭证 CAS。
///
/// 设备码确认阶段把 poll 拿到的 cookie 作为 provisional 隔离在 SessionStore 内，
/// 不写入主 jar（普通请求/fresh identity 不会携带它，也不会被旧响应清掉）；
/// 只有确认 identity 返回同一用户且请求确实携带该 provisional 凭证时，才原子提交
/// poll + 确认响应的 Set-Cookie，写 keychain 并切到已登录。
@MainActor
@Observable
final class SessionStore {
    enum Phase: Equatable {
        case unknown
        case anonymous
        case signedIn(AuthUser)
    }

    enum DeviceState: Equatable {
        case idle
        case starting
        case waiting
        case confirming
        case failed(String)
    }

    private struct ProvisionalLogin: Sendable {
        let id: UUID
        let user: AuthUser
        let sessionCookie: StoredCookie
        let pollSetCookieHeaders: [String]
        let pollResponseURL: URL
        let deviceCode: String
    }

    private(set) var phase: Phase = .unknown
    private(set) var isCheckingIdentity = false
    private(set) var identityError: String?
    /// 已登录会话的持久化更新未确认时的可重试提示（旧凭证仍与 Keychain 一致）。
    private(set) var sessionPersistenceError: String?
    private(set) var authConfigured = true

    private(set) var deviceState: DeviceState = .idle
    private(set) var device: DeviceStartResponse?

    private(set) var logoutInFlight = false
    private(set) var logoutNotice: String?
    private(set) var logoutError: String?
    /// 已结束登录但 Keychain 物理清除未确认（失效标记已兜底，冷启动不会还原旧凭证）。
    private(set) var localCredentialCleanupPending = false

    let configuration: AppConfiguration
    private let api: APIClient
    private let vault: CookieVault
    private let sleep: @Sendable (Duration) async throws -> Void
    private let now: @Sendable () -> Date

    /// 设备码 poll 成功但身份确认尚未完成时的隔离凭证；不进主 jar / keychain。
    private var provisionalLogin: ProvisionalLogin?
    private var pollTask: Task<Void, Never>?

    init(
        api: APIClient,
        keychain: any KeychainStore = SecurityKeychainStore(),
        markerFiles: any SessionMarkerFileStore = FileManagerSessionMarkerFileStore(),
        sleep: @escaping @Sendable (Duration) async throws -> Void = { try await Task.sleep(for: $0) },
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.api = api
        self.configuration = api.configuration
        self.vault = CookieVault(
            origin: api.configuration.origin,
            namespace: api.configuration.keychainNamespace,
            keychain: keychain,
            jar: api.cookieJar,
            invalidatedMarkerURL: api.configuration.cacheDirectory
                .appending(path: "session-invalidated.marker"),
            markerFiles: markerFiles
        )
        self.sleep = sleep
        self.now = now
        api.sessionGate.attach(vault: vault)
    }

    var user: AuthUser? {
        if case .signedIn(let user) = phase { return user }
        return nil
    }

    /// 确认临时失败时保留隔离的 provisional，可显式重试确认或取消。
    var canRetryDeviceConfirmation: Bool {
        provisionalLogin != nil && !logoutInFlight
    }

    private var generation: Int {
        api.sessionGate.currentGeneration
    }

    @discardableResult
    private func advanceGeneration() -> Int {
        api.sessionGate.advanceGeneration()
    }

    private var isDeviceFlowActive: Bool {
        if provisionalLogin != nil { return true }
        switch deviceState {
        case .starting, .waiting, .confirming: return true
        default: return false
        }
    }

    // MARK: - Identity

    /// 读 /api/auth/me?mode=identity。启动时和进入“我的”时调用。
    func loadIdentity() async {
        guard !logoutInFlight, !isCheckingIdentity,
              provisionalLogin == nil, !isDeviceFlowActive else { return }
        isCheckingIdentity = true
        defer { isCheckingIdentity = false }

        // 从 Keychain 还原与代际读取在同一临界区完成，避免和并发轮换持久化交错。
        let restored = api.sessionGate.restoreSessionIfNeeded(now: now())
        let gen = restored.generation
        if case .failed = restored.result {
            // 读取 Keychain 失败：fail closed（不发送任何不确定凭证、不清空可能是暂时的 Keychain），
            // 露出可重试错误，等下次 loadIdentity 重试。
            let message = "无法读取本机登录凭证，请重试。"
            if case .signedIn = phase {
                sessionPersistenceError = message
            } else {
                identityError = message
            }
            return
        }
        do {
            let response = try await api.identityWithCookies()
            // 迟到/被新流程取代的响应：直接丢弃，零副作用。
            guard gen == generation, !logoutInFlight, !Task.isCancelled,
                  provisionalLogin == nil, !isDeviceFlowActive else { return }
            switch response.value.outcome {
            case .signedIn(let user):
                // 代际 + 发送时凭证 CAS 通过才应用响应 Set-Cookie 并同步 Keychain；
                // 提交后 jar 仍无有效会话则不当成已登录，保持原状态。
                let commit = api.sessionGate.commitIdentitySignedIn(
                    sent: response.requestCredentials,
                    setCookieHeaders: response.setCookieHeaders,
                    responseURL: response.responseURL,
                    now: now()
                )
                switch commit {
                case .committed(let persistenceWarning):
                    phase = .signedIn(user)
                    authConfigured = response.value.configured ?? authConfigured
                    identityError = nil
                    localCredentialCleanupPending = false
                    sessionPersistenceError = persistenceWarning == nil
                        ? nil
                        : "本机登录凭证更新未保存，请重试。"
                case .missingSession:
                    handleInvalidIdentity()
                    return
                case .rejectedStaleGeneration:
                    return
                case .persistenceFailed:
                    // 未确认持久化的登录不得冒充成功：保持原相位，露出可重试错误。
                    let message = "本机登录凭证保存未确认，请重试。"
                    if case .signedIn = phase {
                        sessionPersistenceError = message
                    } else {
                        identityError = message
                    }
                }
            case .anonymous(let configured):
                // 服务端权威匿名：只有 jar 当前会话仍是发出时那一份才清 jar/Keychain
                // 并推进代际；同代际并发的更新轮换不能被这个旧匿名响应抹掉。
                switch api.sessionGate.clearSessionIfCurrent(sent: response.requestCredentials) {
                case .cleared:
                    phase = .anonymous
                    authConfigured = configured
                    identityError = nil
                    sessionPersistenceError = nil
                    localCredentialCleanupPending = false
                    logoutError = nil
                case .invalidatedPendingDeletion, .failed:
                    // 服务端已权威匿名，jar 必须清空；但 Keychain 物理清除未确认（或连失效
                    // 标记也失败），保留可重试清理失败态，不静默冒充完全清理。
                    phase = .anonymous
                    authConfigured = configured
                    identityError = nil
                    sessionPersistenceError = nil
                    localCredentialCleanupPending = true
                    logoutError = "本机凭证未能确认清除，请重试清理。"
                case .rejected:
                    return
                }
            case .invalid:
                handleInvalidIdentity()
            }
        } catch is CancellationError {
            return
        } catch let error as APIError {
            guard gen == generation, !logoutInFlight, !Task.isCancelled,
                  provisionalLogin == nil, !isDeviceFlowActive else { return }
            if case .http(503, "not_configured", _) = error {
                authConfigured = false
            }
            // 临时网络失败/契约失败不能冒充匿名：保留已有登录态和凭证，仅未知态露出错误。
            if phase == .unknown { identityError = error.message }
        } catch {
            guard gen == generation, !logoutInFlight, !Task.isCancelled,
                  provisionalLogin == nil, !isDeviceFlowActive else { return }
            if phase == .unknown { identityError = "无法确认登录状态，请重试。" }
        }
    }

    private func handleInvalidIdentity() {
        // 空对象/自相矛盾/缺字段的 200 不是权威匿名：不清凭证、不降级已登录态。
        if phase == .unknown {
            identityError = APIError.decoding.message
        }
    }

    // MARK: - Device flow

    func startDeviceLogin() async {
        guard !logoutInFlight, case .anonymous = phase else { return }
        switch deviceState {
        case .starting, .waiting, .confirming:
            return
        default:
            break
        }
        resetPolling()
        provisionalLogin = nil
        _ = advanceGeneration()
        let gen = generation
        logoutNotice = nil
        logoutError = nil
        sessionPersistenceError = nil
        deviceState = .starting
        do {
            let response = try await api.deviceStartWithCookies()
            guard gen == generation, !logoutInFlight, !Task.isCancelled else { return }
            guard response.value.isValid else {
                deviceState = .failed("登录服务返回了无效的设备码，请稍后重试。")
                return
            }
            // start 响应按契约不带凭证；即便边缘响应附带 cookie 也不据此建立会话，
            // 会话凭证只来自 poll 成功 + identity 确认。
            let started = response.value
            device = started
            deviceState = .waiting
            schedulePolling(for: started, generation: gen)
        } catch is CancellationError {
            guard gen == generation, !logoutInFlight else { return }
            deviceState = .idle
        } catch let error as APIError {
            guard gen == generation, !logoutInFlight, !Task.isCancelled else { return }
            deviceState = .failed(error.message)
        } catch {
            guard gen == generation, !logoutInFlight, !Task.isCancelled else { return }
            deviceState = .failed("无法开始登录，请稍后重试。")
        }
    }

    /// 取消/登出意图：推进代际、丢弃 provisional 与轮询；不触碰任何当前代际的
    /// jar/keychain（provisional 从未进主 jar，旧响应也被代际/凭证 CAS 挡住）。
    func cancelDeviceLogin() {
        guard !logoutInFlight else { return }
        _ = advanceGeneration()
        provisionalLogin = nil
        resetPolling()
    }

    /// 确认临时失败后显式重试：沿用隔离的 provisional，不自动重发旧请求。
    func retryDeviceConfirmation() async {
        guard !logoutInFlight, let provisional = provisionalLogin else { return }
        switch deviceState {
        case .failed:
            break
        default:
            return
        }
        let gen = advanceGeneration()
        deviceState = .confirming
        await confirmProvisionalLogin(provisional, generation: gen)
    }

    private func resetPolling() {
        pollTask?.cancel()
        pollTask = nil
        device = nil
        deviceState = .idle
    }

    private func schedulePolling(for started: DeviceStartResponse, generation gen: Int) {
        pollTask?.cancel()
        pollTask = Task { [weak self] in
            guard let self else { return }
            let deadline = self.now().addingTimeInterval(TimeInterval(max(started.expiresIn, 0)))
            var interval = max(started.interval, 5)

            while !Task.isCancelled {
                do {
                    try await self.sleep(.seconds(interval))
                } catch {
                    return
                }
                guard !Task.isCancelled, self.isCurrent(gen), !self.logoutInFlight else { return }
                guard case .waiting = self.deviceState,
                      self.device?.deviceCode == started.deviceCode else { return }

                if self.now() >= deadline {
                    self.device = nil
                    self.deviceState = .failed("设备码已过期，请重新获取。")
                    return
                }

                do {
                    let response = try await self.api.devicePollWithCookies(deviceCode: started.deviceCode)
                    // 旧代际/已取消/已登出：迟到 poll 响应零副作用，不清当前代际任何数据。
                    guard !Task.isCancelled, self.isCurrent(gen), !self.logoutInFlight else { return }
                    guard case .waiting = self.deviceState,
                          self.device?.deviceCode == started.deviceCode else { return }
                    let poll = response.value
                    if poll.ok == true {
                        guard let user = poll.user else {
                            self.device = nil
                            self.deviceState = .failed("登录失败，请重试。")
                            return
                        }
                        guard let provisional = self.makeProvisional(user: user, started: started, response: response) else {
                            self.device = nil
                            self.deviceState = .failed("登录成功，但会话没有保存成功，请重试。")
                            return
                        }
                        // 进入确认阶段：推进代际，让确认前发出的普通 identity/请求全部失效，
                        // 防止匿名响应在同一代际里清掉确认中的凭证或把确认结果盖掉。
                        let confirmGen = self.advanceGeneration()
                        self.provisionalLogin = provisional
                        self.deviceState = .confirming
                        await self.confirmProvisionalLogin(provisional, generation: confirmGen)
                        return
                    }
                    if poll.pending == true {
                        if let next = poll.interval { interval = max(interval, next) }
                        continue
                    }
                    self.device = nil
                    let message = poll.error.map { APIClient.message(forCode: $0, status: 409) } ?? "登录失败，请重试。"
                    self.deviceState = .failed(message)
                    return
                } catch is CancellationError {
                    return
                } catch let error as APIError {
                    guard !Task.isCancelled, self.isCurrent(gen), !self.logoutInFlight else { return }
                    if case .http(let status, _, _) = error, status != 429, !(500..<600).contains(status) {
                        self.device = nil
                        self.deviceState = .failed(error.message)
                        return
                    }
                    // 网络抖动、限流、5xx：继续轮询，直到设备码过期或被取消。
                    continue
                } catch {
                    guard !Task.isCancelled, self.isCurrent(gen), !self.logoutInFlight else { return }
                    continue
                }
            }
        }
    }

    private func makeProvisional(
        user: AuthUser,
        started: DeviceStartResponse,
        response: SessionResponse<DevicePollResponse>
    ) -> ProvisionalLogin? {
        let updates = CookieJar.parseSetCookies(
            setCookieHeaders: response.setCookieHeaders,
            for: response.responseURL,
            now: now()
        )
        guard let session = updates.last(where: {
            $0.name == CookieVault.sessionCookieName && !$0.expired && !$0.value.isEmpty
        }) else { return nil }
        let cookie = session.stored
        guard cookie.domain == configuration.origin.host,
              cookie.path == "/", cookie.secure, cookie.httpOnly
        else { return nil }
        return ProvisionalLogin(
            id: UUID(),
            user: user,
            sessionCookie: cookie,
            pollSetCookieHeaders: response.setCookieHeaders,
            pollResponseURL: response.responseURL,
            deviceCode: started.deviceCode
        )
    }

    /// 确认 poll 拿到的 provisional 凭证确实对应当前轮询用户：
    /// 用显式 `Cookie` 覆盖发 identity（不读主 jar，普通请求也看不到 provisional），
    /// 只有代际仍匹配、响应携带同一凭证、返回同一用户且 cookie 仍有效时才原子提交。
    private func confirmProvisionalLogin(_ provisional: ProvisionalLogin, generation gen: Int) async {
        let cookieHeader = "\(provisional.sessionCookie.name)=\(provisional.sessionCookie.value)"
        let response: SessionResponse<IdentityEnvelope>
        do {
            response = try await api.identityWithCookies(cookieOverride: cookieHeader)
        } catch is CancellationError {
            return
        } catch let error as APIError {
            guard isCurrent(gen), !logoutInFlight, !Task.isCancelled,
                  provisionalLogin?.id == provisional.id else { return }
            // 临时失败：provisional 仍隔离在 jar/keychain 之外，保留以便显式重试或取消。
            deviceState = .failed("登录结果暂未确认（\(error.message)），请重试。")
            return
        } catch {
            guard isCurrent(gen), !logoutInFlight, !Task.isCancelled,
                  provisionalLogin?.id == provisional.id else { return }
            deviceState = .failed("登录结果暂未确认，请检查网络后重试。")
            return
        }

        guard isCurrent(gen), !logoutInFlight, !Task.isCancelled,
              provisionalLogin?.id == provisional.id else { return }

        // 确认请求必须确实只携带该 provisional 会话凭证。
        guard response.requestCredentials.sessionCookieValue == provisional.sessionCookie.value else {
            provisionalLogin = nil
            device = nil
            deviceState = .failed("登录确认未携带当前设备码凭证，已取消，请重试。")
            return
        }

        switch response.value.outcome {
        case .signedIn(let confirmed):
            guard confirmed.id == provisional.user.id,
                  confirmed.login.caseInsensitiveCompare(provisional.user.login) == .orderedSame else {
                // 任一用户不匹配：绝不提交；丢弃 provisional，提示重新登录。
                provisionalLogin = nil
                device = nil
                deviceState = .failed("登录结果与设备码授权用户不一致，已取消，请重新登录。")
                return
            }
            if let expiresAt = provisional.sessionCookie.expiresAt, expiresAt <= now() {
                provisionalLogin = nil
                device = nil
                deviceState = .failed("登录凭证已过期，请重新获取设备码。")
                return
            }
            switch api.sessionGate.commitConfirmedLogin(
                expectedGeneration: gen,
                pollSetCookieHeaders: provisional.pollSetCookieHeaders,
                pollResponseURL: provisional.pollResponseURL,
                confirmSetCookieHeaders: response.setCookieHeaders,
                confirmResponseURL: response.responseURL,
                now: now()
            ) {
            case .rejectedStaleGeneration:
                return
            case .missingSession:
                // 提交后 jar 仍无有效会话凭证：不显示已登录，清掉本次提交的残留。
                provisionalLogin = nil
                device = nil
                deviceState = .failed("登录成功，但会话没有保存成功，请重试。")
                return
            case .persistenceFailed:
                // 新会话未能确认写入 Keychain：不显示已登录，回滚已在 gate 内完成；
                // 保留隔离 provisional 供显式重试确认，不丢弃、不冒充成功。
                deviceState = .failed("登录成功，但本机登录凭证保存未确认，请重试。")
                return
            case .committed:
                break
            }
            phase = .signedIn(confirmed)
            authConfigured = response.value.configured ?? authConfigured
            identityError = nil
            sessionPersistenceError = nil
            localCredentialCleanupPending = false
            logoutNotice = nil
            logoutError = nil
            device = nil
            deviceState = .idle
            provisionalLogin = nil
        case .anonymous(let configured):
            // 权威匿名：cookie 没生效；provisional 从未进入主 jar，丢弃隔离副本即可。
            provisionalLogin = nil
            device = nil
            authConfigured = configured
            deviceState = .failed("登录成功，但会话没有保存成功，请重试。")
        case .invalid:
            // 空对象/截断 200 不是成功也不是权威匿名：保留隔离 provisional 供显式重试。
            deviceState = .failed("登录结果暂未确认，请重试。")
        }
    }

    // MARK: - Logout

    func logout() async {
        guard !logoutInFlight else { return }
        guard case .signedIn = phase else {
            // 未登录但可能正在设备码登录/确认：登出意图也要作废在途流程与 provisional。
            switch deviceState {
            case .starting, .waiting, .confirming:
                cancelDeviceLogin()
            case .failed:
                if provisionalLogin != nil { cancelDeviceLogin() }
            case .idle:
                break
            }
            return
        }
        logoutInFlight = true
        logoutError = nil
        logoutNotice = nil
        resetPolling()
        provisionalLogin = nil
        _ = advanceGeneration()
        let gen = generation
        defer { logoutInFlight = false }

        do {
            let response = try await api.logoutWithCookies()
            guard gen == generation, !Task.isCancelled else { return }
            // 服务端契约：只有 ok:true 才代表本机 cookie 已清；空对象/ok:false 不能清本地凭证。
            guard response.value.ok == true else {
                logoutError = "退出登录失败，请重试。"
                return
            }
            let revokeFailed = response.value.revokeFailed == true
            let revokeNotice = revokeFailed
                ? "已退出本机登录；GitHub 授权撤销未得到确认，请稍后到 GitHub 设置中检查。"
                : nil
            // 代际校验、jar/Keychain 清除与代际推进在同一临界区原子完成；
            // 登出期间或之后到达的旧代际响应不能再写回凭证。
            switch api.sessionGate.commitLogout(
                expectedGeneration: gen,
                setCookieHeaders: response.setCookieHeaders,
                responseURL: response.responseURL,
                now: now()
            ) {
            case .rejected:
                return
            case .cleared:
                phase = .anonymous
                identityError = nil
                sessionPersistenceError = nil
                localCredentialCleanupPending = false
                logoutError = nil
                logoutNotice = revokeNotice
            case .invalidatedPendingDeletion:
                // 旧快照已写入持久失效标记（冷启动不会还原），但物理删除未确认：
                // 不冒充完全清理成功，露出可重试清理失败态。
                phase = .anonymous
                identityError = nil
                sessionPersistenceError = nil
                localCredentialCleanupPending = true
                logoutError = "已结束本机登录，但本机凭证清除未确认，请重试清理。"
                logoutNotice = revokeNotice
            case .failed:
                // 删除与失效标记都失败：保留已登录态、jar 与 Keychain 旧快照，三者一致；
                // 不冒充已退出，提示用户重试。
                localCredentialCleanupPending = false
                logoutNotice = nil
                logoutError = "退出登录失败：本机凭证未能清除，请重试。"
            }
        } catch is CancellationError {
            return
        } catch let error as APIError {
            guard gen == generation else { return }
            // 临时失败不冒充匿名：保留已登录态和凭证，露出重试错误。
            logoutError = error.message
        } catch {
            guard gen == generation else { return }
            logoutError = "退出登录失败，请重试。"
        }
    }

    /// 重试清理「已结束登录但 Keychain 物理清除未确认」的本机凭证；成功后清除失败态。
    func retryLocalCredentialCleanup() {
        guard localCredentialCleanupPending, !logoutInFlight, !isCheckingIdentity,
              case .anonymous = phase, !isDeviceFlowActive else { return }
        logoutError = nil
        switch api.sessionGate.retryClearLocalCredentials() {
        case .cleared:
            localCredentialCleanupPending = false
            logoutError = nil
        case .invalidatedPendingDeletion:
            localCredentialCleanupPending = true
            logoutError = "本机凭证清除仍未确认，请重试。"
        case .failed:
            localCredentialCleanupPending = true
            logoutError = "本机凭证清除失败，请重试。"
        case .rejected:
            return
        }
    }

    // MARK: - Helpers

    private func isCurrent(_ gen: Int) -> Bool {
        generation == gen
    }
}

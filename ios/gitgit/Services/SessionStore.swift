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
    private(set) var authConfigured = true

    private(set) var deviceState: DeviceState = .idle
    private(set) var device: DeviceStartResponse?

    private(set) var logoutInFlight = false
    private(set) var logoutNotice: String?
    private(set) var logoutError: String?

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
        sleep: @escaping @Sendable (Duration) async throws -> Void = { try await Task.sleep(for: $0) },
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.api = api
        self.configuration = api.configuration
        self.vault = CookieVault(
            origin: api.configuration.origin,
            namespace: api.configuration.keychainNamespace,
            keychain: keychain,
            jar: api.cookieJar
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

        let gen = generation
        vault.restoreIfNeeded(now: now())
        do {
            let response = try await api.identityWithCookies()
            // 迟到/被新流程取代的响应：直接丢弃，零副作用。
            guard gen == generation, !logoutInFlight, !Task.isCancelled,
                  provisionalLogin == nil, !isDeviceFlowActive else { return }
            switch response.value.outcome {
            case .signedIn(let user):
                // 身份端点返回已登录时，代际仍当前才应用其 Set-Cookie（若有轮换/首次建立），
                // 并要求提交后 jar 中确有有效会话 cookie，否则不冒充已登录。
                _ = api.sessionGate.applyAuthResponseCookies(
                    setCookieHeaders: response.setCookieHeaders,
                    responseURL: response.responseURL,
                    expectedGeneration: gen,
                    now: now()
                )
                guard api.cookieJar.sessionCookie(for: configuration.origin) != nil else {
                    handleInvalidIdentity()
                    return
                }
                phase = .signedIn(user)
                authConfigured = response.value.configured ?? authConfigured
                identityError = nil
                vault.saveFromJar()
            case .anonymous(let configured):
                // 服务端权威匿名：清当前 origin 旧凭证，并推进代际使其他在途响应失效。
                vault.clear()
                phase = .anonymous
                authConfigured = configured
                identityError = nil
                _ = advanceGeneration()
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
            guard api.sessionGate.commitConfirmedLogin(
                expectedGeneration: gen,
                pollSetCookieHeaders: provisional.pollSetCookieHeaders,
                pollResponseURL: provisional.pollResponseURL,
                confirmSetCookieHeaders: response.setCookieHeaders,
                confirmResponseURL: response.responseURL,
                now: now()
            ) else { return }
            guard let committed = api.cookieJar.sessionCookie(for: configuration.origin),
                  !(committed.expiresAt.map { $0 <= now() } ?? false)
            else {
                // 提交后 jar 仍无有效会话凭证：不显示已登录，清掉本次提交的残留。
                api.cookieJar.clear(origin: configuration.origin)
                provisionalLogin = nil
                device = nil
                deviceState = .failed("登录成功，但会话没有保存成功，请重试。")
                return
            }
            phase = .signedIn(confirmed)
            authConfigured = response.value.configured ?? authConfigured
            identityError = nil
            device = nil
            deviceState = .idle
            provisionalLogin = nil
            vault.saveFromJar()
            // 确认期间发出的匿名普通请求随代际推进失效。
            _ = advanceGeneration()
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
            _ = api.sessionGate.applyAuthResponseCookies(
                setCookieHeaders: response.setCookieHeaders,
                responseURL: response.responseURL,
                expectedGeneration: gen,
                now: now()
            )
            vault.clear()
            phase = .anonymous
            identityError = nil
            logoutNotice = response.value.revokeFailed == true
                ? "已退出本机登录；GitHub 授权撤销未得到确认，请稍后到 GitHub 设置中检查。"
                : nil
            // 登出成功后推进代际：登出期间发出的任何在途响应都不能再写回凭证。
            _ = advanceGeneration()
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

    // MARK: - Helpers

    private func isCurrent(_ gen: Int) -> Bool {
        generation == gen
    }
}

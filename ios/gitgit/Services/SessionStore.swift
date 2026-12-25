import Foundation
import Observation

/// 登录态与设备码流程的唯一状态机。
///
/// 所有异步操作（identity / device start / poll / confirm / logout）都在 await
/// 之后检查会话代际与取消状态：取消、重新登录、登出都会推进代际，迟到响应不能
/// 把状态改回旧会话。持久化只发生在服务端确认会话有效之后；服务端权威匿名与
/// 登出成功会清掉当前 origin 的旧凭证，临时网络失败不会冒充匿名。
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
        case failed(String)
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

    /// 会话代际：任何会改变/作废会话状态的转换都会 +1；异步回调只在代际仍匹配时提交。
    private var generation = 0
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
    }

    var user: AuthUser? {
        if case .signedIn(let user) = phase { return user }
        return nil
    }

    // MARK: - Identity

    /// 读 /api/auth/me?mode=identity。启动时和进入“我的”时调用。
    func loadIdentity() async {
        guard !logoutInFlight, !isCheckingIdentity else { return }
        isCheckingIdentity = true
        defer { isCheckingIdentity = false }

        let gen = generation
        vault.restoreIfNeeded(now: now())
        do {
            let response = try await api.identityWithCookies()
            guard gen == generation, !logoutInFlight, !Task.isCancelled else {
                discardStaleResponse()
                return
            }
            let identity = response.value
            if let user = identity.user {
                // 服务端确认当前会话有效：此时才应用 Set-Cookie 并允许持久化。
                response.applyingCookies(to: api.cookieJar)
                phase = .signedIn(user)
                authConfigured = identity.configured ?? authConfigured
                identityError = nil
                vault.saveFromJar()
            } else {
                // 服务端权威匿名：不应用该响应的 cookie，并清当前 origin 旧凭证。
                vault.clear()
                phase = .anonymous
                authConfigured = identity.configured ?? authConfigured
                identityError = nil
            }
        } catch is CancellationError {
            return
        } catch let error as APIError {
            guard gen == generation, !logoutInFlight, !Task.isCancelled else {
                discardStaleResponse()
                return
            }
            // 临时网络失败不能冒充匿名；保留已有登录态和凭证，仅未知态露出错误。
            if phase == .unknown { identityError = error.message }
        } catch {
            guard gen == generation, !logoutInFlight, !Task.isCancelled else {
                discardStaleResponse()
                return
            }
            if phase == .unknown { identityError = "无法确认登录状态，请重试。" }
        }
    }

    // MARK: - Device flow

    func startDeviceLogin() async {
        guard !logoutInFlight, case .anonymous = phase else { return }
        switch deviceState {
        case .starting, .waiting:
            return
        default:
            break
        }
        resetPolling()
        _ = advanceGeneration()
        let gen = generation
        logoutNotice = nil
        logoutError = nil
        // 重新发起前先清掉当前 origin 可能残留的旧凭证/迟到 cookie。
        vault.clear()
        deviceState = .starting
        do {
            let response = try await api.deviceStartWithCookies()
            guard gen == generation, !logoutInFlight, !Task.isCancelled else {
                discardStaleResponse()
                return
            }
            response.applyingCookies(to: api.cookieJar)
            let started = response.value
            device = started
            deviceState = .waiting
            schedulePolling(for: started, generation: gen)
        } catch is CancellationError {
            guard gen == generation, !logoutInFlight else { return }
            deviceState = .idle
        } catch let error as APIError {
            guard gen == generation, !logoutInFlight, !Task.isCancelled else {
                discardStaleResponse()
                return
            }
            deviceState = .failed(error.message)
        } catch {
            guard gen == generation, !logoutInFlight, !Task.isCancelled else {
                discardStaleResponse()
                return
            }
            deviceState = .failed("无法开始登录，请稍后重试。")
        }
    }

    func cancelDeviceLogin() {
        guard !logoutInFlight else { return }
        _ = advanceGeneration()
        resetPolling()
        // 取消后不能留下迟到 Set-Cookie 带来的当前 origin 旧凭证。
        if case .signedIn = phase {} else { vault.clear() }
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
                guard case .waiting = self.deviceState else { return }

                if self.now() >= deadline {
                    self.device = nil
                    self.deviceState = .failed("设备码已过期，请重新获取。")
                    return
                }

                do {
                    let response = try await self.api.devicePollWithCookies(deviceCode: started.deviceCode)
                    guard !Task.isCancelled, self.isCurrent(gen), !self.logoutInFlight else {
                        self.discardStaleResponse()
                        return
                    }
                    // 只有仍在当前代际的 poll 响应才允许把会话 cookie 放进 jar；
                    // 取消/重开后的迟到响应在这里就被丢弃，不会产生 Set-Cookie 副作用。
                    response.applyingCookies(to: self.api.cookieJar)
                    let poll = response.value
                    if poll.ok == true, let user = poll.user {
                        await self.finishLogin(user, generation: gen)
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

    /// 设备码 poll 返回 ok 后，先向 /api/auth/me 确认 cookie 确实生效：
    /// 确认前不改 phase、不写 keychain；确认匿名则清当前 origin 凭证；
    /// 确认临时失败则保留现状、不冒充已登录也不冒充匿名，只提示可重试。
    private func finishLogin(_ user: AuthUser, generation gen: Int) async {
        let response: SessionResponse<IdentityEnvelope>
        do {
            response = try await api.identityWithCookies()
        } catch is CancellationError {
            return
        } catch let error as APIError {
            guard isCurrent(gen), !logoutInFlight, !Task.isCancelled else {
                discardStaleResponse()
                return
            }
            device = nil
            deviceState = .failed("登录结果暂未确认（\(error.message)），请重试。")
            return
        } catch {
            guard isCurrent(gen), !logoutInFlight, !Task.isCancelled else {
                discardStaleResponse()
                return
            }
            device = nil
            deviceState = .failed("登录结果暂未确认，请检查网络后重试。")
            return
        }

        guard isCurrent(gen), !logoutInFlight, !Task.isCancelled else {
            discardStaleResponse()
            return
        }
        let identity = response.value
        if let confirmed = identity.user {
            // 服务器确认有效后，才应用确认响应的 Set-Cookie、提交登录并持久保存。
            response.applyingCookies(to: api.cookieJar)
            phase = .signedIn(confirmed)
            authConfigured = identity.configured ?? authConfigured
            identityError = nil
            device = nil
            deviceState = .idle
            vault.saveFromJar()
        } else {
            // 权威匿名：cookie 没带上；不能假装已登录，并清掉当前 origin 旧凭证。
            vault.clear()
            phase = .anonymous
            authConfigured = identity.configured ?? authConfigured
            identityError = nil
            device = nil
            deviceState = .failed("登录成功，但会话没有保存成功，请重试。")
        }
    }

    // MARK: - Logout

    func logout() async {
        guard !logoutInFlight else { return }
        guard case .signedIn = phase else {
            // 未登录但可能正在设备码登录/确认：登出意图也要作废在途流程，
            // 防止确认中的迟到响应把身份恢复成已登录。
            switch deviceState {
            case .starting, .waiting:
                cancelDeviceLogin()
            default:
                break
            }
            return
        }
        logoutInFlight = true
        logoutError = nil
        logoutNotice = nil
        resetPolling()
        _ = advanceGeneration()
        let gen = generation
        defer { logoutInFlight = false }

        do {
            let response = try await api.logoutWithCookies()
            guard gen == generation, !Task.isCancelled else { return }
            // 服务端确认登出后，才应用清 cookie 响应、清当前 origin 凭证并转匿名。
            response.applyingCookies(to: api.cookieJar)
            vault.clear()
            phase = .anonymous
            identityError = nil
            if response.value.revokeFailed == true {
                logoutNotice = "已退出本机登录；GitHub 授权撤销未得到确认，请稍后到 GitHub 设置中检查。"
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

    // MARK: - Helpers

    private func advanceGeneration() -> Int {
        generation += 1
        return generation
    }

    private func isCurrent(_ gen: Int) -> Bool {
        generation == gen
    }

    /// 被取消/登出作废的响应可能已经通过服务端 Set-Cookie 落进了当前 origin 的
    /// jar；必须再清一次，避免迟到 cookie 在后续 identity 时“复活”旧会话。
    /// 若登出还在进行，最终清理由 logout 的成功/失败分支负责（失败时保留凭证）。
    private func discardStaleResponse() {
        guard !logoutInFlight else { return }
        if case .signedIn = phase { return }
        vault.clear()
    }
}

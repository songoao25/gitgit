import Foundation
import Observation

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

    private let api: APIClient
    private var pollTask: Task<Void, Never>?

    init(api: APIClient = APIClient()) {
        self.api = api
    }

    var user: AuthUser? {
        if case .signedIn(let user) = phase { return user }
        return nil
    }

    /// 读 /api/auth/me?mode=identity。启动时和进入“我的”时调用。
    func loadIdentity() async {
        guard !isCheckingIdentity else { return }
        isCheckingIdentity = true
        defer { isCheckingIdentity = false }

        CookieVault.restoreIfNeeded(for: APIClient.baseURL)
        do {
            let identity = try await api.identity()
            if let user = identity.user {
                phase = .signedIn(user)
            } else {
                phase = .anonymous
            }
            authConfigured = identity.configured ?? authConfigured
            identityError = nil
        } catch let error as APIError {
            if phase == .unknown { identityError = error.message }
        } catch {
            if phase == .unknown { identityError = "无法确认登录状态，请重试。" }
        }
    }

    // MARK: - Device flow

    func startDeviceLogin() async {
        switch deviceState {
        case .starting, .waiting:
            return
        default:
            break
        }
        cancelDeviceLogin()
        logoutNotice = nil
        logoutError = nil
        deviceState = .starting
        do {
            let started = try await api.deviceStart()
            guard deviceState == .starting else { return }
            device = started
            deviceState = .waiting
            schedulePolling(for: started)
        } catch let error as APIError {
            deviceState = .failed(error.message)
        } catch {
            deviceState = .failed("无法开始登录，请稍后重试。")
        }
    }

    func cancelDeviceLogin() {
        pollTask?.cancel()
        pollTask = nil
        device = nil
        deviceState = .idle
    }

    private func schedulePolling(for started: DeviceStartResponse) {
        pollTask?.cancel()
        pollTask = Task { [weak self] in
            guard let self else { return }
            let deadline = Date().addingTimeInterval(TimeInterval(started.expiresIn))
            var interval = max(started.interval, 5)

            while !Task.isCancelled {
                do {
                    try await Task.sleep(for: .seconds(interval))
                } catch {
                    return
                }
                if Date() >= deadline {
                    self.device = nil
                    self.deviceState = .failed("设备码已过期，请重新获取。")
                    return
                }
                do {
                    let poll = try await self.api.devicePoll(deviceCode: started.deviceCode)
                    if poll.ok == true, let user = poll.user {
                        self.device = nil
                        self.deviceState = .idle
                        await self.finishLogin(user)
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
                } catch let error as APIError {
                    if case .http(let status, _) = error, status != 429, !(500..<600).contains(status) {
                        self.device = nil
                        self.deviceState = .failed(error.message)
                        return
                    }
                    // 网络抖动、限流、5xx：继续轮询，直到设备码过期。
                    continue
                } catch {
                    continue
                }
            }
        }
    }

    private func finishLogin(_ user: AuthUser) async {
        phase = .signedIn(user)
        identityError = nil
        CookieVault.saveFromSharedStorage(for: APIClient.baseURL)
        do {
            let identity = try await api.identity()
            if let confirmed = identity.user {
                phase = .signedIn(confirmed)
                authConfigured = identity.configured ?? authConfigured
            } else {
                // 轮询成功但 cookie 没带上，不能假装已登录。
                phase = .anonymous
                deviceState = .failed("登录成功，但会话没有保存成功，请重试。")
            }
        } catch {
            // 轮询已经成功；身份确认网络失败时保留轮询返回的 user。
        }
    }

    // MARK: - Logout

    func logout() async {
        guard !logoutInFlight, case .signedIn = phase else { return }
        logoutInFlight = true
        logoutError = nil
        logoutNotice = nil
        defer { logoutInFlight = false }

        do {
            let response = try await api.logout()
            cancelDeviceLogin()
            CookieVault.clear()
            phase = .anonymous
            if response.revokeFailed == true {
                logoutNotice = "已退出本机登录；GitHub 授权撤销未得到确认，请稍后到 GitHub 设置中检查。"
            }
        } catch let error as APIError {
            logoutError = error.message
        } catch {
            logoutError = "退出登录失败，请重试。"
        }
    }
}

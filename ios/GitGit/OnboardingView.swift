import SwiftUI

struct OnboardingView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        ZStack {
            if scheme == .dark {
                Color(hex: 0x07080C).ignoresSafeArea()
                RadialGradient(
                    colors: [GG.brandMid.opacity(0.22), Color.clear],
                    center: .top,
                    startRadius: 8,
                    endRadius: 280
                )
                .ignoresSafeArea()
            } else {
                GG.brandGradient.ignoresSafeArea()
            }
            VStack(spacing: 0) {
                Spacer()
                Text("gitgit")
                    .font(.system(size: 52, weight: .heavy, design: .serif))
                    .foregroundStyle(.white)
                    .accessibilityIdentifier("onboarding.brand")
                Text("像刷短视频一样刷 GitHub")
                    .font(.title3.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.92))
                    .padding(.top, 10)
                VStack(alignment: .leading, spacing: 16) {
                    row("rectangle.stack", "一屏一个仓库", "先看它能做什么，再看演示图和星标。")
                    row("star", "星标", "点一下即可星标，并与 GitHub 同步。")
                    row("tuningfork", "复刻", "想改代码，一键复刻到自己的账号。")
                }
                .padding(22)
                .background(.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                .padding(.horizontal, 24)
                .padding(.top, 28)
                Spacer()
                Text("gitgit 是非官方客户端，与 GitHub, Inc. 及 Git 项目无关。")
                    .font(.footnote)
                    .foregroundStyle(.white.opacity(0.78))
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 28)
                    .padding(.bottom, 16)
                VStack(spacing: 10) {
                    Button {
                        model.finishOnboarding()
                        model.showSignIn = true
                    } label: {
                        Text("用 GitHub 登录")
                            .font(.headline)
                            .frame(maxWidth: .infinity)
                            .frame(height: 50)
                            .background(.white, in: Capsule())
                            .foregroundStyle(GG.brandMid)
                    }
                    .accessibilityIdentifier("onboarding.signin")
                    Button {
                        model.finishOnboarding()
                    } label: {
                        Text("先逛逛")
                            .font(.headline)
                            .frame(maxWidth: .infinity)
                            .frame(height: 50)
                            .foregroundStyle(.white)
                    }
                    .accessibilityIdentifier("onboarding.skip")
                }
                .padding(.horizontal, 24)
                .padding(.bottom, 28)
            }
        }
    }

    private func row(_ icon: String, _ title: String, _ sub: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: icon)
                .font(.title3)
                .foregroundStyle(.white)
                .frame(width: 28)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.headline).foregroundStyle(.white)
                Text(sub).font(.subheadline).foregroundStyle(.white.opacity(0.82))
            }
        }
    }
}

struct SignInView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var start: DeviceStart?
    @State private var status = "正在准备登录…"
    @State private var polling = false
    @State private var usedIOS = true

    var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                Wordmark(size: 32)
                Text("在 GitHub 输入下面的验证码完成授权。gitgit 不会看到你的密码。")
                    .font(.subheadline)
                    .foregroundStyle(GG.muted)
                    .multilineTextAlignment(.center)
                if let start {
                    Text(start.userCode)
                        .font(.system(size: 36, weight: .bold, design: .monospaced))
                        .tracking(2)
                        .accessibilityIdentifier("signin.code")
                    Button("复制验证码") {
                        UIPasteboard.general.string = start.userCode
                        model.toast = "已复制"
                    }
                    .buttonStyle(.bordered)
                    Link("打开 GitHub 授权页", destination: URL(string: start.verificationUri) ?? URL(string: "https://github.com/login/device")!)
                        .font(.headline)
                }
                Text(status)
                    .font(.footnote)
                    .foregroundStyle(GG.muted)
                Spacer()
                Text("非官方应用。授权范围用于星标、复刻、关注和通知。")
                    .font(.caption)
                    .foregroundStyle(GG.muted)
                    .multilineTextAlignment(.center)
            }
            .padding(24)
            .navigationTitle("登录")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("关闭") { dismiss() }
                }
            }
            .task { await begin() }
        }
    }

    private func begin() async {
        do {
            await model.api.resolveSite()
            do {
                start = try await model.api.postStartIOS()
                usedIOS = true
            } catch {
                start = try await model.api.startDeviceFlowFallback()
                usedIOS = false
            }
            status = "等待你在 GitHub 确认…"
            await poll()
        } catch {
            status = error.localizedDescription
        }
    }

    private func poll() async {
        guard let start else { return }
        polling = true
        let deadline = Date().addingTimeInterval(TimeInterval(start.expiresIn ?? 900))
        var interval = UInt64(max(start.interval ?? 5, 5)) * 1_000_000_000
        while Date() < deadline && polling {
            try? await Task.sleep(nanoseconds: interval)
            do {
                let res = try await model.api.pollDeviceFlow(deviceCode: start.deviceCode, preferIOS: usedIOS)
                if res.pending == true {
                    if let next = res.interval { interval = UInt64(max(next, 5)) * 1_000_000_000 }
                    continue
                }
                if let token = res.accessToken, !token.isEmpty {
                    KeychainStore.saveToken(token)
                    model.api.token = token
                }
                if let u = res.user {
                    model.user = SessionUser(id: u.id, login: u.login, avatar: u.avatar)
                } else {
                    await model.refreshIdentity()
                }
                if model.user != nil {
                    status = "已登录"
                    model.toast = "已登录 @\(model.user!.login)"
                    dismiss()
                    return
                }
                if res.ok == true {
                    await model.refreshIdentity()
                    if model.user != nil {
                        dismiss()
                        return
                    }
                }
                if let err = res.error {
                    status = err
                    return
                }
            } catch {
                status = error.localizedDescription
            }
        }
        polling = false
    }
}

extension APIClient {
    func postStartIOS() async throws -> DeviceStart {
        try await postSitePublic("/api/auth/ios", body: ["action": "start"], as: DeviceStart.self)
    }

    func startDeviceFlowFallback() async throws -> DeviceStart {
        try await postSitePublic("/api/auth/device", body: ["action": "start"], as: DeviceStart.self)
    }

    func postSitePublic<T: Decodable>(_ path: String, body: [String: Any], as: T.Type) async throws -> T {
        try await postSiteExposed(path, body: body, as: T.self)
    }
}

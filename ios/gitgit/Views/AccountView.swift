import SwiftUI
import UIKit

@MainActor
struct AccountView: View {
    @Environment(SessionStore.self) private var session
    @AppStorage("appAppearance") private var appearanceRaw = AppAppearance.dark.rawValue
    @State private var copied = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    accountSection
                    if let notice = session.logoutNotice {
                        noticeBanner(notice)
                    }
                    deviceSection
                    settingsSection
                    aboutSection
                }
                .padding(16)
            }
            .background(GGColor.background.ignoresSafeArea())
            .navigationTitle("我的")
            .task { await session.loadIdentity() }
        }
    }

    // MARK: - Account

    @ViewBuilder
    private var accountSection: some View {
        switch session.phase {
        case .unknown:
            if let error = session.identityError, !session.isCheckingIdentity {
                ErrorStateView(title: "无法确认登录状态", message: error) {
                    Task { await session.loadIdentity() }
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 16)
            } else {
                ProgressView("正在确认登录状态…")
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 28)
            }
        case .anonymous:
            anonymousCard
        case .signedIn(let user):
            signedInCard(user)
        }
    }

    private var anonymousCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Image(systemName: "person.crop.circle")
                    .font(.system(size: 40))
                    .foregroundStyle(GGColor.muted)
                VStack(alignment: .leading, spacing: 2) {
                    Text("未登录")
                        .font(.headline)
                        .foregroundStyle(GGColor.text)
                    Text("用 GitHub 设备码登录，不用输入密码。")
                        .font(.footnote)
                        .foregroundStyle(GGColor.muted)
                }
            }
            if session.authConfigured {
                Button {
                    Task { await session.startDeviceLogin() }
                } label: {
                    Label("使用 GitHub 登录", systemImage: "key.fill")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .tint(GGColor.accent)
                .disabled(isDeviceBusy)
                .accessibilityIdentifier("account.login")
            } else {
                Text("服务端暂未开启登录。")
                    .font(.footnote)
                    .foregroundStyle(GGColor.muted)
            }
            if let error = session.identityError {
                Text(error)
                    .font(.footnote)
                    .foregroundStyle(GGColor.danger)
            }
            if session.localCredentialCleanupPending {
                if let error = session.logoutError {
                    Text(error)
                        .font(.footnote)
                        .foregroundStyle(GGColor.danger)
                }
                Button("重试清除本机凭证") {
                    session.retryLocalCredentialCleanup()
                }
                .buttonStyle(.bordered)
                .tint(GGColor.danger)
                .accessibilityIdentifier("account.retryCleanup")
            }
        }
        .padding(16)
        .ggCard()
    }

    private func signedInCard(_ user: AuthUser) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                AvatarView(url: user.avatarURL, name: user.login, size: 48)
                VStack(alignment: .leading, spacing: 2) {
                    Text("@\(user.login)")
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(GGColor.text)
                        .accessibilityIdentifier("account.loginName")
                    Text("已登录")
                        .font(.footnote)
                        .foregroundStyle(GGColor.muted)
                }
            }
            if let error = session.logoutError {
                Text(error)
                    .font(.footnote)
                    .foregroundStyle(GGColor.danger)
            }
            if let error = session.sessionPersistenceError {
                Text(error)
                    .font(.footnote)
                    .foregroundStyle(GGColor.danger)
            }
            Button(role: .destructive) {
                Task { await session.logout() }
            } label: {
                Group {
                    if session.logoutInFlight {
                        ProgressView().controlSize(.small)
                    } else {
                        Text("退出登录")
                    }
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.bordered)
            .tint(GGColor.danger)
            .disabled(session.logoutInFlight)
            .accessibilityIdentifier("account.logout")
        }
        .padding(16)
        .ggCard()
    }

    private var isDeviceBusy: Bool {
        if session.canRetryDeviceConfirmation { return true }
        switch session.deviceState {
        case .starting, .waiting, .confirming: return true
        default: return false
        }
    }

    private func noticeBanner(_ text: String) -> some View {
        HStack(alignment: .top, spacing: 8) {
            Image(systemName: "exclamationmark.circle")
            Text(text)
                .font(.footnote)
        }
        .foregroundStyle(GGColor.muted)
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .ggCard(cornerRadius: 12)
    }

    // MARK: - Device flow

    @ViewBuilder
    private var deviceSection: some View {
        switch session.deviceState {
        case .idle:
            EmptyView()
        case .starting:
            VStack(spacing: 10) {
                ProgressView()
                Text("正在获取设备码…")
                    .font(.footnote)
                    .foregroundStyle(GGColor.muted)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 16)
        case .waiting:
            if let device = session.device {
                deviceCodeCard(device)
            }
        case .confirming:
            VStack(spacing: 10) {
                ProgressView()
                Text("正在确认登录…")
                    .font(.footnote)
                    .foregroundStyle(GGColor.muted)
                Button("取消") {
                    session.cancelDeviceLogin()
                }
                .buttonStyle(.bordered)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 16)
            .ggCard()
        case .failed(let message):
            VStack(alignment: .leading, spacing: 10) {
                Text(message)
                    .font(.subheadline)
                    .foregroundStyle(GGColor.danger)
                HStack {
                    if session.canRetryDeviceConfirmation {
                        Button("重试确认") {
                            Task { await session.retryDeviceConfirmation() }
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(GGColor.accent)
                        .accessibilityIdentifier("device.retryConfirm")
                    } else {
                        Button("重新获取设备码") {
                            Task { await session.startDeviceLogin() }
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(GGColor.accent)
                    }
                    Button("取消") {
                        session.cancelDeviceLogin()
                    }
                    .buttonStyle(.bordered)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(16)
            .ggCard()
        }
    }

    private func deviceCodeCard(_ device: DeviceStartResponse) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("在浏览器打开 GitHub 的授权页面，输入下面的设备码：")
                .font(.subheadline)
                .foregroundStyle(GGColor.text)

            Button {
                copyCode(device.userCode)
            } label: {
                Text(device.userCode)
                    .font(.system(size: 30, weight: .bold, design: .monospaced))
                    .kerning(2)
                    .foregroundStyle(GGColor.text)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 12)
                    .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(GGColor.chipBackground))
                    .overlay(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .stroke(GGColor.border, style: StrokeStyle(lineWidth: 1, dash: [5, 4]))
                    )
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("device.code")
            .accessibilityLabel("设备码 \(device.userCode)，点按复制")

            HStack(spacing: 10) {
                Button {
                    copyCode(device.userCode)
                } label: {
                    Label(copied ? "已复制" : "复制设备码", systemImage: "doc.on.doc")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
                .accessibilityIdentifier("device.copy")

                Button {
                    openVerification(device)
                } label: {
                    Label("打开 GitHub 授权页", systemImage: "arrow.up.right.square")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .tint(GGColor.accent)
                .disabled(allowedVerificationURL(device) == nil)
                .accessibilityIdentifier("device.open")
            }
            .font(.footnote)

            if allowedVerificationURL(device) == nil {
                Text(session.configuration.allowsExternalNavigation
                     ? "服务端返回的授权地址不是预期的 GitHub HTTPS 地址，已拒绝打开。"
                     : "隔离测试模式已禁用外部 GitHub 授权页跳转。")
                    .font(.footnote)
                    .foregroundStyle(GGColor.danger)
            }

            HStack(spacing: 8) {
                ProgressView().controlSize(.small)
                Text("等待 GitHub 授权… 设备码 \(max(device.expiresIn / 60, 1)) 分钟内有效")
                    .font(.footnote)
                    .foregroundStyle(GGColor.muted)
            }

            Button("取消登录") {
                session.cancelDeviceLogin()
            }
            .font(.footnote)
            .buttonStyle(.borderless)
        }
        .padding(16)
        .ggCard()
    }

    private func copyCode(_ code: String) {
        UIPasteboard.general.string = code
        copied = true
        Task {
            try? await Task.sleep(for: .seconds(2))
            copied = false
        }
    }

    /// 生产构建只接受预期的 GitHub HTTPS 授权地址（https://github.com/login/device）；
    /// 非生产构建一律禁用外跳，不把服务端返回的任意 URL 交给系统浏览器。
    private func allowedVerificationURL(_ device: DeviceStartResponse) -> URL? {
        ExternalLinkPolicy.deviceVerificationURL(for: device, configuration: session.configuration)
    }

    private func openVerification(_ device: DeviceStartResponse) {
        guard session.configuration.allowsExternalNavigation,
              let url = allowedVerificationURL(device) else { return }
        UIApplication.shared.open(url)
    }

    // MARK: - Settings

    private var settingsSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("设置")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(GGColor.muted)
            VStack(alignment: .leading, spacing: 8) {
                Text("外观")
                    .font(.subheadline)
                    .foregroundStyle(GGColor.text)
                Picker("外观", selection: $appearanceRaw) {
                    ForEach(AppAppearance.allCases) { appearance in
                        Text(appearance.rawValue).tag(appearance.rawValue)
                    }
                }
                .pickerStyle(.segmented)
            }
            .padding(14)
            .ggCard(cornerRadius: 12)
        }
    }

    private var aboutSection: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("关于")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(GGColor.muted)
            Text("gitgit \(appVersion)")
                .font(.footnote)
                .foregroundStyle(GGColor.text)
            Text(session.configuration.isProduction
                 ? "像刷抖音一样刷 GitHub。数据来自 gitgit.songsong.win 与 GitHub。"
                 : "隔离测试模式（\(session.configuration.mode.rawValue)）：数据来自本机 fixture，不访问生产。")
                .font(.footnote)
                .foregroundStyle(GGColor.muted)
        }
    }

    private var appVersion: String {
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.1.0"
        let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "1"
        return "\(version) (\(build))"
    }
}

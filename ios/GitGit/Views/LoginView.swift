import SwiftUI

struct LoginView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme
    @State private var userCode = ""
    @State private var deviceCode = ""
    @State private var verifyURL = "https://github.com/login/device"
    @State private var status = ""
    @State private var busy = false

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                Text(Copy.brand).font(.system(size: 32, weight: .heavy, design: .serif))
                Text(Copy.t("登录后可以星标、复刻、关注、评论、审 PR 和看通知。令牌只存在这台设备的钥匙串里。",
                             "Sign in to star, fork, follow, comment, review pull requests and read notifications. The token stays in this device Keychain."))
                    .foregroundStyle(GGTheme.muted(scheme))
                Text(Copy.t("授权范围：公开仓库、资料、关注、通知等，不含删除仓库或管理组织。",
                             "Scopes: public repos, profile, follow, notifications. No repo deletion or org admin."))
                    .font(.footnote)
                    .foregroundStyle(GGTheme.muted(scheme))
                if !userCode.isEmpty {
                    Text(Copy.t("在 GitHub 输入这个代码", "Enter this code on GitHub"))
                    Text(userCode)
                        .font(.system(size: 32, weight: .bold, design: .monospaced))
                        .textSelection(.enabled)
                    Button(Copy.t("复制代码并打开 GitHub", "Copy code and open GitHub")) {
                        UIPasteboard.general.string = userCode
                        if let url = URL(string: verifyURL) {
                            UIApplication.shared.open(url)
                        }
                    }
                    .buttonStyle(.borderedProminent)
                } else {
                    Button(Copy.login) { Task { await start() } }
                        .buttonStyle(.borderedProminent)
                        .disabled(busy)
                }
                if !status.isEmpty { Text(status).font(.footnote) }
                Text(Copy.unofficial).font(.footnote).foregroundStyle(GGTheme.muted(scheme))
                Spacer()
            }
            .padding(24)
            .navigationTitle(Copy.login)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(Copy.t("关闭", "Close")) { dismiss() } } }
        }
    }

    private func start() async {
        busy = true
        status = Copy.t("正在向 GitHub 申请登录码…", "Asking GitHub for a sign-in code…")
        do {
            let body = try JSONSerialization.data(withJSONObject: ["action": "start"])
            let start: DeviceStart = try await model.api.siteJSON("/api/auth/ios", method: "POST", body: body, as: DeviceStart.self)
            userCode = start.user_code
            deviceCode = start.device_code
            verifyURL = start.verification_uri
            UIPasteboard.general.string = start.user_code
            if let url = URL(string: start.verification_uri) {
                await UIApplication.shared.open(url)
            }
            await poll(interval: start.interval ?? 5)
        } catch {
            status = error.localizedDescription
        }
        busy = false
    }

    private func poll(interval: Int) async {
        var wait = interval
        for _ in 0..<120 {
            try? await Task.sleep(nanoseconds: UInt64(wait) * 1_000_000_000)
            do {
                let body = try JSONSerialization.data(withJSONObject: ["action": "poll", "device_code": deviceCode])
                let poll: IOSAuthPoll = try await model.api.siteJSON("/api/auth/ios", method: "POST", body: body, as: IOSAuthPoll.self)
                if poll.pending == true {
                    wait = poll.interval ?? wait
                    status = Copy.t("等待你在 GitHub 确认…", "Waiting for GitHub confirmation…")
                    continue
                }
                if let token = poll.access_token, poll.ok == true {
                    KeychainStore.saveToken(token)
                    await model.refreshMe()
                    await model.refreshUnread()
                    dismiss()
                    return
                }
                status = poll.error ?? Copy.t("登录没完成", "Sign-in did not finish")
                return
            } catch {
                status = error.localizedDescription
            }
        }
    }
}

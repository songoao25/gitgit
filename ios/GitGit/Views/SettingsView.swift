import SwiftUI

struct SettingsView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        Form {
            Section(Copy.appearance) {
                Picker(Copy.appearance, selection: Binding(
                    get: { model.themeOverride },
                    set: { model.setTheme($0) }
                )) {
                    Text(Copy.t("跟随系统", "System")).tag("system")
                    Text(Copy.t("浅色", "Light")).tag("light")
                    Text(Copy.t("深色", "Dark")).tag("dark")
                }
                .pickerStyle(.segmented)
            }
            Section(Copy.later) {
                if model.later.isEmpty {
                    Text(Copy.t("还没有稍后看的项目", "Nothing saved for later")).foregroundStyle(.secondary)
                }
                ForEach(model.later) { item in
                    NavigationLink(item.full_name) { DetailView(item: item) }
                }
            }
            Section(Copy.history) {
                ForEach(model.history.prefix(20)) { item in
                    NavigationLink(item.full_name) { DetailView(item: item) }
                }
            }
            Section(Copy.t("拉黑名单", "Blocked users")) {
                if model.blockedUsers.isEmpty {
                    Text(Copy.t("没有拉黑任何人", "Nobody is blocked")).foregroundStyle(.secondary)
                }
                ForEach(Array(model.blockedUsers).sorted(), id: \.self) { login in
                    Text(login)
                }
            }
            Section {
                if model.me != nil {
                    Button(Copy.logout, role: .destructive) { model.signOut() }
                } else {
                    Button(Copy.login) { model.showLogin = true }
                }
            }
            Section(Copy.about) {
                Text(Copy.unofficial)
                Text(Copy.t("评论可举报、可拉黑。被多人举报的评论会先隐藏，等待审核。",
                             "Comments can be reported or blocked. Repeatedly reported comments are hidden for review."))
                    .font(.footnote)
                    .foregroundStyle(GGTheme.muted(scheme))
                Text("win.songsong.gitgit · 1.0.0")
                    .font(.footnote.monospaced())
            }
        }
        .navigationTitle(Copy.settings)
        .toolbarMinimizeBehavior(.onScrollDown, for: .navigationBar)
    }
}

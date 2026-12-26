import SwiftUI

struct NotificationsView: View {
    @EnvironmentObject var model: AppModel
    @State private var notes: [GHNotification] = []
    @State private var errorText: String?

    var body: some View {
        NavigationStack {
            Group {
                if model.api.token == nil {
                    VStack(spacing: 12) {
                        Text(Copy.t("登录后看 GitHub 通知", "Sign in to see GitHub notifications"))
                        Button(Copy.login) { model.showLogin = true }.buttonStyle(.glassProminent)
                    }
                } else {
                    List(notes) { note in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(note.subject.title).font(.headline)
                            Text("\(note.repository.full_name) · \(note.subject.type)")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        .opacity(note.unread ? 1 : 0.6)
                        .onTapGesture { Task { await mark(note) } }
                    }
                    .refreshable { await load() }
                }
            }
            .ggBackground()
            .navigationTitle(Copy.notices)
            .toolbarMinimizeBehavior(.onScrollDown, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(Copy.t("全部已读", "Mark all read")) { Task { await markAll() } }
                }
            }
            .task { await load() }
            .overlay { if let errorText { Text(errorText) } }
        }
    }

    private func load() async {
        guard model.api.token != nil else { return }
        do {
            notes = try await model.api.get("/notifications?all=1&per_page=50")
            await model.refreshUnread()
        } catch { errorText = error.localizedDescription }
    }

    private func mark(_ note: GHNotification) async {
        try? await model.api.empty("/notifications/threads/\(note.id)", method: "PATCH")
        await load()
    }

    private func markAll() async {
        try? await model.api.raw("/notifications", method: "PUT", body: Data("{\"read\":true}".utf8))
        await load()
    }
}

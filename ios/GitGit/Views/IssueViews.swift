import SwiftUI

struct IssueListView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    let repo: String
    @State private var issues: [GHIssue] = []
    @State private var title = ""
    @State private var bodyText = ""
    @State private var errorText: String?

    var body: some View {
        NavigationStack {
            List {
                Section(Copy.t("新 Issue", "New issue")) {
                    TextField(Copy.t("标题", "Title"), text: $title)
                    TextField(Copy.t("说明", "Description"), text: $bodyText, axis: .vertical)
                    Button(Copy.t("提交", "Submit")) { Task { await create() } }
                        .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                ForEach(issues.filter { !$0.isPull }) { issue in
                    NavigationLink {
                        IssueDetailView(repo: repo, issue: issue)
                    } label: {
                        VStack(alignment: .leading) {
                            Text("#\(issue.number) \(issue.title)")
                            Text(issue.user?.login ?? "").font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .navigationTitle(Copy.issues)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(Copy.t("关闭", "Close")) { dismiss() } } }
            .task { await load() }
            .overlay { if let errorText { Text(errorText) } }
        }
    }

    private func load() async {
        do { issues = try await model.api.get("/repos/\(repo)/issues?per_page=30") }
        catch { errorText = error.localizedDescription }
    }

    private func create() async {
        guard model.api.token != nil else { model.showLogin = true; return }
        let payload = try? JSONSerialization.data(withJSONObject: ["title": title, "body": bodyText])
        do {
            _ = try await model.api.raw("/repos/\(repo)/issues", method: "POST", body: payload)
            title = ""; bodyText = ""
            await load()
        } catch { errorText = error.localizedDescription }
    }
}

struct IssueDetailView: View {
    @EnvironmentObject var model: AppModel
    let repo: String
    let issue: GHIssue
    @State private var comments: [GHComment] = []
    @State private var draft = ""

    var body: some View {
        List {
            Section {
                Text(issue.title).font(.headline)
                Text(issue.body ?? "")
            }
            ForEach(comments) { comment in
                VStack(alignment: .leading) {
                    Text(comment.user?.login ?? "").font(.caption.weight(.semibold))
                    Text(comment.body ?? "")
                }
            }
            Section {
                TextField(Copy.t("回复", "Reply"), text: $draft)
                Button(Copy.t("发送", "Send")) { Task { await send() } }
            }
        }
        .navigationTitle("#\(issue.number)")
        .task { comments = (try? await model.api.get("/repos/\(repo)/issues/\(issue.number)/comments")) ?? [] }
    }

    private func send() async {
        guard model.api.token != nil else { model.showLogin = true; return }
        let payload = try? JSONSerialization.data(withJSONObject: ["body": draft])
        _ = try? await model.api.raw("/repos/\(repo)/issues/\(issue.number)/comments", method: "POST", body: payload)
        draft = ""
        comments = (try? await model.api.get("/repos/\(repo)/issues/\(issue.number)/comments")) ?? comments
    }
}

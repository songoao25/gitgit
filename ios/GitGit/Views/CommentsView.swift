import SwiftUI

struct CommentsView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    let repo: String
    @State private var comments: [SiteComment] = []
    @State private var draft = ""
    @State private var errorText: String?

    var body: some View {
        NavigationStack {
            VStack {
                List {
                    ForEach(visible(comments)) { comment in
                        commentRow(comment)
                        ForEach(visible(comment.replies ?? [])) { reply in
                            commentRow(reply).padding(.leading, 24)
                        }
                    }
                }
                HStack {
                    TextField(Copy.t("说点什么…", "Say something…"), text: $draft)
                        .textFieldStyle(.roundedBorder)
                    Button(Copy.t("发送", "Send")) { Task { await send() } }
                        .disabled(draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                .padding()
            }
            .navigationTitle(Copy.comment)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(Copy.t("关闭", "Close")) { dismiss() } } }
            .task { await load() }
            .overlay { if let errorText { Text(errorText).padding() } }
        }
    }

    private func visible(_ list: [SiteComment]) -> [SiteComment] {
        list.filter { !model.blockedUsers.contains($0.login.lowercased()) }
    }

    private func commentRow(_ comment: SiteComment) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                AvatarView(url: comment.avatar, size: 24)
                Text(comment.login).font(.subheadline.weight(.semibold))
                Spacer()
                Menu {
                    Button(Copy.report) { Task { await report(comment.id) } }
                    Button(Copy.block, role: .destructive) { model.blockUser(comment.login) }
                } label: {
                    Image(systemName: "ellipsis")
                }
            }
            Text(comment.body)
        }
        .padding(.vertical, 4)
    }

    private func load() async {
        do {
            let key = repo.lowercased().addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? repo.lowercased()
            let list: SiteCommentList = try await model.api.siteJSON("/api/comments?repo=\(key)", as: SiteCommentList.self)
            comments = list.comments
        } catch {
            errorText = error.localizedDescription
        }
    }

    private func send() async {
        guard model.api.token != nil else { model.showLogin = true; return }
        let body = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        let payload = try? JSONSerialization.data(withJSONObject: ["repo": repo.lowercased(), "body": body])
        do {
            struct Created: Codable { var ok: Bool?; var held: Bool?; var id: Int? }
            let created = try await model.api.siteJSON("/api/comments", method: "POST", body: payload, as: Created.self)
            if created.held == true {
                model.toast = Copy.t("已提交审核，通过后显示", "Submitted for review")
            }
            draft = ""
            await load()
        } catch {
            errorText = error.localizedDescription
        }
    }

    private func report(_ id: Int) async {
        guard model.api.token != nil else { model.showLogin = true; return }
        let payload = try? JSONSerialization.data(withJSONObject: ["action": "report", "id": id])
        do {
            struct Ack: Codable { var ok: Bool?; var counted: Bool? }
            _ = try await model.api.siteJSON("/api/comments", method: "POST", body: payload, as: Ack.self)
            model.toast = Copy.t("已举报，谢谢", "Reported. Thank you.")
        } catch {
            errorText = error.localizedDescription
        }
    }
}

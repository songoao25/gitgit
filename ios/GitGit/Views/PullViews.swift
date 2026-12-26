import SwiftUI

struct PullListView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    let repo: String
    @State private var pulls: [GHPull] = []
    @State private var errorText: String?

    var body: some View {
        NavigationStack {
            List(pulls) { pull in
                NavigationLink {
                    PullReviewView(repo: repo, number: pull.number)
                } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("#\(pull.number) \(pull.title)").font(.headline)
                        Text(pull.user?.login ?? "").font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle(Copy.pulls)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(Copy.t("关闭", "Close")) { dismiss() } } }
            .overlay { if let errorText { Text(errorText) } }
            .task { await load() }
        }
    }

    private func load() async {
        do {
            pulls = try await model.api.get("/repos/\(repo)/pulls?per_page=30")
        } catch {
            if repo.isEmpty {
                pulls = (try? await model.api.get("/repos/apple/swift/pulls?per_page=10")) ?? []
            }
            if pulls.isEmpty { errorText = error.localizedDescription }
        }
    }
}

struct PullReviewView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.colorScheme) private var scheme
    let repo: String
    let number: Int
    @State private var pull: GHPull?
    @State private var files: [GHFile] = []
    @State private var reviewBody = ""
    @State private var message: String?

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let pull {
                        Text(pull.title).font(.title2.weight(.bold))
                        Text("#\(pull.number) · \(pull.user?.login ?? "") · \(pull.state)")
                            .foregroundStyle(GGTheme.muted(scheme))
                        if let body = pull.body, !body.isEmpty { Text(body) }
                        HStack {
                            Label("+\(pull.additions ?? 0)", systemImage: "plus")
                            Label("-\(pull.deletions ?? 0)", systemImage: "minus")
                            Text(Copy.t("\(pull.changed_files ?? files.count) 个文件", "\(pull.changed_files ?? files.count) files"))
                        }
                        .font(.subheadline.weight(.semibold))
                    }
                    ForEach(files) { file in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(file.filename).font(.footnote.weight(.semibold))
                            Text(file.patch ?? Copy.t("二进制或过大，无补丁预览", "No patch preview"))
                                .font(.system(.caption2, design: .monospaced))
                                .foregroundStyle(GGTheme.muted(scheme))
                                .lineLimit(12)
                        }
                        .padding(10)
                        .background(GGTheme.card(scheme), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                }
                .padding(16)
            }
            reviewBar
        }
        .ggBackground()
        .navigationTitle(Copy.t("审 PR", "Review"))
        .navigationBarTitleDisplayMode(.inline)
        .ggMinimizeNavigationBar()
        .task { await load() }
    }

    private var reviewBar: some View {
        VStack(alignment: .leading, spacing: 10) {
            TextField(Copy.t("写下评审意见", "Write a review"), text: $reviewBody, axis: .vertical)
                .textFieldStyle(.roundedBorder)
            GlassEffectContainer(spacing: 10) {
                HStack {
                    Button(Copy.approve) { Task { await submit("APPROVE") } }
                        .buttonStyle(.glassProminent)
                    Button(Copy.requestChanges) { Task { await submit("REQUEST_CHANGES") } }
                        .buttonStyle(.glass)
                    Button(Copy.commentReview) { Task { await submit("COMMENT") } }
                        .buttonStyle(.glass)
                }
                .font(.footnote.weight(.semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.75)
            }
            if let message { Text(message).font(.footnote) }
        }
        .padding(12)
        .ggGlass(cornerRadius: 22)
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
    }

    private func load() async {
        pull = try? await model.api.get("/repos/\(repo)/pulls/\(number)")
        files = (try? await model.api.get("/repos/\(repo)/pulls/\(number)/files?per_page=30")) ?? []
    }

    private func submit(_ event: String) async {
        guard model.api.token != nil else { model.showLogin = true; return }
        let payload: [String: Any] = ["event": event, "body": reviewBody]
        let data = try? JSONSerialization.data(withJSONObject: payload)
        do {
            _ = try await model.api.raw("/repos/\(repo)/pulls/\(number)/reviews", method: "POST", body: data)
            message = Copy.t("评审已提交", "Review submitted")
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        } catch {
            message = error.localizedDescription
        }
    }
}

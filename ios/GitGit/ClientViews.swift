import SwiftUI

struct NewsDetailView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    let item: NewsItem
    @State private var paragraphs: [String] = []
    @State private var loading = true

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text(item.source).font(.caption.weight(.semibold)).foregroundStyle(GG.muted)
                    Text(item.title).font(.title2.weight(.bold))
                    if loading { ProgressView("正在加载全文") }
                    ForEach(Array(paragraphs.enumerated()), id: \.offset) { _, p in
                        Text(p).font(.body)
                    }
                    if let url = URL(string: item.url) {
                        Link("阅读原文", destination: url)
                    }
                }
                .padding(16)
            }
            .navigationTitle("资讯")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(GG.canvas, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("关闭") { dismiss() } } }
            .task {
                if let art = try? await model.api.newsArticle(item), let ps = art.paragraphs, !ps.isEmpty {
                    paragraphs = ps
                } else if let summary = item.summary, !summary.isEmpty {
                    paragraphs = [summary]
                } else {
                    paragraphs = ["这篇资讯暂时没有正文，可以打开原文阅读。"]
                }
                loading = false
            }
        }
    }
}

struct RepoHubView: View {
    @EnvironmentObject var model: AppModel
    let fullName: String
    @State private var tab = 0

    var body: some View {
        VStack(spacing: 0) {
            Picker("仓库", selection: $tab) {
                Text("文件").tag(0)
                Text("议题").tag(1)
                Text("合并请求").tag(2)
                Text("版本").tag(3)
            }
            .pickerStyle(.segmented)
            .padding(12)
            switch tab {
            case 0: FileBrowserView(fullName: fullName, path: "")
            case 1: IssueListView(fullName: fullName, pulls: false)
            case 2: IssueListView(fullName: fullName, pulls: true)
            default: ReleaseListView(fullName: fullName)
            }
        }
        .navigationTitle(fullName.split(separator: "/").last.map(String.init) ?? fullName)
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct FileBrowserView: View {
    @EnvironmentObject var model: AppModel
    let fullName: String
    let path: String
    @State private var items: [RepoContent] = []
    @State private var branches: [RepoBranch] = []
    @State private var errorText: String?

    var body: some View {
        List {
            if path.isEmpty, !branches.isEmpty {
                Section("分支") {
                    ForEach(branches) { b in Text(b.name) }
                }
            }
            if let errorText { Text(errorText).foregroundStyle(GG.danger) }
            ForEach(items) { item in
                if item.type == "dir" {
                    NavigationLink(item.name) {
                        FileBrowserView(fullName: fullName, path: item.path)
                    }
                } else {
                    Text(item.name)
                }
            }
        }
        .task { await load() }
        .refreshable { await load() }
    }

    private func load() async {
        do {
            items = try await model.api.contents(fullName: fullName, path: path)
                .sorted { $0.type == $1.type ? $0.name < $1.name : $0.type == "dir" }
            if path.isEmpty { branches = (try? await model.api.branches(fullName: fullName)) ?? [] }
        } catch {
            errorText = error.localizedDescription
        }
    }
}

struct ReleaseListView: View {
    @EnvironmentObject var model: AppModel
    let fullName: String
    @State private var items: [RepoRelease] = []
    @State private var errorText: String?

    var body: some View {
        List {
            if let errorText { Text(errorText).foregroundStyle(GG.danger) }
            if items.isEmpty && errorText == nil { Text("还没有发布版本").foregroundStyle(GG.muted) }
            ForEach(items) { rel in
                VStack(alignment: .leading, spacing: 4) {
                    Text(rel.name?.isEmpty == false ? rel.name! : rel.tagName).font(.headline)
                    Text(rel.tagName).font(.caption).foregroundStyle(GG.muted)
                    if let body = rel.body, !body.isEmpty {
                        Text(body).font(.subheadline).lineLimit(4).foregroundStyle(GG.muted)
                    }
                }
            }
        }
        .task {
            do { items = try await model.api.releases(fullName: fullName) }
            catch { errorText = error.localizedDescription }
        }
    }
}

struct IssueListView: View {
    @EnvironmentObject var model: AppModel
    let fullName: String
    let pulls: Bool
    @State private var items: [IssueItem] = []
    @State private var errorText: String?

    var body: some View {
        List {
            if let errorText { Text(errorText).foregroundStyle(GG.danger) }
            if items.isEmpty && errorText == nil {
                Text(pulls ? "没有打开的合并请求" : "没有打开的议题").foregroundStyle(GG.muted)
            }
            ForEach(items) { issue in
                NavigationLink {
                    IssueDetailView(fullName: fullName, issue: issue)
                } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(issue.title).font(.headline)
                        Text("#\(issue.number) · \(issue.user?.login ?? "") · \(issue.state)")
                            .font(.caption).foregroundStyle(GG.muted)
                    }
                }
            }
        }
        .task { await load() }
        .refreshable { await load() }
    }

    private func load() async {
        do { items = try await model.api.issues(fullName: fullName, pulls: pulls) }
        catch { errorText = error.localizedDescription }
    }
}

struct IssueDetailView: View {
    @EnvironmentObject var model: AppModel
    let fullName: String
    let issue: IssueItem
    @State private var comments: [IssueComment] = []
    @State private var draft = ""
    @State private var diff = ""
    @State private var state: String
    @State private var errorText: String?

    init(fullName: String, issue: IssueItem) {
        self.fullName = fullName
        self.issue = issue
        _state = State(initialValue: issue.state)
    }

    var body: some View {
        List {
            Section {
                Text(issue.title).font(.headline)
                Text(issue.body ?? "没有说明").font(.body)
                Text("#\(issue.number) · \(state)").font(.caption).foregroundStyle(GG.muted)
            }
            if issue.isPull {
                Section("差异") {
                    if diff.isEmpty { Text("正在加载差异…").foregroundStyle(GG.muted) }
                    else {
                        ScrollView(.horizontal) {
                            Text(diff)
                                .font(.system(.caption, design: .monospaced))
                                .textSelection(.enabled)
                        }
                    }
                }
            }
            Section("评论") {
                ForEach(comments) { c in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(c.user?.login ?? "").font(.subheadline.weight(.semibold))
                        Text(c.body)
                    }
                }
                TextField("写评论", text: $draft)
                Button("发送") { Task { await send() } }
                    .disabled(draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            Section {
                Button(state == "open" ? "关闭" : "重新打开") {
                    Task { await toggle() }
                }
            }
            if let errorText { Text(errorText).foregroundStyle(GG.danger) }
        }
        .navigationTitle(issue.isPull ? "合并请求" : "议题")
        .task { await load() }
    }

    private func load() async {
        comments = (try? await model.api.issueComments(fullName: fullName, number: issue.number)) ?? []
        if issue.isPull {
            diff = (try? await model.api.pullDiff(fullName: fullName, number: issue.number)) ?? "差异加载失败"
        }
    }

    private func send() async {
        if model.user == nil && model.api.token == nil { model.showSignIn = true; return }
        do {
            try await model.api.postIssueComment(fullName: fullName, number: issue.number, body: draft)
            draft = ""
            comments = (try? await model.api.issueComments(fullName: fullName, number: issue.number)) ?? comments
        } catch { errorText = error.localizedDescription }
    }

    private func toggle() async {
        if model.user == nil && model.api.token == nil { model.showSignIn = true; return }
        do {
            let open = state != "open"
            try await model.api.setIssueState(fullName: fullName, number: issue.number, open: open)
            state = open ? "open" : "closed"
        } catch { errorText = error.localizedDescription }
    }
}

import SwiftUI
import WebKit

struct DetailView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    let item: FeedItem
    @State private var html = ""
    @State private var loading = true
    @State private var showOriginal = false
    @State private var translated = ""
    @State private var comments: [CommentItem] = []
    @State private var draft = ""
    @State private var commentError: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let url = FeedParser.coverURL(for: item) {
                        AsyncImage(url: url) { phase in
                            if case .success(let img) = phase {
                                img.resizable().scaledToFill()
                            } else {
                                languageColor(item.language).opacity(0.4)
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 200)
                        .clipped()
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                    Text(item.displayHook(chinese: model.chinese && !showOriginal))
                        .font(.title2.weight(.bold))
                        .accessibilityIdentifier("detail.hook")
                    HStack {
                        Text(item.fullName).font(.subheadline).foregroundStyle(GG.muted)
                        Spacer()
                        Label(Formatters.compact(item.stars), systemImage: "star.fill")
                            .foregroundStyle(GG.star)
                            .font(.subheadline.weight(.semibold))
                    }
                    Text(showOriginal ? item.displaySummary(chinese: false) : (translated.isEmpty ? item.displaySummary(chinese: model.chinese) : translated))
                        .font(.body)
                        .foregroundStyle(GG.text)
                    HStack {
                        Button(showOriginal ? "译文" : "原文") { showOriginal.toggle() }
                            .font(.subheadline.weight(.semibold))
                        Spacer()
                        Button("复刻") { Task { await model.fork(item) } }
                            .buttonStyle(.borderedProminent)
                        Link("GitHub", destination: URL(string: "https://github.com/\(item.fullName)")!)
                    }
                    NavigationLink("文件、议题和版本") {
                        RepoHubView(fullName: item.fullName)
                    }
                    if loading {
                        ProgressView("正在加载 README")
                    } else {
                        ReadmeWebView(html: html, base: "https://github.com/\(item.fullName)/")
                            .frame(minHeight: 520)
                            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                    commentsBlock
                    moderation
                }
                .padding(16)
            }
            .background(GG.canvas)
            .navigationTitle(item.repoName)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("关闭") { dismiss() }
                }
                ToolbarItem(placement: .primaryAction) {
                    Button(model.watching.contains(item.fullName) ? "已稍后看" : "稍后看") {
                        model.toggleWatch(item)
                    }
                }
            }
            .task { await load() }
        }
    }

    private var commentsBlock: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("评论").font(.headline)
            if comments.isEmpty {
                Text("还没有评论。登录后可以说说这个项目。")
                    .font(.subheadline)
                    .foregroundStyle(GG.muted)
            }
            ForEach(comments) { c in
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(c.login).font(.subheadline.weight(.semibold))
                        Spacer()
                        Button("举报") {
                            Task {
                                try? await model.api.reportComment(id: c.id)
                                model.toast = "已举报"
                            }
                        }
                        .font(.caption)
                        Button("屏蔽") { model.block(owner: c.login) }
                            .font(.caption)
                    }
                    Text(c.body).font(.body)
                }
                .padding(12)
                .background(GG.card, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            }
            HStack {
                TextField("写一条评论", text: $draft)
                    .textFieldStyle(.roundedBorder)
                Button("发送") { Task { await send() } }
                    .disabled(draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            if let commentError {
                Text(commentError).font(.caption).foregroundStyle(GG.danger)
            }
        }
    }

    private var moderation: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button("不感兴趣") { model.hide(item); dismiss() }
            Button("屏蔽作者 \(item.ownerLogin)", role: .destructive) {
                model.block(owner: item.ownerLogin)
                dismiss()
            }
            Text("用户内容来自 GitHub 与 gitgit 评论。可举报或屏蔽。")
                .font(.caption)
                .foregroundStyle(GG.muted)
        }
        .padding(.top, 8)
    }

    private func load() async {
        loading = true
        html = (try? await model.api.readmeHTML(fullName: item.fullName)) ?? "<p>README 加载失败。</p>"
        loading = false
        if model.chinese, item.summaryZh == nil || item.summaryZh?.isEmpty == true {
            let src = item.displaySummary(chinese: false)
            if src.range(of: #"[\u4e00-\u9fff]"#, options: .regularExpression) == nil, !src.isEmpty {
                translated = (try? await model.api.translate(src)) ?? ""
            }
        }
        comments = (try? await model.api.comments(repo: item.fullName).comments) ?? []
    }

    private func send() async {
        let text = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        if model.user == nil {
            model.showSignIn = true
            return
        }
        do {
            try await model.api.postComment(repo: item.fullName, body: text)
            draft = ""
            comments = (try? await model.api.comments(repo: item.fullName).comments) ?? comments
        } catch {
            commentError = error.localizedDescription
        }
    }
}

struct ReadmeWebView: UIViewRepresentable {
    let html: String
    var base: String = "https://github.com"

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        let view = WKWebView(frame: .zero, configuration: cfg)
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.isScrollEnabled = true
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        let page = """
        <html><head><meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
        :root { color-scheme: light dark; }
        body { font: -apple-system-body; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC"; margin: 0; color: CanvasText; background: transparent; line-height: 1.55; }
        img { max-width: 100%; height: auto; border-radius: 8px; }
        pre { overflow-x: auto; padding: 12px; border-radius: 10px; background: rgba(127,127,127,.12); font-size: 13px; }
        code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; }
        a { color: #2f81f7; }
        </style></head><body>\(html)</body></html>
        """
        view.loadHTMLString(page, baseURL: URL(string: base))
    }
}

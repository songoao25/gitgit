import SwiftUI
import WebKit

struct DetailView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme
    let item: FeedItem
    @State private var html = ""
    @State private var loading = true
    @State private var showOriginal = false
    @State private var translated = ""
    @State private var comments: [CommentItem] = []
    @State private var draft = ""
    @State private var commentError: String?
    @State private var readmeHeight: CGFloat = 240

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    cover
                    Text(item.displayHook(chinese: model.chinese && !showOriginal))
                        .font(.title2.weight(.bold))
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("detail.hook")
                    HStack(alignment: .firstTextBaseline) {
                        Text(item.fullName)
                            .font(.subheadline)
                            .foregroundStyle(GG.muted)
                            .lineLimit(1)
                        Spacer(minLength: 8)
                        Label(Formatters.compact(item.stars), systemImage: "star.fill")
                            .foregroundStyle(GG.star)
                            .font(.subheadline.weight(.semibold))
                    }
                    Text(summaryText)
                        .font(.body)
                        .foregroundStyle(GG.text)
                        .fixedSize(horizontal: false, vertical: true)
                    HStack(spacing: 10) {
                        Button(showOriginal ? "译文" : "原文") { showOriginal.toggle() }
                            .buttonStyle(.bordered)
                        Spacer()
                        Button("复刻") { Task { await model.fork(item) } }
                            .buttonStyle(.borderedProminent)
                        if let url = URL(string: "https://github.com/\(item.fullName)") {
                            Link("GitHub", destination: url)
                                .buttonStyle(.bordered)
                        }
                    }
                    NavigationLink {
                        RepoHubView(fullName: item.fullName)
                    } label: {
                        Text("文件、议题和版本")
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.bordered)
                    if loading {
                        ProgressView("正在加载 README")
                            .frame(maxWidth: .infinity, alignment: .leading)
                    } else {
                        ReadmeWebView(
                            html: html,
                            rawBase: rawBase,
                            dark: scheme == .dark,
                            height: $readmeHeight
                        )
                        .frame(maxWidth: .infinity, minHeight: readmeHeight, maxHeight: readmeHeight)
                        .clipped()
                    }
                    commentsBlock
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
            }
            .background(GG.canvas)
            .navigationTitle(item.repoName)
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(GG.canvas, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("关闭") { dismiss() }
                }
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Button(model.watching.contains(item.fullName) ? "移出稍后看" : "稍后看") {
                            model.toggleWatch(item)
                        }
                        Button("不感兴趣") {
                            model.hide(item)
                            dismiss()
                        }
                        Button("屏蔽作者", role: .destructive) {
                            model.block(owner: item.ownerLogin)
                            dismiss()
                        }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                    }
                    .accessibilityLabel("更多")
                }
            }
            .task { await load() }
        }
    }

    private var summaryText: String {
        if showOriginal { return item.displaySummary(chinese: false) }
        if !translated.isEmpty { return translated }
        return item.displaySummary(chinese: model.chinese)
    }

    private var rawBase: String {
        let branch = item.defaultBranch ?? "main"
        return "https://raw.githubusercontent.com/\(item.fullName)/\(branch)/"
    }

    private var cover: some View {
        ZStack {
            languageColor(item.language).opacity(0.35)
            if let url = FeedParser.coverURL(for: item) {
                RemoteImage(url: url, maxPixel: 1400, contentMode: .fit)
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: 200)
        .clipped()
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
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
            Text("用户内容来自 GitHub 与 gitgit 评论。可举报或屏蔽。")
                .font(.caption)
                .foregroundStyle(GG.muted)
        }
        .padding(.top, 8)
    }

    private func load() async {
        loading = true
        let raw = (try? await model.api.readmeHTML(fullName: item.fullName)) ?? "<p>README 加载失败。</p>"
        html = ReadmeHTML.rewrite(raw, rawBase: rawBase)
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

enum ReadmeHTML {
    static func rewrite(_ html: String, rawBase: String) -> String {
        var out = html
        out = rewriteAttribute(out, name: "src", quote: "\"", rawBase: rawBase)
        out = rewriteAttribute(out, name: "src", quote: "'", rawBase: rawBase)
        out = rewriteAttribute(out, name: "srcset", quote: "\"", rawBase: rawBase)
        out = rewriteAttribute(out, name: "srcset", quote: "'", rawBase: rawBase)
        return out
    }

    private static func rewriteAttribute(_ html: String, name: String, quote: String, rawBase: String) -> String {
        let pattern = "\(name)=\(quote)([^\(quote)]+)\(quote)"
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return html }
        let ns = html as NSString
        var out = html
        for match in regex.matches(in: html, range: NSRange(location: 0, length: ns.length)).reversed() {
            guard match.numberOfRanges > 1 else { continue }
            let raw = ns.substring(with: match.range(at: 1))
            let resolved = name == "srcset" ? rewriteSrcset(raw, rawBase: rawBase) : resolve(raw, rawBase: rawBase)
            out = (out as NSString).replacingCharacters(in: match.range, with: "\(name)=\(quote)\(resolved)\(quote)")
        }
        return out
    }

    private static func rewriteSrcset(_ value: String, rawBase: String) -> String {
        value.split(separator: ",").map { part in
            let bits = part.trimmingCharacters(in: .whitespaces).split(separator: " ", maxSplits: 1)
            guard let first = bits.first else { return String(part) }
            let url = resolve(String(first), rawBase: rawBase)
            if bits.count == 2 { return "\(url) \(bits[1])" }
            return url
        }.joined(separator: ", ")
    }

    static func resolve(_ raw: String, rawBase: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.hasPrefix("https://") || trimmed.hasPrefix("http://") || trimmed.hasPrefix("data:") || trimmed.hasPrefix("//") {
            return trimmed
        }
        var path = trimmed
        if path.hasPrefix("./") { path = String(path.dropFirst(2)) }
        if path.hasPrefix("/") {
            // GitHub HTML sometimes emits /owner/repo/raw/branch/file or /owner/repo/blob/branch/file.
            let parts = path.split(separator: "/").map(String.init)
            if parts.count >= 5, parts[2] == "raw" || parts[2] == "blob" {
                return "https://raw.githubusercontent.com/\(parts[0])/\(parts[1])/\(parts[3])/" + parts.dropFirst(4).joined(separator: "/")
            }
            path = String(path.dropFirst())
        }
        if path.contains("..") { return rawBase }
        return rawBase + path
    }
}

struct ReadmeWebView: UIViewRepresentable {
    let html: String
    let rawBase: String
    let dark: Bool
    @Binding var height: CGFloat

    func makeCoordinator() -> Coordinator { Coordinator(height: $height) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.userContentController.add(context.coordinator, name: "readmeHeight")
        let view = WKWebView(frame: .zero, configuration: config)
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.isScrollEnabled = false
        view.scrollView.bounces = false
        view.scrollView.alwaysBounceHorizontal = false
        view.scrollView.showsHorizontalScrollIndicator = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.contentInset = .zero
        view.setContentHuggingPriority(.defaultLow, for: .horizontal)
        view.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        view.navigationDelegate = context.coordinator
        return view
    }

    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "readmeHeight")
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.height = $height
        let token = "\(dark)-\(html.hashValue)"
        guard context.coordinator.loaded != token else { return }
        context.coordinator.loaded = token
        let text = dark ? "#F0F6FC" : "#1F2328"
        let muted = dark ? "#9198A1" : "#59636E"
        let codeBg = dark ? "rgba(110,118,129,.28)" : "rgba(175,184,193,.2)"
        let page = """
        <html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
        <style>
        html, body { margin: 0; padding: 0; width: 100%; max-width: 100%; overflow-x: hidden; background: transparent; color: \(text); }
        body { font: -apple-system-body; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; line-height: 1.55; overflow-wrap: anywhere; word-break: break-word; padding: 2px 2px 10px; }
        * { max-width: 100%; box-sizing: border-box; }
        img, video { max-width: 100% !important; height: auto !important; display: block; margin: 8px auto; }
        a { overflow-wrap: anywhere; word-break: break-word; }
        pre { overflow-x: auto; padding: 12px; border-radius: 10px; background: \(codeBg); font-size: 13px; }
        code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; }
        a { color: #2f81f7; }
        h1, h2, h3 { line-height: 1.25; color: \(text); }
        p, li, td, th { color: \(text); }
        table { display: block; overflow-x: auto; max-width: 100%; }
        .markdown-body, .container-lg, article { max-width: 100% !important; padding: 0 !important; margin: 0 !important; }
        .anchor, .octicon, a.anchor, svg.octicon { display: none !important; }
        .muted { color: \(muted); }
        </style>
        <script>
        function reportHeight() {
          var h = Math.max(document.body.scrollHeight, document.body.offsetHeight, document.documentElement.offsetHeight);
          window.webkit.messageHandlers.readmeHeight.postMessage(h);
        }
        window.addEventListener('load', reportHeight);
        document.addEventListener('DOMContentLoaded', reportHeight);
        </script>
        </head><body>\(html)
        <script>
        document.querySelectorAll('img').forEach(function(img) {
          img.addEventListener('load', reportHeight);
          img.addEventListener('error', reportHeight);
        });
        reportHeight();
        setTimeout(reportHeight, 400);
        setTimeout(reportHeight, 1200);
        </script>
        </body></html>
        """
        view.loadHTMLString(page, baseURL: URL(string: rawBase))
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        var height: Binding<CGFloat>
        var loaded: String?
        init(height: Binding<CGFloat>) { self.height = height }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            apply(message.body)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            webView.evaluateJavaScript("Math.max(document.body.scrollHeight, document.body.offsetHeight)") { result, _ in
                self.apply(result)
            }
        }

        private func apply(_ raw: Any?) {
            let value = (raw as? CGFloat) ?? CGFloat((raw as? Double) ?? (raw as? Int).map(Double.init) ?? 240)
            DispatchQueue.main.async {
                self.height.wrappedValue = max(160, value + 12)
            }
        }
    }
}

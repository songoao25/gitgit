import SwiftUI

struct DetailView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.colorScheme) private var scheme
    @Environment(\.dismiss) private var dismiss
    let item: RepoItem
    @State private var showComments = false
    @State private var showIssues = false
    @State private var showPulls = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    RemoteImage(url: item.mediaURLs().first)
                        .frame(height: 200)
                        .frame(maxWidth: .infinity)
                        .clipped()
                        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                    Text(item.displayHook).font(.title2.weight(.bold))
                    Text(item.displaySummary).font(.body).foregroundStyle(GGTheme.muted(scheme))
                    if let install = item.install, !install.isEmpty {
                        HStack {
                            Text(install).font(.system(.footnote, design: .monospaced)).lineLimit(2)
                            Spacer()
                            Button(Copy.t("复制", "Copy")) {
                                UIPasteboard.general.string = install
                                model.toast = Copy.t("已复制", "Copied")
                            }
                        }
                        .padding(12)
                        .ggGlass(cornerRadius: 16)
                    }
                    GlassEffectContainer(spacing: 12) {
                    HStack {
                        Button(model.starred.contains(item.ident) ? Copy.starred : Copy.star) {
                            Task { await model.toggleStar(item) }
                        }
                        .buttonStyle(.glassProminent)
                        Button(Copy.fork) { Task { await model.fork(item) } }
                            .buttonStyle(.glass)
                        Button(Copy.later) { model.toggleLater(item) }
                            .buttonStyle(.glass)
                    }
                    }
                    NavigationLink(Copy.t("作者主页", "Author")) { ProfileView(login: item.ownerLogin) }
                    Button(Copy.issues) { showIssues = true }
                    Button(Copy.pulls) { showPulls = true }
                    Button(Copy.comment) { showComments = true }
                    if let home = item.homepage, let url = URL(string: home) {
                        Link(Copy.t("项目主页", "Project homepage"), destination: url)
                    }
                    Link(Copy.t("在 GitHub 打开", "Open on GitHub"), destination: URL(string: "https://github.com/\(item.full_name)")!)
                    Text(Copy.unofficial).font(.footnote).foregroundStyle(GGTheme.muted(scheme))
                }
                .padding(20)
            }
            .ggBackground()
            .navigationTitle(item.repoName)
            .navigationBarTitleDisplayMode(.inline)
            .toolbarMinimizeBehavior(.onScrollDown, for: .navigationBar)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(Copy.t("关闭", "Close")) { dismiss() } } }
            .sheet(isPresented: $showComments) { CommentsView(repo: item.full_name) }
            .sheet(isPresented: $showIssues) { IssueListView(repo: item.full_name) }
            .sheet(isPresented: $showPulls) { PullListView(repo: item.full_name) }
        }
    }
}

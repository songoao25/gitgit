import SwiftUI

struct FeedView: View {
    @Environment(FeedStore.self) private var store
    let api: APIClient

    var body: some View {
        NavigationStack {
            Group {
                if store.items.isEmpty {
                    if let message = store.errorMessage {
                        ErrorStateView(title: "信息流没加载出来", message: message) {
                            Task { await store.refresh() }
                        }
                    } else {
                        ProgressView("正在加载仓库…")
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                } else {
                    feedList
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(GGColor.background.ignoresSafeArea())
            .navigationTitle("gitgit")
            .navigationDestination(for: Repo.self) { RepoDetailView(repo: $0, api: api) }
        }
        .task { await store.start() }
    }

    private var feedList: some View {
        ScrollView {
            LazyVStack(spacing: 12) {
                if let message = store.errorMessage {
                    InlineErrorBanner(message: message) {
                        Task { await store.refresh() }
                    }
                }
                intro
                ForEach(store.items) { repo in
                    NavigationLink(value: repo) {
                        RepoCard(repo: repo)
                    }
                    .buttonStyle(.plain)
                }
                Text("共 \(store.items.count) 个仓库 · 更新于 \(GGFormat.updatedAt(store.lastUpdatedAt)) · 自动更新")
                    .font(.footnote)
                    .foregroundStyle(GGColor.muted)
                    .padding(.top, 8)
                    .accessibilityIdentifier("feed.footer")
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .refreshable { await store.refresh() }
        .accessibilityIdentifier("feed.list")
    }

    private var intro: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text("今天 GitHub 上最受关注的仓库")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(GGColor.text)
            Text("像刷抖音一样刷 GitHub · 自动更新")
                .font(.footnote)
                .foregroundStyle(GGColor.muted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 4)
    }
}

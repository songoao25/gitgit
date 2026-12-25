import SwiftUI

struct SearchView: View {
    @Environment(SearchStore.self) private var store
    let api: APIClient

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                searchField
                    .padding(.horizontal, 16)
                    .padding(.bottom, 10)
                content
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .background(GGColor.background.ignoresSafeArea())
            .navigationTitle("搜索")
            .navigationDestination(for: Repo.self) { RepoDetailView(repo: $0, api: api) }
        }
    }

    private var searchField: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(GGColor.muted)
            TextField("搜索 GitHub 仓库", text: Binding(get: { store.query }, set: { store.query = $0 }))
                .textFieldStyle(.plain)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.search)
                .onSubmit { store.submit() }
                .accessibilityIdentifier("search.field")
            if !store.query.isEmpty {
                Button {
                    store.clear()
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .foregroundStyle(GGColor.muted)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("清除搜索词")
            }
            Button("搜索") { store.submit() }
                .font(.subheadline.weight(.semibold))
                .buttonStyle(.borderedProminent)
                .tint(GGColor.accent)
                .accessibilityIdentifier("search.submit")
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(GGColor.surface))
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .stroke(GGColor.border.opacity(0.85), lineWidth: 0.8)
        )
    }

    @ViewBuilder
    private var content: some View {
        switch store.phase {
        case .idle:
            idleState
        case .loading:
            ProgressView("搜索中…")
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        case .empty:
            emptyState
        case .failed(let message):
            ErrorStateView(title: "搜索失败", message: message) {
                store.retry()
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        case .results:
            resultsList
        }
    }

    private var idleState: some View {
        VStack(spacing: 10) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: 36))
                .foregroundStyle(GGColor.muted)
            Text("搜索 GitHub 仓库")
                .font(.headline)
                .foregroundStyle(GGColor.text)
            Text("输入关键词后按搜索，结果按星标数排序。")
                .font(.footnote)
                .foregroundStyle(GGColor.muted)
                .multilineTextAlignment(.center)
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var emptyState: some View {
        VStack(spacing: 10) {
            Image(systemName: "tray")
                .font(.system(size: 32))
                .foregroundStyle(GGColor.muted)
            Text("没有找到相关仓库")
                .font(.headline)
                .foregroundStyle(GGColor.text)
            Text("“\(store.searchedQuery)” 没有匹配结果，换个关键词试试。")
                .font(.footnote)
                .foregroundStyle(GGColor.muted)
                .multilineTextAlignment(.center)
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var resultsList: some View {
        ScrollView {
            LazyVStack(spacing: 12) {
                HStack {
                    Text("共约 \(store.totalCount) 个结果 · 按星标排序")
                        .font(.footnote)
                        .foregroundStyle(GGColor.muted)
                    Spacer()
                }
                ForEach(store.items) { repo in
                    NavigationLink(value: repo) {
                        RepoCard(repo: repo)
                    }
                    .buttonStyle(.plain)
                }
                if store.incomplete {
                    Text("GitHub 返回的搜索结果不完整，可以稍后重试。")
                        .font(.footnote)
                        .foregroundStyle(GGColor.muted)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .accessibilityIdentifier("search.results")
    }
}

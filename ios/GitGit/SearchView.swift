import SwiftUI

struct SearchView: View {
    @EnvironmentObject var model: AppModel
    @State private var query = ""
    @State private var mode = 0
    @State private var repos: [GitHubRepo] = []
    @State private var users: [SearchUser] = []
    @State private var loading = false
    @State private var errorText: String?
    @State private var hot: [FeedItem] = []

    var body: some View {
        NavigationStack {
            GeometryReader { geo in
            VStack(spacing: 0) {
                Picker("类型", selection: $mode) {
                    Text("仓库").tag(0)
                    Text("用户").tag(1)
                    Text("代码").tag(2)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, 16)
                .padding(.top, 6)
                .padding(.bottom, 10)
                .background(GG.canvas)
                List {
                    if query.trimmingCharacters(in: .whitespaces).isEmpty {
                        Section("热门项目") {
                            ForEach(hot.prefix(12)) { item in
                                Button {
                                    model.selected = item
                                } label: {
                                    repoRow(title: item.repoName, sub: item.displayHook(chinese: model.chinese), meta: "\(item.ownerLogin) · \(Formatters.compact(item.stars)) 星标")
                                }
                            }
                        }
                    } else if loading {
                        ProgressView("正在搜索")
                    } else if let errorText {
                        Text(errorText).foregroundStyle(GG.danger)
                    } else if mode == 0 || mode == 2 {
                        if repos.isEmpty { Text(mode == 2 ? "没有找到代码" : "没有找到仓库").foregroundStyle(GG.muted) }
                        ForEach(repos) { repo in
                            Button { model.selected = repo.asFeedItem() } label: {
                                repoRow(title: repo.name, sub: repo.description ?? "", meta: "\(repo.owner?.login ?? "") · \(Formatters.compact(repo.stargazersCount)) 星标")
                            }
                        }
                    } else {
                        if users.isEmpty { Text("没有找到用户").foregroundStyle(GG.muted) }
                        ForEach(users) { user in
                            Button { model.profileLogin = user.login } label: {
                                HStack {
                                    AsyncImage(url: URL(string: user.avatarUrl ?? "")) { img in
                                        img.resizable().scaledToFill()
                                    } placeholder: { Circle().fill(GG.card2) }
                                    .frame(width: 36, height: 36)
                                    .clipShape(Circle())
                                    Text(user.login).foregroundStyle(GG.text)
                                }
                            }
                        }
                    }
                }
                .listStyle(.insetGrouped)
                .scrollContentBackground(.hidden)
                .background(GG.canvas)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .contentMargins(.bottom, geo.size.width < 390 ? 28 : 12, for: .scrollContent)
                .padding(.bottom, geo.size.width < 390 ? 92 : 34)
            }
            .background(GG.canvas)
            }
            .navigationTitle("发现")
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "搜索仓库、用户或代码")
            .accessibilityIdentifier("search.screen")
            .onChange(of: query) { _, _ in
                Task { await runSearch() }
            }
            .onChange(of: mode) { _, _ in
                Task { await runSearch() }
            }
            .task {
                if model.items.isEmpty { await model.refreshFeed() }
                hot = model.items
            }
            .sheet(isPresented: Binding(
                get: { model.profileLogin != nil },
                set: { if !$0 { model.profileLogin = nil } }
            )) {
                if let login = model.profileLogin {
                    ProfileView(login: login)
                        .environmentObject(model)
                }
            }
        }
    }

    private func repoRow(title: String, sub: String, meta: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.headline).foregroundStyle(GG.text)
            if !sub.isEmpty {
                Text(sub).font(.subheadline).foregroundStyle(GG.muted).lineLimit(2)
            }
            Text(meta).font(.caption).foregroundStyle(GG.muted)
        }
        .padding(.vertical, 4)
    }

    private func runSearch() async {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard q.count >= 2 else { return }
        loading = true
        errorText = nil
        do {
            await model.api.resolveSite()
            if mode == 0 {
                repos = try await model.api.searchRepos(q)
            } else if mode == 2 {
                repos = try await model.api.searchCode(q)
            } else {
                users = try await model.api.searchUsers(q)
            }
        } catch {
            errorText = error.localizedDescription
        }
        loading = false
    }
}

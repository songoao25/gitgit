import SwiftUI

struct SearchView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.colorScheme) private var scheme
    @State private var query = ""
    @State private var tab = 0
    @State private var repos: [GHRepo] = []
    @State private var users: [GHUser] = []
    @State private var loading = false
    @State private var errorText: String?

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker("", selection: $tab) {
                    Text(Copy.t("仓库", "Repos")).tag(0)
                    Text(Copy.t("用户", "Users")).tag(1)
                    Text(Copy.t("话题", "Topics")).tag(2)
                }
                .pickerStyle(.segmented)
                .padding()
                if loading { ProgressView().padding() }
                if let errorText { Text(errorText).foregroundStyle(GGTheme.danger(scheme)).padding() }
                List {
                    if tab == 1 {
                        ForEach(users) { user in
                            NavigationLink { ProfileView(login: user.login) } label: {
                                HStack {
                                    AvatarView(url: user.avatar_url)
                                    Text(user.login)
                                }
                            }
                        }
                    } else {
                        ForEach(repos) { repo in
                            NavigationLink {
                                DetailView(item: RepoItem(
                                    githubId: repo.id, full_name: repo.full_name, name: repo.name,
                                    owner: repo.owner?.login, avatar: repo.owner?.avatar_url,
                                    description: repo.description, stars: repo.stargazers_count,
                                    forks: repo.forks_count, language: repo.language,
                                    default_branch: repo.default_branch, homepage: repo.homepage
                                ))
                            } label: {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(repo.full_name).font(.headline)
                                    Text(repo.description ?? "").font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
                                }
                            }
                        }
                    }
                }
                .listStyle(.plain)
                .overlay {
                    if !loading && query.isEmpty == false && repos.isEmpty && users.isEmpty && errorText == nil {
                        Text(Copy.searchEmpty).foregroundStyle(.secondary)
                    }
                }
            }
            .ggBackground()
            .navigationTitle(Copy.search)
            .ggMinimizeNavigationBar()
            .searchable(text: $query, prompt: Copy.searchHint)
            .onSubmit(of: .search) { Task { await run() } }
            .onChange(of: tab) { _, _ in Task { await run() } }
            .task {
                if ProcessInfo.processInfo.arguments.contains("-gitgitSearch"), query.isEmpty {
                    query = "swift"
                    await run()
                }
            }
        }
    }

    private func run() async {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return }
        loading = true
        errorText = nil
        do {
            if tab == 1 {
                let encoded = q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? q
                let result: SearchUsers = try await model.api.get("/search/users?q=\(encoded)&per_page=20")
                users = result.items.filter { !model.blockedUsers.contains($0.login.lowercased()) }
                repos = []
            } else {
                let term = tab == 2 ? "topic:\(q)" : q
                let encoded = term.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? term
                let result: SearchRepos = try await model.api.get("/search/repositories?q=\(encoded)&per_page=20")
                repos = result.items
                users = []
            }
        } catch {
            errorText = error.localizedDescription
        }
        loading = false
    }
}

import SwiftUI

struct ProfileView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.colorScheme) private var scheme
    var login: String?
    @State private var user: GHUser?
    @State private var repos: [GHRepo] = []
    @State private var following = false
    @State private var errorText: String?

    private var target: String { login ?? model.me?.login ?? "" }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if target.isEmpty {
                        VStack(spacing: 12) {
                            Text(Copy.t("登录后看自己的主页", "Sign in to see your profile"))
                            Button(Copy.login) { model.showLogin = true }
                                .buttonStyle(.glassProminent)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.top, 40)
                    } else if let user {
                        HStack(spacing: 14) {
                            AvatarView(url: user.avatar_url, size: 72)
                            VStack(alignment: .leading, spacing: 4) {
                                Text(user.name ?? user.login).font(.title2.weight(.bold))
                                Text("@\(user.login)").foregroundStyle(GGTheme.muted(scheme))
                            }
                            Spacer()
                        }
                        if let bio = user.bio, !bio.isEmpty { Text(bio) }
                        HStack(spacing: 18) {
                            stat(user.followers, Copy.t("粉丝", "Followers"))
                            stat(user.following, Copy.t("关注", "Following"))
                            stat(user.public_repos, Copy.t("作品", "Works"))
                        }
                        if model.me?.login.lowercased() != user.login.lowercased() {
                            HStack {
                                Button(following ? Copy.following : Copy.follow) {
                                    Task { following = await model.toggleFollow(user.login) }
                                }
                                .buttonStyle(.glassProminent)
                                Button(Copy.block) { model.blockUser(user.login) }
                                    .buttonStyle(.glass)
                            }
                        } else {
                            NavigationLink(Copy.settings) { SettingsView() }
                        }
                        Text(Copy.t("作品", "Works")).font(.headline)
                        ForEach(repos) { repo in
                            NavigationLink {
                                DetailView(item: RepoItem(
                                    githubId: repo.id, full_name: repo.full_name, name: repo.name,
                                    owner: repo.owner?.login ?? user.login,
                                    avatar: user.avatar_url, description: repo.description,
                                    stars: repo.stargazers_count, forks: repo.forks_count,
                                    language: repo.language, default_branch: repo.default_branch,
                                    homepage: repo.homepage
                                ))
                            } label: {
                                VStack(alignment: .leading, spacing: 6) {
                                    RemoteImage(url: URL(string: "https://opengraph.githubassets.com/1/\(repo.full_name)"))
                                        .frame(height: 140).frame(maxWidth: .infinity).clipped()
                                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                                    Text(repo.name ?? repo.full_name).font(.headline)
                                    Text(repo.description ?? "").font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
                                }
                            }
                            .buttonStyle(.plain)
                        }
                    } else if let errorText {
                        Text(errorText)
                        Button(Copy.retry) { Task { await load() } }
                    } else {
                        ProgressView()
                    }
                }
                .padding(16)
            }
            .ggBackground()
            .navigationTitle(login == nil ? Copy.me : (user?.name ?? target))
            .ggMinimizeNavigationBar()
            .toolbar {
                if login == nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        NavigationLink { SettingsView() } label: { Image(systemName: "gearshape") }
                    }
                }
            }
            .task(id: target) { await load() }
        }
    }

    private func stat(_ n: Int?, _ label: String) -> some View {
        VStack {
            Text(n.map(String.init) ?? "—").font(.headline.monospacedDigit())
            Text(label).font(.caption).foregroundStyle(.secondary)
        }
    }

    private func load() async {
        guard !target.isEmpty else { return }
        do {
            user = try await model.api.get("/users/\(target)")
            repos = try await model.api.get("/users/\(target)/repos?per_page=20&sort=updated")
            if model.api.token != nil {
                following = await model.api.exists("/user/following/\(target)")
            }
        } catch {
            errorText = error.localizedDescription
        }
    }
}

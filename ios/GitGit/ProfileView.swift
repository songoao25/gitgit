import SwiftUI

struct MeView: View {
    @EnvironmentObject var model: AppModel
    @State private var showWatch = false
    @State private var showNotes = false
    @State private var showAbout = false

    var body: some View {
        NavigationStack {
            GeometryReader { geo in
            VStack(spacing: 0) {
                List {
                Section {
                    if let user = model.user {
                        NavigationLink {
                            ProfileView(login: user.login)
                        } label: {
                            HStack(spacing: 12) {
                                AsyncImage(url: URL(string: user.avatar ?? "")) { img in
                                    img.resizable().scaledToFill()
                                } placeholder: { Circle().fill(GG.card2) }
                                .frame(width: 52, height: 52)
                                .clipShape(Circle())
                                VStack(alignment: .leading) {
                                    Text(user.login).font(.headline)
                                    Text("查看主页").font(.caption).foregroundStyle(GG.muted)
                                }
                            }
                        }
                    } else {
                        Button("用 GitHub 登录") { model.showSignIn = true }
                            .accessibilityIdentifier("me.signin")
                    }
                }
                Section("内容") {
                    NavigationLink("稍后看") { WatchLaterView() }
                    NavigationLink("通知") { NotificationsView() }
                    NavigationLink("关于 gitgit") { AboutView() }
                }
                if model.user != nil {
                    Section {
                        Button("退出登录", role: .destructive) {
                            Task { await model.signOut() }
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(GG.canvas)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .contentMargins(.bottom, 12, for: .scrollContent)
            .padding(.bottom, 86)
            }
            .background(GG.canvas)
            }
            .navigationTitle("我的")
        }
    }
}

struct ProfileView: View {
    @EnvironmentObject var model: AppModel
    let login: String
    @State private var user: GitHubUser?
    @State private var repos: [GitHubRepo] = []
    @State private var starred: [GitHubRepo] = []
    @State private var tab = 0
    @State private var errorText: String?
    @State private var following = false

    var body: some View {
        List {
            if let user {
                Section {
                    HStack(spacing: 12) {
                        AsyncImage(url: URL(string: user.avatarUrl ?? "")) { img in
                            img.resizable().scaledToFill()
                        } placeholder: { Circle().fill(GG.card2) }
                        .frame(width: 64, height: 64)
                        .clipShape(Circle())
                        VStack(alignment: .leading, spacing: 4) {
                            Text(user.name ?? user.login).font(.title3.weight(.bold))
                            Text("@\(user.login)").foregroundStyle(GG.muted)
                        }
                    }
                    if let bio = user.bio, !bio.isEmpty { Text(bio) }
                    HStack {
                        stat("作品", user.publicRepos)
                        stat("粉丝", user.followers)
                        stat("关注", user.following)
                    }
                    if model.user?.login.lowercased() != login.lowercased() {
                        Button(following ? "已关注" : "关注") {
                            Task { await toggleFollow() }
                        }
                        .buttonStyle(.borderedProminent)
                    }
                }
                Picker("", selection: $tab) {
                    Text("作品").tag(0)
                    Text("星标").tag(1)
                }
                .pickerStyle(.segmented)
                ForEach(tab == 0 ? repos : starred) { repo in
                    Button { model.selected = repo.asFeedItem() } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(repo.name).font(.headline).foregroundStyle(GG.text)
                            Text(repo.description ?? "").font(.subheadline).foregroundStyle(GG.muted).lineLimit(2)
                            Text("\(Formatters.compact(repo.stargazersCount)) 星标").font(.caption).foregroundStyle(GG.muted)
                        }
                    }
                }
            } else if let errorText {
                Text(errorText).foregroundStyle(GG.danger)
            } else {
                ProgressView("正在加载主页")
            }
        }
        .navigationTitle(login)
        .task { await load() }
    }

    private func stat(_ title: String, _ n: Int?) -> some View {
        VStack {
            Text(Formatters.compact(n)).font(.headline).monospacedDigit()
            Text(title).font(.caption).foregroundStyle(GG.muted)
        }
        .frame(maxWidth: .infinity)
    }

    private func load() async {
        do {
            await model.api.resolveSite()
            user = try await model.api.user(login)
            repos = try await model.api.userRepos(login)
            starred = (try? await model.api.starredRepos(login)) ?? []
        } catch {
            errorText = error.localizedDescription
        }
    }

    private func toggleFollow() async {
        if model.user == nil { model.showSignIn = true; return }
        do {
            try await model.api.setFollow(login, following: !following)
            following.toggle()
        } catch {
            model.toast = error.localizedDescription
        }
    }
}

struct WatchLaterView: View {
    @EnvironmentObject var model: AppModel
    @State private var items: [FeedItem] = Persistence.watchLater()

    var body: some View {
        List {
            if items.isEmpty {
                Text("还没有稍后看的项目。在信息流点书签即可加入。")
                    .foregroundStyle(GG.muted)
            }
            ForEach(items) { item in
                Button { model.selected = item } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(item.repoName).font(.headline).foregroundStyle(GG.text)
                        Text(item.displayHook(chinese: model.chinese)).font(.subheadline).foregroundStyle(GG.muted).lineLimit(2)
                    }
                }
            }
            .onDelete { idx in
                items.remove(atOffsets: idx)
                Persistence.setWatchLater(items)
                model.watching = Set(items.map(\.fullName))
            }
        }
        .navigationTitle("稍后看")
        .onAppear { items = Persistence.watchLater() }
    }
}

struct NotificationsView: View {
    @EnvironmentObject var model: AppModel
    @State private var items: [NotificationItem] = []
    @State private var errorText: String?

    var body: some View {
        List {
            if model.user == nil {
                Text("登录后查看 GitHub 通知。").foregroundStyle(GG.muted)
            } else if let errorText {
                Text(errorText).foregroundStyle(GG.danger)
            } else if items.isEmpty {
                Text("没有新通知。").foregroundStyle(GG.muted)
            }
            ForEach(items) { n in
                Button {
                    if let full = n.repo.split(separator: "/").count == 2 ? n.repo : nil {
                        model.selected = FeedItem(fullName: full, name: nil, owner: nil, avatar: nil, description: n.title, stars: nil, forks: nil, language: nil, topics: nil, license: nil, createdAt: nil, pushedAt: nil, defaultBranch: "main", homepage: nil, channels: nil, hook: n.title, hookZh: nil, summary: n.title, summaryZh: nil, install: nil, media: nil, mediaList: nil)
                    }
                } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(n.title).font(.headline).foregroundStyle(GG.text)
                        Text(n.repo).font(.caption).foregroundStyle(GG.muted)
                    }
                }
                .swipeActions {
                    Button("已读") {
                        Task {
                            try? await model.api.markNotificationRead(id: n.id)
                            items.removeAll { $0.id == n.id }
                        }
                    }
                    .tint(GG.accent)
                }
            }
        }
        .navigationTitle("通知")
        .toolbar {
            if model.user != nil {
                Button("全部已读") {
                    Task {
                        try? await model.api.markAllNotificationsRead()
                        items = []
                    }
                }
            }
        }
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        guard model.user != nil else { return }
        do { items = try await model.api.notifications() }
        catch { errorText = error.localizedDescription }
    }
}

struct AboutView: View {
    var body: some View {
        List {
            Section {
                Wordmark()
                Text("像刷短视频一样刷 GitHub。")
            }
            Section("声明") {
                Text("gitgit 是非官方应用，与 GitHub, Inc. 以及 Git 项目没有隶属或合作关系。GitHub 是 GitHub, Inc. 的商标。")
                Text("用户内容来自公开的 GitHub 仓库与 gitgit 评论。你可以举报评论、屏蔽作者或隐藏仓库。")
            }
            Section("用语") {
                Text("星标 = Star。复刻 = Fork。")
            }
        }
        .navigationTitle("关于")
    }
}

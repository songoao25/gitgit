import SwiftUI

struct FeedView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.colorScheme) private var scheme
    @State private var showDetail = false
    @State private var showComments = false
    @State private var drag: CGFloat = 0

    var body: some View {
        GeometryReader { geo in
            ZStack {
                GGTheme.bgDeep(scheme).ignoresSafeArea()
                if model.loading && model.items.isEmpty {
                    ProgressView(Copy.t("正在加载推荐", "Loading feed"))
                } else if let err = model.errorText, model.items.isEmpty {
                    VStack(spacing: 12) {
                        Text(err).foregroundStyle(GGTheme.muted(scheme))
                        Button(Copy.retry) { Task { await model.loadFeed() } }
                    }
                } else if let item = model.current {
                    card(item, size: geo.size)
                        .frame(width: geo.size.width, height: geo.size.height, alignment: .top)
                        .clipped()
                        .offset(y: drag)
                        .gesture(swipe)
                } else {
                    Text(Copy.emptyFeed).foregroundStyle(GGTheme.muted(scheme))
                }
            }
        }
        .sheet(isPresented: $showDetail) {
            if let item = model.current { DetailView(item: item) }
        }
        .sheet(isPresented: $showComments) {
            if let item = model.current { CommentsView(repo: item.full_name) }
        }
        .onAppear { if let item = model.current { model.remember(item) } }
    }

    private var swipe: some Gesture {
        DragGesture(minimumDistance: 20)
            .onChanged { drag = $0.translation.height }
            .onEnded { value in
                let dy = value.translation.height
                withAnimation(.spring(response: 0.38, dampingFraction: 0.86)) {
                    if dy < -80 { model.move(1) }
                    else if dy > 80 { model.move(-1) }
                    drag = 0
                }
            }
    }

    private func card(_ item: RepoItem, size: CGSize) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            channelBar
            RemoteImage(url: item.mediaURLs().first)
                .frame(width: max(size.width - 32, 0), height: min(size.width - 32, size.height * 0.42))
                .clipped()
                .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
                .overlay(alignment: .bottomTrailing) {
                    rail(item)
                        .padding(10)
                }
                .onTapGesture(count: 2) { Task { await model.toggleStar(item) } }
                .onTapGesture { showDetail = true }
                .contextMenu {
                    Button(Copy.later) { model.toggleLater(item) }
                    Button(Copy.t("不感兴趣", "Not interested"), role: .destructive) {
                        model.blockAuthor(item.ownerLogin)
                    }
                }
            .padding(.horizontal, 16)

            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 8) {
                    AvatarView(url: item.avatar, size: 28)
                    Text(item.ownerLogin).font(.subheadline.weight(.semibold)).foregroundStyle(GGTheme.muted(scheme))
                }
                Text(item.repoName).font(.title.weight(.heavy)).foregroundStyle(GGTheme.text(scheme))
                Text(item.displayHook).font(.body).foregroundStyle(GGTheme.text(scheme)).lineLimit(3)
                HStack(spacing: 14) {
                    Label(compact(item.stars), systemImage: model.starred.contains(item.ident) ? "star.fill" : "star")
                    Label(compact(item.forks), systemImage: "arrow.triangle.branch")
                    if let language = item.language { Text(language) }
                }
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(GGTheme.muted(scheme))
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack {
                        ForEach(item.topics ?? [], id: \.self) { topic in
                            Text(topic)
                                .font(.caption.weight(.semibold))
                                .padding(.horizontal, 10).padding(.vertical, 6)
                                .ggGlassCapsule()
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.horizontal, 18)
            Spacer(minLength: 0)
        }
        .padding(.top, 8)
        .frame(width: size.width, alignment: .topLeading)
    }

    private var channelBar: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(Copy.brand)
                    .font(.system(size: 24, weight: .heavy, design: .serif))
                    .foregroundStyle(GGTheme.text(scheme))
                Spacer()
                if model.me != nil {
                    AvatarView(url: model.me?.avatar_url, size: 32)
                } else {
                    Button(Copy.login) { model.showLogin = true }
                        .font(.footnote.weight(.semibold))
                        .buttonStyle(.glass)
                }
            }
            .padding(.horizontal, 16)
            ScrollView(.horizontal, showsIndicators: false) {
                GlassEffectContainer(spacing: 10) {
                HStack(spacing: 8) {
                    ForEach(FeedChannel.allCases) { ch in
                        Button(ch.title) {
                            model.channel = ch
                            model.applyChannel()
                        }
                        .font(.subheadline.weight(model.channel == ch ? .bold : .semibold))
                        .padding(.horizontal, 12).padding(.vertical, 8)
                        .foregroundStyle(GGTheme.text(scheme))
                        .glassEffect(model.channel == ch ? .regular.tint(GGTheme.accent(scheme).opacity(0.35)).interactive() : .regular.interactive(), in: Capsule())
                    }
                }
                }
                .padding(.horizontal, 16)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func rail(_ item: RepoItem) -> some View {
        GlassEffectContainer(spacing: 12) {
        VStack(spacing: 14) {
            railBtn(model.starred.contains(item.ident) ? "star.fill" : "star",
                    compact(item.stars),
                    model.starred.contains(item.ident) ? GGTheme.star(scheme) : .white) {
                Task { await model.toggleStar(item) }
            }
            railBtn("arrow.triangle.branch", compact(item.forks), .white) {
                Task { await model.fork(item) }
            }
            railBtn("bubble.right", Copy.comment, .white) { showComments = true }
            ShareLink(item: URL(string: "https://gitgit.songsong.win/?repo=\(item.full_name)")!) {
                VStack(spacing: 4) {
                    Image(systemName: "square.and.arrow.up").font(.title3)
                    Text(Copy.share).font(.caption2)
                }
                .frame(width: 52, height: 48)
            }
            .buttonStyle(.glass)
        }
        }
        .padding(8)
        .ggGlass(cornerRadius: 22)
    }

    private func railBtn(_ icon: String, _ label: String, _ color: Color, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 4) {
                Image(systemName: icon).font(.title3)
                Text(label).font(.caption2)
            }
            .foregroundStyle(color)
            .frame(width: 52, height: 48)
        }
        .buttonStyle(.glass)
    }

    private func compact(_ n: Int?) -> String {
        guard let n else { return "—" }
        if n >= 10000 { return String(format: "%.1fw", Double(n) / 10000) }
        if n >= 1000 { return String(format: "%.1fk", Double(n) / 1000) }
        return "\(n)"
    }
}

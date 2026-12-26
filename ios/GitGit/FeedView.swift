import SwiftUI

struct FeedView: View {
    @EnvironmentObject var model: AppModel
    @State private var currentID: String?
    @State private var newsID: String?

    var body: some View {
        ZStack(alignment: .top) {
            GeometryReader { geo in
                ZStack {
                    Color.black
                    if model.channel == .news {
                        newsPager(size: geo.size)
                    } else if model.loading && model.visibleItems.isEmpty {
                        FeedSkeleton()
                    } else if model.visibleItems.isEmpty {
                        empty
                    } else {
                        ScrollView(.vertical) {
                            LazyVStack(spacing: 0) {
                                ForEach(model.visibleItems) { item in
                                    FeedCard(item: item, size: geo.size)
                                        .frame(width: geo.size.width, height: geo.size.height)
                                        .clipped()
                                        .id(item.fullName)
                                }
                            }
                            .scrollTargetLayout()
                        }
                        .scrollTargetBehavior(.paging)
                        .scrollIndicators(.hidden)
                        .scrollPosition(id: $currentID)
                        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
                        .frame(width: geo.size.width, height: geo.size.height)
                        .clipped()
                        .refreshable { await model.refreshFeed() }
                        .accessibilityIdentifier("feed.pager")
                    }
                }
            }
            .ignoresSafeArea()
            topBar
        }
        .onChange(of: currentID) { _, _ in model.prefetchCovers() }
        .onAppear {
            let ms = Int(Date().timeIntervalSince(model.launchStarted) * 1000)
            UserDefaults.standard.set(ms, forKey: "gitgit.launchMs")
        }
    }

    private func newsPager(size: CGSize) -> some View {
        Group {
            if model.news.isEmpty {
                VStack(spacing: 12) {
                    Text("资讯暂时没刷出来")
                        .foregroundStyle(.white)
                    Button("再试一次") { Task { await model.refreshNews() } }
                        .buttonStyle(.borderedProminent)
                }
            } else {
                ScrollView(.vertical) {
                    LazyVStack(spacing: 0) {
                        ForEach(model.news) { item in
                            NewsCard(item: item, size: size)
                                .frame(width: size.width, height: size.height)
                                .clipped()
                                .id(item.url)
                        }
                    }
                    .scrollTargetLayout()
                }
                .scrollTargetBehavior(.paging)
                .scrollIndicators(.hidden)
                .scrollPosition(id: $newsID)
                .frame(width: size.width, height: size.height)
                .clipped()
                .ignoresSafeArea()
                .refreshable { await model.refreshNews() }
                .accessibilityIdentifier("news.pager")
            }
        }
    }

    private var topBar: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("gitgit")
                    .font(.system(.title2, design: .serif).weight(.heavy))
                    .foregroundStyle(.white)
                    .accessibilityAddTraits(.isHeader)
                Spacer()
                Text(model.channel == .news ? "资讯" : model.sourceLabel)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.8))
                Button {
                    if model.user == nil { model.showSignIn = true }
                    else { model.profileLogin = model.user?.login }
                } label: {
                    Image(systemName: model.user == nil ? "person.crop.circle" : "person.crop.circle.fill")
                        .font(.title2)
                        .foregroundStyle(.white)
                        .frame(width: 44, height: 44)
                }
                .accessibilityLabel(model.user == nil ? "登录" : "我的主页")
            }
            .padding(.horizontal, 16)
            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(Channel.allCases) { ch in
                            Button {
                                model.channel = ch
                                if ch == .news && model.news.isEmpty {
                                    Task { await model.refreshNews() }
                                }
                            } label: {
                                Text(ch.title)
                                    .font(.caption.weight(.semibold))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6)
                                    .background(model.channel == ch ? Color.white : Color.white.opacity(0.16), in: Capsule())
                                    .foregroundStyle(model.channel == ch ? Color.black : Color.white)
                            }
                            .id(ch.id)
                            .accessibilityIdentifier("channel.\(ch.rawValue)")
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 2)
                }
                .mask(
                    LinearGradient(
                        stops: [
                            .init(color: .clear, location: 0),
                            .init(color: .black, location: 0.04),
                            .init(color: .black, location: 0.96),
                            .init(color: .clear, location: 1),
                        ],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                )
                .onChange(of: model.channel) { _, ch in
                    withAnimation(.snappy) { proxy.scrollTo(ch.id, anchor: .center) }
                }
            }
        }
        .padding(.top, 8)
        .padding(.bottom, 10)
        .background(
            LinearGradient(colors: [.black.opacity(0.55), .black.opacity(0)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea(edges: .top)
        )
    }

    private var empty: some View {
        VStack(spacing: 12) {
            Text("这一频道暂时没有项目").foregroundStyle(.white)
            Button("重新加载") { Task { await model.refreshFeed() } }
                .buttonStyle(.borderedProminent)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct FeedCard: View {
    @EnvironmentObject var model: AppModel
    let item: FeedItem
    let size: CGSize
    @State private var starBounce = false

    var body: some View {
        ZStack(alignment: .bottom) {
            cover
            LinearGradient(colors: [.clear, .black.opacity(0.18), .black.opacity(0.8)], startPoint: .center, endPoint: .bottom)
            HStack(alignment: .bottom, spacing: 12) {
                caption
                rail
            }
            .padding(.leading, 16)
            .padding(.trailing, 10)
            .padding(.bottom, 92)
        }
        .contentShape(Rectangle())
        .onTapGesture { model.selected = item }
        .contextMenu {
            Button(model.watching.contains(item.fullName) ? "移出稍后看" : "稍后看") { model.toggleWatch(item) }
            Button("不感兴趣") { model.hide(item) }
            ShareLink(item: URL(string: "https://github.com/\(item.fullName)")!) { Text("分享") }
            Button("屏蔽作者", role: .destructive) { model.block(owner: item.ownerLogin) }
        }
        .accessibilityIdentifier("feed.card")
        .accessibilityElement(children: .contain)
        .accessibilityLabel("\(item.displayHook(chinese: model.chinese)), \(item.fullName)")
    }

    private var cover: some View {
        ZStack {
            languageColor(item.language)
            RemoteImage(url: FeedParser.coverURL(for: item), maxPixel: 900, contentMode: .fill)
                .frame(width: size.width, height: size.height)
                .blur(radius: 28)
                .scaleEffect(1.12)
                .opacity(0.9)
            RemoteImage(url: FeedParser.coverURL(for: item), maxPixel: 1600, contentMode: .fit)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
                .padding(.horizontal, size.width < 390 ? 70 : 78)
                .padding(.top, size.height < 700 ? 112 : 124)
                .padding(.bottom, size.height < 700 ? 214 : 236)
        }
        .frame(width: size.width, height: size.height)
        .clipped()
    }

    private var caption: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(item.displayHook(chinese: model.chinese))
                .font(.title2.weight(.bold))
                .foregroundStyle(.white)
                .lineLimit(3)
                .shadow(color: .black.opacity(0.4), radius: 6, y: 1)
            HStack(spacing: 8) {
                RemoteImage(url: URL(string: item.avatar ?? ""), maxPixel: 120)
                    .frame(width: 22, height: 22)
                    .clipShape(Circle())
                Text(item.ownerLogin).font(.subheadline.weight(.semibold))
                Text(item.repoName).font(.subheadline).foregroundStyle(.white.opacity(0.86))
            }
            .foregroundStyle(.white)
            HStack(spacing: 12) {
                Label(Formatters.compact(item.stars), systemImage: "star.fill")
                if let lang = item.language, !lang.isEmpty {
                    HStack(spacing: 5) {
                        Circle().fill(languageColor(lang)).frame(width: 8, height: 8)
                        Text(lang)
                    }
                }
                Text(Formatters.relative(item.pushedAt))
            }
            .font(.caption.weight(.semibold))
            .foregroundStyle(.white.opacity(0.88))
            .monospacedDigit()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var rail: some View {
        VStack(spacing: 16) {
            Button { model.profileLogin = item.ownerLogin } label: {
                RemoteImage(url: URL(string: item.avatar ?? ""), maxPixel: 140)
                    .frame(width: 46, height: 46)
                    .clipShape(Circle())
                    .overlay(Circle().stroke(.white, lineWidth: 1.5))
            }
            .accessibilityLabel("作者 \(item.ownerLogin)")
            railBtn(icon: model.starred.contains(item.fullName) ? "star.fill" : "star", label: "星标", value: Formatters.compact(item.stars), active: model.starred.contains(item.fullName)) {
                starBounce.toggle()
                Task { await model.toggleStar(item) }
            }
            .scaleEffect(starBounce ? 1.08 : 1)
            .animation(.spring(response: 0.28, dampingFraction: 0.55), value: starBounce)
            railBtn(icon: "tuningfork", label: "复刻", value: Formatters.compact(item.forks), active: false) {
                Task { await model.fork(item) }
            }
            railBtn(icon: "bubble.right", label: "评论", value: "", active: false) { model.selected = item }
            railBtn(icon: model.watching.contains(item.fullName) ? "bookmark.fill" : "bookmark", label: "稍后看", value: "", active: model.watching.contains(item.fullName)) {
                model.toggleWatch(item)
            }
            ShareLink(item: URL(string: "https://github.com/\(item.fullName)")!) {
                VStack(spacing: 4) {
                    Image(systemName: "square.and.arrow.up").font(.title2)
                    Text("分享").font(.caption2.weight(.semibold))
                }
                .foregroundStyle(.white)
                .frame(width: 56)
            }
            .accessibilityLabel("分享")
        }
    }

    private func railBtn(icon: String, label: String, value: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 4) {
                Image(systemName: icon)
                    .font(.title2)
                    .foregroundStyle(active ? GG.star : .white)
                    .frame(width: 48, height: 48)
                    .background(.ultraThinMaterial, in: Circle())
                Text(value.isEmpty ? label : value)
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.white)
            }
            .frame(width: 56)
        }
        .accessibilityLabel(label)
    }
}

struct NewsCard: View {
    @EnvironmentObject var model: AppModel
    let item: NewsItem
    let size: CGSize

    var body: some View {
        let compact = size.height < 700
        let imageURL = item.image.flatMap { raw -> URL? in
            let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty, let url = URL(string: trimmed), url.scheme == "https" else { return nil }
            return url
        }
        Group {
            if let imageURL {
                VStack(spacing: 0) {
                    ZStack {
                        LinearGradient(colors: [Color(hex: 0x1B2433), Color(hex: 0x0B1220)], startPoint: .top, endPoint: .bottom)
                        RemoteImage(url: imageURL, maxPixel: 900, contentMode: .fill)
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                            .blur(radius: 28)
                            .scaleEffect(1.12)
                        RemoteImage(url: imageURL, maxPixel: 1600, contentMode: .fit)
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
                            .padding(.horizontal, 16)
                            .padding(.top, compact ? 108 : 124)
                            .padding(.bottom, 12)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .clipped()
                    newsMeta(compact: compact)
                }
            } else {
                ZStack {
                    LinearGradient(colors: [Color(hex: 0x1B2433), Color(hex: 0x0B1220), Color.black], startPoint: .top, endPoint: .bottom)
                    VStack(alignment: .leading, spacing: 14) {
                        Image(systemName: "newspaper")
                            .font(.system(size: 36, weight: .medium))
                            .foregroundStyle(.white.opacity(0.7))
                        newsMeta(compact: compact, padded: false)
                    }
                    .padding(.horizontal, 20)
                    .padding(.top, compact ? 88 : 108)
                    .padding(.bottom, compact ? 108 : 120)
                }
            }
        }
        .frame(width: size.width, height: size.height)
        .clipped()
        .contentShape(Rectangle())
        .onTapGesture { model.selectedNews = item }
        .accessibilityIdentifier("news.card")
        .accessibilityLabel(item.title)
    }

    private func newsMeta(compact: Bool, padded: Bool = true) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(item.source)
                .font(.caption.weight(.semibold))
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(.ultraThinMaterial, in: Capsule())
            Text(item.title)
                .font(.title2.weight(.bold))
                .lineLimit(compact ? 3 : 4)
                .fixedSize(horizontal: false, vertical: true)
            if let summary = item.summary, !summary.isEmpty {
                Text(summary)
                    .font(.body)
                    .lineLimit(compact ? 2 : 3)
                    .foregroundStyle(.white.opacity(0.88))
            }
            Text(NewsParser.relative(item.published))
                .font(.caption)
                .foregroundStyle(.white.opacity(0.75))
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, padded ? 20 : 0)
        .padding(.top, padded ? 14 : 0)
        .padding(.bottom, padded ? (compact ? 96 : 104) : 0)
        .background {
            if padded {
                LinearGradient(colors: [Color(hex: 0x0B1220), Color.black], startPoint: .top, endPoint: .bottom)
            }
        }
    }
}

struct FeedSkeleton: View {
    var body: some View {
        ZStack(alignment: .bottomLeading) {
            Color.black
            VStack(alignment: .leading, spacing: 10) {
                RoundedRectangle(cornerRadius: 8).fill(.white.opacity(0.18)).frame(height: 22)
                RoundedRectangle(cornerRadius: 8).fill(.white.opacity(0.12)).frame(width: 220, height: 22)
                RoundedRectangle(cornerRadius: 8).fill(.white.opacity(0.10)).frame(width: 160, height: 14)
            }
            .padding(20)
            .padding(.bottom, 100)
        }
        .ignoresSafeArea()
        .accessibilityIdentifier("feed.skeleton")
    }
}

import SwiftUI

@MainActor
struct RootView: View {
    @State private var feed: FeedStore
    @State private var search: SearchStore
    @State private var session: SessionStore
    @AppStorage("appAppearance") private var appearanceRaw = AppAppearance.dark.rawValue
    private let api: APIClient
    private let configuration: AppConfiguration

    /// 单一组合入口：三个 store 与后续详情页共用同一个注入配置和 APIClient。
    init(configuration: AppConfiguration) {
        let client = APIClient(configuration: configuration)
        self.api = client
        self.configuration = configuration
        _feed = State(initialValue: FeedStore(api: client))
        _search = State(initialValue: SearchStore(api: client))
        _session = State(initialValue: SessionStore(api: client))
    }

    var body: some View {
        TabView {
            FeedView(api: api)
                .tabItem { Label("浏览", systemImage: "rectangle.stack") }
            SearchView(api: api)
                .tabItem { Label("搜索", systemImage: "magnifyingglass") }
            AccountView()
                .tabItem { Label("我的", systemImage: "person.crop.circle") }
        }
        .environment(feed)
        .environment(search)
        .environment(session)
        .environment(\.gitgitConfiguration, configuration)
        .tint(GGColor.accent)
        .preferredColorScheme(AppAppearance(rawValue: appearanceRaw)?.colorScheme)
        .task { await session.loadIdentity() }
    }
}

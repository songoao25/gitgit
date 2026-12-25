import SwiftUI

@MainActor
struct RootView: View {
    @State private var feed = FeedStore()
    @State private var search = SearchStore()
    @State private var session = SessionStore()
    @AppStorage("appAppearance") private var appearanceRaw = AppAppearance.dark.rawValue

    var body: some View {
        TabView {
            FeedView()
                .tabItem { Label("浏览", systemImage: "rectangle.stack") }
            SearchView()
                .tabItem { Label("搜索", systemImage: "magnifyingglass") }
            AccountView()
                .tabItem { Label("我的", systemImage: "person.crop.circle") }
        }
        .environment(feed)
        .environment(search)
        .environment(session)
        .tint(GGColor.accent)
        .preferredColorScheme(AppAppearance(rawValue: appearanceRaw)?.colorScheme)
        .task { await session.loadIdentity() }
    }
}

import SwiftUI

struct RootView: View {
    @EnvironmentObject var model: AppModel
    @State private var tab: AppTab = .feed

    var body: some View {
        ZStack {
            TabView(selection: $tab) {
                FeedView()
                    .tabItem { Label("刷", systemImage: "play.rectangle.on.rectangle") }
                    .tag(AppTab.feed)
                    .accessibilityIdentifier("tab.feed")
                SearchView()
                    .tabItem { Label("发现", systemImage: "magnifyingglass") }
                    .tag(AppTab.search)
                    .accessibilityIdentifier("tab.search")
                MeView()
                    .tabItem { Label("我的", systemImage: "person.crop.circle") }
                    .tag(AppTab.me)
                    .accessibilityIdentifier("tab.me")
            }
            if model.showOnboarding {
                OnboardingView()
                    .transition(.opacity)
                    .zIndex(2)
            }
        }
        .sheet(isPresented: $model.showSignIn) {
            SignInView()
                .environmentObject(model)
        }
        .sheet(item: $model.selected) { item in
            DetailView(item: item)
                .environmentObject(model)
        }
        .sheet(item: $model.selectedNews) { item in
            NewsDetailView(item: item)
                .environmentObject(model)
        }
        .onOpenURL { model.openDeepLink($0) }
        .overlay(alignment: .bottom) {
            if let toast = model.toast {
                Text(toast)
                    .font(.subheadline.weight(.semibold))
                    .padding(.horizontal, 16)
                    .padding(.vertical, 10)
                    .background(.ultraThinMaterial, in: Capsule())
                    .padding(.bottom, 88)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .task {
                        try? await Task.sleep(nanoseconds: 1_800_000_000)
                        if model.toast == toast { model.toast = nil }
                    }
            }
        }
        .task { await model.bootstrap() }
        .animation(.snappy, value: model.toast)
    }
}

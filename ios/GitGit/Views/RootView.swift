import SwiftUI

struct RootView: View {
    @EnvironmentObject var model: AppModel
    @State private var tab = 0

    var body: some View {
        TabView(selection: $tab) {
            FeedView()
                .tabItem { Label(Copy.feed, systemImage: "rectangle.stack") }
                .tag(0)
            SearchView()
                .tabItem { Label(Copy.search, systemImage: "magnifyingglass") }
                .tag(1)
            NotificationsView()
                .tabItem { Label(Copy.notices, systemImage: "bell") }
                .badge(model.unread)
                .tag(2)
            ProfileView()
                .tabItem { Label(Copy.me, systemImage: "person") }
                .tag(3)
        }
        .sheet(isPresented: $model.showLogin) { LoginView() }
        .overlay(alignment: .bottom) {
            if let toast = model.toast {
                Text(toast)
                    .font(.subheadline.weight(.semibold))
                    .padding(.horizontal, 16).padding(.vertical, 10)
                    .background(.ultraThinMaterial, in: Capsule())
                    .padding(.bottom, 64)
                    .onAppear {
                        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { model.toast = nil }
                    }
            }
        }
        .onAppear { applyScreenshotRoute() }
    }

    private func applyScreenshotRoute() {
        let args = ProcessInfo.processInfo.arguments
        if args.contains("-gitgitSearch") { tab = 1 }
        if args.contains("-gitgitProfile") { tab = 3 }
        if args.contains("-gitgitNotices") { tab = 2 }
    }
}

struct ScreenshotHost: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        let args = ProcessInfo.processInfo.arguments
        Group {
            if args.contains("-gitgitDetail"), let item = model.current ?? model.items.first {
                DetailView(item: item)
            } else if args.contains("-gitgitPR") {
                NavigationStack {
                    PullReviewView(repo: screenshotRepo, number: screenshotPR)
                }
            } else {
                RootView()
            }
        }
        .task {
            if model.items.isEmpty { await model.bootstrap() }
        }
    }

    private var screenshotRepo: String {
        if let idx = ProcessInfo.processInfo.arguments.firstIndex(of: "-gitgitPRRepo"),
           ProcessInfo.processInfo.arguments.indices.contains(idx + 1) {
            return ProcessInfo.processInfo.arguments[idx + 1]
        }
        return "apple/swift"
    }

    private var screenshotPR: Int {
        if let idx = ProcessInfo.processInfo.arguments.firstIndex(of: "-gitgitPRNumber"),
           ProcessInfo.processInfo.arguments.indices.contains(idx + 1),
           let n = Int(ProcessInfo.processInfo.arguments[idx + 1]) {
            return n
        }
        return 1
    }
}

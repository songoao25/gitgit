import SwiftUI

struct RootView: View {
    @EnvironmentObject var model: AppModel
    @State private var tab = 0

    var body: some View {
        TabView(selection: $tab) {
            Tab(Copy.feed, systemImage: "rectangle.stack", value: 0) {
                FeedView()
            }
            Tab(value: 1, role: .search) {
                SearchView()
            } label: {
                Label(Copy.search, systemImage: "magnifyingglass")
            }
            Tab(Copy.notices, systemImage: "bell", value: 2) {
                NotificationsView()
            }
            .badge(model.unread)
            Tab(Copy.me, systemImage: "person", value: 3) {
                ProfileView()
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .sheet(isPresented: $model.showLogin) { LoginView() }
        .sheet(item: $model.openedRepo) { item in
            DetailView(item: item)
        }
        .overlay(alignment: .bottom) {
            if let toast = model.toast {
                Text(toast)
                    .font(.subheadline.weight(.semibold))
                    .padding(.horizontal, 16).padding(.vertical, 10)
                    .ggGlassCapsule()
                    .padding(.bottom, 88)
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
            } else if args.contains("-gitgitProfile") {
                ProfileView(login: screenshotProfile)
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

    private var screenshotProfile: String {
        if let idx = ProcessInfo.processInfo.arguments.firstIndex(of: "-gitgitProfileLogin"),
           ProcessInfo.processInfo.arguments.indices.contains(idx + 1) {
            return ProcessInfo.processInfo.arguments[idx + 1]
        }
        return model.current?.ownerLogin ?? model.items.first?.ownerLogin ?? "apple"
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

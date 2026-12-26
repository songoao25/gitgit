import SwiftUI

@main
struct GitGitApp: App {
    @StateObject private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(model)
                .tint(GG.accent)
        }
    }
}

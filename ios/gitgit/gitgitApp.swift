import SwiftUI

@main
struct GitgitApp: App {
    private let configuration = AppConfiguration.resolve()

    var body: some Scene {
        WindowGroup {
            RootView(configuration: configuration)
        }
    }
}

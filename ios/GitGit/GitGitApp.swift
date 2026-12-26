import SwiftUI
import UIKit
import UserNotifications

@main
struct GitGitApp: App {
    @StateObject private var model = AppModel()
    @UIApplicationDelegateAdaptor(AppDelegate.self) var delegate

    init() {
        let args = ProcessInfo.processInfo.arguments
        if args.contains("-gitgitZh") {
            UserDefaults.standard.set("zh", forKey: "gg.lang")
        }
        if args.contains("-gitgitEn") {
            UserDefaults.standard.set("en", forKey: "gg.lang")
        }
    }

    var body: some Scene {
        WindowGroup {
            ScreenshotHost()
                .environmentObject(model)
                .preferredColorScheme(forcedScheme)
                .task { await model.bootstrap() }
                .onOpenURL { url in
                    Task { await model.open(url: url) }
                }
        }
    }

    private var forcedScheme: ColorScheme? {
        let args = ProcessInfo.processInfo.arguments
        if args.contains("-gitgitLight") { return .light }
        if args.contains("-gitgitDark") { return .dark }
        return model.preferredScheme
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        application.registerForRemoteNotifications()
        UIApplication.shared.setMinimumBackgroundFetchInterval(UIApplication.backgroundFetchIntervalMinimum)
        return true
    }

    func application(_ application: UIApplication, performFetchWithCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        completionHandler(.newData)
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .sound, .badge]
    }
}

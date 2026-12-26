import Foundation
import Network

/// 观察系统网络可达性；RootView 用它在断网/重连时驱动 `FeedStore.setOnline`，
/// 让 Feed v1 在前台重连后立即补拉。测试不依赖此监视器，直接调用 `setOnline`。
@MainActor
final class NetworkMonitor {
    private let monitor = NWPathMonitor()
    private let queue = DispatchQueue(label: "win.songsong.gitgit.network")
    private var started = false

    func start(onChange: @escaping @MainActor @Sendable (Bool) -> Void) {
        guard !started else { return }
        started = true
        monitor.pathUpdateHandler = { path in
            let online = path.status == .satisfied
            Task { @MainActor in
                onChange(online)
            }
        }
        monitor.start(queue: queue)
    }
}

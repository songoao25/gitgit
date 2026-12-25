import SwiftUI

/// 把唯一配置注入 SwiftUI 环境。默认值是非生产本机 fixture，
/// 即使某个 View 在 Preview 或测试里脱离 RootView 渲染，也不会触网生产。
private struct GitGitConfigurationKey: EnvironmentKey {
    static let defaultValue: AppConfiguration = AppConfiguration.safeDefaultForPreviews
}

extension EnvironmentValues {
    var gitgitConfiguration: AppConfiguration {
        get { self[GitGitConfigurationKey.self] }
        set { self[GitGitConfigurationKey.self] = newValue }
    }
}

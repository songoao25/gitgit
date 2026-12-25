import Foundation

/// 独立网络/外跳通道的统一策略。
///
/// 主 API（/feed.json、/api/fresh、/api/gh、/api/auth/*）走注入的 `APIClient`；
/// 头像（`AsyncImage`）、GitHub 授权页、仓库/主页外链不经过 `APIClient`，因此单独
/// 在这里收口：
/// - 非生产构建（fixture / preview / 测试宿主 / QA）：头像只显示本地占位，外链禁用；
/// - 生产构建：头像只允许 GitHub 头像域名的 HTTPS 地址，失败时由 View 显示占位；
///   外链只允许用户显式点击后打开经过校验的 GitHub / 公开主页地址。
enum ExternalLinkPolicy {
    /// 允许头像网络加载的 GitHub 域名（seed / feed 的实际 avatar 全部来自
    /// avatars.githubusercontent.com；github.com 是 safeAvatar 的回退形状）。
    static let allowedAvatarHosts: Set<String> = [
        "avatars.githubusercontent.com",
        "github.com",
        "user-images.githubusercontent.com"
    ]

    /// 头像 URL：非生产一律返回 nil（走占位，不产生独立网络流量）。
    static func avatarURL(for url: URL?, configuration: AppConfiguration) -> URL? {
        guard configuration.allowsRemoteAvatars, let url else { return nil }
        guard let host = url.host?.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: ".")),
              url.scheme?.lowercased() == "https",
              url.user == nil,
              url.password == nil,
              url.port == nil || url.port == 443,
              isPublicHost(host),
              allowedAvatarHosts.contains(host)
        else { return nil }
        return url
    }

    /// 仓库的 GitHub 链接：只在生产构建且地址属于 github.com 时可用。
    static func repoURL(for repo: Repo, configuration: AppConfiguration) -> URL? {
        guard configuration.allowsExternalNavigation else { return nil }
        guard isValidFullName(repo.fullName) else { return nil }
        // 只信任与 full_name 精确对应的 GitHub HTTPS 仓库地址；不让坏池用任意
        // html_url/url 把“在 GitHub 打开”导到别的路径或站点。
        let expectedPath = "/" + repo.fullName
        if let webURL = repo.webURL, isGitHubURL(webURL), webURL.path == expectedPath {
            return webURL
        }
        let fallback = URL(string: "https://github.com/\(repo.fullName)")!
        return isGitHubURL(fallback) && fallback.path == expectedPath ? fallback : nil
    }

    /// 项目主页：生产构建 + 用户显式点击后打开；只接受契约允许的公开 http(s) 地址。
    static func homepageURL(for repo: Repo, configuration: AppConfiguration) -> URL? {
        guard configuration.allowsExternalNavigation, let homepage = repo.homepage else { return nil }
        return isSafeHomepageURL(homepage) ? homepage : nil
    }

    /// GitHub 设备码授权页：生产构建 + 白名单校验；非生产禁用，避免把 QA 带到真实 GitHub。
    static func deviceVerificationURL(
        for device: DeviceStartResponse,
        configuration: AppConfiguration
    ) -> URL? {
        guard configuration.allowsExternalNavigation else { return nil }
        return DeviceVerificationPolicy.allowedURL(
            from: device.verificationURI,
            allowedHosts: configuration.allowedVerificationHosts
        )
    }

    static func isGitHubURL(_ url: URL) -> Bool {
        guard let host = url.host?.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: ".")),
              url.scheme?.lowercased() == "https",
              url.user == nil,
              url.password == nil,
              url.port == nil || url.port == 443,
              host == "github.com",
              let path = url.path as String?,
              path.hasPrefix("/"),
              !path.contains("..")
        else { return false }
        return true
    }

    /// 与 `scripts/feed-logic.mjs` 的 `poolHomepageOk` 对齐的公开主页校验。
    static func isSafeHomepageURL(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https",
              let host = url.host?.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: ".")),
              url.user == nil,
              url.password == nil,
              url.port == nil || url.port == 80 || url.port == 443,
              isPublicHost(host)
        else { return false }
        return true
    }

    static func isPublicHost(_ rawHost: String) -> Bool {
        let host = rawHost.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "."))
        guard !host.isEmpty, host.count <= 253, host.contains(".") else { return false }
        if host == "localhost" || host.hasSuffix(".localhost") || host.hasSuffix(".local")
            || host.hasSuffix(".internal") || host.hasSuffix(".test")
            || host == "songsong.win" || host.hasSuffix(".songsong.win") {
            return false
        }
        if host.contains(":") { return false }
        let labels = host.split(separator: ".")
        if labels.allSatisfy({ $0.allSatisfy(\.isNumber) }) { return false }
        return true
    }

    private static func isValidFullName(_ fullName: String) -> Bool {
        let pattern = #"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?/[A-Za-z0-9._-]{1,100}$"#
        return fullName.range(of: pattern, options: .regularExpression) != nil
            && !fullName.contains("..")
            && !fullName.hasSuffix("/.")
    }
}

import Foundation

/// 设备码登录里的 verification URI 由服务端转发 GitHub 返回。客户端只允许
/// 打开预期的 GitHub HTTPS 授权页，避免把任意服务端 URL 交给系统浏览器。
enum DeviceVerificationPolicy {
    static let expectedPath = "/login/device"

    static func allowedURL(
        from raw: String,
        allowedHosts: Set<String> = AppConfiguration.defaultVerificationHosts
    ) -> URL? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty,
              let components = URLComponents(string: trimmed),
              components.scheme?.lowercased() == "https",
              let host = components.host?.lowercased(),
              allowedHosts.contains(host),
              components.user == nil,
              components.password == nil,
              components.port == nil || components.port == 443,
              components.query == nil,
              components.fragment == nil,
              components.path == expectedPath,
              let url = components.url
        else { return nil }
        return url
    }
}

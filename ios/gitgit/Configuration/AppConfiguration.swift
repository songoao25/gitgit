import Foundation

/// 请求/缓存隔离用的 origin：scheme + 小写 host + 归一化端口。
struct Origin: Hashable, Sendable, CustomStringConvertible {
    let scheme: String
    let host: String
    let port: Int

    init?(url: URL) {
        guard let rawScheme = url.scheme?.lowercased(),
              rawScheme == "https" || rawScheme == "http",
              let rawHost = url.host?.lowercased(),
              !rawHost.isEmpty
        else { return nil }
        let port = url.port ?? (rawScheme == "https" ? 443 : 80)
        guard (1...65535).contains(port) else { return nil }
        self.scheme = rawScheme
        self.host = rawHost
        self.port = port
    }

    var isSecure: Bool { scheme == "https" }

    var description: String {
        let defaultPort = (scheme == "https" && port == 443) || (scheme == "http" && port == 80)
        return defaultPort ? "\(scheme)://\(host)" : "\(scheme)://\(host):\(port)"
    }
}

enum AppMode: String, Sendable, CaseIterable {
    case production
    case preview
    case fixture
}

/// 整个客户端唯一的配置入口：base URL、cookie/keychain 命名空间、缓存目录、
/// 允许打开的 GitHub 验证地址域名都从这里注入。Store / View 不再自己构造默认
/// 生产客户端，避免预览、测试候选或 SwiftUI Preview 意外打到生产或共用凭据。
struct AppConfiguration: Sendable {
    static let productionBaseURL = URL(string: "https://gitgit.songsong.win")!
    static let productionKeychainNamespace = "win.songsong.gitgit.cookie"
    static let defaultVerificationHosts: Set<String> = ["github.com"]
    /// 覆盖配置非法时的 fail-closed 目标：保留非生产模式但主机不可解析，绝不回落到生产。
    static let invalidBaseURL = URL(string: "https://invalid.gitgit.test")!

    let mode: AppMode
    let baseURL: URL
    let origin: Origin
    let keychainNamespace: String
    let cacheDirectory: URL
    let allowedVerificationHosts: Set<String>

    var feedCacheURL: URL {
        cacheDirectory.appending(path: "feed-cache.json")
    }

    // MARK: - Factories

    static func production() -> AppConfiguration {
        AppConfiguration(
            mode: .production,
            baseURL: productionBaseURL,
            origin: Origin(url: productionBaseURL)!,
            keychainNamespace: productionKeychainNamespace,
            cacheDirectory: defaultCacheRoot().appending(path: "gitgit/production", directoryHint: .isDirectory),
            allowedVerificationHosts: defaultVerificationHosts
        )
    }

    static func preview(
        baseURL: URL,
        namespace: String,
        cacheRoot: URL? = nil
    ) -> AppConfiguration? {
        make(mode: .preview, baseURL: baseURL, namespace: namespace, cacheRoot: cacheRoot)
    }

    static func fixture(
        baseURL: URL,
        namespace: String,
        cacheDirectory: URL
    ) -> AppConfiguration? {
        make(mode: .fixture, baseURL: baseURL, namespace: namespace, cacheRoot: cacheDirectory)
    }

    /// 解析运行时配置。默认是生产；只有显式设置 `GITGIT_MODE` / `GITGIT_BASE_URL`
    /// （或 Info.plist 的 `GitGitMode` / `GitGitBaseURL`）时才进入预览/测试模式。
    /// 非法覆盖会 fail-closed 到不可解析的测试主机，不会悄悄回到生产。
    static func resolve(
        environment: [String: String] = ProcessInfo.processInfo.environment,
        info: [String: Any] = Bundle.main.infoDictionary ?? [:],
        cacheRoot: URL? = nil
    ) -> AppConfiguration {
        func raw(_ envKey: String, _ infoKey: String) -> String {
            let value = environment[envKey] ?? (info[infoKey] as? String) ?? ""
            return value.trimmingCharacters(in: .whitespacesAndNewlines)
        }

        let modeRaw = raw("GITGIT_MODE", "GitGitMode")
        let baseRaw = raw("GITGIT_BASE_URL", "GitGitBaseURL")
        let namespaceRaw = raw("GITGIT_KEYCHAIN_NAMESPACE", "GitGitKeychainNamespace")

        guard !modeRaw.isEmpty || !baseRaw.isEmpty || !namespaceRaw.isEmpty else {
            // 测试宿主（TEST_HOST）启动 App 时也不允许默认打到生产：fail-closed 到不可解析主机。
            if isRunningInTestHost(environment) {
                return invalidConfiguration(mode: .fixture, cacheRoot: cacheRoot)
            }
            return .production()
        }

        let mode = AppMode(rawValue: modeRaw.lowercased()) ?? .preview
        if mode == .production {
            // 生产地址/命名空间固定，不接受覆盖。
            return .production()
        }
        guard let url = URL(string: baseRaw) else {
            return invalidConfiguration(mode: mode, cacheRoot: cacheRoot)
        }
        let namespace = namespaceRaw.isEmpty
            ? "\(mode.rawValue).\(url.host?.lowercased() ?? "invalid")"
            : namespaceRaw
        guard let config = make(mode: mode, baseURL: url, namespace: namespace, cacheRoot: cacheRoot) else {
            return invalidConfiguration(mode: mode, cacheRoot: cacheRoot)
        }
        return config
    }

    // MARK: - Validation

    private static func make(
        mode: AppMode,
        baseURL: URL,
        namespace: String,
        cacheRoot: URL?
    ) -> AppConfiguration? {
        guard mode != .production else { return nil }
        guard let origin = Origin(url: baseURL),
              origin != Origin(url: productionBaseURL),
              baseURL.user == nil,
              baseURL.password == nil,
              baseURL.query == nil,
              baseURL.fragment == nil,
              baseURL.path.isEmpty || baseURL.path == "/",
              isAllowedFixtureScheme(origin, mode: mode),
              let cleanNamespace = sanitizeNamespace(namespace)
        else { return nil }

        let directory: URL
        if let cacheRoot {
            directory = mode == .fixture
                ? cacheRoot
                : cacheRoot.appending(path: cleanNamespace, directoryHint: .isDirectory)
        } else {
            directory = defaultCacheRoot()
                .appending(path: "gitgit/\(mode.rawValue)/\(cleanNamespace)", directoryHint: .isDirectory)
        }
        let keychainNamespace = "\(productionKeychainNamespace).\(mode.rawValue).\(cleanNamespace)"
        return AppConfiguration(
            mode: mode,
            baseURL: baseURL,
            origin: origin,
            keychainNamespace: keychainNamespace,
            cacheDirectory: directory,
            allowedVerificationHosts: defaultVerificationHosts
        )
    }

    private static func invalidConfiguration(mode: AppMode, cacheRoot: URL?) -> AppConfiguration {
        let namespace = "invalid"
        let origin = Origin(url: invalidBaseURL)!
        let directory = (cacheRoot ?? defaultCacheRoot())
            .appending(path: "gitgit/\(mode.rawValue)/\(namespace)", directoryHint: .isDirectory)
        return AppConfiguration(
            mode: mode,
            baseURL: invalidBaseURL,
            origin: origin,
            keychainNamespace: "\(productionKeychainNamespace).\(mode.rawValue).\(namespace)",
            cacheDirectory: directory,
            allowedVerificationHosts: defaultVerificationHosts
        )
    }

    /// Xcode 用 TEST_HOST 跑 XCTest 时会把测试配置路径放进 App 进程环境；
    /// 此时若未显式指定预览/fixture 配置，则禁止回落到生产。
    private static func isRunningInTestHost(_ environment: [String: String]) -> Bool {
        for key in ["XCTestConfigurationFilePath", "XCTestBundlePath", "XCTestSessionIdentifier", "XCTestWorker"] {
            if let value = environment[key], !value.isEmpty { return true }
        }
        return false
    }

    /// 预览/测试候选允许 HTTPS；仅测试模式允许本机回环 HTTP 用于本地 fixture。
    private static func isAllowedFixtureScheme(_ origin: Origin, mode: AppMode) -> Bool {
        if origin.isSecure { return true }
        guard mode == .fixture || mode == .preview else { return false }
        return ["127.0.0.1", "localhost", "::1"].contains(origin.host)
    }

    private static func sanitizeNamespace(_ raw: String) -> String? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed.count <= 64 else { return nil }
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.")
        guard trimmed.unicodeScalars.allSatisfy({ allowed.contains($0) }) else { return nil }
        guard trimmed != ".", trimmed != ".." else { return nil }
        return trimmed
    }

    private static func defaultCacheRoot() -> URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
    }
}

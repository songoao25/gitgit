import Foundation

/// 请求/缓存隔离用的 origin：scheme + 小写 host（去掉末尾根点）+ 归一化端口。
struct Origin: Hashable, Sendable, CustomStringConvertible {
    let scheme: String
    let host: String
    let port: Int

    init?(url: URL) {
        guard let rawScheme = url.scheme?.lowercased(),
              rawScheme == "https" || rawScheme == "http",
              var rawHost = url.host?.lowercased(),
              !rawHost.isEmpty
        else { return nil }
        // `gitgit.songsong.win.` 与 `gitgit.songsong.win` 是同一主机；IPv6 去掉方括号。
        if rawHost.hasPrefix("[") && rawHost.hasSuffix("]") {
            rawHost = String(rawHost.dropFirst().dropLast())
        }
        while rawHost.hasSuffix(".") { rawHost.removeLast() }
        guard !rawHost.isEmpty else { return nil }
        let port = url.port ?? (rawScheme == "https" ? 443 : 80)
        guard (1...65535).contains(port) else { return nil }
        self.scheme = rawScheme
        self.host = rawHost
        self.port = port
    }

    var isSecure: Bool { scheme == "https" }

    /// 只用于本机 fixture/预览服务器；生产 origin 永不匹配。
    var isLoopback: Bool {
        ["127.0.0.1", "localhost", "::1"].contains(host)
    }

    var description: String {
        let defaultPort = (scheme == "https" && port == 443) || (scheme == "http" && port == 80)
        let shownHost = host.contains(":") ? "[\(host)]" : host
        return defaultPort ? "\(scheme)://\(shownHost)" : "\(scheme)://\(shownHost):\(port)"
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
///
/// 隔离优先级（resolve）：
/// 1. 测试宿主（XCTest 环境或运行时加载了 XCTest）与显式 QA 构建通道永远不能解析成
///    production，即使已构建包的 Info.plist 写着 `GitGitMode=production`。
/// 2. QA/测试通道没有显式非生产配置时默认落到本机 fixture（`http://127.0.0.1:8787`），
///    不依赖手工环境变量避免生产。
/// 3. 生产构建（Release）默认固定生产 origin，不接受覆盖。
/// 4. preview / fixture 只允许明确列出的 staging/fixture/回环 origin，拒绝任意 HTTPS、
///    生产域名及其 Pages 别名、等价主机表示和不同端口。
struct AppConfiguration: Sendable {
    static let productionBaseURL = URL(string: "https://gitgit.songsong.win")!
    static let productionBundleIdentifier = "win.songsong.gitgit"
    static let productionKeychainNamespace = "win.songsong.gitgit.cookie"
    static let defaultVerificationHosts: Set<String> = ["github.com"]

    /// 非生产允许的独立 origin。`*.gitgit.test` 是保留测试域，绝不会解析到真实站点。
    static let allowedFixtureHosts: Set<String> = ["fixture.gitgit.test"]
    static let allowedPreviewHosts: Set<String> = ["staging.gitgit.test"]
    static let loopbackHosts: Set<String> = ["127.0.0.1", "localhost", "::1"]
    /// 正式站点及其同站别名；任何非生产配置都不允许指向这些主机（任意端口/协议）。
    static let productionHostAliases: Set<String> = ["gitgit.songsong.win", "gitgit.pages.dev"]

    /// 隔离 QA/测试构建的默认 fixture 目标：本机受控 fixture 服务。
    static let defaultFixtureBaseURL = URL(string: "http://127.0.0.1:8787")!
    static let defaultFixtureNamespace = "qa-fixture"

    /// 覆盖配置非法时的 fail-closed 目标：保留非生产模式但主机不可解析，绝不回落到生产。
    static let invalidBaseURL = URL(string: "https://invalid.gitgit.test")!

    /// SwiftUI Preview / 未显式注入配置时的安全默认值：非生产本机 fixture，绝不触网生产。
    static let safeDefaultForPreviews: AppConfiguration = {
        make(
            mode: .fixture,
            baseURL: defaultFixtureBaseURL,
            namespace: "preview-default",
            cacheRoot: nil
        ) ?? invalidConfiguration(mode: .fixture, cacheRoot: nil)
    }()

    let mode: AppMode
    let baseURL: URL
    let origin: Origin
    let keychainNamespace: String
    let cacheDirectory: URL
    let allowedVerificationHosts: Set<String>

    var isProduction: Bool { mode == .production }
    /// 头像等独立网络通道只在生产构建启用；非生产一律走本地占位/fixture。
    var allowsRemoteAvatars: Bool { mode == .production }
    /// 真实 GitHub 授权页/仓库外链只能在生产构建由用户显式触发；非生产禁用。
    var allowsExternalNavigation: Bool { mode == .production }

    var feedCacheURL: URL {
        cacheDirectory.appending(path: "feed-cache.json")
    }

    /// Feed v1 公开快照缓存（只含公开字段，不含凭据/账号数据）。
    var feedV1CacheURL: URL {
        cacheDirectory.appending(path: "feed-v1-cache.json")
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

    /// 隔离 QA/测试构建的默认 fixture：本机回环 + 独立命名空间，不触网生产。
    static func defaultFixture(cacheRoot: URL? = nil) -> AppConfiguration {
        make(
            mode: .fixture,
            baseURL: defaultFixtureBaseURL,
            namespace: defaultFixtureNamespace,
            cacheRoot: cacheRoot
        ) ?? invalidConfiguration(mode: .fixture, cacheRoot: cacheRoot)
    }

    /// 解析运行时配置。
    ///
    /// 顺序很重要：测试宿主/QA 构建的限制必须在任何 production 分支之前，否则正常
    /// 生产包被 XCTest 启动时（Info.plist 已是 production）会直接拿到生产配置。
    /// `runtimeIsTestHost` 仅用于单元测试注入运行时探测；生产路径默认同时检查环境变量
    /// 与进程里是否加载了 XCTest。
    static func resolve(
        environment: [String: String] = ProcessInfo.processInfo.environment,
        info: [String: Any] = Bundle.main.infoDictionary ?? [:],
        cacheRoot: URL? = nil,
        bundleIdentifier: String? = Bundle.main.bundleIdentifier,
        runtimeIsTestHost: (() -> Bool)? = nil
    ) -> AppConfiguration {
        func raw(_ envKey: String, _ infoKey: String) -> String {
            let value = environment[envKey] ?? (info[infoKey] as? String) ?? ""
            return value.trimmingCharacters(in: .whitespacesAndNewlines)
        }

        let modeRaw = raw("GITGIT_MODE", "GitGitMode")
        let baseRaw = raw("GITGIT_BASE_URL", "GitGitBaseURL")
        let namespaceRaw = raw("GITGIT_KEYCHAIN_NAMESPACE", "GitGitKeychainNamespace")
        // 构建通道以构建产物 Info.plist 为主，环境变量只能让隔离更严（qa/test），
        // 不能把 QA bundle 提升成 production。
        let infoChannel = ((info["GitGitBuildChannel"] as? String) ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let envChannel = (environment["GITGIT_BUILD_CHANNEL"] ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let bundleID = (bundleIdentifier ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines).lowercased()

        let testHost = isRunningInTestHost(environment)
            || (runtimeIsTestHost?() ?? detectsXCTestRuntime())
        let isolatedBuild = testHost
            || infoChannel == "qa" || infoChannel == "test"
            || envChannel == "qa" || envChannel == "test"
            || bundleID != productionBundleIdentifier

        if isolatedBuild {
            // 隔离构建/测试宿主：production 永远不在此分支出现。
            let requested = AppMode(rawValue: modeRaw.lowercased())
            switch requested {
            case .preview:
                guard !baseRaw.isEmpty else {
                    return invalidConfiguration(mode: .preview, cacheRoot: cacheRoot)
                }
                return resolveNonProduction(mode: .preview, baseRaw: baseRaw, namespaceRaw: namespaceRaw, cacheRoot: cacheRoot)
            case .fixture:
                guard !baseRaw.isEmpty else { return defaultFixture(cacheRoot: cacheRoot) }
                return resolveNonProduction(mode: .fixture, baseRaw: baseRaw, namespaceRaw: namespaceRaw, cacheRoot: cacheRoot)
            case .production, .none:
                // 包括真实生产 Info.plist 被 XCTest 启动的情况：绝不返回生产配置。
                // 显式给了非生产 base 时按 fixture 校验，否则落到默认本机 fixture。
                guard !baseRaw.isEmpty else { return defaultFixture(cacheRoot: cacheRoot) }
                return resolveNonProduction(mode: .fixture, baseRaw: baseRaw, namespaceRaw: namespaceRaw, cacheRoot: cacheRoot)
            }
        }

        guard !modeRaw.isEmpty || !baseRaw.isEmpty || !namespaceRaw.isEmpty else {
            // 生产资格由构建产物决定：只有生产 bundle 且 Info.plist 显式写入
            // production 时才允许生产；缺配置的构建 fail-closed，不默认触网生产。
            return invalidConfiguration(mode: .fixture, cacheRoot: cacheRoot)
        }

        let mode: AppMode
        if modeRaw.isEmpty {
            mode = .preview
        } else if let parsed = AppMode(rawValue: modeRaw.lowercased()) {
            mode = parsed
        } else {
            return invalidConfiguration(mode: .fixture, cacheRoot: cacheRoot)
        }
        if mode == .production {
            // 生产地址/命名空间固定，不接受覆盖。
            return .production()
        }
        return resolveNonProduction(mode: mode, baseRaw: baseRaw, namespaceRaw: namespaceRaw, cacheRoot: cacheRoot)
    }

    private static func resolveNonProduction(
        mode: AppMode,
        baseRaw: String,
        namespaceRaw: String,
        cacheRoot: URL?
    ) -> AppConfiguration {
        guard let url = URL(string: baseRaw) else {
            return invalidConfiguration(mode: mode, cacheRoot: cacheRoot)
        }
        let namespace = namespaceRaw.isEmpty
            ? "\(mode.rawValue).\(url.host?.lowercased() ?? "invalid")"
            : namespaceRaw
        return make(mode: mode, baseURL: url, namespace: namespace, cacheRoot: cacheRoot)
            ?? invalidConfiguration(mode: mode, cacheRoot: cacheRoot)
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
              !isProductionHostAlias(origin.host),
              baseURL.user == nil,
              baseURL.password == nil,
              baseURL.query == nil,
              baseURL.fragment == nil,
              baseURL.path.isEmpty || baseURL.path == "/",
              isAllowedIsolatedOrigin(origin, mode: mode),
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
        let safeMode: AppMode = mode == .production ? .fixture : mode
        let namespace = "invalid"
        let origin = Origin(url: invalidBaseURL)!
        let directory = (cacheRoot ?? defaultCacheRoot())
            .appending(path: "gitgit/\(safeMode.rawValue)/\(namespace)", directoryHint: .isDirectory)
        return AppConfiguration(
            mode: safeMode,
            baseURL: invalidBaseURL,
            origin: origin,
            keychainNamespace: "\(productionKeychainNamespace).\(safeMode.rawValue).\(namespace)",
            cacheDirectory: directory,
            allowedVerificationHosts: defaultVerificationHosts
        )
    }

    /// 正式站点及其 Pages 别名（含子域），任何协议/端口都拒绝。
    static func isProductionHostAlias(_ host: String) -> Bool {
        let normalized = host.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "."))
        return productionHostAliases.contains(normalized)
            || productionHostAliases.contains { normalized.hasSuffix("." + $0) }
    }

    /// 非生产 origin 白名单：
    /// - 回环（127.0.0.1 / localhost / ::1）：fixture/preview 本机服务，允许 http/https 任意端口；
    /// - fixture：https://fixture.gitgit.test（默认 443）；
    /// - preview：https://staging.gitgit.test（默认 443）。
    /// 其他任意 HTTPS 均拒绝。
    private static func isAllowedIsolatedOrigin(_ origin: Origin, mode: AppMode) -> Bool {
        if isProductionHostAlias(origin.host) { return false }
        if origin.isLoopback { return mode == .fixture }
        guard origin.isSecure, origin.port == 443 else { return false }
        switch mode {
        case .fixture:
            return allowedFixtureHosts.contains(origin.host)
        case .preview:
            return allowedPreviewHosts.contains(origin.host)
        case .production:
            return false
        }
    }

    /// Xcode 用 TEST_HOST 跑 XCTest 时会把测试配置路径放进 App 进程环境；
    /// 此时若未显式指定非生产配置，禁止回落到生产。
    private static func isRunningInTestHost(_ environment: [String: String]) -> Bool {
        for key in ["XCTestConfigurationFilePath", "XCTestBundlePath", "XCTestSessionIdentifier",
                    "XCTestWorker", "XCTestCaseBundlePath"] {
            if let value = environment[key], !value.isEmpty { return true }
        }
        return environment.keys.contains { $0.hasPrefix("XCTest") }
    }

    /// 进程里加载了 XCTest 框架（测试宿主注入）也是测试宿主的强信号；
    /// 生产 App 不会链接/加载 XCTest。
    private static func detectsXCTestRuntime() -> Bool {
        NSClassFromString("XCTestCase") != nil || NSClassFromString("XCTest.XCTestCase") != nil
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

import XCTest
@testable import gitgit

/// 预览/测试隔离：测试宿主与 QA 构建永不走生产、origin 白名单、独立网络/外跳通道、
/// 拒绝跨 origin 重定向、verification URI 白名单、以及 API 请求中生产主机计数为 0。
final class IsolationTests: XCTestCase {
    private let fixtureBase = TestSupport.fixtureBaseURL
    private let productionBase = AppConfiguration.productionBaseURL
    private let productionBundleID = AppConfiguration.productionBundleIdentifier

    private var productionInfo: [String: Any] {
        [
            "CFBundleIdentifier": AppConfiguration.productionBundleIdentifier,
            "GitGitMode": "production",
            "GitGitBaseURL": "",
            "GitGitKeychainNamespace": "",
            "GitGitBuildChannel": "production"
        ]
    }

    private var qaInfo: [String: Any] {
        [
            "CFBundleIdentifier": "win.songsong.gitgit.qa",
            "GitGitMode": "fixture",
            "GitGitBaseURL": "http://127.0.0.1:8787",
            "GitGitKeychainNamespace": "qa-fixture",
            "GitGitBuildChannel": "qa"
        ]
    }

    // MARK: - Configuration

    func testProductionConfigurationIsFixed() throws {
        let config = AppConfiguration.production()
        XCTAssertEqual(config.mode, .production)
        XCTAssertEqual(config.baseURL, productionBase)
        XCTAssertEqual(config.origin, Origin(url: productionBase))
        XCTAssertEqual(config.keychainNamespace, AppConfiguration.productionKeychainNamespace)
        XCTAssertTrue(config.keychainNamespace.hasPrefix("win.songsong.gitgit.cookie"))
        XCTAssertFalse(config.keychainNamespace.contains(".preview."))
        XCTAssertFalse(config.keychainNamespace.contains(".fixture."))
        XCTAssertTrue(config.cacheDirectory.path.contains("gitgit/production"))
        XCTAssertEqual(config.allowedVerificationHosts, ["github.com"])
        XCTAssertEqual(config.feedCacheURL.lastPathComponent, "feed-cache.json")
        XCTAssertTrue(config.allowsRemoteAvatars)
        XCTAssertTrue(config.allowsExternalNavigation)
    }

    func testResolveProductionRequiresProductionBundleAndInfo() throws {
        let cacheRoot = try TestSupport.makeTempDirectory("resolve-tests")
        defer { TestSupport.cleanup(cacheRoot) }

        // 只有生产 bundle + Info.plist 显式 production + 非测试宿主才进入生产。
        let production = AppConfiguration.resolve(
            environment: [:],
            info: productionInfo,
            cacheRoot: cacheRoot,
            bundleIdentifier: productionBundleID,
            runtimeIsTestHost: { false }
        )
        XCTAssertEqual(production.mode, .production)
        XCTAssertEqual(production.baseURL, productionBase)

        // 缺配置的构建 fail-closed，不默认回落生产。
        let empty = AppConfiguration.resolve(
            environment: [:],
            info: [:],
            cacheRoot: cacheRoot,
            bundleIdentifier: productionBundleID,
            runtimeIsTestHost: { false }
        )
        XCTAssertNotEqual(empty.mode, .production)
        XCTAssertNotEqual(empty.origin, Origin(url: productionBase))
        XCTAssertEqual(empty.mode, .fixture)
    }

    func testTestHostNeverResolvesProductionEvenWithProductionInfoPlist() throws {
        let cacheRoot = try TestSupport.makeTempDirectory("resolve-tests")
        defer { TestSupport.cleanup(cacheRoot) }

        // 真实生产 Info.plist + XCTest 环境：绝不能拿到生产配置（review P0 复现）。
        let envCombinations: [[String: String]] = [
            ["XCTestConfigurationFilePath": "/tmp/Test.xctestconfiguration"],
            ["XCTestBundlePath": "/tmp/Test.xctest"],
            ["XCTestSessionIdentifier": "abc"],
            ["GITGIT_MODE": "production", "XCTestConfigurationFilePath": "/tmp/Test.xctestconfiguration"],
            ["GITGIT_MODE": "production", "GITGIT_BASE_URL": productionBase.absoluteString,
             "XCTestConfigurationFilePath": "/tmp/Test.xctestconfiguration"]
        ]
        for env in envCombinations {
            let resolved = AppConfiguration.resolve(
                environment: env,
                info: productionInfo,
                cacheRoot: cacheRoot,
                bundleIdentifier: productionBundleID,
                runtimeIsTestHost: { true }
            )
            XCTAssertNotEqual(resolved.mode, .production, "env=\(env.keys)")
            XCTAssertNotEqual(resolved.origin, Origin(url: productionBase))
            XCTAssertNotEqual(resolved.baseURL, productionBase)
            XCTAssertNotEqual(resolved.keychainNamespace, AppConfiguration.productionKeychainNamespace)
            XCTAssertEqual(resolved.mode, .fixture)
            if env["GITGIT_BASE_URL"] == productionBase.absoluteString {
                // 显式给了生产 base：fail-closed 到不可解析测试主机，仍绝不生产。
                XCTAssertEqual(resolved.origin, Origin(url: AppConfiguration.invalidBaseURL))
            } else {
                XCTAssertEqual(resolved.origin, Origin(url: AppConfiguration.defaultFixtureBaseURL))
            }
            XCTAssertFalse(resolved.allowsRemoteAvatars)
            XCTAssertFalse(resolved.allowsExternalNavigation)
        }

        // 真实 XCTest 运行时（进程加载 XCTest）探测同样拒绝生产。
        let runtime = AppConfiguration.resolve(
            environment: [:],
            info: productionInfo,
            cacheRoot: cacheRoot,
            bundleIdentifier: productionBundleID,
            runtimeIsTestHost: { true }
        )
        XCTAssertEqual(runtime.mode, .fixture)
        XCTAssertEqual(runtime.origin, Origin(url: AppConfiguration.defaultFixtureBaseURL))
    }

    func testRealBundledInfoPlistAndQAIdentityAreIsolated() throws {
        let cacheRoot = try TestSupport.makeTempDirectory("real-info-tests")
        defer { TestSupport.cleanup(cacheRoot) }

        let hostInfo = Bundle.main.infoDictionary ?? [:]
        let hostBundleID = Bundle.main.bundleIdentifier ?? ""

        // iOS QA / XCTest 宿主：真实已构建包的 Info.plist 与 bundle id 必须隔离。
        if hostBundleID.lowercased().hasPrefix("win.songsong.gitgit") {
            XCTAssertNotEqual(hostBundleID.lowercased(), productionBundleID)
            XCTAssertTrue(hostBundleID.hasSuffix(".qa") || hostBundleID.hasSuffix(".qa.tests") || hostBundleID.hasPrefix("win.songsong.gitgit.tests"))
            XCTAssertEqual(hostInfo["GitGitMode"] as? String, "fixture")
            XCTAssertEqual(hostInfo["GitGitBuildChannel"] as? String, "qa")
        }

        // 用真实宿主 Info 字典 + 当前进程环境解析：无论宿主是 QA 还是 macOS 测试，
        // 都不能得到生产配置（macOS 无 GitGit 键时也 fail-closed）。
        let resolvedHost = AppConfiguration.resolve(
            environment: ProcessInfo.processInfo.environment,
            info: hostInfo,
            cacheRoot: cacheRoot,
            runtimeIsTestHost: { true }
        )
        XCTAssertNotEqual(resolvedHost.mode, .production)
        XCTAssertNotEqual(resolvedHost.origin, Origin(url: productionBase))
    }

    func testQABundleCannotBePromotedToProductionByEnvironment() throws {
        let cacheRoot = try TestSupport.makeTempDirectory("qa-promote-tests")
        defer { TestSupport.cleanup(cacheRoot) }

        // QA bundle 即使被注入 production 模式/通道/生产 base，也只能落在隔离 fixture。
        let resolved = AppConfiguration.resolve(
            environment: [
                "GITGIT_MODE": "production",
                "GITGIT_BUILD_CHANNEL": "production",
                "GITGIT_BASE_URL": productionBase.absoluteString,
                "GITGIT_KEYCHAIN_NAMESPACE": "win.songsong.gitgit.cookie"
            ],
            info: qaInfo,
            cacheRoot: cacheRoot,
            bundleIdentifier: "win.songsong.gitgit.qa",
            runtimeIsTestHost: { false }
        )
        XCTAssertEqual(resolved.mode, .fixture)
        XCTAssertNotEqual(resolved.origin, Origin(url: productionBase))
        XCTAssertNotEqual(resolved.keychainNamespace, AppConfiguration.productionKeychainNamespace)

        // 真实 QA 构建（Info=fixture，无手工 env）默认就是 fixture。
        let qa = AppConfiguration.resolve(
            environment: [:],
            info: qaInfo,
            cacheRoot: cacheRoot,
            bundleIdentifier: "win.songsong.gitgit.qa",
            runtimeIsTestHost: { false }
        )
        XCTAssertEqual(qa.mode, .fixture)
        XCTAssertEqual(qa.baseURL.absoluteString, "http://127.0.0.1:8787")
        XCTAssertTrue(qa.keychainNamespace.contains(".fixture.qa-fixture"))
    }

    func testNonProductionConfigurationRejectsProductionAliasesAndArbitraryHTTPS() throws {
        let temp = try TestSupport.makeTempDirectory("config-tests")
        defer { TestSupport.cleanup(temp) }

        let rejected: [URL] = [
            productionBase,
            URL(string: "https://GITGIT.SONGSONG.WIN")!,
            URL(string: "https://gitgit.songsong.win:8443")!,
            URL(string: "https://gitgit.songsong.win.")!,
            URL(string: "http://gitgit.songsong.win")!,
            URL(string: "https://gitgit.pages.dev")!,
            URL(string: "https://gitgit.pages.dev:8443")!,
            URL(string: "https://gitgit.pages.dev.")!,
            URL(string: "https://main.gitgit.pages.dev")!,
            URL(string: "https://evil.example")!,
            URL(string: "http://fixture.gitgit.test")!,
            URL(string: "https://fixture.gitgit.test:8443")!,
            URL(string: "https://user:pass@fixture.gitgit.test")!,
            URL(string: "https://fixture.gitgit.test/path")!,
            URL(string: "https://fixture.gitgit.test/?q=1")!
        ]
        for url in rejected {
            XCTAssertNil(AppConfiguration.fixture(baseURL: url, namespace: "qa", cacheDirectory: temp), "fixture 不应接受 \(url)")
            XCTAssertNil(AppConfiguration.preview(baseURL: url, namespace: "qa", cacheRoot: temp), "preview 不应接受 \(url)")
        }
        // staging 只允许 preview，不允许 fixture；fixture 测试域只允许 fixture，不允许 preview。
        XCTAssertNil(AppConfiguration.fixture(
            baseURL: URL(string: "https://staging.gitgit.test")!, namespace: "qa", cacheDirectory: temp
        ))
        XCTAssertNil(AppConfiguration.preview(
            baseURL: URL(string: "https://fixture.gitgit.test")!, namespace: "qa", cacheRoot: temp
        ))
        // 非允许回环：fixture 可回环 HTTP，preview 不可回环 HTTP。
        XCTAssertNotNil(AppConfiguration.fixture(
            baseURL: URL(string: "http://127.0.0.1:8787")!, namespace: "local-fixture", cacheDirectory: temp
        ))
        XCTAssertNil(AppConfiguration.preview(
            baseURL: URL(string: "http://127.0.0.1:8787")!, namespace: "local-preview", cacheRoot: temp
        ))
        // 明确允许的测试域/回环。
        XCTAssertEqual(AppConfiguration.fixture(
            baseURL: URL(string: "http://127.0.0.1:8787")!, namespace: "local-fixture", cacheDirectory: temp
        )?.origin.description, "http://127.0.0.1:8787")
        XCTAssertEqual(AppConfiguration.fixture(
            baseURL: URL(string: "https://fixture.gitgit.test")!, namespace: "qa", cacheDirectory: temp
        )?.mode, .fixture)
        XCTAssertEqual(AppConfiguration.preview(
            baseURL: URL(string: "https://staging.gitgit.test")!, namespace: "qa", cacheRoot: temp
        )?.mode, .preview)
    }

    func testPreviewAndFixtureUseIsolatedKeychainAndCacheNamespaces() throws {
        let temp = try TestSupport.makeTempDirectory("namespace-tests")
        defer { TestSupport.cleanup(temp) }

        let staging = URL(string: "https://staging.gitgit.test")!
        let previewA = try XCTUnwrap(AppConfiguration.preview(baseURL: staging, namespace: "qa-a", cacheRoot: temp))
        let previewB = try XCTUnwrap(AppConfiguration.preview(baseURL: staging, namespace: "qa-b", cacheRoot: temp))
        let fixture = try XCTUnwrap(AppConfiguration.fixture(baseURL: fixtureBase, namespace: "unit", cacheDirectory: temp))

        XCTAssertNotEqual(previewA.keychainNamespace, AppConfiguration.productionKeychainNamespace)
        XCTAssertNotEqual(previewA.keychainNamespace, previewB.keychainNamespace)
        XCTAssertNotEqual(previewA.keychainNamespace, fixture.keychainNamespace)
        XCTAssertTrue(previewA.keychainNamespace.contains("win.songsong.gitgit.cookie.preview.qa-a"))
        XCTAssertTrue(fixture.keychainNamespace.contains("win.songsong.gitgit.cookie.fixture.unit"))
        XCTAssertNotEqual(previewA.cacheDirectory, previewB.cacheDirectory)
        XCTAssertNotEqual(previewA.cacheDirectory, AppConfiguration.production().cacheDirectory)
        XCTAssertEqual(fixture.cacheDirectory, temp)
    }

    func testResolveEnvOverridesAndFailsClosedOnInvalidPreviewConfig() throws {
        let cacheRoot = try TestSupport.makeTempDirectory("resolve-env-tests")
        defer { TestSupport.cleanup(cacheRoot) }

        let preview = AppConfiguration.resolve(
            environment: [
                "GITGIT_MODE": "preview",
                "GITGIT_BASE_URL": "https://staging.gitgit.test",
                "GITGIT_KEYCHAIN_NAMESPACE": "qa-1"
            ],
            info: [:],
            cacheRoot: cacheRoot,
            bundleIdentifier: productionBundleID,
            runtimeIsTestHost: { false }
        )
        XCTAssertEqual(preview.mode, .preview)
        XCTAssertEqual(preview.baseURL.absoluteString, "https://staging.gitgit.test")
        XCTAssertTrue(preview.keychainNamespace.contains(".preview.qa-1"))

        // 覆盖成生产地址/非法命名空间 → fail-closed，绝不回到生产。
        let badBase = AppConfiguration.resolve(
            environment: ["GITGIT_MODE": "preview", "GITGIT_BASE_URL": productionBase.absoluteString],
            info: [:],
            cacheRoot: cacheRoot,
            bundleIdentifier: productionBundleID,
            runtimeIsTestHost: { false }
        )
        XCTAssertNotEqual(badBase.baseURL, productionBase)
        XCTAssertNotEqual(badBase.origin, Origin(url: productionBase))

        let badNamespace = AppConfiguration.resolve(
            environment: [
                "GITGIT_MODE": "fixture",
                "GITGIT_BASE_URL": "https://fixture.gitgit.test",
                "GITGIT_KEYCHAIN_NAMESPACE": "bad/../namespace"
            ],
            info: [:],
            cacheRoot: cacheRoot,
            bundleIdentifier: productionBundleID,
            runtimeIsTestHost: { false }
        )
        XCTAssertNotEqual(badNamespace.origin, Origin(url: productionBase))

        // 生产 bundle 显式 production 模式固定走生产配置；生产地址不可覆盖。
        let explicitProduction = AppConfiguration.resolve(
            environment: ["GITGIT_MODE": "production", "GITGIT_BASE_URL": "https://evil.example"],
            info: productionInfo,
            cacheRoot: cacheRoot,
            bundleIdentifier: productionBundleID,
            runtimeIsTestHost: { false }
        )
        XCTAssertEqual(explicitProduction.baseURL, productionBase)
        XCTAssertEqual(explicitProduction.keychainNamespace, AppConfiguration.productionKeychainNamespace)
    }

    // MARK: - External network channels (avatars / external links / verification)

    func testAvatarAndExternalLinksDisabledOutsideProduction() throws {
        let (fixtureConfig, dir) = try TestSupport.makeConfiguration()
        defer { TestSupport.cleanup(dir) }
        let previewConfig = try XCTUnwrap(AppConfiguration.preview(
            baseURL: URL(string: "https://staging.gitgit.test")!,
            namespace: "links", cacheRoot: dir
        ))
        let avatar = URL(string: "https://avatars.githubusercontent.com/u/1")!
        let repo = try JSONDecoder().decode(Repo.self, from: Data("""
        {"full_name":"apple/swift","name":"swift","owner":"apple","stars":1,"forks":1,
         "html_url":"https://github.com/apple/swift","homepage":"https://swift.org"}
        """.utf8))
        let device = try JSONDecoder().decode(DeviceStartResponse.self, from: Data(TestSupport.deviceStartJSON().utf8))

        for config in [fixtureConfig, previewConfig] {
            XCTAssertNil(ExternalLinkPolicy.avatarURL(for: avatar, configuration: config))
            XCTAssertNil(ExternalLinkPolicy.repoURL(for: repo, configuration: config))
            XCTAssertNil(ExternalLinkPolicy.homepageURL(for: repo, configuration: config))
            XCTAssertNil(ExternalLinkPolicy.deviceVerificationURL(for: device, configuration: config))
        }

        // 生产：只允许 GitHub 头像域名 / 精确 GitHub 仓库地址 / 公开主页 / 预期授权页。
        let production = AppConfiguration.production()
        XCTAssertEqual(ExternalLinkPolicy.avatarURL(for: avatar, configuration: production), avatar)
        XCTAssertNil(ExternalLinkPolicy.avatarURL(for: URL(string: "https://evil.example/a.png")!, configuration: production))
        XCTAssertNil(ExternalLinkPolicy.avatarURL(for: URL(string: "http://avatars.githubusercontent.com/u/1")!, configuration: production))
        XCTAssertEqual(ExternalLinkPolicy.repoURL(for: repo, configuration: production)?.absoluteString,
                       "https://github.com/apple/swift")
        XCTAssertEqual(ExternalLinkPolicy.homepageURL(for: repo, configuration: production)?.absoluteString,
                       "https://swift.org")
        XCTAssertEqual(ExternalLinkPolicy.deviceVerificationURL(for: device, configuration: production)?.absoluteString,
                       "https://github.com/login/device")

        // 坏池把 html_url/homepage 指向外部或私有地址时一律拒绝。
        let evilRepo = try JSONDecoder().decode(Repo.self, from: Data("""
        {"full_name":"apple/swift","name":"swift","owner":"apple","stars":1,"forks":1,
         "html_url":"https://evil.example/apple/swift","homepage":"http://127.0.0.1/secret"}
        """.utf8))
        XCTAssertEqual(ExternalLinkPolicy.repoURL(for: evilRepo, configuration: production)?.absoluteString,
                       "https://github.com/apple/swift", "不信任与 full_name 不对应的 html_url")
        XCTAssertNil(ExternalLinkPolicy.homepageURL(for: evilRepo, configuration: production))
    }

    // MARK: - Redirect policy

    func testRedirectPolicyRejectsCrossOriginAndAllowsSameOrigin() throws {
        let baseOrigin = try XCTUnwrap(Origin(url: fixtureBase))

        XCTAssertTrue(RedirectGuard.allowsRedirect(to: URL(string: "https://fixture.gitgit.test/feed.json"), baseOrigin: baseOrigin))
        XCTAssertFalse(RedirectGuard.allowsRedirect(to: URL(string: "https://gitgit.songsong.win/feed.json"), baseOrigin: baseOrigin))
        XCTAssertFalse(RedirectGuard.allowsRedirect(to: URL(string: "https://gitgit.pages.dev/feed.json"), baseOrigin: baseOrigin))
        XCTAssertFalse(RedirectGuard.allowsRedirect(to: URL(string: "https://main.gitgit.pages.dev/feed.json"), baseOrigin: baseOrigin))
        XCTAssertFalse(RedirectGuard.allowsRedirect(to: URL(string: "https://fixture.gitgit.test.evil.test/feed.json"), baseOrigin: baseOrigin))
        XCTAssertFalse(RedirectGuard.allowsRedirect(to: URL(string: "https://evil.test/feed.json"), baseOrigin: baseOrigin))
        XCTAssertFalse(RedirectGuard.allowsRedirect(to: URL(string: "http://fixture.gitgit.test/feed.json"), baseOrigin: baseOrigin))
        XCTAssertFalse(RedirectGuard.allowsRedirect(to: URL(string: "https://fixture.gitgit.test:444/feed.json"), baseOrigin: baseOrigin))
        XCTAssertFalse(RedirectGuard.allowsRedirect(to: URL(string: "https://user@fixture.gitgit.test/feed.json"), baseOrigin: baseOrigin))
        XCTAssertFalse(RedirectGuard.allowsRedirect(to: nil, baseOrigin: baseOrigin))
    }

    func testAPIClientRejectsCrossOriginRedirectAnd302WithoutIngestingCookies() async throws {
        let transport = MockTransport(handler: { request in
            if request.path == "/feed.json" {
                return MockResponse(
                    status: 200,
                    body: TestSupport.feedJSON(source: "pool", generatedAt: "2026-12-25T17:00:00Z", items: [("a/b", 1)]),
                    headers: ["Content-Type": "application/json", "Set-Cookie": TestSupport.sessionSetCookie],
                    responseURL: URL(string: "https://\(TestSupport.productionHost)/feed.json")!
                )
            }
            return MockResponse(
                status: 302,
                body: "",
                headers: ["Location": "https://\(TestSupport.productionHost)/feed.json", "Set-Cookie": TestSupport.sessionSetCookie]
            )
        })
        let (api, _, dir) = try TestSupport.makeAPI(transport: transport)
        defer { TestSupport.cleanup(dir) }

        do {
            _ = try await api.feedPool()
            XCTFail("跨 origin 最终响应必须被拒绝")
        } catch let error as APIError {
            XCTAssertEqual(error, .crossOriginRedirect)
        }
        XCTAssertTrue(api.cookieJar.cookies(for: api.configuration.origin).isEmpty, "被拒绝的响应不能写入 cookie")

        do {
            _ = try await api.freshFeed()
            XCTFail("302 重定向必须被拒绝")
        } catch let error as APIError {
            XCTAssertEqual(error, .crossOriginRedirect)
        }
        XCTAssertTrue(api.cookieJar.cookies(for: api.configuration.origin).isEmpty)
        XCTAssertEqual(transport.productionRequestCount, 0)
        XCTAssertTrue(transport.requests.allSatisfy { $0.host == TestSupport.fixtureHost })
    }

    // MARK: - Verification URI allow-list

    func testVerificationPolicyAllowsOnlyExpectedGitHubHTTPSURL() {
        let hosts = AppConfiguration.defaultVerificationHosts
        XCTAssertNotNil(DeviceVerificationPolicy.allowedURL(from: "https://github.com/login/device", allowedHosts: hosts))
        XCTAssertNotNil(DeviceVerificationPolicy.allowedURL(from: "  https://github.com/login/device  ", allowedHosts: hosts))
        XCTAssertNotNil(DeviceVerificationPolicy.allowedURL(from: "https://github.com:443/login/device", allowedHosts: hosts))

        let rejected = [
            "http://github.com/login/device",
            "https://github.com.evil.test/login/device",
            "https://evil.test/github.com/login/device",
            "https://evilgithub.com/login/device",
            "https://github.com@evil.test/login/device",
            "https://user:pass@github.com/login/device",
            "https://github.com:8443/login/device",
            "https://github.com/login/device?redirect=https://evil.test",
            "https://github.com/login/device#frag",
            "https://github.com/login",
            "https://github.com/login/device/../evil",
            "https://github.com./login/device",
            "javascript:alert(1)",
            "file:///login/device",
            "//github.com/login/device",
            "",
            "   "
        ]
        for raw in rejected {
            XCTAssertNil(DeviceVerificationPolicy.allowedURL(from: raw, allowedHosts: hosts), "不应放行 \(raw)")
        }
        XCTAssertNil(DeviceVerificationPolicy.allowedURL(from: "https://github.com/login/device", allowedHosts: []))
    }

    // MARK: - Zero production requests across all endpoints

    func testAllAPIOperationsStayOnFixtureOriginAndProductionCountIsZero() async throws {
        let transport = MockTransport(reply: { request in
            switch (request.method, request.path) {
            case ("GET", "/feed.json"):
                return .json(TestSupport.feedJSON(source: "pool", generatedAt: "2026-12-25T17:00:00Z", items: [("a/b", 1)]))
            case ("GET", "/api/fresh"):
                return .json(TestSupport.feedJSON(source: "fresh", generatedAt: "2026-12-25T18:00:00Z", items: [("c/d", 2)]))
            case ("GET", "/api/gh"):
                let p = URLComponents(url: request.url, resolvingAgainstBaseURL: false)?
                    .queryItems?.first(where: { $0.name == "p" })?.value ?? ""
                if p.hasPrefix("/repos/") {
                    return .json(TestSupport.repoDetailJSON(fullName: "a/b"))
                }
                return .json(TestSupport.searchJSON(totalCount: 1, items: [("a/b", 1)]))
            case ("GET", "/api/auth/me"):
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON())
                }
                return .json(
                    #"{"ok":true,"user":{"id":7,"login":"fixture-user"}}"#,
                    headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                )
            case ("POST", "/api/auth/logout"):
                return .json(
                    #"{"ok":true,"revoked":true,"revoke_failed":false}"#,
                    headers: ["Set-Cookie": "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        })
        let (api, _, dir) = try TestSupport.makeAPI(transport: transport)
        defer { TestSupport.cleanup(dir) }

        _ = try await api.feedPool()
        _ = try await api.freshFeed()
        _ = try await api.searchRepositories(query: "swift")
        _ = try await api.repoDetail(fullName: "a/b")
        _ = try await api.identity()
        let started = try await api.deviceStart()
        _ = try await api.devicePoll(deviceCode: started.deviceCode)
        // poll 响应设置的 cookie 只属于 fixture origin。
        XCTAssertEqual(api.cookieJar.cookies(for: api.configuration.origin).map(\.name), ["__Host-gg_session"])
        _ = try await api.logout()
        XCTAssertTrue(api.cookieJar.cookies(for: api.configuration.origin).isEmpty, "logout 响应应清掉当前 origin 会话 cookie")

        XCTAssertEqual(transport.productionRequestCount, 0, "测试请求中生产主机计数必须为 0")
        XCTAssertEqual(transport.hosts, [TestSupport.fixtureHost])
        XCTAssertEqual(transport.requests.count, 8)
        XCTAssertTrue(transport.requests.allSatisfy { $0.header("x-gitgit-fetch") == "1" })
    }
}

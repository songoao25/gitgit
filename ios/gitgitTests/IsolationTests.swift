import XCTest
@testable import gitgit

/// 预览/测试隔离：单一配置注入、命名空间隔离、拒绝跨 origin 重定向、
/// verification URI 白名单、以及测试请求中生产主机计数为 0。
final class IsolationTests: XCTestCase {
    private let fixtureBase = TestSupport.fixtureBaseURL
    private let productionBase = AppConfiguration.productionBaseURL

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
    }

    func testResolveDefaultsToProductionAndIsFailClosedUnderTestHost() throws {
        let cacheRoot = try TestSupport.makeTempDirectory("resolve-tests")
        defer { TestSupport.cleanup(cacheRoot) }

        let production = AppConfiguration.resolve(environment: [:], info: [:], cacheRoot: cacheRoot)
        XCTAssertEqual(production.mode, .production)
        XCTAssertEqual(production.baseURL, productionBase)

        // TEST_HOST 启动 XCTest 时即使没有显式配置也不能打到生产。
        let underTest = AppConfiguration.resolve(
            environment: ["XCTestConfigurationFilePath": "/tmp/Test.xctestconfiguration"],
            info: [:],
            cacheRoot: cacheRoot
        )
        XCTAssertNotEqual(underTest.mode, .production)
        XCTAssertNotEqual(underTest.origin, Origin(url: productionBase))
        XCTAssertNotEqual(underTest.baseURL, productionBase)
        XCTAssertNotEqual(underTest.keychainNamespace, AppConfiguration.productionKeychainNamespace)
        XCTAssertEqual(underTest.origin, Origin(url: AppConfiguration.invalidBaseURL))
    }

    func testNonProductionConfigurationRejectsProductionHostAndInvalidInputs() throws {
        let temp = try TestSupport.makeTempDirectory("config-tests")
        defer { TestSupport.cleanup(temp) }

        XCTAssertNil(AppConfiguration.fixture(baseURL: productionBase, namespace: "qa", cacheDirectory: temp))
        XCTAssertNil(AppConfiguration.preview(baseURL: productionBase, namespace: "qa", cacheRoot: temp))
        XCTAssertNil(AppConfiguration.fixture(baseURL: URL(string: "http://fixture.gitgit.test")!, namespace: "qa", cacheDirectory: temp))
        XCTAssertNil(AppConfiguration.fixture(baseURL: URL(string: "https://user:pass@fixture.gitgit.test")!, namespace: "qa", cacheDirectory: temp))
        XCTAssertNil(AppConfiguration.fixture(baseURL: URL(string: "https://fixture.gitgit.test/path")!, namespace: "qa", cacheDirectory: temp))
        XCTAssertNil(AppConfiguration.fixture(baseURL: URL(string: "https://fixture.gitgit.test/?q=1")!, namespace: "qa", cacheDirectory: temp))
        XCTAssertNil(AppConfiguration.fixture(baseURL: fixtureBase, namespace: "", cacheDirectory: temp))
        XCTAssertNil(AppConfiguration.fixture(baseURL: fixtureBase, namespace: "bad/name", cacheDirectory: temp))
        XCTAssertNil(AppConfiguration.fixture(baseURL: fixtureBase, namespace: "..", cacheDirectory: temp))

        // fixture 允许本机回环 HTTP 用于本地受控 fixture 服务。
        let loopback = AppConfiguration.fixture(
            baseURL: URL(string: "http://127.0.0.1:8787")!,
            namespace: "local-fixture",
            cacheDirectory: temp
        )
        XCTAssertEqual(loopback?.mode, .fixture)
        XCTAssertEqual(loopback?.origin.description, "http://127.0.0.1:8787")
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
            cacheRoot: cacheRoot
        )
        XCTAssertEqual(preview.mode, .preview)
        XCTAssertEqual(preview.baseURL.absoluteString, "https://staging.gitgit.test")
        XCTAssertTrue(preview.keychainNamespace.contains(".preview.qa-1"))

        // 覆盖成生产地址/非法命名空间 → fail-closed，绝不回到生产。
        let badBase = AppConfiguration.resolve(
            environment: ["GITGIT_MODE": "preview", "GITGIT_BASE_URL": productionBase.absoluteString],
            info: [:],
            cacheRoot: cacheRoot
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
            cacheRoot: cacheRoot
        )
        XCTAssertNotEqual(badNamespace.origin, Origin(url: productionBase))

        // 显式 production 模式固定走生产配置。
        let explicitProduction = AppConfiguration.resolve(
            environment: ["GITGIT_MODE": "production", "GITGIT_BASE_URL": "https://evil.example"],
            info: [:],
            cacheRoot: cacheRoot
        )
        XCTAssertEqual(explicitProduction.baseURL, productionBase)
        XCTAssertEqual(explicitProduction.keychainNamespace, AppConfiguration.productionKeychainNamespace)
    }

    // MARK: - Redirect policy

    func testRedirectPolicyRejectsCrossOriginAndAllowsSameOrigin() throws {
        let baseOrigin = try XCTUnwrap(Origin(url: fixtureBase))

        XCTAssertTrue(RedirectGuard.allowsRedirect(to: URL(string: "https://fixture.gitgit.test/feed.json"), baseOrigin: baseOrigin))
        XCTAssertFalse(RedirectGuard.allowsRedirect(to: URL(string: "https://gitgit.songsong.win/feed.json"), baseOrigin: baseOrigin))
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

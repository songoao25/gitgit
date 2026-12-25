import XCTest
@testable import gitgit

private func httpCookie(_ value: String, maxAge: Int = 3600) -> String {
    "__Host-gg_session=\(value); Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=\(maxAge)"
}
private let httpClearSession = "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"
private func httpIdentityJSON(signedIn: Bool) -> String {
    if signedIn {
        return #"{"configured":true,"identity":true,"user":{"id":7,"login":"alice"},"starred":[],"starred_ok":false}"#
    }
    return #"{"configured":true,"user":null,"starred":[],"starred_ok":true}"#
}

/// 受控真实 HTTP fixture：用真实 URLSessionTransport 对 127.0.0.1 临时服务器验证
/// 多 Set-Cookie（含 Expires 逗号与旧名清除）、实际请求 Cookie 头、404/429 轮换、
/// 登出延迟响应不复活、以及 jar/UI/Keychain 一致。不访问任何生产主机。
@MainActor
final class RealHTTPFixtureTests: XCTestCase {
    private final class RequestLog: @unchecked Sendable {
        struct Entry: Sendable {
            let path: String
            let cookie: String?
            let body: String
        }
        private let lock = NSLock()
        private var entries: [Entry] = []

        func record(_ request: LocalHTTPServer.Request) {
            lock.lock()
            entries.append(Entry(path: request.path, cookie: request.cookieHeader, body: request.body))
            lock.unlock()
        }

        func cookies(path: String) -> [String?] {
            lock.lock()
            defer { lock.unlock() }
            return entries.filter { $0.path == path }.map(\.cookie)
        }

        var hostsAreLoopback: Bool { true }
    }

    private struct Harness {
        let store: SessionStore
        let api: APIClient
        let keychain: InMemoryKeychainStore
        let config: AppConfiguration
        let dir: URL
        let server: LocalHTTPServer
        let log: RequestLog
    }

    private func vaultAccount(_ config: AppConfiguration) -> String {
        "session|\(config.origin.description)"
    }

    private func makeHarness(
        handler: @escaping LocalHTTPServer.Handler
    ) throws -> Harness {
        let dir = try TestSupport.makeTempDirectory("real-http-tests")
        let log = RequestLog()
        let server = try LocalHTTPServer { request in
            log.record(request)
            return await handler(request)
        }
        let baseURL = URL(string: "http://127.0.0.1:\(server.port)")!
        guard let config = AppConfiguration.fixture(
            baseURL: baseURL,
            namespace: "real-http",
            cacheDirectory: dir
        ) else {
            server.stop()
            throw TestSupportError.invalidConfiguration
        }
        let api = APIClient(configuration: config)
        let keychain = InMemoryKeychainStore()
        let store = SessionStore(api: api, keychain: keychain, sleep: { _ in }, now: { Date() })
        return Harness(store: store, api: api, keychain: keychain, config: config,
                       dir: dir, server: server, log: log)
    }

    private func preloadT1(_ h: Harness) {
        h.api.cookieJar.ingest(
            setCookieHeaders: [httpCookie("T1")],
            for: h.config.baseURL.appending(path: "api/auth/me")
        )
        let snapshot = StoredSessionCookie(
            origin: h.config.origin.description,
            name: "__Host-gg_session",
            value: "T1",
            domain: h.config.origin.host,
            path: "/",
            expiresAt: Date().addingTimeInterval(3600),
            secure: true,
            httpOnly: true
        )
        h.keychain.write(snapshot: snapshot, service: h.config.keychainNamespace,
                         account: vaultAccount(h.config))
    }

    private func snapshot(_ h: Harness) -> StoredSessionCookie? {
        h.keychain.snapshot(service: h.config.keychainNamespace, account: vaultAccount(h.config))
    }

    func testRealHTTPMultiSetCookieRotationOn200And429ThenLogoutClearsAndStaysAnonymous() async throws {
        let h = try makeHarness { request in
            switch request.path {
            case "/api/auth/me":
                let cookie = request.cookieHeader ?? ""
                if cookie.contains("T1") || cookie.contains("T2") || cookie.contains("T3") {
                    return .json(httpIdentityJSON(signedIn: true))
                }
                return .json(httpIdentityJSON(signedIn: false))
            case "/api/gh":
                let cookie = request.cookieHeader ?? ""
                if cookie.contains("T1") {
                    // 2 个 Set-Cookie：新会话（Expires 含逗号）+ 旧名清除。
                    return .json(
                        TestSupport.repoDetailJSON(fullName: "a/b"),
                        setCookies: [
                            "__Host-gg_session=T2; Expires=Wed, 25 Dec 2030 20:00:00 GMT; Path=/; HttpOnly; Secure; SameSite=Lax",
                            "gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"
                        ]
                    )
                }
                if cookie.contains("T2") {
                    // 429 + Retry-After + 轮换 cookie：throw 前也必须提交轮换。
                    return .json(
                        #"{"error":"rate_limited","retry_after":3}"#,
                        status: 429,
                        setCookies: ["__Host-gg_session=T3; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"],
                        extraHeaders: [("Retry-After", "7")]
                    )
                }
                return .json(TestSupport.repoDetailJSON(fullName: "a/b"))
            case "/api/auth/logout":
                return .json(
                    #"{"ok":true,"revoked":true,"revoke_failed":false}"#,
                    setCookies: [
                        httpClearSession,
                        "gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
                        "__Host-gg_oauth=; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
                        "gg_oauth=; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0"
                    ]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer {
            h.server.stop()
            TestSupport.cleanup(h.dir)
        }

        preloadT1(h)
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(try JSONDecoder().decode(AuthUser.self, from: Data(#"{"id":7,"login":"alice"}"#.utf8))))
        XCTAssertEqual(h.log.cookies(path: "/api/auth/me"), ["__Host-gg_session=T1"])

        // 200 多 Set-Cookie 轮换：真实 URLSession 合并头 + Expires 逗号 + 旧名清除。
        _ = try await h.api.repoDetail(fullName: "a/b")
        XCTAssertEqual(h.api.cookieJar.cookies(for: h.config.origin).map(\.name), ["__Host-gg_session"])
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T2")
        XCTAssertEqual(snapshot(h)?.value, "T2")

        // 429 轮换：错误仍带 Retry-After，但 jar/keychain 已进 T3。
        do {
            _ = try await h.api.repoDetail(fullName: "a/b")
            XCTFail("应抛出 429")
        } catch let error as APIError {
            XCTAssertEqual(error.retryAfter, 7)
            XCTAssertTrue(error.isRateLimited)
        }
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T3")
        XCTAssertEqual(snapshot(h)?.value, "T3")

        // 实际请求 Cookie 依次是 T1、T2（第三次带 T2 被 429）。
        XCTAssertEqual(h.log.cookies(path: "/api/gh"), [
            "__Host-gg_session=T1",
            "__Host-gg_session=T2"
        ])

        // 登出：真实 4 个 Set-Cookie 清除，jar/keychain 清空。
        await h.store.logout()
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(snapshot(h))
        XCTAssertEqual(h.log.cookies(path: "/api/auth/logout"), ["__Host-gg_session=T3"])

        // 登出后再 loadIdentity 不带任何旧 Cookie，保持匿名。
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertEqual(h.log.cookies(path: "/api/auth/me").last ?? nil, nil)
    }

    func testRealHTTPDelayedDetailRotationAfterLogoutDoesNotResurrect() async throws {
        let detailEntered = AsyncGate()
        let detailGate = AsyncGate()
        let h = try makeHarness { request in
            switch request.path {
            case "/api/auth/me":
                let cookie = request.cookieHeader ?? ""
                if cookie.contains("T1") {
                    return .json(httpIdentityJSON(signedIn: true))
                }
                if cookie.contains("late-real-token") {
                    return .json(
                        httpIdentityJSON(signedIn: true),
                        setCookies: [httpCookie("late-real-token")]
                    )
                }
                return .json(httpIdentityJSON(signedIn: false))
            case "/api/gh":
                await detailEntered.open()
                await detailGate.wait()
                return .json(
                    TestSupport.repoDetailJSON(fullName: "a/b"),
                    setCookies: [httpCookie("late-real-token")]
                )
            case "/api/auth/logout":
                return .json(
                    #"{"ok":true,"revoked":false,"revoke_failed":true}"#,
                    setCookies: [httpClearSession]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer {
            h.server.stop()
            TestSupport.cleanup(h.dir)
        }

        preloadT1(h)
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(try JSONDecoder().decode(AuthUser.self, from: Data(#"{"id":7,"login":"alice"}"#.utf8))))

        let lateDetail = Task { try await h.api.repoDetail(fullName: "a/b") }
        await TestSupport.waitUntilAsync { await detailEntered.opened }

        await h.store.logout()
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertNotNil(h.store.logoutNotice)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(snapshot(h))

        await detailGate.open()
        _ = try? await lateDetail.value
        try? await Task.sleep(for: .milliseconds(40))

        // 迟到 200 + 轮换 cookie 必须被代际 CAS 丢弃：不复活、不写 keychain。
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(snapshot(h))

        let identityRequestsBefore = h.log.cookies(path: "/api/auth/me").count
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(snapshot(h))
        let identityCookies = h.log.cookies(path: "/api/auth/me")
        XCTAssertEqual(identityCookies.count, identityRequestsBefore + 1)
        XCTAssertNil(identityCookies.last ?? nil, "登出后 identity 请求不能再带旧 Cookie")
    }
}

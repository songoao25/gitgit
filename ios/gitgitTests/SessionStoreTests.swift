import XCTest
import CryptoKit
@testable import gitgit

private func sha256Hex(_ value: String) -> String {
    SHA256.hash(data: Data(value.utf8)).map { String(format: "%02x", $0) }.joined()
}

private struct SessionHarness {
    let store: SessionStore
    let api: APIClient
    let transport: MockTransport
    let keychain: InMemoryKeychainStore
    let markerFiles: InMemoryMarkerFileStore?
    let sleeper: ManualSleeper
    let clock: TestClock
    let config: AppConfiguration
    let dir: URL
}

private func authUser(_ id: Int, _ login: String) -> AuthUser {
    let data = Data("{\"id\":\(id),\"login\":\"\(login)\"}".utf8)
    return try! JSONDecoder().decode(AuthUser.self, from: data)
}

@MainActor
final class SessionStoreTests: XCTestCase {
    private static let offlineMessage = "网络不可用，请检查网络后重试。"

    private func makeHarness(
        keychain: InMemoryKeychainStore = InMemoryKeychainStore(),
        cacheRoot: URL? = nil,
        markerFiles: InMemoryMarkerFileStore? = nil,
        handler: @escaping MockTransport.Handler
    ) throws -> SessionHarness {
        let transport = MockTransport(handler: handler)
        let (api, config, dir) = try TestSupport.makeAPI(transport: transport, cacheRoot: cacheRoot)
        let sleeper = ManualSleeper()
        let clock = TestClock(Date())
        let store = SessionStore(
            api: api,
            keychain: keychain,
            markerFiles: markerFiles ?? FileManagerSessionMarkerFileStore(),
            sleep: sleeper.closure,
            now: clock.dateProvider
        )
        return SessionHarness(
            store: store,
            api: api,
            transport: transport,
            keychain: keychain,
            markerFiles: markerFiles,
            sleeper: sleeper,
            clock: clock,
            config: config,
            dir: dir
        )
    }

    private func vaultAccount(_ config: AppConfiguration) -> String {
        "session|\(config.origin.description)"
    }

    private func keychainSnapshot(_ h: SessionHarness) -> StoredSessionCookie? {
        h.keychain.snapshot(service: h.config.keychainNamespace, account: vaultAccount(h.config))
    }

    private func keychainSnapshot(
        _ config: AppConfiguration,
        _ keychain: InMemoryKeychainStore
    ) -> StoredSessionCookie? {
        keychain.snapshot(service: config.keychainNamespace, account: vaultAccount(config))
    }

    private func invalidationMarkerURL(_ config: AppConfiguration) -> URL {
        config.cacheDirectory.appending(path: "session-invalidated.marker")
    }

    /// 模拟冷启动：同一配置/Keychain/传输层，全新 APIClient 与 SessionStore。
    private func restartedStore(
        _ h: SessionHarness,
        keychain: InMemoryKeychainStore? = nil
    ) -> (store: SessionStore, api: APIClient) {
        let api = APIClient(configuration: h.config, transport: h.transport)
        let store = SessionStore(
            api: api,
            keychain: keychain ?? h.keychain,
            markerFiles: h.markerFiles ?? FileManagerSessionMarkerFileStore(),
            sleep: { _ in },
            now: h.clock.dateProvider
        )
        return (store, api)
    }

    private func preloadCredential(_ h: SessionHarness, value: String = "preloaded-token") {
        let setCookie = "__Host-gg_session=\(value); Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"
        let response = HTTPURLResponse(
            url: TestSupport.fixtureBaseURL,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: ["Set-Cookie": setCookie]
        )!
        h.api.cookieJar.ingest(response: response)
        let snapshot = StoredSessionCookie(
            origin: h.config.origin.description,
            name: "__Host-gg_session",
            value: value,
            domain: h.config.origin.host,
            path: "/",
            expiresAt: Date().addingTimeInterval(3600),
            secure: true,
            httpOnly: true
        )
        h.keychain.write(snapshot: snapshot, service: h.config.keychainNamespace, account: vaultAccount(h.config))
    }

    private func assertNoCredentials(_ h: SessionHarness, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty, "jar 应为空", file: file, line: line)
        XCTAssertNil(keychainSnapshot(h), "keychain 不应有会话快照", file: file, line: line)
    }

    private func assertOnlyFixtureRequests(_ h: SessionHarness, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertEqual(h.transport.productionRequestCount, 0, file: file, line: line)
        XCTAssertTrue(h.transport.hosts.isSubset(of: [TestSupport.fixtureHost]), file: file, line: line)
    }

    private func requestCount(_ h: SessionHarness, path: String, method: String = "GET") -> Int {
        h.transport.requests.filter { $0.path == path && $0.method == method }.count
    }

    // MARK: - Delayed identity vs logout / new login

    func testDelayedIdentityAfterLogoutCannotRestoreSession() async throws {
        let identityCalls = CallCounter()
        let lateGate = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                let call = await identityCalls.next()
                if call == 1 {
                    return .json(
                        TestSupport.identityJSON(user: (7, "alice")),
                        headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                    )
                }
                await lateGate.wait()
                return .json(
                    TestSupport.identityJSON(user: (7, "alice")),
                    headers: ["Set-Cookie": "__Host-gg_session=late-token; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"]
                )
            case ("POST", "/api/auth/logout"):
                return .json(
                    #"{"ok":true,"revoked":true,"revoke_failed":false}"#,
                    headers: ["Set-Cookie": "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertNotNil(keychainSnapshot(h))
        XCTAssertFalse(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)

        // 第二轮 identity 卡在网络上；此时登出先完成。
        let oldIdentity = Task { await h.store.loadIdentity() }
        await TestSupport.waitUntilAsync { await identityCalls.value == 2 }
        await h.store.logout()
        XCTAssertEqual(h.store.phase, .anonymous)
        assertNoCredentials(h)

        await lateGate.open()
        await oldIdentity.value
        try? await Task.sleep(for: .milliseconds(30))

        XCTAssertEqual(h.store.phase, .anonymous, "登出后旧 identity 响应不能恢复已登录")
        assertNoCredentials(h, file: #filePath, line: #line)
        XCTAssertEqual(h.transport.productionRequestCount, 0)
    }

    func testDelayedAnonymousIdentityAfterNewLoginDoesNotDemoteSignedIn() async throws {
        let identityCalls = CallCounter()
        let lateGate = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                let call = await identityCalls.next()
                if call == 2 {
                    await lateGate.wait()
                    return .json(TestSupport.identityJSON(user: nil))
                }
                if call == 3 {
                    return .json(
                        TestSupport.identityJSON(user: (7, "alice")),
                        headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                    )
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON())
                }
                return .json(
                    #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                    headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .anonymous)

        let oldIdentity = Task { await h.store.loadIdentity() }
        await TestSupport.waitUntilAsync { await identityCalls.value == 2 }

        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntil { h.store.phase == .signedIn(authUser(7, "alice")) }

        await lateGate.open()
        await oldIdentity.value
        try? await Task.sleep(for: .milliseconds(30))

        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")), "迟到的匿名 identity 不能把新登录降级")
        XCTAssertNotNil(h.api.cookieJar.sessionCookie(for: h.config.origin))
        XCTAssertNotNil(keychainSnapshot(h))
        assertOnlyFixtureRequests(h)
    }

    // MARK: - Device start cancel / restart

    func testLateDeviceStartSuccessCannotOverrideRestartedFlow() async throws {
        let startCalls = CallCounter()
        let firstStartGate = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    let call = await startCalls.next()
                    if call == 1 {
                        await firstStartGate.wait()
                        return .json(TestSupport.deviceStartJSON(deviceCode: "device-AAAA-000001"))
                    }
                    return .json(TestSupport.deviceStartJSON(deviceCode: "device-BBBB-000002"))
                }
                return .json(#"{"pending":true}"#)
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer {
            h.store.cancelDeviceLogin()
            TestSupport.cleanup(h.dir)
        }

        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .anonymous)

        let firstStart = Task { await h.store.startDeviceLogin() }
        await TestSupport.waitUntilAsync { await startCalls.value == 1 }

        h.store.cancelDeviceLogin()
        XCTAssertEqual(h.store.deviceState, .idle)
        XCTAssertNil(h.store.device)

        await h.store.startDeviceLogin()
        XCTAssertEqual(h.store.deviceState, .waiting)
        XCTAssertEqual(h.store.device?.deviceCode, "device-BBBB-000002")

        await firstStartGate.open()
        await firstStart.value
        try? await Task.sleep(for: .milliseconds(30))

        XCTAssertEqual(h.store.deviceState, .waiting)
        XCTAssertEqual(h.store.device?.deviceCode, "device-BBBB-000002", "旧 start 响应不能覆盖重新发起的流程")
        assertOnlyFixtureRequests(h)
    }

    func testLateDeviceStartErrorCannotOverrideRestartedFlow() async throws {
        let startCalls = CallCounter()
        let firstStartGate = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    let call = await startCalls.next()
                    if call == 1 {
                        await firstStartGate.wait()
                        return .offline()
                    }
                    return .json(TestSupport.deviceStartJSON(deviceCode: "device-BBBB-000002"))
                }
                return .json(#"{"pending":true}"#)
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer {
            h.store.cancelDeviceLogin()
            TestSupport.cleanup(h.dir)
        }

        await h.store.loadIdentity()
        let firstStart = Task { await h.store.startDeviceLogin() }
        await TestSupport.waitUntilAsync { await startCalls.value == 1 }
        h.store.cancelDeviceLogin()

        await h.store.startDeviceLogin()
        XCTAssertEqual(h.store.deviceState, .waiting)

        await firstStartGate.open()
        await firstStart.value
        try? await Task.sleep(for: .milliseconds(30))

        XCTAssertEqual(h.store.deviceState, .waiting, "旧 start 异常不能把新流程置为 failed")
        XCTAssertEqual(h.store.device?.deviceCode, "device-BBBB-000002")
    }

    // MARK: - Delayed poll after cancel/restart

    func testDelayedPollAfterCancelCannotLoginOrKeepSetCookie() async throws {
        let pollGate = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON())
                }
                await pollGate.wait()
                return .json(
                    #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                    headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer {
            h.store.cancelDeviceLogin()
            TestSupport.cleanup(h.dir)
        }

        await h.store.loadIdentity()
        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntilAsync { h.transport.requests.contains { $0.path == "/api/auth/device" && $0.method == "POST" && $0.bodyJSON["action"] as? String == "poll" } }

        h.store.cancelDeviceLogin()
        XCTAssertEqual(h.store.deviceState, .idle)

        await pollGate.open()
        try? await Task.sleep(for: .milliseconds(50))

        XCTAssertEqual(h.store.phase, .anonymous, "取消后迟到的 poll 成功不能登录")
        XCTAssertEqual(h.store.deviceState, .idle)
        assertNoCredentials(h, file: #filePath, line: #line)
        XCTAssertEqual(requestCount(h, path: "/api/auth/me"), 1, "不应发起确认 identity")
    }

    func testOldPollResponseAfterRestartDoesNotOverrideNewFlow() async throws {
        let startCalls = CallCounter()
        let oldPollGate = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    let call = await startCalls.next()
                    let code = call == 1 ? "device-AAAA-000001" : "device-BBBB-000002"
                    return .json(TestSupport.deviceStartJSON(deviceCode: code))
                }
                if request.bodyJSON["device_code"] as? String == "device-AAAA-000001" {
                    await oldPollGate.wait()
                    return .json(
                        #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                        headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                    )
                }
                return .json(#"{"pending":true}"#)
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer {
            h.store.cancelDeviceLogin()
            TestSupport.cleanup(h.dir)
        }

        await h.store.loadIdentity()
        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntilAsync { h.transport.requests.contains { $0.bodyJSON["action"] as? String == "poll" } }

        h.store.cancelDeviceLogin()
        await h.store.startDeviceLogin()
        XCTAssertEqual(h.store.device?.deviceCode, "device-BBBB-000002")
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 2 }

        await oldPollGate.open()
        try? await Task.sleep(for: .milliseconds(50))

        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertEqual(h.store.deviceState, .waiting)
        XCTAssertEqual(h.store.device?.deviceCode, "device-BBBB-000002", "旧 poll 响应不能覆盖新流程")
        assertNoCredentials(h, file: #filePath, line: #line)
        XCTAssertEqual(requestCount(h, path: "/api/auth/me"), 1)
    }

    // MARK: - Confirm before commit

    func testDeviceLoginCommitsAndPersistsOnlyAfterIdentityConfirmation() async throws {
        let identityCalls = CallCounter()
        let confirmGate = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                let call = await identityCalls.next()
                if call == 1 { return .json(TestSupport.identityJSON(user: nil)) }
                await confirmGate.wait()
                return .json(
                    TestSupport.identityJSON(user: (7, "alice")),
                    headers: ["Set-Cookie": "__Host-gg_session=confirmed-token; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"]
                )
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON())
                }
                return .json(
                    #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                    headers: ["Set-Cookie": "__Host-gg_session=poll-token; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .anonymous)

        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntilAsync { await identityCalls.value == 2 }

        // 确认请求还挂着：不能显示已登录，也不能写 keychain。
        XCTAssertEqual(h.store.phase, .anonymous, "身份确认前不能显示已登录")
        XCTAssertEqual(h.store.deviceState, .confirming)
        XCTAssertNil(keychainSnapshot(h), "身份确认前不能持久保存")
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty,
                      "poll 拿到的 provisional cookie 在确认前不能进入普通请求 jar")

        await confirmGate.open()
        await TestSupport.waitUntil { h.store.phase == .signedIn(authUser(7, "alice")) }
        try? await Task.sleep(for: .milliseconds(20))

        XCTAssertEqual(h.store.deviceState, .idle)
        XCTAssertEqual(h.store.device, nil)
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "confirmed-token")
        XCTAssertEqual(keychainSnapshot(h)?.value, "confirmed-token")
        assertOnlyFixtureRequests(h)
    }

    func testConfirmationAnonymousClearsCredentialsAndDoesNotSignIn() async throws {
        let identityCalls = CallCounter()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                let call = await identityCalls.next()
                if call == 1 { return .json(TestSupport.identityJSON(user: nil)) }
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON())
                }
                return .json(
                    #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                    headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntil { if case .failed = h.store.deviceState { return true }; return false }

        XCTAssertEqual(h.store.phase, .anonymous, "确认匿名时不能假装已登录")
        assertNoCredentials(h, file: #filePath, line: #line)
        guard case .failed(let message) = h.store.deviceState else {
            return XCTFail("应提示会话未保存")
        }
        XCTAssertTrue(message.contains("会话没有保存成功"))
        XCTAssertEqual(h.store.device, nil)
    }

    func testConfirmationTransientFailureDoesNotSignInOrPersist() async throws {
        let identityCalls = CallCounter()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                let call = await identityCalls.next()
                if call == 1 { return .json(TestSupport.identityJSON(user: nil)) }
                return .offline()
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON())
                }
                return .json(
                    #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                    headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntil { if case .failed = h.store.deviceState { return true }; return false }

        XCTAssertEqual(h.store.phase, .anonymous, "确认临时失败不能冒充已登录")
        XCTAssertNil(keychainSnapshot(h), "未确认有效时不能持久保存")
        guard case .failed(let message) = h.store.deviceState else {
            return XCTFail("应提示可重试")
        }
        XCTAssertTrue(message.contains("暂未确认"))
    }

    // MARK: - Logout during confirm

    func testLogoutDuringPendingConfirmationCancelsLoginAndClearsCredentials() async throws {
        let identityCalls = CallCounter()
        let confirmGate = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                let call = await identityCalls.next()
                if call == 1 { return .json(TestSupport.identityJSON(user: nil)) }
                await confirmGate.wait()
                return .json(
                    TestSupport.identityJSON(user: (7, "alice")),
                    headers: ["Set-Cookie": "__Host-gg_session=late-confirm-token; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"]
                )
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON())
                }
                return .json(
                    #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                    headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer {
            h.store.cancelDeviceLogin()
            TestSupport.cleanup(h.dir)
        }

        await h.store.loadIdentity()
        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntilAsync { await identityCalls.value == 2 }

        await h.store.logout()
        XCTAssertEqual(h.store.deviceState, .idle)

        await confirmGate.open()
        try? await Task.sleep(for: .milliseconds(50))

        XCTAssertEqual(h.store.phase, .anonymous, "确认中登出后迟到确认不能恢复身份")
        assertNoCredentials(h, file: #filePath, line: #line)
    }

    // MARK: - Temporary failure does not masquerade as anonymous

    func testInitialIdentityTransientFailureKeepsUnknownAndCredentials() async throws {
        let h = try makeHarness { _ in .offline() }
        defer { TestSupport.cleanup(h.dir) }
        preloadCredential(h, value: "existing-token")

        await h.store.loadIdentity()

        XCTAssertEqual(h.store.phase, .unknown, "临时网络失败不能冒充匿名")
        XCTAssertNotNil(h.store.identityError)
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "existing-token")
        XCTAssertEqual(keychainSnapshot(h)?.value, "existing-token")
    }

    func testSignedInIdentityTransientFailureKeepsSessionAndCredentials() async throws {
        let calls = CallCounter()
        let h = try makeHarness { request in
            if request.path == "/api/auth/me" {
                let call = await calls.next()
                if call == 1 {
                    return .json(
                        TestSupport.identityJSON(user: (7, "alice")),
                        headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                    )
                }
                return .offline()
            }
            return .json(#"{"error":"bad path"}"#, status: 404)
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertNotNil(keychainSnapshot(h))

        await h.store.loadIdentity()

        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")), "已登录时临时失败不能降级为匿名")
        XCTAssertNotNil(h.api.cookieJar.sessionCookie(for: h.config.origin))
        XCTAssertNotNil(keychainSnapshot(h))
    }

    // MARK: - Authoritative anonymous / logout

    func testAuthoritativeAnonymousIdentityClearsOldCredentials() async throws {
        let h = try makeHarness { _ in
            .json(TestSupport.identityJSON(user: nil))
        }
        defer { TestSupport.cleanup(h.dir) }
        preloadCredential(h, value: "stale-token")

        await h.store.loadIdentity()

        XCTAssertEqual(h.store.phase, .anonymous)
        assertNoCredentials(h, file: #filePath, line: #line)
        assertOnlyFixtureRequests(h)
    }

    func testLogoutFailurePreservesSessionThenRetrySucceeds() async throws {
        let identityCalls = CallCounter()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                _ = await identityCalls.next()
                return .json(
                    TestSupport.identityJSON(user: (7, "alice")),
                    headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                )
            case ("POST", "/api/auth/logout"):
                return .offline()
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertNotNil(keychainSnapshot(h))

        await h.store.logout()

        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")), "登出临时失败不能冒充匿名")
        XCTAssertEqual(h.store.logoutError, Self.offlineMessage)
        XCTAssertFalse(h.store.logoutInFlight)
        XCTAssertNotNil(h.api.cookieJar.sessionCookie(for: h.config.origin))
        XCTAssertNotNil(keychainSnapshot(h))

        // 重试登出成功（含 revoke_failed 提示）。
        h.transport.setHandler { request in
            if request.method == "POST", request.path == "/api/auth/logout" {
                return .json(
                    #"{"ok":true,"revoked":false,"revoke_failed":true}"#,
                    headers: ["Set-Cookie": "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]
                )
            }
            return .json(#"{"error":"bad path"}"#, status: 404)
        }
        await h.store.logout()

        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertNil(h.store.logoutError)
        XCTAssertNotNil(h.store.logoutNotice)
        assertNoCredentials(h, file: #filePath, line: #line)
        XCTAssertEqual(h.transport.productionRequestCount, 0)
    }

    func testCancellingDuringPendingConfirmationClearsCookie() async throws {
        let identityCalls = CallCounter()
        let confirmGate = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                let call = await identityCalls.next()
                if call == 1 { return .json(TestSupport.identityJSON(user: nil)) }
                await confirmGate.wait()
                return .json(
                    TestSupport.identityJSON(user: (7, "alice")),
                    headers: ["Set-Cookie": "__Host-gg_session=late-confirm-token; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"]
                )
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON())
                }
                return .json(
                    #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                    headers: ["Set-Cookie": TestSupport.sessionSetCookie]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntilAsync { await identityCalls.value == 2 }

        h.store.cancelDeviceLogin()
        await confirmGate.open()
        try? await Task.sleep(for: .milliseconds(50))

        XCTAssertEqual(h.store.phase, .anonymous)
        assertNoCredentials(h, file: #filePath, line: #line)
    }

    // MARK: - Keychain I/O failure injection (read / write / delete)

    func testLogoutRevokeFailedDeleteFailureBlocksColdStartRestoreAndRetriesCleanup() async throws {
        let token = "revoke-failed-token"
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains(token) == true {
                    return .json(TestSupport.identityJSON(user: (7, "alice")))
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/logout"):
                return .json(
                    #"{"ok":true,"revoked":false,"revoke_failed":true}"#,
                    headers: ["Set-Cookie": "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        preloadCredential(h, value: token)
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))

        h.keychain.setFailures(delete: true)
        await h.store.logout()

        // 服务端已确认登出（revoke_failed），但本机删除失败：旧快照被失效标记覆盖，
        // jar 已清、冷启动不还原；物理删除未确认必须露出可重试失败态而不是静默成功。
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.store.localCredentialCleanupPending)
        XCTAssertNotNil(h.store.logoutError)
        XCTAssertNotNil(h.store.logoutNotice, "revoke_failed 提示仍应保留")
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(keychainSnapshot(h))
        XCTAssertTrue(h.keychain.hasInvalidationMarker(
            service: h.config.keychainNamespace,
            account: vaultAccount(h.config)
        ))
        XCTAssertEqual(h.transport.requests.last(where: { $0.path == "/api/auth/logout" })?.cookieHeader,
                       "__Host-gg_session=\(token)")

        // 冷启动：删除仍失败、失效标记仍在 → 不还原旧凭证，identity 不带任何 Cookie。
        let afterLogoutIndex = h.transport.requests.count
        let second = restartedStore(h)
        await second.store.loadIdentity()
        let coldRequests = Array(h.transport.requests.dropFirst(afterLogoutIndex))
        XCTAssertFalse(coldRequests.contains { ($0.cookieHeader ?? "").contains(token) },
                       "失败清除后的冷启动不得发送旧凭证")
        XCTAssertTrue(coldRequests.filter { $0.path == "/api/auth/me" }.allSatisfy { ($0.cookieHeader ?? "").isEmpty })
        XCTAssertEqual(second.store.phase, .anonymous)
        XCTAssertTrue(second.store.localCredentialCleanupPending)
        XCTAssertTrue(h.keychain.hasInvalidationMarker(
            service: h.config.keychainNamespace,
            account: vaultAccount(h.config)
        ))

        // 删除恢复后显式重试清理：失败态与失效标记清除。
        h.keychain.clearFailures()
        second.store.retryLocalCredentialCleanup()
        XCTAssertFalse(second.store.localCredentialCleanupPending)
        XCTAssertNil(second.store.logoutError)
        XCTAssertFalse(h.keychain.hasInvalidationMarker(
            service: h.config.keychainNamespace,
            account: vaultAccount(h.config)
        ))
        XCTAssertTrue(h.keychain.isEmpty)
        XCTAssertTrue(second.api.cookieJar.cookies(for: h.config.origin).isEmpty)

        // 再次冷启动：没有任何旧凭证可还原或发送。
        let beforeThird = h.transport.requests.count
        let third = restartedStore(h)
        await third.store.loadIdentity()
        let thirdMe = h.transport.requests.dropFirst(beforeThird).filter { $0.path == "/api/auth/me" }
        XCTAssertFalse(thirdMe.contains { ($0.cookieHeader ?? "").contains(token) })
        XCTAssertEqual(third.store.phase, .anonymous)
    }

    func testLogoutKeychainDeleteAndWriteFailureFallsBackToFileInvalidationAndBlocksRestore() async throws {
        let token = "keep-session-token"
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains(token) == true {
                    return .json(TestSupport.identityJSON(user: (7, "alice")))
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/logout"):
                return .json(
                    #"{"ok":true,"revoked":true,"revoke_failed":false}"#,
                    headers: ["Set-Cookie": "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        preloadCredential(h, value: token)
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))

        h.keychain.setFailures(write: true, delete: true)
        await h.store.logout()

        // Keychain 删除与同账号标记都失败：退回文件失效标记（只存摘要），jar 清空、
        // 物理残留仍待重试，但冷启动已受保护；不冒充完全清理成功。
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.store.localCredentialCleanupPending)
        XCTAssertNotNil(h.store.logoutError)
        XCTAssertNil(h.store.logoutNotice)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertEqual(keychainSnapshot(h)?.value, token, "Keychain 删除失败，旧快照物理残留")
        XCTAssertFalse(h.keychain.hasInvalidationMarker(
            service: h.config.keychainNamespace,
            account: vaultAccount(h.config)
        ))
        let markerURL = invalidationMarkerURL(h.config)
        XCTAssertTrue(FileManager.default.fileExists(atPath: markerURL.path), "应写入文件级失效标记兜底")
        let markerData = try Data(contentsOf: markerURL)
        XCTAssertFalse(String(decoding: markerData, as: UTF8.self).contains(token),
                       "文件失效标记不得包含明文 token")

        // 冷启动：文件标记阻断旧快照还原，/me 不带旧 Cookie，仍可重试清理。
        let beforeCold = h.transport.requests.count
        let second = restartedStore(h)
        await second.store.loadIdentity()
        XCTAssertFalse(h.transport.requests.dropFirst(beforeCold).contains { ($0.cookieHeader ?? "").contains(token) })
        XCTAssertEqual(second.store.phase, .anonymous)
        XCTAssertTrue(second.store.localCredentialCleanupPending)
        XCTAssertNil(second.api.cookieJar.sessionCookie(for: h.config.origin))

        h.keychain.clearFailures()
        second.store.retryLocalCredentialCleanup()
        XCTAssertFalse(second.store.localCredentialCleanupPending)
        XCTAssertNil(second.store.logoutError)
        XCTAssertNil(keychainSnapshot(h.config, h.keychain))
        XCTAssertFalse(FileManager.default.fileExists(atPath: markerURL.path))

        let beforeThird = h.transport.requests.count
        let third = restartedStore(h)
        await third.store.loadIdentity()
        XCTAssertEqual(third.store.phase, .anonymous)
        XCTAssertFalse(h.transport.requests.dropFirst(beforeThird).contains { ($0.cookieHeader ?? "").contains(token) })
    }

    func testLogoutAllCleanupPathsFailurePreservesSessionConsistently() async throws {
        let token = "all-cleanup-fail-token"
        let base = try TestSupport.makeTempDirectory("blocked-cache-root")
        defer { TestSupport.cleanup(base) }
        // 让 cacheDirectory 指向一个普通文件，使其下无法创建持久失效标记文件，
        // 从而覆盖「Keychain 删除/写标记 + 文件兜底全部失败」的最坏路径。
        let blocker = base.appending(path: "not-a-directory")
        try Data("block".utf8).write(to: blocker)
        let h = try makeHarness(cacheRoot: blocker) { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains(token) == true {
                    return .json(TestSupport.identityJSON(user: (7, "alice")))
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/logout"):
                return .json(
                    #"{"ok":true,"revoked":true,"revoke_failed":false}"#,
                    headers: ["Set-Cookie": "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }

        preloadCredential(h, value: token)
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))

        h.keychain.setFailures(write: true, delete: true)
        await h.store.logout()

        // 所有失效/清除路径都失败：不得冒充已退出；保留登录态、jar 与 Keychain 旧快照一致。
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertNotNil(h.store.logoutError)
        XCTAssertNil(h.store.logoutNotice)
        XCTAssertFalse(h.store.localCredentialCleanupPending)
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, token)
        XCTAssertEqual(keychainSnapshot(h)?.value, token)
        XCTAssertFalse(FileManager.default.fileExists(
            atPath: invalidationMarkerURL(h.config).path
        ))

        // 重启后仍还原同一旧会话（与 UI 一致）；故障恢复后重试登出成功。
        let second = restartedStore(h)
        await second.store.loadIdentity()
        XCTAssertEqual(second.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertEqual(second.api.cookieJar.sessionCookie(for: h.config.origin)?.value, token)
        XCTAssertEqual(keychainSnapshot(h.config, h.keychain)?.value, token)

        h.keychain.clearFailures()
        await second.store.logout()
        XCTAssertEqual(second.store.phase, .anonymous)
        XCTAssertNil(second.store.logoutError)
        XCTAssertTrue(second.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(keychainSnapshot(h.config, h.keychain))
    }

    func testNewUserConfirmWriteFailureDoesNotSignInAndRetrySucceeds() async throws {
        let pollToken = "provisional-bob-token"
        let confirmedToken = "confirmed-bob-token"
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains(pollToken) == true {
                    return .json(
                        TestSupport.identityJSON(user: (8, "bob")),
                        headers: ["Set-Cookie": "__Host-gg_session=\(confirmedToken); Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"]
                    )
                }
                if request.cookieHeader?.contains(confirmedToken) == true {
                    return .json(TestSupport.identityJSON(user: (8, "bob")))
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON(deviceCode: "device-bob-000001"))
                }
                return .json(
                    #"{"ok":true,"user":{"id":8,"login":"bob"}}"#,
                    headers: ["Set-Cookie": "__Host-gg_session=\(pollToken); Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .anonymous)

        // 新用户设备码确认时 Keychain 写入失败：绝不显示已登录，新会话回滚出主 jar。
        h.keychain.setFailures(write: true)
        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntil { if case .failed = h.store.deviceState { return true }; return false }

        XCTAssertEqual(h.store.phase, .anonymous, "持久化未确认不能显示已登录")
        XCTAssertTrue(h.store.canRetryDeviceConfirmation)
        XCTAssertNil(keychainSnapshot(h))
        XCTAssertTrue(h.keychain.isEmpty)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty,
                      "确认写盘失败后新会话不能留在主 jar")
        guard case .failed(let message) = h.store.deviceState else {
            return XCTFail("应提示本机凭证保存未确认")
        }
        XCTAssertTrue(message.contains("保存未确认"), "失败态应为可重试的持久化失败提示: \(message)")
        XCTAssertEqual(h.transport.requests.last(where: { $0.path == "/api/auth/me" })?.cookieHeader,
                       "__Host-gg_session=\(pollToken)",
                       "确认请求实际使用隔离 provisional 凭证，不提前复用主 jar")

        // 故障恢复后显式重试确认：同一 provisional 成功提交并落盘，UI/请求/持久化一致。
        h.keychain.clearFailures()
        await h.store.retryDeviceConfirmation()
        await TestSupport.waitUntil { h.store.phase == .signedIn(authUser(8, "bob")) }
        XCTAssertEqual(h.store.phase, .signedIn(authUser(8, "bob")))
        XCTAssertEqual(h.store.deviceState, .idle)
        XCTAssertFalse(h.store.canRetryDeviceConfirmation)
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, confirmedToken)
        XCTAssertEqual(keychainSnapshot(h)?.value, confirmedToken)
        XCTAssertFalse(h.keychain.hasInvalidationMarker(
            service: h.config.keychainNamespace,
            account: vaultAccount(h.config)
        ))

        // 重启后还原的仍是同一新用户凭证。
        let second = restartedStore(h)
        await second.store.loadIdentity()
        XCTAssertEqual(second.store.phase, .signedIn(authUser(8, "bob")))
        XCTAssertEqual(second.api.cookieJar.sessionCookie(for: h.config.origin)?.value, confirmedToken)
    }

    func testOrdinaryRotationWriteFailureRollsBackJarAndReportsPersistenceError() async throws {
        let token1 = "rotation-old-token"
        let token2 = "rotation-new-token"
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains(token1) == true || request.cookieHeader?.contains(token2) == true {
                    return .json(TestSupport.identityJSON(user: (7, "alice")))
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("GET", "/api/gh"):
                return .json(
                    TestSupport.repoDetailJSON(fullName: "a/b"),
                    headers: ["Set-Cookie": "__Host-gg_session=\(token2); Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        preloadCredential(h, value: token1)
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))

        h.keychain.setFailures(write: true)
        do {
            _ = try await h.api.repoDetail(fullName: "a/b")
            XCTFail("Keychain 写入失败时普通轮换不得冒充持久化成功")
        } catch let error as APIError {
            XCTAssertEqual(error, .sessionPersistence)
        } catch {
            XCTFail("应抛出 APIError.sessionPersistence，实际 \(error)")
        }

        // 持久化失败必须回滚 jar：请求凭证、UI 与 Keychain 仍一致为旧 T1。
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, token1)
        XCTAssertEqual(keychainSnapshot(h)?.value, token1)
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertEqual(h.transport.requests.last(where: { $0.path == "/api/gh" })?.cookieHeader,
                       "__Host-gg_session=\(token1)")

        // 冷启动仍是旧 T1，不出现 jar 新/Keychain 旧的撕裂。
        let second = restartedStore(h)
        await second.store.loadIdentity()
        XCTAssertEqual(second.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertEqual(second.api.cookieJar.sessionCookie(for: h.config.origin)?.value, token1)
        XCTAssertEqual(second.api.cookieJar.sessionCookie(for: h.config.origin)?.value,
                       keychainSnapshot(h.config, h.keychain)?.value)

        // 故障恢复后下一次轮换可正常持久化新值。
        h.keychain.clearFailures()
        _ = try await second.api.repoDetail(fullName: "a/b")
        XCTAssertEqual(second.api.cookieJar.sessionCookie(for: h.config.origin)?.value, token2)
        XCTAssertEqual(keychainSnapshot(h.config, h.keychain)?.value, token2)
    }

    func testOrdinaryRotationReadFailureStillPersistsNewSessionConsistently() async throws {
        let token1 = "rotation-read-old"
        let token2 = "rotation-read-new"
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains(token1) == true || request.cookieHeader?.contains(token2) == true {
                    return .json(TestSupport.identityJSON(user: (7, "alice")))
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("GET", "/api/gh"):
                return .json(
                    TestSupport.repoDetailJSON(fullName: "a/b"),
                    headers: ["Set-Cookie": "__Host-gg_session=\(token2); Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        preloadCredential(h, value: token1)
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))

        // 读取旧快照失败时仍尝试写入新快照；写入成功即确认持久化，jar/Keychain 同步 T2。
        h.keychain.setFailures(read: true)
        _ = try await h.api.repoDetail(fullName: "a/b")
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, token2)
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        h.keychain.clearFailures()
        XCTAssertEqual(keychainSnapshot(h)?.value, token2)
        h.transport.setHandler { request in
            if request.method == "GET", request.path == "/api/auth/me" {
                return .json(TestSupport.identityJSON(user: (7, "alice")))
            }
            return .json(#"{"error":"bad path"}"#, status: 404)
        }
        await h.store.loadIdentity()
        XCTAssertEqual(h.transport.requests.last?.cookieHeader, "__Host-gg_session=\(token2)")
        XCTAssertEqual(keychainSnapshot(h)?.value, token2)
    }

    func testIdentityRenewalWriteFailureKeepsOldPersistedSessionWithWarning() async throws {
        let token1 = "renew-old-token"
        let token2 = "renew-new-token"
        let calls = CallCounter()
        let h = try makeHarness { request in
            guard request.method == "GET", request.path == "/api/auth/me" else {
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
            let cookie = request.cookieHeader ?? ""
            if cookie.contains(token1) {
                let call = await calls.next()
                if call == 2 {
                    return .json(
                        TestSupport.identityJSON(user: (7, "alice")),
                        headers: ["Set-Cookie": "__Host-gg_session=\(token2); Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"]
                    )
                }
                return .json(TestSupport.identityJSON(user: (7, "alice")))
            }
            if cookie.contains(token2) {
                _ = await calls.next()
                return .json(TestSupport.identityJSON(user: (7, "alice")))
            }
            return .json(TestSupport.identityJSON(user: nil))
        }
        defer { TestSupport.cleanup(h.dir) }

        preloadCredential(h, value: token1)
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))

        h.keychain.setFailures(write: true)
        await h.store.loadIdentity()
        // 续期写入失败：回滚到旧 T1，且旧 T1 仍与 Keychain 一致 → 可保持已登录但必须给出 warning。
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertNotNil(h.store.sessionPersistenceError)
        XCTAssertNil(h.store.identityError)
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, token1)
        XCTAssertEqual(keychainSnapshot(h)?.value, token1)
        XCTAssertEqual(h.transport.requests.last?.cookieHeader, "__Host-gg_session=\(token1)")

        // 故障恢复后无轮换 identity 确认旧快照一致，warning 清除。
        h.keychain.clearFailures()
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertNil(h.store.sessionPersistenceError)
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, token1)
        XCTAssertEqual(keychainSnapshot(h)?.value, token1)
    }

    func testColdStartRestoreReadFailureFailsClosedWithoutWipingSnapshot() async throws {
        let token = "cold-start-token"
        let h = try makeHarness { request in
            if request.method == "GET", request.path == "/api/auth/me" {
                if request.cookieHeader?.contains(token) == true {
                    return .json(TestSupport.identityJSON(user: (7, "alice")))
                }
                return .json(TestSupport.identityJSON(user: nil))
            }
            return .json(#"{"error":"bad path"}"#, status: 404)
        }
        defer { TestSupport.cleanup(h.dir) }

        preloadCredential(h, value: token)
        h.api.cookieJar.clear(origin: h.config.origin) // 只留 Keychain 快照，模拟冷启动
        h.keychain.setFailures(read: true)

        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .unknown, "读取失败不得冒充匿名或已登录")
        XCTAssertNotNil(h.store.identityError)
        XCTAssertFalse(h.store.isCheckingIdentity)
        XCTAssertTrue(h.transport.requests.isEmpty, "还原读取失败时不得发送任何请求/旧凭证")
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)

        // 读取恢复后快照仍在，重试可还原并带 T1 查询 identity。
        h.keychain.clearFailures()
        XCTAssertEqual(keychainSnapshot(h)?.value, token)
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertEqual(h.transport.requests.count, 1)
        XCTAssertEqual(h.transport.requests.first?.cookieHeader, "__Host-gg_session=\(token)")
    }

    func testAuthoritativeAnonymousDeleteFailureBlocksRestoreAndRetriesCleanup() async throws {
        let token = "stale-anon-token"
        let h = try makeHarness { request in
            if request.method == "GET", request.path == "/api/auth/me" {
                return .json(TestSupport.identityJSON(user: nil))
            }
            return .json(#"{"error":"bad path"}"#, status: 404)
        }
        defer { TestSupport.cleanup(h.dir) }

        preloadCredential(h, value: token)
        h.keychain.setFailures(delete: true)
        await h.store.loadIdentity()

        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.store.localCredentialCleanupPending)
        XCTAssertNotNil(h.store.logoutError)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty, "权威匿名必须清空 jar")
        XCTAssertNil(keychainSnapshot(h))
        XCTAssertTrue(h.keychain.hasInvalidationMarker(
            service: h.config.keychainNamespace,
            account: vaultAccount(h.config)
        ))
        XCTAssertEqual(h.transport.requests.first?.cookieHeader, "__Host-gg_session=\(token)")

        // 冷启动不还原旧凭证，/me 不带 Cookie。
        let second = restartedStore(h)
        await second.store.loadIdentity()
        XCTAssertTrue(second.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(h.transport.requests.last(where: { $0.path == "/api/auth/me" })?.cookieHeader)
        XCTAssertTrue(second.store.localCredentialCleanupPending)

        h.keychain.clearFailures()
        second.store.retryLocalCredentialCleanup()
        XCTAssertFalse(second.store.localCredentialCleanupPending)
        XCTAssertNil(second.store.logoutError)
        XCTAssertNil(keychainSnapshot(h.config, h.keychain))
    }

    // MARK: - Combined file-marker fault injection (old A marker cannot be removed)

    func testOldDigestMarkerCannotSurviveOrdinaryClearFailureAndColdStartDoesNotSendNewSession() async throws {
        let oldToken = "old-A-token"
        let newToken = "new-B-token"
        let markerFiles = InMemoryMarkerFileStore()
        let h = try makeHarness(markerFiles: markerFiles) { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains(oldToken) == true {
                    return .json(TestSupport.identityJSON(user: (7, "alice")))
                }
                if request.cookieHeader?.contains(newToken) == true {
                    return .json(TestSupport.identityJSON(user: (8, "bob")))
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/logout"):
                return .json(
                    #"{"ok":true,"revoked":true,"revoke_failed":false}"#,
                    headers: ["Set-Cookie": "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]
                )
            case ("GET", "/api/gh"):
                // 普通 API 返回清除会话 cookie。
                return .json(
                    TestSupport.repoDetailJSON(fullName: "a/b"),
                    headers: ["Set-Cookie": "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]
                )
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON(deviceCode: "device-bob-000001"))
                }
                return .json(
                    #"{"ok":true,"user":{"id":8,"login":"bob"}}"#,
                    headers: ["Set-Cookie": "__Host-gg_session=\(newToken); Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }
        let markerURL = invalidationMarkerURL(h.config)

        // 1) 预置 A 并退出：Keychain delete/write 都失败，写旧 A 摘要文件 marker。
        preloadCredential(h, value: oldToken)
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        h.keychain.setFailures(write: true, delete: true)
        await h.store.logout()
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.store.localCredentialCleanupPending)
        let oldMarker = try XCTUnwrap(markerFiles.marker(at: markerURL))
        XCTAssertEqual(oldMarker.invalidatedValueDigest, sha256Hex(oldToken))
        XCTAssertEqual(keychainSnapshot(h)?.value, oldToken, "Keychain 删除失败，旧 A 物理残留")

        // 2) 旧 A marker 无法删除，但 B 登录可写入 Keychain（旧摘要不匹配 B，不被阻断）。
        h.keychain.clearFailures()
        markerFiles.setFailures(remove: true)
        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntil { h.store.phase == .signedIn(authUser(8, "bob")) }
        XCTAssertEqual(h.store.phase, .signedIn(authUser(8, "bob")))
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, newToken)
        XCTAssertEqual(keychainSnapshot(h)?.value, newToken)
        XCTAssertTrue(markerFiles.exists(at: markerURL), "旧 A marker 删除失败仍残留")

        // 3) 普通 API 清除会话 cookie + Keychain delete/write 失败：不得复用旧 A 摘要标记。
        h.keychain.setFailures(write: true, delete: true)
        do {
            _ = try await h.api.repoDetail(fullName: "a/b")
            XCTFail("清除未确认必须返回 sessionPersistence")
        } catch let error as APIError {
            XCTAssertEqual(error, .sessionPersistence)
        } catch {
            XCTFail("应抛出 APIError.sessionPersistence，实际 \(error)")
        }
        XCTAssertNil(h.api.cookieJar.sessionCookie(for: h.config.origin))
        let updatedMarker = try XCTUnwrap(markerFiles.marker(at: markerURL))
        XCTAssertEqual(updatedMarker.invalidatedValueDigest, sha256Hex(newToken),
                       "fallback 必须绑定实际仍存储的 B，而不是复用旧 A 摘要")
        XCTAssertNotEqual(updatedMarker.invalidatedValueDigest, oldMarker.invalidatedValueDigest)

        // 4) 冷启动：B 被绑定标记阻断，实际请求不发送 B。
        h.keychain.clearFailures()
        markerFiles.clearFailures()
        let beforeCold = h.transport.requests.count
        let second = restartedStore(h)
        await second.store.loadIdentity()
        let coldRequests = Array(h.transport.requests.dropFirst(beforeCold))
        XCTAssertFalse(coldRequests.contains { ($0.cookieHeader ?? "").contains(newToken) },
                       "冷启动不得发送已被权威判定失效的 B")
        XCTAssertTrue(coldRequests.allSatisfy { ($0.cookieHeader ?? "").isEmpty })
        XCTAssertNil(second.api.cookieJar.sessionCookie(for: h.config.origin))
        XCTAssertEqual(second.store.phase, .anonymous)
        XCTAssertEqual(h.transport.productionRequestCount, 0)
    }

    func testOrdinaryClearAllFallbacksFailDoesNotRestoreInvalidatedSessionInSameProcess() async throws {
        let token = "same-process-invalidated-token"
        let markerFiles = InMemoryMarkerFileStore()
        let h = try makeHarness(markerFiles: markerFiles) { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains(token) == true {
                    return .json(TestSupport.identityJSON(user: (7, "alice")))
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("GET", "/api/gh"):
                return .json(
                    TestSupport.repoDetailJSON(fullName: "a/b"),
                    headers: ["Set-Cookie": "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        preloadCredential(h, value: token)
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))

        // 普通 API 清除会话 + Keychain delete/write 失败 + 文件兜底写入失败。
        h.keychain.setFailures(write: true, delete: true)
        markerFiles.setFailures(write: true)
        do {
            _ = try await h.api.repoDetail(fullName: "a/b")
            XCTFail("持久失效完全失败时必须返回 sessionPersistence")
        } catch let error as APIError {
            XCTAssertEqual(error, .sessionPersistence)
        } catch {
            XCTFail("应抛出 APIError.sessionPersistence，实际 \(error)")
        }
        XCTAssertNil(h.api.cookieJar.sessionCookie(for: h.config.origin))
        XCTAssertNil(markerFiles.marker(at: invalidationMarkerURL(h.config)))

        // 同一进程再次 loadIdentity：不得从 Keychain 把已失效的 B 还原并发出。
        let beforeIdentity = h.transport.requests.count
        await h.store.loadIdentity()
        let requests = Array(h.transport.requests.dropFirst(beforeIdentity))
        XCTAssertFalse(requests.contains { ($0.cookieHeader ?? "").contains(token) },
                       "当前进程不得恢复已失效凭证并发送")
        XCTAssertTrue(requests.allSatisfy { ($0.cookieHeader ?? "").isEmpty })
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.store.localCredentialCleanupPending, "持久失效未确认必须露出可重试清理失败态")
        XCTAssertNotNil(h.store.logoutError)

        // 故障恢复后显式重试清理成功。
        h.keychain.clearFailures()
        markerFiles.clearFailures()
        h.store.retryLocalCredentialCleanup()
        XCTAssertFalse(h.store.localCredentialCleanupPending)
        XCTAssertNil(keychainSnapshot(h))
        XCTAssertNil(h.store.logoutError)
    }
}

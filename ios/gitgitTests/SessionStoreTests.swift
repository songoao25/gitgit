import XCTest
@testable import gitgit

private struct SessionHarness {
    let store: SessionStore
    let api: APIClient
    let transport: MockTransport
    let keychain: InMemoryKeychainStore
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
        handler: @escaping MockTransport.Handler
    ) throws -> SessionHarness {
        let transport = MockTransport(handler: handler)
        let (api, config, dir) = try TestSupport.makeAPI(transport: transport)
        let keychain = InMemoryKeychainStore()
        let sleeper = ManualSleeper()
        let clock = TestClock(Date())
        let store = SessionStore(
            api: api,
            keychain: keychain,
            sleep: sleeper.closure,
            now: clock.dateProvider
        )
        return SessionHarness(
            store: store,
            api: api,
            transport: transport,
            keychain: keychain,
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
}

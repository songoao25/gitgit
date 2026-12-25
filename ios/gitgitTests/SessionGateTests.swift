import XCTest
@testable import gitgit

private func cookieHeader(_ value: String, maxAge: Int = 3600) -> String {
    "__Host-gg_session=\(value); Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=\(maxAge)"
}
private let clearSessionHeader = "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"

/// 会话 cookie CAS、设备码确认隔离/唯一提交、identity/logout 语义校验与多 Set-Cookie 解析。
@MainActor
final class SessionGateTests: XCTestCase {
    private func authUser(_ id: Int, _ login: String) -> AuthUser {
        try! JSONDecoder().decode(AuthUser.self, from: Data("{\"id\":\(id),\"login\":\"\(login)\"}".utf8))
    }

    private func vaultAccount(_ config: AppConfiguration) -> String {
        "session|\(config.origin.description)"
    }

    private func keychainSnapshot(_ keychain: InMemoryKeychainStore, _ config: AppConfiguration) -> StoredSessionCookie? {
        keychain.snapshot(service: config.keychainNamespace, account: vaultAccount(config))
    }

    private func preload(
        _ api: APIClient,
        _ keychain: InMemoryKeychainStore,
        value: String
    ) {
        let config = api.configuration
        api.cookieJar.ingest(
            setCookieHeaders: [cookieHeader(value)],
            for: config.baseURL.appending(path: "api/auth/me")
        )
        let snapshot = StoredSessionCookie(
            origin: config.origin.description,
            name: "__Host-gg_session",
            value: value,
            domain: config.origin.host,
            path: "/",
            expiresAt: Date().addingTimeInterval(3600),
            secure: true,
            httpOnly: true
        )
        keychain.write(snapshot: snapshot, service: config.keychainNamespace, account: vaultAccount(config))
    }

    private struct Harness {
        let store: SessionStore
        let api: APIClient
        let transport: MockTransport
        let keychain: InMemoryKeychainStore
        let sleeper: ManualSleeper
        let config: AppConfiguration
        let dir: URL
    }

    private func makeHarness(handler: @escaping MockTransport.Handler) throws -> Harness {
        let transport = MockTransport(handler: handler)
        let (api, config, dir) = try TestSupport.makeAPI(transport: transport)
        let keychain = InMemoryKeychainStore()
        let sleeper = ManualSleeper()
        let store = SessionStore(
            api: api,
            keychain: keychain,
            sleep: sleeper.closure,
            now: { Date() }
        )
        return Harness(store: store, api: api, transport: transport, keychain: keychain,
                       sleeper: sleeper, config: config, dir: dir)
    }

    private func recordedCookies(_ transport: MockTransport) -> [String?] {
        transport.requests.map(\.cookieHeader)
    }

    // MARK: - Rotation on ordinary APIs, including 404/429, multi Set-Cookie & old names

    func testOrdinaryAPIRotationCommitsOn200AndErrorResponsesAndSyncsKeychain() async throws {
        let detailCalls = CallCounter()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                return .json(
                    TestSupport.identityJSON(user: (7, "alice")),
                    headers: ["Set-Cookie": cookieHeader("T1")]
                )
            case ("GET", "/api/gh"):
                let p = URLComponents(url: request.url, resolvingAgainstBaseURL: false)?
                    .queryItems?.first(where: { $0.name == "p" })?.value ?? ""
                let call = await detailCalls.next()
                let rotation: String
                let legacyClear = "gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"
                switch call {
                case 1:
                    rotation = "__Host-gg_session=T2; Expires=Wed, 25 Dec 2030 20:00:00 GMT; Path=/; HttpOnly; Secure; SameSite=Lax"
                    return .json(TestSupport.repoDetailJSON(fullName: "a/b"),
                                 headers: ["Set-Cookie": "\(rotation), \(legacyClear)"])
                case 2:
                    rotation = cookieHeader("T3")
                    return .json(#"{"error":"rate_limited","retry_after":3}"#, status: 429,
                                 headers: ["Retry-After": "7", "Set-Cookie": rotation])
                default:
                    rotation = cookieHeader("T4")
                    return .json(#"{"error":"github"}"#, status: 404, headers: ["Set-Cookie": rotation])
                }
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        // 预置一个旧名 cookie，验证轮换时服务端清除旧名生效。
        h.api.cookieJar.set(StoredCookie(
            name: "gg_session", value: "legacy", domain: h.config.origin.host, path: "/",
            expiresAt: Date().addingTimeInterval(3600), secure: true, httpOnly: true
        ), for: h.config.origin)

        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T1")

        // 200 响应带轮换（Expires 含逗号）+ 旧名清除。
        _ = try await h.api.repoDetail(fullName: "a/b")
        XCTAssertEqual(h.api.cookieJar.cookies(for: h.config.origin).map(\.name), ["__Host-gg_session"])
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T2")
        XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "T2", "普通请求轮换必须同步 keychain")
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))

        // 404 / 429 上的轮换 cookie 不能因为 throw 被丢掉；Retry-After 仍保留。
        do {
            _ = try await h.api.repoDetail(fullName: "a/b")
            XCTFail("应抛出 429")
        } catch let error as APIError {
            XCTAssertEqual(error.retryAfter, 7)
            XCTAssertTrue(error.isRateLimited)
        }
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T3")
        XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "T3")

        do {
            _ = try await h.api.repoDetail(fullName: "a/b")
            XCTFail("应抛出 404")
        } catch let error as APIError {
            XCTAssertEqual(error, .http(status: 404, code: "github"))
        }
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T4")
        XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "T4")

        // 下一次请求实际携带轮换后的 Cookie。
        h.transport.setHandler { _ in .json(TestSupport.repoDetailJSON(fullName: "a/b")) }
        _ = try await h.api.repoDetail(fullName: "a/b")
        XCTAssertEqual(h.transport.requests.last?.cookieHeader, "__Host-gg_session=T4")
        XCTAssertEqual(h.transport.productionRequestCount, 0)
    }

    // MARK: - Scenario A: late rotation response after logout must not resurrect

    func testLateDetailRotationAfterLogoutDoesNotResurrectSession() async throws {
        let detailGate = AsyncGate()
        let detailEntered = AsyncGate()
                let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains("session-token") == true {
                    return .json(TestSupport.identityJSON(user: (7, "alice")))
                }
                if request.cookieHeader?.contains("late-token") == true {
                    return .json(
                        TestSupport.identityJSON(user: (7, "alice")),
                        headers: ["Set-Cookie": cookieHeader("late-token")]
                    )
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("GET", "/api/gh"):
                await detailEntered.open()
                await detailGate.wait()
                return .json(
                    TestSupport.repoDetailJSON(fullName: "a/b"),
                    headers: ["Set-Cookie": cookieHeader("late-token")]
                )
            case ("POST", "/api/auth/logout"):
                return .json(
                    #"{"ok":true,"revoked":false,"revoke_failed":true}"#,
                    headers: ["Set-Cookie": clearSessionHeader]
                )
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        preload(h.api, h.keychain, value: "session-token")
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "session-token")
        XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "session-token")

        // 已登录发起详情（服务端会附带轮换 cookie），响应在途时登出。
        let lateDetail = Task { try await h.api.repoDetail(fullName: "a/b") }
        await TestSupport.waitUntilAsync {
            await detailEntered.opened
        }
        await h.store.logout()
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertNotNil(h.store.logoutNotice)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(keychainSnapshot(h.keychain, h.config))

        await detailGate.open()
        _ = try? await lateDetail.value
        try? await Task.sleep(for: .milliseconds(30))

        // 迟到响应必须零副作用：jar/keychain 仍空，不能把迟到轮换 cookie 写回。
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(keychainSnapshot(h.keychain, h.config))

        // 下一次 identity 请求不能再携带旧 cookie，且保持匿名。
        let before = h.transport.requests.count
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(keychainSnapshot(h.keychain, h.config))
        let after = Array(h.transport.requests.dropFirst(before))
        XCTAssertTrue(after.allSatisfy { request in
            (request.cookieHeader ?? "").isEmpty
        }, "登出后 identity 不得再携带任何旧会话 Cookie")
    }

    // MARK: - Scenario B: old poll response must not delete new provisional / confirm

    func testOldPollAfterNewFlowCannotClearNewProvisionalOrConfirm() async throws {
        let startCalls = CallCounter()
        let oldPollGate = AsyncGate()
        let confirmBGate = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                let cookie = request.cookieHeader ?? ""
                if cookie.contains("poll-B") {
                    await confirmBGate.wait()
                    return .json(
                        TestSupport.identityJSON(user: (8, "bob")),
                        headers: ["Set-Cookie": cookieHeader("confirmed-B")]
                    )
                }
                if cookie.contains("poll-A") {
                    return .json(
                        TestSupport.identityJSON(user: (7, "alice")),
                        headers: ["Set-Cookie": cookieHeader("confirmed-A")]
                    )
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                let action = request.bodyJSON["action"] as? String
                if action == "start" {
                    let call = await startCalls.next()
                    return .json(TestSupport.deviceStartJSON(
                        deviceCode: call == 1 ? "device-AAAA-000001" : "device-BBBB-000002"
                    ))
                }
                if request.bodyJSON["device_code"] as? String == "device-AAAA-000001" {
                    await oldPollGate.wait()
                    return .json(
                        #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                        headers: ["Set-Cookie": cookieHeader("poll-A")]
                    )
                }
                return .json(
                    #"{"ok":true,"user":{"id":8,"login":"bob"}}"#,
                    headers: ["Set-Cookie": cookieHeader("poll-B")]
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
        XCTAssertEqual(h.store.phase, .anonymous)

        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntilAsync {
            h.transport.requests.contains { $0.bodyJSON["device_code"] as? String == "device-AAAA-000001" }
        }

        // 取消 A 并启动 B；B poll 成功进入确认阶段（确认在途）。
        h.store.cancelDeviceLogin()
        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 2 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntilAsync {
            h.transport.requests.contains { ($0.cookieHeader ?? "").contains("poll-B") }
        }
        XCTAssertEqual(h.store.deviceState, .confirming)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty, "确认前 provisional 不进普通 jar")

        // 旧 A poll 迟到（带自己的 Set-Cookie）：不能清掉 B 的 provisional/确认状态。
        await oldPollGate.open()
        try? await Task.sleep(for: .milliseconds(50))
        XCTAssertEqual(h.store.deviceState, .confirming)
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)

        await confirmBGate.open()
        await TestSupport.waitUntil { h.store.phase == .signedIn(self.authUser(8, "bob")) }
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "confirmed-B")
        XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "confirmed-B")
        XCTAssertEqual(h.store.deviceState, .idle)
        XCTAssertEqual(h.transport.productionRequestCount, 0)
    }

    // MARK: - Item 3: normal identity racing device confirmation

    func testNormalIdentityInFlightDuringConfirmationCannotClearProvisional() async throws {
        let identityCalls = CallCounter()
        let normalGate = AsyncGate()
        let normalEntered = AsyncGate()
        let confirmGate = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains("poll-token") == true {
                    await confirmGate.wait()
                    return .json(
                        TestSupport.identityJSON(user: (7, "alice")),
                        headers: ["Set-Cookie": cookieHeader("confirmed-token")]
                    )
                }
                let call = await identityCalls.next()
                if call == 2 {
                    await normalEntered.open()
                    await normalGate.wait()
                    return .json(TestSupport.identityJSON(user: nil))
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON())
                }
                return .json(
                    #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                    headers: ["Set-Cookie": cookieHeader("poll-token")]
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
        XCTAssertEqual(h.store.phase, .anonymous)

        // 普通 identity 在 poll 之前发出并卡住（同一时刻还没有设备码流程）。
        let normalIdentity = Task { await h.store.loadIdentity() }
        await normalEntered.wait()

        await h.store.startDeviceLogin()
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        h.sleeper.resumeNext()
        await TestSupport.waitUntilAsync {
            h.transport.requests.contains { ($0.cookieHeader ?? "").contains("poll-token") }
        }

        // poll 已成功、确认在途；此时旧普通 identity 返回权威匿名。
        await normalGate.open()
        await normalIdentity.value
        try? await Task.sleep(for: .milliseconds(40))
        XCTAssertEqual(h.store.phase, .anonymous, "迟到的普通匿名 identity 不能把确认流程清掉")
        XCTAssertEqual(h.store.deviceState, .confirming)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)

        await confirmGate.open()
        await TestSupport.waitUntil { h.store.phase == .signedIn(self.authUser(7, "alice")) }
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "confirmed-token")
        XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "confirmed-token")
    }

    func testConfirmationTransientFailureKeepsProvisionalIsolatedAndRetrySucceeds() async throws {
        let confirmCalls = CallCounter()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains("poll-token") == true {
                    let call = await confirmCalls.next()
                    if call == 1 { return .offline() }
                    return .json(
                        TestSupport.identityJSON(user: (7, "alice")),
                        headers: ["Set-Cookie": cookieHeader("confirmed-token")]
                    )
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON())
                }
                return .json(
                    #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                    headers: ["Set-Cookie": cookieHeader("poll-token")]
                )
            case ("GET", "/api/gh"):
                return .json(TestSupport.repoDetailJSON(fullName: "a/b"))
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
        await TestSupport.waitUntil { h.store.canRetryDeviceConfirmation }

        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty, "临时失败时未确认 cookie 不能留在普通 jar")
        XCTAssertNil(keychainSnapshot(h.keychain, h.config))
        guard case .failed(let message) = h.store.deviceState else {
            return XCTFail("应进入可重试的失败态")
        }
        XCTAssertTrue(message.contains("暂未确认"))

        // provisional 必须对普通请求不可见；普通 loadIdentity 也不能把它当权威匿名清掉。
        _ = try await h.api.repoDetail(fullName: "a/b")
        XCTAssertEqual(h.transport.requests.last?.path, "/api/gh")
        XCTAssertNil(h.transport.requests.last?.cookieHeader, "普通请求不能携带 provisional cookie")
        let requestsBefore = h.transport.requests.count
        await h.store.loadIdentity()
        XCTAssertEqual(h.transport.requests.count, requestsBefore, "确认待重试时普通 loadIdentity 应跳过，不产生请求")
        XCTAssertTrue(h.store.canRetryDeviceConfirmation)

        // 显式重试确认成功 → 原子提交 jar/keychain/UI。
        await h.store.retryDeviceConfirmation()
        await TestSupport.waitUntil { h.store.phase == .signedIn(self.authUser(7, "alice")) }
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "confirmed-token")
        XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "confirmed-token")
        XCTAssertEqual(h.store.deviceState, .idle)
        XCTAssertFalse(h.store.canRetryDeviceConfirmation)
    }

    func testConfirmationUserMismatchIsRejectedWithoutCommit() async throws {
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                if request.cookieHeader?.contains("poll-token") == true {
                    return .json(
                        TestSupport.identityJSON(user: (8, "bob")),
                        headers: ["Set-Cookie": cookieHeader("confirmed-bob")]
                    )
                }
                return .json(TestSupport.identityJSON(user: nil))
            case ("POST", "/api/auth/device"):
                if request.bodyJSON["action"] as? String == "start" {
                    return .json(TestSupport.deviceStartJSON())
                }
                return .json(
                    #"{"ok":true,"user":{"id":7,"login":"alice"}}"#,
                    headers: ["Set-Cookie": cookieHeader("poll-token")]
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
        await TestSupport.waitUntil { if case .failed = h.store.deviceState { return true }; return false }

        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(keychainSnapshot(h.keychain, h.config))
        XCTAssertFalse(h.store.canRetryDeviceConfirmation)
        guard case .failed(let message) = h.store.deviceState else { return XCTFail("应失败") }
        XCTAssertTrue(message.contains("不一致"))
    }

    // MARK: - Item 3: identity / logout semantic validation

    func testEmptyOrContradictoryIdentityIsNotAuthoritativeAnonymous() async throws {
        let identityCalls = CallCounter()
        let h = try makeHarness { request in
            guard request.path == "/api/auth/me" else { return .json(#"{"error":"bad path"}"#, status: 404) }
            let call = await identityCalls.next()
            switch call {
            case 1:
                return .json(
                    TestSupport.identityJSON(user: (7, "alice")),
                    headers: ["Set-Cookie": cookieHeader("T1")]
                )
            case 2:
                return .json("{}")
            case 3:
                return .json(#"{"configured":true,"identity":true,"user":null}"#)
            case 4:
                return .json(#"{"user":null}"#)
            default:
                // 真实匿名响应形状：有 configured、没有 identity 字段。
                return .json(#"{"configured":true,"user":null,"starred":[],"starred_ok":true}"#)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T1")

        // `{}` / 矛盾体 / 缺 configured 的 200 都不是权威匿名：已登录状态与凭证保留。
        for _ in 0..<3 {
            await h.store.loadIdentity()
            XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
            XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T1")
            XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "T1")
        }

        // 真实权威匿名才清凭证。
        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(keychainSnapshot(h.keychain, h.config))
    }

    func testUnknownPhaseWithEmptyObjectIdentityKeepsCredentialsAndSurfacesError() async throws {
        let h = try makeHarness { _ in .json("{}") }
        defer { TestSupport.cleanup(h.dir) }
        preload(h.api, h.keychain, value: "existing-token")

        await h.store.loadIdentity()

        XCTAssertEqual(h.store.phase, .unknown)
        XCTAssertNotNil(h.store.identityError)
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "existing-token")
        XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "existing-token")
    }

    func testLogoutRequiresOkTrueAndDoesNotClearOnRejectedResponse() async throws {
        let logoutCalls = CallCounter()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                return .json(
                    TestSupport.identityJSON(user: (7, "alice")),
                    headers: ["Set-Cookie": cookieHeader("T1")]
                )
            case ("POST", "/api/auth/logout"):
                let call = await logoutCalls.next()
                switch call {
                case 1:
                    return .json("{}", headers: ["Set-Cookie": clearSessionHeader])
                case 2:
                    return .json(#"{"ok":false}"#, headers: ["Set-Cookie": clearSessionHeader])
                default:
                    return .json(
                        #"{"ok":true,"revoked":false,"revoke_failed":true}"#,
                        headers: ["Set-Cookie": clearSessionHeader]
                    )
                }
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))

        // 200 `{}` / ok:false：不能当成功清本地凭证，也不应用清除 cookie。
        for _ in 0..<2 {
            await h.store.logout()
            XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
            XCTAssertNotNil(h.store.logoutError)
            XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T1")
            XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "T1")
        }

        // ok:true + revoke_failed:true：本机退出成功并提示撤销未确认。
        await h.store.logout()
        XCTAssertEqual(h.store.phase, .anonymous)
        XCTAssertNil(h.store.logoutError)
        XCTAssertNotNil(h.store.logoutNotice)
        XCTAssertTrue(h.api.cookieJar.cookies(for: h.config.origin).isEmpty)
        XCTAssertNil(keychainSnapshot(h.keychain, h.config))
    }

    // MARK: - Concurrency, cookie parsing & cancelled search

    func testConcurrentRotationsFirstCommittedWinsAndStaysConsistent() async throws {
        let detailCalls = CallCounter()
        let gate1 = AsyncGate()
        let gate2 = AsyncGate()
        let entered1 = AsyncGate()
        let entered2 = AsyncGate()
        let h = try makeHarness { request in
            switch (request.method, request.path) {
            case ("GET", "/api/auth/me"):
                return .json(
                    TestSupport.identityJSON(user: (7, "alice")),
                    headers: ["Set-Cookie": cookieHeader("T1")]
                )
            case ("GET", "/api/gh"):
                let call = await detailCalls.next()
                if call == 1 {
                    await entered1.open()
                    await gate1.wait()
                    return .json(TestSupport.repoDetailJSON(fullName: "a/b"),
                                 headers: ["Set-Cookie": cookieHeader("T2")])
                }
                await entered2.open()
                await gate2.wait()
                return .json(TestSupport.repoDetailJSON(fullName: "c/d"),
                             headers: ["Set-Cookie": cookieHeader("T3")])
            default:
                return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        let request1 = Task { try await h.api.repoDetail(fullName: "a/b") }
        let request2 = Task { try await h.api.repoDetail(fullName: "c/d") }
        await TestSupport.waitUntilAsync {
            let first = await entered1.opened
            let second = await entered2.opened
            return first && second
        }
        // 两个请求都带旧 T1 发出；让第二个先回包（T3）再让第一个回包（T2）。
        await gate2.open()
        _ = try await request2.value
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T3")
        await gate1.open()
        _ = try await request1.value
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T3", "后到的旧快照轮换不能回退")
        XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "T3")
        XCTAssertEqual(h.transport.requests[1].cookieHeader, "__Host-gg_session=T1")
        XCTAssertEqual(h.transport.requests[2].cookieHeader, "__Host-gg_session=T1")
    }

    func testCancelledSearchRotationStillKeepsCookieAndUIKeychainConsistent() async throws {
        let firstSearchGate = AsyncGate()
        let firstSearchEntered = AsyncGate()
        let searchCalls = CallCounter()
        let h = try makeHarness { request in
            if request.path == "/api/auth/me" {
                return .json(
                    TestSupport.identityJSON(user: (7, "alice")),
                    headers: ["Set-Cookie": cookieHeader("T1")]
                )
            }
            if request.path == "/api/gh" {
                let call = await searchCalls.next()
                if call == 1 {
                    await firstSearchEntered.open()
                    await firstSearchGate.wait()
                    return .json(
                        TestSupport.searchJSON(totalCount: 1, items: [("stale/first", 1)]),
                        headers: ["Set-Cookie": cookieHeader("T2")]
                    )
                }
                return .json(TestSupport.searchJSON(totalCount: 1, items: [("fresh/second", 2)]))
            }
            return .json(#"{"error":"bad path"}"#, status: 404)
        }
        defer { TestSupport.cleanup(h.dir) }

        await h.store.loadIdentity()
        let search = SearchStore(api: h.api)
        search.query = "first"
        search.submit()
        await firstSearchEntered.wait()
        search.query = "second"
        search.submit()
        await TestSupport.waitUntil { search.phase == .results }
        XCTAssertEqual(search.items.map(\.fullName), ["fresh/second"])

        await firstSearchGate.open()
        try? await Task.sleep(for: .milliseconds(60))

        XCTAssertEqual(search.items.map(\.fullName), ["fresh/second"], "取消的旧搜索不能覆盖新 UI")
        XCTAssertEqual(h.api.cookieJar.sessionCookie(for: h.config.origin)?.value, "T2", "同代际当前凭证的轮换仍应保留")
        XCTAssertEqual(keychainSnapshot(h.keychain, h.config)?.value, "T2")
        XCTAssertEqual(h.store.phase, .signedIn(authUser(7, "alice")))
    }

    func testCookieJarParsesMultipleSetCookieWithExpiresCommaAndClearsLegacyNames() throws {
        let (config, dir) = try TestSupport.makeConfiguration()
        defer { TestSupport.cleanup(dir) }
        let jar = CookieJar()
        for name in ["gg_session", "__Host-gg_oauth", "gg_oauth"] {
            jar.set(StoredCookie(
                name: name, value: "legacy", domain: config.origin.host, path: "/",
                expiresAt: Date().addingTimeInterval(3600), secure: true, httpOnly: true
            ), for: config.origin)
        }
        let combined = """
        __Host-gg_session=new-value; Expires=Wed, 25 Dec 2030 20:00:00 GMT; Path=/; HttpOnly; Secure; SameSite=Lax, \
        gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0, \
        __Host-gg_oauth=; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0
        """
        let headers = CookieJar.splitCombinedSetCookieHeader(combined)
        XCTAssertEqual(headers.count, 3)
        let response = HTTPURLResponse(
            url: config.baseURL.appending(path: "api/gh"),
            statusCode: 200, httpVersion: "HTTP/1.1",
            headerFields: ["Set-Cookie": combined]
        )!
        jar.ingest(response: response)
        XCTAssertEqual(jar.cookies(for: config.origin).map(\.name), ["__Host-gg_session"])
        XCTAssertEqual(jar.sessionCookie(for: config.origin)?.value, "new-value")

        // `__Host-` 不允许显式 Domain 属性（即使值与 host 相同）。
        let explicitDomain = HTTPURLResponse(
            url: config.baseURL.appending(path: "api/gh"),
            statusCode: 200, httpVersion: "HTTP/1.1",
            headerFields: ["Set-Cookie": "__Host-gg_session=bad; Domain=fixture.gitgit.test; Path=/; HttpOnly; Secure; SameSite=Lax"]
        )!
        jar.ingest(response: explicitDomain)
        XCTAssertEqual(jar.sessionCookie(for: config.origin)?.value, "new-value", "显式 Domain 的 __Host- cookie 必须拒绝")
    }
}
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

#if os(macOS)
/// 独立本地 QA fixture server（ios/Tools/qa-fixture-server.mjs）端到端验证：
/// 用真实 HTTP 证明 App 展示来自 fixture 而非 seed，并复现截断坏池/旧池/未来时间/
/// 合法恢复；以及设备码确认/轮换/重启/登出/取消。仅 macOS SwiftPM 测试运行
/// （iOS 测试宿主不执行 node 进程；真模拟器 QA 由 #39 按 ios/README.md 执行）。
private final class FixtureServerProcess: @unchecked Sendable {
    let process = Process()
    private let pipe = Pipe()
    private let lock = NSLock()
    private var output = ""
    private var parsedPort: Int?

    init(scriptPath: String) throws {
        process.executableURL = URL(fileURLWithPath: "/usr/bin/env")
        process.arguments = ["node", scriptPath, "--port", "0"]
        process.standardOutput = pipe
        process.standardError = pipe
        process.standardInput = FileHandle.nullDevice
        let readHandle = pipe.fileHandleForReading
        readHandle.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            guard !data.isEmpty, let text = String(data: data, encoding: .utf8) else { return }
            self?.append(text)
        }
        try process.run()
    }

    private func append(_ text: String) {
        lock.lock()
        defer { lock.unlock() }
        output += text
        if parsedPort == nil, let range = output.range(of: "QA_FIXTURE_PORT=") {
            let digits = output[range.upperBound...].prefix { $0.isNumber }
            if !digits.isEmpty, let value = Int(digits) { parsedPort = value }
        }
    }

    var port: Int? {
        lock.lock()
        defer { lock.unlock() }
        return parsedPort
    }

    var isRunning: Bool { process.isRunning }

    var log: String {
        lock.lock()
        defer { lock.unlock() }
        return output
    }

    func stop() {
        pipe.fileHandleForReading.readabilityHandler = nil
        if process.isRunning { process.terminate() }
        process.waitUntilExit()
    }
}

@MainActor
final class QAFeedFixtureTests: XCTestCase {
    private func locateFixtureScript() -> String? {
        var directory = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
        for _ in 0..<8 {
            let repoRootCandidate = directory.appending(path: "ios/Tools/qa-fixture-server.mjs")
            if FileManager.default.fileExists(atPath: repoRootCandidate.path) {
                return repoRootCandidate.path
            }
            let localCandidate = directory.appending(path: "Tools/qa-fixture-server.mjs")
            if FileManager.default.fileExists(atPath: localCandidate.path) {
                return localCandidate.path
            }
            let parent = directory.deletingLastPathComponent()
            if parent.path == directory.path { break }
            directory = parent
        }
        return nil
    }

    private func startFixture() async throws -> (server: FixtureServerProcess, baseURL: URL) {
        let script = try XCTUnwrap(locateFixtureScript(), "找不到 ios/Tools/qa-fixture-server.mjs")
        let server = try FixtureServerProcess(scriptPath: script)
        await TestSupport.waitUntilAsync(timeout: 8) { server.port != nil || !server.isRunning }
        guard let port = server.port, server.isRunning else {
            let log = server.log
            server.stop()
            XCTFail("fixture server 启动失败: \(log)")
            throw TestSupportError.invalidConfiguration
        }
        return (server, URL(string: "http://127.0.0.1:\(port)")!)
    }

    private func control(
        _ path: String,
        json: [String: Any] = [:],
        baseURL: URL
    ) async throws {
        let url = baseURL.appending(path: String(path.drop(while: { $0 == "/" })))
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: json)
        let (_, response) = try await URLSession(configuration: .ephemeral).data(for: request)
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200, "fixture control failed: \(path)")
    }

    private func runShell(
        _ command: String,
        _ arguments: [String]
    ) throws -> (status: Int32, stdout: Data, stderr: Data) {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/bin/sh")
        process.arguments = ["-c", command, "sh"] + arguments
        let outPipe = Pipe()
        let errPipe = Pipe()
        process.standardOutput = outPipe
        process.standardError = errPipe
        process.standardInput = FileHandle.nullDevice
        try process.run()
        let stdout = outPipe.fileHandleForReading.readDataToEndOfFile()
        let stderr = errPipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        return (process.terminationStatus, stdout, stderr)
    }

    /// `--dump-pool` 的管道回归：旧实现 `console.log(...)` 后立刻 `process.exit(0)`，
    /// 通过管道输出 80KB JSON 时只 flush 了 65536 字节，下游 JSON.parse 报错。
    /// 这里用慢消费者（先 sleep 再读）稳定复现管道背压，并直接用 Node JSON.parse 断言完整。
    func testQAFixtureDumpPoolPipeOutputIsCompleteAndParses() throws {
        let script = try XCTUnwrap(locateFixtureScript(), "找不到 ios/Tools/qa-fixture-server.mjs")

        // 1) 慢消费者管道 + Node JSON.parse（直接覆盖原缺陷现象）。
        let consumer = """
        let s="";process.stdin.setEncoding("utf8");
        process.stdin.on("data",c=>s+=c);
        process.stdin.on("end",()=>{
          const o=JSON.parse(s);
          process.stdout.write("COUNT="+o.count+" ITEMS="+o.items.length+" SCHEMA="+o.schema_version);
        });
        """
        let piped = try runShell(
            "node \"$1\" --dump-pool | (sleep 0.3; node -e \"$2\")",
            [script, consumer]
        )
        let pipedOut = String(decoding: piped.stdout, as: UTF8.self)
        let pipedErr = String(decoding: piped.stderr, as: UTF8.self)
        XCTAssertEqual(piped.status, 0, "pipe consumer failed: \(pipedErr)")
        XCTAssertEqual(pipedOut, "COUNT=60 ITEMS=60 SCHEMA=1", "管道输出必须完整可解析")

        // 2) 直接 pipe 捕获并用 JSONSerialization 解析，确认字节数超过 64 KiB 管道截断阈值。
        let direct = try runShell("node \"$1\" --dump-pool", [script])
        XCTAssertEqual(direct.status, 0, String(decoding: direct.stderr, as: UTF8.self))
        XCTAssertGreaterThan(direct.stdout.count, 65536, "80KB 池输出不能停在 64 KiB 管道截断点")
        let object = try XCTUnwrap(
            JSONSerialization.jsonObject(with: direct.stdout) as? [String: Any]
        )
        XCTAssertEqual(object["schema_version"] as? Int, 1)
        XCTAssertEqual(object["count"] as? Int, 60)
        let items = try XCTUnwrap(object["items"] as? [[String: Any]])
        XCTAssertEqual(items.count, 60)
        XCTAssertEqual(items.first?["full_name"] as? String, "qa-fixture/alpha")
        XCTAssertEqual(items.first?["stars"] as? Int, 4242)
    }

    func testQAFixturePoolDrivesFeedAndInjectsBadPoolsWithRecovery() async throws {
        let started = try await startFixture()
        defer { started.server.stop() }
        let dir = try TestSupport.makeTempDirectory("qa-fixture-feed")
        defer { TestSupport.cleanup(dir) }
        let config = try XCTUnwrap(AppConfiguration.fixture(
            baseURL: started.baseURL,
            namespace: "qa-feed-\(UUID().uuidString)",
            cacheDirectory: dir
        ))
        let api = APIClient(configuration: config)
        // 不给 seedURL：若首屏出现内容，只能来自本地 fixture。
        let store = FeedStore(api: api, seedURL: nil, now: { Date() })

        await store.start()

        XCTAssertEqual(store.source, .live, "实际展示必须来自独立 fixture，而不是 seed 兜底")
        XCTAssertNil(store.errorMessage)
        XCTAssertEqual(store.items.count, 60)
        XCTAssertEqual(store.items.first?.fullName, "qa-fixture/alpha")
        XCTAssertEqual(store.items.first?.stars, 4242)
        XCTAssertTrue(store.items.contains { $0.fullName == "qa-fixture/beta" })
        XCTAssertTrue(FileManager.default.fileExists(atPath: config.feedCacheURL.path))
        let initialNames = store.items.map(\.fullName)
        let initialUpdated = try XCTUnwrap(store.lastUpdatedAt)

        // 截断坏池：保留内容与真实更新时间，不写坏缓存。
        try await control("/__fixture/scenario", json: ["pool": "truncated"], baseURL: started.baseURL)
        await store.refresh()
        XCTAssertEqual(store.items.map(\.fullName), initialNames)
        XCTAssertEqual(store.lastUpdatedAt, initialUpdated)
        XCTAssertTrue(store.errorMessage?.contains("50..420") == true, "应为截断池拒绝: \(store.errorMessage ?? "nil")")

        // 旧池：拒绝回退。
        try await control("/__fixture/scenario", json: ["pool": "stale"], baseURL: started.baseURL)
        await store.refresh()
        XCTAssertEqual(store.items.map(\.fullName), initialNames)
        XCTAssertEqual(store.lastUpdatedAt, initialUpdated)
        XCTAssertTrue(store.errorMessage?.contains("较旧") == true, "应为旧池拒绝: \(store.errorMessage ?? "nil")")

        // 未来时间：拒绝超前时间。
        try await control("/__fixture/scenario", json: ["pool": "future"], baseURL: started.baseURL)
        await store.refresh()
        XCTAssertEqual(store.items.map(\.fullName), initialNames)
        XCTAssertEqual(store.lastUpdatedAt, initialUpdated)
        XCTAssertTrue(store.errorMessage?.contains("generated_at") == true, "应为未来时间拒绝: \(store.errorMessage ?? "nil")")

        // 合法恢复：更新时间前进，错误清除。
        try await Task.sleep(for: .milliseconds(30))
        try await control("/__fixture/scenario", json: ["pool": "good"], baseURL: started.baseURL)
        await store.refresh()
        XCTAssertNil(store.errorMessage)
        XCTAssertEqual(store.items.count, 60)
        let recoveredUpdated = try XCTUnwrap(store.lastUpdatedAt)
        XCTAssertGreaterThan(recoveredUpdated, initialUpdated, "合法恢复后更新时间应前进")

        // fresh 合法增量合并：来自 fixture 的新条目出现在主源之后。
        try await control("/__fixture/scenario", json: ["fresh": "good"], baseURL: started.baseURL)
        await store.refresh()
        XCTAssertNil(store.errorMessage)
        XCTAssertEqual(store.items.count, 61)
        XCTAssertTrue(store.items.contains { $0.fullName == "qa-fixture/fresh-new-001" })
        XCTAssertEqual(
            store.items.map(\.fullName).filter { $0 != "qa-fixture/fresh-new-001" },
            initialNames,
            "fresh 只补充新名字，不覆盖主源顺序"
        )
    }

    func testQAFixtureDeviceLoginRotationRestartLogoutAndCancel() async throws {
        let started = try await startFixture()
        defer { started.server.stop() }
        try await control(
            "/__fixture/scenario",
            json: ["devicePendingPolls": 0, "rotation": "detail"],
            baseURL: started.baseURL
        )
        let dir = try TestSupport.makeTempDirectory("qa-fixture-session")
        defer { TestSupport.cleanup(dir) }
        let config = try XCTUnwrap(AppConfiguration.fixture(
            baseURL: started.baseURL,
            namespace: "qa-session-\(UUID().uuidString)",
            cacheDirectory: dir
        ))
        let account = "session|\(config.origin.description)"
        let keychain = InMemoryKeychainStore()
        let expectedUser = try JSONDecoder().decode(
            AuthUser.self,
            from: Data(#"{"id":9001,"login":"qa-fixture-user","avatar":"https://avatars.githubusercontent.com/u/9001"}"#.utf8)
        )

        let api = APIClient(configuration: config)
        let store = SessionStore(api: api, keychain: keychain, sleep: { _ in }, now: { Date() })
        await store.loadIdentity()
        XCTAssertEqual(store.phase, .anonymous)

        // 设备码：fixture 模拟 GitHub 授权，仅在确认 identity 后才提交并持久化。
        await store.startDeviceLogin()
        await TestSupport.waitUntil(timeout: 5) { store.phase == .signedIn(expectedUser) }
        XCTAssertEqual(store.phase, .signedIn(expectedUser))
        let token1 = try XCTUnwrap(api.cookieJar.sessionCookie(for: config.origin)?.value)
        XCTAssertTrue(token1.hasPrefix("qa-session-"))
        XCTAssertEqual(keychain.snapshot(service: config.keychainNamespace, account: account)?.value, token1)

        // 普通详情请求触发服务端轮换：jar 与 Keychain 同步到新 token。
        _ = try await api.repoDetail(fullName: "qa-fixture/alpha")
        let token2 = try XCTUnwrap(api.cookieJar.sessionCookie(for: config.origin)?.value)
        XCTAssertNotEqual(token2, token1)
        XCTAssertEqual(keychain.snapshot(service: config.keychainNamespace, account: account)?.value, token2)

        // 重启：新 APIClient/SessionStore 从同一 Keychain 还原并保持登录。
        let api2 = APIClient(configuration: config)
        let store2 = SessionStore(api: api2, keychain: keychain, sleep: { _ in }, now: { Date() })
        await store2.loadIdentity()
        XCTAssertEqual(store2.phase, .signedIn(expectedUser))
        XCTAssertEqual(api2.cookieJar.sessionCookie(for: config.origin)?.value, token2)

        // 登出：jar/Keychain 清空，再次重启仍匿名。
        await store2.logout()
        XCTAssertEqual(store2.phase, .anonymous)
        XCTAssertTrue(api2.cookieJar.cookies(for: config.origin).isEmpty)
        XCTAssertNil(keychain.snapshot(service: config.keychainNamespace, account: account))
        let api3 = APIClient(configuration: config)
        let store3 = SessionStore(api: api3, keychain: keychain, sleep: { _ in }, now: { Date() })
        await store3.loadIdentity()
        XCTAssertEqual(store3.phase, .anonymous)

        // 设备码取消：轮询等待中取消，不能登录、不能留凭证。
        try await control(
            "/__fixture/scenario",
            json: ["devicePendingPolls": 10],
            baseURL: started.baseURL
        )
        let api4 = APIClient(configuration: config)
        let store4 = SessionStore(
            api: api4,
            keychain: keychain,
            sleep: { _ in try await Task.sleep(for: .milliseconds(25)) },
            now: { Date() }
        )
        await store4.loadIdentity()
        await store4.startDeviceLogin()
        XCTAssertEqual(store4.deviceState, .waiting)
        store4.cancelDeviceLogin()
        try? await Task.sleep(for: .milliseconds(120))
        XCTAssertEqual(store4.phase, .anonymous)
        XCTAssertEqual(store4.deviceState, .idle)
        XCTAssertTrue(api4.cookieJar.cookies(for: config.origin).isEmpty)
        XCTAssertNil(keychain.snapshot(service: config.keychainNamespace, account: account))
    }

    /// 真实 HTTP 负测：`logoutOk:false` 必须是「未执行登出」——服务端不删会话、不下发清除
    /// cookie，下一次 /me 仍登录；客户端不得据此清本地会话/凭证。随后切到已撤销异常
    /// (`logoutRevokeFailed:true`) 才执行为 ok:true/revoke_failed:true 并真正清本地登录。
    func testQAFixtureLogoutOkFalseKeepsSessionThenRevokeFailedClears() async throws {
        let started = try await startFixture()
        defer { started.server.stop() }
        try await control(
            "/__fixture/scenario",
            json: ["devicePendingPolls": 0],
            baseURL: started.baseURL
        )
        let dir = try TestSupport.makeTempDirectory("qa-fixture-logout")
        defer { TestSupport.cleanup(dir) }
        let config = try XCTUnwrap(AppConfiguration.fixture(
            baseURL: started.baseURL,
            namespace: "qa-logout-\(UUID().uuidString)",
            cacheDirectory: dir
        ))
        let account = "session|\(config.origin.description)"
        let keychain = InMemoryKeychainStore()
        let expectedUser = try JSONDecoder().decode(
            AuthUser.self,
            from: Data(#"{"id":9001,"login":"qa-fixture-user","avatar":"https://avatars.githubusercontent.com/u/9001"}"#.utf8)
        )
        let api = APIClient(configuration: config)
        let store = SessionStore(api: api, keychain: keychain, sleep: { _ in }, now: { Date() })

        await store.loadIdentity()
        XCTAssertEqual(store.phase, .anonymous)
        await store.startDeviceLogin()
        await TestSupport.waitUntil(timeout: 5) { store.phase == .signedIn(expectedUser) }
        XCTAssertEqual(store.phase, .signedIn(expectedUser))
        let token = try XCTUnwrap(api.cookieJar.sessionCookie(for: config.origin)?.value)
        XCTAssertEqual(keychain.snapshot(service: config.keychainNamespace, account: account)?.value, token)

        // 未执行登出：ok:false 且服务端保留会话、不下发清除 cookie。
        try await control(
            "/__fixture/scenario",
            json: ["logoutOk": false],
            baseURL: started.baseURL
        )
        await store.logout()
        XCTAssertEqual(store.phase, .signedIn(expectedUser), "ok:false 不得清本地登录态")
        XCTAssertNotNil(store.logoutError)
        XCTAssertFalse(store.localCredentialCleanupPending)
        XCTAssertEqual(api.cookieJar.sessionCookie(for: config.origin)?.value, token, "不得清本地会话凭证")
        XCTAssertEqual(keychain.snapshot(service: config.keychainNamespace, account: account)?.value, token)

        // 真实 HTTP 证明：紧接着的 /me 仍携带旧 Cookie，且服务端仍返回同一已登录用户。
        await store.loadIdentity()
        XCTAssertEqual(store.phase, .signedIn(expectedUser), "未执行登出后下一次 /me 必须仍有效")
        XCTAssertEqual(api.cookieJar.sessionCookie(for: config.origin)?.value, token)
        XCTAssertEqual(keychain.snapshot(service: config.keychainNamespace, account: account)?.value, token)

        // 已撤销异常（ok:true/revoke_failed:true）：服务端清会话并下发清除 cookie，客户端退出并清本机凭证。
        try await control(
            "/__fixture/scenario",
            json: ["logoutOk": true, "logoutRevokeFailed": true],
            baseURL: started.baseURL
        )
        await store.logout()
        XCTAssertEqual(store.phase, .anonymous)
        XCTAssertNil(store.logoutError)
        XCTAssertNotNil(store.logoutNotice, "revoke_failed 必须给出撤销未确认提示")
        XCTAssertTrue(api.cookieJar.cookies(for: config.origin).isEmpty)
        XCTAssertNil(keychain.snapshot(service: config.keychainNamespace, account: account))

        // 已执行登出后重启/再次 identity：匿名且不携带旧 Cookie。
        let api2 = APIClient(configuration: config)
        let store2 = SessionStore(api: api2, keychain: keychain, sleep: { _ in }, now: { Date() })
        await store2.loadIdentity()
        XCTAssertEqual(store2.phase, .anonymous)
    }
}
#endif

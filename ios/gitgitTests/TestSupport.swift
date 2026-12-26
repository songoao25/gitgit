import Foundation
import Darwin
import XCTest
@testable import gitgit

/// 测试公共设施：只使用 fixture origin + mock transport + 内存 keychain/时钟，
/// 不构造真实 URLSession 网络请求，确保测试期间生产请求计数始终为 0。
enum TestSupport {
    static let fixtureBaseURL = URL(string: "https://fixture.gitgit.test")!
    static let fixtureHost = "fixture.gitgit.test"
    static let productionHost = "gitgit.songsong.win"

    static func makeTempDirectory(_ label: String = "gitgit-test") throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appending(path: "\(label)-\(UUID().uuidString)", directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    static func cleanup(_ url: URL) {
        try? FileManager.default.removeItem(at: url)
    }

    static func makeConfiguration(
        namespace: String = UUID().uuidString,
        cacheRoot: URL? = nil
    ) throws -> (configuration: AppConfiguration, cacheDirectory: URL) {
        let root = try cacheRoot ?? makeTempDirectory("gitgit-fixture-cache")
        guard let configuration = AppConfiguration.fixture(
            baseURL: fixtureBaseURL,
            namespace: namespace,
            cacheDirectory: root
        ) else {
            throw TestSupportError.invalidConfiguration
        }
        return (configuration, root)
    }

    static func makeAPI(
        transport: MockTransport,
        namespace: String = UUID().uuidString,
        cacheRoot: URL? = nil
    ) throws -> (api: APIClient, configuration: AppConfiguration, cacheDirectory: URL) {
        let (configuration, cacheDirectory) = try makeConfiguration(namespace: namespace, cacheRoot: cacheRoot)
        let api = APIClient(configuration: configuration, transport: transport)
        return (api, configuration, cacheDirectory)
    }

    /// 固定时间戳夹具的 `now`（2026-12-25T20:00:00Z），晚于所有正常夹具时间、早于未来反例。
    static let fixedNow = Date(timeIntervalSince1970: 1_798_228_800) // 2026-12-25T20:00:00Z
    static let fixedLastSeenMs = 1_798_070_400_000 // 2026-12-24T00:00:00Z

    /// 生成符合契约的 `pool` / `seed` / `fresh` 夹具。
    /// - pool/seed：非空 items 会补齐到至少 50 条并带合法结构/时间/品质计数；
    ///   `items: []` 保持为空，用于测试空池/空缓存拒绝。
    /// - fresh：不补齐（最多 30 条），允许空数组（负缓存）。
    static func feedJSON(
        source: String,
        generatedAt: String?,
        items: [(fullName: String, stars: Int)],
        padTo: Int = 50
    ) -> String {
        let isPool = source == "pool"
        let isSeed = source == "seed"
        let isFresh = source == "fresh"
        var expanded = items
        if (isPool || isSeed), !expanded.isEmpty, expanded.count < padTo {
            for index in expanded.count..<padTo {
                expanded.append(("filler/pad-\(String(format: "%03d", index))", 1))
            }
        }

        var seenIDs = Set<Int>()
        func uniqueID(_ index: Int) -> Int {
            var id = 1000 + index
            while !seenIDs.insert(id).inserted { id += 1 }
            return id
        }

        func normalizedItem(_ item: (fullName: String, stars: Int), index: Int) -> String {
            let parts = item.fullName.split(separator: "/", maxSplits: 1).map(String.init)
            let name = parts.last ?? item.fullName
            let owner = parts.first ?? ""
            let id = uniqueID(index)
            let base = """
            "id":\(id),"full_name":"\(item.fullName)","name":"\(name)","owner":"\(owner)","avatar":"https://avatars.githubusercontent.com/u/\(id)","description":"fixture description","stars":\(item.stars),"forks":1,"language":"Swift","topics":["swift"],"license":"MIT","created_at":"2026-01-01T00:00:00Z","pushed_at":"2026-12-24T00:00:00Z","default_branch":"main","url":"https://github.com/\(item.fullName)","homepage":"https://example.com/\(name)","channels":["recommend","today"],"hook":"fixture hook","summary":"fixture summary","score":10.0
            """
            if isPool {
                return """
                {\(base),"media_list":[{"t":"img","u":"https://cdn.example.com/\(id).png","k":"shot","w":800,"h":600}],"last_seen":\(fixedLastSeenMs),"enriched_at":"2026-12-20T00:00:00Z","zh_checked_at":"2026-12-20T00:00:00Z","verified_at":"2026-12-20T00:00:00Z","hook_zh":"夹具钩子","summary_zh":"夹具摘要"}
                """
            }
            if isSeed {
                return "{\(base)}"
            }
            // fresh：normalizeRepo 形状，允许未知字段与 null 可选字段。
            return """
            {\(base),"summary":null,"media":null,"install":null,"enriched_at":null,"rank_score":12.5,"source_label":"fresh","media_list":null}
            """
        }

        let itemJSON = expanded.enumerated().map { normalizedItem($1, index: $0) }.joined(separator: ",")
        let generated = generatedAt.map { "\"generated_at\":\"\($0)\"," } ?? ""

        if isPool {
            let count = expanded.count
            return """
            {"schema_version":1,"build_kind":"full","source":"github-actions",\(generated)"count":\(count),"errors":[],"warnings":[],"enriched_count":\(count),"with_media":\(count),"with_demo":0,"items":[\(itemJSON)]}
            """
        }
        if isSeed {
            return "{\"source\":\"seed\",\(generated)\"count\":\(expanded.count),\"items\":[\(itemJSON)]}"
        }
        if isFresh {
            return "{\"source\":\"fresh\",\(generated)\"items\":[\(itemJSON)]}"
        }
        return "{\"source\":\"\(source)\",\(generated)\"items\":[\(itemJSON)]}"
    }

    static func searchJSON(
        totalCount: Int,
        items: [(fullName: String, stars: Int)],
        incomplete: Bool = false
    ) -> String {
        let itemJSON = items.map { item -> String in
            let parts = item.fullName.split(separator: "/", maxSplits: 1).map(String.init)
            let name = parts.last ?? item.fullName
            let owner = parts.first ?? ""
            return """
            {"full_name":"\(item.fullName)","name":"\(name)","owner":"\(owner)","stars":\(item.stars),"forks":1}
            """
        }.joined(separator: ",")
        return """
        {"total_count":\(totalCount),"incomplete_results":\(incomplete),"items":[\(itemJSON)]}
        """
    }

    static func repoDetailJSON(
        fullName: String,
        stars: Int = 1,
        description: String = "detail description",
        topics: [String] = ["swift"]
    ) -> String {
        let parts = fullName.split(separator: "/", maxSplits: 1).map(String.init)
        let name = parts.last ?? fullName
        let owner = parts.first ?? ""
        let topicsJSON = topics.map { "\"\($0)\"" }.joined(separator: ",")
        return """
        {"id":42,"full_name":"\(fullName)","name":"\(name)","owner":{"login":"\(owner)","avatar_url":"https://avatars.githubusercontent.com/u/1"},
         "description":"\(description)","stargazers_count":\(stars),"forks_count":7,"language":"Swift",
         "topics":[\(topicsJSON)],"license":{"spdx_id":"MIT"},"html_url":"https://github.com/\(fullName)",
         "homepage":"https://example.com","default_branch":"main"}
        """
    }

    static func identityJSON(user: (id: Int, login: String)?, configured: Bool = true) -> String {
        guard let user else {
            // 真实 me.js 匿名响应形状：显式 user:null + configured，不含 identity 字段。
            return "{\"configured\":\(configured),\"user\":null,\"starred\":[],\"starred_ok\":true}"
        }
        return """
        {"configured":\(configured),"identity":true,"user":{"id":\(user.id),"login":"\(user.login)"}}
        """
    }

    static func deviceStartJSON(
        deviceCode: String = "device-code-1234567890",
        userCode: String = "ABCD-1234",
        verificationURI: String = "https://github.com/login/device",
        expiresIn: Int = 900,
        interval: Int = 5
    ) -> String {
        """
        {"device_code":"\(deviceCode)","user_code":"\(userCode)","verification_uri":"\(verificationURI)","expires_in":\(expiresIn),"interval":\(interval)}
        """
    }

    static let sessionSetCookie =
        "__Host-gg_session=session-token-abc123; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"
    static let legacyClearCookie =
        "gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"

    @MainActor
    static func waitUntil(
        timeout: TimeInterval = 5,
        _ condition: @escaping @MainActor () -> Bool
    ) async {
        let deadline = Date().addingTimeInterval(timeout)
        while true {
            if condition() { return }
            if Date() >= deadline { return }
            try? await Task.sleep(for: .milliseconds(5))
        }
    }

    static func waitUntilAsync(
        timeout: TimeInterval = 5,
        _ condition: @escaping @Sendable () async -> Bool
    ) async {
        let deadline = Date().addingTimeInterval(timeout)
        while true {
            if await condition() { return }
            if Date() >= deadline { return }
            try? await Task.sleep(for: .milliseconds(5))
        }
    }
}

enum TestSupportError: Error, Sendable {
    case invalidConfiguration
}

struct RecordedRequest: Sendable, Equatable {
    let url: URL
    let method: String
    let headers: [String: String]
    let body: Data?

    init(request: URLRequest) {
        self.url = request.url ?? URL(string: "about:blank")!
        self.method = request.httpMethod ?? "GET"
        self.headers = request.allHTTPHeaderFields ?? [:]
        self.body = request.httpBody
    }

    var host: String { url.host?.lowercased() ?? "" }
    var path: String { url.path }
    var query: String { url.query ?? "" }
    var bodyString: String { String(decoding: body ?? Data(), as: UTF8.self) }
    var bodyJSON: [String: Any] {
        guard let body, let object = try? JSONSerialization.jsonObject(with: body) as? [String: Any] else { return [:] }
        return object
    }

    func header(_ name: String) -> String? {
        headers.first { $0.key.caseInsensitiveCompare(name) == .orderedSame }?.value
    }

    var cookieHeader: String? { header("Cookie") }
}

struct MockResponse: Sendable {
    enum Failure: Sendable {
        case offline
        case cancelled
        case badServerResponse
    }

    let status: Int
    let body: String
    let headers: [String: String]
    let failure: Failure?
    let responseURL: URL?

    init(
        status: Int = 200,
        body: String = "{}",
        headers: [String: String] = ["Content-Type": "application/json"],
        failure: Failure? = nil,
        responseURL: URL? = nil
    ) {
        self.status = status
        self.body = body
        self.headers = headers
        self.failure = failure
        self.responseURL = responseURL
    }

    static func json(_ body: String, status: Int = 200, headers: [String: String] = [:]) -> MockResponse {
        var merged = ["Content-Type": "application/json"]
        merged.merge(headers) { _, new in new }
        return MockResponse(status: status, body: body, headers: merged, failure: nil)
    }

    static func offline() -> MockResponse {
        MockResponse(body: "", headers: [:], failure: .offline)
    }

    static func cancelled() -> MockResponse {
        MockResponse(body: "", headers: [:], failure: .cancelled)
    }
}

/// 记录所有请求并返回可编程响应的 transport；不建立任何真实网络连接。
final class MockTransport: HTTPTransport, @unchecked Sendable {
    typealias Handler = @Sendable (RecordedRequest) async throws -> MockResponse

    private let lock = NSLock()
    private var handler: Handler
    private var recorded: [RecordedRequest] = []

    init(handler: @escaping Handler) {
        self.handler = handler
    }

    convenience init(reply: @escaping @Sendable (RecordedRequest) -> MockResponse) {
        self.init(handler: { request in reply(request) })
    }

    func setHandler(_ handler: @escaping Handler) {
        lock.lock()
        self.handler = handler
        lock.unlock()
    }

    var requests: [RecordedRequest] {
        lock.lock()
        defer { lock.unlock() }
        return recorded
    }

    var productionRequestCount: Int {
        requests.filter {
            $0.host == TestSupport.productionHost || AppConfiguration.isProductionHostAlias($0.host)
        }.count
    }

    var hosts: Set<String> {
        Set(requests.map(\.host))
    }

    private func record(_ item: RecordedRequest) -> Handler {
        lock.lock()
        defer { lock.unlock() }
        recorded.append(item)
        return handler
    }

    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let item = RecordedRequest(request: request)
        if item.host == TestSupport.productionHost || AppConfiguration.isProductionHostAlias(item.host) {
            XCTFail("测试请求不得访问生产主机: \(item.url.absoluteString)")
        }
        let currentHandler = record(item)

        let reply = try await currentHandler(item)
        if let failure = reply.failure {
            switch failure {
            case .offline:
                throw URLError(.notConnectedToInternet)
            case .cancelled:
                throw URLError(.cancelled)
            case .badServerResponse:
                throw URLError(.badServerResponse)
            }
        }
        let response = HTTPURLResponse(
            url: reply.responseURL ?? item.url,
            statusCode: reply.status,
            httpVersion: "HTTP/1.1",
            headerFields: reply.headers
        )!
        return (Data(reply.body.utf8), response)
    }
}

/// 测试用内存 keychain：按 (service, account) 存 Data，验证命名空间与 origin 隔离；
/// 支持按 read/write/delete 注入 I/O 失败（`notFound` 仍按真实状态返回），用于 Keychain
/// 故障下的持久化/清除契约测试。
final class InMemoryKeychainStore: KeychainStore, @unchecked Sendable {
    struct ItemKey: Hashable, Sendable {
        let service: String
        let account: String
    }

    private let lock = NSLock()
    private var storage: [ItemKey: Data] = [:]
    private var failingRead = false
    private var failingWrite = false
    private var failingDelete = false

    /// 注入 I/O 失败：置 true 的操作返回非成功状态；未置位的操作仍正常工作。
    func setFailures(read: Bool = false, write: Bool = false, delete: Bool = false) {
        lock.lock()
        failingRead = read
        failingWrite = write
        failingDelete = delete
        lock.unlock()
    }

    func clearFailures() {
        setFailures()
    }

    func read(service: String, account: String) -> KeychainReadResult {
        lock.lock()
        defer { lock.unlock() }
        if failingRead { return .failure(.readFailed(-1)) }
        guard let data = storage[ItemKey(service: service, account: account)] else { return .notFound }
        return .found(data)
    }

    func write(_ data: Data, service: String, account: String) -> KeychainWriteResult {
        lock.lock()
        defer { lock.unlock() }
        if failingWrite { return .failure(.writeFailed(-2)) }
        storage[ItemKey(service: service, account: account)] = data
        return .written
    }

    func delete(service: String, account: String) -> KeychainDeleteResult {
        lock.lock()
        defer { lock.unlock() }
        if failingDelete { return .failure(.deleteFailed(-3)) }
        let key = ItemKey(service: service, account: account)
        return storage.removeValue(forKey: key) != nil ? .deleted : .notFound
    }

    var keys: [ItemKey] {
        lock.lock()
        defer { lock.unlock() }
        return Array(storage.keys)
    }

    var isEmpty: Bool {
        lock.lock()
        defer { lock.unlock() }
        return storage.isEmpty
    }

    func rawData(service: String, account: String) -> Data? {
        guard case .found(let data) = read(service: service, account: account) else { return nil }
        return data
    }

    func snapshot(service: String, account: String) -> StoredSessionCookie? {
        guard let data = rawData(service: service, account: account) else { return nil }
        return try? JSONDecoder().decode(StoredSessionCookie.self, from: data)
    }

    func hasInvalidationMarker(service: String, account: String) -> Bool {
        guard let data = rawData(service: service, account: account) else { return false }
        return (try? JSONDecoder().decode(InvalidatedSessionMarker.self, from: data)) != nil
    }

    func write(snapshot: StoredSessionCookie, service: String, account: String) {
        let data = try! JSONEncoder().encode(snapshot)
        _ = write(data, service: service, account: account)
    }
}

/// 测试用内存文件失效标记存储：可注入 read/write/remove 故障，并允许「删除失败但覆盖写入
/// 成功」的组合状态，用于复现旧摘要 marker 残留后新登录持久化、随后清除失败再冷启动的路径。
final class InMemoryMarkerFileStore: SessionMarkerFileStore, @unchecked Sendable {
    private let lock = NSLock()
    private var files: [String: Data] = [:]
    private var failingRead = false
    private var failingWrite = false
    private var failingRemove = false

    func setFailures(read: Bool = false, write: Bool = false, remove: Bool = false) {
        lock.lock()
        failingRead = read
        failingWrite = write
        failingRemove = remove
        lock.unlock()
    }

    func clearFailures() {
        setFailures()
    }

    private func key(_ url: URL) -> String {
        url.standardizedFileURL.path
    }

    func exists(at url: URL) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        return files[key(url)] != nil
    }

    func read(_ url: URL) -> Data? {
        lock.lock()
        defer { lock.unlock() }
        if failingRead { return nil }
        return files[key(url)]
    }

    func write(_ data: Data, to url: URL) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        if failingWrite { return false }
        files[key(url)] = data
        return true
    }

    func remove(_ url: URL) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        if failingRemove { return false }
        let key = key(url)
        if files[key] == nil { return true }
        files.removeValue(forKey: key)
        return true
    }

    func marker(at url: URL) -> InvalidatedSessionFileMarker? {
        guard let data = read(url) else { return nil }
        return try? JSONDecoder().decode(InvalidatedSessionFileMarker.self, from: data)
    }

    func store(_ marker: InvalidatedSessionFileMarker, at url: URL) {
        let data = try! JSONEncoder().encode(marker)
        lock.lock()
        files[key(url)] = data
        lock.unlock()
    }
}

/// 可在写入指定会话值之前暂停的 fake Keychain：用于在「读取/构造快照」与「实际落盘」
/// 之间插入登出、新登录或另一轮会话轮换，验证旧代际/旧快照不会晚写覆盖新状态。
/// 每次暂停都在 `pauseWrite` 时（发起暂停任务之前）布防有界 watchdog：到期自动放行并置
/// `didTimeOut`，测试必须断言它未超时，避免失败时无限等待拖死整轮测试。
/// 仅测试使用，不接触真实 Keychain。
final class PausableKeychainStore: KeychainStore, @unchecked Sendable {
    private let condition = NSCondition()
    private let inner = InMemoryKeychainStore()
    private var pauseTarget: String?
    private var paused = false
    private var releaseRequested = false
    private var watchdogFired = false
    private var timedOut = false
    private var armedWatchdogTimeout: TimeInterval = 10
    private var watchdogTask: DispatchWorkItem?
    private var writtenValues: [String] = []

    /// 下一次写入 `value` 对应的会话快照时暂停（只暂停一次），并立即布防有界 watchdog。
    func pauseWrite(forValue value: String, watchdogTimeout: TimeInterval = 10) {
        let task = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.condition.lock()
            self.watchdogFired = true
            self.condition.broadcast()
            self.condition.unlock()
        }
        condition.lock()
        pauseTarget = value
        paused = false
        releaseRequested = false
        watchdogFired = false
        timedOut = false
        armedWatchdogTimeout = watchdogTimeout
        watchdogTask?.cancel()
        watchdogTask = task
        condition.unlock()
        DispatchQueue.global().asyncAfter(deadline: .now() + watchdogTimeout, execute: task)
    }

    /// 测试结束/提前退出时取消尚未触发的 watchdog，避免影响后续用例。
    func cancelPauseWatchdog() {
        condition.lock()
        watchdogTask?.cancel()
        watchdogTask = nil
        condition.unlock()
    }

    var isWritePaused: Bool {
        condition.lock()
        defer { condition.unlock() }
        return paused
    }

    /// watchdog 到期导致 write 被强制放行时为 true；正常释放后应为 false。
    var didTimeOut: Bool {
        condition.lock()
        defer { condition.unlock() }
        return timedOut
    }

    /// 实际落盘完成的会话值（写入在暂停解除之后才算完成）。
    func hasWritten(value: String) -> Bool {
        condition.lock()
        defer { condition.unlock() }
        return writtenValues.contains(value)
    }

    func releasePausedWrite() {
        condition.lock()
        releaseRequested = true
        watchdogTask?.cancel()
        watchdogTask = nil
        condition.broadcast()
        condition.unlock()
    }

    func read(service: String, account: String) -> KeychainReadResult {
        inner.read(service: service, account: account)
    }

    func write(_ data: Data, service: String, account: String) -> KeychainWriteResult {
        let value = (try? JSONDecoder().decode(StoredSessionCookie.self, from: data))?.value
        var shouldPause = false
        condition.lock()
        if let target = pauseTarget, target == value, !paused {
            pauseTarget = nil
            paused = true
            shouldPause = true
        }
        condition.unlock()
        if shouldPause {
            let deadline = Date().addingTimeInterval(armedWatchdogTimeout + 5)
            condition.lock()
            while !releaseRequested && !watchdogFired && Date() < deadline {
                _ = condition.wait(until: min(deadline, Date().addingTimeInterval(0.25)))
            }
            if !releaseRequested {
                timedOut = true
            }
            paused = false
            watchdogTask?.cancel()
            watchdogTask = nil
            condition.broadcast()
            condition.unlock()
        }
        let result = inner.write(data, service: service, account: account)
        if let value, case .written = result {
            condition.lock()
            writtenValues.append(value)
            condition.unlock()
        }
        return result
    }

    func delete(service: String, account: String) -> KeychainDeleteResult {
        inner.delete(service: service, account: account)
    }

    func snapshot(service: String, account: String) -> StoredSessionCookie? {
        inner.snapshot(service: service, account: account)
    }

    func rawData(service: String, account: String) -> Data? {
        inner.rawData(service: service, account: account)
    }

    func write(snapshot: StoredSessionCookie, service: String, account: String) {
        let data = try! JSONEncoder().encode(snapshot)
        _ = write(data, service: service, account: account)
    }
}

/// 可手动推进的测试时钟。
final class TestClock: @unchecked Sendable {
    private let lock = NSLock()
    private var current: Date

    init(_ date: Date = Date(timeIntervalSince1970: 1_800_000_000)) {
        self.current = date
    }

    func now() -> Date {
        lock.lock()
        defer { lock.unlock() }
        return current
    }

    func advance(_ seconds: TimeInterval) {
        lock.lock()
        current = current.addingTimeInterval(seconds)
        lock.unlock()
    }

    var dateProvider: @Sendable () -> Date {
        { [weak self] in self?.now() ?? Date() }
    }
}

/// 可控 sleep：记录每次等待时长，测试可逐次放行；单个 sleep 被取消时只唤醒它自己，
/// 不会影响同一 sleeper 上后续的等待。
final class ManualSleeper: @unchecked Sendable {
    private final class SleepCall: @unchecked Sendable {
        private let lock = NSLock()
        private var continuation: CheckedContinuation<Void, Error>?
        private var outcome: Result<Void, Error>?

        var isPending: Bool {
            lock.lock()
            defer { lock.unlock() }
            return outcome == nil
        }

        func install(_ continuation: CheckedContinuation<Void, Error>) {
            lock.lock()
            if let outcome {
                lock.unlock()
                switch outcome {
                case .success: continuation.resume()
                case .failure(let error): continuation.resume(throwing: error)
                }
                return
            }
            self.continuation = continuation
            lock.unlock()
        }

        func resume(_ result: Result<Void, Error>) {
            lock.lock()
            if outcome != nil {
                lock.unlock()
                return
            }
            outcome = result
            let continuation = continuation
            self.continuation = nil
            lock.unlock()
            guard let continuation else { return }
            switch result {
            case .success: continuation.resume()
            case .failure(let error): continuation.resume(throwing: error)
            }
        }
    }

    private let lock = NSLock()
    private var calls: [SleepCall] = []
    private var durations: [Duration] = []

    private func register(_ call: SleepCall, duration: Duration) {
        lock.lock()
        durations.append(duration)
        calls.append(call)
        lock.unlock()
    }

    func sleep(_ duration: Duration) async throws {
        if Task.isCancelled { throw CancellationError() }
        let call = SleepCall()
        register(call, duration: duration)

        try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
                call.install(continuation)
            }
        } onCancel: {
            call.resume(.failure(CancellationError()))
        }
    }

    var recordedDurations: [Duration] {
        lock.lock()
        defer { lock.unlock() }
        return durations
    }

    var sleepCount: Int { recordedDurations.count }

    @discardableResult
    func resumeNext() -> Bool {
        lock.lock()
        let call = calls.first { $0.isPending }
        lock.unlock()
        guard let call else { return false }
        call.resume(.success(()))
        return true
    }

    func resumeAll(throwing error: Error? = nil) {
        lock.lock()
        let all = calls
        lock.unlock()
        for call in all where call.isPending {
            if let error {
                call.resume(.failure(error))
            } else {
                call.resume(.success(()))
            }
        }
    }

    var closure: @Sendable (Duration) async throws -> Void {
        { [weak self] duration in
            guard let self else { return }
            try await self.sleep(duration)
        }
    }
}

/// 记录第几次调用（用于延迟/乱序 mock 按次序返回不同响应）。
actor CallCounter {
    private var count = 0

    func next() -> Int {
        count += 1
        return count
    }

    var value: Int { count }
}

/// 门控：让指定 mock 响应挂起，直到测试显式 open，用于制造延迟/乱序。
actor AsyncGate {
    private var isOpen = false
    private var waiters: [CheckedContinuation<Void, Never>] = []

    func wait() async {
        if isOpen { return }
        await withCheckedContinuation { continuation in
            waiters.append(continuation)
        }
    }

    func open() {
        isOpen = true
        let pending = waiters
        waiters.removeAll()
        for waiter in pending { waiter.resume() }
    }

    var opened: Bool { isOpen }
}

/// 受控真实 HTTP fixture：只绑定 127.0.0.1 的临时端口，用真实 URLSessionTransport 验证
/// 多 Set-Cookie（含 Expires 逗号）、实际 Cookie 请求头、延迟/乱序响应与清除旧名。
/// 不访问任何外部网络；测试结束必须调用 stop()。
final class LocalHTTPServer: @unchecked Sendable {
    struct Request: Sendable {
        let method: String
        let path: String
        let headers: [String: String]
        let body: String

        var cookieHeader: String? { headers["cookie"] }
    }

    struct Response: Sendable {
        var status: Int = 200
        var headers: [(String, String)] = [("Content-Type", "application/json")]
        var body: String = "{}"

        static func json(_ body: String, status: Int = 200, setCookies: [String] = [], extraHeaders: [(String, String)] = []) -> Response {
            var headers: [(String, String)] = [("Content-Type", "application/json")]
            headers.append(contentsOf: extraHeaders)
            for cookie in setCookies { headers.append(("Set-Cookie", cookie)) }
            return Response(status: status, headers: headers, body: body)
        }
    }

    typealias Handler = @Sendable (Request) async -> Response

    private let listenFD: Int32
    private let handler: Handler
    private let lock = NSLock()
    private var running = true
    private let acceptQueue = DispatchQueue(label: "local-http-accept")
    private let connectionQueue = DispatchQueue(label: "local-http-conn", attributes: .concurrent)
    let port: UInt16

    init(handler: @escaping Handler) throws {
        signal(SIGPIPE, SIG_IGN)
        let fd = socket(AF_INET, SOCK_STREAM, 0)
        guard fd >= 0 else { throw TestSupportError.invalidConfiguration }
        var yes: Int32 = 1
        setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout<Int32>.size))
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = 0
        address.sin_addr = in_addr(s_addr: inet_addr("127.0.0.1"))
        let bindResult = withUnsafePointer(to: &address) { ptr in
            ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) }
        }
        guard bindResult == 0, listen(fd, 16) == 0 else {
            close(fd)
            throw TestSupportError.invalidConfiguration
        }
        var bound = sockaddr_in()
        var length = socklen_t(MemoryLayout<sockaddr_in>.size)
        _ = withUnsafeMutablePointer(to: &bound) { ptr in
            ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { getsockname(fd, $0, &length) }
        }
        self.listenFD = fd
        self.port = UInt16(bigEndian: bound.sin_port)
        self.handler = handler
        acceptQueue.async { [weak self] in self?.acceptLoop() }
    }

    func stop() {
        lock.lock()
        guard running else { lock.unlock(); return }
        running = false
        lock.unlock()
        shutdown(listenFD, SHUT_RDWR)
        close(listenFD)
    }

    deinit { stop() }

    private func isRunning() -> Bool {
        lock.lock(); defer { lock.unlock() }
        return running
    }

    private func acceptLoop() {
        while isRunning() {
            let client = accept(listenFD, nil, nil)
            if client < 0 { break }
            connectionQueue.async { [weak self] in self?.handle(client) }
        }
    }

    private func handle(_ fd: Int32) {
        var yes: Int32 = 1
        setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))

        var buffer = Data()
        let headerTerminator = Data("\r\n\r\n".utf8)
        var headerRange: Range<Data.Index>?
        let deadline = Date().addingTimeInterval(5)
        while Date() < deadline {
            var chunk = [UInt8](repeating: 0, count: 4096)
            let count = read(fd, &chunk, chunk.count)
            if count <= 0 { return }
            buffer.append(contentsOf: chunk[0..<count])
            if let range = buffer.range(of: headerTerminator) {
                headerRange = range
                break
            }
        }
        guard let headerRange else { return }
        let headerData = buffer.subdata(in: buffer.startIndex..<headerRange.lowerBound)
        guard let headerText = String(data: headerData, encoding: .utf8) else { return }
        let lines = headerText.components(separatedBy: "\r\n")
        guard let requestLine = lines.first else { return }
        let parts = requestLine.split(separator: " ")
        guard parts.count >= 2 else { return }
        let method = String(parts[0])
        // Request handlers switch on the path only; drop any query string.
        let path = String(parts[1]).split(separator: "?", maxSplits: 1).first.map(String.init) ?? String(parts[1])
        var headers: [String: String] = [:]
        for line in lines.dropFirst() {
            guard let colon = line.firstIndex(of: ":") else { continue }
            let key = line[..<colon].trimmingCharacters(in: .whitespaces).lowercased()
            let value = line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces)
            headers[key] = value
        }
        let contentLength = Int(headers["content-length"] ?? "") ?? 0
        var bodyData = buffer.subdata(in: headerRange.upperBound..<buffer.endIndex)
        while bodyData.count < contentLength {
            var chunk = [UInt8](repeating: 0, count: 4096)
            let count = read(fd, &chunk, chunk.count)
            if count <= 0 { break }
            bodyData.append(contentsOf: chunk[0..<count])
        }
        let body = String(data: bodyData.prefix(contentLength), encoding: .utf8) ?? ""
        let request = Request(method: method, path: path, headers: headers, body: body)

        let handler = self.handler
        Task.detached {
            let response = await handler(request)
            Self.writeResponse(response, to: fd)
            close(fd)
        }
    }

    private static func writeResponse(_ response: Response, to fd: Int32) {
        var out = "HTTP/1.1 \(response.status) \(reason(response.status))\r\n"
        var hasContentLength = false
        for (key, value) in response.headers {
            if key.caseInsensitiveCompare("Content-Length") == .orderedSame { hasContentLength = true }
            out += "\(key): \(value)\r\n"
        }
        let bodyBytes = Data(response.body.utf8)
        if !hasContentLength { out += "Content-Length: \(bodyBytes.count)\r\n" }
        out += "Connection: close\r\n\r\n"
        var payload = Data(out.utf8)
        payload.append(bodyBytes)
        payload.withUnsafeBytes { raw in
            guard let base = raw.baseAddress else { return }
            var written = 0
            while written < payload.count {
                let n = write(fd, base.advanced(by: written), payload.count - written)
                if n <= 0 { break }
                written += n
            }
        }
    }

    private static func reason(_ status: Int) -> String {
        switch status {
        case 200: return "OK"
        case 302: return "Found"
        case 400: return "Bad Request"
        case 401: return "Unauthorized"
        case 403: return "Forbidden"
        case 404: return "Not Found"
        case 409: return "Conflict"
        case 429: return "Too Many Requests"
        case 500: return "Internal Server Error"
        case 503: return "Service Unavailable"
        default: return "Status"
        }
    }
}

import Foundation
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

    static func feedJSON(
        source: String,
        generatedAt: String?,
        items: [(fullName: String, stars: Int)]
    ) -> String {
        let itemJSON = items.map { item -> String in
            let parts = item.fullName.split(separator: "/", maxSplits: 1).map(String.init)
            let name = parts.last ?? item.fullName
            let owner = parts.first ?? ""
            return """
            {"full_name":"\(item.fullName)","name":"\(name)","owner":"\(owner)","stars":\(item.stars),"forks":1}
            """
        }.joined(separator: ",")
        let generated = generatedAt.map { "\"generated_at\":\"\($0)\"," } ?? ""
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
            return "{\"configured\":\(configured),\"identity\":false,\"user\":null}"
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
        timeout: TimeInterval = 2,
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
        timeout: TimeInterval = 2,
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
        requests.filter { $0.host == TestSupport.productionHost }.count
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
        if item.host == TestSupport.productionHost {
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

/// 测试用内存 keychain：按 (service, account) 存 Data，验证命名空间与 origin 隔离。
final class InMemoryKeychainStore: KeychainStore, @unchecked Sendable {
    struct ItemKey: Hashable, Sendable {
        let service: String
        let account: String
    }

    private let lock = NSLock()
    private var storage: [ItemKey: Data] = [:]

    func read(service: String, account: String) -> Data? {
        lock.lock()
        defer { lock.unlock() }
        return storage[ItemKey(service: service, account: account)]
    }

    func write(_ data: Data, service: String, account: String) {
        lock.lock()
        storage[ItemKey(service: service, account: account)] = data
        lock.unlock()
    }

    func delete(service: String, account: String) {
        lock.lock()
        storage[ItemKey(service: service, account: account)] = nil
        lock.unlock()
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

    func snapshot(service: String, account: String) -> StoredSessionCookie? {
        guard let data = read(service: service, account: account) else { return nil }
        return try? JSONDecoder().decode(StoredSessionCookie.self, from: data)
    }

    func write(snapshot: StoredSessionCookie, service: String, account: String) {
        let data = try! JSONEncoder().encode(snapshot)
        write(data, service: service, account: account)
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
}

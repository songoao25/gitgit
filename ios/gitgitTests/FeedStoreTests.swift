import XCTest
@testable import gitgit

/// 离线 / 接口失败时浏览页的错误态。README 承诺“失败有可重试错误态”，
/// 且 /api/fresh 只是增量补充（服务端契约：上游失败时返回空列表、客户端不弹错）。
/// 这里用 URLProtocol 模拟接口返回，不联网、不写真实 Application Support。
@MainActor
final class FeedStoreTests: XCTestCase {
    private static let seedJSON = """
    {"source":"seed","items":[
      {"full_name":"old/seed","name":"seed","owner":"old","stars":10,"forks":1}
    ]}
    """

    private static let poolJSON = """
    {"source":"pool","items":[
      {"full_name":"pool/one","name":"one","owner":"pool","stars":100,"forks":2},
      {"full_name":"pool/two","name":"two","owner":"pool","stars":50,"forks":1}
    ]}
    """

    private static let freshJSON = """
    {"source":"fresh","items":[
      {"full_name":"fresh/new","name":"new","owner":"fresh","stars":500,"forks":5}
    ]}
    """

    private static let offlineMessage = "网络不可用，请检查网络后重试。"

    /// 建一个隔离的 FeedStore：seed 与 cache 都在临时目录，网络请求走 StubURLProtocol。
    private func makeStore(
        seed: String? = nil,
        pool: StubURLProtocol.Reply,
        fresh: StubURLProtocol.Reply
    ) throws -> (store: FeedStore, dir: URL) {
        let dir = FileManager.default.temporaryDirectory
            .appending(path: "feedstore-tests-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let seedURL = dir.appending(path: "seed.json")
        if let seed {
            try Data(seed.utf8).write(to: seedURL)
        }
        StubURLProtocol.install(pool: pool, fresh: fresh)

        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [StubURLProtocol.self]
        configuration.httpCookieStorage = nil
        configuration.httpShouldSetCookies = false
        let session = URLSession(configuration: configuration)
        let api = APIClient(
            baseURL: URL(string: "https://gitgit.songsong.win")!,
            session: session
        )
        let store = FeedStore(
            api: api,
            cacheURL: dir.appending(path: "cache.json"),
            seedURL: seedURL
        )
        return (store, dir)
    }

    private func cleanup(_ dir: URL) {
        StubURLProtocol.reset()
        try? FileManager.default.removeItem(at: dir)
    }

    func testOfflineStartWithSeedKeepsContentAndShowsRetryableError() async throws {
        let (store, dir) = try makeStore(
            seed: Self.seedJSON,
            pool: .offline(),
            fresh: .offline()
        )
        defer { cleanup(dir) }

        await store.start()

        XCTAssertEqual(store.items.map(\.fullName), ["old/seed"])
        XCTAssertEqual(store.source, .seed)
        XCTAssertEqual(store.errorMessage, Self.offlineMessage)
        XCTAssertNil(store.lastUpdatedAt, "两条请求都失败时不能把刷新时间更新成现在")
    }

    func testPoolFailureWithFreshSuccessStillSurfacesErrorAndKeepsFresh() async throws {
        let (store, dir) = try makeStore(
            seed: Self.seedJSON,
            pool: .offline(),
            fresh: .json(status: 200, body: Self.freshJSON)
        )
        defer { cleanup(dir) }

        await store.start()

        XCTAssertEqual(store.items.map(\.fullName), ["fresh/new", "old/seed"])
        XCTAssertEqual(store.errorMessage, Self.offlineMessage)
        XCTAssertEqual(store.source, .seed)
        XCTAssertNil(store.lastUpdatedAt)
    }

    func testFreshFailureIsSilentWhenPoolSucceeds() async throws {
        let (store, dir) = try makeStore(
            seed: Self.seedJSON,
            pool: .json(status: 200, body: Self.poolJSON),
            fresh: .offline()
        )
        defer { cleanup(dir) }

        await store.start()

        XCTAssertEqual(store.items.map(\.fullName), ["pool/one", "pool/two"])
        XCTAssertEqual(store.source, .live)
        XCTAssertNil(store.errorMessage, "/api/fresh 只是增量补充，单独失败不打扰用户")
        XCTAssertNotNil(store.lastUpdatedAt)
    }

    func testRetryAfterFailureClearsErrorAndUpdatesFeed() async throws {
        let (store, dir) = try makeStore(
            seed: Self.seedJSON,
            pool: .offline(),
            fresh: .offline()
        )
        defer { cleanup(dir) }

        await store.start()
        XCTAssertEqual(store.errorMessage, Self.offlineMessage)

        StubURLProtocol.install(
            pool: .json(status: 200, body: Self.poolJSON),
            fresh: .json(status: 200, body: Self.freshJSON)
        )
        await store.refresh()

        XCTAssertEqual(store.items.map(\.fullName), ["fresh/new", "pool/one", "pool/two"])
        XCTAssertEqual(store.source, .live)
        XCTAssertNil(store.errorMessage)
        XCTAssertNotNil(store.lastUpdatedAt)
    }

    func testFirstLaunchFailureShowsErrorState() async throws {
        let (store, dir) = try makeStore(
            seed: nil,
            pool: .offline(),
            fresh: .offline()
        )
        defer { cleanup(dir) }

        await store.start()

        XCTAssertTrue(store.items.isEmpty)
        XCTAssertEqual(store.errorMessage, Self.offlineMessage)
        XCTAssertNil(store.lastUpdatedAt)
    }
}

/// 把 /feed.json 与 /api/fresh 的响应映射成固定结果；测试不联网。
private final class StubURLProtocol: URLProtocol {
    struct Reply: Sendable {
        let status: Int?
        let body: Data
        let offline: Bool

        static func offline() -> Reply {
            Reply(status: nil, body: Data(), offline: true)
        }

        static func json(status: Int, body: String) -> Reply {
            Reply(status: status, body: Data(body.utf8), offline: false)
        }
    }

    private static let lock = NSLock()
    nonisolated(unsafe) private static var handler: (@Sendable (URL) -> Reply)?

    static func install(pool: Reply, fresh: Reply) {
        let handler: @Sendable (URL) -> Reply = { url in
            switch url.path {
            case "/feed.json": return pool
            case "/api/fresh": return fresh
            default: return .json(status: 404, body: #"{"error":"github"}"#)
            }
        }
        lock.lock()
        Self.handler = handler
        lock.unlock()
    }

    static func reset() {
        lock.lock()
        handler = nil
        lock.unlock()
    }

    private static func currentHandler() -> (@Sendable (URL) -> Reply)? {
        lock.lock()
        defer { lock.unlock() }
        return handler
    }

    override class func canInit(with request: URLRequest) -> Bool { true }

    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        guard let url = request.url, let handler = Self.currentHandler() else {
            client?.urlProtocol(self, didFailWithError: URLError(.badServerResponse))
            return
        }
        let reply = handler(url)
        if reply.offline {
            client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
            return
        }
        let response = HTTPURLResponse(
            url: url,
            statusCode: reply.status ?? 500,
            httpVersion: "HTTP/1.1",
            headerFields: ["Content-Type": "application/json"]
        )!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        if !reply.body.isEmpty {
            client?.urlProtocol(self, didLoad: reply.body)
        }
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}

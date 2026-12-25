import XCTest
@testable import gitgit

/// 离线 / 接口失败 / 空数据 / 旧快照 / 恢复时浏览页的状态。
/// 所有请求都走 fixture origin 的 MockTransport，不联网、不写真实缓存/keychain。
@MainActor
final class FeedStoreTests: XCTestCase {
    private static let seedTime = "2026-12-25T14:22:00.490Z"
    private static let cacheTime = "2026-12-25T16:00:00.000Z"
    private static let olderTime = "2026-12-25T15:00:00.000Z"
    private static let newerTime = "2026-12-25T17:00:00.000Z"
    private static let freshTime = "2026-12-25T18:00:00.000Z"

    private static let seedJSON = TestSupport.feedJSON(
        source: "seed",
        generatedAt: seedTime,
        items: [("old/seed", 10)]
    )
    private static let poolJSON = TestSupport.feedJSON(
        source: "pool",
        generatedAt: newerTime,
        items: [("pool/one", 100), ("pool/two", 50)]
    )
    private static let freshJSON = TestSupport.feedJSON(
        source: "fresh",
        generatedAt: freshTime,
        items: [("fresh/new", 500)]
    )
    private static let offlineMessage = "网络不可用，请检查网络后重试。"

    private func router(pool: MockResponse, fresh: MockResponse) -> @Sendable (RecordedRequest) -> MockResponse {
        { request in
            switch request.path {
            case "/feed.json": return pool
            case "/api/fresh": return fresh
            default: return .json(#"{"error":"bad path"}"#, status: 404)
            }
        }
    }

    private func makeHarness(
        seed: String? = nil,
        cache: String? = nil,
        pool: MockResponse,
        fresh: MockResponse
    ) throws -> (store: FeedStore, transport: MockTransport, dir: URL, configuration: AppConfiguration) {
        let dir = try TestSupport.makeTempDirectory("feedstore-tests")
        let transport = MockTransport(reply: router(pool: pool, fresh: fresh))
        let (api, configuration, _) = try TestSupport.makeAPI(transport: transport, cacheRoot: dir)
        let seedURL = dir.appending(path: "seed.json")
        if let seed { try Data(seed.utf8).write(to: seedURL) }
        if let cache {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try Data(cache.utf8).write(to: configuration.feedCacheURL)
        }
        let store = FeedStore(api: api, seedURL: seedURL)
        return (store, transport, dir, configuration)
    }

    private func expectedDate(_ raw: String) throws -> Date {
        try XCTUnwrap(FeedStore.parseGeneratedAt(raw))
    }

    private func assertOnlyFixtureRequests(_ transport: MockTransport) {
        XCTAssertEqual(transport.productionRequestCount, 0)
        XCTAssertTrue(transport.hosts.isSubset(of: [TestSupport.fixtureHost]), "unexpected hosts: \(transport.hosts)")
    }

    // MARK: - Failure preserves content and real timestamp

    func testOfflineStartWithSeedKeepsContentAndRealTimestamp() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .offline(), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["old/seed"])
        XCTAssertEqual(h.store.source, .seed)
        XCTAssertEqual(h.store.errorMessage, Self.offlineMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))
        XCTAssertFalse(FileManager.default.fileExists(atPath: h.configuration.feedCacheURL.path))
        assertOnlyFixtureRequests(h.transport)
    }

    func testPoolEmpty200WithFreshFailureKeepsCacheAndRealTimestamp() async throws {
        let cacheJSON = TestSupport.feedJSON(
            source: "pool",
            generatedAt: Self.cacheTime,
            items: [("cached/one", 200)]
        )
        let emptyPool = TestSupport.feedJSON(source: "pool", generatedAt: Self.newerTime, items: [])
        let h = try makeHarness(cache: cacheJSON, pool: .json(emptyPool), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["cached/one"])
        XCTAssertEqual(h.store.source, .cache)
        XCTAssertNotNil(h.store.errorMessage, "主源 200 但 items=[] 不能当刷新成功")
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.cacheTime), "失败必须保留真实更新时间，不能改成 now")
        XCTAssertEqual(try Data(contentsOf: h.configuration.feedCacheURL), Data(cacheJSON.utf8))
        assertOnlyFixtureRequests(h.transport)
    }

    func testPoolEmpty200WithFreshSuccessStillShowsErrorAndKeepsTimestamp() async throws {
        let cacheJSON = TestSupport.feedJSON(
            source: "pool",
            generatedAt: Self.cacheTime,
            items: [("cached/one", 200)]
        )
        let emptyPool = TestSupport.feedJSON(source: "pool", generatedAt: Self.newerTime, items: [])
        let h = try makeHarness(cache: cacheJSON, pool: .json(emptyPool), fresh: .json(Self.freshJSON))
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["fresh/new", "cached/one"])
        XCTAssertNotNil(h.store.errorMessage)
        XCTAssertEqual(h.store.source, .cache)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.cacheTime))
    }

    func testPoolBadJSONKeepsContentAndShowsDecodingError() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .json("{not json"), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["old/seed"])
        XCTAssertEqual(h.store.errorMessage, APIError.decoding.message)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))
    }

    func testPoolItemMissingFullNameIsRejectedAsBadData() async throws {
        let badPool = """
        {"source":"pool","generated_at":"\(Self.newerTime)","items":[{"name":"no-full-name","stars":5}]}
        """
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(badPool), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["old/seed"])
        XCTAssertEqual(h.store.errorMessage, APIError.decoding.message)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))
    }

    func testPoolWithoutGeneratedAtIsRejected() async throws {
        let unversioned = TestSupport.feedJSON(
            source: "pool",
            generatedAt: nil,
            items: [("pool/one", 100)]
        )
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(unversioned), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["old/seed"])
        XCTAssertNotNil(h.store.errorMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))
        XCTAssertEqual(h.store.source, .seed)
    }

    // MARK: - Stale snapshot and recovery

    func testStaleSnapshotDoesNotOverwriteNewerCacheThenRecoverySucceeds() async throws {
        let cacheJSON = TestSupport.feedJSON(
            source: "pool",
            generatedAt: Self.cacheTime,
            items: [("cached/newer", 300)]
        )
        let stalePool = TestSupport.feedJSON(
            source: "pool",
            generatedAt: Self.olderTime,
            items: [("pool/older", 100)]
        )
        let h = try makeHarness(cache: cacheJSON, pool: .json(stalePool), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["cached/newer"], "迟到旧快照不能覆盖较新缓存")
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.cacheTime))
        XCTAssertEqual(h.store.source, .cache)
        XCTAssertNotNil(h.store.errorMessage)
        XCTAssertEqual(try Data(contentsOf: h.configuration.feedCacheURL), Data(cacheJSON.utf8))

        // 恢复：主源返回更新版本后清错、切 live、写缓存。
        let recoveredPool = TestSupport.feedJSON(
            source: "pool",
            generatedAt: Self.newerTime,
            items: [("pool/recovered", 400)]
        )
        h.transport.setHandler(router(pool: .json(recoveredPool), fresh: .offline()))
        await h.store.refresh()

        XCTAssertEqual(h.store.items.map(\.fullName), ["pool/recovered"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertNil(h.store.errorMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.newerTime))
        XCTAssertEqual(try Data(contentsOf: h.configuration.feedCacheURL), Data(recoveredPool.utf8))
        assertOnlyFixtureRequests(h.transport)
    }

    func testEqualGeneratedAtIsAcceptedAsIdempotentSuccess() async throws {
        let cacheJSON = TestSupport.feedJSON(
            source: "pool",
            generatedAt: Self.cacheTime,
            items: [("cached/one", 200)]
        )
        let poolJSON = TestSupport.feedJSON(
            source: "pool",
            generatedAt: Self.cacheTime,
            items: [("pool/same-version", 250)]
        )
        let h = try makeHarness(cache: cacheJSON, pool: .json(poolJSON), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["pool/same-version"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertNil(h.store.errorMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.cacheTime))
    }

    func testPoolFailurePreservesPreviousLiveFeedAndTimestamp() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(Self.poolJSON), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()
        XCTAssertEqual(h.store.source, .live)
        let liveTimestamp = try XCTUnwrap(h.store.lastUpdatedAt)

        h.transport.setHandler(router(pool: .offline(), fresh: .offline()))
        await h.store.refresh()

        XCTAssertEqual(h.store.items.map(\.fullName), ["pool/one", "pool/two"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertEqual(h.store.lastUpdatedAt, liveTimestamp)
        XCTAssertEqual(h.store.errorMessage, Self.offlineMessage)
    }

    // MARK: - Success / fresh semantics

    func testFreshFailureIsSilentWhenPoolSucceedsAndTimestampComesFromPool() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(Self.poolJSON), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["pool/one", "pool/two"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertNil(h.store.errorMessage, "/api/fresh 只是增量补充，单独失败不打扰用户")
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.newerTime), "更新时间应来自主源 generated_at")
    }

    func testPoolFailureWithFreshSuccessStillSurfacesErrorAndKeepsFresh() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .offline(), fresh: .json(Self.freshJSON))
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["fresh/new", "old/seed"])
        XCTAssertEqual(h.store.errorMessage, Self.offlineMessage)
        XCTAssertEqual(h.store.source, .seed)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))
    }

    func testPoolSuccessMergesFreshAndSavesRawPoolCache() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(Self.poolJSON), fresh: .json(Self.freshJSON))
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["fresh/new", "pool/one", "pool/two"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertNil(h.store.errorMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.newerTime))
        let cached = try Data(contentsOf: h.configuration.feedCacheURL)
        XCTAssertEqual(cached, Data(Self.poolJSON.utf8), "缓存只存主源原始快照，不混入 fresh")
        assertOnlyFixtureRequests(h.transport)
    }

    func testFirstLaunchFailureShowsErrorState() async throws {
        let h = try makeHarness(seed: nil, pool: .offline(), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertTrue(h.store.items.isEmpty)
        XCTAssertEqual(h.store.errorMessage, Self.offlineMessage)
        XCTAssertNil(h.store.lastUpdatedAt)
        XCTAssertEqual(h.store.source, .none)
    }

    func testCorruptCacheFallsBackToSeed() async throws {
        let h = try makeHarness(seed: Self.seedJSON, cache: "{broken cache", pool: .offline(), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["old/seed"])
        XCTAssertEqual(h.store.source, .seed)
        XCTAssertEqual(h.store.errorMessage, Self.offlineMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))
    }

    func testCacheWithEmptyItemsFallsBackToSeed() async throws {
        let emptyCache = TestSupport.feedJSON(source: "pool", generatedAt: Self.cacheTime, items: [])
        let h = try makeHarness(seed: Self.seedJSON, cache: emptyCache, pool: .offline(), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["old/seed"])
        XCTAssertEqual(h.store.source, .seed)
    }

    func testRetryAfterFailureClearsErrorAndUpdatesFeed() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .offline(), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()
        XCTAssertEqual(h.store.errorMessage, Self.offlineMessage)

        h.transport.setHandler(router(pool: .json(Self.poolJSON), fresh: .json(Self.freshJSON)))
        await h.store.refresh()

        XCTAssertEqual(h.store.items.map(\.fullName), ["fresh/new", "pool/one", "pool/two"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertNil(h.store.errorMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.newerTime))
    }

    func testParseGeneratedAtSupportsFractionalAndPlainISO8601() {
        XCTAssertNotNil(FeedStore.parseGeneratedAt("2026-12-25T14:22:00.490Z"))
        XCTAssertNotNil(FeedStore.parseGeneratedAt("2026-12-25T14:22:00Z"))
        XCTAssertNil(FeedStore.parseGeneratedAt(nil))
        XCTAssertNil(FeedStore.parseGeneratedAt(""))
        XCTAssertNil(FeedStore.parseGeneratedAt("not-a-date"))
    }
}

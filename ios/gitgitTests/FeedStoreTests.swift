import XCTest
@testable import gitgit

/// 离线 / 接口失败 / 坏池 / 截断池 / 未来时间 / 旧快照 / 缓存与 seed 选择 /
/// fresh 合并契约的浏览页状态。所有请求走 fixture origin 的 MockTransport，不联网。
@MainActor
final class FeedStoreTests: XCTestCase {
    private static let seedTime = "2026-12-25T14:22:00.490Z"
    private static let cacheTime = "2026-12-25T16:00:00.000Z"
    private static let olderTime = "2026-12-25T15:00:00.000Z"
    private static let newerTime = "2026-12-25T17:00:00.000Z"
    private static let freshTime = "2026-12-25T18:00:00.000Z"
    private static let futureTime = "2026-12-25T20:30:00.000Z" // fixedNow + 30min
    private static let offlineMessage = "网络不可用，请检查网络后重试。"

    private static let seedJSON = TestSupport.feedJSON(
        source: "seed", generatedAt: seedTime, items: [("old/seed", 10)]
    )
    private static let poolJSON = TestSupport.feedJSON(
        source: "pool", generatedAt: newerTime, items: [("pool/one", 100), ("pool/two", 50)]
    )
    private static let freshJSON = TestSupport.feedJSON(
        source: "fresh", generatedAt: freshTime, items: [("fresh/new", 500)]
    )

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
        let store = FeedStore(api: api, seedURL: seedURL, now: { TestSupport.fixedNow })
        return (store, transport, dir, configuration)
    }

    private func expectedDate(_ raw: String) throws -> Date {
        try XCTUnwrap(FeedStore.parseGeneratedAt(raw))
    }

    private func named(_ h: (store: FeedStore, transport: MockTransport, dir: URL, configuration: AppConfiguration)) -> [String] {
        h.store.items.map(\.fullName).filter { !$0.hasPrefix("filler/") }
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

        XCTAssertEqual(named(h), ["old/seed"])
        XCTAssertEqual(h.store.items.count, 50)
        XCTAssertEqual(h.store.source, .seed)
        XCTAssertEqual(h.store.errorMessage, Self.offlineMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))
        XCTAssertFalse(FileManager.default.fileExists(atPath: h.configuration.feedCacheURL.path))
        assertOnlyFixtureRequests(h.transport)
    }

    func testPoolEmpty200WithFreshFailureKeepsCacheAndRealTimestamp() async throws {
        let cacheJSON = TestSupport.feedJSON(source: "pool", generatedAt: Self.cacheTime, items: [("cached/one", 200)])
        let emptyPool = TestSupport.feedJSON(source: "pool", generatedAt: Self.newerTime, items: [])
        let h = try makeHarness(cache: cacheJSON, pool: .json(emptyPool), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["cached/one"])
        XCTAssertEqual(h.store.source, .cache)
        XCTAssertNotNil(h.store.errorMessage, "主源 200 但 items=[] 不能当刷新成功")
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.cacheTime))
        XCTAssertEqual(try Data(contentsOf: h.configuration.feedCacheURL), Data(cacheJSON.utf8))
        assertOnlyFixtureRequests(h.transport)
    }

    func testPoolEmpty200WithFreshSuccessStillShowsErrorAndKeepsTimestamp() async throws {
        let cacheJSON = TestSupport.feedJSON(source: "pool", generatedAt: Self.cacheTime, items: [("cached/one", 200)])
        let emptyPool = TestSupport.feedJSON(source: "pool", generatedAt: Self.newerTime, items: [])
        let h = try makeHarness(cache: cacheJSON, pool: .json(emptyPool), fresh: .json(Self.freshJSON))
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["fresh/new", "cached/one"])
        XCTAssertNotNil(h.store.errorMessage)
        XCTAssertEqual(h.store.source, .cache)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.cacheTime))
    }

    func testPoolBadJSONKeepsContentAndShowsDecodingError() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .json("{not json"), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["old/seed"])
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

        XCTAssertEqual(named(h), ["old/seed"])
        XCTAssertEqual(h.store.errorMessage, APIError.decoding.message)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))
    }

    func testTruncatedPoolAndCountMismatchAreRejectedAndKeepGoodPool() async throws {
        let truncated = TestSupport.feedJSON(
            source: "pool", generatedAt: Self.newerTime,
            items: [("bad/one", 1), ("bad/two", 2)], padTo: 10
        )
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(truncated), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }
        await h.store.start()
        XCTAssertEqual(named(h), ["old/seed"], "10 条截断池不能替换 50+ 条好池")
        XCTAssertNotNil(h.store.errorMessage)
        XCTAssertEqual(h.store.source, .seed)

        // count 与 items 不一致
        let good = TestSupport.feedJSON(source: "pool", generatedAt: Self.newerTime, items: [("pool/one", 100)])
        let badCount = good.replacingOccurrences(of: "\"count\":50", with: "\"count\":49")
        h.transport.setHandler(router(pool: .json(badCount), fresh: .offline()))
        await h.store.refresh()
        XCTAssertEqual(named(h), ["old/seed"])
        XCTAssertNotNil(h.store.errorMessage)
    }

    func testMalformedItemOrDuplicateOrOwnerMismatchRejectsWholePool() async throws {
        let good = TestSupport.feedJSON(source: "pool", generatedAt: Self.newerTime, items: [("pool/one", 100)])
        let cases: [(String, String)] = [
            ("owner mismatch", good.replacingOccurrences(of: "\"owner\":\"pool\"", with: "\"owner\":\"evil\"")),
            ("duplicate name", good.replacingOccurrences(of: "\"filler/pad-049\"", with: "\"pool/one\"")),
            ("bad stars", good.replacingOccurrences(of: "\"stars\":100", with: "\"stars\":-5")),
            ("bad full_name", good.replacingOccurrences(of: "\"full_name\":\"pool/one\"", with: "\"full_name\":\"pool/one/extra\""))
        ]
        for (label, badJSON) in cases {
            let h = try makeHarness(seed: Self.seedJSON, pool: .json(badJSON), fresh: .offline())
            defer { TestSupport.cleanup(h.dir) }
            await h.store.start()
            XCTAssertEqual(named(h), ["old/seed"], "\(label) 应整池拒绝并保留旧数据")
            XCTAssertNotNil(h.store.errorMessage, label)
            XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime), label)
            XCTAssertFalse(FileManager.default.fileExists(atPath: h.configuration.feedCacheURL.path), label)
        }
    }

    func testPoolWithoutGeneratedAtIsRejected() async throws {
        let unversioned = TestSupport.feedJSON(source: "pool", generatedAt: nil, items: [("pool/one", 100)])
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(unversioned), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["old/seed"])
        XCTAssertNotNil(h.store.errorMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))
        XCTAssertEqual(h.store.source, .seed)
    }

    // MARK: - Future timestamp must not poison adopted version

    func testFutureGeneratedAtIsRejectedThenNormalPoolRecovers() async throws {
        let futurePool = TestSupport.feedJSON(
            source: "pool", generatedAt: Self.futureTime, items: [("future/repo", 999)]
        )
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(futurePool), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }
        await h.store.start()
        XCTAssertEqual(named(h), ["old/seed"], "超前 generated_at 的主源必须被拒绝")
        XCTAssertNotNil(h.store.errorMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))

        // 后续正常池必须能恢复，证明未来时间没有写入 adoptedGeneratedAt。
        h.transport.setHandler(router(pool: .json(Self.poolJSON), fresh: .offline()))
        await h.store.refresh()
        XCTAssertEqual(named(h), ["pool/one", "pool/two"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertNil(h.store.errorMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.newerTime))
        XCTAssertEqual(try Data(contentsOf: h.configuration.feedCacheURL), Data(Self.poolJSON.utf8))
    }

    func testLowQualityShellPoolIsRejectedAndRecoverySucceeds() async throws {
        // 420 条但没有 summary/media_list 的“空壳池”不满足品质硬下限。
        let shell = Self.shellPoolJSON(count: 50, generatedAt: Self.newerTime)
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(shell), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }
        await h.store.start()
        XCTAssertEqual(named(h), ["old/seed"])
        XCTAssertNotNil(h.store.errorMessage)

        h.transport.setHandler(router(pool: .json(Self.poolJSON), fresh: .offline()))
        await h.store.refresh()
        XCTAssertEqual(h.store.source, .live)
        XCTAssertEqual(named(h), ["pool/one", "pool/two"])
    }

    private static func shellPoolJSON(count: Int, generatedAt: String) -> String {
        let items = (0..<count).map { index in
            "{\"id\":\(index + 1),\"full_name\":\"shell/r\(index)\",\"name\":\"r\(index)\",\"owner\":\"shell\",\"stars\":1,\"forks\":0}"
        }.joined(separator: ",")
        return """
        {"schema_version":1,"generated_at":"\(generatedAt)","count":\(count),"errors":[],"enriched_count":0,"with_media":0,"with_demo":0,"items":[\(items)]}
        """
    }

    // MARK: - Stale snapshot and recovery

    func testStaleSnapshotDoesNotOverwriteNewerCacheThenRecoverySucceeds() async throws {
        let cacheJSON = TestSupport.feedJSON(source: "pool", generatedAt: Self.cacheTime, items: [("cached/newer", 300)])
        let stalePool = TestSupport.feedJSON(source: "pool", generatedAt: Self.olderTime, items: [("pool/older", 100)])
        let h = try makeHarness(cache: cacheJSON, pool: .json(stalePool), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["cached/newer"], "迟到旧快照不能覆盖较新缓存")
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.cacheTime))
        XCTAssertEqual(h.store.source, .cache)
        XCTAssertNotNil(h.store.errorMessage)
        XCTAssertEqual(try Data(contentsOf: h.configuration.feedCacheURL), Data(cacheJSON.utf8))

        let recoveredPool = TestSupport.feedJSON(source: "pool", generatedAt: Self.newerTime, items: [("pool/recovered", 400)])
        h.transport.setHandler(router(pool: .json(recoveredPool), fresh: .offline()))
        await h.store.refresh()

        XCTAssertEqual(named(h), ["pool/recovered"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertNil(h.store.errorMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.newerTime))
        XCTAssertEqual(try Data(contentsOf: h.configuration.feedCacheURL), Data(recoveredPool.utf8))
        assertOnlyFixtureRequests(h.transport)
    }

    func testEqualGeneratedAtIsAcceptedAsIdempotentSuccess() async throws {
        let cacheJSON = TestSupport.feedJSON(source: "pool", generatedAt: Self.cacheTime, items: [("cached/one", 200)])
        let poolJSON = TestSupport.feedJSON(source: "pool", generatedAt: Self.cacheTime, items: [("pool/same-version", 250)])
        let h = try makeHarness(cache: cacheJSON, pool: .json(poolJSON), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["pool/same-version"])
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

        XCTAssertEqual(named(h), ["pool/one", "pool/two"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertEqual(h.store.lastUpdatedAt, liveTimestamp)
        XCTAssertEqual(h.store.errorMessage, Self.offlineMessage)
    }

    // MARK: - cache vs seed selection

    func testOlderCacheDoesNotBeatNewerBundledSeed() async throws {
        let cacheJSON = TestSupport.feedJSON(source: "pool", generatedAt: Self.cacheTime, items: [("cached/old", 1)])
        let newerSeed = TestSupport.feedJSON(source: "seed", generatedAt: Self.freshTime, items: [("seed/new", 2)])
        let h = try makeHarness(seed: newerSeed, cache: cacheJSON, pool: .offline(), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["seed/new"], "比新打包 seed 旧的 cache 不能压住 seed")
        XCTAssertEqual(h.store.source, .seed)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.freshTime))
    }

    func testFutureCacheIsRejectedAndDoesNotPoisonAdopted() async throws {
        let futureCache = TestSupport.feedJSON(source: "pool", generatedAt: Self.futureTime, items: [("future/cache", 1)])
        let h = try makeHarness(seed: Self.seedJSON, cache: futureCache, pool: .offline(), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()
        XCTAssertEqual(named(h), ["old/seed"], "未来时间的缓存必须回退 seed")
        XCTAssertEqual(h.store.source, .seed)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))

        h.transport.setHandler(router(pool: .json(Self.poolJSON), fresh: .offline()))
        await h.store.refresh()
        XCTAssertEqual(h.store.source, .live)
        XCTAssertEqual(self.named(h), ["pool/one", "pool/two"])
    }

    // MARK: - Success / fresh semantics

    func testFreshFailureIsSilentWhenPoolSucceedsAndTimestampComesFromPool() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(Self.poolJSON), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["pool/one", "pool/two"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertNil(h.store.errorMessage, "/api/fresh 只是增量补充，单独失败不打扰用户")
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.newerTime))
    }

    func testPoolFailureWithFreshSuccessStillSurfacesErrorAndKeepsFresh() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .offline(), fresh: .json(Self.freshJSON))
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["fresh/new", "old/seed"])
        XCTAssertEqual(h.store.errorMessage, Self.offlineMessage)
        XCTAssertEqual(h.store.source, .seed)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))
    }

    func testPoolSuccessMergesFreshAndSavesRawPoolCache() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(Self.poolJSON), fresh: .json(Self.freshJSON))
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["fresh/new", "pool/one", "pool/two"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertNil(h.store.errorMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.newerTime))
        let cached = try Data(contentsOf: h.configuration.feedCacheURL)
        XCTAssertEqual(cached, Data(Self.poolJSON.utf8), "缓存只存主源原始快照，不混入 fresh")
        assertOnlyFixtureRequests(h.transport)
    }

    func testFreshSameNameNeverOverridesTrustedBase() async throws {
        let pool = TestSupport.feedJSON(
            source: "pool", generatedAt: Self.newerTime,
            items: [("same/repo", 100), ("pool/one", 50)]
        )
        let fresh = TestSupport.feedJSON(
            source: "fresh", generatedAt: Self.freshTime,
            items: [("same/repo", 999), ("fresh/new", 500)]
        )
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(pool), fresh: .json(fresh))
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["fresh/new", "same/repo", "pool/one"])
        XCTAssertEqual(h.store.items.first { $0.fullName.lowercased() == "same/repo" }?.stars, 100,
                       "同名 fresh 不能覆盖可信主源条目")

        // 仅大小写不同的同名 fresh 也不能覆盖/产生重复卡片。
        let caseVariant = TestSupport.feedJSON(
            source: "fresh", generatedAt: Self.freshTime,
            items: [("SAME/REPO", 888)]
        )
        h.transport.setHandler(router(pool: .json(pool), fresh: .json(caseVariant)))
        await h.store.refresh()
        XCTAssertEqual(named(h), ["same/repo", "pool/one"])
        XCTAssertEqual(h.store.items.first { $0.fullName.lowercased() == "same/repo" }?.stars, 100)
    }

    func testStaleOrMalformedFreshIsSilentlyIgnored() async throws {
        let staleFresh = TestSupport.feedJSON(source: "fresh", generatedAt: Self.olderTime, items: [("fresh/stale", 1)])
        let h = try makeHarness(seed: Self.seedJSON, pool: .json(Self.poolJSON), fresh: .json(staleFresh))
        defer { TestSupport.cleanup(h.dir) }
        await h.store.start()
        XCTAssertEqual(named(h), ["pool/one", "pool/two"], "比主源旧的 fresh 不合并")
        XCTAssertNil(h.store.errorMessage)

        let futureFresh = TestSupport.feedJSON(source: "fresh", generatedAt: Self.futureTime, items: [("fresh/future", 1)])
        h.transport.setHandler(router(pool: .json(Self.poolJSON), fresh: .json(futureFresh)))
        await h.store.refresh()
        XCTAssertEqual(named(h), ["pool/one", "pool/two"], "未来时间的 fresh 被静默忽略")
        XCTAssertNil(h.store.errorMessage)

        let many = TestSupport.feedJSON(
            source: "fresh", generatedAt: Self.freshTime,
            items: (0..<31).map { ("fresh/r\($0)", $0 + 1) }
        )
        h.transport.setHandler(router(pool: .json(Self.poolJSON), fresh: .json(many)))
        await h.store.refresh()
        XCTAssertEqual(named(h), ["pool/one", "pool/two"], "超过 30 条的 fresh 被静默忽略")
        XCTAssertNil(h.store.errorMessage)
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

        XCTAssertEqual(named(h), ["old/seed"])
        XCTAssertEqual(h.store.source, .seed)
        XCTAssertEqual(h.store.errorMessage, Self.offlineMessage)
        XCTAssertEqual(h.store.lastUpdatedAt, try expectedDate(Self.seedTime))
    }

    func testCacheWithEmptyItemsFallsBackToSeed() async throws {
        let emptyCache = TestSupport.feedJSON(source: "pool", generatedAt: Self.cacheTime, items: [])
        let h = try makeHarness(seed: Self.seedJSON, cache: emptyCache, pool: .offline(), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(named(h), ["old/seed"])
        XCTAssertEqual(h.store.source, .seed)
    }

    func testRetryAfterFailureClearsErrorAndUpdatesFeed() async throws {
        let h = try makeHarness(seed: Self.seedJSON, pool: .offline(), fresh: .offline())
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()
        XCTAssertEqual(h.store.errorMessage, Self.offlineMessage)

        h.transport.setHandler(router(pool: .json(Self.poolJSON), fresh: .json(Self.freshJSON)))
        await h.store.refresh()

        XCTAssertEqual(named(h), ["fresh/new", "pool/one", "pool/two"])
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

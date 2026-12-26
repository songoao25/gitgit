import XCTest
@testable import gitgit

/// FeedStore 与 Feed v1 的接线：v1 可用时走增量并开启自动更新；服务端未部署（404）
/// 时透明回退旧 `/feed.json` + `/api/fresh` 链，不依赖服务端先上线。
@MainActor
final class FeedStoreV1Tests: XCTestCase {
    private let options = FeedV1Options(
        pollInterval: 20,
        initialDelay: 0,
        minGap: 5,
        catchUpDelay: 0.15,
        requestTimeout: 6,
        backoff: FeedV1.backoff,
        jitter: 0
    )

    private func makeStore(
        router: @escaping @Sendable (RecordedRequest) -> MockResponse,
        scheduler: ManualFeedV1Scheduler
    ) throws -> (store: FeedStore, transport: MockTransport, dir: URL) {
        let dir = try TestSupport.makeTempDirectory("feedstore-v1-tests")
        let transport = MockTransport(reply: router)
        let (api, _, _) = try TestSupport.makeAPI(transport: transport, cacheRoot: dir)
        let store = FeedStore(
            api: api,
            seedURL: nil,
            now: { TestSupport.fixedNow },
            feedV1Scheduler: scheduler,
            feedV1Options: options
        )
        return (store, transport, dir)
    }

    func testFeedStoreUsesV1WhenAvailableAndAutoUpdates() async throws {
        let responder = SequencedFeedResponder([
            .json(FeedV1Fixtures.snapshot(revision: 10, items: [FeedV1Fixtures.itemA, FeedV1Fixtures.itemB])),
            .json(FeedV1Fixtures.delta(revision: 11, base: 10, items: [FeedV1Fixtures.itemC]))
        ])
        let scheduler = ManualFeedV1Scheduler()
        let h = try makeStore(
            router: { request in
                if request.path == "/api/feed/v1" { return responder.next() }
                return .json(#"{"error":"unexpected legacy call"}"#, status: 500)
            },
            scheduler: scheduler
        )
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        XCTAssertEqual(h.store.items.map(\.fullName), ["fixture/a", "fixture/b"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertNil(h.store.errorMessage)
        XCTAssertEqual(h.store.feedRevision, 10)
        XCTAssertNotNil(h.store.lastUpdatedAt)
        XCTAssertTrue(h.store.isAutoUpdating)
        XCTAssertEqual(h.transport.requests.map(\.path), ["/api/feed/v1"], "v1 可用时不再走旧链")
        XCTAssertEqual(scheduler.pendingDelays, [20], "首次成功后续排正常 poll")

        // 前台定时轮询自动合并 delta 11；当前卡保持 A，C 只出现一次。
        h.store.focusCard("101")
        await scheduler.runNext()
        XCTAssertEqual(h.store.items.map(\.fullName), ["fixture/a", "fixture/b", "fixture/c"])
        XCTAssertEqual(h.store.feedRevision, 11)
        XCTAssertEqual(h.store.currentCardID, "101")
        XCTAssertEqual(h.store.items.filter { $0.fullName == "fixture/c" }.count, 1)
        XCTAssertEqual(h.store.unreadItems.filter { $0.fullName == "fixture/c" }.count, 1)
        XCTAssertEqual(h.transport.requests.map(\.query), ["", "since=10"])

        // 后台立即停止轮询。
        h.store.setForeground(false)
        XCTAssertEqual(scheduler.pendingDelays, [])
        XCTAssertFalse(h.store.isAutoUpdating)
        let ranAfterBackground = await scheduler.runNext()
        XCTAssertFalse(ranAfterBackground)
    }

    func testFeedStoreFallsBackToLegacyWhenV1Returns404() async throws {
        let pool = TestSupport.feedJSON(
            source: "pool", generatedAt: "2026-12-25T19:00:00Z", items: [("pool/one", 100)]
        )
        let fresh = TestSupport.feedJSON(
            source: "fresh", generatedAt: "2026-12-25T19:05:00Z", items: [("fresh/new", 500)]
        )
        let scheduler = ManualFeedV1Scheduler()
        let h = try makeStore(
            router: { request in
                switch request.path {
                case "/api/feed/v1": return .json(#"{"error":"not found"}"#, status: 404)
                case "/feed.json": return .json(pool)
                case "/api/fresh": return .json(fresh)
                default: return .json(#"{"error":"bad path"}"#, status: 404)
                }
            },
            scheduler: scheduler
        )
        defer { TestSupport.cleanup(h.dir) }

        await h.store.start()

        let names = h.store.items.map(\.fullName).filter { !$0.hasPrefix("filler/") }
        XCTAssertEqual(names, ["fresh/new", "pool/one"])
        XCTAssertEqual(h.store.source, .live)
        XCTAssertNil(h.store.errorMessage)
        XCTAssertFalse(h.store.isAutoUpdating)
        let legacyPaths = h.transport.requests.map(\.path).filter { $0 != "/api/feed/v1" }
        XCTAssertEqual(Set(legacyPaths), ["/feed.json", "/api/fresh"])
        XCTAssertEqual(legacyPaths.count, 2)
        XCTAssertEqual(h.transport.productionRequestCount, 0)
        XCTAssertTrue(h.transport.hosts.isSubset(of: [TestSupport.fixtureHost]))

        // 旧链下的手动刷新仍走旧链，不再反复探测 v1。
        await h.store.refresh()
        XCTAssertEqual(h.transport.requests.filter { $0.path == "/api/feed/v1" }.count, 1)
        XCTAssertEqual(h.transport.requests.filter { $0.path == "/feed.json" }.count, 2)
        XCTAssertEqual(h.store.items.first?.fullName, "fresh/new")
    }
}

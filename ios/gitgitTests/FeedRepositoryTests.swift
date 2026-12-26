import XCTest
@testable import gitgit

/// iOS Feed v1 增量仓库的离线验收：
/// snapshot 10 → delta 11(base 10) 新增 C → 迟到 10 → 重复 11 → 断网 → 错基线 13 补全量；
/// 断言 A 不跳、C 仅一次、版本不倒退、账号退出无私有残留、公开读回退仅白名单且不动凭据。
@MainActor
final class FeedRepositoryTests: XCTestCase {
    private let offlineOptions = FeedV1Options(
        pollInterval: 20,
        initialDelay: 0,
        minGap: 5,
        catchUpDelay: 0.15,
        requestTimeout: 6,
        backoff: FeedV1.backoff,
        jitter: 0
    )

    private func makeHarness(
        transport: MockTransport,
        seed: [String] = [],
        cache: InMemoryFeedV1Cache = InMemoryFeedV1Cache(),
        scheduler: ManualFeedV1Scheduler = ManualFeedV1Scheduler(),
        fallbackBaseURLs: [URL] = [],
        allowedFallbackOrigins: Set<Origin> = [],
        options: FeedV1Options? = nil
    ) throws -> (
        repo: FeedRepository,
        cache: InMemoryFeedV1Cache,
        scheduler: ManualFeedV1Scheduler,
        clock: ManualFeedClock,
        dir: URL
    ) {
        let dir = try TestSupport.makeTempDirectory("feed-v1-tests")
        let (configuration, _) = try TestSupport.makeConfiguration(cacheRoot: dir)
        let clock = ManualFeedClock()
        let repo = FeedRepository(
            configuration: configuration,
            transport: transport,
            cache: cache,
            seedItems: FeedV1Fixtures.repos(seed),
            fallbackBaseURLs: fallbackBaseURLs,
            allowedFallbackOrigins: allowedFallbackOrigins,
            scheduler: scheduler,
            now: { clock.now },
            random: { 0 },
            options: options ?? offlineOptions
        )
        return (repo, cache, scheduler, clock, dir)
    }

    private func requestKeys(_ transport: MockTransport) -> [String] {
        transport.requests.map { request in
            request.query.isEmpty ? request.path : "\(request.path)?\(request.query)"
        }
    }

    private func assertNoCredentials(_ transport: MockTransport, file: StaticString = #filePath, line: UInt = #line) {
        for request in transport.requests {
            XCTAssertNil(request.header("Cookie"), "公开读不得携带 Cookie", file: file, line: line)
            XCTAssertNil(request.header("Authorization"), "公开读不得携带 Authorization", file: file, line: line)
        }
        XCTAssertEqual(transport.productionRequestCount, 0, file: file, line: line)
    }

    // MARK: - Validation

    func testValidateEnvelopeStrictMatrix() throws {
        let valid = FeedV1Fixtures.snapshot(revision: 10, items: [FeedV1Fixtures.itemA, FeedV1Fixtures.itemB])
        guard case .success(let env) = FeedV1.validate(Data(valid.utf8)) else {
            return XCTFail("合法 fixture 应通过校验")
        }
        XCTAssertEqual(env.schema, 1)
        XCTAssertEqual(env.revision, 10)
        XCTAssertNil(env.baseRevision)
        XCTAssertEqual(env.items.map(\.fullName), ["fixture/a", "fixture/b"])
        XCTAssertEqual(env.checkedAt, FeedV1Fixtures.checkedAt)
        XCTAssertEqual(env.removedIDs, [])

        let delta = FeedV1Fixtures.delta(revision: 11, base: 10, items: [FeedV1Fixtures.itemC], removed: ["101"])
        guard case .success(let deltaEnv) = FeedV1.validate(Data(delta.utf8)) else {
            return XCTFail("合法 delta 应通过校验")
        }
        XCTAssertEqual(deltaEnv.baseRevision, 10)
        XCTAssertEqual(deltaEnv.removedIDs, ["101"])

        let badItems = """
        {"schema":1,"revision":10,"base_revision":null,"generated_at":"\(FeedV1Fixtures.generatedAt)","stale":false,"items":[{"id":101,"full_name":"bad"}],"removed_ids":[]}
        """
        let badID = """
        {"schema":1,"revision":10,"base_revision":null,"generated_at":"\(FeedV1Fixtures.generatedAt)","stale":false,"items":[{"id":"101","full_name":"a/b"}],"removed_ids":[]}
        """
        let badChannels = """
        {"schema":1,"revision":10,"base_revision":null,"generated_at":"\(FeedV1Fixtures.generatedAt)","stale":false,"items":[{"id":101,"full_name":"a/b","channels":"recommend"}],"removed_ids":[]}
        """
        let cases: [(String, String)] = [
            ("schema 2", valid.replacingOccurrences(of: "\"schema\":1", with: "\"schema\":2")),
            ("string revision", valid.replacingOccurrences(of: "\"revision\":10", with: "\"revision\":\"10\"")),
            ("negative revision", valid.replacingOccurrences(of: "\"revision\":10", with: "\"revision\":-1")),
            ("missing base_revision", valid.replacingOccurrences(of: "\"base_revision\":null,", with: "")),
            ("bad base_revision", valid.replacingOccurrences(of: "\"base_revision\":null", with: "\"base_revision\":\"10\"")),
            ("bad generated_at", valid.replacingOccurrences(of: FeedV1Fixtures.generatedAt, with: "not-a-date")),
            ("non-bool stale", valid.replacingOccurrences(of: "\"stale\":false", with: "\"stale\":\"false\"")),
            ("bad removed id", valid.replacingOccurrences(of: "\"removed_ids\":[]", with: "\"removed_ids\":[\"abc\"]")),
            ("bad item full_name", badItems),
            ("non-integer id", badID),
            ("non-array channels", badChannels),
            ("not object", "[]")
        ]
        for (label, json) in cases {
            if case .success = FeedV1.validate(Data(json.utf8)) {
                XCTFail("\(label) 应被拒绝")
            }
        }
    }

    // MARK: - Pure transitions

    func testPureMergeTransitionsMatchContract() throws {
        func items(_ ids: [Int]) -> [String] {
            ids.map { FeedV1Fixtures.itemJSON(id: $0, fullName: "fixture/r\($0)", stars: $0) }
        }
        let baseSnapshot = FeedV1Fixtures.envelope(FeedV1Fixtures.snapshot(revision: 5, items: items([1, 2, 3, 4, 5])))
        let empty = FeedV1State()
        let first = FeedV1.apply(state: empty, envelope: baseSnapshot, knownIDs: ["1", "2", "3"])
        XCTAssertEqual(first.revision, 5)
        XCTAssertEqual(first.newItems.map(FeedV1.id(of:)), ["4", "5"], "首次快照已知旧卡不报新")
        XCTAssertEqual(first.items.count, 5)

        let state5 = FeedV1State(revision: 5, items: baseSnapshot.items, generatedAt: baseSnapshot.generatedAt, checkedAt: baseSnapshot.checkedAt, stale: false, healthy: true)
        let delta6 = FeedV1Fixtures.envelope(FeedV1Fixtures.delta(
            revision: 6, base: 5,
            items: [FeedV1Fixtures.itemJSON(id: 2, fullName: "fixture/r2", stars: 999), FeedV1Fixtures.itemJSON(id: 6, fullName: "fixture/r6", stars: 6)],
            removed: ["4"]
        ))
        let m = FeedV1.apply(state: state5, envelope: delta6)
        XCTAssertEqual(m.revision, 6)
        XCTAssertEqual(m.items.map(FeedV1.id(of:)), ["1", "2", "3", "5", "6"], "原位更新、删除 4、追加 6")
        XCTAssertEqual(m.items.first { FeedV1.id(of: $0) == "2" }?.stars, 999)
        XCTAssertEqual(m.newItems.map(FeedV1.id(of:)), ["6"])

        let low = FeedV1Fixtures.envelope(FeedV1Fixtures.snapshot(revision: 4, items: items([9])))
        let ignored = FeedV1.apply(state: state5, envelope: low)
        XCTAssertTrue(ignored.ignored)
        XCTAssertEqual(ignored.revision, 5)
        XCTAssertEqual(ignored.items.map(FeedV1.id(of:)), ["1", "2", "3", "4", "5"])

        let wrongBase = FeedV1Fixtures.envelope(FeedV1Fixtures.delta(revision: 7, base: 4, items: items([7])))
        XCTAssertTrue(FeedV1.apply(state: state5, envelope: wrongBase).needSnapshot)

        let same = FeedV1Fixtures.envelope(FeedV1Fixtures.delta(revision: 5, base: 5, items: []))
        let sameResult = FeedV1.apply(state: state5, envelope: same)
        XCTAssertFalse(sameResult.ignored)
        XCTAssertFalse(sameResult.needSnapshot)
        XCTAssertEqual(sameResult.revision, 5)
        XCTAssertEqual(sameResult.newItems, [])
        XCTAssertFalse(sameResult.changed)

        let reordered = FeedV1Fixtures.envelope(FeedV1Fixtures.snapshot(revision: 5, items: items([5, 4, 3, 2, 1])))
        let reorderedResult = FeedV1.apply(state: state5, envelope: reordered)
        XCTAssertEqual(reorderedResult.items.map(FeedV1.id(of:)), ["5", "4", "3", "2", "1"])
        XCTAssertTrue(reorderedResult.newItems.isEmpty)
    }

    // MARK: - Required fixture replay

    func testFixtureReplayKeepsCurrentCardCOnceAndMonotonicRevision() async throws {
        let responses = SequencedFeedResponder([
            .json(FeedV1Fixtures.snapshot(revision: 10, items: [FeedV1Fixtures.itemA, FeedV1Fixtures.itemB])),
            .json(FeedV1Fixtures.delta(revision: 11, base: 10, items: [FeedV1Fixtures.itemC])),
            // 迟到 10：低版本必须忽略
            .json(FeedV1Fixtures.snapshot(revision: 10, items: [FeedV1Fixtures.itemA, FeedV1Fixtures.itemB])),
            // 重复 11(base 10)：基线错位 → 补全量
            .json(FeedV1Fixtures.delta(revision: 11, base: 10, items: [FeedV1Fixtures.itemC])),
            .json(FeedV1Fixtures.snapshot(revision: 11, items: [FeedV1Fixtures.itemA, FeedV1Fixtures.itemB, FeedV1Fixtures.itemC])),
            // 断网
            .offline(),
            // 错基线 13(base 12) → 补全量 13
            .json(FeedV1Fixtures.delta(revision: 13, base: 12, items: [FeedV1Fixtures.itemD])),
            .json(FeedV1Fixtures.snapshot(revision: 13, items: [FeedV1Fixtures.itemA, FeedV1Fixtures.itemB, FeedV1Fixtures.itemC, FeedV1Fixtures.itemD]))
        ])
        let transport = MockTransport { _ in responses.next() }
        let h = try makeHarness(transport: transport, seed: [FeedV1Fixtures.itemA])
        defer { TestSupport.cleanup(h.dir) }

        // seed 先绘：初始化即可用，当前卡为 A。
        XCTAssertEqual(h.repo.items.map(\.fullName), ["fixture/a"])
        XCTAssertEqual(h.repo.currentCardID, "101")

        h.repo.boot()
        h.repo.start()
        XCTAssertEqual(h.scheduler.pendingDelays, [0])

        var revisions: [Int] = []
        // 1) snapshot 10 含 A/B；A 不跳，B 进未读。
        await h.scheduler.runNext()
        revisions.append(h.repo.state.revision)
        XCTAssertEqual(h.repo.state.revision, 10)
        XCTAssertEqual(h.repo.items.map(\.fullName), ["fixture/a", "fixture/b"])
        XCTAssertEqual(h.repo.currentCardID, "101")
        XCTAssertEqual(h.repo.currentCardIndex, 0)
        XCTAssertEqual(h.repo.unreadItems.map(\.fullName), ["fixture/b"])
        XCTAssertEqual(h.repo.unreadItems.filter { $0.fullName == "fixture/c" }.count, 0)

        h.repo.focusCard("101")
        // 2) delta 11(base 10) 新增 C；A 保持当前卡，C 仅出现一次。
        await h.scheduler.runNext()
        revisions.append(h.repo.state.revision)
        XCTAssertEqual(h.repo.state.revision, 11)
        XCTAssertEqual(h.repo.items.map(\.fullName), ["fixture/a", "fixture/b", "fixture/c"])
        XCTAssertEqual(h.repo.items.filter { $0.fullName == "fixture/c" }.count, 1)
        XCTAssertEqual(h.repo.unreadItems.filter { $0.fullName == "fixture/c" }.count, 1)
        XCTAssertEqual(h.repo.currentCardID, "101")
        XCTAssertEqual(h.repo.currentCardIndex, 0)

        // 3) 迟到 10：忽略，版本不倒退、C 不变。
        await h.scheduler.runNext()
        revisions.append(h.repo.state.revision)
        XCTAssertEqual(h.repo.state.revision, 11)
        XCTAssertTrue(h.repo.items.map(\.fullName).contains("fixture/a"))
        XCTAssertEqual(h.repo.items.filter { $0.fullName == "fixture/c" }.count, 1)

        // 4) 重复 11：基线错位补全量 snapshot 11，仍只有一张 C。
        await h.scheduler.runNext()
        revisions.append(h.repo.state.revision)
        XCTAssertEqual(h.repo.state.revision, 11)
        XCTAssertEqual(h.repo.items.map(\.fullName), ["fixture/a", "fixture/b", "fixture/c"])
        XCTAssertEqual(h.repo.items.filter { $0.fullName == "fixture/c" }.count, 1)
        XCTAssertEqual(h.repo.currentCardID, "101")
        XCTAssertEqual(h.repo.currentCardIndex, 0)

        // 5) 断网：保留健康快照与未读数，错误可见，退避 5s。
        await h.scheduler.runNext()
        revisions.append(h.repo.state.revision)
        XCTAssertEqual(h.repo.state.revision, 11)
        XCTAssertEqual(h.repo.items.map(\.fullName), ["fixture/a", "fixture/b", "fixture/c"])
        XCTAssertNotNil(h.repo.errorMessage)
        XCTAssertNotNil(h.repo.lastError)
        XCTAssertEqual(h.scheduler.pendingDelays.last, 5, "首次失败应进入 5s 退避")

        // 6) 错基线 13(base 12)：补全量 snapshot 13，增加 D，版本前进。
        await h.scheduler.runNext()
        revisions.append(h.repo.state.revision)
        XCTAssertEqual(h.repo.state.revision, 13)
        XCTAssertEqual(h.repo.items.map(\.fullName), ["fixture/a", "fixture/b", "fixture/c", "fixture/d"])
        XCTAssertEqual(h.repo.items.filter { $0.fullName == "fixture/c" }.count, 1)
        XCTAssertEqual(h.repo.currentCardID, "101")
        XCTAssertEqual(h.repo.currentCardIndex, 0)
        XCTAssertNil(h.repo.errorMessage)
        XCTAssertEqual(h.repo.unreadItems.map(\.fullName), ["fixture/b", "fixture/c", "fixture/d"])

        // 版本单调不倒退；请求顺序与夹具序列完全一致。
        XCTAssertEqual(revisions, [10, 11, 11, 11, 11, 13])
        XCTAssertEqual(requestKeys(transport), [
            "/api/feed/v1",
            "/api/feed/v1?since=10",
            "/api/feed/v1?since=11",
            "/api/feed/v1?since=11",
            "/api/feed/v1",
            "/api/feed/v1?since=11",
            "/api/feed/v1?since=11",
            "/api/feed/v1"
        ])
        XCTAssertEqual(Set(transport.hosts), [TestSupport.fixtureHost])
        assertNoCredentials(transport)

        // 公开缓存：只有公开快照字段、版本 13、无凭据/私有内容。
        let cached = try XCTUnwrap(h.cache.data)
        let cachedJSON = try XCTUnwrap(JSONSerialization.jsonObject(with: cached) as? [String: Any])
        XCTAssertEqual(cachedJSON["revision"] as? Int, 13)
        XCTAssertEqual(Set(cachedJSON.keys), ["schema", "revision", "base_revision", "generated_at", "checked_at", "stale", "items", "removed_ids"])
        let cachedText = String(decoding: cached, as: UTF8.self)
        XCTAssertFalse(cachedText.contains("Cookie"))
        XCTAssertFalse(cachedText.contains("Authorization"))
        XCTAssertFalse(cachedText.contains("token"))
    }

    // MARK: - Lifecycle

    func testForegroundPollingBackgroundStopAndReconnectCatchUp() async throws {
        let responses = SequencedFeedResponder([
            .json(FeedV1Fixtures.snapshot(revision: 10, items: [FeedV1Fixtures.itemA, FeedV1Fixtures.itemB])),
            .json(FeedV1Fixtures.delta(revision: 11, base: 10, items: [FeedV1Fixtures.itemC])),
            .json(FeedV1Fixtures.delta(revision: 12, base: 11, items: [FeedV1Fixtures.itemD]))
        ])
        let transport = MockTransport { _ in responses.next() }
        let h = try makeHarness(transport: transport, seed: [FeedV1Fixtures.itemA])
        defer { TestSupport.cleanup(h.dir) }

        h.repo.boot()
        h.repo.start()
        XCTAssertEqual(h.scheduler.pendingDelays, [0])

        // 后台：立即取消待执行轮询，不产生请求。
        h.repo.setForeground(false)
        XCTAssertEqual(h.scheduler.pendingDelays, [])
        let ranInBackground = await h.scheduler.runNext()
        XCTAssertFalse(ranInBackground)
        XCTAssertEqual(transport.requests.count, 0)

        // 回前台：补拉一次。
        h.repo.setForeground(true)
        XCTAssertEqual(h.scheduler.pendingDelays, [0.15])
        await h.scheduler.runNext()
        XCTAssertEqual(h.repo.state.revision, 10)
        XCTAssertEqual(transport.requests.count, 1)
        XCTAssertEqual(h.scheduler.pendingDelays, [20])

        // 断网：取消定时器，不再拉取。
        h.repo.setOnline(false)
        XCTAssertEqual(h.scheduler.pendingDelays, [])
        let ranOffline = await h.scheduler.runNext()
        XCTAssertFalse(ranOffline)
        XCTAssertEqual(transport.requests.count, 1)

        // 重连（已超过最小间隔）：立即补拉 delta 11。
        h.clock.advance(10)
        h.repo.setOnline(true)
        XCTAssertEqual(h.scheduler.pendingDelays, [0.15])
        await h.scheduler.runNext()
        XCTAssertEqual(h.repo.state.revision, 11)
        XCTAssertEqual(transport.requests.count, 2)
        XCTAssertEqual(requestKeys(transport).last, "/api/feed/v1?since=10")

        // 刚检查过就切前后台（小于 minGap）：不立刻重复拉，按正常 20s 间隔排。
        h.clock.advance(1)
        h.repo.setForeground(false)
        h.repo.setForeground(true)
        XCTAssertEqual(h.scheduler.pendingDelays, [20])

        // 明确停止后不再排定时器、不再请求。
        h.repo.stop()
        XCTAssertEqual(h.scheduler.pendingDelays, [])
        let ranStopped = await h.scheduler.runNext()
        XCTAssertFalse(ranStopped)
        XCTAssertEqual(transport.requests.count, 2)
    }

    // MARK: - Public read fallback allowlist + credential boundaries

    func testPublicReadFallbackOnlyUsesAllowlistAndNeverMovesCredentials() async throws {
        let primary = TestSupport.fixtureBaseURL
        let allowedURL = try XCTUnwrap(URL(string: "https://backup.gitgit.test"))
        let disallowedURL = try XCTUnwrap(URL(string: "https://evil.gitgit.test"))
        let allowedOrigin = try XCTUnwrap(Origin(url: allowedURL))

        let responder = SequencedFeedResponder([
            .json(#"{"error":"unavailable"}"#, status: 503),
            .json(FeedV1Fixtures.snapshot(revision: 10, items: [FeedV1Fixtures.itemA, FeedV1Fixtures.itemB])),
            .json(FeedV1Fixtures.delta(revision: 11, base: 10, items: [FeedV1Fixtures.itemC]))
        ])
        let transport = MockTransport { request in
            if request.host == allowedURL.host { return responder.next() }
            return responder.next()
        }
        let h = try makeHarness(
            transport: transport,
            seed: [FeedV1Fixtures.itemA],
            fallbackBaseURLs: [allowedURL, disallowedURL],
            allowedFallbackOrigins: [allowedOrigin]
        )
        defer { TestSupport.cleanup(h.dir) }

        // 未列入白名单的备用源在初始化时就被丢弃。
        XCTAssertEqual(h.repo.readPolicy.fallbackBaseURLs, [allowedURL])

        // 主源带一个合成会话 cookie：公开读不得读取、附带或移动它。
        let jar = CookieJar()
        let primaryOrigin = try XCTUnwrap(Origin(url: primary))
        jar.set(
            StoredCookie(
                name: "__Host-gg_session", value: "synthetic-secret-cookie",
                domain: primaryOrigin.host, path: "/", expiresAt: nil, secure: true, httpOnly: true
            ),
            for: primaryOrigin
        )
        let cookieBefore = jar.cookieHeader(for: primary)

        h.repo.boot()
        let result = await h.repo.check()
        XCTAssertTrue(result.ok, "主源 503 后应由白名单备用源完成公开读")
        XCTAssertEqual(h.repo.state.revision, 10)
        XCTAssertEqual(h.repo.items.map(\.fullName), ["fixture/a", "fixture/b"])
        XCTAssertEqual(Set(transport.hosts), [TestSupport.fixtureHost, "backup.gitgit.test"])
        XCTAssertFalse(transport.hosts.contains("evil.gitgit.test"), "非白名单备用源不得请求")
        assertNoCredentials(transport)
        XCTAssertEqual(jar.cookieHeader(for: primary), cookieBefore, "公开读不得改动会话 cookie")

        // 模拟账号退出：清掉会话；公开缓存与仓库仍只有公开数据，无私有残留。
        jar.setSessionCookie(nil, for: primaryOrigin)
        let cachedSnapshot = try XCTUnwrap(h.cache.data)
        let cachedText = String(decoding: cachedSnapshot, as: UTF8.self)
        XCTAssertFalse(cachedText.contains("synthetic-secret-cookie"))
        XCTAssertFalse(cachedText.contains("__Host-gg_session"))
        XCTAssertFalse(cachedText.contains("Cookie"))
        XCTAssertNil(jar.cookieHeader(for: primary))

        // 退出后冷启动只恢复公开快照并继续从 since=10 增量，不带任何凭据。
        let transport2 = MockTransport { _ in
            SequencedFeedResponder([.json(FeedV1Fixtures.delta(revision: 11, base: 10, items: [FeedV1Fixtures.itemC]))]).next()
        }
        let dir2 = try TestSupport.makeTempDirectory("feed-v1-logout-tests")
        defer { TestSupport.cleanup(dir2) }
        let (configuration2, _) = try TestSupport.makeConfiguration(cacheRoot: dir2)
        let scheduler2 = ManualFeedV1Scheduler()
        let repo2 = FeedRepository(
            configuration: configuration2,
            transport: transport2,
            cache: InMemoryFeedV1Cache(data: cachedSnapshot),
            scheduler: scheduler2,
            now: { Date(timeIntervalSince1970: 1_798_228_800) },
            random: { 0 },
            options: offlineOptions
        )
        repo2.boot()
        XCTAssertEqual(repo2.items.map(\.fullName), ["fixture/a", "fixture/b"])
        XCTAssertEqual(repo2.state.revision, 10)
        let afterLogout = await repo2.check()
        XCTAssertTrue(afterLogout.ok)
        XCTAssertEqual(repo2.state.revision, 11)
        XCTAssertEqual(repo2.items.map(\.fullName), ["fixture/a", "fixture/b", "fixture/c"])
        assertNoCredentials(transport2)
        XCTAssertTrue(repo2.isSupported)
    }

    func testNonAllowlistedFallbackIsNeverAttempted() async throws {
        let disallowedURL = try XCTUnwrap(URL(string: "https://evil.gitgit.test"))
        let transport = MockTransport { _ in .offline() }
        let h = try makeHarness(
            transport: transport,
            seed: [FeedV1Fixtures.itemA],
            fallbackBaseURLs: [disallowedURL],
            allowedFallbackOrigins: []
        )
        defer { TestSupport.cleanup(h.dir) }
        XCTAssertTrue(h.repo.readPolicy.fallbackBaseURLs.isEmpty)

        h.repo.boot()
        let result = await h.repo.check()
        XCTAssertFalse(result.ok)
        XCTAssertEqual(Set(transport.hosts), [TestSupport.fixtureHost])
        XCTAssertFalse(transport.hosts.contains("evil.gitgit.test"))
        XCTAssertEqual(h.repo.items.map(\.fullName), ["fixture/a"], "失败保留 seed 内容")
        assertNoCredentials(transport)
    }

    // MARK: - Seed first / cache hydration / corrupt cache

    func testSeedFirstCacheHydrationAndCorruptCacheFallback() async throws {
        // 没有缓存时 seed 先绘；boot 不改变。
        let transport = MockTransport { _ in .offline() }
        let h = try makeHarness(transport: transport, seed: [FeedV1Fixtures.itemA])
        defer { TestSupport.cleanup(h.dir) }
        XCTAssertEqual(h.repo.items.map(\.fullName), ["fixture/a"])
        XCTAssertEqual(h.repo.boot().map(\.fullName), ["fixture/a"])
        XCTAssertFalse(h.repo.state.healthy)
        XCTAssertEqual(h.repo.currentCardID, "101")

        // 合法 v1 缓存热启动：直接用缓存，并从 since=10 续拉。
        let encoded = try XCTUnwrap(FeedV1.encodeSnapshot(FeedV1State(
            revision: 10,
            items: FeedV1Fixtures.repos([FeedV1Fixtures.itemA, FeedV1Fixtures.itemB]),
            generatedAt: FeedV1Fixtures.generatedAt,
            checkedAt: FeedV1Fixtures.checkedAt,
            stale: false,
            healthy: true
        )))
        let cachedRepoTransport = MockTransport { _ in
            SequencedFeedResponder([.json(FeedV1Fixtures.delta(revision: 11, base: 10, items: [FeedV1Fixtures.itemC]))]).next()
        }
        let h2 = try makeHarness(
            transport: cachedRepoTransport,
            seed: [FeedV1Fixtures.itemA],
            cache: InMemoryFeedV1Cache(data: encoded)
        )
        defer { TestSupport.cleanup(h2.dir) }
        XCTAssertEqual(h2.repo.boot().map(\.fullName), ["fixture/a", "fixture/b"])
        XCTAssertTrue(h2.repo.state.healthy)
        let result = await h2.repo.check()
        XCTAssertTrue(result.ok)
        XCTAssertEqual(requestKeys(cachedRepoTransport), ["/api/feed/v1?since=10"])
        XCTAssertEqual(h2.repo.state.revision, 11)

        // 坏缓存忽略，保留 seed。
        let h3 = try makeHarness(
            transport: MockTransport { _ in .offline() },
            seed: [FeedV1Fixtures.itemA],
            cache: InMemoryFeedV1Cache(data: Data("{not valid json".utf8))
        )
        defer { TestSupport.cleanup(h3.dir) }
        XCTAssertEqual(h3.repo.boot().map(\.fullName), ["fixture/a"])
        XCTAssertFalse(h3.repo.state.healthy)
    }
}

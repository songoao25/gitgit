import XCTest
@testable import gitgit

private func rateLimitedReply(
    retryAfter: String? = nil,
    body: String = #"{"error":"rate_limited"}"#
) -> MockResponse {
    var headers = ["Content-Type": "application/json"]
    if let retryAfter { headers["Retry-After"] = retryAfter }
    return MockResponse(status: 429, body: body, headers: headers)
}

@MainActor
final class RepoDetailStoreTests: XCTestCase {
    private func makeRepo(
        fullName: String = "owner/repo",
        stars: Int = 10,
        topics: [String] = ["list-topic"]
    ) -> Repo {
        let json = TestSupport.repoDetailJSON(fullName: fullName, stars: stars, topics: topics)
        return try! JSONDecoder().decode(Repo.self, from: Data(json.utf8))
    }

    private func makeHarness(
        initialStars: Int = 10,
        initialTopics: [String] = ["list-topic"],
        autoRetry: Bool = true,
        maxAutoRetries: Int = 2,
        handler: @escaping MockTransport.Handler
    ) throws -> (store: RepoDetailStore, transport: MockTransport, sleeper: ManualSleeper, clock: TestClock, dir: URL) {
        let transport = MockTransport(handler: handler)
        let (api, _, dir) = try TestSupport.makeAPI(transport: transport)
        let sleeper = ManualSleeper()
        let clock = TestClock(Date())
        let store = RepoDetailStore(
            repo: makeRepo(stars: initialStars, topics: initialTopics),
            api: api,
            autoRetry: autoRetry,
            maxAutoRetries: maxAutoRetries,
            sleep: sleeper.closure,
            now: clock.dateProvider
        )
        return (store, transport, sleeper, clock, dir)
    }

    func testRateLimitPreservesContentUsesRetryAfterAndRecovers() async throws {
        let calls = CallCounter()
        let h = try makeHarness { _ in
            let call = await calls.next()
            if call == 1 {
                return rateLimitedReply(retryAfter: "3")
            }
            return .json(TestSupport.repoDetailJSON(fullName: "owner/repo", stars: 999, description: "fresh detail", topics: []))
        }
        defer {
            h.store.cancelPendingWork()
            TestSupport.cleanup(h.dir)
        }

        let loadTask = Task { await h.store.load() }
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }

        // 退避中：保留原列表内容、露出可重试错误、按钮被禁用。
        XCTAssertEqual(h.store.repo.stars, 10)
        XCTAssertEqual(h.store.repo.topics, ["list-topic"])
        XCTAssertNotNil(h.store.errorMessage)
        XCTAssertTrue(h.store.errorMessage?.contains("3 秒") == true)
        XCTAssertEqual(h.store.retryDelay, 3)
        XCTAssertFalse(h.store.isLoading)
        XCTAssertTrue(h.store.isRetryBlocked)
        XCTAssertEqual(h.store.consecutiveRateLimits, 1)
        XCTAssertEqual(h.sleeper.recordedDurations.first, .seconds(3))
        XCTAssertEqual(h.transport.requests.count, 1)

        // 冷却期内手动重试不应再次请求。
        await h.store.retry()
        XCTAssertEqual(h.transport.requests.count, 1)

        h.sleeper.resumeNext()
        await loadTask.value

        XCTAssertEqual(h.store.repo.stars, 999)
        XCTAssertEqual(h.store.repo.descriptionText, "fresh detail")
        XCTAssertEqual(h.store.repo.topics, ["list-topic"], "详情 topics 为空时保留列表 topics")
        XCTAssertNil(h.store.errorMessage)
        XCTAssertNil(h.store.retryAvailableAt)
        XCTAssertNil(h.store.retryDelay)
        XCTAssertEqual(h.store.consecutiveRateLimits, 0)
        XCTAssertFalse(h.store.isRetryBlocked)
        XCTAssertEqual(h.transport.requests.count, 2)
        XCTAssertEqual(h.transport.productionRequestCount, 0)
    }

    func testRateLimitWithoutHeaderUsesExponentialBackoffThenAllowsManualRetry() async throws {
        let calls = CallCounter()
        let h = try makeHarness(maxAutoRetries: 2) { _ in
            let call = await calls.next()
            if call <= 3 {
                return rateLimitedReply()
            }
            return .json(TestSupport.repoDetailJSON(fullName: "owner/repo", stars: 777))
        }
        defer {
            h.store.cancelPendingWork()
            TestSupport.cleanup(h.dir)
        }

        let loadTask = Task { await h.store.load() }

        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 1 }
        XCTAssertEqual(h.sleeper.recordedDurations[0], .seconds(2))
        XCTAssertEqual(h.store.retryDelay, 2)
        XCTAssertTrue(h.store.errorMessage?.contains("2 秒") == true)
        XCTAssertEqual(h.store.repo.stars, 10, "限流不能清空已有内容")
        h.sleeper.resumeNext()

        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 2 }
        XCTAssertEqual(h.sleeper.recordedDurations[1], .seconds(4))
        XCTAssertEqual(h.store.retryDelay, 4)
        XCTAssertTrue(h.store.errorMessage?.contains("4 秒") == true)
        XCTAssertEqual(h.store.repo.stars, 10)
        h.sleeper.resumeNext()

        // 自动重试预算用完后，进入 8 秒冷却并保留可重试错误。
        await TestSupport.waitUntilAsync { h.sleeper.sleepCount >= 3 }
        await loadTask.value
        XCTAssertEqual(h.sleeper.recordedDurations[2], .seconds(8))
        XCTAssertEqual(h.store.retryDelay, 8)
        XCTAssertEqual(h.store.retryAvailableAt, h.clock.now().addingTimeInterval(8))
        XCTAssertEqual(h.store.consecutiveRateLimits, 3)
        XCTAssertEqual(h.transport.requests.count, 3)
        XCTAssertEqual(h.store.repo.stars, 10)

        // 冷却未结束：手动重试仍被挡住。
        await h.store.retry()
        XCTAssertEqual(h.transport.requests.count, 3)
        XCTAssertTrue(h.store.isRetryBlocked)

        // 冷却结束后手动重试成功。
        h.clock.advance(8)
        XCTAssertFalse(h.store.isRetryBlocked)
        await h.store.retry()

        XCTAssertEqual(h.store.repo.stars, 777)
        XCTAssertNil(h.store.errorMessage)
        XCTAssertNil(h.store.retryAvailableAt)
        XCTAssertEqual(h.store.consecutiveRateLimits, 0)
        XCTAssertEqual(h.transport.requests.count, 4)
        XCTAssertEqual(h.transport.productionRequestCount, 0)
    }

    func testNonRateLimitFailureKeepsContentAndAllowsImmediateRetry() async throws {
        let calls = CallCounter()
        let h = try makeHarness { _ in
            let call = await calls.next()
            if call == 1 { return .offline() }
            return .json(TestSupport.repoDetailJSON(fullName: "owner/repo", stars: 321))
        }
        defer {
            h.store.cancelPendingWork()
            TestSupport.cleanup(h.dir)
        }

        await h.store.load()

        XCTAssertEqual(h.store.repo.stars, 10)
        XCTAssertTrue(h.store.errorMessage?.contains("网络不可用") == true)
        XCTAssertNil(h.store.retryAvailableAt)
        XCTAssertFalse(h.store.isRetryBlocked)
        XCTAssertEqual(h.sleeper.sleepCount, 0, "非限流错误不做自动退避")
        XCTAssertEqual(h.transport.requests.count, 1)

        await h.store.retry()

        XCTAssertEqual(h.store.repo.stars, 321)
        XCTAssertNil(h.store.errorMessage)
        XCTAssertEqual(h.transport.requests.count, 2)
    }

    func testLaterRateLimitKeepsPreviouslyFetchedDetailContent() async throws {
        let calls = CallCounter()
        let h = try makeHarness(autoRetry: false) { _ in
            let call = await calls.next()
            if call == 1 {
                return .json(TestSupport.repoDetailJSON(fullName: "owner/repo", stars: 500, description: "loaded detail"))
            }
            return rateLimitedReply(retryAfter: "5")
        }
        defer {
            h.store.cancelPendingWork()
            TestSupport.cleanup(h.dir)
        }

        await h.store.load()
        XCTAssertEqual(h.store.repo.stars, 500)
        XCTAssertNil(h.store.errorMessage)

        await h.store.load()

        XCTAssertEqual(h.store.repo.stars, 500, "后续详情刷新 429 必须保留上次成功内容")
        XCTAssertEqual(h.store.repo.descriptionText, "loaded detail")
        XCTAssertEqual(h.store.retryDelay, 5)
        XCTAssertTrue(h.store.errorMessage?.contains("5 秒") == true)
        XCTAssertEqual(h.transport.requests.count, 2)
        XCTAssertEqual(h.transport.productionRequestCount, 0)
    }
}

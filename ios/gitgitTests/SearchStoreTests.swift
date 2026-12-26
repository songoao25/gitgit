import XCTest
@testable import gitgit

private func searchQuery(of request: RecordedRequest) -> String? {
    guard let components = URLComponents(url: request.url, resolvingAgainstBaseURL: false),
          let p = components.queryItems?.first(where: { $0.name == "p" })?.value,
          let inner = URLComponents(string: "https://x" + p),
          let q = inner.queryItems?.first(where: { $0.name == "q" })?.value
    else { return nil }
    return q
}

@MainActor
final class SearchStoreTests: XCTestCase {
    private func makeStore(
        handler: @escaping MockTransport.Handler
    ) throws -> (store: SearchStore, transport: MockTransport, dir: URL) {
        let transport = MockTransport(handler: handler)
        let (api, _, dir) = try TestSupport.makeAPI(transport: transport)
        return (SearchStore(api: api), transport, dir)
    }

    private func searchReply(for query: String) -> MockResponse {
        let body = TestSupport.searchJSON(
            totalCount: query == "fast" ? 2 : 1,
            items: [(query == "fast" ? "fast/repo" : "\(query)/repo", 10)]
        )
        return .json(body)
    }

    func testBlankSubmitCancelsInFlightAndIgnoresDelayedResponse() async throws {
        let gate = AsyncGate()
        let (store, transport, dir) = try makeStore { request in
            let q = searchQuery(of: request) ?? ""
            if q == "swift" { await gate.wait() }
            return .json(TestSupport.searchJSON(totalCount: 1, items: [("swift/repo", 10)]))
        }
        defer { TestSupport.cleanup(dir) }

        store.query = "swift"
        store.submit()
        await TestSupport.waitUntilAsync { transport.requests.count == 1 }

        store.query = "   "
        store.submit()
        XCTAssertEqual(store.phase, .idle)
        XCTAssertTrue(store.items.isEmpty)
        XCTAssertEqual(store.searchedQuery, "")

        await gate.open()
        try? await Task.sleep(for: .milliseconds(30))

        XCTAssertEqual(store.phase, .idle, "空白提交后旧响应不能覆盖空闲态")
        XCTAssertTrue(store.items.isEmpty)
        XCTAssertEqual(store.totalCount, 0)
        XCTAssertEqual(store.searchedQuery, "")
        XCTAssertEqual(transport.requests.count, 1)
        XCTAssertEqual(transport.productionRequestCount, 0)
    }

    func testOverlongSubmitCancelsInFlightAndRetryUsesCurrentQueryNotOldWord() async throws {
        let oldGate = AsyncGate()
        let (store, transport, dir) = try makeStore { request in
            let q = searchQuery(of: request) ?? ""
            if q == "old" { await oldGate.wait() }
            return .json(TestSupport.searchJSON(totalCount: 1, items: [("\(q)/repo", 10)]))
        }
        defer { TestSupport.cleanup(dir) }

        store.query = "old"
        store.submit()
        await TestSupport.waitUntilAsync { transport.requests.count == 1 }

        let longQuery = String(repeating: "a", count: 121)
        store.query = longQuery
        store.submit()
        guard case .failed(let message) = store.phase else {
            return XCTFail("超长搜索词应直接失败")
        }
        XCTAssertTrue(message.contains("120"))
        XCTAssertEqual(store.searchedQuery, longQuery)
        XCTAssertTrue(store.items.isEmpty)

        // 放行旧请求：不能覆盖超长失败态。
        await oldGate.open()
        try? await Task.sleep(for: .milliseconds(30))
        XCTAssertEqual(store.phase, .failed(message))
        XCTAssertTrue(store.items.isEmpty)
        XCTAssertEqual(transport.requests.count, 1)

        // 重试仍按当前超长输入校验，不会重发旧词 old。
        store.retry()
        XCTAssertEqual(store.phase, .failed(message))
        XCTAssertEqual(transport.requests.count, 1)
        XCTAssertEqual(searchQuery(of: transport.requests[0]), "old")

        // 改成新词后重试：只发新词。
        store.query = "fresh"
        store.retry()
        await TestSupport.waitUntil { if case .results = store.phase { return true }; return false }
        XCTAssertEqual(store.items.map(\.fullName), ["fresh/repo"])
        XCTAssertEqual(searchQuery(of: transport.requests.last!), "fresh")
        XCTAssertEqual(transport.requests.count, 2)
        XCTAssertEqual(transport.productionRequestCount, 0)
    }

    func testNewerSearchWinsWhenOlderResponseArrivesLate() async throws {
        let slowGate = AsyncGate()
        let (store, transport, dir) = try makeStore { request in
            let q = searchQuery(of: request) ?? ""
            if q == "slow" { await slowGate.wait() }
            return .json(TestSupport.searchJSON(totalCount: q == "fast" ? 2 : 1, items: [("\(q)/repo", 10)]))
        }
        defer { TestSupport.cleanup(dir) }

        store.query = "slow"
        store.submit()
        await TestSupport.waitUntilAsync { transport.requests.count == 1 }

        store.query = "fast"
        store.submit()
        await TestSupport.waitUntil { if case .results = store.phase { return true }; return false }
        XCTAssertEqual(store.items.map(\.fullName), ["fast/repo"])
        XCTAssertEqual(store.totalCount, 2)
        XCTAssertEqual(store.searchedQuery, "fast")

        await slowGate.open()
        try? await Task.sleep(for: .milliseconds(30))

        XCTAssertEqual(store.phase, .results)
        XCTAssertEqual(store.items.map(\.fullName), ["fast/repo"], "旧响应不能覆盖新搜索")
        XCTAssertEqual(store.totalCount, 2)
        XCTAssertEqual(store.searchedQuery, "fast")
    }

    func testOldFailureAfterNewSuccessDoesNotOverride() async throws {
        let slowGate = AsyncGate()
        let (store, transport, dir) = try makeStore { request in
            let q = searchQuery(of: request) ?? ""
            if q == "slow" {
                await slowGate.wait()
                return .offline()
            }
            return .json(TestSupport.searchJSON(totalCount: 1, items: [("fast/repo", 10)]))
        }
        defer { TestSupport.cleanup(dir) }

        store.query = "slow"
        store.submit()
        await TestSupport.waitUntilAsync { transport.requests.count == 1 }

        store.query = "fast"
        store.submit()
        await TestSupport.waitUntil { if case .results = store.phase { return true }; return false }

        await slowGate.open()
        try? await Task.sleep(for: .milliseconds(30))

        XCTAssertEqual(store.phase, .results)
        XCTAssertEqual(store.items.map(\.fullName), ["fast/repo"])
        XCTAssertEqual(store.searchedQuery, "fast")
    }

    func testClearCancelsInFlightAndKeepsIdle() async throws {
        let gate = AsyncGate()
        let (store, transport, dir) = try makeStore { _ in
            await gate.wait()
            return .json(TestSupport.searchJSON(totalCount: 1, items: [("late/repo", 10)]))
        }
        defer { TestSupport.cleanup(dir) }

        store.query = "swift"
        store.submit()
        await TestSupport.waitUntilAsync { transport.requests.count == 1 }

        store.clear()
        XCTAssertEqual(store.query, "")
        XCTAssertEqual(store.phase, .idle)
        XCTAssertTrue(store.items.isEmpty)

        await gate.open()
        try? await Task.sleep(for: .milliseconds(30))

        XCTAssertEqual(store.phase, .idle)
        XCTAssertTrue(store.items.isEmpty)
        XCTAssertEqual(store.searchedQuery, "")
    }

    func testRetryAfterFailureUsesCurrentQuery() async throws {
        let (store, transport, dir) = try makeStore { request in
            let q = searchQuery(of: request) ?? ""
            if q == "alpha" { return .offline() }
            return .json(TestSupport.searchJSON(totalCount: 3, items: [("beta/repo", 20)]))
        }
        defer { TestSupport.cleanup(dir) }

        store.query = "alpha"
        store.submit()
        await TestSupport.waitUntil { if case .failed = store.phase { return true }; return false }
        XCTAssertEqual(store.searchedQuery, "alpha")
        XCTAssertEqual(store.items.count, 0)

        store.query = "beta"
        store.retry()
        await TestSupport.waitUntil { if case .results = store.phase { return true }; return false }
        XCTAssertEqual(store.items.map(\.fullName), ["beta/repo"])
        XCTAssertEqual(store.searchedQuery, "beta")
        XCTAssertEqual(transport.requests.count, 2)
        XCTAssertEqual(searchQuery(of: transport.requests.last!), "beta")
        XCTAssertEqual(transport.productionRequestCount, 0)
    }

    func testEmptyResultsUsesEmptyPhase() async throws {
        let (store, _, dir) = try makeStore { _ in
            .json(TestSupport.searchJSON(totalCount: 0, items: []))
        }
        defer { TestSupport.cleanup(dir) }

        store.query = "nothing"
        store.submit()
        await TestSupport.waitUntil { store.phase == .empty }
        XCTAssertEqual(store.phase, .empty)
        XCTAssertEqual(store.searchedQuery, "nothing")
        XCTAssertTrue(store.items.isEmpty)
        XCTAssertEqual(store.totalCount, 0)
    }
}

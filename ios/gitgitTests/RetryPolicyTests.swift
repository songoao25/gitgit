import XCTest
@testable import gitgit

final class RetryPolicyTests: XCTestCase {
    func testParseRetryAfterSecondsAndHTTPDate() throws {
        XCTAssertEqual(RetryPolicy.parseRetryAfter("7"), 7)
        XCTAssertEqual(RetryPolicy.parseRetryAfter(" 7 "), 7)
        XCTAssertEqual(RetryPolicy.parseRetryAfter("0"), 0)
        XCTAssertEqual(RetryPolicy.parseRetryAfter("999999"), RetryPolicy.maxServerRetryAfter)
        XCTAssertNil(RetryPolicy.parseRetryAfter(nil))
        XCTAssertNil(RetryPolicy.parseRetryAfter(""))
        XCTAssertNil(RetryPolicy.parseRetryAfter("soon"))
        XCTAssertNil(RetryPolicy.parseRetryAfter("-3"))

        // Wed, 21 Oct 2015 07:28:00 GMT = 1445412480
        let now = Date(timeIntervalSince1970: 1_445_412_400)
        let parsed = try XCTUnwrap(RetryPolicy.parseRetryAfter("Wed, 21 Oct 2015 07:28:00 GMT", now: now))
        XCTAssertEqual(parsed, 80, accuracy: 0.01)
        // 已过去的 HTTP-date 归零。
        XCTAssertEqual(
            RetryPolicy.parseRetryAfter("Wed, 21 Oct 2015 07:28:00 GMT", now: Date(timeIntervalSince1970: 1_445_500_000)),
            0
        )
    }

    func testRateLimitDelayPrefersRetryAfterThenExponentialBackoff() {
        XCTAssertEqual(RetryPolicy.rateLimitDelay(attempt: 1, retryAfter: 7), 7)
        XCTAssertEqual(RetryPolicy.rateLimitDelay(attempt: 3, retryAfter: 0), RetryPolicy.baseBackoff)
        XCTAssertEqual(RetryPolicy.rateLimitDelay(attempt: 1, retryAfter: 5000), RetryPolicy.maxServerRetryAfter)

        XCTAssertEqual(RetryPolicy.rateLimitDelay(attempt: 1, retryAfter: nil), 2)
        XCTAssertEqual(RetryPolicy.rateLimitDelay(attempt: 2, retryAfter: nil), 4)
        XCTAssertEqual(RetryPolicy.rateLimitDelay(attempt: 3, retryAfter: nil), 8)
        XCTAssertEqual(RetryPolicy.rateLimitDelay(attempt: 4, retryAfter: nil), 16)
        XCTAssertEqual(RetryPolicy.rateLimitDelay(attempt: 5, retryAfter: nil), 30)
        XCTAssertEqual(RetryPolicy.rateLimitDelay(attempt: 12, retryAfter: nil), 30)
        XCTAssertEqual(RetryPolicy.rateLimitDelay(attempt: 0, retryAfter: nil), 2)
    }

    func testRateLimitedMessage() {
        XCTAssertEqual(RetryPolicy.rateLimitedMessage(retryAfter: 7), "请求太频繁，请 7 秒后再试。")
        XCTAssertEqual(RetryPolicy.rateLimitedMessage(retryAfter: 0.2), "请求太频繁，请 1 秒后再试。")
        XCTAssertEqual(RetryPolicy.rateLimitedMessage(retryAfter: nil), "请求太频繁，请稍后再试。")
    }

    func testAPIErrorParsesRetryAfterHeaderAndBody() async throws {
        // header 优先于 body。
        let transport = MockTransport(reply: { _ in
            MockResponse(
                status: 429,
                body: #"{"error":"rate_limited","retry_after":3,"rate_limited":true}"#,
                headers: ["Content-Type": "application/json", "Retry-After": "9"]
            )
        })
        let (api, _, dir) = try TestSupport.makeAPI(transport: transport)
        defer { TestSupport.cleanup(dir) }

        do {
            _ = try await api.repoDetail(fullName: "owner/repo")
            XCTFail("应返回 429")
        } catch let error as APIError {
            XCTAssertEqual(error, .http(status: 429, code: "rate_limited", retryAfter: 9))
            XCTAssertTrue(error.isRateLimited)
            XCTAssertEqual(error.retryAfter, 9)
            XCTAssertEqual(error.message, "请求太频繁，请 9 秒后再试。")
        }
        XCTAssertEqual(transport.productionRequestCount, 0)
    }

    func testAPIErrorFallsBackToBodyRetryAfterAndDefaultsWhenMissing() async throws {
        let calls = CallCounter()
        let transport = MockTransport(handler: { _ in
            let call = await calls.next()
            if call == 1 {
                return MockResponse(
                    status: 429,
                    body: #"{"error":"rate_limited","retry_after":5}"#,
                    headers: ["Content-Type": "application/json"]
                )
            }
            return MockResponse(
                status: 429,
                body: #"{"error":"rate_limited"}"#,
                headers: ["Content-Type": "application/json"]
            )
        })
        let (api, _, dir) = try TestSupport.makeAPI(transport: transport)
        defer { TestSupport.cleanup(dir) }

        do {
            _ = try await api.repoDetail(fullName: "owner/repo")
            XCTFail("应返回 429")
        } catch let error as APIError {
            XCTAssertEqual(error.retryAfter, 5)
        }

        do {
            _ = try await api.repoDetail(fullName: "owner/repo")
            XCTFail("应返回 429")
        } catch let error as APIError {
            XCTAssertNil(error.retryAfter)
            XCTAssertEqual(error.message, "请求太频繁，请稍后再试。")
            XCTAssertTrue(error.isRateLimited)
        }
    }

    func testNonRateLimitHTTPErrorHasNoRetryAfter() async throws {
        let transport = MockTransport(reply: { _ in
            MockResponse(status: 404, body: #"{"error":"github"}"#, headers: ["Content-Type": "application/json"])
        })
        let (api, _, dir) = try TestSupport.makeAPI(transport: transport)
        defer { TestSupport.cleanup(dir) }

        do {
            _ = try await api.repoDetail(fullName: "owner/missing")
            XCTFail("应返回 404")
        } catch let error as APIError {
            XCTAssertEqual(error, .http(status: 404, code: "github", retryAfter: nil))
            XCTAssertFalse(error.isRateLimited)
            XCTAssertNil(error.retryAfter)
        }
    }
}

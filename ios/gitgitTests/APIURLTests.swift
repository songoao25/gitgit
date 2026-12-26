import XCTest
@testable import gitgit

final class APIURLTests: XCTestCase {
    private let base = TestSupport.fixtureBaseURL

    func testEncodeURIComponentMatchesJavaScript() {
        // 值来自 JavaScript encodeURIComponent 的输出。
        XCTAssertEqual(APIURL.encodeURIComponent("swift"), "swift")
        XCTAssertEqual(APIURL.encodeURIComponent("a b&c=d/é"), "a%20b%26c%3Dd%2F%C3%A9")
        XCTAssertEqual(APIURL.encodeURIComponent("a+b"), "a%2Bb")
        XCTAssertEqual(APIURL.encodeURIComponent("!*'()~"), "!*'()~")
        XCTAssertEqual(APIURL.encodeURIComponent("语言:swift stars:>100"), "%E8%AF%AD%E8%A8%80%3Aswift%20stars%3A%3E100")
        XCTAssertEqual(APIURL.encodeURIComponent("topic:\"swiftui\" language:swift"), "topic%3A%22swiftui%22%20language%3Aswift")
    }

    func testSearchPath() {
        XCTAssertEqual(
            APIURL.searchPath(query: "swift ui"),
            "/search/repositories?q=swift%20ui&sort=stars&order=desc&per_page=20"
        )
        XCTAssertEqual(APIURL.searchPath(query: "  swift  "), APIURL.searchPath(query: "swift"))
    }

    func testGHURLRoundTripsTheSearchPath() throws {
        let path = APIURL.searchPath(query: "topic:\"swiftui\" language:swift")
        let url = try XCTUnwrap(APIURL.ghURL(path: path, base: base))
        XCTAssertEqual(url.host, TestSupport.fixtureHost)
        XCTAssertEqual(url.path, "/api/gh")
        let components = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false))
        XCTAssertEqual(components.queryItems?.count, 1)
        let value = try XCTUnwrap(components.queryItems?.first?.value)
        XCTAssertEqual(components.queryItems?.first?.name, "p")
        // 服务端 strictQuery 会把 p 解码后重编码比对：这里必须原样还原。
        XCTAssertEqual(value, path)
        XCTAssertEqual(APIURL.encodeURIComponent(value), url.absoluteString.components(separatedBy: "p=").last)
    }

    func testGHURLAbsoluteStringUsesInjectedBase() {
        XCTAssertEqual(
            APIURL.ghURL(path: "/repos/apple/swift", base: base)?.absoluteString,
            "https://fixture.gitgit.test/api/gh?p=%2Frepos%2Fapple%2Fswift"
        )
        XCTAssertEqual(
            APIURL.ghURL(path: "/search/repositories?q=swift&sort=stars", base: base)?.absoluteString,
            "https://fixture.gitgit.test/api/gh?p=%2Fsearch%2Frepositories%3Fq%3Dswift%26sort%3Dstars"
        )
    }

    func testEndpointURLsUseInjectedBase() {
        XCTAssertEqual(APIURL.feedPoolURL(base: base).absoluteString, "https://fixture.gitgit.test/feed.json")
        XCTAssertEqual(APIURL.freshURL(base: base).absoluteString, "https://fixture.gitgit.test/api/fresh")
        XCTAssertEqual(APIURL.deviceURL(base: base).absoluteString, "https://fixture.gitgit.test/api/auth/device")
        XCTAssertEqual(APIURL.logoutURL(base: base).absoluteString, "https://fixture.gitgit.test/api/auth/logout")
        XCTAssertEqual(APIURL.identityURL(base: base).absoluteString, "https://fixture.gitgit.test/api/auth/me?mode=identity")
        XCTAssertEqual(APIURL.repoDetailPath(fullName: "apple/swift"), "/repos/apple/swift")
    }

    func testRequestsCarryTheFetchHeader() throws {
        let get = APIClient.request(url: APIURL.freshURL(base: base))
        XCTAssertEqual(get.httpMethod, "GET")
        XCTAssertEqual(get.value(forHTTPHeaderField: "x-gitgit-fetch"), "1")
        XCTAssertNil(get.httpBody)

        let post = APIClient.request(
            url: APIURL.deviceURL(base: base),
            method: "POST",
            jsonObject: ["action": "start"]
        )
        XCTAssertEqual(post.httpMethod, "POST")
        XCTAssertEqual(post.value(forHTTPHeaderField: "x-gitgit-fetch"), "1")
        XCTAssertEqual(post.value(forHTTPHeaderField: "Content-Type"), "application/json")
        let body = try XCTUnwrap(post.httpBody)
        let object = try XCTUnwrap(try JSONSerialization.jsonObject(with: body) as? [String: String])
        XCTAssertEqual(object["action"], "start")
    }

    func testAPIErrorMessagesCoverServerCodes() {
        XCTAssertEqual(APIError.http(status: 429, code: "rate_limited").message, "请求太频繁，请稍后再试。")
        XCTAssertEqual(APIError.http(status: 409, code: "expired_token").message, "设备码已过期，请重新获取。")
        XCTAssertEqual(APIError.http(status: 503, code: "not_configured").message, "服务端的登录功能尚未配置。")
        XCTAssertEqual(APIError.http(status: 429, code: "rate_limited", retryAfter: 7).message, "请求太频繁，请 7 秒后再试。")
        XCTAssertEqual(APIError.crossOriginRedirect.message, "请求被重定向到其他站点，已拒绝。")
        XCTAssertTrue(APIError.network.message.contains("网络"))
    }
}

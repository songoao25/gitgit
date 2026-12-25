import XCTest
@testable import gitgit

final class APIURLTests: XCTestCase {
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
        let url = try XCTUnwrap(APIURL.ghURL(path: path))
        XCTAssertEqual(url.host, "gitgit.songsong.win")
        XCTAssertEqual(url.path, "/api/gh")
        let components = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false))
        XCTAssertEqual(components.queryItems?.count, 1)
        let value = try XCTUnwrap(components.queryItems?.first?.value)
        XCTAssertEqual(components.queryItems?.first?.name, "p")
        // 服务端 strictQuery 会把 p 解码后重编码比对：这里必须原样还原。
        XCTAssertEqual(value, path)
        XCTAssertEqual(APIURL.encodeURIComponent(value), url.absoluteString.components(separatedBy: "p=").last)
    }

    func testGHURLAbsoluteString() {
        XCTAssertEqual(
            APIURL.ghURL(path: "/repos/apple/swift")?.absoluteString,
            "https://gitgit.songsong.win/api/gh?p=%2Frepos%2Fapple%2Fswift"
        )
        XCTAssertEqual(
            APIURL.ghURL(path: "/search/repositories?q=swift&sort=stars")?.absoluteString,
            "https://gitgit.songsong.win/api/gh?p=%2Fsearch%2Frepositories%3Fq%3Dswift%26sort%3Dstars"
        )
    }

    func testEndpointURLs() {
        XCTAssertEqual(APIURL.feedPoolURL.absoluteString, "https://gitgit.songsong.win/feed.json")
        XCTAssertEqual(APIURL.freshURL.absoluteString, "https://gitgit.songsong.win/api/fresh")
        XCTAssertEqual(APIURL.deviceURL.absoluteString, "https://gitgit.songsong.win/api/auth/device")
        XCTAssertEqual(APIURL.logoutURL.absoluteString, "https://gitgit.songsong.win/api/auth/logout")
        XCTAssertEqual(APIURL.identityURL.absoluteString, "https://gitgit.songsong.win/api/auth/me?mode=identity")
        XCTAssertEqual(APIURL.repoDetailPath(fullName: "apple/swift"), "/repos/apple/swift")
    }

    func testRequestsCarryTheFetchHeader() throws {
        let get = APIClient.request(url: APIURL.freshURL)
        XCTAssertEqual(get.httpMethod, "GET")
        XCTAssertEqual(get.value(forHTTPHeaderField: "x-gitgit-fetch"), "1")
        XCTAssertNil(get.httpBody)

        let post = APIClient.request(
            url: APIURL.deviceURL,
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
        XCTAssertTrue(APIError.network.message.contains("网络"))
    }
}

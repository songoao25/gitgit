import XCTest
@testable import gitgit

final class FeedParserTests: XCTestCase {
    func testDecodeSampleFeed() throws {
        let url = Bundle(for: FeedParserTests.self).url(forResource: "sample-feed", withExtension: "json")
            ?? Bundle.main.url(forResource: "sample-feed", withExtension: "json")
        let data: Data
        if let url {
            data = try Data(contentsOf: url)
        } else {
            data = try XCTUnwrap(Persistence.bundledSample())
        }
        let doc = try FeedParser.decode(data)
        XCTAssertFalse(doc.items.isEmpty)
        XCTAssertTrue(FeedParser.validFullName(doc.items[0].fullName))
        XCTAssertFalse(doc.items[0].displayHook(chinese: false).isEmpty)
    }

    func testRelativeMediaExpandsInsideRepo() {
        let url = FeedParser.resolveMedia("@docs/demo.png", fullName: "acme/tool", branch: "main")
        XCTAssertEqual(url, "https://raw.githubusercontent.com/acme/tool/main/docs/demo.png")
    }

    func testRelativeMediaRejectsTraversal() {
        XCTAssertNil(FeedParser.resolveMedia("@../../other/x.png", fullName: "acme/tool", branch: "main"))
        XCTAssertNil(FeedParser.resolveMedia("@/etc/passwd", fullName: "acme/tool", branch: "main"))
    }

    func testInvalidRepoDropped() throws {
        let json = """
        {"items":[{"full_name":"../etc/passwd","hook":"nope"},{"full_name":"acme/tool","hook":"Does a thing","stars":12}]}
        """.data(using: .utf8)!
        let doc = try FeedParser.decode(json)
        XCTAssertEqual(doc.items.map(\.fullName), ["acme/tool"])
    }

    func testChannelFilter() {
        let a = FeedItem(fullName: "a/one", name: "one", owner: "a", avatar: nil, description: nil, stars: 1, forks: 0, language: "Swift", topics: nil, license: nil, createdAt: nil, pushedAt: nil, defaultBranch: "main", homepage: nil, channels: ["ai"], hook: "AI tool", hookZh: nil, summary: nil, summaryZh: nil, install: nil, media: nil, mediaList: nil)
        let b = FeedItem(fullName: "b/two", name: "two", owner: "b", avatar: nil, description: nil, stars: 1, forks: 0, language: "Go", topics: nil, license: nil, createdAt: nil, pushedAt: nil, defaultBranch: "main", homepage: nil, channels: ["tools"], hook: "CLI", hookZh: nil, summary: nil, summaryZh: nil, install: nil, media: nil, mediaList: nil)
        let ai = FeedParser.filter([a, b], channel: .ai, blockedOwners: [], blockedRepos: [])
        XCTAssertEqual(ai.map(\.fullName), ["a/one"])
        let blocked = FeedParser.filter([a, b], channel: .recommend, blockedOwners: ["a"], blockedRepos: [])
        XCTAssertEqual(blocked.map(\.fullName), ["b/two"])
    }

    func testDeviceStartDecoding() throws {
        let json = """
        {"device_code":"abc1234567","user_code":"ABCD-EFGH","verification_uri":"https://github.com/login/device","expires_in":899,"interval":5}
        """.data(using: .utf8)!
        let start = try JSONDecoder().decode(DeviceStart.self, from: json)
        XCTAssertEqual(start.userCode, "ABCD-EFGH")
        XCTAssertEqual(start.interval, 5)
    }

    func testDevicePollPendingAndToken() throws {
        let pending = try JSONDecoder().decode(DevicePoll.self, from: Data(#"{"pending":true}"#.utf8))
        XCTAssertEqual(pending.pending, true)
        let done = try JSONDecoder().decode(DevicePoll.self, from: Data(#"{"ok":true,"access_token":"gho_exampletoken","user":{"id":1,"login":"octocat","avatar":""}}"#.utf8))
        XCTAssertEqual(done.accessToken, "gho_exampletoken")
        XCTAssertEqual(done.user?.login, "octocat")
    }

    func testSearchReposDecoding() throws {
        let json = """
        {"total_count":1,"items":[{"id":1,"full_name":"apple/swift","name":"swift","description":"The Swift Programming Language","stargazers_count":10,"forks_count":2,"language":"C++","owner":{"login":"apple","avatar_url":"https://avatars.githubusercontent.com/u/1"}}]}
        """.data(using: .utf8)!
        let res = try JSONDecoder().decode(SearchRepos.self, from: json)
        XCTAssertEqual(res.items.first?.fullName, "apple/swift")
        XCTAssertEqual(res.items.first?.asFeedItem().ownerLogin, "apple")
    }

    func testCommentThreadDecoding() throws {
        let json = """
        {"repo":"acme/tool","count":1,"comments":[{"id":9,"parent_id":null,"uid":3,"login":"octocat","avatar":"","body":"hello","created_at":1,"replies":[]}]}
        """.data(using: .utf8)!
        let thread = try JSONDecoder().decode(CommentThread.self, from: json)
        XCTAssertEqual(thread.comments.first?.body, "hello")
    }

    func testReadmeRewritesRelativeImages() {
        let html = #"<img src="docs/assets/rea-logo.png"><img src="https://camo.githubusercontent.com/x">"#
        let out = ReadmeHTML.rewrite(html, rawBase: "https://raw.githubusercontent.com/morluto/rea/main/")
        XCTAssertTrue(out.contains("https://raw.githubusercontent.com/morluto/rea/main/docs/assets/rea-logo.png"))
        XCTAssertTrue(out.contains("https://camo.githubusercontent.com/x"))
        let rooted = ReadmeHTML.rewrite(#"<img src="/morluto/rea/raw/main/docs/assets/rea-logo.png">"#, rawBase: "https://raw.githubusercontent.com/morluto/rea/main/")
        XCTAssertTrue(rooted.contains("https://raw.githubusercontent.com/morluto/rea/main/docs/assets/rea-logo.png"))
        let quoted = ReadmeHTML.rewrite("<img src='docs/assets/rea-logo.png'>", rawBase: "https://raw.githubusercontent.com/morluto/rea/main/")
        XCTAssertTrue(quoted.contains("https://raw.githubusercontent.com/morluto/rea/main/docs/assets/rea-logo.png"))
    }

    func testNewsParserDropsBadURLs() throws {
        let json = """
        {"items":[{"title":"Ok","url":"https://example.com/a","source":"HN","published":1},{"title":"Bad","url":"http://example.com/b","source":"HN"}]}
        """.data(using: .utf8)!
        let doc = try NewsParser.decode(json)
        XCTAssertEqual(doc.items.map(\.title), ["Ok"])
        let emptyImage = """
        {"items":[{"title":"Ok","url":"https://example.com/a","source":"HN","image":""}]}
        """.data(using: .utf8)!
        XCTAssertNil(try NewsParser.decode(emptyImage).items.first?.image)
    }

    func testWatchLaterRoundTrip() {
        let item = FeedItem(fullName: "acme/tool", name: "tool", owner: "acme", avatar: nil, description: "d", stars: 3, forks: 1, language: "Swift", topics: nil, license: nil, createdAt: nil, pushedAt: nil, defaultBranch: "main", homepage: nil, channels: nil, hook: "Does a thing", hookZh: "做一件事", summary: nil, summaryZh: nil, install: nil, media: nil, mediaList: nil)
        Persistence.setWatchLater([])
        XCTAssertTrue(Persistence.toggleWatch(item))
        XCTAssertTrue(Persistence.isWatching("acme/tool"))
        XCTAssertFalse(Persistence.toggleWatch(item))
        XCTAssertFalse(Persistence.isWatching("acme/tool"))
    }
}

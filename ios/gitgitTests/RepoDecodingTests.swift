import XCTest
@testable import gitgit

final class RepoDecodingTests: XCTestCase {
    private func decode<T: Decodable>(_ type: T.Type, _ json: String) throws -> T {
        try JSONDecoder().decode(T.self, from: Data(json.utf8))
    }

    func testNormalizedFeedItem() throws {
        let repo = try decode(Repo.self, """
        {
          "id": 1209966933,
          "full_name": "morluto/rea",
          "name": "rea",
          "owner": "morluto",
          "avatar": "https://avatars.githubusercontent.com/u/76467478",
          "description": "Reverse engineer anything.",
          "stars": 510459,
          "forks": 121395,
          "language": "TypeScript",
          "topics": ["cli", "ai"],
          "license": "MIT",
          "created_at": "2026-04-14T00:51:32Z",
          "pushed_at": "2026-12-25T14:21:24Z",
          "default_branch": "main",
          "homepage": "https://rea.tools/",
          "channels": ["recommend", "ai"],
          "hook": "Ask your coding agent.",
          "summary": "A longer summary.",
          "score": 177.5
        }
        """)

        XCTAssertEqual(repo.fullName, "morluto/rea")
        XCTAssertEqual(repo.name, "rea")
        XCTAssertEqual(repo.owner, "morluto")
        XCTAssertEqual(repo.avatarURL?.absoluteString, "https://avatars.githubusercontent.com/u/76467478")
        XCTAssertEqual(repo.descriptionText, "Reverse engineer anything.")
        XCTAssertEqual(repo.stars, 510459)
        XCTAssertEqual(repo.forks, 121395)
        XCTAssertEqual(repo.language, "TypeScript")
        XCTAssertEqual(repo.topics, ["cli", "ai"])
        XCTAssertEqual(repo.license, "MIT")
        XCTAssertEqual(repo.defaultBranch, "main")
        XCTAssertEqual(repo.homepage?.absoluteString, "https://rea.tools/")
        XCTAssertEqual(repo.channels, ["recommend", "ai"])
        XCTAssertEqual(repo.hook, "Ask your coding agent.")
        XCTAssertEqual(repo.summary, "A longer summary.")
        XCTAssertEqual(repo.score, 177.5)
        XCTAssertEqual(repo.githubID, 1209966933)
        // feed 池没有 url 字段，githubURL 回退到 github.com/<full_name>。
        XCTAssertEqual(repo.githubURL.absoluteString, "https://github.com/morluto/rea")
        XCTAssertEqual(repo.id, "morluto/rea")
    }

    func testGitHubSearchItemShape() throws {
        let repo = try decode(Repo.self, """
        {
          "id": 44838949,
          "full_name": "apple/swift",
          "name": "swift",
          "owner": {
            "login": "apple",
            "avatar_url": "https://avatars.githubusercontent.com/u/10639145?v=4"
          },
          "description": "The Swift Programming Language",
          "stargazers_count": 68700,
          "forks_count": 10300,
          "language": "Swift",
          "topics": ["swift", "compiler"],
          "license": {
            "key": "apache-2.0",
            "name": "Apache License 2.0",
            "spdx_id": "Apache-2.0"
          },
          "created_at": "2014-08-18T15:45:00Z",
          "pushed_at": "2026-12-24T00:00:00Z",
          "default_branch": "main",
          "html_url": "https://github.com/apple/swift",
          "url": "https://api.github.com/repos/apple/swift",
          "homepage": "https://swift.org",
          "score": 1.0
        }
        """)

        XCTAssertEqual(repo.fullName, "apple/swift")
        XCTAssertEqual(repo.name, "swift")
        XCTAssertEqual(repo.owner, "apple")
        XCTAssertEqual(repo.avatarURL?.absoluteString, "https://avatars.githubusercontent.com/u/10639145?v=4")
        XCTAssertEqual(repo.stars, 68700)
        XCTAssertEqual(repo.forks, 10300)
        XCTAssertEqual(repo.language, "Swift")
        XCTAssertEqual(repo.topics, ["swift", "compiler"])
        XCTAssertEqual(repo.license, "Apache-2.0")
        // GitHub 原始形状里 url 是 api.github.com，必须优先取 html_url。
        XCTAssertEqual(repo.webURL?.absoluteString, "https://github.com/apple/swift")
        XCTAssertEqual(repo.homepage?.absoluteString, "https://swift.org")
        XCTAssertEqual(repo.githubID, 44838949)
    }

    func testMinimalItemFallsBackToDefaults() throws {
        let repo = try decode(Repo.self, #"{"full_name":"only/name"}"#)
        XCTAssertEqual(repo.owner, "only")
        XCTAssertEqual(repo.name, "name")
        XCTAssertEqual(repo.stars, 0)
        XCTAssertEqual(repo.forks, 0)
        XCTAssertTrue(repo.topics.isEmpty)
        XCTAssertTrue(repo.channels.isEmpty)
        XCTAssertNil(repo.language)
        XCTAssertNil(repo.license)
        XCTAssertEqual(repo.githubURL.absoluteString, "https://github.com/only/name")
    }

    func testMissingFullNameFails() {
        XCTAssertThrowsError(try decode(Repo.self, #"{"name":"no-full-name"}"#))
        XCTAssertThrowsError(try decode(Repo.self, #"{"full_name":""}"#))
    }

    func testFeedEnvelope() throws {
        let envelope = try decode(FeedEnvelope.self, """
        {
          "source": "fresh",
          "generated_at": "2026-12-25T15:00:00.000Z",
          "partial": true,
          "items": [{"full_name": "a/b", "stars": 3}]
        }
        """)
        XCTAssertEqual(envelope.source, "fresh")
        XCTAssertEqual(envelope.generatedAt, "2026-12-25T15:00:00.000Z")
        XCTAssertEqual(envelope.partial, true)
        XCTAssertEqual(envelope.items.map(\.fullName), ["a/b"])
    }

    func testSearchEnvelope() throws {
        let envelope = try decode(SearchEnvelope.self, """
        {
          "total_count": 42,
          "incomplete_results": false,
          "filtered_count": 1,
          "has_more": true,
          "items": [{"full_name": "apple/swift", "stargazers_count": 10}]
        }
        """)
        XCTAssertEqual(envelope.totalCount, 42)
        XCTAssertEqual(envelope.incompleteResults, false)
        XCTAssertEqual(envelope.filteredCount, 1)
        XCTAssertEqual(envelope.hasMore, true)
        XCTAssertEqual(envelope.items.count, 1)

        let empty = try decode(SearchEnvelope.self, #"{"total_count":0,"items":[]}"#)
        XCTAssertEqual(empty.totalCount, 0)
        XCTAssertTrue(empty.items.isEmpty)
    }

    func testAuthResponses() throws {
        let identity = try decode(IdentityEnvelope.self, """
        {"configured": true, "identity": true,
         "user": {"id": 7, "login": "octocat", "avatar": "https://example.com/a.png"}}
        """)
        XCTAssertEqual(identity.configured, true)
        XCTAssertEqual(identity.identity, true)
        XCTAssertEqual(identity.user?.login, "octocat")
        XCTAssertEqual(identity.user?.id, 7)
        XCTAssertEqual(identity.user?.avatarURL?.absoluteString, "https://example.com/a.png")
        XCTAssertEqual(identity.outcome, .signedIn(identity.user!))

        let anonymous = try decode(IdentityEnvelope.self, #"{"configured":true,"user":null}"#)
        XCTAssertNil(anonymous.user)
        XCTAssertEqual(anonymous.outcome, .anonymous(configured: true))

        let start = try decode(DeviceStartResponse.self, """
        {"device_code":"device-1234567890","user_code":"ABCD-1234",
         "verification_uri":"https://github.com/login/device",
         "expires_in":900,"interval":5}
        """)
        XCTAssertEqual(start.deviceCode, "device-1234567890")
        XCTAssertEqual(start.userCode, "ABCD-1234")
        XCTAssertEqual(start.verificationURI, "https://github.com/login/device")
        XCTAssertEqual(start.expiresIn, 900)
        XCTAssertEqual(start.interval, 5)

        let pending = try decode(DevicePollResponse.self, #"{"pending":true}"#)
        XCTAssertEqual(pending.pending, true)
        XCTAssertNil(pending.user)

        let ok = try decode(DevicePollResponse.self, #"{"ok":true,"user":{"id":7,"login":"octocat"}}"#)
        XCTAssertEqual(ok.ok, true)
        XCTAssertEqual(ok.user?.login, "octocat")

        let logout = try decode(LogoutResponse.self, #"{"ok":true,"revoked":false,"revoke_failed":true}"#)
        XCTAssertEqual(logout.ok, true)
        XCTAssertEqual(logout.revokeFailed, true)

        let error = try decode(ErrorEnvelope.self, #"{"error":"expired_token"}"#)
        XCTAssertEqual(error.error, "expired_token")
    }

    /// 真实 me.js 最小合法样例与缺字段/类型错误/自相矛盾反例。
    /// 截断 200 必须落到 `.invalid`，不能与权威匿名混为一谈。
    func testIdentityEnvelopeStrictOutcomeMatrix() throws {
        let signedIn = try decode(IdentityEnvelope.self, """
        {"configured":true,"identity":true,"user":{"id":7,"login":"alice","avatar":"https://avatars.githubusercontent.com/u/7"}}
        """)
        let fullUser = try decode(AuthUser.self, #"{"id":7,"login":"alice","avatar":"https://avatars.githubusercontent.com/u/7"}"#)
        XCTAssertEqual(signedIn.outcome, .signedIn(fullUser))

        let minimalSignedIn = try decode(IdentityEnvelope.self, #"{"configured":true,"identity":true,"user":{"id":7,"login":"alice"}}"#)
        let minimalUser = try decode(AuthUser.self, #"{"id":7,"login":"alice"}"#)
        XCTAssertEqual(minimalSignedIn.outcome, .signedIn(minimalUser))

        // 真实匿名 fast-path 形状（显式 user:null、没有 identity 字段），以及显式 identity:false 的兼容形状。
        for json in [
            #"{"configured":true,"user":null,"starred":[],"starred_ok":true}"#,
            #"{"configured":true,"user":null}"#,
            #"{"configured":true,"identity":false,"user":null}"#,
            #"{"configured":false,"user":null}"#
        ] {
            let envelope = try decode(IdentityEnvelope.self, json)
            XCTAssertEqual(envelope.outcome, .anonymous(configured: !json.contains("\"configured\":false")), "json=\(json)")
        }

        let invalidPayloads = [
            "{}",
            #"{"configured":true}"#,
            #"{"configured":true,"identity":true}"#,
            #"{"configured":true,"identity":false}"#,
            #"{"user":null}"#,
            #"{"identity":false,"user":null}"#,
            #"{"configured":true,"identity":true,"user":null}"#,
            #"{"configured":true,"identity":false,"user":{"id":7,"login":"alice"}}"#,
            #"{"configured":"true","user":null}"#,
            #"{"configured":1,"user":null}"#,
            #"{"configured":true,"identity":"false","user":null}"#,
            #"{"configured":true,"identity":null,"user":null}"#,
            #"{"user":{"id":7,"login":"alice"}}"#,
            #"{"configured":true,"user":{"id":7,"login":"alice"}}"#,
            #"{"identity":true,"user":{"id":7,"login":"alice"}}"#,
            #"{"configured":true,"identity":"true","user":{"id":7,"login":"alice"}}"#,
            #"{"configured":true,"identity":true,"user":{"id":0,"login":"alice"}}"#,
            #"{"configured":true,"identity":true,"user":{"id":7,"login":"bad login"}}"#,
            #"{"configured":true,"identity":true,"user":{"id":7,"login":"alice","avatar":123}}"#,
            #"{"configured":true,"identity":true,"user":{"id":"7","login":"alice"}}"#,
            #"{"configured":true,"user":"alice"}"#,
            #"{"configured":true,"user":[]}"#,
            #"{"configured":null,"user":null}"#
        ]
        for json in invalidPayloads {
            let envelope = try decode(IdentityEnvelope.self, json)
            XCTAssertEqual(envelope.outcome, .invalid, "截断/畸形响应不能当权威匿名: \(json)")
        }
    }

    func testCompactCount() {
        XCTAssertEqual(GGFormat.compactCount(0), "0")
        XCTAssertEqual(GGFormat.compactCount(999), "999")
        XCTAssertEqual(GGFormat.compactCount(1000), "1k")
        XCTAssertEqual(GGFormat.compactCount(1234), "1.2k")
        XCTAssertEqual(GGFormat.compactCount(10000), "1万")
        XCTAssertEqual(GGFormat.compactCount(510459), "51万")
    }
}

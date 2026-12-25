import XCTest
@testable import gitgit

final class CookieVaultTests: XCTestCase {
    private let fixtureURL = TestSupport.fixtureBaseURL

    private func makeFixture(
        namespace: String = UUID().uuidString,
        keychain: InMemoryKeychainStore = InMemoryKeychainStore()
    ) throws -> (config: AppConfiguration, jar: CookieJar, vault: CookieVault, keychain: InMemoryKeychainStore, dir: URL) {
        let (config, dir) = try TestSupport.makeConfiguration(namespace: namespace)
        let jar = CookieJar()
        let vault = CookieVault(origin: config.origin, namespace: config.keychainNamespace, keychain: keychain, jar: jar)
        return (config, jar, vault, keychain, dir)
    }

    private func sessionResponse(cookieHeader: String, url: URL = TestSupport.fixtureBaseURL) -> HTTPURLResponse {
        HTTPURLResponse(
            url: url,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: ["Set-Cookie": cookieHeader]
        )!
    }

    private func goodSnapshot(for config: AppConfiguration, value: String = "session-token-abc123", expires: Date? = nil) -> StoredSessionCookie {
        StoredSessionCookie(
            origin: config.origin.description,
            name: CookieVault.sessionCookieName,
            value: value,
            domain: config.origin.host,
            path: "/",
            expiresAt: expires ?? Date().addingTimeInterval(3600),
            secure: true,
            httpOnly: true
        )
    }

    func testSavePersistsOnlyValidCurrentOriginSessionUnderConfiguredNamespace() throws {
        let f = try makeFixture()
        defer { TestSupport.cleanup(f.dir) }

        f.jar.ingest(response: sessionResponse(cookieHeader: TestSupport.sessionSetCookie))
        f.vault.saveFromJar()

        let snapshot = try XCTUnwrap(f.keychain.snapshot(service: f.config.keychainNamespace, account: f.vault.account))
        XCTAssertEqual(snapshot.origin, f.config.origin.description)
        XCTAssertEqual(snapshot.name, "__Host-gg_session")
        XCTAssertEqual(snapshot.value, "session-token-abc123")
        XCTAssertEqual(snapshot.domain, TestSupport.fixtureHost)
        XCTAssertEqual(snapshot.path, "/")
        XCTAssertTrue(snapshot.secure)
        XCTAssertTrue(snapshot.httpOnly)
        XCTAssertNotNil(snapshot.expiresAt)
        XCTAssertTrue(f.keychain.keys.allSatisfy { $0.service == f.config.keychainNamespace })
        XCTAssertFalse(f.keychain.keys.contains { $0.service == AppConfiguration.productionKeychainNamespace })
    }

    func testRestoreFromVaultForExactOriginAndSendsOnlyThere() throws {
        let f = try makeFixture()
        defer { TestSupport.cleanup(f.dir) }

        f.jar.ingest(response: sessionResponse(cookieHeader: TestSupport.sessionSetCookie))
        f.vault.saveFromJar()

        // 新的 jar/vault（模拟冷启动），同一配置命名空间可恢复。
        let newJar = CookieJar()
        let newVault = CookieVault(origin: f.config.origin, namespace: f.config.keychainNamespace, keychain: f.keychain, jar: newJar)
        newVault.restoreIfNeeded()

        XCTAssertEqual(newJar.cookies(for: f.config.origin).map(\.name), ["__Host-gg_session"])
        XCTAssertEqual(
            newJar.cookieHeader(for: fixtureURL.appending(path: "api/auth/me")),
            "__Host-gg_session=session-token-abc123"
        )
        XCTAssertNil(
            newJar.cookieHeader(for: URL(string: "https://other.example/api/auth/me")!),
            "不同 origin 不附带 fixture cookie"
        )
        XCTAssertNil(
            newJar.cookieHeader(for: URL(string: "https://\(TestSupport.productionHost)/api/auth/me")!)
        )
    }

    func testRestoreRejectsSnapshotWithWrongOriginOrInvalidHostOnlyAttributes() throws {
        let f = try makeFixture()
        defer { TestSupport.cleanup(f.dir) }

        var invalidSnapshots: [StoredSessionCookie] = []

        var wrongOrigin = goodSnapshot(for: f.config)
        wrongOrigin.origin = "https://other.example"
        invalidSnapshots.append(wrongOrigin)

        var wrongDomain = goodSnapshot(for: f.config)
        wrongDomain.domain = "other.example"
        invalidSnapshots.append(wrongDomain)

        var dottedDomain = goodSnapshot(for: f.config)
        dottedDomain.domain = ".\(TestSupport.fixtureHost)"
        invalidSnapshots.append(dottedDomain)

        var wrongPath = goodSnapshot(for: f.config)
        wrongPath.path = "/api"
        invalidSnapshots.append(wrongPath)

        var insecure = goodSnapshot(for: f.config)
        insecure.secure = false
        invalidSnapshots.append(insecure)

        var notHTTPOnly = goodSnapshot(for: f.config)
        notHTTPOnly.httpOnly = false
        invalidSnapshots.append(notHTTPOnly)

        var emptyValue = goodSnapshot(for: f.config)
        emptyValue.value = ""
        invalidSnapshots.append(emptyValue)

        for snapshot in invalidSnapshots {
            f.keychain.write(snapshot: snapshot, service: f.config.keychainNamespace, account: f.vault.account)
            f.vault.restoreIfNeeded()
            XCTAssertNil(f.jar.sessionCookie(for: f.config.origin), "非法快照不应被恢复: \(snapshot)")
            XCTAssertNil(f.keychain.snapshot(service: f.config.keychainNamespace, account: f.vault.account), "非法快照应被删除")
        }
    }

    func testRestoreRejectsExpiredSnapshot() throws {
        let f = try makeFixture()
        defer { TestSupport.cleanup(f.dir) }

        let expired = goodSnapshot(for: f.config, expires: Date().addingTimeInterval(-60))
        f.keychain.write(snapshot: expired, service: f.config.keychainNamespace, account: f.vault.account)
        f.vault.restoreIfNeeded()
        XCTAssertNil(f.jar.sessionCookie(for: f.config.origin))
        XCTAssertNil(f.keychain.snapshot(service: f.config.keychainNamespace, account: f.vault.account))
    }

    func testRestoreDoesNotOverwriteExistingJarCookie() throws {
        let f = try makeFixture()
        defer { TestSupport.cleanup(f.dir) }

        f.jar.ingest(response: sessionResponse(
            cookieHeader: "__Host-gg_session=fresh-in-jar; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"
        ))
        let older = goodSnapshot(for: f.config, value: "older-vault-copy")
        f.keychain.write(snapshot: older, service: f.config.keychainNamespace, account: f.vault.account)

        f.vault.restoreIfNeeded()

        XCTAssertEqual(f.jar.sessionCookie(for: f.config.origin)?.value, "fresh-in-jar")
        XCTAssertEqual(f.jar.cookieHeader(for: fixtureURL), "__Host-gg_session=fresh-in-jar")
    }

    func testClearOnlyClearsCurrentOriginAndItsKeychainItem() throws {
        let f = try makeFixture()
        defer { TestSupport.cleanup(f.dir) }

        let otherOrigin = try XCTUnwrap(Origin(url: URL(string: "https://other.example")!))
        let decoy = StoredCookie(
            name: "my_gg_session_extra",
            value: "keep-me",
            domain: "other.example",
            path: "/",
            expiresAt: Date().addingTimeInterval(3600),
            secure: true,
            httpOnly: false
        )
        f.jar.set(decoy, for: otherOrigin)
        f.jar.ingest(response: sessionResponse(cookieHeader: TestSupport.sessionSetCookie))
        XCTAssertEqual(f.jar.cookies(for: f.config.origin).count, 1)

        // 其他命名空间/生产 keychain 的条目不应被误删。
        let productionKey = InMemoryKeychainStore.ItemKey(
            service: AppConfiguration.productionKeychainNamespace,
            account: "session|https://\(TestSupport.productionHost)"
        )
        f.keychain.write(Data("prod".utf8), service: productionKey.service, account: productionKey.account)

        f.vault.saveFromJar()
        f.vault.clear()

        XCTAssertTrue(f.jar.cookies(for: f.config.origin).isEmpty)
        XCTAssertEqual(f.jar.cookies(for: otherOrigin).map(\.name), ["my_gg_session_extra"], "不能按名字子串误删其他 origin 的 cookie")
        XCTAssertNil(f.keychain.snapshot(service: f.config.keychainNamespace, account: f.vault.account))
        XCTAssertNotNil(f.keychain.read(service: productionKey.service, account: productionKey.account), "生产 keychain 命名空间不应被触碰")
    }

    func testKeychainNamespacesAreIsolatedBetweenFixtureConfigs() throws {
        let fA = try makeFixture(namespace: "isolated-a")
        let fB = try makeFixture(namespace: "isolated-b", keychain: fA.keychain)
        defer {
            TestSupport.cleanup(fA.dir)
            TestSupport.cleanup(fB.dir)
        }

        fA.jar.ingest(response: sessionResponse(cookieHeader: TestSupport.sessionSetCookie))
        fA.vault.saveFromJar()
        XCTAssertNotNil(fA.keychain.snapshot(service: fA.config.keychainNamespace, account: fA.vault.account))

        fB.vault.restoreIfNeeded()
        XCTAssertNil(fB.jar.sessionCookie(for: fB.config.origin), "不同 fixture 命名空间不能互相恢复会话")
        XCTAssertNotNil(fA.keychain.snapshot(service: fA.config.keychainNamespace, account: fA.vault.account))
    }

    func testCookieJarRejectsDottedDomainCookieAndClearsExpiredSession() throws {
        let f = try makeFixture()
        defer { TestSupport.cleanup(f.dir) }

        let response = sessionResponse(cookieHeader: """
        __Host-gg_session=good-token; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600, \
        evil=bad; Domain=.fixture.gitgit.test; Path=/; Secure; Max-Age=3600
        """)
        f.jar.ingest(response: response)

        XCTAssertEqual(f.jar.cookies(for: f.config.origin).map(\.name), ["__Host-gg_session"])

        let clearResponse = sessionResponse(cookieHeader: """
        __Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0
        """)
        f.jar.ingest(response: clearResponse)
        XCTAssertNil(f.jar.sessionCookie(for: f.config.origin))
    }
}

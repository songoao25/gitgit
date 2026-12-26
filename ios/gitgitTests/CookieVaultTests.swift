import XCTest
import CryptoKit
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

    private func makeMarkerFixture(
        namespace: String = UUID().uuidString,
        keychain: InMemoryKeychainStore = InMemoryKeychainStore(),
        markerFiles: InMemoryMarkerFileStore = InMemoryMarkerFileStore()
    ) throws -> (
        config: AppConfiguration,
        jar: CookieJar,
        vault: CookieVault,
        keychain: InMemoryKeychainStore,
        markerFiles: InMemoryMarkerFileStore,
        markerURL: URL,
        dir: URL
    ) {
        let (config, dir) = try TestSupport.makeConfiguration(namespace: namespace)
        let jar = CookieJar()
        let markerURL = config.cacheDirectory.appending(path: "session-invalidated.marker")
        let vault = CookieVault(
            origin: config.origin,
            namespace: config.keychainNamespace,
            keychain: keychain,
            jar: jar,
            invalidatedMarkerURL: markerURL,
            markerFiles: markerFiles
        )
        return (config, jar, vault, keychain, markerFiles, markerURL, dir)
    }

    private func digest(_ value: String) -> String {
        SHA256.hash(data: Data(value.utf8)).map { String(format: "%02x", $0) }.joined()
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
        _ = f.keychain.write(Data("prod".utf8), service: productionKey.service, account: productionKey.account)

        f.vault.saveFromJar()
        f.vault.clear()

        XCTAssertTrue(f.jar.cookies(for: f.config.origin).isEmpty)
        XCTAssertEqual(f.jar.cookies(for: otherOrigin).map(\.name), ["my_gg_session_extra"], "不能按名字子串误删其他 origin 的 cookie")
        XCTAssertNil(f.keychain.snapshot(service: f.config.keychainNamespace, account: f.vault.account))
        XCTAssertNotNil(f.keychain.rawData(service: productionKey.service, account: productionKey.account), "生产 keychain 命名空间不应被触碰")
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

    // MARK: - Keychain I/O failure handling

    func testClearDeleteFailureWritesInvalidationMarkerAndBlocksColdStartRestore() throws {
        let f = try makeFixture()
        defer { TestSupport.cleanup(f.dir) }

        f.jar.ingest(response: sessionResponse(cookieHeader: TestSupport.sessionSetCookie))
        XCTAssertEqual(f.vault.saveFromJar(), .persisted)
        XCTAssertEqual(f.keychain.snapshot(service: f.config.keychainNamespace, account: f.vault.account)?.value,
                       "session-token-abc123")

        // 删除 I/O 失败：必须写持久失效标记，且不能当成功。
        f.keychain.setFailures(delete: true)
        let result = f.vault.clear()
        guard case .invalidatedPendingDeletion = result else {
            return XCTFail("删除失败应返回 invalidatedPendingDeletion，实际 \(result)")
        }
        XCTAssertTrue(f.jar.cookies(for: f.config.origin).isEmpty)
        XCTAssertNil(f.keychain.snapshot(service: f.config.keychainNamespace, account: f.vault.account),
                     "旧快照必须已被失效标记覆盖，不能仍是可还原会话")
        XCTAssertTrue(f.keychain.hasInvalidationMarker(service: f.config.keychainNamespace, account: f.vault.account))

        // 冷启动：读取到失效标记，不还原，也不发送旧凭证。
        let coldJar = CookieJar()
        let coldVault = CookieVault(origin: f.config.origin, namespace: f.config.keychainNamespace,
                                    keychain: f.keychain, jar: coldJar)
        XCTAssertEqual(coldVault.restoreIfNeeded(), .invalidated)
        XCTAssertNil(coldJar.sessionCookie(for: f.config.origin))
        XCTAssertNil(coldJar.cookieHeader(for: fixtureURL))

        // 删除恢复后重试清理：标记与残留均被清掉。
        f.keychain.clearFailures()
        XCTAssertEqual(coldVault.clear(), .cleared)
        XCTAssertNil(f.keychain.rawData(service: f.config.keychainNamespace, account: f.vault.account))
        let coldJar2 = CookieJar()
        let coldVault2 = CookieVault(origin: f.config.origin, namespace: f.config.keychainNamespace,
                                     keychain: f.keychain, jar: coldJar2)
        XCTAssertEqual(coldVault2.restoreIfNeeded(), .nothingToRestore)
        XCTAssertNil(coldJar2.sessionCookie(for: f.config.origin))
    }

    func testClearFailureWhenDeleteAndMarkerWriteBothFailKeepsStateConsistent() throws {
        let f = try makeFixture()
        defer { TestSupport.cleanup(f.dir) }

        f.jar.ingest(response: sessionResponse(cookieHeader: TestSupport.sessionSetCookie))
        XCTAssertEqual(f.vault.saveFromJar(), .persisted)

        f.keychain.setFailures(write: true, delete: true)
        let result = f.vault.clear()
        guard case .failed = result else {
            return XCTFail("删除与失效标记都失败应返回 failed，实际 \(result)")
        }
        // 无法确认失效时不得清 jar：UI 仍是已登录、请求仍带旧凭证、Keychain 仍存同一旧凭证。
        XCTAssertEqual(f.jar.sessionCookie(for: f.config.origin)?.value, "session-token-abc123")
        XCTAssertEqual(f.keychain.snapshot(service: f.config.keychainNamespace, account: f.vault.account)?.value,
                       "session-token-abc123")

        // 故障恢复后重试成功。
        f.keychain.clearFailures()
        XCTAssertEqual(f.vault.clear(), .cleared)
        XCTAssertTrue(f.jar.cookies(for: f.config.origin).isEmpty)
        XCTAssertNil(f.keychain.rawData(service: f.config.keychainNamespace, account: f.vault.account))
    }

    func testRestoreReadFailureFailsClosedWithoutWipingStoredSnapshot() throws {
        let f = try makeFixture()
        defer { TestSupport.cleanup(f.dir) }

        f.jar.ingest(response: sessionResponse(cookieHeader: TestSupport.sessionSetCookie))
        XCTAssertEqual(f.vault.saveFromJar(), .persisted)

        let coldJar = CookieJar()
        let coldVault = CookieVault(origin: f.config.origin, namespace: f.config.keychainNamespace,
                                    keychain: f.keychain, jar: coldJar)
        f.keychain.setFailures(read: true)
        guard case .failed = coldVault.restoreIfNeeded() else {
            return XCTFail("读取失败必须 fail closed 并返回 failed")
        }
        XCTAssertNil(coldJar.sessionCookie(for: f.config.origin), "读取失败不能还原/发送任何凭证")

        // 读取恢复后快照仍在，可正常还原。
        f.keychain.clearFailures()
        XCTAssertEqual(f.keychain.snapshot(service: f.config.keychainNamespace, account: f.vault.account)?.value,
                       "session-token-abc123")
        XCTAssertEqual(coldVault.restoreIfNeeded(), .restored)
        XCTAssertEqual(coldJar.sessionCookie(for: f.config.origin)?.value, "session-token-abc123")
    }

    func testSaveWriteFailureReportsFailureAndPreservesOldSnapshot() throws {
        let f = try makeFixture()
        defer { TestSupport.cleanup(f.dir) }

        f.jar.ingest(response: sessionResponse(cookieHeader: TestSupport.sessionSetCookie))
        XCTAssertEqual(f.vault.saveFromJar(), .persisted)
        f.jar.ingest(response: sessionResponse(
            cookieHeader: "__Host-gg_session=rotated-token; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"
        ))
        f.keychain.setFailures(write: true)
        guard case .failed = f.vault.saveFromJar() else {
            return XCTFail("写入失败必须返回 failed，不能冒充已持久化")
        }
        // vault 本身不滚动 jar；回滚由 SessionGate 负责。Keychain 仍是旧快照。
        XCTAssertEqual(f.keychain.snapshot(service: f.config.keychainNamespace, account: f.vault.account)?.value,
                       "session-token-abc123")
    }

    // MARK: - File invalidation fallback binding & full-origin block

    func testClearWithUnknownJarBindsFileMarkerToActuallyStoredSnapshot() throws {
        let f = try makeMarkerFixture()
        defer { TestSupport.cleanup(f.dir) }

        // 先制造旧 A 的文件摘要标记，再让 Keychain 中实际存着新 B，同时 jar 为空。
        f.jar.ingest(response: sessionResponse(
            cookieHeader: "__Host-gg_session=old-A-token; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"
        ))
        XCTAssertEqual(f.vault.saveFromJar(), .persisted)
        f.keychain.setFailures(write: true, delete: true)
        guard case .invalidatedPendingDeletion = f.vault.clear() else {
            return XCTFail("旧 A 清除应写失效标记")
        }
        let oldMarker = try XCTUnwrap(f.markerFiles.marker(at: f.markerURL))
        XCTAssertEqual(oldMarker.invalidatedValueDigest, digest("old-A-token"))

        f.keychain.clearFailures()
        f.markerFiles.setFailures(remove: true) // 旧 A marker 无法删除，但允许覆盖写
        f.keychain.write(
            snapshot: goodSnapshot(for: f.config, value: "new-B-token"),
            service: f.config.keychainNamespace,
            account: f.vault.account
        )
        XCTAssertNil(f.jar.sessionCookie(for: f.config.origin), "jar 为空，模拟服务端清除后调用")

        // jar 无凭证时，fallback 必须读取实际快照并绑定 B，而不是复用旧 A 摘要。
        f.keychain.setFailures(write: true, delete: true)
        guard case .invalidatedPendingDeletion = f.vault.clearStoredCredential() else {
            return XCTFail("应绑定实际快照并写入失效标记")
        }
        let newMarker = try XCTUnwrap(f.markerFiles.marker(at: f.markerURL))
        XCTAssertEqual(newMarker.invalidatedValueDigest, digest("new-B-token"))
        XCTAssertNotEqual(newMarker.invalidatedValueDigest, oldMarker.invalidatedValueDigest)

        // 冷启动：B 被新标记阻断，不能还原/发送。
        let coldJar = CookieJar()
        let coldVault = CookieVault(
            origin: f.config.origin,
            namespace: f.config.keychainNamespace,
            keychain: f.keychain,
            jar: coldJar,
            invalidatedMarkerURL: f.markerURL,
            markerFiles: f.markerFiles
        )
        XCTAssertEqual(coldVault.restoreIfNeeded(), .invalidated)
        XCTAssertNil(coldJar.sessionCookie(for: f.config.origin))
    }

    func testClearWithUnreadableKeychainWritesFullOriginBlockMarker() throws {
        let f = try makeMarkerFixture()
        defer { TestSupport.cleanup(f.dir) }

        f.jar.ingest(response: sessionResponse(
            cookieHeader: "__Host-gg_session=old-A-token; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"
        ))
        XCTAssertEqual(f.vault.saveFromJar(), .persisted)
        f.keychain.setFailures(write: true, delete: true)
        guard case .invalidatedPendingDeletion = f.vault.clear() else {
            return XCTFail("旧 A 清除应写失效标记")
        }

        f.keychain.clearFailures()
        f.keychain.write(
            snapshot: goodSnapshot(for: f.config, value: "new-B-token"),
            service: f.config.keychainNamespace,
            account: f.vault.account
        )
        f.jar.clear(origin: f.config.origin)
        f.markerFiles.setFailures(remove: true) // 旧 A marker 无法删除，但可覆盖
        // Keychain 删除/写入/读取都失败：无法知道实际快照，必须写当前 origin 全阻断。
        f.keychain.setFailures(read: true, write: true, delete: true)

        guard case .invalidatedPendingDeletion = f.vault.clearStoredCredential() else {
            return XCTFail("未知快照应写全阻断并报告待删除")
        }
        let marker = try XCTUnwrap(f.markerFiles.marker(at: f.markerURL))
        XCTAssertNil(marker.invalidatedValueDigest, "未知实际快照时必须全阻断，不能复用旧摘要")
        XCTAssertEqual(marker.invalidatedOrigin, f.config.origin.description)

        // 读取恢复后冷启动：Keychain 中 B 仍被全阻断标记拒绝还原。
        f.keychain.clearFailures()
        let coldJar = CookieJar()
        let coldVault = CookieVault(
            origin: f.config.origin,
            namespace: f.config.keychainNamespace,
            keychain: f.keychain,
            jar: coldJar,
            invalidatedMarkerURL: f.markerURL,
            markerFiles: f.markerFiles
        )
        XCTAssertEqual(coldVault.restoreIfNeeded(), .invalidated)
        XCTAssertNil(coldJar.sessionCookie(for: f.config.origin))
    }

    func testClearAllFallbacksFailReturnsFailedAndBlocksSameProcessRestore() throws {
        let f = try makeMarkerFixture()
        defer { TestSupport.cleanup(f.dir) }

        f.jar.ingest(response: sessionResponse(
            cookieHeader: "__Host-gg_session=old-A-token; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"
        ))
        XCTAssertEqual(f.vault.saveFromJar(), .persisted)
        f.keychain.setFailures(write: true, delete: true)
        guard case .invalidatedPendingDeletion = f.vault.clear() else {
            return XCTFail("旧 A 清除应写失效标记")
        }

        f.keychain.clearFailures()
        f.keychain.write(
            snapshot: goodSnapshot(for: f.config, value: "new-B-token"),
            service: f.config.keychainNamespace,
            account: f.vault.account
        )
        f.jar.clear(origin: f.config.origin)
        f.markerFiles.setFailures(write: true) // 文件兜底也写不进去
        f.keychain.setFailures(write: true, delete: true)

        guard case .failed = f.vault.clearStoredCredential() else {
            return XCTFail("Keychain 标记与文件标记都失败时必须明确 failed")
        }
        // 当前进程内不得从 Keychain 把 B 还原出来（旧 A marker 不阻断 B）。
        XCTAssertEqual(f.vault.restoreIfNeeded(), .invalidated)
        XCTAssertNil(f.jar.sessionCookie(for: f.config.origin))
    }

    func testSaveFailsWhenFullOriginBlockMarkerCannotBeRemoved() throws {
        let f = try makeMarkerFixture()
        defer { TestSupport.cleanup(f.dir) }

        f.markerFiles.store(
            InvalidatedSessionFileMarker(
                invalidatedOrigin: f.config.origin.description,
                invalidatedValueDigest: nil
            ),
            at: f.markerURL
        )
        f.markerFiles.setFailures(remove: true) // 全阻断标记删不掉

        f.jar.ingest(response: sessionResponse(
            cookieHeader: "__Host-gg_session=new-B-token; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"
        ))
        guard case .failed = f.vault.saveFromJar() else {
            return XCTFail("冷启动仍被全阻断标记拒绝时必须报告持久化失败，不能冒充成功")
        }

        // 冷启动确认：Keychain 里的 B 被全阻断标记拒绝还原。
        let coldJar = CookieJar()
        let coldVault = CookieVault(
            origin: f.config.origin,
            namespace: f.config.keychainNamespace,
            keychain: f.keychain,
            jar: coldJar,
            invalidatedMarkerURL: f.markerURL,
            markerFiles: f.markerFiles
        )
        XCTAssertEqual(coldVault.restoreIfNeeded(), .invalidated)
        XCTAssertNil(coldJar.sessionCookie(for: f.config.origin))
    }
}

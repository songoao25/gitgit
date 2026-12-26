import XCTest

final class CoreFlowTests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    func testOnboardingSkipThenCoreTabs() throws {
        let app = XCUIApplication()
        app.launchArguments = ["-uitest"]
        app.launch()

        let skip = app.buttons["onboarding.skip"]
        if skip.waitForExistence(timeout: 4) {
            skip.tap()
        }

        let card = app.descendants(matching: .any)["feed.card"]
        XCTAssertTrue(card.waitForExistence(timeout: 8))

        app.tabBars.buttons["发现"].tap()
        XCTAssertTrue(app.navigationBars["发现"].waitForExistence(timeout: 4))

        app.tabBars.buttons["我的"].tap()
        XCTAssertTrue(app.navigationBars["我的"].waitForExistence(timeout: 4))

        app.tabBars.buttons["刷"].tap()
        XCTAssertTrue(app.buttons["channel.recommend"].waitForExistence(timeout: 4))
        app.buttons["channel.news"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["news.card"].waitForExistence(timeout: 6) || app.staticTexts["资讯暂时没刷出来"].exists)
    }

    func testSearchScreenExists() throws {
        let app = XCUIApplication()
        app.launchArguments = ["-uitest", "-skipOnboarding"]
        app.launch()
        app.tabBars.buttons["发现"].tap()
        XCTAssertTrue(app.navigationBars["发现"].waitForExistence(timeout: 6))
    }
}

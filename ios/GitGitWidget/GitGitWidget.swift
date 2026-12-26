import ActivityKit
import SwiftUI
import WidgetKit

struct FeedEntry: TimelineEntry {
    let date: Date
    let item: RepoItem?
    let unread: Int
}

struct FeedProvider: TimelineProvider {
    func placeholder(in context: Context) -> FeedEntry {
        FeedEntry(date: Date(), item: nil, unread: 0)
    }
    func getSnapshot(in context: Context, completion: @escaping (FeedEntry) -> Void) {
        completion(load())
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<FeedEntry>) -> Void) {
        let entry = load()
        completion(Timeline(entries: [entry], policy: .after(Date().addingTimeInterval(1800))))
    }
    private func load() -> FeedEntry {
        let suite = UserDefaults(suiteName: "group.win.songsong.gitgit")
        let item = suite?.data(forKey: "widget.item").flatMap { try? JSONDecoder().decode(RepoItem.self, from: $0) }
        let unread = suite?.integer(forKey: "widget.unread") ?? 0
        return FeedEntry(date: Date(), item: item, unread: unread)
    }
}

struct FeedWidgetView: View {
    var entry: FeedEntry
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("gitgit").font(.system(.headline, design: .serif).weight(.heavy))
            Text(entry.item?.repoName ?? Copy.t("打开 gitgit 刷项目", "Open gitgit to browse"))
                .font(.subheadline.weight(.semibold))
            Text(entry.item?.displayHook ?? Copy.unofficial)
                .font(.caption)
                .lineLimit(3)
            if entry.unread > 0 {
                Text(Copy.t("\(entry.unread) 条未读通知", "\(entry.unread) unread"))
                    .font(.caption2)
            }
        }
        .padding()
        .containerBackground(for: .widget) {
            ContainerRelativeShape().fill(.clear)
        }
    }
}

struct FeedWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "win.songsong.gitgit.feed", provider: FeedProvider()) { entry in
            FeedWidgetView(entry: entry)
        }
        .configurationDisplayName("gitgit")
        .description(Copy.t("当前推荐项目", "Current recommended repo"))
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct InboxAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var unread: Int
        var title: String
    }
    var name: String
}

struct InboxLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: InboxAttributes.self) { context in
            HStack {
                Text("gitgit").font(.system(.headline, design: .serif))
                Spacer()
                Text(context.state.title).lineLimit(1)
                Text("\(context.state.unread)").font(.headline.monospacedDigit())
            }
            .padding()
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Text("gitgit").font(.system(.caption, design: .serif)) }
                DynamicIslandExpandedRegion(.trailing) { Text("\(context.state.unread)") }
                DynamicIslandExpandedRegion(.bottom) { Text(context.state.title).lineLimit(2) }
            } compactLeading: {
                Text("git")
            } compactTrailing: {
                Text("\(context.state.unread)")
            } minimal: {
                Text("\(context.state.unread)")
            }
        }
    }
}

@main
struct GitGitWidgetBundle: WidgetBundle {
    var body: some Widget {
        FeedWidget()
        InboxLiveActivity()
    }
}

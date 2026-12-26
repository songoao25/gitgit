import Foundation

enum NewsParser {
    static func decode(_ data: Data) throws -> NewsDocument {
        let doc = try JSONDecoder().decode(NewsDocument.self, from: data)
        let items = doc.items.compactMap(sanitize)
        return NewsDocument(items: items, partial: doc.partial, sample: doc.sample)
    }

    static func sanitize(_ item: NewsItem) -> NewsItem? {
        let title = item.title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty, let url = URL(string: item.url), url.scheme == "https" else { return nil }
        var next = item
        next.title = title
        let image = item.image?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if image.isEmpty || URL(string: image)?.scheme != "https" {
            next.image = nil
        } else {
            next.image = image
        }
        return next
    }

    static func relative(_ published: Double?) -> String {
        guard let published, published > 0 else { return "" }
        let date = Date(timeIntervalSince1970: published > 10_000_000_000 ? published / 1000 : published)
        let sec = Int(Date().timeIntervalSince(date))
        if sec < 3600 { return "刚刚" }
        if sec < 86400 { return "\(max(1, sec / 3600)) 小时前" }
        return "\(max(1, sec / 86400)) 天前"
    }
}

import Foundation

enum FeedParser {
    static func decode(_ data: Data) throws -> FeedDocument {
        let doc = try JSONDecoder().decode(FeedDocument.self, from: data)
        let items = doc.items.compactMap(sanitize)
        return FeedDocument(
            schemaVersion: doc.schemaVersion,
            generatedAt: doc.generatedAt,
            count: items.count,
            items: items,
            sample: doc.sample
        )
    }

    static func sanitize(_ item: FeedItem) -> FeedItem? {
        guard validFullName(item.fullName) else { return nil }
        var next = item
        let branch = validBranch(item.defaultBranch) ? (item.defaultBranch ?? "main") : "main"
        next.defaultBranch = branch
        if let list = item.mediaList {
            next.mediaList = list.compactMap { media in
                guard let url = resolveMedia(media.u, fullName: item.fullName, branch: branch) else { return nil }
                var m = media
                m.u = url
                return m
            }
        }
        if let media = item.media {
            next.media = resolveMedia(media, fullName: item.fullName, branch: branch)
        }
        return next
    }

    static func resolveMedia(_ raw: String, fullName: String, branch: String) -> String? {
        let u = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if u.hasPrefix("https://") { return u }
        guard u.hasPrefix("@"), validRelative(u) else { return nil }
        let rel = String(u.dropFirst())
        return "https://raw.githubusercontent.com/\(fullName)/\(branch)/\(rel)"
    }

    static func coverURL(for item: FeedItem) -> URL? {
        if let list = item.mediaList {
            let ranked = list.sorted { mediaScore($0) > mediaScore($1) }
            if let first = ranked.first, let url = URL(string: first.u) { return url }
        }
        if let media = item.media, let url = URL(string: media) { return url }
        return URL(string: "https://opengraph.githubassets.com/1/\(item.fullName)")
    }

    static func mediaScore(_ m: FeedMedia) -> Int {
        let u = m.u.lowercased()
        if u.contains("badge") || u.contains("shields.io") || u.hasSuffix(".svg") { return -1 }
        if m.t == "video" { return 100 }
        if m.t == "gif" { return 90 }
        if m.k == "demo" { return 80 }
        if m.k == "shot" { return 60 }
        return 50
    }

    static func validFullName(_ s: String) -> Bool {
        let parts = s.split(separator: "/", omittingEmptySubsequences: false)
        guard parts.count == 2 else { return false }
        return validLogin(String(parts[0])) &&
            String(parts[1]).range(of: #"^[A-Za-z0-9._-]{1,100}$"#, options: .regularExpression) != nil &&
            parts[1] != "." && parts[1] != ".."
    }

    static func validLogin(_ s: String) -> Bool {
        s.range(of: #"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$"#, options: .regularExpression) != nil
    }

    static func validBranch(_ s: String?) -> Bool {
        guard let s, !s.isEmpty, s.count <= 200, !s.contains(".."), !s.hasPrefix("/"), !s.hasSuffix("/") else { return false }
        return s.range(of: #"^[\w./-]+$"#, options: .regularExpression) != nil
    }

    static func validRelative(_ u: String) -> Bool {
        guard u.hasPrefix("@"), u.count <= 2048 else { return false }
        let rel = String(u.dropFirst())
        if rel.isEmpty || rel.hasPrefix("/") { return false }
        if rel.contains("\\") || rel.contains("..") { return false }
        return true
    }

    static func filter(_ items: [FeedItem], channel: Channel, blockedOwners: Set<String>, blockedRepos: Set<String>) -> [FeedItem] {
        items.filter { item in
            if blockedRepos.contains(item.fullName.lowercased()) { return false }
            if blockedOwners.contains(item.ownerLogin.lowercased()) { return false }
            if channel == .following { return true }
            if channel == .recommend { return true }
            return (item.channels ?? []).contains(channel.rawValue)
        }
    }
}

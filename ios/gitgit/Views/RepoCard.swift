import SwiftUI

struct RepoCard: View {
    let repo: Repo

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 10) {
                AvatarView(url: repo.avatarURL, name: repo.owner, size: 32)
                VStack(alignment: .leading, spacing: 1) {
                    Text(repo.name)
                        .font(.headline)
                        .foregroundStyle(GGColor.text)
                        .lineLimit(1)
                    Text(repo.owner)
                        .font(.caption)
                        .foregroundStyle(GGColor.muted)
                        .lineLimit(1)
                }
                Spacer(minLength: 6)
                Label(GGFormat.compactCount(repo.stars), systemImage: "star.fill")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(GGColor.muted)
                    .accessibilityLabel("\(repo.stars) 星标")
            }

            if let description = repo.cardSummary {
                Text(description)
                    .font(.subheadline)
                    .foregroundStyle(GGColor.text.opacity(0.9))
                    .lineLimit(3)
                    .multilineTextAlignment(.leading)
            }

            HStack(spacing: 12) {
                if let language = repo.language, !language.isEmpty {
                    HStack(spacing: 5) {
                        Circle()
                            .fill(LanguagePalette.color(for: language))
                            .frame(width: 8, height: 8)
                        Text(language)
                    }
                }
                Text("复刻 \(GGFormat.compactCount(repo.forks))")
                Spacer(minLength: 0)
                if let pushed = Repo.dayString(repo.pushedAt) {
                    Text("更新 \(pushed)")
                }
            }
            .font(.caption)
            .foregroundStyle(GGColor.muted)
            .lineLimit(1)

            if !repo.topics.isEmpty {
                let shown = Array(repo.topics.prefix(3))
                HStack(spacing: 6) {
                    ForEach(shown, id: \.self) { TagChip(text: $0) }
                    if repo.topics.count > shown.count {
                        Text("+\(repo.topics.count - shown.count)")
                            .font(.caption)
                            .foregroundStyle(GGColor.muted)
                    }
                }
            }
        }
        .padding(14)
        .ggCard()
        .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

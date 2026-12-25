import SwiftUI
import UIKit

@MainActor
struct RepoDetailView: View {
    @Environment(\.gitgitConfiguration) private var configuration
    @State private var store: RepoDetailStore

    init(repo: Repo, api: APIClient) {
        _store = State(initialValue: RepoDetailStore(repo: repo, api: api))
    }

    private var repo: Repo { store.repo }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                header
                actionButtons
                statsCard
                topicsSection
                summarySection
                if let message = store.errorMessage {
                    InlineErrorBanner(message: message, isRetryDisabled: store.isRetryBlocked) {
                        Task { await store.retry() }
                    }
                }
                Text(configuration.isProduction
                     ? "数据来自 GitHub · 经 gitgit 线上接口读取"
                     : "隔离测试模式（\(configuration.mode.rawValue)）· 不访问生产数据")
                    .font(.caption)
                    .foregroundStyle(GGColor.muted)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.top, 4)
            }
            .padding(16)
        }
        .background(GGColor.background.ignoresSafeArea())
        .navigationTitle(repo.name)
        .navigationBarTitleDisplayMode(.inline)
        .task { await store.load() }
        .onDisappear { store.cancelPendingWork() }
    }

    // MARK: - Sections

    private var header: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 12) {
                AvatarView(url: repo.avatarURL, name: repo.owner, size: 48)
                VStack(alignment: .leading, spacing: 2) {
                    Text(repo.name)
                        .font(.title2.weight(.bold))
                        .foregroundStyle(GGColor.text)
                        .textSelection(.enabled)
                    Text("@\(repo.owner)")
                        .font(.subheadline)
                        .foregroundStyle(GGColor.muted)
                        .textSelection(.enabled)
                }
                Spacer(minLength: 0)
                if store.isLoading {
                    ProgressView().controlSize(.small)
                }
            }
            if let description = repo.descriptionText, !description.isEmpty {
                Text(description)
                    .font(.body)
                    .foregroundStyle(GGColor.text)
                    .textSelection(.enabled)
            } else if let hook = repo.hook, !hook.isEmpty {
                Text(hook)
                    .font(.body)
                    .foregroundStyle(GGColor.text)
                    .textSelection(.enabled)
            }
        }
    }

    private var actionButtons: some View {
        VStack(spacing: 10) {
            if let githubURL = ExternalLinkPolicy.repoURL(for: repo, configuration: configuration) {
                Button {
                    open(githubURL)
                } label: {
                    Label("在 GitHub 打开", systemImage: "arrow.up.right.square")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .tint(GGColor.accent)
                .accessibilityIdentifier("detail.openGitHub")
            }

            if let homepage = ExternalLinkPolicy.homepageURL(for: repo, configuration: configuration) {
                Button {
                    open(homepage)
                } label: {
                    Label("打开项目主页", systemImage: "link")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
                .accessibilityIdentifier("detail.openHomepage")
            }

            if !configuration.allowsExternalNavigation {
                Text("隔离测试模式已禁用外部链接跳转。")
                    .font(.footnote)
                    .foregroundStyle(GGColor.muted)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }

    private var statsCard: some View {
        LazyVGrid(
            columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)],
            spacing: 12
        ) {
            StatTile(label: "星标", value: GGFormat.compactCount(repo.stars))
            StatTile(label: "复刻", value: GGFormat.compactCount(repo.forks))
            StatTile(label: "语言", value: repo.language ?? "—")
            StatTile(label: "许可证", value: repo.license ?? "—")
            StatTile(label: "默认分支", value: repo.defaultBranch ?? "—")
            StatTile(label: "最近推送", value: Repo.dayString(repo.pushedAt) ?? "—")
        }
    }

    @ViewBuilder
    private var topicsSection: some View {
        if !repo.topics.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                Text("主题")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(GGColor.muted)
                FlowLayout(spacing: 6) {
                    ForEach(repo.topics, id: \.self) { topic in
                        TagChip(text: topic)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private var summarySection: some View {
        if let summary = summaryText {
            VStack(alignment: .leading, spacing: 8) {
                Text("简介")
                    .font(.headline)
                    .foregroundStyle(GGColor.text)
                Text(summary)
                    .font(.subheadline)
                    .foregroundStyle(GGColor.text.opacity(0.9))
                    .textSelection(.enabled)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(14)
            .ggCard()
        }
    }

    private var summaryText: String? {
        for value in [repo.summary, repo.hook] {
            if let text = value?.trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty {
                return text
            }
        }
        return nil
    }

    // MARK: - Actions

    private func open(_ url: URL) {
        guard configuration.allowsExternalNavigation else { return }
        guard let scheme = url.scheme?.lowercased(), scheme == "https" || scheme == "http" else { return }
        UIApplication.shared.open(url)
    }
}

# gitgit iOS design

Native SwiftUI client. Home is a full-screen vertical feed of GitHub projects: what it does, then the demo image, then stars and update time. Chinese UI uses 星标 and 复刻. gitgit is unofficial and not affiliated with GitHub, Inc.

Sandbox screenshots are not maintainer device acceptance.

## Roadmap

**v1 (this PR)**
- Hero swipe feed of GitHub projects, with 资讯 as a secondary channel of the same pager when `/api/news` returns items.
- GitHub sign-in (device flow), star / 复刻 / follow, comments with report and block.
- Detail: README, translation toggle, repo files, branches, releases.
- Issues and pull requests: list, read, comment, open/close, diff view.
- Notifications inbox, search (repos and users), profile, watch later.
- Deep links `gitgit://` and in-app handling of `github.com` URLs.
- Offline cache plus bundled sample only as fallback.

**v1.1+**
- Code search, submit a pull request review, universal links with an Apple Developer account, widgets, richer offline article cache.

## Direction

The project feed is the product. Full-bleed media, a readable bottom scrim, and a right action rail. Chrome stays quiet: system navigation, Liquid Glass on floating controls, SF Symbols, Dynamic Type, VoiceOver labels. Brand blue-purple lives on the icon and the gitgit serif wordmark.

## Color

| Token | Dark | Light |
|---|---|---|
| canvas | `#010409` | `#F6F8FA` |
| card | `#161B22` | `#FFFFFF` |
| text | `#F0F6FC` | `#1F2328` |
| muted | `#9198A1` | `#59636E` |
| accent | `#2F81F7` | `#0969DA` |
| star | `#E3B341` | `#9A6700` |
| danger | `#F85149` | `#CF222E` |
| brand gradient | `#0265FF` → `#2B1ED7` → `#9144CE` | same |

Feed captions sit on a bottom scrim so white text stays readable on bright images.

## Type, space, motion

- Wordmark: New York / Songti SC, lowercase `gitgit`.
- Hook uses Dynamic Type title2. Meta uses caption with tabular numbers.
- 8 pt grid, 16 pt inset, 44 pt hit targets.
- Vertical page snap. Star / 复刻 use a short scale and light haptic. Reduce Motion skips the scale.

## Screens

**Feed.** Safe-area top bar, channel chips including 资讯. One project or news item per screen. Pull to refresh. Context menu for 稍后看, 不感兴趣, 分享.

**Detail.** Native sheet. README, translation, files, issues, pull requests.

**Inbox / search / profile / saved.** System lists, swipe actions, pull to refresh.

**Empty / loading / error.** Skeleton first, then one-sentence empty or retry. Offline uses cache, then the bundled sample.

## Copy

星标, 复刻, 稍后看, 不感兴趣. Never 喜欢 or 收藏 for star or fork.

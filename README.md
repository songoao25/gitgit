# gitgit

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)
[![Live](https://img.shields.io/badge/live-gitgit.songsong.win-black.svg)](https://gitgit.songsong.win)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages-f38020.svg)](https://pages.cloudflare.com)

**Swipe through GitHub like a short-video feed.**

**English** | [简体中文](README.zh-CN.md)

gitgit turns GitHub into a vertical, full-screen feed: one repository per
screen, swipe up for the next great project. Each card leads with a one-line
hook — what the thing actually does — plus its demo image/GIF from the
README, so you get it at a glance before deciding to star, fork, or move on.

**Live at [gitgit.songsong.win](https://gitgit.songsong.win)**

## Features

- **Content cards, not name cards** — hook sentence first, demo media
  (README image/GIF, autoplaying), an evidence strip (age, stars, last
  activity), repo metadata second
- **Intent channels** — For You, Today, New, AI, Self-hosted, Dev Tools,
  Fun, plus Python / TypeScript / Rust / Go
- **Hourly auto-updating recommendations, zero server quota** — GitHub
  Actions (`.github/workflows/feed.yml`) rebuilds a static pool of 300+
  repos every hour on the workflow's own token: GitHub Search across
  channels, README enrichment (hook, demo media, install command),
  scoring and dedupe, committed as `site/feed.json`. Browsers download
  the pool from GitHub raw and rank/shuffle/personalize locally, so the
  feed costs no Cloudflare quota at all
- **Personalized** — signed-in ranking learns from your starred
  languages/topics and hides what you already starred; signed-out uses
  local seen/saved/not-interested signals (long-press a card for
  "not interested")
- **Real GitHub sign-in, star & fork** — OAuth Authorization Code + PKCE
  (`public_repo read:user user:follow`); the token lives in an AES-GCM
  encrypted httpOnly cookie that JS can never read, and star/fork/follow
  go through thin server proxies for exactly that reason. Public reads
  (search, topics, profiles, detail) call the GitHub API directly from
  the browser. Double-tap to star
- **Detail sheet** — README summary, install command with one-tap copy,
  who it's for, star/fork/open-on-GitHub
- **GitHub palette + Apple design language** — clean pure-CSS surfaces,
  floating controls, large radii, system type, light/dark follows the system,
  safe-area aware
- **Bilingual** — Chinese / English by browser language

gitgit is an independent project, not affiliated with or endorsed by
GitHub, Inc. or the Git project.

## How it works

- `site/` — front end (plain HTML/CSS/JS, no build step) + thin Pages
  Functions only where the token is required (`/api/auth/*`, `/api/star`,
  `/api/fork`, `/api/follow`, `/api/following-feed`)
- `scripts/build-feed.mjs` + `.github/workflows/feed.yml` — hourly pool
  builder; `site/feed.json` carries `generated_at` so freshness is
  verifiable, and the browser falls back to the deployed copy if GitHub
  raw is unreachable
- `worker/` — retired snapshot Worker, cron disabled; Cloudflare only
  hosts static files plus the auth/action proxies, KV is no longer used

Motion follows the [apple-motion](https://github.com/songoao25/apple-motion)
spring system (smooth / snappy / bouncy only).

The recommendation algorithm — recall sources, ranking formula,
behaviour weights, diversity re-ranking, exploration slot and user
controls — is documented in [ALGORITHM.md](ALGORITHM.md)
([简体中文](ALGORITHM.zh-CN.md)). Taste is learned on-device only.

## DeepSeek Harness plugin

The repo also ships the DeepSeek Harness plugin **dsh-gitgit** in
[`dsh-plugin/`](dsh-plugin/README.md). It puts the gitgit feed in DSH's
right sidebar or main panel and adds four entry points — Conversation top
bar, left sidebar footer, left sidebar navigation and a keyboard shortcut.
Its settings page lives under **Plugins → gitgit**.

![gitgit plugin settings page](dsh-plugin/docs/screenshots/11-plugin-settings.png)

*Plugin settings: opening position, the four entry points, shortcut and network route.*

![DSH-window illustration bundled with the plugin, private sidebar names mosaicked](dsh-plugin/docs/preview.png)

*The plugin's bundled DSH-window illustration, with every entry point enabled.*

![gitgit feed in DSH's main panel](dsh-plugin/docs/screenshots/10-native-sidebar-open.png)

*The live gitgit feed in DSH's main panel.*

The full plugin detail page is in [dsh-plugin/docs/screenshots/12-plugin-page-full.png](dsh-plugin/docs/screenshots/12-plugin-page-full.png); install and use are in [dsh-plugin/README.md](dsh-plugin/README.md).

## Deploy

```sh
cd site
wrangler pages deploy . --project-name gitgit --branch main
```

GitHub sign-in needs `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` set as
Pages production secrets (OAuth App callback:
`https://gitgit.songsong.win/api/auth/callback`).

## Acknowledgements

- [@6guazi](https://github.com/6guazi) — gitgit's first user. They joined
  the group early and reported real-world bugs that shaped several
  releases: sign-in dropping state, Android jank, and search problems.
  Thank you for testing a brand-new project and saying plainly what broke.
- Code contributors, per the repository's commit history:
  [@songoao25](https://github.com/songoao25) (author and maintainer).
  Automated commits by `gitgit-feed[bot]` (hourly pool refresh) and
  `dependabot[bot]` (dependency updates) are bots, not people.

## License

This project and all of the author's personal open-source projects are
licensed under MITNC-1.0 (MIT + No Claude). See [LICENSE](LICENSE).

本项目及作者个人全部开源项目均采用 MITNC-1.0（MIT + No Claude）许可证。

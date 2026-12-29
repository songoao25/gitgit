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

> **Repository boundary:** this public repository contains the web
> edition only. Native clients, standalone backend services and
> payment operations are developed in a private repository. The
> Android package is still distributed from the official download
> page; its source and release records are private.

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

## Deploy

```sh
cd site
wrangler pages deploy . --project-name gitgit --branch main
```

GitHub sign-in needs `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` set as
Pages production secrets (OAuth App callback:
`https://gitgit.songsong.win/api/auth/callback`).

## Pricing

The web version is free for browsing projects. Paid tiers unlock the
full GitHub client features in the standalone apps, rolling out
platform by platform. All paid tiers include the same benefits; only
the price and duration differ. Pricing is the same in China and
overseas, with CNY and USD as matching tiers.

| Tier | Price | When |
| --- | --- | --- |
| Founder crowdfunding (lifetime) | ¥29 / $4.99 | Before launch, limited to 200 |
| Early bird (lifetime) | ¥49 / $7.99 | First 90 days after launch |
| Standard (lifetime) | ¥88 / $12.99 | After the early-bird period |
| Pro (monthly) | ¥12 / $1.99 per month | Monthly only, no quarterly or annual plan |

Before launch, founder crowdfunding goes through the donation
channels below: leave your contact details in the note, and access is
activated by amount after launch.

## Support & Community

gitgit is free on the web. If it helps you, donations are welcome —
they go toward the Apple Developer account and running costs. When the
app launches, donations convert to membership by amount.

- WeChat Pay: scan the code below.
- Alipay: send a password red packet (口令红包) to
  [eason@songsong.win](mailto:eason@songsong.win) with your contact
  details in the note.

<img src="site/qr-wechat-pay.jpg" alt="WeChat Pay donation QR code" width="220">

Join the community — the two WeChat groups serve different purposes:

- **GitGit 用户群 (user group)**: the regular group for all users —
  questions, bug reports, and update news. (Code valid until Jan 3,
  2027; refreshed after expiry.)
- **GitGit 先遣队 (pioneer team)**: for supporters joining the
  crowdfunding, early development discussion, and all pre-release
  testing. (Code valid until Jan 4, 2027; refreshed after expiry.)
- Douyin group (code valid until Jan 1, 2027; refreshed after expiry)

GitGit 用户群 (user group):

<img src="site/qr-wechat-user-group.jpg" alt="GitGit user group WeChat QR code" width="220">

GitGit 先遣队 (pioneer team):

<img src="site/qr-wechat-group.jpg" alt="GitGit pioneer team WeChat QR code" width="220">

Douyin group:

<img src="site/qr-douyin-group.jpg" alt="Douyin group QR code" width="220">

## Acknowledgements

- [@6guazi](https://github.com/6guazi) — gitgit's first user. They joined
  the group early and reported real-world bugs that shaped several
  releases: sign-in dropping state, Android jank, and search problems.
  Thank you for testing a brand-new project and saying plainly what broke.
- Code contributors, per the repository's commit history:
  [@songoao25](https://github.com/songoao25) (author and maintainer).
  Automated commits by `gitgit-feed[bot]` (hourly pool refresh) and
  `dependabot[bot]` (dependency updates) are bots, not people.

<!-- COMMUNITY-CREDITS:START -->

Thank you to everyone who has helped through code, reports, testing, ideas and thoughtful questions. Useful work can be recognized even when the original PR was not merged; these are not Git commit-author statistics.

<a href="https://github.com/xiaokai-linux"><img src="https://avatars.githubusercontent.com/u/326896919?s=80" width="40" height="40" alt="xiaokai-linux" title="xiaokai-linux"></a> <a href="https://github.com/6guazi"><img src="https://avatars.githubusercontent.com/u/164621770?s=80" width="40" height="40" alt="6guazi" title="6guazi"></a>

**Feedback, ideas & testing** [xiaokai-linux](https://github.com/xiaokai-linux) · [6guazi](https://github.com/6guazi)

[Contribution records & evidence](CONTRIBUTORS.md) · [Contributing guide](CONTRIBUTING.md)

<!-- COMMUNITY-CREDITS:END -->

## License

This project and all of the author's personal open-source projects are
licensed under MITNC-1.0 (MIT + No Claude). See [LICENSE](LICENSE).

本项目及作者个人全部开源项目均采用 MITNC-1.0（MIT + No Claude）许可证。

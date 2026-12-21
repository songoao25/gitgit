# gitgit

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/songoao25/gitgit)](https://github.com/songoao25/gitgit/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/songoao25/gitgit)](https://github.com/songoao25/gitgit/forks)
[![Last commit](https://img.shields.io/github/last-commit/songoao25/gitgit)](https://github.com/songoao25/gitgit/commits)
[![Issues](https://img.shields.io/github/issues/songoao25/gitgit)](https://github.com/songoao25/gitgit/issues)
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
- **Daily auto-updating recommendations** — a Cloudflare Worker
  (`gitgit-feed`) runs on a 6-hour cron (Beijing 02:00 / 08:00 / 14:00 /
  20:00), pulls GitHub Search across channels, enriches each repo from its
  README (hook, demo media, install command), scores and dedupes them, and
  stores a snapshot in KV. The feed reads the snapshot with a date-seeded
  shuffle: stable within a day, a fresh batch tomorrow
- **Personalized** — signed-in ranking learns from your starred
  languages/topics and hides what you already starred; signed-out uses
  local seen/saved/not-interested signals (long-press a card for
  "not interested")
- **Real GitHub sign-in, star & fork** — OAuth (`public_repo read:user`),
  token stored server-side only (KV session, httpOnly cookie). Double-tap
  to star. Until OAuth credentials are configured the UI honestly shows
  "sign-in coming soon" and saves stay local
- **Detail sheet** — README summary, install command with one-tap copy,
  who it's for, star/fork/open-on-GitHub
- **GitHub palette + Apple design language** — liquid-glass floating
  controls, large radii, system type, light/dark follows the system,
  safe-area aware
- **Bilingual** — Chinese / English by browser language

gitgit is an independent project, not affiliated with or endorsed by
GitHub, Inc. or the Git project.

## How it works

- `site/` — front end (plain HTML/CSS/JS, no build step) + Pages Functions
  (`/api/feed`, `/api/repo`, `/api/auth/*`, `/api/star`, `/api/fork`)
- `worker/` — `gitgit-feed` Worker: cron snapshot builder writing to KV
  (`snapshot:v2`); `/api/feed` serves it with `source` + `generated_at`
  so freshness is verifiable, and falls back to live GitHub Search, then
  seed data, if the snapshot is missing or stale
- No GitHub token is used for feed building: unauthenticated Search + raw
  README fetches, budgeted per run; enrichment accumulates across runs

Motion follows the [apple-motion](https://github.com/songoao25/apple-motion)
spring system (smooth / snappy / bouncy only).

## Deploy

```sh
cd site
wrangler pages deploy . --project-name gitgit --branch main
cd ../worker
wrangler deploy
```

GitHub sign-in needs `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` set as
Pages production secrets (OAuth App callback:
`https://gitgit.songsong.win/api/auth/callback`).

## License

This project, like all of the author's open-source projects, is licensed under [MITNC-1.0 (MIT + No Claude)](LICENSE).

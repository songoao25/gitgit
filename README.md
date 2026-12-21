# gitgit

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)
[![Live](https://img.shields.io/badge/live-gitgit.songsong.win-black.svg)](https://gitgit.songsong.win)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages-f38020.svg)](https://pages.cloudflare.com)

**Swipe through GitHub like a short-video feed.**

[English](README.md) · [简体中文](README.zh-CN.md)

gitgit turns GitHub into a vertical, full-screen feed: one repository per
screen, swipe up for the next great project. Each card shows the repo's
social preview, owner, description, stars, forks, language, and topics.

**Live at [gitgit.songsong.win](https://gitgit.songsong.win)**

## Features

- **Vertical swipe feed** — scroll-snap, one repo per screen; mouse wheel and
  arrow keys work on desktop
- **Channels** — Hot, New, Python, TypeScript, Rust, Go
- **Double-tap to save** — saves live in your browser's localStorage, no
  sign-in, nothing uploaded
- **Share** — native share sheet, clipboard fallback
- **Infinite scroll** — next page loads as you near the end
- **Bilingual** — Chinese / English by browser language
- **Never blank** — edge-cached GitHub Search API with a seed-data fallback

## How it works

A static site on Cloudflare Pages plus one Pages Function:

- `site/` — the front end (plain HTML/CSS/JS, no build step)
- `site/functions/api/feed.js` — `/api/feed?channel=hot&page=1` proxies the
  GitHub Search API (recently active high-star repos for Hot, created in the
  last 14 days for New, per-language channels), caches at the edge for about
  an hour so the unauthenticated rate limit never bites, and falls back to
  built-in seed data if GitHub is unreachable. No tokens anywhere.

Motion follows the [apple-motion](https://github.com/songoao25/apple-motion)
spring system (smooth / snappy / bouncy only).

## Deploy

```sh
cd site
wrangler pages deploy . --project-name gitgit --branch main
```

## License

This project and all of the author's personal open-source projects are
licensed under MITNC-1.0 (MIT + No Claude). See [LICENSE](LICENSE).

本项目及作者个人全部开源项目均采用 MITNC-1.0（MIT + No Claude）许可证。

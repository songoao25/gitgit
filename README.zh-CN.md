# gitgit

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/songoao25/gitgit)](https://github.com/songoao25/gitgit/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/songoao25/gitgit)](https://github.com/songoao25/gitgit/forks)
[![Last commit](https://img.shields.io/github/last-commit/songoao25/gitgit)](https://github.com/songoao25/gitgit/commits)
[![Issues](https://img.shields.io/github/issues/songoao25/gitgit)](https://github.com/songoao25/gitgit/issues)
[![Live](https://img.shields.io/badge/live-gitgit.songsong.win-black.svg)](https://gitgit.songsong.win)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages-f38020.svg)](https://pages.cloudflare.com)

**像刷抖音一样刷 GitHub。**

[English](README.md) | **简体中文**

gitgit 把 GitHub 变成可以竖着刷的全屏 feed：一屏一个仓库，上滑发现下一个
好项目。每张卡先用一句话钩子告诉你这东西是干啥的，再配 README 里的演示图
/GIF，刷到就懂，再决定 Star、Fork 还是划走。

**线上地址：[gitgit.songsong.win](https://gitgit.songsong.win)**

## 功能

- **内容卡，不是名片** — 钩子句最大，演示画面（README 图片/GIF 自动播放）
  其次，一行证据条（上线天数、star、最近活跃），仓库名等信息降为次级
- **按意图分频道** — 推荐、今日精选、新项目、AI、自托管、开发工具、
  好玩的，外加 Python / TypeScript / Rust / Go
- **每天自动更新、自动推荐** — Cloudflare Worker（`gitgit-feed`）每 6 小时
  定时跑一轮（北京时间 02:00 / 08:00 / 14:00 / 20:00），抓 GitHub Search
  各频道，逐仓读 README 提炼钩子句、演示图、安装命令，打推荐分、去重、
  做多样性约束，快照存 KV。feed 读快照并按日期种子洗牌：同一天稳定，
  第二天换一批
- **个性化** — 登录后按你已 Star 仓库的语言/topics 加权并排除已 Star 的；
  未登录用本地已刷/已收藏/不感兴趣记录（长按卡片即「不感兴趣」）
- **真实 GitHub 登录、Star、Fork** — OAuth（`public_repo read:user`），
  token 只存服务端（KV session + httpOnly cookie），双击即 Star。OAuth
  凭证未注入前界面如实显示「登录即将开放」，收藏先存本地
- **详情层** — README 摘要、安装命令一键复制、适合谁、Star/Fork/去 GitHub
- **GitHub 配色 + 苹果设计语言** — 液态玻璃悬浮控件、大圆角、系统字体、
  深浅色跟随系统、安全区全处理
- **中英双语** — 按浏览器语言自动切换

gitgit 是独立项目，与 GitHub, Inc. 及 Git 项目无隶属或背书关系。

## 原理

- `site/` — 前端（原生 HTML/CSS/JS，无构建步骤）+ Pages Functions
  （`/api/feed`、`/api/repo`、`/api/auth/*`、`/api/star`、`/api/fork`）
- `worker/` — `gitgit-feed` Worker：定时构建快照写 KV（`snapshot:v2`）；
  `/api/feed` 优先读快照并带 `source` 与 `generated_at` 可回读验证新鲜度，
  快照缺失/过期才实时调 GitHub Search 兜底，再不行种子数据
- 抓数据不用任何 GitHub token：未认证 Search + raw README，每轮有预算，
  enrich 跨轮累积

动效遵循 [apple-motion](https://github.com/songoao25/apple-motion) 弹簧体系
（只用 smooth / snappy / bouncy 三个弹簧）。

## 部署

```sh
cd site
wrangler pages deploy . --project-name gitgit --branch main
cd ../worker
wrangler deploy
```

GitHub 登录需要把 `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` 设为 Pages
production secret（OAuth App 回调地址：
`https://gitgit.songsong.win/api/auth/callback`）。

## 许可证

本项目及作者个人全部开源项目均采用 [MITNC-1.0（MIT + No Claude）](LICENSE) 许可证。

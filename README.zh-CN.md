# gitgit

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)
[![Live](https://img.shields.io/badge/live-gitgit.songsong.win-black.svg)](https://gitgit.songsong.win)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages-f38020.svg)](https://pages.cloudflare.com)

**像刷抖音一样刷 GitHub。**

[English](README.md) · [简体中文](README.zh-CN.md)

gitgit 把 GitHub 变成可以竖着刷的全屏 feed：一屏一个仓库，上滑发现下一个
好项目。每张卡片有仓库的社交预览图、作者、介绍、star、fork、语言和标签。

**线上地址：[gitgit.songsong.win](https://gitgit.songsong.win)**

## 功能

- **竖刷 feed** — scroll-snap 一屏一个仓库；电脑上滚轮和方向键也能刷
- **频道** — 热门、新项目、Python、TypeScript、Rust、Go
- **双击收藏** — 收藏存在浏览器本地，不登录、不上传
- **分享** — 系统分享面板，兜底复制链接
- **无限刷** — 刷到接近底部自动加载下一页
- **中英双语** — 按浏览器语言自动切换
- **永不空白** — GitHub Search API 边缘缓存约一小时，失败时种子数据兜底

## 原理

Cloudflare Pages 静态站 + 一个 Pages Function：

- `site/` — 前端（原生 HTML/CSS/JS，无构建步骤）
- `site/functions/api/feed.js` — `/api/feed?channel=hot&page=1` 代理 GitHub
  Search API（热门＝近期活跃高星、新项目＝近 14 天创建、语言频道按语言），
  边缘缓存约一小时，无 token 调用也不怕额度；GitHub 不可达时返回内置种子数据。

动效遵循 [apple-motion](https://github.com/songoao25/apple-motion) 弹簧体系
（只用 smooth / snappy / bouncy 三个弹簧）。

## 部署

```sh
cd site
wrangler pages deploy . --project-name gitgit --branch main
```

## 许可证

本项目及作者个人全部开源项目均采用 MITNC-1.0（MIT + No Claude）许可证。
见 [LICENSE](LICENSE)。

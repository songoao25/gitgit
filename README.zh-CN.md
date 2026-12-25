# gitgit

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)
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
- **每小时自动更新、零服务器额度** — GitHub Actions
  （`.github/workflows/feed.yml`）每小时用工作流自带令牌重建 300+ 仓库的
  静态推荐池：抓 GitHub Search 各频道、逐仓读 README 提炼钩子句、演示图、
  安装命令、打分去重，提交为 `site/feed.json`。浏览器从 GitHub 下载池子
  本地排序洗牌个性化，feed 不耗任何 Cloudflare 额度
- **个性化** — 登录后按你已 Star 仓库的语言/topics 加权并排除已 Star 的；
  未登录用本地已刷/已收藏/不感兴趣记录（长按卡片即「不感兴趣」）
- **真实 GitHub 登录、Star、Fork** — OAuth 授权码 + PKCE
  （`public_repo read:user user:follow`），令牌在 AES-GCM 加密的 httpOnly
  cookie 里、JS 永远读不到，Star/Fork/关注因此走薄服务端代理；公开读
  （搜索、话题、主页、详情）浏览器直连 GitHub。双击即 Star
- **详情层** — README 摘要、安装命令一键复制、适合谁、Star/Fork/去 GitHub
- **GitHub 配色 + 苹果设计语言** — 干净的纯 CSS 表面、悬浮控件、大圆角、系统字体、
  深浅色跟随系统、安全区全处理
- **中英双语** — 按浏览器语言自动切换

gitgit 是独立项目，与 GitHub, Inc. 及 Git 项目无隶属或背书关系。

## 原理

- `site/` — 前端（原生 HTML/CSS/JS，无构建步骤）+ 只在需要令牌处保留的
  Pages Functions（`/api/auth/*`、`/api/star`、`/api/fork`、`/api/follow`、
  `/api/following-feed`）
- `scripts/build-feed.mjs` + `.github/workflows/feed.yml` — 每小时池子
  构建；`site/feed.json` 带 `generated_at` 可回读验证新鲜度，GitHub raw
  不可达时浏览器回退部署副本
- `worker/` — 已退役的快照 Worker，定时已停；Cloudflare 只托管静态文件
  与登录/动作代理，KV 不再使用

动效遵循 [apple-motion](https://github.com/songoao25/apple-motion) 弹簧体系
（只用 smooth / snappy / bouncy 三个弹簧）。

推荐算法——召回来源、排序公式、行为权重、多样性重排、探索位与
用户可调项——写在 [ALGORITHM.zh-CN.md](ALGORITHM.zh-CN.md)
（[English](ALGORITHM.md)）。口味只在本机学习。

## DSH 插件

仓库里的 [`dsh-plugin/`](dsh-plugin/README.md) 是 DeepSeek Harness 插件 **dsh-gitgit**：在 DSH 的右侧栏或主面板里打开 gitgit 信息流。共有四个入口——会话顶栏、左侧栏底部、左侧栏导航、快捷键；设置页在「插件 → gitgit」。

![gitgit 插件设置页](dsh-plugin/docs/screenshots/11-plugin-settings.png)

*插件设置页：打开位置、四个入口、快捷键与网络线路。*

![DSH 窗口图示：打开全部入口后，侧栏私人名称已打码](dsh-plugin/docs/preview.png)

*插件自带的 DSH 窗口图示。*

![DSH 主面板里的 gitgit 信息流](dsh-plugin/docs/screenshots/10-native-sidebar-open.png)

*DSH 主面板里的 gitgit 信息流。*

插件详情页整页截图见 [dsh-plugin/docs/screenshots/12-plugin-page-full.png](dsh-plugin/docs/screenshots/12-plugin-page-full.png)；安装与使用见 [dsh-plugin/README.zh-CN.md](dsh-plugin/README.zh-CN.md)。

## 部署

```sh
cd site
wrangler pages deploy . --project-name gitgit --branch main
```

GitHub 登录需要把 `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` 设为 Pages
production secret（OAuth App 回调地址：
`https://gitgit.songsong.win/api/auth/callback`）。

## 致谢

- [@6guazi](https://github.com/6guazi) —— gitgit 的首位用户。很早就进群
  反馈真实使用中的 bug，推动了多个版本的修复：登录掉状态、安卓卡顿、
  搜索问题。谢谢你愿意试一个刚起步的项目，并把问题直截了当地说出来。
- 代码贡献者（按仓库提交历史如实列出）：
  [@songoao25](https://github.com/songoao25)（作者与维护者）。
  `gitgit-feed[bot]`（每小时池刷新）与 `dependabot[bot]`（依赖更新）
  为自动化机器人提交，不计入真人贡献者。

## 许可证

本项目及作者个人全部开源项目均采用 MITNC-1.0（MIT + No Claude）许可证。
见 [LICENSE](LICENSE)。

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

> **仓库边界：**本公开仓库只包含网页版。原生客户端、独立后端
> 服务与支付运营在私有仓库开发；安卓安装包仍从官网下载页分发，
> 其源码与发布记录不公开。

## 部署

```sh
cd site
wrangler pages deploy . --project-name gitgit --branch main
```

GitHub 登录需要把 `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` 设为 Pages
production secret（OAuth App 回调地址：
`https://gitgit.songsong.win/api/auth/callback`）。

## 定价

网页版免费，基础刷项目不受影响；付费对应的是独立客户端的完整
GitHub 客户端功能，各平台陆续上架。四个档位权益相同，区别只在
价格和时长。国内与海外同价，人民币与美元为对应档位。

| 档位 | 价格 | 时间 |
| --- | --- | --- |
| 创始众筹（终身） | ¥29 / $4.99 | 上架前，限量 200 份 |
| 早鸟（终身） | ¥49 / $7.99 | 上架后 90 天内 |
| 正式价（终身） | ¥88 / $12.99 | 早鸟期结束后 |
| Pro（月付） | ¥12 / $1.99 每月 | 只设月付，不设季付和年付 |

上架前参与创始众筹走下方捐赠渠道，备注你的联系方式，上架后按
金额开通。

## 捐赠与社群

gitgit 网页版永远免费。如果它对你有帮助，欢迎捐赠——用于苹果
开发者账号和运行成本；正式上架后按捐赠金额兑换会员。

- 微信支付：扫下方二维码。
- 支付宝：口令红包发到
  [eason@songsong.win](mailto:eason@songsong.win)，备注联系方式。

<img src="site/qr-wechat-pay.jpg" alt="微信支付捐赠二维码" width="220">

加入社群，两个微信群分工不同：

- **GitGit 用户群**：面向所有用户的正常用户群，交流使用问题、反馈
  bug、看更新动态。（群码 2027 年 1 月 3 日前有效，过期后更新）
- **GitGit 先遣队**：面向愿意参与众筹支持的用户，参与前期开发讨论
  和所有提前测试。（群码 2027 年 1 月 4 日前有效，过期后更新）
- 抖音群（群码 2027 年 1 月 1 日前有效，过期后更新）

GitGit 用户群：

<img src="site/qr-wechat-user-group.jpg" alt="GitGit 用户群微信二维码" width="220">

GitGit 先遣队：

<img src="site/qr-wechat-group.jpg" alt="GitGit 先遣队微信二维码" width="220">

抖音群：

<img src="site/qr-douyin-group.jpg" alt="抖音群二维码" width="220">

## 致谢

- [@6guazi](https://github.com/6guazi) —— gitgit 的首位用户。很早就进群
  反馈真实使用中的 bug，推动了多个版本的修复：登录掉状态、安卓卡顿、
  搜索问题。谢谢你愿意试一个刚起步的项目，并把问题直截了当地说出来。
- 代码贡献者（按仓库提交历史如实列出）：
  [@songoao25](https://github.com/songoao25)（作者与维护者）。
  `gitgit-feed[bot]`（每小时池刷新）与 `dependabot[bot]`（依赖更新）
  为自动化机器人提交，不计入真人贡献者。

<!-- COMMUNITY-CREDITS:START -->

感谢每一位通过代码、报告、测试、建议和有价值的问题帮助项目的人。未直接合并的 PR 也可以获得如实致谢；这不是 Git 提交作者统计。

<a href="https://github.com/xiaokai-linux"><img src="https://avatars.githubusercontent.com/u/326896919?s=80" width="40" height="40" alt="xiaokai-linux" title="xiaokai-linux"></a> <a href="https://github.com/6guazi"><img src="https://avatars.githubusercontent.com/u/164621770?s=80" width="40" height="40" alt="6guazi" title="6guazi"></a>

**反馈、建议与验证** [xiaokai-linux](https://github.com/xiaokai-linux) · [6guazi](https://github.com/6guazi)

[贡献依据与记录](CONTRIBUTORS.md) · [贡献指南](CONTRIBUTING.md)

<!-- COMMUNITY-CREDITS:END -->

## 许可证

本项目及作者个人全部开源项目均采用 MITNC-1.0（MIT + No Claude）许可证。
见 [LICENSE](LICENSE)。

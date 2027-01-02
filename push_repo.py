#!/usr/bin/env python3
"""Create songoao25/gitgit (if needed) and push site source via Git Data API.
Credential stays a surrogate; never printed."""
import base64
import json
import os
import sys
import urllib.error
import urllib.request

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request  # noqa: E402

BASE = "https://api.github.com"
ROOT = os.path.dirname(os.path.abspath(__file__))

# v183 strict CLI (before taking the lock): unknown flags fail loudly
_unknown = [a for a in sys.argv[1:] if a != "--force-after-quota-review"]
if _unknown:
    print(f"unknown argument(s): {' '.join(_unknown)} (known: --force-after-quota-review)")
    sys.exit(2)

# 部署串行锁（v143，v142 并行竞态毒缓存事故）：直接推送也排队，
# 与 scripts/deploy-serial.py 同一把 flock；串行脚本调用时已持锁跳过。
if os.environ.get("GITGIT_DEPLOY_LOCK_HELD") != "1":
    import fcntl
    _lock_f = open(os.path.join(ROOT, ".deploy.lock"), "a+")  # v191 queueing must not truncate holder info
    print("acquiring deploy lock for push (queues if a deploy is running)...")
    fcntl.flock(_lock_f, fcntl.LOCK_EX)

# v191 direct-push seal: snapshot FILES hashes under the lock BEFORE
# guards run; the blob loop verifies every file still matches, so an
# edit during guards/upload aborts instead of pushing a mixed tree.
# (Staged pushes verify GITGIT_MANIFEST_SHA256 instead, below.)
_direct_snapshot = None
if os.environ.get("GITGIT_DEPLOY_LOCK_HELD") != "1":
    import ast as _ast
    import hashlib as _hashlib
    _tree = _ast.parse(open(os.path.abspath(__file__), encoding="utf-8").read())
    _files = []
    for _node in _tree.body:
        if isinstance(_node, _ast.Assign) and any(
                isinstance(_t, _ast.Name) and _t.id == "FILES"
                for _t in _node.targets) and isinstance(_node.value, _ast.List):
            _files = [e.value for e in _node.value.elts
                      if isinstance(e, _ast.Constant) and isinstance(e.value, str)]
            break
    _direct_snapshot = {}
    for _rel in dict.fromkeys(_files):
        try:
            with open(os.path.join(ROOT, _rel), "rb") as _f:
                _direct_snapshot[_rel] = _hashlib.sha256(_f.read()).hexdigest()
        except OSError:
            _direct_snapshot[_rel] = "MISSING"

# CF 额度制止标记（scripts/cf-quota-monitor.py 快速消耗/>=90% 时写入）：
# 见标记拒绝推送类高写入，等维护者审核后 --clear-stop 才继续。
# v186 direct push must run guards too (deploy-serial already did;
# direct pushes landed while guards CI was red four times).
if os.environ.get("GITGIT_DEPLOY_LOCK_HELD") != "1":
    import subprocess
    print("running guards before direct push...")
    # 2026-12-25: critical guards only; behaviour suites run in CI.
    if subprocess.run(["node", "--experimental-vm-modules", "--no-warnings",
                       "tests/guards.mjs"], cwd=ROOT).returncode:
        sys.exit("GUARDS FAILED: direct push refused")
# v191 staged push: ROOT is the sealed staging dir; the quota-stop
# marker lives in the real repo (GITGIT_REPO_ROOT, set by deploy-serial
# only while it holds the lock).
_stop = os.path.join(os.environ.get("GITGIT_REPO_ROOT") or ROOT,
                     "scripts", ".quota-stop")
if os.path.exists(_stop) and "--force-after-quota-review" not in sys.argv:
    print("QUOTA STOP: scripts/.quota-stop 存在，停高写入，报告维护者审核。")
    sys.exit(3)
# v200 direct push runs the SAME fail-closed checks as deploy
# (staged push is exempt: deploy-serial already checked, and its
# own "pushing" state must not self-block).
if os.environ.get("GITGIT_DEPLOY_LOCK_HELD") != "1" and \
        "--force-after-quota-review" not in sys.argv:
    import datetime as _dt
    _repo = os.environ.get("GITGIT_REPO_ROOT") or ROOT
    if os.path.exists(os.path.join(_repo, "scripts", ".quota-unknown")):
        print("QUOTA UNKNOWN: scripts/.quota-unknown 存在，先跑监控。")
        sys.exit(3)
    try:
        _qs = json.load(open(os.path.join(
            _repo, "scripts", ".cf-quota-state.json"), encoding="utf-8"))
        _age = (_dt.datetime.now(_dt.timezone.utc) - _dt.datetime.strptime(
            _qs["at_utc"], "%Y-%m-%dT%H:%M:%SZ").replace(
                tzinfo=_dt.timezone.utc)).total_seconds() / 3600
        if _age > 2 or _qs.get("unknown"):
            print(f"QUOTA STATE STALE/UNKNOWN age {_age:.1f}h，先跑监控。")
            sys.exit(3)
    except SystemExit:
        raise
    except Exception as _e:  # noqa: BLE001
        print(f"QUOTA STATE UNREADABLE ({_e})，先跑监控。")
        sys.exit(3)
    _state_path = os.path.join(_repo, ".deploy-state.json")
    try:
        _st = json.load(open(_state_path, encoding="utf-8"))
    except FileNotFoundError:
        _st = None
    except Exception as _e:  # noqa: BLE001
        print(f"DEPLOY STATE UNREADABLE ({_e})，对账后删 .deploy-state.json。")
        sys.exit(3)
    if _st is not None and (not isinstance(_st, dict) or _st.get("phase") not in
                            ("guards", "publishing", "deployed", "readback", "pushing")):
        print(f"DEPLOY STATE INVALID {_st!r}，对账后删 .deploy-state.json。")
        sys.exit(3)
    if _st is not None and _st.get("phase") in (
            "publishing", "deployed", "readback", "pushing"):
        print(f"LEFTOVER DEPLOY STATE {_st}，先对账线上版本与仓 head。")
        sys.exit(3)
FILES = [
    "README.md", "README.zh-CN.md", "LICENSE", ".gitignore",
    "ALGORITHM.md", "ALGORITHM.zh-CN.md", "site/index.html", "site/styles.css",
    "site/app.js", "site/design-system.css", "site/fonts.css", "site/fonts/eb-garamond.woff", "site/fonts/ibm-plex-sans-400.woff", "site/fonts/ibm-plex-sans-700.woff", "site/fonts/dm-mono.woff", "site/fonts/OFL.txt", "site/robots.txt", "site/favicon.svg", "site/manifest.webmanifest",
    "site/sw.js", "site/qr.js", "site/qr-qq-vanguard-group.jpg", "site/qr-qq-user-group.jpg",
    "site/qr-douyin-user-group-group-496763808485.jpg", "site/qr-douyin-user-group-793669913088.jpg", "site/qr-wechat-pay.jpg",
    "site/qr-wechat-friend.jpg", "site/icon-192.png", "site/icon-512.png", "site/logo.png",
    "site/og.png", "site/og-v448.png", "site/og-v451.png", "site/og-v453.png", "site/og-v457.png", "site/og-v458.png", "site/og-v459.png", "site/icon-180.png", "site/icon-maskable-512.png", "site/favicon.ico",
    "site/apple-touch-icon.png", "site/apple-touch-icon-precomposed.png", "ICON.md", 
    ".github/dependabot.yml", "scripts/check-feed-pool.mjs", 
    "site/functions/_lib/enrich.js", "site/functions/_lib/session.js", "site/functions/api/star.js", "site/functions/api/fork.js",
    "site/functions/api/follow.js", "site/_redirects", "site/functions/api/gh.js", "site/functions/api/translate.js",
    "site/functions/api/media.js", "site/functions/api/gitcode.js", "site/functions/api/following-feed.js", "site/functions/api/live-feed.js",
    "site/functions/api/fresh.js", "site/functions/api/profile.js", "scripts/build-feed.mjs", "scripts/cf-quota-monitor.py",
    "scripts/deploy-serial.py", "scripts/deploy-lag-check.py", ".github/workflows/feed.yml", ".github/workflows/feed-patrol.yml",
    "scripts/publish-feed-kv.mjs", 
    "site/functions/api/auth/login.js", "site/functions/api/auth/callback.js", "site/functions/api/auth/me.js", "site/functions/api/auth/logout.js",
    "site/functions/api/auth/device.js", "DESIGN.md", "COMPONENTS.md", "SYSTEM.md",
    "site/.well-known/assetlinks.json", 
    
    
    
    
    
    
    
    
    
    
    
    "site/app-version.json",
    
    "tests/github-v288.mjs", 
    
    "tests/github-v290.mjs", 
    
    "tests/tree-v293.mjs", 
    "scripts/perf-scroll.mjs",
    "site/widget.html", "site/widget.js", 
    
    
    "site/moose-burst-v301.png", "scripts/make-moose-sprite.py",
    "site/changelog.json", "site/feed-v1.js", "site/live-feed.js", "site/download.html", "site/download.js", "CHANGELOG.md", "DEVELOPMENT.md", "scripts/anim-frame-audit.mjs",
    "site/functions/_lib/watcha.js", "site/functions/api/watcha/founder.js", "tests/watcha-founder.mjs",
    "scripts/frame-budget.mjs", "site/core-worker.js", "site/core.wasm", "core/src/lib.rs",
    "core/Cargo.toml", "core/README.md", "scripts/bench-rust-core.mjs", 
    
    
    
    
    "STABILITY.md", "scripts/release-evidence.py", "scripts/rollback.py",
    
    
    
    
    "tests/guards.mjs", "tests/icon-assets.mjs", "tests/boot-recovery.mjs", "MOTION.md", "site/_headers", ".github/workflows/guards.yml",
    "site/wrangler.toml", "site/functions/_lib/stats.js", "site/functions/api/stats.js", "site/functions/api/notifications.js",
    "site/functions/api/comments.js", "site/functions/api/news.js", "site/functions/_lib/moderation.js", "site/functions/_lib/search-guard.js",
    "site/functions/_lib/sensitive.js", "site/404.html", "push_repo.py",
    "scripts/make-v310-preview.py",
    
    "AGENTS.md", "CONTRIBUTING.md", "tests/server-behavior.mjs", "tests/feed-v1-client.mjs", "tests/live-feed.mjs", "scripts/feed-logic.mjs", "tests/feed-logic.mjs", "scripts/avatar-geometry.mjs", "scripts/topbar-geometry.mjs", "tests/static-sentinels.mjs",
]
# v183 FILES dedupe at definition (a duplicate path in one tree
# payload is at best noise, at worst a rejected tree)
FILES = list(dict.fromkeys(FILES))
# v181 tombstones: paths deleted locally must leave the repo too
DELETED = list(dict.fromkeys([
    "site/qr-douyin-group.jpg", "site/qr-wechat-group.jpg", "site/qr-wechat-user-group.jpg",
    ".github/workflows/desktop.yml",
    "tests/github-v289.mjs", "tests/github-v287.mjs", "tests/github-v286.mjs",
    "site/download/gitgit-1.0.0.apk", "site/download/gitgit-1.0.1.apk", "site/download/gitgit-1.0.2.apk", "site/download/gitgit-1.0.3.apk", "site/download/gitgit-1.0.4.apk", "site/download/gitgit-1.0.5.apk", "site/download/gitgit-1.0.6.apk", "site/download/gitgit-1.0.7.apk", "site/download/gitgit-1.0.8.apk", "site/download/gitgit-1.0.9.apk", "site/download/gitgit-1.0.10.apk", "site/download/gitgit-1.0.11.apk", "site/download/gitgit-1.0.12.apk", "site/download/gitgit-1.0.13.apk", "site/download/gitgit-1.0.14.apk", "site/download/gitgit-1.0.15.apk", "site/download/gitgit-1.0.16.apk", "site/download/gitgit-1.0.17.apk", "site/download/gitgit-1.0.18.apk", "site/download/gitgit-1.0.19.apk", "site/download/gitgit-1.0.20.apk", "site/download/gitgit-1.0.21.apk", "site/download/gitgit-1.0.22.apk", "site/download/gitgit-1.0.23.apk", "site/download/gitgit-1.0.24.apk", "site/download/gitgit-1.0.25.apk", "site/download/gitgit-1.0.26.apk", "site/download/gitgit-1.0.27.apk", "site/download/gitgit-1.0.28.apk", "site/download/gitgit-1.0.29.apk", "site/download/gitgit-1.0.30.apk", "site/download/gitgit-1.0.31.apk", "site/download/gitgit-1.0.32.apk", "site/download/gitgit-1.0.33.apk", "site/download/gitgit-1.0.34.apk", "site/download/gitgit-1.0.35.apk", "site/download/gitgit-1.0.36.apk", "site/download/gitgit-1.0.37.apk", "site/download/gitgit-1.0.38.apk", "site/download/gitgit-1.0.39.apk", "site/download/gitgit-1.0.40.apk", "site/download/gitgit-1.0.41.apk", "site/download/gitgit-1.0.42.apk", "site/download/gitgit-1.0.43.apk", "site/download/gitgit-1.0.44.apk", "site/download/gitgit-1.0.45.apk", "site/download/gitgit-1.0.46.apk", "site/download/gitgit-1.0.47.apk", "site/download/gitgit-1.0.48.apk", "site/download/gitgit-1.0.49.apk", "site/download/gitgit-1.0.50.apk", "site/download/gitgit-1.0.51.apk", "site/download/gitgit-1.0.52.apk", "site/download/gitgit-1.0.54.apk", "site/download/gitgit-1.0.55.apk", "site/download/gitgit-1.0.56.apk", "site/download/gitgit-1.0.57.apk", "site/download/gitgit-1.0.58.apk", "site/download/gitgit-1.0.59.apk", "site/download/gitgit-1.0.60.apk", "site/download/gitgit-1.0.53.apk", "site/download/gitgit-1.0.61.apk", "site/download/gitgit-1.0.62.apk", "site/download/gitgit-1.0.63.apk", "site/download/gitgit-1.0.64.apk", "site/download/gitgit-1.0.65.apk", "site/download/gitgit-1.0.66.apk",
    "scripts/shot-v288-smart.mjs", "scripts/shot-v289.mjs", "scripts/shot-v290.mjs", "scripts/shot-v291.mjs", "scripts/compare-v291.py", "scripts/shot-v292.mjs", "scripts/shot-tablet-clip.mjs", "scripts/compare-v292.py", "scripts/shot-v293.mjs", "scripts/compare-v293.py", "scripts/shot-v293-tree.mjs", "scripts/compare-v293-tree.py", "scripts/shot-v294.mjs", "scripts/shot-v295-search.mjs", "scripts/shot-widget.mjs", "scripts/shot-v296-rec.mjs", "scripts/shot-v297-topbar-rec.mjs", "scripts/shot-v298-hairline.mjs", "scripts/shot-v299-pager.mjs", "scripts/shot-v301-moose.mjs", "scripts/shot-v302-refresh-notice.mjs", "scripts/shot-v305-back.mjs", "scripts/make-update-notice-v5.py", "scripts/make-update-notice-v6.py", "scripts/shot-v304-partition.mjs", "scripts/shot-v304-loading-pager.mjs", "scripts/shot-v308-download.mjs", "scripts/shot-v307-floating.mjs", "scripts/shot-v306-scrubber.mjs", "scripts/shot-v298-changelog.mjs", "scripts/shot-v296-search.mjs", "scripts/shot-v296-loading.mjs", "scripts/shot-rotate.mjs", "scripts/shot-v309-topbar.mjs", "scripts/make-progress-v309.py", "scripts/shot-v310-thin-line-preview.mjs", "scripts/shot-v310-thin-line.mjs", "scripts/make-progress-v310.py", "scripts/repro-menu-ghost.mjs", "scripts/shot-v312-pager.mjs",
    # 2026-12-25 privacy cleanup: internal reviews, decision
    # logs and personal notes leave the public repo
    "DSH-PLUGIN-HANDOFF.md", "COLLABORATION-DSH.md", "AUDIT-TASKS.md", "LIQUID-GLASS.md",
    "OPS.md", "design/apple-hig-ledger-v275.md", "design/content-classification-audit-v275.md", "design/android-v275-overview.py",
    "design/review-v275.md", "design/apple-tokens-v276.json", "design/android-v276-overview.py", "design/review-v276-fixlog.md",
    "design/apple-tokens-v277.json", "design/android-v277-overview.py", "design/review-v276.md", "design/review-v277-fixlog.md",
    "design/apple-tokens-v278.json", "design/android-v278-overview.py", "design/review-v277.md", "design/review-v278-fixlog.md",
    "design/review-v278.md", "design/review-v279-fixlog.md", "design/review-v279.md", "design/review-v280-fixlog.md",
    "design/review-v280.md", "design/review-v281-fixlog.md", "design/github-native-research-v282.md", "design/octicons-registry-v282.md",
    "design/settings-ugly-audit-v282.md", "design/github-native-tokens-v282.json", "design/android-v282-overview.py", "design/review-v282.md",
    "design/review-v288-fixlog.md", "design/android-v288-overview.py", "design/smart-v288-before-after.py", "design/review-v289-fixlog.md",
    "design/android-v289-overview.py", "design/review-v290-fixlog.md", "design/cn-routes-v293.md", "design/android-v290-overview.py",
    "design/review-v291-fixlog.md", "design/android-v291-overview.py", "design/review-v292-fixlog.md", "design/android-v292-overview.py",
    "design/issue-pr-clearance.md", "design/android-back-system-20261225.md", "design/review-v293-fixlog.md", "design/android-v293-overview.py",
    "design/review-v293-tree-fixlog.md", "design/android-v293-tree-overview.py", "design/widget-system-20261225.md", "design/realtime-feed-v299.md",
    "design/rust-web-core-v306.md", "design/floating-controls-ios27-v306.md", "design/floating-controls-overview.html", "design/search-system-v296.md",
    "design/review-v287-fixlog.md", "design/settings-parity-v287.md", "design/android-v287-overview.py", "design/github-native-tokens-v286.json",
    "design/android-v286-overview.py", "design/octicons-registry-v286.md", "design/review-v286-fixlog.md", "design/github-native-tokens-v285.json",
    "design/android-v285-overview.py", "design/review-v285-fixlog.md", "design/github-native-tokens-v284.json", "design/android-v284-overview.py",
    "design/android-tree-overview.py", "design/android-tree-nodes-v284.md", "design/github-native-research-v283.md", "design/github-native-tokens-v283.json",
    "design/android-v283-overview.py", "AUTH-LEDGER.json",
    # 2026-12-25 repo cleanup: historical shot scripts and
    # screenshots leave the repo (kept locally, not source)
    "shot-v136.mjs", "shot-v137.mjs", "shot-rotate-v194.mjs", "shot.mjs",
    "shot-v7.mjs", "shot-v8.mjs", "shot-v9.mjs", "shot-v10.mjs",
    "shot-v11.mjs", "shot-v16.mjs", "shot-v12.mjs", "shot-v13.mjs",
    "shot-v15.mjs", "shot-v17.mjs", "shot-v18.mjs", "shot-v19.mjs",
    "shot-v20.mjs", "shot-v21.mjs", "shot-v22.mjs", "screenshots/android-v278-overview-1.png",
    "screenshots/android-v278-overview-2.png", "screenshots/android-v278-overview-3.png", "screenshots/android-v278-overview-4.png", "screenshots/android-v278-overview-5.png",
    "screenshots/android-v278-overview-6.png", "screenshots/android-v278-overview-7.png", "screenshots/android-v278-overview-8.png", "screenshots/android-v282-overview-1.png",
    "screenshots/android-v282-overview-2.png", "screenshots/android-v282-overview-3.png", "screenshots/android-v288-overview-1.png", "screenshots/android-v288-overview-2.png",
    "screenshots/v288-smart-before-after.png", "screenshots/v288-smart-before-375x680.png", "screenshots/v288-smart-360x600.png", "screenshots/v288-smart-375x640.png",
    "screenshots/v288-smart-390x680.png", "screenshots/v288-smart-360x680.png", "screenshots/v288-smart-375x720.png", "screenshots/v288-smart-375x844.png",
    "screenshots/android-v289-overview-1.png", "screenshots/android-v289-overview-2.png", "screenshots/v289-settings-qr.png", "screenshots/v289-settings-blocked.png",
    "screenshots/v289-settings-trTest.png", "screenshots/v289-settings-review.png", "screenshots/v289-smart-360x600.png", "screenshots/v289-smart-375x640.png",
    "screenshots/v289-smart-390x680.png", "screenshots/android-v290-overview-1.png", "screenshots/android-v290-overview-2.png", "screenshots/v290-before-detail-1024.png",
    "screenshots/v290-before-detail-1100.png", "screenshots/v290-before-detail-1279.png", "screenshots/v290-before-detail-1280.png", "screenshots/v290-before-card-dark-390.png",
    "screenshots/v290-before-card-light-390.png", "screenshots/v290-before-settings-review.png", "screenshots/v290-before-detail-topics-390.png", "screenshots/v290-detail-1024.png",
    "screenshots/v290-detail-1100.png", "screenshots/v290-detail-1279.png", "screenshots/v290-detail-1280.png", "screenshots/v290-card-dark-390.png",
    "screenshots/v290-card-light-390.png", "screenshots/v290-settings-review.png", "screenshots/v290-detail-topics-390.png", "screenshots/v290-card-dark-compare.png",
    "screenshots/v290-detail-1100-compare.png", "screenshots/android-v291-overview-1.png", "screenshots/android-v291-overview-2.png", "screenshots/v291-detail-1024.png",
    "screenshots/v291-detail-1100.png", "screenshots/v291-detail-1279.png", "screenshots/v291-detail-1280.png", "screenshots/v291-detail-1281.png",
    "screenshots/v291-detail-1439.png", "screenshots/v291-detail-1440.png", "screenshots/v291-offhome-1280.png", "screenshots/v291-card-dark-390.png",
    "screenshots/v291-card-light-390.png", "screenshots/v291-settings-review.png", "screenshots/v291-detail-topics-390.png", "screenshots/v291-smart-360x520.png",
    "screenshots/v291-smart-360x600.png", "screenshots/v291-smart-375x640.png", "screenshots/v291-smart-390x680.png", "screenshots/v291-card-dark-compare.png",
    "screenshots/v291-detail-1100-compare.png", "screenshots/v291-smart-360x600-compare.png", "screenshots/android-v292-overview-1.png", "screenshots/android-v292-overview-2.png",
    "screenshots/v292-detail-1024.png", "screenshots/v292-detail-1100.png", "screenshots/v292-detail-1279.png", "screenshots/v292-detail-1280.png",
    "screenshots/v292-detail-1281.png", "screenshots/v292-detail-1439.png", "screenshots/v292-detail-1440.png", "screenshots/v292-offhome-discover-1280.png",
    "screenshots/v292-offhome-notifications-1280.png", "screenshots/v292-card-dark-390.png", "screenshots/v292-card-light-390.png", "screenshots/v292-settings-review.png",
    "screenshots/v292-detail-topics-390.png", "screenshots/v292-smart-360x520.png", "screenshots/v292-smart-360x600.png", "screenshots/v292-smart-375x640.png",
    "screenshots/v292-smart-390x680.png", "screenshots/v292-card-dark-compare.png", "screenshots/v292-detail-1280-compare.png", "screenshots/v292-smart-360x600-compare.png",
    "screenshots/android-v293-overview-1.png", "screenshots/android-v293-overview-2.png", "screenshots/v293-detail-1024.png", "screenshots/v293-detail-1100.png",
    "screenshots/v293-detail-1279.png", "screenshots/v293-detail-1280.png", "screenshots/v293-detail-1281.png", "screenshots/v293-detail-1439.png",
    "screenshots/v293-detail-1440.png", "screenshots/v293-offhome-discover-1280.png", "screenshots/v293-offhome-notifications-1280.png", "screenshots/v293-card-dark-390.png",
    "screenshots/v293-card-light-390.png", "screenshots/v293-settings-review.png", "screenshots/v293-detail-topics-390.png", "screenshots/v293-smart-360x520.png",
    "screenshots/v293-smart-360x600.png", "screenshots/v293-smart-375x640.png", "screenshots/v293-smart-390x680.png", "screenshots/v293-card-dark-compare.png",
    "screenshots/v293-detail-1280-compare.png", "screenshots/v293-smart-360x600-compare.png", "screenshots/android-v293-tree-overview-1.png", "screenshots/android-v293-tree-overview-2.png",
    "screenshots/v293-news-menu.png", "screenshots/v293-comment-draft.png", "screenshots/v293-tree-smart-360x600.png", "screenshots/v294-fx-1-before.png",
    "screenshots/v294-fx-2-follow-morph.png", "screenshots/v294-fx-3-follow-check.png", "screenshots/v294-fx-4-star-pop.png", "screenshots/v294-fx-5-star-filled.png",
    "screenshots/v294-fx-6-view-enter.png", "screenshots/v294-fx-progress.png", "screenshots/widget-embed.png", "screenshots/v301-moose-dark.png",
    "screenshots/v301-moose-light.png", "screenshots/v301-moose-1to1-compare.png", "screenshots/v302-refresh-notice-light.png", "screenshots/v302-refresh-notice-dark.png",
    "screenshots/v308-history-no-notice.png", "screenshots/v303-loading-smooth.png", "screenshots/v305-floating-back-dark.png", "screenshots/v305-floating-back-light.png",
    "screenshots/v304-following-error-light.png", "screenshots/v304-pager-preview.png", "screenshots/v304-after-commit.png", "screenshots/v304-partition-feed-light.png",
    "screenshots/v308-download-home-dark.png", "screenshots/v308-download-home-light.png", "screenshots/v308-download-share-dark.png", "screenshots/v308-download-install-light.png",
    "screenshots/v308-download-settings-light.png", "screenshots/v307-floating-home-dark.png", "screenshots/v307-floating-home-light.png", "screenshots/v307-floating-library-dark.png",
    "screenshots/v307-floating-library-light.png", "screenshots/floating-controls-overview.png", "screenshots/v306-scrubber-dark.png", "screenshots/v306-scrubber-light.png",
    "screenshots/v304-partition-feed-dark.png", "screenshots/v304-discover-partitions.png", "screenshots/v298-changelog-settings.png", "screenshots/v298-hairline-feed.png",
    "screenshots/v298-hairline-dsh-plugin.png", "screenshots/v296-loading-b-dark.png", "screenshots/v296-loading-b-light.png", "screenshots/v296-rec-settings.png",
    "screenshots/v296-rec-settings-360.png", "screenshots/v296-rec-settings-light.png", "screenshots/v295-search-exact-hkuds-nanobot.png", "screenshots/android-v294-fontscale-evidence.png",
    "screenshots/android-v287-overview-1.png", "screenshots/android-v287-overview-2.png", "screenshots/android-v287-progress.png", "screenshots/android-v286-overview-1.png",
    "screenshots/android-v286-overview-2.png", "screenshots/android-v286-overview-3.png", "screenshots/android-v286-overview-4.png", "screenshots/android-v286-overview-5.png",
    "screenshots/android-v286-overview-6.png", "screenshots/android-v286-overview-7.png", "screenshots/android-v285-overview-1.png", "screenshots/android-v285-overview-2.png",
    "screenshots/android-v285-overview-3.png", "screenshots/android-v285-overview-4.png", "screenshots/android-v285-overview-5.png", "screenshots/android-v285-overview-6.png",
    "screenshots/android-v284-overview-1.png", "screenshots/android-v284-overview-2.png", "screenshots/android-v284-overview-3.png", "screenshots/android-v284-overview-4.png",
    "screenshots/android-tree-overview-1.png", "screenshots/android-tree-overview-2.png", "screenshots/android-tree-overview-3.png", "screenshots/android-tree-overview-4.png",
    "screenshots/android-v283-overview-1.png", "screenshots/android-v283-overview-2.png", "screenshots/android-v283-overview-3.png", "shot-v23.mjs",
    "shot-v23b.mjs", "shot-v23c.mjs", "shot-v23d.mjs", "shot-v30.mjs",
    "shot-v33.mjs", "shot-v35-audit.mjs", "shot-v37.mjs", "shot-v38.mjs",
    "shot-v40.mjs", "shot-v40-profile.mjs", "shot-v40-topbar.mjs", "shot-v40-optical.mjs",
    "shot-v40-pages.mjs", "shot-v41.mjs", "shot-v42.mjs", "shot-v42-pages.mjs",
    "shot-v48.mjs", "shot-v49.mjs", "shot-v50.mjs", "shot-v51.mjs",
    "shot-v52.mjs", "shot-v53.mjs", "shot-v54.mjs", "shot-v54b.mjs",
    "shot-v55.mjs", "shot-v56.mjs", "shot-v57.mjs", "shot-v58.mjs",
    "shot-v59.mjs", "shot-v60.mjs", "shot-v61.mjs", "shot-v62.mjs",
    "shot-v63.mjs", "shot-v64.mjs", "shot-v65.mjs", "shot-v66.mjs",
    "shot-v67.mjs", "shot-v68.mjs", "shot-v69.mjs", "shot-v70.mjs",
    "shot-v71.mjs", "shot-v74.mjs", "shot-v76.mjs", "shot-v78.mjs",
    "shot-v82.mjs", "shot-v79.mjs", "shot-v83.mjs", "shot-v84.mjs",
    "shot-v85.mjs", "shot-v86.mjs", "shot-v87.mjs", "shot-v88.mjs",
    "shot-v89.mjs", "shot-v90.mjs", "shot-v91.mjs", "shot-v92.mjs",
    "shot-v93.mjs", "shot-v94.mjs", "shot-v95.mjs", "shot-v96.mjs",
    "shot-v97.mjs", "shot-v98.mjs", "shot-v99.mjs", "shot-v100.mjs",
    "shot-v101.mjs", "shot-v102.mjs", "shot-v103.mjs", "shot-v104.mjs",
    "shot-v105.mjs", "shot-v106.mjs", "shot-v107.mjs", "shot-v108.mjs",
    "shot-v109.mjs", "shot-v110.mjs", "shot-v111.mjs", "shot-v112.mjs",
    "shot-v113.mjs", "shot-v114.mjs", "shot-v115.mjs", "shot-v116.mjs",
    "shot-v117.mjs", "shot-v118.mjs", "shot-v119.mjs", "shot-v120.mjs",
    "shot-v121.mjs", "shot-v122.mjs", "shot-v123.mjs", "shot-v124.mjs",
    "shot-v125.mjs", "shot-v126.mjs", "shot-v127.mjs", "shot-v128.mjs",
    "shot-v129.mjs", "shot-v130.mjs", "shot-v131.mjs", "shot-v132.mjs",
    "shot-v133.mjs", "shot-v134.mjs", "shot-v135.mjs", "screenshots/v309-topbar-360-dark.png",
    "screenshots/v309-topbar-390-dark.png", "screenshots/v309-topbar-390-light.png", "screenshots/v309-topbar-390-en-dark.png", "screenshots/v309-topbar-430-dark.png",
    "screenshots/v309-topbar-768-dark.png", "screenshots/v309-topbar-home-dark.png", "screenshots/v309-topbar-home-light.png", "screenshots/progress-v309-deployed.png",
    "screenshots/v310-thin-line-preview.png", "screenshots/v310-b-dark-topbar.png", "screenshots/v310-b-dark-home.png", "screenshots/v310-b-light-topbar.png",
    "screenshots/v310-b-light-home.png", "screenshots/v310-b-settings.png", "screenshots/v310-b-search.png", "screenshots/progress-v310-deployed.png",
    "screenshots/repro-menu-open.png", "screenshots/repro-menu-after-swipe.png", "screenshots/v312-pager-mid.png", "screenshots/v312-pager-after.png",
    "shot-rotate-v196.mjs", "shot-rotate-v197.mjs", "shot-rotate-v198.mjs", "shot-rotate-v199.mjs",
    "shot-rotate-v200.mjs", "shot-rotate-v201.mjs", "shot-rotate-v202.mjs", "shot-rotate-v203.mjs",
    "shot-rotate-v204.mjs", "shot-rotate-v205.mjs", "shot-rotate-v207.mjs", "shot-rotate-v208.mjs",
    "shot-rotate-v209.mjs", "shot-rotate-v210.mjs", "shot-rotate-v211.mjs", "shot-rotate-v214.mjs",
    "shot-rotate-v215.mjs", "shot-rotate-v216.mjs", "shot-rotate-v217.mjs",
    # v183 retired gitgit-feed worker: source + KV binding must not
    # remain deployable in the repo (quota path resurrection risk)
    "worker/wrangler.toml", "worker/src/index.js", "worker/src/enrich.js",
    # v201 remote-extra cleanup: retired liquid-glass era files and a
    # stale shot script lived only in the repo (base_tree preserved
    # them); liquid glass was abandoned by 维护者, never resurrect.
    "shot-v80.mjs", "site/components.js", "site/glass.js",
    "site/liquid-glass.js",
    # open-source boundary: clients, standalone backend services
    # and payment operations moved to the private repository;
    # tombstones stop a local push from resurrecting them here
    ".github/workflows/publish-dsh-plugin.yml", "ANDROID.md", "android/AndroidManifest.xml", "android/build.sh", "android/release_apk.py", "android/res/drawable-nodpi/splash_icon.png", "android/res/drawable/ic_launcher_background.xml", "android/res/drawable/splash.xml", "android/res/drawable/widget_bg.xml", "android/res/drawable/widget_btn_bg.xml", "android/res/layout/widget_feed.xml", "android/res/mipmap-anydpi-v26/ic_launcher.xml", "android/res/mipmap-anydpi-v33/ic_launcher.xml", "android/res/mipmap-xxxhdpi/ic_launcher.png", "android/res/mipmap-xxxhdpi/ic_launcher_foreground.png", "android/res/mipmap-xxxhdpi/ic_launcher_monochrome.png", "android/res/values-night/colors.xml", "android/res/values-night/styles.xml", "android/res/values/colors.xml", "android/res/values/strings.xml", "android/res/values/styles.xml", "android/res/xml/widget_feed_info.xml", "android/src/win/songsong/gitgit/FeedWidgetProvider.java", "android/src/win/songsong/gitgit/MainActivity.java", "android/src/win/songsong/gitgit/SettingsActivity.java", "android/src/win/songsong/gitgit/UpdateManager.java", "assets/logo-master.jpg", "comments/schema.sql", "desktop/README.md", "desktop/src-tauri/Cargo.toml", "desktop/src-tauri/src/main.rs", "desktop/src-tauri/tauri.conf.json", "dsh-plugin/LICENSE", "dsh-plugin/README.md", "dsh-plugin/README.zh-CN.md", "dsh-plugin/client.js", "dsh-plugin/cordis.patch.yml", "dsh-plugin/docs/ACCEPTANCE.md", "dsh-plugin/docs/DETAIL.md", "dsh-plugin/docs/DETAIL.zh.md", "dsh-plugin/docs/UPDATE-KIT.md", "dsh-plugin/docs/preview.png", "dsh-plugin/docs/screenshots/01-wide-1280x820.png", "dsh-plugin/docs/screenshots/02-medium-1024x768.png", "dsh-plugin/docs/screenshots/03-narrow-760x800-topbar.png", "dsh-plugin/docs/screenshots/04-narrow-760x800-sidebar-drawer.png", "dsh-plugin/docs/screenshots/05-narrow-760x800-gitgit-fullscreen.png", "dsh-plugin/docs/screenshots/06-plugin-config.png", "dsh-plugin/docs/screenshots/07-plugin-detail.png", "dsh-plugin/docs/screenshots/08-plugin-config-760x800.png", "dsh-plugin/docs/screenshots/09-sidebar-page.png", "dsh-plugin/docs/screenshots/10-native-sidebar-open.png", "dsh-plugin/docs/screenshots/11-plugin-settings.png", "dsh-plugin/docs/screenshots/12-plugin-page-full.png", "dsh-plugin/icon.svg", "dsh-plugin/index.js", "dsh-plugin/lib/self-update.js", "dsh-plugin/lib/update-kit.js", "dsh-plugin/lib/version.js", "dsh-plugin/locale/de.json", "dsh-plugin/locale/en.json", "dsh-plugin/locale/es.json", "dsh-plugin/locale/fr.json", "dsh-plugin/locale/ja.json", "dsh-plugin/locale/pt.json", "dsh-plugin/locale/ru.json", "dsh-plugin/locale/zh.json", "dsh-plugin/package.json", "feed-worker/schema.sql", "feed-worker/src/index.js", "feed-worker/wrangler.toml", "scripts/check-adaptive-icon.py", "scripts/make-icons.py", "tests/dsh-plugin-self-update.mjs", "tests/dsh-plugin.mjs", "tests/feed-v1.mjs", "tests/routes-v293.mjs",
]))
_overlap = set(FILES) & set(DELETED)
if _overlap:
    print(f"CONFIG ERROR: paths in both FILES and DELETED: {sorted(_overlap)}")
    sys.exit(2)


def _json_or_empty(raw):
    """v183: a proxy/error page returning HTML must surface as an
    API failure with its status, not crash json.loads and mask it."""
    try:
        data = json.loads(raw or b"{}")
        return data if isinstance(data, dict) else {"_non_object": data}
    except (ValueError, UnicodeDecodeError):
        return {"_unparseable_body": True}


def call(method, path, body=None):
    headers = {"Accept": "application/vnd.github+json",
               "X-GitHub-Api-Version": "2022-11-28",
               "User-Agent": "gitgit-push/1.0"}
    payload = json.dumps(body).encode() if body is not None else None
    if payload:
        headers["Content-Type"] = "application/json"
    # egress intermittently drops connections (RemoteDisconnected);
    # blob/tree/commit creation is idempotent enough to retry safely
    import http.client, time
    last = None
    for attempt in range(5):
        req = urllib.request.Request(BASE + path, data=payload, method=method, headers=headers)
        add_surrogate_to_request(req, "custom.github-classic", allowed_hosts=["api.github.com"])
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                return resp.status, _json_or_empty(resp.read())
        except urllib.error.HTTPError as e:
            body = _json_or_empty(e.read())
            # v306 parallel blobs can trip GitHub secondary rate
            # limits; those are transient and self-throttling via
            # backoff beats aborting a 300+ blob sync mid-flight.
            # Only rate-limit 403/429 retries; other 4xx stay final.
            msg = str(body.get("message", "")).lower()
            if e.code in (403, 429) and "rate limit" in msg \
                    and attempt < 4:
                wait = 20 * (attempt + 1)
                print(f"rate limited ({e.code}); backing off {wait}s")
                time.sleep(wait)
                continue
            return e.code, body
        except (http.client.RemoteDisconnected, urllib.error.URLError, TimeoutError) as e:
            last = e; time.sleep(2 * (attempt + 1))
    raise last


# v183 fail-closed: ONLY a 404 means "create/seed". A 401/403/5xx
# used to fall through to seeding/parent_sha KeyError or, worse,
# push on top of an unverified baseline.
status, repo = call("GET", "/repos/songoao25/gitgit")
if status == 404:
    status, repo = call("POST", "/user/repos", {
        "name": "gitgit",
        "description": "Swipe through GitHub like a short-video feed. One repo per screen.",
        "homepage": "https://gitgit.songsong.win",
        "private": False,
        "auto_init": False,
    })
    print("create repo:", status)
    if status == 422:
        # v189 non-idempotent reconcile: a lost response retried into
        # "name exists" means OUR create landed — verify, don't abort
        status, repo = call("GET", "/repos/songoao25/gitgit")
    if status not in (200, 201):
        sys.exit(f"PUSH ABORTED: create repo failed {status}: {repo}")
elif status == 200:
    print("repo exists:", status)
else:
    sys.exit(f"PUSH ABORTED: repo check failed {status} (not 404, not seeding): {repo}")

# empty repos reject blob creation; seed main via Contents API first
s, head = call("GET", "/repos/songoao25/gitgit/git/refs/heads/main")
print("head check:", s)
if s == 404:
    with open(os.path.join(ROOT, "README.md"), "rb") as f:
        seed = base64.b64encode(f.read()).decode()
    s, out = call("PUT", "/repos/songoao25/gitgit/contents/README.md",
                  {"message": os.environ.get("GITGIT_COMMIT_MSG", "Update gitgit"), "content": seed, "branch": "main"})
    print("seed main:", s)
    if s not in (200, 201):
        sys.exit(f"PUSH ABORTED: seed main failed {s}: {out}")
    s, head = call("GET", "/repos/songoao25/gitgit/git/refs/heads/main")
if s != 200 or not head.get("object", {}).get("sha"):
    sys.exit(f"PUSH ABORTED: head check failed {s} (only 404 seeds): {head}")
parent_sha = head["object"]["sha"]
print("parent:", parent_sha[:8])
initial_parent = parent_sha

# v179: skip unchanged blobs (local git blob sha vs remote tree) —
# re-uploading all ~167 files every push stretched the race window
# to minutes; dedupe FILES too (site/_redirects appeared twice).
import hashlib


def fetch_tree_sha_map(tree_sha, what):
    """v183 fail-closed tree read: any failure/truncation aborts.
    The old `else {}` treated a failed tree fetch as an empty repo
    and re-uploaded/rebuilt on an unverified baseline."""
    s, remote_tree = call(
        "GET", f"/repos/songoao25/gitgit/git/trees/{tree_sha}?recursive=1")
    if s != 200 or not isinstance(remote_tree.get("tree"), list):
        sys.exit(f"PUSH ABORTED: {what} tree fetch failed {s}; fail closed")
    if remote_tree.get("truncated"):
        sys.exit(f"PUSH ABORTED: {what} tree truncated; cannot verify, fail closed")
    return {e["path"]: e["sha"] for e in remote_tree["tree"] if e.get("type") == "blob"}


s, parent_commit = call("GET", f"/repos/songoao25/gitgit/git/commits/{parent_sha}")
if s != 200 or not parent_commit.get("tree", {}).get("sha"):
    sys.exit(f"PUSH ABORTED: parent commit fetch failed {s}; fail closed")
remote_sha = fetch_tree_sha_map(parent_commit["tree"]["sha"], "remote")
# v200 remote-extra reconciliation: base_tree preserves everything
# not in FILES, so a locally deleted file without a tombstone
# lived in the repo forever, unreported. Report extras loudly
# (never auto-delete: feed.json is Actions-owned, others may be
# deliberate); add a tombstone to DELETED to remove one.
# privacy gate: personal or decision-private terms never ship
# Terms are stored as hashes so the gate itself carries no
# personal names or private account identifiers.
def _privacy_hit(_txt, _hashes_by_len):
    # Length keys come from a JSON-shaped dict, so they are strings;
    # convert safely and fail closed on anything not a positive int.
    for _len_key, _hashes in _hashes_by_len.items():
        try:
            _len = int(_len_key)
        except (TypeError, ValueError):
            raise ValueError(f"invalid privacy length key: {_len_key!r}")
        if _len <= 0:
            raise ValueError(f"invalid privacy length key: {_len_key!r}")
        _want = set(_hashes)
        for _i in range(len(_txt) - _len + 1):
            if hashlib.sha256(_txt[_i:_i + _len].encode()).hexdigest() in _want:
                return True
    return False


_PRIVACY_HASHES = {"2": ["94798541546a5d79bb8e10ed54d1d4235e75e1845fa1dda4bb69a33cf00b41e0"], "3": ["6e27d433b343af544375d2068bf0dd50291d55c9e10af3ea8beed78a34337a93"], "10": ["99fd4edb8ba8a140e737d817a060d58b29046cb6c7718944109ae37ce9bda0cc"], "11": ["aa070e83a9b446170210ae0dbf0b88672a36ba326cc5d5906376c718d827b30e"]}
for _rel in FILES:
    if _rel.endswith((".apk", ".png", ".wasm", ".jpg")):
        continue
    try:
        _txt = open(_rel, encoding="utf-8", errors="ignore").read()
    except OSError:
        continue
    try:
        _hit = _privacy_hit(_txt, _PRIVACY_HASHES)
    except ValueError:
        sys.exit("PUSH ABORTED: privacy gate length key invalid; fail closed")
    if _hit:
        sys.exit(f"PUSH ABORTED: privacy term in {_rel}; fail closed")
_remote_extra = sorted(set(remote_sha) - set(FILES) - set(DELETED)
                       - {"site/feed.json"})
if _remote_extra:
    print(f"WARNING remote extra files not in FILES ({len(_remote_extra)}): "
          f"{_remote_extra[:20]} — tombstone in DELETED to remove")
tree = []
skipped = 0
local_sha = {}
# v191 staged-push manifest verification (formula shared with
# deploy-serial.manifest_digest): sealed FILES bytes or abort.
_manifest_want = os.environ.get("GITGIT_MANIFEST_SHA256")
if _manifest_want:
    _h = hashlib.sha256()
    for _rel in FILES:
        try:
            with open(os.path.join(ROOT, _rel), "rb") as _f:
                _digest = hashlib.sha256(_f.read()).hexdigest()
        except OSError:
            _digest = "MISSING"
        _h.update(f"{_rel} {_digest}\n".encode())
    if _h.hexdigest() != _manifest_want:
        sys.exit("PUSH ABORTED: staged manifest digest mismatch; fail closed")
    print("manifest seal verified:", _manifest_want[:12])
# v306 parallel blob upload: incremental skip (v179) already avoids
# unchanged files, but a backlog sync is 300+ changed blobs and the
# egress RTT is seconds per request, so the serial loop alone blew
# the deploy timeout twice. Read+verify ALL files first (snapshot /
# manifest semantics unchanged), then upload changed blobs with a
# bounded worker pool. Fail-closed is preserved: any upload failure
# aborts before tree creation; orphan blobs are content-addressed
# and harmless. Tree order stays FILES order regardless of finish
# order. GITGIT_BLOB_WORKERS=1 restores the old serial behaviour.
_pending = []
for rel in FILES:
    try:
        with open(os.path.join(ROOT, rel), "rb") as f:
            raw = f.read()
    except OSError as e:
        sys.exit(f"PUSH ABORTED: FILES entry unreadable {rel}: {e}")
    if _direct_snapshot is not None and \
            hashlib.sha256(raw).hexdigest() != _direct_snapshot.get(rel):
        sys.exit(f"PUSH ABORTED: {rel} changed during guards/upload; "
                 "re-run push from a clean snapshot")
    blob_sha = hashlib.sha1(b"blob %d\0" % len(raw) + raw).hexdigest()
    local_sha[rel] = blob_sha
    if remote_sha.get(rel) == blob_sha:
        skipped += 1
    else:
        _pending.append((rel, raw, blob_sha))
        # v313 incremental tree: base_tree preserves unchanged
        # entries, so the tree payload carries only changed paths
        # (661 entries -> changed count; kills the 422 timeout face)
        tree.append({"path": rel, "mode": "100644", "type": "blob", "sha": blob_sha})
if _pending:
    import time as _time
    from concurrent.futures import ThreadPoolExecutor, as_completed
    try:
        _workers = int(os.environ.get("GITGIT_BLOB_WORKERS", "8"))
    except ValueError:
        _workers = 8
    _workers = max(1, min(16, _workers, len(_pending)))
    _mb = sum(len(r) for _, r, _ in _pending) / 1e6
    print(f"uploading {len(_pending)} changed blobs ({_mb:.1f}MB) "
          f"with {_workers} workers...")
    _t0 = _time.time()
    _done = 0
    _errors = []

    def _upload(item):
        rel, raw, blob_sha = item
        s, blob = call("POST", "/repos/songoao25/gitgit/git/blobs",
                       {"content": base64.b64encode(raw).decode(),
                        "encoding": "base64"})
        if s != 201 or blob.get("sha") != blob_sha:
            return f"{rel} -> {s} sha mismatch"
        return None

    with ThreadPoolExecutor(max_workers=_workers) as _pool:
        for _fut in as_completed([_pool.submit(_upload, it)
                                  for it in _pending]):
            _err = _fut.result()
            _done += 1
            if _err:
                _errors.append(_err)
            if _done % 25 == 0 or _done == len(_pending):
                print(f"blobs {_done}/{len(_pending)} "
                      f"({_time.time() - _t0:.0f}s, "
                      f"{len(_errors)} failed)")
    if _errors:
        sys.exit(f"PUSH ABORTED: {len(_errors)} blob upload(s) failed "
                 f"{_errors[:10]}; fail closed, re-run to resume")
    print(f"blob upload done in {_time.time() - _t0:.0f}s")
deleted_present = [rel for rel in DELETED if rel in remote_sha]
# v184: only tombstone paths that still exist remotely — sending
# sha:None for an already-deleted path makes tree creation fail
# 422 BadObjectState on every later push (v183 tombstones landed,
# then v184 push could never create a tree again).
for rel in deleted_present: tree.append({"path": rel, "mode": "100644", "type": "blob", "sha": None})
changed_files = len(FILES) - skipped
print(f"blobs: {changed_files} uploaded, {skipped} unchanged skipped, "
      f"{len(deleted_present)} tombstone(s) to apply")
# v183 no-change skip: an identical tree needs no commit/ref write
# (topics are still reconciled below, read-first).
no_change = changed_files == 0 and not deleted_present
if no_change:
    print("no-change: remote tree already matches FILES; skipping commit")

# base_tree = parent's tree, so files not in FILES (above all the
# Actions-owned site/feed.json) are preserved instead of being dropped
# or reverted to a stale local copy.
# v178: the hourly feed bot can land a feed.json commit during the
# minutes-long blob upload above; the old code then PATCHed with a
# stale parent, got 422 non-fast-forward, only printed it, and exited
# 0 — deploy-serial announced success while the repo never updated.
# Re-read head and rebuild tree/commit on the fresh parent (blobs are
# already uploaded and reusable); any final non-200 exits non-zero.
pushed_commit = None
own_commits = set()  # v189 reconcile lost PATCH responses
base_feed_sha = remote_sha.get("site/feed.json")
for attempt in range(5 if not no_change else 0):
    s, head = call("GET", "/repos/songoao25/gitgit/git/refs/heads/main")
    if s != 200 or not head.get("object", {}).get("sha"):
        sys.exit(f"PUSH ABORTED: head re-check failed {s}; fail closed")
    parent_sha = head["object"]["sha"]
    if parent_sha in own_commits:
        # v189 our earlier PATCH landed, its response was lost and the
        # retry 422'd — that is success, not a concurrent source commit
        pushed_commit = parent_sha
        print("ref already at our commit (lost PATCH response reconciled)")
        break
    # v179: if head moved beyond feed.json, a concurrent SOURCE commit
    # landed during upload — rebuilding our full tree on it would
    # silently roll that commit back. Only feed-bot moves auto-retry.
    if parent_sha != initial_parent:
        s, cmp_ = call("GET", f"/repos/songoao25/gitgit/compare/{initial_parent}...{parent_sha}")
        if s != 200 or len(cmp_.get("files", [])) >= 300:
            sys.exit(f"PUSH ABORTED: cannot verify concurrent changes (compare {s}); fail closed")  # v180
        changed = {f["filename"] for f in cmp_.get("files", [])}
        # v183 clash includes DELETED: a concurrent commit touching
        # a tombstoned path must not be silently deleted by us
        clash = changed & (set(FILES) | set(DELETED))
        if clash:
            sys.exit(f"PUSH ABORTED: concurrent source commit touched {sorted(clash)}; "
                     "re-sync local files before pushing")
        print("head moved only outside FILES (feed bot); safe to rebuild")
    s, parent_commit = call("GET", f"/repos/songoao25/gitgit/git/commits/{parent_sha}")
    if s != 200 or not parent_commit.get("tree", {}).get("sha"):
        sys.exit(f"PUSH ABORTED: parent commit fetch failed {s}; fail closed")
    base_tree = parent_commit["tree"]["sha"]
    # feed sha on the exact parent we build on: post-push readback
    # must find this same feed blob (we never touch the pool)
    base_feed_sha = fetch_tree_sha_map(base_tree, "base").get("site/feed.json")
    s, tree_obj = call("POST", "/repos/songoao25/gitgit/git/trees",
                       {"tree": tree, "base_tree": base_tree})
    if s != 201 or not tree_obj.get("sha"):
        sys.exit(f"PUSH ABORTED: tree create failed {s}: {tree_obj}; fail closed")
    s, commit = call("POST", "/repos/songoao25/gitgit/git/commits", {
        "message": os.environ.get("GITGIT_COMMIT_MSG", "Update gitgit"),
        "tree": tree_obj["sha"],
        "parents": [parent_sha],
    })
    if s != 201 or not commit.get("sha"):
        sys.exit(f"PUSH ABORTED: commit create failed {s}: {commit}; fail closed")
    own_commits.add(commit["sha"])
    s, ref = call("PATCH", "/repos/songoao25/gitgit/git/refs/heads/main",
                  {"sha": commit["sha"], "force": False})
    print("ref:", s, "attempt", attempt + 1)
    if s == 200:
        pushed_commit = commit["sha"]
        break
    if s == 422:
        s2, head2 = call("GET", "/repos/songoao25/gitgit/git/refs/heads/main")
        if s2 == 200 and head2.get("object", {}).get("sha") == commit["sha"]:
            pushed_commit = commit["sha"]  # v189 lost-response success
            print("ref reconciled: head already at our commit")
            break
    if s == 404:
        # v214 push404: transient 404 on ref PATCH (replication lag)
        # reconciles like 422 instead of aborting the whole push
        print("ref 404 transient; rebuilding on fresh parent")
        continue
    if s != 422:
        sys.exit(f"PUSH FAILED ref update {s}: {ref}")
    print("head moved during push (feed bot?); rebuilding on fresh parent")
else:
    if not no_change:
        sys.exit("PUSH FAILED: ref update kept returning 422 after 5 attempts")

# v183 post-push readback: re-read the pushed commit's tree and
# verify every FILES blob sha, tombstones absent, and the
# Actions-owned feed.json blob untouched vs the parent we built on.
if pushed_commit:
    s, pushed = call("GET", f"/repos/songoao25/gitgit/git/commits/{pushed_commit}")
    if s != 200 or not pushed.get("tree", {}).get("sha"):
        sys.exit(f"PUSH UNVERIFIED: pushed commit readback failed {s}; check repo manually")
    final_sha = fetch_tree_sha_map(pushed["tree"]["sha"], "pushed")
    mismatched = [rel for rel in FILES if final_sha.get(rel) != local_sha[rel]]
    undeleted = [rel for rel in DELETED if rel in final_sha]
    feed_touched = final_sha.get("site/feed.json") != base_feed_sha
    if mismatched or undeleted or feed_touched:
        sys.exit(f"PUSH UNVERIFIED: mismatched={mismatched[:10]} undeleted={undeleted} "
                 f"feed_touched={feed_touched}; check repo manually")
    print(f"readback OK: {len(FILES)} FILES sha match, tombstones absent, "
          f"feed.json blob unchanged ({(base_feed_sha or 'none')[:8]})")

WANT_TOPICS = ["github", "feed", "swipe", "discovery", "cloudflare-pages",
               "short-video", "open-source", "web"]
# v313 topics reconcile weekly, not every push (deploy speed)
import time as _t
_stamp = os.path.join(ROOT, ".topics-checked")
if os.path.exists(_stamp) and _t.time() - os.path.getmtime(_stamp) < 7 * 86400:
    print("topics: checked within a week, skipped")
    print("done https://github.com/songoao25/gitgit")
    raise SystemExit(0)
s, topics = call("GET", "/repos/songoao25/gitgit/topics")
if s == 200 and sorted(topics.get("names", [])) == sorted(WANT_TOPICS):
    open(_stamp, "w").write(str(int(_t.time())))
    print("topics: already correct, skipped")
else:
    s, topics = call("PUT", "/repos/songoao25/gitgit/topics", {"names": WANT_TOPICS})
    print("topics:", s, topics.get("names"))
    if s != 200:
        sys.exit(f"PUSH FAILED topics {s}: {topics}")
open(_stamp, "w").write(str(int(_t.time())))
print("done https://github.com/songoao25/gitgit")

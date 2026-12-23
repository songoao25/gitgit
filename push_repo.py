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
# 见标记拒绝推送类高写入，等松松审核后 --clear-stop 才继续。
# v186 direct push must run guards too (deploy-serial already did;
# direct pushes landed while guards CI was red four times).
if os.environ.get("GITGIT_DEPLOY_LOCK_HELD") != "1":
    import subprocess
    print("running guards before direct push...")
    if any(subprocess.run(["node", t], cwd=ROOT).returncode
           for t in ("tests/guards.mjs", "tests/feed-logic.mjs",
                     "tests/server-behavior.mjs")):  # v197 shared gate
        sys.exit("GUARDS FAILED: direct push refused")
# v191 staged push: ROOT is the sealed staging dir; the quota-stop
# marker lives in the real repo (GITGIT_REPO_ROOT, set by deploy-serial
# only while it holds the lock).
_stop = os.path.join(os.environ.get("GITGIT_REPO_ROOT") or ROOT,
                     "scripts", ".quota-stop")
if os.path.exists(_stop) and "--force-after-quota-review" not in sys.argv:
    print("QUOTA STOP: scripts/.quota-stop 存在，停高写入，报告松松审核。")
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
    "DSH-PLUGIN-HANDOFF.md", "COLLABORATION-DSH.md", "AUDIT-TASKS.md",
    "ALGORITHM.md", "ALGORITHM.zh-CN.md",
    "site/index.html", "site/styles.css", "site/app.js",
    "site/robots.txt", "site/favicon.svg", "site/manifest.webmanifest",
    "site/sw.js", "site/qr.js", "site/icon-192.png", "site/icon-512.png",
    "site/logo.png", "site/og.png",
    "site/icon-180.png", "site/icon-maskable-512.png", "site/favicon.ico",
    "ICON.md", "scripts/make-icons.py", "assets/logo-master.jpg",
    "shot-v136.mjs", "shot-v137.mjs",
    ".github/dependabot.yml", "scripts/check-feed-pool.mjs", "shot-rotate-v194.mjs",
    "comments/schema.sql",
    "site/functions/_lib/enrich.js", "site/functions/_lib/session.js",
    "site/functions/api/star.js", "site/functions/api/fork.js",
    "site/functions/api/follow.js", "site/_redirects",
    "site/functions/api/gh.js", "site/functions/api/translate.js", "site/functions/api/media.js", "site/functions/api/gitcode.js", "site/functions/api/following-feed.js", "site/functions/api/live-feed.js", "site/functions/api/profile.js",
    # site/feed.json deliberately excluded: the pool is owned by GitHub
    # Actions (hourly refresh commits it). Pushing the local copy reverted
    # generated_at to the stale local snapshot on every deploy push.
    "scripts/build-feed.mjs", "scripts/cf-quota-monitor.py", "scripts/deploy-serial.py",
    ".github/workflows/feed.yml", ".github/workflows/feed-patrol.yml",
    "site/functions/api/auth/login.js", "site/functions/api/auth/callback.js",
    "site/functions/api/auth/me.js", "site/functions/api/auth/logout.js", "site/functions/api/auth/device.js",
    "shot.mjs", "shot-v7.mjs", "shot-v8.mjs", "shot-v9.mjs", "shot-v10.mjs",
    "shot-v11.mjs", "shot-v16.mjs",
    "shot-v12.mjs", "shot-v13.mjs",
    "LIQUID-GLASS.md", "DESIGN.md", "COMPONENTS.md", "SYSTEM.md", "shot-v15.mjs", "OPS.md", "shot-v17.mjs", "shot-v18.mjs", "shot-v19.mjs", "shot-v20.mjs", "shot-v21.mjs", "shot-v22.mjs",
    "site/.well-known/assetlinks.json", "site/download/gitgit-1.0.0.apk", "site/download/gitgit-1.0.1.apk", "site/download/gitgit-1.0.2.apk", "site/download/gitgit-1.0.3.apk", "site/download/gitgit-1.0.4.apk", "site/download/gitgit-1.0.5.apk", "site/download/gitgit-1.0.6.apk", "site/download/gitgit-1.0.7.apk", "site/download/gitgit-1.0.8.apk", "site/download/gitgit-1.0.9.apk", "site/download/gitgit-1.0.10.apk", "site/download/gitgit-1.0.11.apk", "site/download/gitgit-1.0.12.apk", "site/download/gitgit-1.0.13.apk", "site/download/gitgit-1.0.14.apk", "site/download/gitgit-1.0.15.apk", "site/download/gitgit-1.0.16.apk", "site/download/gitgit-1.0.17.apk", "site/download/gitgit-1.0.18.apk", "site/download/gitgit-1.0.19.apk", "site/download/gitgit-1.0.20.apk", "site/download/gitgit-1.0.21.apk", "site/download/gitgit-1.0.22.apk", "site/download/gitgit-1.0.23.apk", "site/download/gitgit-1.0.24.apk", "site/download/gitgit-1.0.25.apk", "site/download/gitgit-1.0.26.apk", "site/download/gitgit-1.0.27.apk", "site/download/gitgit-1.0.28.apk", "site/download/gitgit-1.0.29.apk", "site/download/gitgit-1.0.30.apk", "site/download/gitgit-1.0.31.apk", "site/download/gitgit-1.0.32.apk", "site/app-version.json", "ANDROID.md", "STABILITY.md", "AUTH-LEDGER.json", "scripts/release-evidence.py", "scripts/rollback.py",
    "android/AndroidManifest.xml", "android/build.sh", "android/release_apk.py",
    "android/res/values/styles.xml", "android/res/drawable/splash.xml",
    "android/res/mipmap-xxxhdpi/ic_launcher.png",
    "android/src/win/songsong/gitgit/MainActivity.java", "tests/guards.mjs",
    "shot-v23.mjs", "shot-v23b.mjs", "shot-v23c.mjs", "shot-v23d.mjs", "shot-v30.mjs", "shot-v33.mjs", "shot-v35-audit.mjs", "shot-v37.mjs", "shot-v38.mjs", "shot-v40.mjs", "shot-v40-profile.mjs", "shot-v40-topbar.mjs", "shot-v40-optical.mjs", "shot-v40-pages.mjs", "shot-v41.mjs", "shot-v42.mjs", "shot-v42-pages.mjs", "shot-v48.mjs", "shot-v49.mjs", "shot-v50.mjs", "shot-v51.mjs", "shot-v52.mjs", "shot-v53.mjs", "shot-v54.mjs", "shot-v54b.mjs", "shot-v55.mjs", "shot-v56.mjs", "shot-v57.mjs", "shot-v58.mjs", "shot-v59.mjs", "shot-v60.mjs", "shot-v61.mjs", "shot-v62.mjs", "shot-v63.mjs", "shot-v64.mjs", "shot-v65.mjs", "shot-v66.mjs", "shot-v67.mjs", "shot-v68.mjs", "shot-v69.mjs", "shot-v70.mjs", "shot-v71.mjs", "shot-v74.mjs", "shot-v76.mjs", "shot-v78.mjs", "shot-v82.mjs", "shot-v79.mjs", "shot-v83.mjs", "shot-v84.mjs", "shot-v85.mjs", "shot-v86.mjs", "shot-v87.mjs", "shot-v88.mjs", "shot-v89.mjs", "shot-v90.mjs", "shot-v91.mjs", "shot-v92.mjs", "shot-v93.mjs", "shot-v94.mjs", "shot-v95.mjs", "shot-v96.mjs", "shot-v97.mjs", "shot-v98.mjs", "shot-v99.mjs", "shot-v100.mjs", "shot-v101.mjs", "shot-v102.mjs", "shot-v103.mjs", "shot-v104.mjs", "shot-v105.mjs", "shot-v106.mjs", "shot-v107.mjs", "shot-v108.mjs", "shot-v109.mjs", "shot-v110.mjs", "shot-v111.mjs", "MOTION.md", "site/_headers", ".github/workflows/guards.yml", "site/wrangler.toml", "site/functions/_lib/stats.js", "site/functions/api/stats.js",
    "site/functions/api/notifications.js", "site/functions/api/comments.js", "site/functions/api/news.js",
    "site/functions/_lib/moderation.js", "site/functions/_lib/search-guard.js",
    "site/functions/_lib/sensitive.js", "scripts/shot-rotate.mjs",
    "site/404.html", "shot-v112.mjs", "shot-v113.mjs", "shot-v114.mjs", "shot-v115.mjs", "shot-v116.mjs", "shot-v117.mjs", "shot-v118.mjs",
    # v175: push_repo.py itself must ship — tests/guards.mjs reads it
    # (serial-lock + pool-exclusion guards); absent from the repo, the
    # guards CI crashed ENOENT on every push while local runs passed.
    "push_repo.py", "shot-v119.mjs", "shot-v120.mjs", "shot-v121.mjs", "shot-v122.mjs", "shot-v123.mjs", "shot-v124.mjs", "shot-v125.mjs", "shot-v126.mjs", "shot-v127.mjs", "shot-v128.mjs", "shot-v129.mjs", "shot-v130.mjs", "shot-v131.mjs", "shot-v132.mjs", "shot-v133.mjs", "shot-v134.mjs", "shot-v135.mjs",
    "tests/server-behavior.mjs", "tests/dsh-plugin.mjs", "scripts/feed-logic.mjs",
    "tests/feed-logic.mjs", "shot-rotate-v196.mjs", "shot-rotate-v197.mjs", "shot-rotate-v198.mjs", "shot-rotate-v199.mjs", "shot-rotate-v200.mjs", "shot-rotate-v201.mjs", "shot-rotate-v202.mjs", "shot-rotate-v203.mjs", "shot-rotate-v204.mjs", "shot-rotate-v205.mjs", "shot-rotate-v207.mjs", "shot-rotate-v208.mjs", "shot-rotate-v209.mjs", "shot-rotate-v210.mjs", "shot-rotate-v211.mjs", "shot-rotate-v214.mjs", "shot-rotate-v215.mjs", "shot-rotate-v216.mjs", "shot-rotate-v217.mjs",
    # design-system (RFC #13 / PR #14): tokens/icons/motion/gestures seeds + tests
    "design-system/BASELINE.md", "design-system/README.md", "design-system/VERSION", "design-system/build-gestures.mjs", "design-system/build-icons.mjs", "design-system/build-motion.mjs", "design-system/build.mjs", "design-system/generated/gestures.js", "design-system/generated/icons.js", "design-system/generated/motion.js", "design-system/generated/tokens.css", "design-system/libraries/gestures/manifest.json", "design-system/libraries/icons/manifest.json", "design-system/libraries/motion/manifest.json", "design-system/libraries/svg-icons/manifest.json", "design-system/libraries/svg-icons/svg/back.svg", "design-system/libraries/svg-icons/svg/bell.svg", "design-system/libraries/svg-icons/svg/book.svg", "design-system/libraries/svg-icons/svg/bookmark.svg", "design-system/libraries/svg-icons/svg/check.svg", "design-system/libraries/svg-icons/svg/clock.svg", "design-system/libraries/svg-icons/svg/close.svg", "design-system/libraries/svg-icons/svg/code.svg", "design-system/libraries/svg-icons/svg/comment.svg", "design-system/libraries/svg-icons/svg/compass.svg", "design-system/libraries/svg-icons/svg/detail.svg", "design-system/libraries/svg-icons/svg/fork.svg", "design-system/libraries/svg-icons/svg/gear.svg", "design-system/libraries/svg-icons/svg/github.svg", "design-system/libraries/svg-icons/svg/home-plus.svg", "design-system/libraries/svg-icons/svg/image.svg", "design-system/libraries/svg-icons/svg/info.svg", "design-system/libraries/svg-icons/svg/person.svg", "design-system/libraries/svg-icons/svg/plus.svg", "design-system/libraries/svg-icons/svg/search.svg", "design-system/libraries/svg-icons/svg/share.svg", "design-system/libraries/svg-icons/svg/star-outline.svg", "design-system/libraries/svg-icons/svg/star.svg", "design-system/libraries/svg-icons/svg/swipe.svg", "design-system/libraries/svg-icons/svg/translate.svg", "design-system/tokens/semantic.tokens.json", "tests/design-system.mjs",
    "design-system/build-actions.mjs", "design-system/generated/actions.js", "design-system/libraries/actions/manifest.json",
    "design-system/build-animations.mjs", "design-system/generated/animations.css", "design-system/libraries/animations/animations.css", "design-system/libraries/animations/manifest.json",
    "design-system/build-files.mjs", "design-system/generated/files.js", "design-system/libraries/files/manifest.json",
    "design-system/build-components.mjs", "design-system/generated/components.js", "design-system/libraries/components/manifest.json",
    "design-system/build-interactions.mjs", "design-system/generated/interactions.js", "design-system/libraries/interactions/manifest.json",
    "design-system/manifest.json",
    "design-system/build-runtime.mjs", "design-system/generated/runtime.js",
    "design-system/evidence/live-v257-computed.json",
    "design-system/evidence/live-v257-theme-probe.json",
    "design-system/evidence/live-v257-interactions.json",
    "design-system/evidence/live-v257-focus-restore.json",
    "design-system/evidence/live-v257-multisize.json",
    "design-system/evidence/live-v257-landscape.json",
    "design-system/evidence/INTERROGATE-2026-12-23.md",
    "design-system/evidence/live-v258-multisize.json",
    "design-system/evidence/live-v258-motion-copy.json",
    "design-system/evidence/INTERROGATE-VERIFY-2026-12-23.md",
    "design-system/evidence/deploy-lag-v259-typography-probe.json",
    "design-system/evidence/live-v259-typography.json",
    "design-system/evidence/live-v259-multisize.json",
]
# v183 FILES dedupe at definition (a duplicate path in one tree
# payload is at best noise, at worst a rejected tree)
FILES = list(dict.fromkeys(FILES))
# v181 tombstones: paths deleted locally must leave the repo too
DELETED = list(dict.fromkeys([
    # v183 retired gitgit-feed worker: source + KV binding must not
    # remain deployable in the repo (quota path resurrection risk)
    "worker/wrangler.toml", "worker/src/index.js", "worker/src/enrich.js",
    # v201 remote-extra cleanup: retired liquid-glass era files and a
    # stale shot script lived only in the repo (base_tree preserved
    # them); liquid glass was abandoned by 松松, never resurrect.
    "shot-v80.mjs", "site/components.js", "site/glass.js",
    "site/liquid-glass.js",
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
            return e.code, _json_or_empty(e.read())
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
                  {"message": "gitgit update (system audit batch)", "content": seed, "branch": "main"})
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
        s, blob = call("POST", "/repos/songoao25/gitgit/git/blobs",
                       {"content": base64.b64encode(raw).decode(), "encoding": "base64"})
        if s != 201 or blob.get("sha") != blob_sha:
            sys.exit(f"PUSH ABORTED: blob upload {rel} -> {s} sha mismatch; fail closed")
        print("blob", rel, "ok")
    tree.append({"path": rel, "mode": "100644", "type": "blob", "sha": blob_sha})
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
        "message": "gitgit update (system audit batch)",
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
s, topics = call("GET", "/repos/songoao25/gitgit/topics")
if s == 200 and sorted(topics.get("names", [])) == sorted(WANT_TOPICS):
    print("topics: already correct, skipped")
else:
    s, topics = call("PUT", "/repos/songoao25/gitgit/topics", {"names": WANT_TOPICS})
    print("topics:", s, topics.get("names"))
    if s != 200:
        sys.exit(f"PUSH FAILED topics {s}: {topics}")
print("done https://github.com/songoao25/gitgit")

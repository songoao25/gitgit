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

# 部署串行锁（v143，v142 并行竞态毒缓存事故）：直接推送也排队，
# 与 scripts/deploy-serial.py 同一把 flock；串行脚本调用时已持锁跳过。
if os.environ.get("GITGIT_DEPLOY_LOCK_HELD") != "1":
    import fcntl
    _lock_f = open(os.path.join(ROOT, ".deploy.lock"), "w")
    print("acquiring deploy lock for push (queues if a deploy is running)...")
    fcntl.flock(_lock_f, fcntl.LOCK_EX)

# CF 额度制止标记（scripts/cf-quota-monitor.py 快速消耗/>=90% 时写入）：
# 见标记拒绝推送类高写入，等松松审核后 --clear-stop 才继续。
_stop = os.path.join(ROOT, "scripts", ".quota-stop")
if os.path.exists(_stop) and "--force-after-quota-review" not in sys.argv:
    print("QUOTA STOP: scripts/.quota-stop 存在，停高写入，报告松松审核。")
    sys.exit(3)
FILES = [
    "README.md", "README.zh-CN.md", "LICENSE", ".gitignore",
    "ALGORITHM.md", "ALGORITHM.zh-CN.md",
    "site/index.html", "site/styles.css", "site/app.js",
    "site/robots.txt", "site/favicon.svg", "site/manifest.webmanifest",
    "site/sw.js", "site/qr.js", "site/icon-192.png", "site/icon-512.png",
    "site/functions/_lib/enrich.js", "site/functions/_lib/session.js",
    "site/functions/api/star.js", "site/functions/api/fork.js",
    "site/functions/api/follow.js", "site/_redirects",
    "site/functions/api/following-feed.js", "site/functions/api/live-feed.js", "site/functions/api/profile.js",
    # site/feed.json deliberately excluded: the pool is owned by GitHub
    # Actions (hourly refresh commits it). Pushing the local copy reverted
    # generated_at to the stale local snapshot on every deploy push.
    "scripts/build-feed.mjs", "scripts/cf-quota-monitor.py", "scripts/deploy-serial.py",
    ".github/workflows/feed.yml", ".github/workflows/feed-patrol.yml",
    "site/functions/api/auth/login.js", "site/functions/api/auth/callback.js",
    "site/functions/api/auth/me.js", "site/functions/api/auth/logout.js",
    "worker/wrangler.toml", "worker/src/index.js", "worker/src/enrich.js",
    "shot.mjs", "shot-v7.mjs", "shot-v8.mjs", "shot-v9.mjs", "shot-v10.mjs",
    "shot-v11.mjs", "shot-v16.mjs",
    "shot-v12.mjs", "shot-v13.mjs",
    "LIQUID-GLASS.md", "DESIGN.md", "COMPONENTS.md", "shot-v15.mjs", "OPS.md", "shot-v17.mjs", "shot-v18.mjs", "shot-v19.mjs", "shot-v20.mjs", "shot-v21.mjs", "shot-v22.mjs",
    "site/.well-known/assetlinks.json", "site/download/gitgit-1.0.0.apk",
    "android/AndroidManifest.xml", "android/build.sh", "android/release_apk.py",
    "android/res/values/styles.xml", "android/res/drawable/splash.xml",
    "android/res/mipmap-xxxhdpi/ic_launcher.png",
    "android/src/win/songsong/gitgit/MainActivity.java", "tests/guards.mjs",
    "shot-v23.mjs", "shot-v23b.mjs", "shot-v23c.mjs", "shot-v23d.mjs", "shot-v30.mjs", "shot-v33.mjs", "shot-v35-audit.mjs", "shot-v37.mjs", "shot-v38.mjs", "shot-v40.mjs", "shot-v40-profile.mjs", "shot-v40-topbar.mjs", "shot-v40-optical.mjs", "shot-v40-pages.mjs", "shot-v41.mjs", "shot-v42.mjs", "shot-v42-pages.mjs", "shot-v48.mjs", "shot-v49.mjs", "shot-v50.mjs", "shot-v51.mjs", "shot-v52.mjs", "shot-v53.mjs", "shot-v54.mjs", "shot-v54b.mjs", "shot-v55.mjs", "shot-v56.mjs", "shot-v57.mjs", "shot-v58.mjs", "shot-v59.mjs", "shot-v60.mjs", "shot-v61.mjs", "shot-v62.mjs", "shot-v63.mjs", "shot-v64.mjs", "shot-v65.mjs", "shot-v66.mjs", "shot-v67.mjs", "shot-v68.mjs", "shot-v69.mjs", "shot-v70.mjs", "shot-v71.mjs", "shot-v74.mjs", "shot-v76.mjs", "shot-v78.mjs", "shot-v82.mjs", "shot-v79.mjs", "shot-v83.mjs", "shot-v84.mjs", "shot-v85.mjs", "shot-v86.mjs", "shot-v87.mjs", "shot-v88.mjs", "shot-v89.mjs", "shot-v90.mjs", "shot-v91.mjs", "shot-v92.mjs", "shot-v93.mjs", "shot-v94.mjs", "shot-v95.mjs", "shot-v96.mjs", "shot-v97.mjs", "shot-v98.mjs", "shot-v99.mjs", "shot-v100.mjs", "shot-v101.mjs", "shot-v102.mjs", "shot-v103.mjs", "shot-v104.mjs", "shot-v105.mjs", "shot-v106.mjs", "shot-v107.mjs", "shot-v108.mjs", "shot-v109.mjs", "shot-v110.mjs", "shot-v111.mjs", "MOTION.md", "site/_redirects", "site/_headers", ".github/workflows/guards.yml", "site/wrangler.toml", "site/functions/_lib/stats.js", "site/functions/api/stats.js",
    "site/functions/api/notifications.js", "site/functions/api/comments.js", "site/functions/api/news.js",
    "site/functions/_lib/moderation.js", "comments/schema.sql",
    "site/404.html", "shot-v112.mjs", "shot-v113.mjs", "shot-v114.mjs", "shot-v115.mjs", "shot-v116.mjs", "shot-v117.mjs", "shot-v118.mjs",
    # v175: push_repo.py itself must ship — tests/guards.mjs reads it
    # (serial-lock + pool-exclusion guards); absent from the repo, the
    # guards CI crashed ENOENT on every push while local runs passed.
    "push_repo.py", "shot-v119.mjs", "shot-v120.mjs", "shot-v121.mjs", "shot-v122.mjs", "shot-v123.mjs", "shot-v124.mjs", "shot-v125.mjs", "shot-v126.mjs",
]
# v181 tombstones: paths deleted locally must leave the repo too
DELETED = []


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
                return resp.status, json.loads(resp.read() or b"{}")
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"{}")
        except (http.client.RemoteDisconnected, urllib.error.URLError, TimeoutError) as e:
            last = e; time.sleep(2 * (attempt + 1))
    raise last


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
else:
    print("repo exists:", status)

# empty repos reject blob creation; seed main via Contents API first
s, head = call("GET", "/repos/songoao25/gitgit/git/refs/heads/main")
print("head check:", s)
if s != 200:
    with open(os.path.join(ROOT, "README.md"), "rb") as f:
        seed = base64.b64encode(f.read()).decode()
    s, out = call("PUT", "/repos/songoao25/gitgit/contents/README.md",
                  {"message": "gitgit update (system audit batch)", "content": seed, "branch": "main"})
    print("seed main:", s)
    s, head = call("GET", "/repos/songoao25/gitgit/git/refs/heads/main")
parent_sha = head["object"]["sha"]
print("parent:", parent_sha[:8])
initial_parent = parent_sha

# v179: skip unchanged blobs (local git blob sha vs remote tree) —
# re-uploading all ~167 files every push stretched the race window
# to minutes; dedupe FILES too (site/_redirects appeared twice).
import hashlib
s, parent_commit = call("GET", f"/repos/songoao25/gitgit/git/commits/{parent_sha}")
assert s == 200, (s, parent_commit)
s, remote_tree = call(
    "GET", f"/repos/songoao25/gitgit/git/trees/{parent_commit['tree']['sha']}?recursive=1")
remote_sha = {e["path"]: e["sha"] for e in remote_tree.get("tree", [])} if s == 200 else {}
tree = []
skipped = 0
for rel in dict.fromkeys(FILES):
    with open(os.path.join(ROOT, rel), "rb") as f:
        raw = f.read()
    blob_sha = hashlib.sha1(b"blob %d\0" % len(raw) + raw).hexdigest()
    if remote_sha.get(rel) == blob_sha:
        skipped += 1
    else:
        s, blob = call("POST", "/repos/songoao25/gitgit/git/blobs",
                       {"content": base64.b64encode(raw).decode(), "encoding": "base64"})
        assert s == 201, (rel, s, blob)
        blob_sha = blob["sha"]
        print("blob", rel, "ok")
    tree.append({"path": rel, "mode": "100644", "type": "blob", "sha": blob_sha})
for rel in DELETED: tree.append({"path": rel, "mode": "100644", "type": "blob", "sha": None})
print(f"blobs: {len(tree) - skipped} uploaded, {skipped} unchanged skipped")

# base_tree = parent's tree, so files not in FILES (above all the
# Actions-owned site/feed.json) are preserved instead of being dropped
# or reverted to a stale local copy.
# v178: the hourly feed bot can land a feed.json commit during the
# minutes-long blob upload above; the old code then PATCHed with a
# stale parent, got 422 non-fast-forward, only printed it, and exited
# 0 — deploy-serial announced success while the repo never updated.
# Re-read head and rebuild tree/commit on the fresh parent (blobs are
# already uploaded and reusable); any final non-200 exits non-zero.
for attempt in range(5):
    s, head = call("GET", "/repos/songoao25/gitgit/git/refs/heads/main")
    assert s == 200, (s, head)
    parent_sha = head["object"]["sha"]
    # v179: if head moved beyond feed.json, a concurrent SOURCE commit
    # landed during upload — rebuilding our full tree on it would
    # silently roll that commit back. Only feed-bot moves auto-retry.
    if parent_sha != initial_parent:
        s, cmp_ = call("GET", f"/repos/songoao25/gitgit/compare/{initial_parent}...{parent_sha}")
        if s != 200 or len(cmp_.get("files", [])) >= 300:
            sys.exit(f"PUSH ABORTED: cannot verify concurrent changes (compare {s}); fail closed")  # v180
        changed = {f["filename"] for f in cmp_.get("files", [])}
        clash = changed & set(FILES)
        if clash:
            sys.exit(f"PUSH ABORTED: concurrent source commit touched {sorted(clash)}; "
                     "re-sync local files before pushing")
        print("head moved only outside FILES (feed bot); safe to rebuild")
    s, parent_commit = call("GET", f"/repos/songoao25/gitgit/git/commits/{parent_sha}")
    assert s == 200, (s, parent_commit)
    base_tree = parent_commit["tree"]["sha"]
    s, tree_obj = call("POST", "/repos/songoao25/gitgit/git/trees",
                       {"tree": tree, "base_tree": base_tree})
    assert s == 201, (s, tree_obj)
    s, commit = call("POST", "/repos/songoao25/gitgit/git/commits", {
        "message": "gitgit update (system audit batch)",
        "tree": tree_obj["sha"],
        "parents": [parent_sha],
    })
    assert s == 201, (s, commit)
    s, ref = call("PATCH", "/repos/songoao25/gitgit/git/refs/heads/main",
                  {"sha": commit["sha"], "force": False})
    print("ref:", s, "attempt", attempt + 1)
    if s == 200:
        break
    if s != 422:
        sys.exit(f"PUSH FAILED ref update {s}: {ref}")
    print("head moved during push (feed bot?); rebuilding on fresh parent")
else:
    sys.exit("PUSH FAILED: ref update kept returning 422 after 5 attempts")
s, topics = call("PUT", "/repos/songoao25/gitgit/topics",
                 {"names": ["github", "feed", "swipe", "discovery", "cloudflare-pages",
                            "short-video", "open-source", "web"]})
print("topics:", s, topics.get("names"))
assert s == 200, (s, topics)
print("done https://github.com/songoao25/gitgit")

#!/usr/bin/env python3
"""Serial deploy entry — the ONLY way to deploy gitgit.

Root cause this prevents (v142): parallel agents deployed concurrently,
CDN cached an older styles.css immutably under a newer ?v= URL, and
version bumps collided. This script holds an exclusive flock for the
whole guards -> deploy -> readback -> push sequence; a second run
queues (blocking flock) instead of racing. push_repo.py takes the same
lock when run directly (bypassed only via GITGIT_DEPLOY_LOCK_HELD=1,
set here for the child push).

Usage: python3 scripts/deploy-serial.py [--no-push]
Readback verifies styles CONTENT contains the current version marker,
not just that index.html references it.
"""
import fcntl
import os
import re
import subprocess
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOCK = os.path.join(ROOT, ".deploy.lock")
SITE = "https://gitgit.songsong.win"


def run(cmd, cwd=ROOT, env=None):
    print("+", " ".join(cmd), flush=True)
    proc = subprocess.run(cmd, cwd=cwd, env=env)
    if proc.returncode != 0:
        sys.exit(f"FAILED ({proc.returncode}): {' '.join(cmd)}")


def fetch(url):
    # curl, not urllib: the egress proxy truncates urllib reads
    # (IncompleteRead 0 bytes) while curl reads the same URL fine.
    proc = subprocess.run(
        ["curl", "-s", "-m", "30", "-H", "Cache-Control: no-cache",
         "-w", "\n%{http_code}", url],
        capture_output=True, text=True, timeout=40)
    body, _, code = proc.stdout.rpartition("\n")
    return int(code or 0), body


def main():
    lock_f = open(LOCK, "w")
    print("acquiring deploy lock (queues if another deploy is running)...", flush=True)
    fcntl.flock(lock_f, fcntl.LOCK_EX)  # blocking: serial, never parallel
    lock_f.write(f"pid={os.getpid()} at={time.strftime('%Y-%m-%dT%H:%M:%S%z')}\n")
    lock_f.flush()
    print("lock held; whole sequence is serial from here", flush=True)

    # v179: quota-stop must gate the DEPLOY, not just the push after
    # it — the old order deployed to Pages first, then push refused,
    # leaving deployed-but-unpushed divergence under a stop marker.
    if os.path.exists(os.path.join(ROOT, "scripts", ".quota-stop")) and \
            "--force-after-quota-review" not in sys.argv:
        sys.exit("QUOTA STOP: scripts/.quota-stop exists; deploy refused")

    index = open(os.path.join(ROOT, "site/index.html"), encoding="utf-8").read()
    m = re.search(r"styles\.css\?v=(\d+)", index)
    assert m, "no styles version in index.html"
    ver = m.group(1)
    css = open(os.path.join(ROOT, "site/styles.css"), encoding="utf-8").read()
    assert f"v{ver}" in css, f"styles.css lacks v{ver} marker; bump version+marker together"
    print(f"deploying v{ver}", flush=True)

    run(["node", "tests/guards.mjs"])
    # v181 fallback feed.json must not freeze at an old local copy:
    # refresh it from the Actions-owned remote pool before deploying
    subprocess.run(["curl", "-sf", "-m", "30", "-o",
                    os.path.join(ROOT, "site/feed.json"),
                    "https://raw.githubusercontent.com/songoao25/gitgit/main/site/feed.json"],
                   check=False)
    # deploy from inside the assembled dir, explicit branch (functions/!)
    run([sys.executable, os.path.join(ROOT, "wrangler_run.py"),
         "pages", "deploy", ".", "--project-name", "gitgit", "--branch", "main"],
        cwd=os.path.join(ROOT, "site"))

    # readback: index version AND styles content marker (v142 lesson)
    for attempt in range(6):
        try:
            s, html = fetch(SITE + "/")
            s2, live_css = fetch(f"{SITE}/styles.css?v={ver}")
            # v178: app.js is immutable-cached exactly like styles.css
            # (v142 poisoned-cache class) and sw.js pins the shell —
            # readback must verify both contents, not styles alone.
            s4, live_js = fetch(f"{SITE}/app.js?v={ver}")
            s5, live_sw = fetch(SITE + "/sw.js")
            s3, auth = fetch(SITE + "/api/auth/me")
            # v179: verify ALL statuses and exact content hashes of
            # app/css vs local files — a version substring also matches
            # a mixed/stale build of the same version.
            import hashlib
            def sha(text):
                return hashlib.sha256(text.encode()).hexdigest()
            local_css = open(os.path.join(ROOT, "site/styles.css"), encoding="utf-8").read()
            local_js = open(os.path.join(ROOT, "site/app.js"), encoding="utf-8").read()
            if s == s2 == s4 == s5 == s3 == 200 and f"?v={ver}" in html \
                    and sha(live_css) == sha(local_css) \
                    and sha(live_js) == sha(local_js) \
                    and f"gitgit-shell-v{ver}" in live_sw \
                    and '"configured":true' in auth.replace(" ", ""):
                print(f"readback OK: index v{ver}, styles+app sha256 match local, sw shell v{ver}, auth configured")
                break
        except Exception as e:  # noqa: BLE001 - retry propagation
            print("readback retry:", e)
        time.sleep(5)
    else:
        sys.exit("READBACK FAILED: live content does not match deployed version")

    if "--no-push" not in sys.argv:
        env = dict(os.environ, GITGIT_DEPLOY_LOCK_HELD="1")
        run([sys.executable, "push_repo.py"], env=env)
    print(f"v{ver} deployed serially, lock released on exit")


if __name__ == "__main__":
    main()

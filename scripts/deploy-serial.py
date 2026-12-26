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
       [--force-after-quota-review] [--allow-downgrade]
Readback verifies styles CONTENT contains the current version marker,
not just that index.html references it. (v183: also index/qr sha256,
_headers actually served, functions answering, feed pool age.)
"""
import fcntl
import signal
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOCK = os.path.join(ROOT, ".deploy.lock")
STATE = os.path.join(ROOT, ".deploy-state.json")


def write_state(phase, ver=None):
    """v193 deploy heartbeat on disk: stdout heartbeats die with
    the process. Each phase atomically records where the deploy
    got to; a leftover phase>=deployed means the last run may have
    published without pushing — the next run must reconcile, not
    silently clean the scene."""
    tmp = STATE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"phase": phase, "ver": ver, "pid": os.getpid(),
                   "at": datetime.now(timezone.utc).isoformat()}, f)
        f.flush()
        os.fsync(f.fileno())  # v200 power loss must not leave empty state
    os.replace(tmp, STATE)
    try:
        dfd = os.open(ROOT, os.O_RDONLY)
        os.fsync(dfd)
        os.close(dfd)
    except OSError:
        pass


def check_leftover_state():
    """v200 strict: only FileNotFound and known pre-publish phase
    pass. Corrupt/non-object/unknown-phase used to fail OPEN
    (swallowed, then overwritten by the next write_state)."""
    try:
        with open(STATE, encoding="utf-8") as f:
            st = json.load(f)
    except FileNotFoundError:
        return
    except Exception as e:  # noqa: BLE001
        sys.exit(f"DEPLOY STATE UNREADABLE ({e}): {STATE} preserved. "
                 "Reconcile live version vs repo head, then delete "
                 ".deploy-state.json to proceed.")
    if not isinstance(st, dict) or st.get("phase") not in (
            "guards", "publishing", "deployed", "readback", "pushing"):
        sys.exit(f"DEPLOY STATE INVALID {st!r}: preserved for reconcile. "
                 "Check live version vs repo head, then delete "
                 ".deploy-state.json to proceed.")
    if st.get("phase") in ("publishing", "deployed", "readback", "pushing"):
        sys.exit(f"LEFTOVER DEPLOY STATE {st}: previous deploy may have "
                 "published without pushing. Reconcile live version vs "
                 "repo head, then delete .deploy-state.json to proceed.")
    print(f"clearing leftover pre-publish deploy state {st.get('phase')}")
    os.unlink(STATE)
SITE = "https://gitgit.songsong.win"
KNOWN_ARGS = {"--no-push", "--force-after-quota-review", "--allow-downgrade",
              "--check-only"}  # --approved-sha=<sha256> parsed separately
LOCK_TIMEOUT_S = 30 * 60


def parse_args(argv):
    """v183 strict CLI: unknown flags fail loudly instead of being
    silently ignored (a typo'd --force-after-quota-review used to
    look like it worked until the quota stop fired)."""
    unknown = [a for a in argv if a not in KNOWN_ARGS
               and not a.startswith("--approved-sha=")]
    if unknown:
        print(f"unknown argument(s): {' '.join(unknown)} "
              f"(known: {' '.join(sorted(KNOWN_ARGS))})", file=sys.stderr)
        sys.exit(2)
    return set(argv)


_current_child = None


def _forward_signal(signum, _frame):
    """v203 signal forwarding: children run in their own session
    (v185), so SIGINT/SIGTERM to the deploy parent used to kill
    only the parent — orphan wrangler/push kept publishing after
    the flock dropped, racing the next deploy. Forward to the
    child group, wait briefly, then exit with 128+signum. The
    .deploy-state.json leftover is preserved for reconcile."""
    proc = _current_child
    if proc is not None and proc.poll() is None:
        try:
            os.killpg(proc.pid, signum)
        except (ProcessLookupError, PermissionError):
            pass
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except (ProcessLookupError, PermissionError):
                pass
    print(f"deploy interrupted by signal {signum}; state preserved",
          file=sys.stderr, flush=True)
    sys.exit(128 + signum)


def run(cmd, cwd=ROOT, env=None, timeout=900, label=None):
    """v183: every child gets a timeout + heartbeat. A hung wrangler
    used to hold the deploy lock forever with zero output, queueing
    every later deploy behind a corpse."""
    global _current_child
    print("+", " ".join(cmd), flush=True)
    proc = subprocess.Popen(cmd, cwd=cwd, env=env, start_new_session=True)  # v185 own pgid
    _current_child = proc  # v203 signal forwarding target
    start = time.time()
    last_beat = start
    while True:
        try:
            rc = proc.wait(timeout=5)
            break
        except subprocess.TimeoutExpired:
            now = time.time()
            if now - start > timeout:
                # v185 kill the whole group: orphan wrangler/node
                # grandchildren must not outlive the flock and race
                # the next deploy (v142 class).
                try: os.killpg(proc.pid, signal.SIGKILL)
                except (ProcessLookupError, PermissionError): proc.kill()
                try:
                    proc.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    pass
                sys.exit(f"TIMEOUT ({timeout}s): {' '.join(cmd)}")
            if now - last_beat >= 30:
                print(f"  ... {label or cmd[0]} running {int(now - start)}s", flush=True)
                last_beat = now
    _current_child = None
    if rc != 0:
        sys.exit(f"FAILED ({rc}): {' '.join(cmd)}")


def fetch(url, headers=None):
    """(status, body_text). curl, not urllib: the egress proxy
    truncates urllib reads while curl reads the same URL fine."""
    status, _headers, body = fetch_full(url, headers)
    return status, body.decode("utf-8", "replace")


def fetch_full(url, headers=None):
    """(status, headers dict lower-cased, body bytes)."""
    with tempfile.NamedTemporaryFile("w+", delete=False) as hf:
        header_path = hf.name
    try:
        extra = [x for h in (headers or []) for x in ("-H", h)]
        proc = subprocess.run(
            ["curl", "-s", "-m", "10", "-H", "Cache-Control: no-cache",
             *extra, "-D", header_path, "-w", "\n%{http_code}", url],
            capture_output=True, timeout=40)
        out = proc.stdout
        body, _, code = out.rpartition(b"\n")
        headers = {}
        try:
            with open(header_path, encoding="utf-8", errors="replace") as f:
                for line in f:
                    if ":" in line and not line.startswith("HTTP/"):
                        k, _, v = line.partition(":")
                        headers[k.strip().lower()] = v.strip()
        except OSError:
            pass
        try:
            return int(code or 0), headers, body
        except ValueError:
            return 0, headers, body
    finally:
        try:
            os.unlink(header_path)
        except OSError:
            pass


def sha256_bytes(data):
    return hashlib.sha256(data).hexdigest()


def push_files():
    """FILES push payload parsed via ast (push_repo executes on import)."""
    import ast
    with open(os.path.join(ROOT, "push_repo.py"), encoding="utf-8") as f:
        tree = ast.parse(f.read())
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(
                isinstance(t, ast.Name) and t.id == "FILES" for t in node.targets) \
                and isinstance(node.value, ast.List):
            return list(dict.fromkeys(
                e.value for e in node.value.elts
                if isinstance(e, ast.Constant) and isinstance(e.value, str)))
    return []


def manifest_digest(manifest, files):
    """v191 seal digest over the FILES subset; push_repo recomputes
    the identical formula from its staged bytes before uploading."""
    h = hashlib.sha256()
    for rel in files:
        h.update(f"{rel} {manifest.get(rel, 'MISSING')}\n".encode())
    return h.hexdigest()


def site_snapshot(include_feed=False, site_only=False):
    """ROOT-relative relpath -> sha256 for everything that would
    upload/push. feed.json excluded pre-refresh (we refresh it
    mid-sequence), included in the v191 staging manifest."""
    snap = {}
    site_dir = os.path.join(ROOT, "site")
    for dirpath, dirnames, filenames in os.walk(site_dir):
        dirnames[:] = [d for d in dirnames if d not in (".wrangler", "__pycache__", "node_modules")]
        for name in filenames:
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, site_dir)
            if rel == "feed.json" and not include_feed:
                continue
            with open(full, "rb") as f:
                snap["site/" + rel] = sha256_bytes(f.read())
    # v186 snapshot covers push payload too, not only site/ (v189:
    # snapshot = FILES push payload ∪ site upload set − feed.json.
    # The old scripts/tests walk included .cf-quota-state.json
    # (hourly quota monitor writes it -> false STALE BASELINE,
    # possibly after readback = deployed-not-pushed) and missed
    # 132/174 FILES. v191 keys are ROOT-relative throughout so the
    # snapshot IS the staging manifest.
    if site_only:
        return snap
    for rel in push_files():
        full = os.path.join(ROOT, rel)
        if os.path.isfile(full):
            with open(full, "rb") as f:
                snap[rel] = sha256_bytes(f.read())
        else:
            snap[rel] = "MISSING"
    return snap


def check_snapshot(before, stage):
    """v183 stale-baseline guard: if another agent edits site/ while
    guards/deploy run (the flock only serializes deploys, not
    edits), deploying the half-edited tree / pushing a different
    tree than was deployed is exactly the v142 divergence class."""
    after = site_snapshot()
    if after != before:
        changed = sorted(k for k in set(before) | set(after)
                         if before.get(k) != after.get(k))
        sys.exit(f"STALE BASELINE: site/ changed during {stage}: "
                 f"{changed[:10]}; re-run deploy from a clean snapshot")


# v183 upload scan: names only, contents are NEVER read. Anything
# secret-shaped or junk-shaped inside site/ would be published by
# `pages deploy .` — fail closed and let a human remove it.
SECRET_NAME = re.compile(
    r"(^\.env($|\.)|^\.dev\.vars($|\.)|^\.git$|\.p8$|^\.npmrc$|\.pem$|\.key$|\.p12$|\.keystore$|id_rsa|id_ed25519|"
    r"secret|credential|\.pass$|refresh-token|access-token|api[-_]?key)", re.I)
JUNK_NAME = re.compile(
    r"(^\.DS_Store$|~$|\.swp$|\.swo$|\.tmp($|-)|feed\.json\.tmp-|\.bak$|\.orig$|^__pycache__$|"
    r"^\.wrangler$|^node_modules$|\.pyc$)", re.I)


def scan_site(site_dir=None):
    bad = []
    site_dir = site_dir or os.path.join(ROOT, "site")
    for dirpath, dirnames, filenames in os.walk(site_dir):
        # .wrangler is wrangler's own state dir (created by deploying
        # from site/, ignored by pages upload) — exempt, don't descend
        dirnames[:] = [d for d in dirnames if d != ".wrangler"]
        for name in list(dirnames) + filenames:
            rel = os.path.relpath(os.path.join(dirpath, name), site_dir)
            if SECRET_NAME.search(name):
                bad.append(f"secret-shaped name: site/{rel}")
            elif JUNK_NAME.search(name):
                bad.append(f"junk file: site/{rel}")
    if bad:
        sys.exit("SITE SCAN FAILED (names only, contents not read):\n  " +
                 "\n  ".join(sorted(bad)))


def stage_payload(manifest):
    """v191 staging seal (TOCTOU): the flock serializes deploys, not
    edits — wrangler/readback/push used to re-read the LIVE tree for
    up to 900s after the snapshot check, so a concurrent edit could
    publish an unguarded mixed tree and only be detected after the
    fact. Now the guarded bytes are copied once into a private
    staging dir (whitelist manifest only, O_NOFOLLOW, regular files
    only, sha256-verified while copying, abort BEFORE publish on
    any mismatch) and wrangler/readback/push read ONLY staging.
    Source edits after sealing are next-batch drift, not divergence."""
    staging = tempfile.mkdtemp(prefix=".deploy-staging-", dir=ROOT)
    os.chmod(staging, 0o700)
    try:
        for rel, want in sorted(manifest.items()):
            if want == "MISSING":
                sys.exit(f"STAGING SEAL FAILED: manifest file missing {rel}")
            src = os.path.join(ROOT, rel)
            dst = os.path.join(staging, rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            fd = os.open(src, os.O_RDONLY | os.O_NOFOLLOW)
            try:
                if not stat.S_ISREG(os.fstat(fd).st_mode):
                    sys.exit(f"STAGING SEAL FAILED: not a regular file {rel}")
                h = hashlib.sha256()
                with os.fdopen(fd, "rb") as fin, open(dst, "wb") as fout:
                    fd = None
                    while True:
                        chunk = fin.read(1 << 20)
                        if not chunk:
                            break
                        h.update(chunk)
                        fout.write(chunk)
            finally:
                if fd is not None:
                    os.close(fd)
            if h.hexdigest() != want:
                sys.exit(f"STAGING SEAL FAILED: {rel} changed while sealing; "
                         "re-run deploy from a clean snapshot")
        # staging/site file set must equal the manifest site subset
        staged_site = set()
        for dirpath, dirnames, filenames in os.walk(os.path.join(staging, "site")):
            dirnames[:] = [d for d in dirnames if d != ".wrangler"]
            for name in filenames:
                staged_site.add("site/" + os.path.relpath(
                    os.path.join(dirpath, name), os.path.join(staging, "site")))
        want_site = {k for k in manifest if k.startswith("site/")}
        if staged_site != want_site:
            sys.exit(f"STAGING SEAL FAILED: site set drift "
                     f"extra={sorted(staged_site - want_site)[:5]} "
                     f"missing={sorted(want_site - staged_site)[:5]}")
        print(f"staging sealed: {len(manifest)} files, "
              f"manifest sha256 {manifest_digest(manifest, push_files())[:12]}",
              flush=True)
        return staging
    except BaseException:
        shutil.rmtree(staging, ignore_errors=True)
        raise


def clean_stale_staging():
    """v191: a crashed deploy's staging dir must not accumulate;
    only the lock holder cleans, never symlinks."""
    for name in os.listdir(ROOT):
        if name.startswith(".deploy-staging-"):
            path = os.path.join(ROOT, name)
            if os.path.isdir(path) and not os.path.islink(path):
                shutil.rmtree(path, ignore_errors=True)


def refresh_feed():
    """v183: download to a temp file, validate, atomically replace —
    and only if newer than the local copy. The old `curl -o
    site/feed.json` truncated the fallback pool on any network
    error and could roll it back to an older remote snapshot."""
    local_path = os.path.join(ROOT, "site/feed.json")

    def pool_info(path):
        try:
            with open(path, encoding="utf-8") as f:
                d = json.load(f)
            gen = datetime.fromisoformat(str(d["generated_at"]).replace("Z", "+00:00"))
            if gen.tzinfo is None:
                gen = gen.replace(tzinfo=timezone.utc)
            items = d.get("items")
            if not isinstance(items, list) or len(items) < 50:
                return None
            return gen, len(items)
        except Exception:  # noqa: BLE001 - any unreadable pool is just invalid
            return None

    local = pool_info(local_path)
    fd, tmp = tempfile.mkstemp(prefix=".feed-", suffix=".tmp",
                               dir=os.path.join(ROOT, "site"))
    os.close(fd)
    try:
        proc = subprocess.run(
            ["curl", "-sf", "-m", "8", "-o", tmp,
             "https://raw.githubusercontent.com/songoao25/gitgit/main/site/feed.json"],
            check=False, timeout=12)
        remote = pool_info(tmp) if proc.returncode == 0 else None
        if remote is None:
            print("WARNING feed refresh failed/invalid; keeping local fallback"
                  + ("" if local else " (local fallback ALSO invalid)"), flush=True)
        else:
            age_h = (datetime.now(timezone.utc) - remote[0]).total_seconds() / 3600
            if age_h < -0.1 or age_h > 24:
                print(f"WARNING remote feed age {age_h:.1f}h implausible; keeping local", flush=True)
            elif local and remote[0] <= local[0]:
                print(f"feed fallback already current ({local[0].isoformat()}); not rolling back")
            else:
                os.replace(tmp, local_path)  # atomic, same filesystem
                tmp = None
                print(f"feed fallback refreshed: {remote[1]} items, generated {remote[0].isoformat()}")
    finally:
        if tmp and os.path.exists(tmp):
            os.unlink(tmp)
    # v189 preflight same bar as readback: a known-bad fallback used
    # to deploy first, fail readback, and never push (divergence).
    final = pool_info(local_path)
    if not final:
        sys.exit("FEED PREFLIGHT FAILED: local fallback pool invalid; "
                 "refusing to deploy a known-bad pool")
    age_h = (datetime.now(timezone.utc) - final[0]).total_seconds() / 3600
    if age_h < -0.1 or age_h > 24:
        sys.exit(f"FEED PREFLIGHT FAILED: fallback pool age {age_h:.1f}h; "
                 "fix the pool before deploying")


def acquire_lock():
    """v183 lock with heartbeat + timeout instead of silent forever."""
    lock_f = open(LOCK, "a+")
    start = time.time()
    last_beat = 0
    while True:
        try:
            fcntl.flock(lock_f, fcntl.LOCK_EX | fcntl.LOCK_NB)
            break
        except BlockingIOError:
            now = time.time()
            if now - start > LOCK_TIMEOUT_S:
                sys.exit(f"deploy lock held >{LOCK_TIMEOUT_S // 60}min; "
                         "check for a hung deploy before retrying")
            if now - last_beat >= 30:
                holder = ""
                try:
                    lock_f.seek(0)
                    holder = lock_f.read().strip()
                except OSError:
                    pass
                print(f"waiting for deploy lock ({int(now - start)}s, holder: {holder or 'unknown'})...",
                      flush=True)
                last_beat = now
            time.sleep(2)
    lock_f.seek(0)
    lock_f.truncate()
    lock_f.write(f"pid={os.getpid()} at={time.strftime('%Y-%m-%dT%H:%M:%S%z')}\n")
    lock_f.flush()
    print("lock held; whole sequence is serial from here", flush=True)
    return lock_f


def main():
    signal.signal(signal.SIGINT, _forward_signal)  # v203
    signal.signal(signal.SIGTERM, _forward_signal)
    signal.signal(signal.SIGHUP, _forward_signal)  # v204 terminal close too
    args = parse_args(sys.argv[1:])
    _lock_f = acquire_lock()  # held until process exit
    check_leftover_state()  # v193 deployed-not-pushed must surface
    clean_stale_staging()  # v191 crashed-deploy leftovers, lock holder only

    # v179: quota-stop must gate the DEPLOY, not just the push after
    # it — the old order deployed to Pages first, then push refused,
    # leaving deployed-but-unpushed divergence under a stop marker.
    if os.path.exists(os.path.join(ROOT, "scripts", ".quota-stop")) and \
            "--force-after-quota-review" not in args:
        sys.exit("QUOTA STOP: scripts/.quota-stop exists; deploy refused")
    # v200 quota unknown fails CLOSED at the execution layer:
    # unknown marker, missing/corrupt/stale (>2h) state, or unknown
    # non-empty all refuse deploy. Escape is explicit and audited:
    # run the monitor, or --force-after-quota-review after 维护者 review.
    if "--force-after-quota-review" not in args:
        def _quota_state():
            """(ok, reason): fresh state, no unknown, no markers."""
            if os.path.exists(os.path.join(ROOT, "scripts", ".quota-stop")):
                return False, "quota-stop marker"
            if os.path.exists(os.path.join(ROOT, "scripts", ".quota-unknown")):
                return False, "quota-unknown marker"
            try:
                with open(os.path.join(ROOT, "scripts",
                                       ".cf-quota-state.json"),
                          encoding="utf-8") as f:
                    qs = json.load(f)
                age_h = (datetime.now(timezone.utc) - datetime.strptime(
                    qs["at_utc"], "%Y-%m-%dT%H:%M:%SZ").replace(
                        tzinfo=timezone.utc)).total_seconds() / 3600
            except Exception as e:  # noqa: BLE001
                return False, f"state unreadable ({e})"
            if qs.get("unknown"):
                return False, f"state unknown={qs.get('unknown')}"
            if age_h > 2:
                return False, f"state stale age {age_h:.1f}h"
            return True, f"fresh age {age_h:.1f}h"
        _ok, _why = _quota_state()
        if not _ok and "marker" not in _why and "unknown=" not in _why:
            # v218: stale/missing/corrupt state is not a human-review
            # event — deploy runs the monitor itself once, then
            # re-checks. Stop/unknown markers still refuse outright
            # (auto-running must never bypass 维护者 review), and a
            # monitor exit 3 (rapid burn / >=90% / unknown) refuses.
            print(f"quota state {_why}; running cf-quota-monitor.py",
                  flush=True)
            _mon = subprocess.run(
                [sys.executable,
                 os.path.join(ROOT, "scripts", "cf-quota-monitor.py")],
                cwd=ROOT)
            if _mon.returncode == 3:
                sys.exit("QUOTA MONITOR exit 3 (rapid burn / >=90% / "
                         "unknown); deploy refused pending review")
            if _mon.returncode == 2:
                print("quota monitor: >=10% tier warning (continuing)",
                      flush=True)
            _ok, _why = _quota_state()
        if not _ok:
            sys.exit(f"QUOTA {_why}; deploy refused "
                     "(--force-after-quota-review after review)")

    index = open(os.path.join(ROOT, "site/index.html"), encoding="utf-8").read()
    m = re.search(r"styles\.css\?v=(\d+)", index)
    assert m, "no styles version in index.html"
    ver = m.group(1)
    css = open(os.path.join(ROOT, "site/styles.css"), encoding="utf-8").read()
    assert f"v{ver}" in css, f"styles.css lacks v{ver} marker; bump version+marker together"
    print(f"deploying v{ver}", flush=True)
    write_state("guards", ver)

    # v183 anti-downgrade: a stale local checkout must not roll the
    # live site back. Live version > local = sync first.
    try:
        s_live, live_html = fetch(SITE + "/")
        lm = re.search(r"styles\.css\?v=(\d+)", live_html) if s_live == 200 else None
        if lm and int(lm.group(1)) > int(ver) and "--allow-downgrade" not in args:
            sys.exit(f"DOWNGRADE REFUSED: live is v{lm.group(1)}, local is v{ver}; "
                     "sync local baseline first (or --allow-downgrade)")
        if lm:
            print(f"live baseline v{lm.group(1)} -> deploying v{ver}")
            # v190 equal-version immutable guard: same ?v= with changed
            # app/css/qr would fork old (immutable-cached) vs new users
            # for a year; readback no-cache cannot see it. Refuse.
            if int(lm.group(1)) == int(ver) and "--allow-downgrade" not in args:
                for rel in ("styles.css", "app.js", "qr.js"):
                    st, _h, body = fetch_full(f"{SITE}/{rel}?v={ver}")
                    local = open(os.path.join(ROOT, "site", rel), "rb").read()
                    if st == 200 and sha256_bytes(body) != sha256_bytes(local):
                        sys.exit(f"EQUAL-VERSION ASSET DRIFT: live {rel}?v={ver} "
                                 "differs from local; bump version first")
        elif "--allow-downgrade" not in args:
            sys.exit("LIVE BASELINE UNVERIFIED (no version in live HTML); "
                     "refusing deploy (--allow-downgrade to override)")
    except SystemExit:
        raise
    except Exception as e:  # noqa: BLE001
        # v185 fail-closed: anti-downgrade must not evaporate exactly
        # when the network/live site is unhealthy.
        if "--allow-downgrade" not in args:
            sys.exit(f"LIVE BASELINE UNVERIFIED ({e}); refusing deploy "
                     "(--allow-downgrade to override)")
        print("WARNING live baseline check failed:", e)

    scan_site()
    # 2026-12-25 维护者令: deploy <60s. Gate = critical guards only
    # (~23 checks, <1s). Screenshot gate (900s), feed/server behaviour
    # and release-evidence moved OUT of deploy: CI runs behaviour on
    # push; shot-rotate is a manual/acceptance tool, not a deploy tax.
    site_only = "--no-push" in args
    snapshot = site_snapshot(site_only=site_only)
    run(["node", "--experimental-vm-modules", "--no-warnings", "tests/guards.mjs"], timeout=60, label="guards (critical only)")
    check_snapshot(snapshot, "guards") if not site_only else None
    if "--check-only" in args:
        # Issue #30: check before deploy. Full behaviour + browser
        # regression suite, then stop. Nothing is published, pushed
        # or refreshed; the candidate that passes here is the exact
        # tree a later deploy seals (snapshot hash printed for the
        # approval record).
        run(["node", "tests/static-sentinels.mjs"], timeout=60,
            label="static sentinels")
        run(["node", "tests/server-behavior.mjs"], timeout=300,
            label="server behaviour")
        run(["node", "tests/feed-logic.mjs"], timeout=120,
            label="feed logic")
        digest = hashlib.sha256(json.dumps(
            snapshot, sort_keys=True).encode()).hexdigest()
        print(f"CHECK-ONLY PASS v{ver} snapshot sha256={digest}")
        print("nothing deployed or pushed; approve this snapshot, "
              "then deploy with --approved-sha=<digest above>")
        return
    # Issue #30 review: production deploy must present the approved
    # candidate digest from a prior --check-only run. Unapproved or
    # changed candidates are refused before wrangler ever runs.
    digest = hashlib.sha256(json.dumps(
        snapshot, sort_keys=True).encode()).hexdigest()
    approved = next((a.split("=",1)[1] for a in args
                     if a.startswith("--approved-sha=")), None)
    if approved != digest:
        sys.exit(f"UNAPPROVED CANDIDATE: deploy requires "
                 f"--approved-sha={digest} from a --check-only run "
                 f"(got {approved or 'none'}); wrangler not run")
    refresh_feed()
    scan_site()
    # v191 staging seal: manifest = guarded snapshot + refreshed
    # feed.json + the wrangler runner itself (hash-sealed, copied to
    # staging, never pushed). Everything after this reads staging.
    manifest = site_snapshot(include_feed=True, site_only=site_only)
    # v223 seal TOCTOU: sealed tree must equal guarded snapshot
    # plus refreshed feed only; anything else never passed guards.
    _expected = dict(snapshot)
    if "site/feed.json" in manifest:
        _expected["site/feed.json"] = manifest["site/feed.json"]
    if manifest != _expected:
        raise SystemExit("STALE: site changed between guards and seal")
    with open(os.path.join(ROOT, "wrangler_run.py"), "rb") as f:
        manifest["wrangler_run.py"] = sha256_bytes(f.read())
    staging = stage_payload(manifest)
    try:
        return _deploy_staged(args, ver, staging, manifest)
    finally:
        # v204 never delete staging under a still-live child group
        if _current_child is None or _current_child.poll() is not None:
            shutil.rmtree(staging, ignore_errors=True)


def _deploy_staged(args, ver, staging, manifest):
    # v191 pre-publish re-checks against the SEALED bytes: version
    # still the one anti-downgrade approved, quota-stop not raised
    # while guards ran, staging site passes the name scan.
    index = open(os.path.join(staging, "site/index.html"), encoding="utf-8").read()
    m = re.search(r"styles\.css\?v=(\d+)", index)
    if not m or m.group(1) != ver:
        sys.exit("STAGING SEAL FAILED: sealed version != approved version")
    if (os.path.exists(os.path.join(ROOT, "scripts", ".quota-stop")) or
            os.path.exists(os.path.join(ROOT, "scripts", ".quota-unknown"))) and \
            "--force-after-quota-review" not in args:
        sys.exit("QUOTA STOP/UNKNOWN raised during guards; deploy refused pre-publish")
    scan_site(os.path.join(staging, "site"))
    # deploy from inside the sealed assembled dir, explicit branch
    write_state("publishing", ver)
    run([sys.executable, os.path.join(staging, "wrangler_run.py"),
         "pages", "deploy", ".", "--project-name", "gitgit", "--branch", "main"],
        cwd=os.path.join(staging, "site"), timeout=120, label="wrangler")
    write_state("deployed", ver)
    write_state("readback", ver)  # v204 phase actually written

    # readback vs SEALED bytes: index version AND content markers
    def local_sha(rel):
        with open(os.path.join(staging, rel), "rb") as f:
            return sha256_bytes(f.read())

    # v363 propagation gate BEFORE the first readback of the new ?v= URL.
    # "Deployment complete!" from wrangler does not mean every edge has
    # the new asset yet. Fetching the fresh ?v= URL in that window returns
    # the PREVIOUS bytes and, with _headers' 1y immutable Cache-Control,
    # pins them under the new query key for a year: v361 and v362 were
    # both poisoned this way and readback then never saw the new CSS.
    # Probe only through a cache-busting query (unique probe value) until
    # the origin serves exactly the sealed styles.css; only then touch
    # the versioned URL. No new key is requested before the origin is ready.
    gate_deadline = time.time() + 120
    gate_ok = False
    gate_try = 0
    while time.time() < gate_deadline:
        gate_try += 1
        try:
            _gst, _gh, _gb = fetch_full(
                f"{SITE}/styles.css?v={ver}&probe={int(time.time() * 1000)}")
            if _gst == 200 and sha256_bytes(_gb) == local_sha("site/styles.css"):
                gate_ok = True
                print(f"propagation gate OK after {gate_try} probe(s): "
                      f"origin serves sealed styles.css?v={ver}", flush=True)
                break
        except Exception:  # noqa: BLE001 - retry until the deadline
            pass
        time.sleep(2)
    if not gate_ok:
        sys.exit("PROPAGATION GATE FAILED: sealed styles.css not visible at "
                 "the origin after 120s; refusing to read back (a premature "
                 "?v= fetch would poison the immutable cache key)")

    # _headers /* block: subset that must actually be served
    expected_headers = {}
    try:
        in_root = False
        for line in open(os.path.join(staging, "site/_headers"), encoding="utf-8"):
            if line.strip() == "/*":
                in_root = True
                continue
            if in_root:
                if line and not line[0].isspace():
                    break
                if ":" in line:
                    k, _, v = line.strip().partition(":")
                    expected_headers[k.strip().lower()] = v.strip()
    except OSError:
        pass

    last_problem = "no attempt"
    for attempt in range(4):
        try:
            # parallel readback (2026-12-25: sequential curl x15 ate
            # the 60s budget; all checks kept, fetched concurrently)
            from concurrent.futures import ThreadPoolExecutor
            _jobs = {
                "index": (SITE + "/", None),
                "css": (f"{SITE}/styles.css?v={ver}", None),
                "js": (f"{SITE}/app.js?v={ver}", None),
                "sw": (SITE + "/sw.js", None),
                "auth": (SITE + "/api/auth/me",
                         ["Sec-Fetch-Site: same-origin", f"Origin: {SITE}"]),
                "qr": (f"{SITE}/qr.js?v={ver}", None),
                "feed": (SITE + "/feed.json", None),
                "manifest": (f"{SITE}/manifest.webmanifest?v={ver}", None),
            }
            for _rel in ("icon-180.png", "icon-192.png", "icon-512.png",
                         "icon-maskable-512.png", "favicon.svg", "favicon.ico"):
                _jobs[_rel] = (f"{SITE}/{_rel}?v={ver}", None)
            for _rel in ("apple-touch-icon.png",
                         "apple-touch-icon-precomposed.png"):
                _jobs[_rel] = (f"{SITE}/{_rel}", None)
            with ThreadPoolExecutor(max_workers=4) as _ex:  # proxy chokes at 16
                _res = dict(zip(_jobs, _ex.map(
                    lambda j: fetch_full(j[0], j[1]), _jobs.values())))
            s, hdrs, html_b = _res["index"]
            html = html_b.decode("utf-8", "replace")
            s2, _h, css_b = _res["css"]
            s4, _h, js_b = _res["js"]
            s5, _h, _sw_b = _res["sw"]
            live_sw = _sw_b.decode("utf-8", "replace")
            s3, _h, _auth_b = _res["auth"]
            auth = _auth_b.decode("utf-8", "replace")
            s6, _h, qr_b = _res["qr"]
            s7, _h, feed_b = _res["feed"]
            feed_age_h = None
            feed_ok = False
            if s7 == 200:
                try:
                    d = json.loads(feed_b.decode("utf-8", "replace"))
                    gen = datetime.fromisoformat(str(d["generated_at"]).replace("Z", "+00:00"))
                    if gen.tzinfo is None:
                        gen = gen.replace(tzinfo=timezone.utc)
                    feed_age_h = (datetime.now(timezone.utc) - gen).total_seconds() / 3600
                    feed_ok = isinstance(d.get("items"), list) and len(d["items"]) >= 50 \
                        and -0.1 <= feed_age_h <= 24
                except Exception:  # noqa: BLE001
                    feed_ok = False
            headers_ok = all(hdrs.get(k, "").lower() == v.lower()
                             for k, v in expected_headers.items()
                             if k != "content-security-policy")
            csp_ok = ("content-security-policy" not in expected_headers
                      or "content-security-policy" in hdrs)
            problems = []
            if not (s == s2 == s4 == s5 == s3 == s6 == 200):
                problems.append(f"status index={s} css={s2} js={s4} sw={s5} auth={s3} qr={s6}")
            if f"?v={ver}" not in html:
                problems.append("index version ref")
            # Cloudflare injects its challenge-platform script into
            # served HTML; strip exactly that injection before hashing
            # (everything else must match local byte-for-byte).
            html_norm = re.sub(
                r"<script>\(function\(\)\{function c\(\)\{.*?"
                r"cdn-cgi/challenge-platform.*?</script>",
                "", html, flags=re.S)
            if sha256_bytes(html_norm.encode()) != local_sha("site/index.html"):
                problems.append("index sha256")
            if sha256_bytes(css_b) != local_sha("site/styles.css"):
                problems.append("styles sha256")
            if sha256_bytes(js_b) != local_sha("site/app.js"):
                problems.append("app sha256")
            if sha256_bytes(qr_b) != local_sha("site/qr.js"):
                problems.append("qr sha256")
            if f"gitgit-shell-v{ver}" not in live_sw:
                problems.append("sw shell version")
            # v191 sealed feed/sw bytes must be what was published
            if sha256_bytes(live_sw.encode()) != local_sha("site/sw.js"):
                problems.append("sw sha256")
            if s7 == 200 and sha256_bytes(feed_b) != local_sha("site/feed.json"):
                problems.append("feed sha256")
            # v241 icon readback: versioned URLs must serve the new
            # blue-purple git bytes, manifest must point at them —
            # an unversioned icon let iOS keep the old fork icon.
            for rel in ("icon-180.png", "icon-192.png", "icon-512.png",
                        "icon-maskable-512.png", "favicon.svg", "favicon.ico"):
                si, _hi, ib = _res[rel]
                if si != 200 or sha256_bytes(ib) != local_sha(f"site/{rel}"):
                    problems.append(f"icon {rel} sha256")
            # v266: iOS default-probe paths must serve the git bytes
            # unversioned — missing them = letter-G fallback tile.
            for rel in ("apple-touch-icon.png",
                        "apple-touch-icon-precomposed.png"):
                si, _hi, ib = _res[rel]
                if si != 200 or sha256_bytes(ib) != local_sha(f"site/{rel}"):
                    problems.append(f"icon {rel} sha256")
            sm, _hm, mb = _res["manifest"]
            if sm != 200 or sha256_bytes(mb) != local_sha("site/manifest.webmanifest"):
                problems.append("manifest sha256")
            if '"configured":true' not in auth.replace(" ", ""):
                problems.append("auth configured")
            if not headers_ok or not csp_ok:
                problems.append(f"_headers served (got {sorted(hdrs)[:8]})")
            if not feed_ok:
                problems.append(f"feed.json valid/age (age_h={feed_age_h})")
            if not problems:
                print(f"readback OK: index v{ver} sha256, styles+app+qr sha256 match local, "
                      f"sw shell v{ver}, auth configured, _headers served, "
                      f"feed age {feed_age_h:.1f}h")
                if feed_age_h is not None and feed_age_h > 3:
                    print(f"WARNING feed pool age {feed_age_h:.1f}h (>3h): check feed workflow/patrol")
                break
            last_problem = ", ".join(problems)
            print(f"readback attempt {attempt + 1}: {last_problem}")
        except Exception as e:  # noqa: BLE001 - retry propagation
            last_problem = str(e)
            print("readback retry:", e)
        time.sleep(2)
    else:
        sys.exit(f"READBACK FAILED: {last_problem}")

    # v191 post-seal source drift is next-batch work, NOT a hard
    # abort after publish (the old check_snapshot here created
    # deployed-not-pushed divergence). Sealed bytes already shipped.
    try:
        now_snap = site_snapshot(site_only=("--no-push" in args))
        drift = sorted(k for k in set(now_snap) | set(manifest)
                       if k not in ("site/feed.json", "wrangler_run.py")
                       and now_snap.get(k) != manifest.get(k))
        if drift:
            print(f"WARNING source drifted after sealing (next batch): {drift[:10]}")
    except Exception as e:  # noqa: BLE001
        print("WARNING drift check failed:", e)
    if "--no-push" not in args:
        # v191 push the SEALED tree: staged push_repo.py with ROOT=
        # staging; real ROOT only for the quota-stop marker, manifest
        # digest verified by push_repo before any upload.
        env = dict(os.environ, GITGIT_DEPLOY_LOCK_HELD="1",
                   GITGIT_REPO_ROOT=ROOT,
                   GITGIT_MANIFEST_SHA256=manifest_digest(manifest, push_files()))
        # v183: quota-review force must reach the push too, else the
        # deploy succeeds and the push then refuses (divergence).
        push_cmd = [sys.executable, os.path.join(staging, "push_repo.py")]
        if "--force-after-quota-review" in args:
            push_cmd.append("--force-after-quota-review")
        write_state("pushing", ver)
        run(push_cmd, cwd=staging, env=env, timeout=1200, label="push")
        try:
            os.unlink(STATE)
        except FileNotFoundError:
            pass
    else:
        # v204 --no-push keeps the deployed-not-pushed record
        write_state("deployed", ver)
        print("WARNING --no-push: state kept as deployed-not-pushed")
    print(f"v{ver} deployed serially, lock released on exit")


if __name__ == "__main__":
    main()

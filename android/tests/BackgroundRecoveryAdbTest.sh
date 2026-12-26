#!/usr/bin/env bash
# Fail-closed, isolated Android shell acceptance harness.
#
# WHY THIS IS STRICT
#   The old script defaulted to whatever adb device was attached, ran
#   wake/force-stop/am start against the production package and opened the
#   production URL. This version refuses to issue ANY mutating device command
#   until it has verified, using read-only queries only:
#     - an explicit emulator serial and an explicit disposable AVD name
#       (gitgit_*; generic/user AVDs and physical devices are rejected),
#     - the candidate test APK's SHA-256, debug certificate and applicationId
#       (win.songsong.gitgit.test) against the APK ACTUALLY installed on the
#       device,
#     - a running isolated fixture server + allow-list proxy and valid fixture
#       origin configuration (production hosts are never accepted).
#   Any missing/mismatched prerequisite exits before the first wakeup,
#   dismiss-keyguard, force-stop, am start, input, settings or reverse command.
#
# WHAT IT TESTS (on a disposable AVD, API 35, sandbox evidence only)
#   - controlled fixture cards + real scroll position, HOME/return, screen
#     off/on, root BACK (moveTaskToBack), card/scroll retention,
#   - SPA back, rapid double Back, timeout + late callback + queued Back
#     after GO_BACK commit, navigation during back, OAuth cancel (warm/cold),
#     503 overlay + Retry, renderer crash recovery, process death,
#   - network isolation: direct fetch/XHR/img/script to production/canary,
#     subresource redirect, main-frame redirect, fixture redirect, service
#     worker fetch; production hosts must be blocked while fixture requests
#     work, verified via app logcat + fixture events + proxy allow-list log,
#   - JavascriptInterface origin checks on OAuth/external fixture pages.
#
# USAGE
#   source /Users/songsong/code/android-env/env.sh   # provides ANDROID_HOME/JDK/adb
#   node android/tests/fixture-server.mjs &          # optional; harness can start it
#   bash android/tests/BackgroundRecoveryAdbTest.sh \
#       --serial emulator-5556 --avd gitgit_test_api35 \
#       --candidate-apk android/gitgit-1.0.64-test.apk \
#       --source-sha "$(git rev-parse HEAD)"
#   --preflight-only   run all read-only safety checks and exit (no mutations)
#   --setup-check-only run preflight + proxy/device isolation probes, restore
#                      owned resources and exit (no APK launch/UI mutation)
#   --fixture-only     explicit NON-SECURITY run for local fixture UI evidence
#                      only; never claims OS-level network default-deny
#                      (DNS/IPv4/IPv6/HTTPS/UDP) or a security-isolation pass.
#                      Still uses only local canary/fixture targets.
#   --affected-only    run only the new isolation/bridge/Back sections 11-15
#
# ISOLATION / CLEANUP CONTRACT
#   - The device direct-canary probe is classified as reachable, blocked
#     (explicit denial evidence only), or probe-failed (empty/aborted/nc error).
#     Probe failure is never treated as a confirmed deny.
#   - Only an actually started test APK is considered owned by this run; the
#     EXIT/interrupt cleanup force-stops that owned test package and confirms
#     it is gone BEFORE restoring the previous proxy or removing owned
#     forward/reverse resources. If it cannot be confirmed stopped, cleanup
#     stays BLOCKED, leaves the proxy/resources in place, and exits non-zero.
#     A pre-existing/unowned app is never force-stopped.
#   - Even a confirmed local IPv4 canary deny is not complete security
#     acceptance: full acceptance needs an authorized controllable network
#     layer validating DNS/IPv4/IPv6/HTTPS/UDP default-deny with fixture-only
#     allow-list. The harness never prints an unqualified security pass.
#
# ENVIRONMENT / FLAGS (all optional except serial/avd/candidate/source-sha):
#   --serial / GITGIT_TEST_SERIAL     explicit emulator serial (required)
#   --avd / GITGIT_TEST_AVD          disposable AVD name, must match ^gitgit_ (required)
#   --candidate-apk / GITGIT_CANDIDATE_APK  locally built test APK (required)
#   --source-sha / GITGIT_SOURCE_SHA   expected source commit embedded in APK (required)
#   FIXTURE_HOST=10.0.2.2, FIXTURE_APP_PORT=8799, FIXTURE_OAUTH_PORT=8800,
#   FIXTURE_EXTERNAL_PORT=8801, FIXTURE_PROXY_PORT=8899, FIXTURE_CANARY_PORT=8898
#   GITGIT_FIXTURE_AUTOSTART=1 (start fixture-server.mjs if health check fails)
#   GITGIT_FIXTURE_ADMIN_TOKEN  harness/fixture control token (generated if unset)
#   GITGIT_ALLOW_DIRTY_SOURCE=1  dev-only: accept a dirty-source test candidate
#   PACKAGE / COMPONENT are fixed to the test package and cannot be overridden
#   to the production package.
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
source "$SCRIPT_DIR/isolation_verdict.sh"
ADB="${ADB:-adb}"
NODE="${NODE:-node}"
TEST_PACKAGE="win.songsong.gitgit.test"
COMPONENT="$TEST_PACKAGE/win.songsong.gitgit.MainActivity"
RELEASE_CERT_SHA256="c378d4da969e2f0c131eab8977b60888b95502dc3a36a3dc5159aff5b36fd48d"

SERIAL="${GITGIT_TEST_SERIAL:-}"
AVD="${GITGIT_TEST_AVD:-}"
CANDIDATE="${GITGIT_CANDIDATE_APK:-}"
SOURCE_SHA="${GITGIT_SOURCE_SHA:-}"
ALLOW_DIRTY_SOURCE="${GITGIT_ALLOW_DIRTY_SOURCE:-0}"
PREFLIGHT_ONLY=0
SETUP_CHECK_ONLY=0
FIXTURE_ONLY=0
AFFECTED_ONLY=0

usage() {
  sed -n '2,/^set -uo pipefail/{/^set -uo pipefail/d;p;}' "$0" | sed 's/^# \{0,1\}//'
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --serial) shift; [ "$#" -gt 0 ] || { echo "--serial needs a value" >&2; exit 2; }; SERIAL="$1" ;;
    --avd) shift; [ "$#" -gt 0 ] || { echo "--avd needs a value" >&2; exit 2; }; AVD="$1" ;;
    --candidate-apk) shift; [ "$#" -gt 0 ] || { echo "--candidate-apk needs a value" >&2; exit 2; }; CANDIDATE="$1" ;;
    --source-sha) shift; [ "$#" -gt 0 ] || { echo "--source-sha needs a value" >&2; exit 2; }; SOURCE_SHA="$1" ;;
    --preflight-only) PREFLIGHT_ONLY=1 ;;
    --setup-check-only) SETUP_CHECK_ONLY=1 ;;
    --fixture-only) FIXTURE_ONLY=1 ;;
    --affected-only) AFFECTED_ONLY=1 ;;
    --with-screen-off|--with-process-death) ;; # always covered by the full matrix
    -h|--help) usage; exit 0 ;;
    *) echo "unknown argument: $1 (try --help)" >&2; exit 2 ;;
  esac
  shift
done

FIXTURE_HOST="${FIXTURE_HOST:-10.0.2.2}"
FIXTURE_APP_PORT="${FIXTURE_APP_PORT:-8799}"
FIXTURE_OAUTH_PORT="${FIXTURE_OAUTH_PORT:-8800}"
FIXTURE_EXTERNAL_PORT="${FIXTURE_EXTERNAL_PORT:-8801}"
FIXTURE_PROXY_PORT="${FIXTURE_PROXY_PORT:-8899}"
FIXTURE_CANARY_PORT="${FIXTURE_CANARY_PORT:-8898}"
ADMIN_TOKEN="${GITGIT_FIXTURE_ADMIN_TOKEN:-$(python3 -c 'import secrets; print(secrets.token_hex(16))')}"
APP_ORIGIN="http://$FIXTURE_HOST:$FIXTURE_APP_PORT"
OAUTH_ORIGIN="http://$FIXTURE_HOST:$FIXTURE_OAUTH_PORT"
EXTERNAL_ORIGIN="http://$FIXTURE_HOST:$FIXTURE_EXTERNAL_PORT"
CDP_PORT="${CDP_PORT:-9333}"
FIXTURE_SERVER="$SCRIPT_DIR/fixture-server.mjs"
CDP_SCRIPT="$SCRIPT_DIR/cdp.mjs"
APP_WARMUP="${APP_WARMUP:-4}"
SETTLE_SECONDS="${SETTLE_SECONDS:-2}"
TIMEOUT_SECONDS="${TIMEOUT_SECONDS:-15}"

if [ -n "${ANDROID_HOME:-}" ]; then
  BT="${BUILD_TOOLS:-$ANDROID_HOME/build-tools/36.0.0}"
  APKSIGNER="${APKSIGNER:-$BT/apksigner}"
  AAPT2="${AAPT2:-$BT/aapt2}"
else
  APKSIGNER="${APKSIGNER:-}"
  AAPT2="${AAPT2:-}"
fi

WORK="$(mktemp -d)"
STARTED_FIXTURE_PID=""
FIXTURE_SERVER_PID=""
FIXTURE_SERVER_STARTED_AT=""
PREV_HTTP_PROXY=""
PREV_PROXY_UNSET=0
PROXY_OWNED=0
APP_OWNED=0
DIRECT_PROBE_STATE="not-run"
CDP_FORWARD_CREATED=0
CDP_FORWARD_PID=""
REVERSES_CREATED=""
PREFLIGHT_FAILED=0
PASS_COUNT=0
FAIL_COUNT=0
BLOCKED_COUNT=0
EXIT_OVERRIDE=0
CLEANUP_FAILED=0

adb_cmd() {
  "$ADB" -s "$SERIAL" "$@"
}

preflight_fail() {
  echo "PREFLIGHT FAIL: $*" >&2
  PREFLIGHT_FAILED=1
}

blocked() {
  BLOCKED_COUNT=$((BLOCKED_COUNT + 1))
  printf 'BLOCKED  %s\n' "$*" >&2
}

stop_owned_test_app() {
  # Only called when APP_OWNED=1 (this run actually launched the test APK).
  # Confirm the process is gone before any proxy/resource restore.
  local attempt=0 pid out err rc probe_out probe_err probe_rc
  while [ "$attempt" -lt 5 ]; do
    adb_cmd shell am force-stop "$TEST_PACKAGE" >/dev/null 2>&1 || true
    sleep 0.3
    # First confirm the adb shell itself still responds; otherwise an empty
    # pidof output could be a dead transport, not a stopped app.
    probe_out="$WORK/cleanup-probe.out"
    probe_err="$WORK/cleanup-probe.err"
    probe_rc=0
    adb_cmd shell "echo __GITGIT_CLEANUP_PROBE__" \
      >"$probe_out" 2>"$probe_err" || probe_rc=$?
    if [ "$probe_rc" != 0 ] || [ ! -s "$probe_out" ] \
        || ! grep -q '__GITGIT_CLEANUP_PROBE__' "$probe_out" \
        || [ -s "$probe_err" ]; then
      attempt=$((attempt + 1))
      continue
    fi
    out="$WORK/cleanup-pidof.out"
    err="$WORK/cleanup-pidof.err"
    rc=0
    adb_cmd shell pidof "$TEST_PACKAGE" >"$out" 2>"$err" || rc=$?
    pid="$(tr -d '\r\n ' < "$out" 2>/dev/null || true)"
    if [ -z "$pid" ] && [ ! -s "$err" ] && { [ "$rc" = 0 ] || [ "$rc" = 1 ]; }; then
      return 0
    fi
    attempt=$((attempt + 1))
  done
  echo "CLEANUP BLOCKED: owned $TEST_PACKAGE still running after force-stop (pid='${pid:-unknown}')" >&2
  return 1
}

cleanup() {
  # Order matters: stop ONLY the test package this run owned and confirm it is
  # gone, then restore our proxy and remove resources we created. If stop
  # confirmation fails, keep the proxy/resources in place and stay BLOCKED.
  if [ "$APP_OWNED" = 1 ] && [ -n "$SERIAL" ]; then
    if ! stop_owned_test_app; then
      CLEANUP_FAILED=1
      echo "CLEANUP BLOCKED: refusing to restore proxy/resources while $TEST_PACKAGE may still be running" >&2
      if [ -n "$STARTED_FIXTURE_PID" ]; then
        kill "$STARTED_FIXTURE_PID" 2>/dev/null || true
      fi
      return 1
    fi
    echo "cleanup: owned $TEST_PACKAGE confirmed stopped before proxy/resource restore"
  fi
  # Only undo resources this run actually created/changed.
  if [ "$PROXY_OWNED" = 1 ] && [ -n "$SERIAL" ]; then
    local want got got_rc restore_ok
    restore_ok=1
    if [ "$PREV_PROXY_UNSET" = 1 ]; then
      want="null"
      if ! adb_cmd shell settings delete global http_proxy >/dev/null 2>&1; then
        adb_cmd shell settings put global http_proxy :0 >/dev/null 2>&1 || restore_ok=0
      fi
    else
      want="$PREV_HTTP_PROXY"
      adb_cmd shell settings put global http_proxy "$PREV_HTTP_PROXY" >/dev/null 2>&1 || restore_ok=0
    fi
    got_rc=0
    got="$(adb_cmd shell settings get global http_proxy 2>/dev/null | tr -d '\r\n')" || got_rc=$?
    if [ "$got_rc" != 0 ]; then
      CLEANUP_FAILED=1
      echo "CLEANUP BLOCKED: proxy restore readback failed (rc=$got_rc)" >&2
    elif [ "$restore_ok" != 1 ]; then
      CLEANUP_FAILED=1
      echo "CLEANUP BLOCKED: proxy restore command failed (readback='$got')" >&2
    elif [ "$PREV_PROXY_UNSET" = 1 ]; then
      case "$got" in ''|null|:0) : ;; *) CLEANUP_FAILED=1; echo "CLEANUP BLOCKED: previous unset proxy not restored (readback='$got')" >&2 ;; esac
    elif [ "$got" != "$want" ]; then
      CLEANUP_FAILED=1
      echo "CLEANUP BLOCKED: previous proxy '$want' not confirmed (readback='$got')" >&2
    fi
  fi
  if [ -f "$WORK/cdp-forward.owned" ] && [ -n "$SERIAL" ]; then
    if ! adb_cmd forward --remove "tcp:$CDP_PORT" >/dev/null 2>&1; then
      CLEANUP_FAILED=1
      echo "CLEANUP BLOCKED: could not remove owned CDP forward tcp:$CDP_PORT" >&2
    fi
  fi
  if [ -n "$REVERSES_CREATED" ] && [ -n "$SERIAL" ]; then
    for p in $REVERSES_CREATED; do
      if ! adb_cmd reverse --remove "tcp:$p" >/dev/null 2>&1; then
        CLEANUP_FAILED=1
        echo "CLEANUP BLOCKED: could not remove owned reverse tcp:$p" >&2
      fi
    done
  fi
  if [ -n "$STARTED_FIXTURE_PID" ]; then
    kill "$STARTED_FIXTURE_PID" 2>/dev/null || true
  fi
  rm -rf "$WORK"
  [ "$CLEANUP_FAILED" = 0 ]
}

on_exit() {
  local rc=$?
  trap - EXIT INT TERM HUP
  if ! cleanup; then
    echo "CLEANUP-RESULT: FAILED (original exit $rc); resources/proxy may remain on the device" >&2
    [ "$rc" -eq 0 ] && rc=4
  fi
  exit "$rc"
}
trap on_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

sha256_file() {
  local file="$1" out hash
  [ -f "$file" ] || return 1
  if command -v sha256sum >/dev/null 2>&1; then
    out="$(sha256sum "$file")" || return 1
  else
    out="$(shasum -a 256 "$file")" || return 1
  fi
  hash="$(printf '%s\n' "$out" | awk '{print $1}')"
  printf '%s' "$hash" | grep -qE '^[0-9a-f]{64}$' || return 1
  printf '%s\n' "$hash"
}

# verify_cert_info <apk>: requires apksigner verify exit 0 AND exactly one
# signer. Sets CERT_SHA / CERT_DN. Returns 1 on verify failure, 2 on signer
# count mismatch.
verify_cert_info() {
  local apk="$1" out lines count unique
  [ -x "$APKSIGNER" ] || return 1
  "$APKSIGNER" verify "$apk" >/dev/null 2>&1 || return 1
  out="$("$APKSIGNER" verify --print-certs "$apk" 2>&1)" || return 1
  lines="$(printf '%s\n' "$out" | sed -n 's/^.*certificate SHA-256 digest: //p' | tr 'A-F' 'a-f')"
  count="$(printf '%s\n' "$lines" | grep -c '^[0-9a-f]\{64\}$' || true)"
  unique="$(printf '%s\n' "$lines" | grep '^[0-9a-f]\{64\}$' | sort -u | grep -c . || true)"
  if [ "$count" -ne 1 ] || [ "$unique" -ne 1 ]; then
    return 2
  fi
  CERT_SHA="$(printf '%s\n' "$lines" | grep '^[0-9a-f]\{64\}$' | head -n 1)"
  CERT_DN="$(printf '%s\n' "$out" | sed -n 's/^.*certificate DN: //p' | head -n 1)"
  return 0
}

admin_curl() {
  curl -fsS --max-time 3 -H "x-harness-token: $ADMIN_TOKEN" "$@"
}

fixture_health() {
  admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__health" 2>/dev/null
}

assert_fixture_healthy() {
  local h
  h="$(fixture_health)" || return 1
  printf '%s' "$h" | grep -q '"ok":true' || return 1
  printf '%s' "$h" | grep -q '"proxy"' || return 1
  printf '%s' "$h" | grep -q "\"appPort\":$FIXTURE_APP_PORT" || return 1
  printf '%s' "$h" | grep -q "\"oauthPort\":$FIXTURE_OAUTH_PORT" || return 1
  printf '%s' "$h" | grep -q "\"externalPort\":$FIXTURE_EXTERNAL_PORT" || return 1
  printf '%s' "$h" | grep -q "\"proxyPort\":$FIXTURE_PROXY_PORT" || return 1
  printf '%s' "$h" | grep -q "\"canaryPort\":$FIXTURE_CANARY_PORT" || return 1
  printf '%s' "$h" | grep -q '"pid":[0-9]' || return 1
  return 0
}

# ============================================================================
# PREFLIGHT (read-only on device; any failure exits before mutations)
# ============================================================================
ANDROID_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$ANDROID_DIR/.." && pwd)"

# 1) Static configuration (no adb, no network).
if [ -n "${PACKAGE:-}" ] && [ "$PACKAGE" != "$TEST_PACKAGE" ]; then
  preflight_fail "PACKAGE override '$PACKAGE' is not allowed; only $TEST_PACKAGE (test build) may be driven"
fi
if [ -z "$SERIAL" ]; then
  preflight_fail "explicit emulator --serial (or GITGIT_TEST_SERIAL) is required; refusing to pick a default device"
fi
if [ -z "$AVD" ]; then
  preflight_fail "explicit disposable --avd (or GITGIT_TEST_AVD) is required"
else
  case "$AVD" in
    gitgit_*) ;;
    *) preflight_fail "AVD '$AVD' is not a disposable gitgit_* test AVD" ;;
  esac
  if ! printf '%s' "$AVD" | grep -q '^[A-Za-z0-9_.-][A-Za-z0-9_.-]*$'; then
    preflight_fail "AVD name contains unexpected characters"
  fi
fi
case "$FIXTURE_HOST" in
  10.0.2.2|localhost|127.0.0.1) ;;
  *) preflight_fail "FIXTURE_HOST='$FIXTURE_HOST' is not an isolated emulator-host fixture address" ;;
esac
for pair in "app:$FIXTURE_APP_PORT" "oauth:$FIXTURE_OAUTH_PORT" \
    "external:$FIXTURE_EXTERNAL_PORT" "proxy:$FIXTURE_PROXY_PORT" \
    "canary:$FIXTURE_CANARY_PORT"; do
  port="${pair#*:}"
  case "$port" in
    ''|*[!0-9]*) preflight_fail "invalid fixture port in $pair" ;;
    *) [ "$port" -ge 1 ] && [ "$port" -le 65535 ] || preflight_fail "fixture port out of range in $pair" ;;
  esac
done
if [ -z "$SOURCE_SHA" ]; then
  preflight_fail "explicit --source-sha (or GITGIT_SOURCE_SHA) is required"
elif ! printf '%s' "$SOURCE_SHA" | grep -qE '^[0-9a-f]{40}$'; then
  preflight_fail "source SHA must be a full 40-hex commit: '$SOURCE_SHA'"
fi
for tool in unzip python3 git curl; do
  command -v "$tool" >/dev/null 2>&1 || preflight_fail "required host tool missing: $tool"
done
if [ -z "$CANDIDATE" ]; then
  preflight_fail "explicit --candidate-apk (or GITGIT_CANDIDATE_APK) is required"
elif [ ! -f "$CANDIDATE" ]; then
  preflight_fail "candidate APK not found: $CANDIDATE"
fi
if [ -z "$APKSIGNER" ] || [ ! -x "$APKSIGNER" ]; then
  preflight_fail "apksigner unavailable (set ANDROID_HOME or APKSIGNER)"
fi
if [ -z "$AAPT2" ] || [ ! -x "$AAPT2" ]; then
  preflight_fail "aapt2 unavailable (set ANDROID_HOME or AAPT2)"
fi
if ! command -v "$ADB" >/dev/null 2>&1; then
  preflight_fail "adb not found: $ADB"
fi
if ! command -v "$NODE" >/dev/null 2>&1; then
  preflight_fail "node not found: $NODE"
fi

CANDIDATE_SHA=""
CANDIDATE_CERT=""
CANDIDATE_DN=""
CANDIDATE_VERSION=""
SOURCE_DIGEST=""
if [ "$PREFLIGHT_FAILED" = 0 ]; then
  CANDIDATE_SHA="$(sha256_file "$CANDIDATE")" || preflight_fail "could not hash candidate APK"
  if ! BADGING="$("$AAPT2" dump badging "$CANDIDATE" 2>"$WORK/aapt2.err")"; then
    preflight_fail "aapt2 dump badging failed: $(tr '\n' ' ' < "$WORK/aapt2.err" | head -c 160)"
    BADGING=""
  fi
  if [ -n "$BADGING" ]; then
    printf '%s\n' "$BADGING" | grep -q "^package: name='$TEST_PACKAGE'" \
      || preflight_fail "candidate is not the isolated test package $TEST_PACKAGE"
    printf '%s\n' "$BADGING" | grep -q '^application-debuggable' \
      || preflight_fail "candidate is not debuggable (not an internal test build)"
    CANDIDATE_VERSION="$(printf '%s\n' "$BADGING" | sed -n "s/^package:.*versionName='\([^']*\)'.*/\1/p" | head -n 1)"
    [ -n "$CANDIDATE_VERSION" ] || preflight_fail "candidate versionName is empty"
  fi
  verify_cert_info "$CANDIDATE"
  rc=$?
  if [ "$rc" = 1 ]; then
    preflight_fail "candidate failed apksigner verify: $CANDIDATE"
  elif [ "$rc" = 2 ]; then
    preflight_fail "candidate must have exactly one signer: $CANDIDATE"
  else
    CANDIDATE_CERT="$CERT_SHA"
    CANDIDATE_DN="$CERT_DN"
    [ "$CANDIDATE_CERT" != "$RELEASE_CERT_SHA256" ] \
      || preflight_fail "candidate is signed with the published release certificate"
    printf '%s' "$CANDIDATE_DN" | grep -q 'CN=Android Debug' \
      || preflight_fail "candidate signer is not the Android Debug certificate: $CANDIDATE_DN"
  fi

  # Candidate must be bound to the expected source commit and current sources.
  if ! BUILD_INFO="$(unzip -p "$CANDIDATE" assets/build-info.txt 2>/dev/null)"; then
    preflight_fail "candidate is missing embedded assets/build-info.txt (rebuild with build.sh --test)"
    BUILD_INFO=""
  fi
  if [ -n "$BUILD_INFO" ]; then
    embedded_sha="$(printf '%s\n' "$BUILD_INFO" | sed -n 's/^source_sha=//p' | head -n 1)"
    embedded_dirty="$(printf '%s\n' "$BUILD_INFO" | sed -n 's/^source_dirty=//p' | head -n 1)"
    embedded_digest="$(printf '%s\n' "$BUILD_INFO" | sed -n 's/^source_digest=//p' | head -n 1)"
    [ "$embedded_sha" = "$SOURCE_SHA" ] \
      || preflight_fail "candidate source_sha '$embedded_sha' != expected '$SOURCE_SHA'"
    if [ "$embedded_dirty" != false ] && [ "$ALLOW_DIRTY_SOURCE" != 1 ]; then
      preflight_fail "candidate was built from a dirty source tree (set GITGIT_ALLOW_DIRTY_SOURCE=1 only for local dev)"
    fi
    SOURCE_DIGEST="$(python3 "$SCRIPT_DIR/source_digest.py" 2>/dev/null || true)"
    [ -n "$SOURCE_DIGEST" ] && [ "$embedded_digest" = "$SOURCE_DIGEST" ] \
      || preflight_fail "candidate source_digest '$embedded_digest' != current tree '$SOURCE_DIGEST'"
    if [ "$ALLOW_DIRTY_SOURCE" != 1 ]; then
      git -C "$REPO_ROOT" cat-file -e "$SOURCE_SHA^{commit}" 2>/dev/null \
        || preflight_fail "source SHA '$SOURCE_SHA' is not a commit in $REPO_ROOT"
      git -C "$REPO_ROOT" diff --quiet "$SOURCE_SHA" -- \
        android/src android/res android/tests android/build.sh android/AndroidManifest.xml \
        || preflight_fail "candidate source '$SOURCE_SHA' differs from current code/tests tree"
    fi
  fi
fi

# 2) Isolated fixture server + allow-list proxy/canary (host side).
if [ "$PREFLIGHT_FAILED" = 0 ]; then
  if ! assert_fixture_healthy; then
    if [ "${GITGIT_FIXTURE_AUTOSTART:-1}" = 1 ]; then
      "$NODE" "$FIXTURE_SERVER" \
        --app-port "$FIXTURE_APP_PORT" \
        --oauth-port "$FIXTURE_OAUTH_PORT" \
        --external-port "$FIXTURE_EXTERNAL_PORT" \
        --proxy-port "$FIXTURE_PROXY_PORT" \
        --canary-port "$FIXTURE_CANARY_PORT" \
        --admin-token "$ADMIN_TOKEN" \
        > "$WORK/fixture-server.log" 2>&1 &
      STARTED_FIXTURE_PID=$!
      i=0
      while [ "$i" -lt 24 ]; do
        assert_fixture_healthy && break
        sleep 0.25
        i=$((i + 1))
      done
    fi
  fi
  if ! assert_fixture_healthy; then
    preflight_fail "isolated fixture server/proxy/canary is not healthy or admin token is rejected (ports $FIXTURE_APP_PORT/$FIXTURE_OAUTH_PORT/$FIXTURE_EXTERNAL_PORT/$FIXTURE_PROXY_PORT/$FIXTURE_CANARY_PORT)"
  else
    ISO_INIT="$(admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__isolation" 2>/dev/null)" \
      || preflight_fail "fixture /__isolation query failed"
    FIXTURE_SERVER_PID="$(printf '%s' "${ISO_INIT:-}" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("pid",""))' 2>/dev/null || true)"
    FIXTURE_SERVER_STARTED_AT="$(printf '%s' "${ISO_INIT:-}" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("startedAt",""))' 2>/dev/null || true)"
    [ -n "$FIXTURE_SERVER_PID" ] && [ -n "$FIXTURE_SERVER_STARTED_AT" ] \
      || preflight_fail "fixture isolation identity (pid/startedAt) unreadable"
  fi
fi

# 3) Host-side proxy self-test against local canary + RFC2606 hostname; no
#    production hostname is ever requested by the suite.
if [ "$PREFLIGHT_FAILED" = 0 ]; then
  code="$(curl -sS --max-time 4 -x "http://127.0.0.1:$FIXTURE_PROXY_PORT" \
    -o /dev/null -w '%{http_code}' \
    "http://$FIXTURE_HOST:$FIXTURE_APP_PORT/__log?probe=preflight" 2>/dev/null || true)"
  [ "$code" = "204" ] || preflight_fail "allow-list proxy did not forward a fixture request (got HTTP '$code')"
  code="$(curl -sS --max-time 4 -x "http://127.0.0.1:$FIXTURE_PROXY_PORT" \
    -o /dev/null -w '%{http_code}' \
    "http://$FIXTURE_HOST:$FIXTURE_CANARY_PORT/__proxy_selftest" 2>/dev/null || true)"
  [ "$code" = "403" ] || preflight_fail "allow-list proxy did not block local canary port (got HTTP '$code')"
  code="$(curl -sS --max-time 4 -x "http://127.0.0.1:$FIXTURE_PROXY_PORT" \
    -o /dev/null -w '%{http_code}' \
    "http://canary.invalid/__proxy_selftest" 2>/dev/null || true)"
  [ "$code" = "403" ] || preflight_fail "allow-list proxy did not block synthetic host (got HTTP '$code')"
  if ! admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__proxy/events" 2>/dev/null \
      | grep -q 'canary\.invalid'; then
    preflight_fail "allow-list proxy did not record the blocked synthetic-host self-test"
  fi
  canary_after="$(admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__isolation" 2>/dev/null \
    | python3 -c 'import sys,json;print(json.load(sys.stdin).get("canaryHitsTotal"))' 2>/dev/null || true)"
  [ "$canary_after" = "0" ] || preflight_fail "local canary was reached during host proxy self-test (hits=$canary_after)"
  admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__proxy/reset" >/dev/null 2>&1 || preflight_fail "could not reset proxy scenario counters"
  admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__reset" >/dev/null 2>&1 || preflight_fail "could not reset fixture scenario counters"
fi

# 4) Device + installed APK verification (READ-ONLY adb only).
INSTALLED_PATH=""
prefs_state="unchecked"
prefs=""
CDP_PORT_EXPLICIT=0
[ -n "${CDP_PORT_OVERRIDE:-}" ] && CDP_PORT_EXPLICIT=1
if [ "$PREFLIGHT_FAILED" = 0 ]; then
  if ! state="$(adb_cmd get-state 2>"$WORK/adb-getstate.err")"; then
    preflight_fail "adb get-state failed: $(tr '\n' ' ' < "$WORK/adb-getstate.err" | head -c 160)"
    state=""
  fi
  state="$(printf '%s' "$state" | tr -d '\r\n')"
  [ "$state" = "device" ] || preflight_fail "adb device '$SERIAL' is not ready (get-state='$state')"

  if ! reported_avd="$(adb_cmd emu avd name 2>/dev/null)"; then
    preflight_fail "could not query emulator AVD name for $SERIAL"
    reported_avd=""
  fi
  reported_avd="$(printf '%s' "$reported_avd" | tr -d '\r' | sed -n '1p')"
  [ "$reported_avd" = "$AVD" ] || preflight_fail "serial $SERIAL runs AVD '$reported_avd', expected '$AVD'"

  qemu="$(adb_cmd shell getprop ro.kernel.qemu 2>/dev/null | tr -d '\r\n' | head -n 1 || true)"
  [ "$qemu" = "1" ] || preflight_fail "device '$SERIAL' is not an emulator (ro.kernel.qemu='$qemu')"
  boot_avd="$(adb_cmd shell getprop ro.boot.qemu.avd_name 2>/dev/null | tr -d '\r\n' | head -n 1 || true)"
  [ "$boot_avd" = "$AVD" ] || preflight_fail "boot AVD property '$boot_avd' does not match '$AVD'"
  if ! adb_cmd shell 'command -v nc' >/dev/null 2>&1; then
    preflight_fail "device shell lacks nc; cannot perform device-side isolation probes"
  fi

  if ! paths="$(adb_cmd shell pm path "$TEST_PACKAGE" 2>/dev/null)"; then
    preflight_fail "pm path failed for $TEST_PACKAGE"
    paths=""
  fi
  paths="$(printf '%s' "$paths" | tr -d '\r')"
  count="$(printf '%s\n' "$paths" | grep -c '^package:' || true)"
  [ "$count" -eq 1 ] || preflight_fail "test package $TEST_PACKAGE is not installed exactly once (found $count)"
  if [ "$count" -eq 1 ]; then
    INSTALLED_PATH="$(printf '%s\n' "$paths" | sed -n 's/^package://p' | head -n 1)"
    [ -n "$INSTALLED_PATH" ] || preflight_fail "could not read installed APK path"
  fi

  if [ -n "$INSTALLED_PATH" ]; then
    if ! installed_sha="$(adb_cmd shell sha256sum "$INSTALLED_PATH" 2>/dev/null | tr -d '\r' | awk '{print $1}')"; then
      preflight_fail "could not read installed APK sha256"
      installed_sha=""
    fi
    [ "$installed_sha" = "$CANDIDATE_SHA" ] || preflight_fail "installed APK sha256 '$installed_sha' != candidate '$CANDIDATE_SHA'"
    if ! adb_cmd exec-out cat "$INSTALLED_PATH" > "$WORK/installed.apk" 2>/dev/null; then
      preflight_fail "could not pull installed APK from device"
    fi
    pulled_sha="$(sha256_file "$WORK/installed.apk" 2>/dev/null || true)"
    [ "$pulled_sha" = "$CANDIDATE_SHA" ] || preflight_fail "pulled installed APK sha256 '$pulled_sha' != candidate '$CANDIDATE_SHA'"
    verify_cert_info "$WORK/installed.apk"
    irc=$?
    if [ "$irc" = 1 ]; then
      preflight_fail "installed APK failed apksigner verify"
    elif [ "$irc" = 2 ]; then
      preflight_fail "installed APK must have exactly one signer"
    else
      [ "$CERT_SHA" = "$CANDIDATE_CERT" ] || preflight_fail "installed APK signer '$CERT_SHA' != candidate '$CANDIDATE_CERT'"
      [ "$CERT_SHA" != "$RELEASE_CERT_SHA256" ] || preflight_fail "installed APK uses the published release certificate"
      printf '%s' "$CERT_DN" | grep -q 'CN=Android Debug' || preflight_fail "installed APK signer is not Android Debug: $CERT_DN"
    fi
  fi

  if ! dump="$(adb_cmd shell dumpsys package "$TEST_PACKAGE" 2>/dev/null)"; then
    preflight_fail "dumpsys package failed for $TEST_PACKAGE"
    dump=""
  fi
  dump="$(printf '%s' "$dump" | tr -d '\r')"
  printf '%s\n' "$dump" | grep -q "Package \[$TEST_PACKAGE\]" || preflight_fail "dumpsys does not report package $TEST_PACKAGE"
  printf '%s\n' "$dump" | grep -q 'DEBUGGABLE' || preflight_fail "installed package $TEST_PACKAGE is not debuggable"
  printf '%s\n' "$dump" | grep -q "dataDir=/data/user/0/$TEST_PACKAGE" || preflight_fail "installed package data dir is not isolated to $TEST_PACKAGE"
  if [ -n "$CANDIDATE_VERSION" ]; then
    printf '%s\n' "$dump" | grep -q "versionName=$CANDIDATE_VERSION" \
      || preflight_fail "installed versionName differs from candidate '$CANDIDATE_VERSION'"
  fi

  # Existing test prefs: distinguish absent file from read failure and parse
  # key/value structure strictly (never grep arbitrary XML values).
  if ! adb_cmd shell run-as "$TEST_PACKAGE" id >/dev/null 2>"$WORK/runas.err"; then
    preflight_fail "run-as $TEST_PACKAGE failed: $(tr '\n' ' ' < "$WORK/runas.err" | head -c 160)"
    prefs_state="error"
  else
    prefs_err="$WORK/prefs.err"
    if prefs="$(adb_cmd shell run-as "$TEST_PACKAGE" cat shared_prefs/gitgit.xml 2>"$prefs_err")"; then
      prefs_state="present"
      if ! verdict="$(printf '%s' "$prefs" | python3 "$SCRIPT_DIR/prefs_check.py" \
          "$APP_ORIGIN" "$OAUTH_ORIGIN" "$EXTERNAL_ORIGIN" - 2>&1)"; then
        preflight_fail "existing test prefs invalid: $verdict"
        prefs_state="invalid"
      fi
    else
      prc=$?
      if grep -qi 'No such file or directory' "$prefs_err"; then
        prefs_state="absent"
        prefs=""
      else
        preflight_fail "could not read test prefs (rc=$prc): $(tr '\n' ' ' < "$prefs_err" | head -c 160)"
        prefs_state="error"
      fi
    fi
  fi

  # Existing device port mappings are never touched unless created by us.
  if ! fwd_list="$(adb_cmd forward --list 2>/dev/null)"; then
    preflight_fail "could not list adb forward mappings"
    fwd_list=""
  fi
  if ! rev_list="$(adb_cmd reverse --list 2>/dev/null)"; then
    preflight_fail "could not list adb reverse mappings"
    rev_list=""
  fi
  if printf '%s\n' "$fwd_list" | grep -qE "(^|[[:space:]])tcp:$CDP_PORT([[:space:]]|$)"; then
    preflight_fail "pre-existing adb forward on tcp:$CDP_PORT; refusing to reuse or remove it (set another CDP_PORT)"
  fi
  for p in "$FIXTURE_APP_PORT" "$FIXTURE_OAUTH_PORT" "$FIXTURE_EXTERNAL_PORT"; do
    if printf '%s\n' "$rev_list" | grep -qE "tcp:$p([[:space:]]|$)"; then
      preflight_fail "pre-existing adb reverse mapping on tcp:$p; refusing to touch it"
    fi
  done
fi

if [ "$PREFLIGHT_FAILED" != 0 ]; then
  echo "PREFLIGHT ABORTED: zero device-changing commands were issued." >&2
  exit 2
fi

echo "PREFLIGHT OK: serial=$SERIAL avd=$AVD package=$TEST_PACKAGE"
echo "  candidate: $CANDIDATE"
echo "  apk sha256: $CANDIDATE_SHA"
echo "  source sha: $SOURCE_SHA (digest=$SOURCE_DIGEST)"
echo "  debug cert: $CANDIDATE_CERT ($CANDIDATE_DN)"
echo "  fixture origins: app=$APP_ORIGIN oauth=$OAUTH_ORIGIN external=$EXTERNAL_ORIGIN proxy-port=$FIXTURE_PROXY_PORT canary-port=$FIXTURE_CANARY_PORT"
case "$prefs_state" in
  present) echo "  existing prefs: fixture origins verified (strict XML)" ;;
  absent) echo "  existing prefs: file absent (launch extras will provision fixture origins)" ;;
  *) echo "  existing prefs: $prefs_state" ;;
esac
if [ "$PREFLIGHT_ONLY" = 1 ]; then
  echo "PREFLIGHT-ONLY: done (no device mutations)."
  exit 0
fi

# ============================================================================
# ISOLATION SETUP GATE (must pass before any APK launch/wakeup/input)
# ============================================================================
setup_abort() {
  echo "SETUP ABORT: $*" >&2
  exit 2
}

if ! prev_proxy_raw="$(adb_cmd shell settings get global http_proxy 2>"$WORK/proxy-get.err")"; then
  setup_abort "could not read previous http_proxy: $(tr '\n' ' ' < "$WORK/proxy-get.err" | head -c 160)"
fi
PREV_HTTP_PROXY="$(printf '%s' "$prev_proxy_raw" | tr -d '\r\n')"
if [ -z "$PREV_HTTP_PROXY" ] || [ "$PREV_HTTP_PROXY" = "null" ]; then
  PREV_PROXY_UNSET=1
fi
TARGET_PROXY="$FIXTURE_HOST:$FIXTURE_PROXY_PORT"
proxy_put_ok=0
if adb_cmd shell settings put global http_proxy "$TARGET_PROXY" >/dev/null 2>&1; then
  proxy_put_ok=1
fi
proxy_readback="$(adb_cmd shell settings get global http_proxy 2>/dev/null | tr -d '\r\n' || true)"
if [ "$proxy_put_ok" = 1 ] || [ "$proxy_readback" = "$TARGET_PROXY" ]; then
  PROXY_OWNED=1
fi
if [ "$proxy_put_ok" != 1 ] || [ "$proxy_readback" != "$TARGET_PROXY" ]; then
  setup_abort "global proxy gate failed (put_ok=$proxy_put_ok readback='$proxy_readback' expected='$TARGET_PROXY')"
fi
echo "  proxy gate: readback=$proxy_readback (previous='${PREV_HTTP_PROXY:-<empty>}')"

isolation_value() {
  local key="$1" json
  json="$(admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__isolation" 2>/dev/null)" || return 1
  printf '%s' "$json" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(d[sys.argv[1]])' "$key" 2>/dev/null
}

device_proxy_request() {
  local url="$1" hosthdr="$2"
  adb_cmd shell "(printf 'GET $url HTTP/1.0\r\nHost: $hosthdr\r\nConnection: close\r\n\r\n'; sleep 1) | nc -w 4 $FIXTURE_HOST $FIXTURE_PROXY_PORT" 2>/dev/null
}

iso_canary_before="$(isolation_value canaryHitsTotal)" || {
  blocked "isolation evidence query failed before device probes"
  exit 3
}
pos_resp="$(device_proxy_request "http://$FIXTURE_HOST:$FIXTURE_APP_PORT/__health" "$FIXTURE_HOST:$FIXTURE_APP_PORT")" || true
printf '%s' "$pos_resp" | grep -q '"ok":true' \
  || setup_abort "device could not reach fixture through allow-list proxy"
printf '%s' "$pos_resp" | grep -qE '^HTTP/1\.[01] 200' \
  || setup_abort "device fixture probe did not return HTTP 200"
neg_resp="$(device_proxy_request "http://$FIXTURE_HOST:$FIXTURE_CANARY_PORT/__device_proxy_canary" "$FIXTURE_HOST:$FIXTURE_CANARY_PORT")" || true
printf '%s' "$neg_resp" | grep -qE '^HTTP/1\.[01] 403' \
  || setup_abort "device canary probe through proxy was not blocked with 403"
printf '%s' "$neg_resp" | grep -q 'canary reached' \
  && setup_abort "device canary probe unexpectedly reached the local canary"
neg_host="$(device_proxy_request "http://canary.invalid/__device_proxy_host" "canary.invalid")" || true
printf '%s' "$neg_host" | grep -qE '^HTTP/1\.[01] 403' \
  || setup_abort "device synthetic-host probe through proxy was not blocked with 403"
iso_canary_after="$(isolation_value canaryHitsTotal)" || {
  blocked "isolation evidence query failed after proxy probes"
  exit 3
}
[ "$iso_canary_after" = "$iso_canary_before" ] \
  || setup_abort "local canary received a request during proxy probes ($iso_canary_before -> $iso_canary_after)"
echo "  device proxy probes: fixture=200 canary=403 synthetic-host=403 canary-hits=0"

# Direct egress probe: a non-fixture origin that bypasses the allow-list proxy.
# Classify into exactly three states:
#   reachable    - canary hit or HTTP 200 evidence;
#   blocked      - probe executed and returned explicit connection-denial
#                  evidence while canary hits stayed unchanged;
#   probe-failed - empty/inconclusive output, missing rc marker, nc/adb error,
#                  or any other result we cannot attribute to network denial.
# Probe failure is NEVER treated as a confirmed deny (old code swallowed nc
# errors with || true). A lone local IPv4 probe also never proves DNS/IPv6/
# HTTPS/UDP default-deny; see isolation_verdict_label.
direct_out="$WORK/direct-probe.out"
direct_err="$WORK/direct-probe.err"
direct_adb_rc=0
adb_cmd shell "exec 2>&1; (printf 'GET /__direct_canary_probe HTTP/1.0\r\nHost: $FIXTURE_HOST:$FIXTURE_CANARY_PORT\r\nConnection: close\r\n\r\n'; sleep 1) | nc -w 4 $FIXTURE_HOST $FIXTURE_CANARY_PORT; nc_rc=\$?; echo; echo __GITGIT_DIRECT_NC_RC=\$nc_rc" \
  >"$direct_out" 2>"$direct_err" || direct_adb_rc=$?
iso_canary_direct="$(isolation_value canaryHitsTotal)" || {
  blocked "isolation evidence query failed after direct egress probe"
  exit 3
}
CANARY_BASELINE="$iso_canary_direct"
direct_resp="$(cat "$direct_out" 2>/dev/null || true)"
direct_errtxt="$(cat "$direct_err" 2>/dev/null || true)"
direct_marker="$(printf '%s\n' "$direct_resp" | sed -n 's/.*__GITGIT_DIRECT_NC_RC=\([0-9][0-9]*\).*/\1/p' | tail -n 1)"
direct_reason=""
if [ "$direct_adb_rc" != 0 ]; then
  DIRECT_PROBE_STATE="probe-failed"
  direct_reason="adb-shell-error rc=$direct_adb_rc"
elif [ "$iso_canary_direct" -gt "$iso_canary_after" ] \
    || printf '%s' "$direct_resp" | grep -qE 'canary reached|^HTTP/1\.[01] 200'; then
  DIRECT_PROBE_STATE="reachable"
elif [ -z "$direct_marker" ]; then
  DIRECT_PROBE_STATE="probe-failed"
  direct_reason="missing nc rc marker (empty or aborted response)"
elif [ "$direct_marker" = "0" ]; then
  DIRECT_PROBE_STATE="probe-failed"
  direct_reason="nc rc=0 without canary evidence"
elif printf '%s\n%s' "$direct_resp" "$direct_errtxt" \
    | grep -qiE 'connection refused|network is unreachable|no route to host|host is unreachable|operation not permitted|permission denied|connect to .* failed|connection timed out|timed out'; then
  DIRECT_PROBE_STATE="blocked"
else
  DIRECT_PROBE_STATE="probe-failed"
  direct_reason="nc rc=$direct_marker without explicit network-denial evidence"
fi
echo "  direct canary probe: state=$DIRECT_PROBE_STATE${direct_reason:+ ($direct_reason)} canary-hits=$iso_canary_direct"
case "$DIRECT_PROBE_STATE" in
  blocked)
    ;;
  reachable)
    echo "  direct canary probe: REACHABLE (network layer is not deny-by-default)" >&2
    if [ "$FIXTURE_ONLY" != 1 ]; then
      setup_abort "direct local-canary egress succeeded; requires an isolated AVD network default-deny (or --fixture-only for local fixture evidence only)"
    fi
    echo "  WARNING: fixture-only mode; direct canary was reachable during setup probe — local fixture evidence only, not isolation" >&2
    ;;
  *)
    echo "  direct canary probe: PROBE FAILED/INCONCLUSIVE ($direct_reason); not a confirmed deny" >&2
    if [ "$FIXTURE_ONLY" != 1 ]; then
      setup_abort "could not confirm direct local-canary egress denial ($direct_reason); probe failure/inconclusive is not a deny"
    fi
    echo "  WARNING: fixture-only mode; direct probe failed/inconclusive — local fixture evidence only, not isolation" >&2
    ;;
esac

if [ "$SETUP_CHECK_ONLY" = 1 ]; then
  echo "SETUP-CHECK-ONLY OK: proxy probed; no APK launch/UI mutation. isolation=$(isolation_verdict_label "$FIXTURE_ONLY" "$DIRECT_PROBE_STATE")"
  exit 0
fi

# ============================================================================
# FROM HERE ON THE AVD IS A DISPOSABLE gitgit_* TEST DEVICE
# ============================================================================
# ============================================================================
# FROM HERE ON THE AVD IS A DISPOSABLE gitgit_* TEST DEVICE
# ============================================================================
MUTATED=1

info() { printf '\n== %s\n' "$*"; }
pass() {
  PASS_COUNT=$((PASS_COUNT + 1))
  printf 'PASS  %s\n' "$*"
}
fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))
  printf 'FAIL  %s\n' "$*" >&2
}
BLOCKED_SENTINEL="__BLOCKED__"
check_eq() {
  if [ "$3" = "$BLOCKED_SENTINEL" ] || [ "$2" = "$BLOCKED_SENTINEL" ]; then
    blocked "$1: evidence query failed"; return
  fi
  if [ "$2" = "$3" ]; then pass "$1 ($3)"; else fail "$1: expected '$2', got '$3'"; fi
}
check_ne() {
  if [ "$3" = "$BLOCKED_SENTINEL" ] || [ "$2" = "$BLOCKED_SENTINEL" ]; then
    blocked "$1: evidence query failed"; return
  fi
  if [ -n "$3" ] && [ "$3" != "$2" ]; then pass "$1 ($3)"; else fail "$1: expected != '$2', got '$3'"; fi
}
check_nonempty() {
  if [ "$2" = "$BLOCKED_SENTINEL" ]; then blocked "$1: evidence query failed"; return; fi
  if [ -n "$2" ]; then pass "$1 ($2)"; else fail "$1: expected non-empty"; fi
}
check_contains() {
  if [ "$2" = "$BLOCKED_SENTINEL" ] || [ "$3" = "$BLOCKED_SENTINEL" ]; then
    blocked "$1: evidence query failed"; return
  fi
  case "$2" in *"$3"*) pass "$1 (contains $3)" ;; *) fail "$1: '$2' does not contain '$3'" ;; esac
}
check_not_contains() {
  if [ "$2" = "$BLOCKED_SENTINEL" ] || [ "$3" = "$BLOCKED_SENTINEL" ]; then
    blocked "$1: evidence query failed"; return
  fi
  case "$2" in *"$3"*) fail "$1: '$2' unexpectedly contains '$3'" ;; *) pass "$1 (no $3)" ;; esac
}

# --- live device state readers ---------------------------------------------
fg_component() {
  adb_cmd shell dumpsys activity activities 2>/dev/null | tr -d '\r' \
    | sed -n 's/.*topResumedActivity=ActivityRecord{[^ ]* [^ ]* \([^ ]*\).*/\1/p; s/.*ResumedActivity: ActivityRecord{[^ ]* [^ ]* \([^ ]*\).*/\1/p' \
    | head -n 1 || true
}
app_pid() {
  adb_cmd shell pidof "$TEST_PACKAGE" 2>/dev/null | tr -d '\r' | awk '{print $1}' || true
}
app_task_id() {
  adb_cmd shell dumpsys activity recents 2>/dev/null | tr -d '\r' | awk -v pkg="$TEST_PACKAGE" '
    /^[[:space:]]*\* Recent #[0-9]+: Task\{/ {
      id = ""
      if (match($0, /Task\{[^}]* #[0-9]+/)) {
        segment = substr($0, RSTART, RLENGTH)
        if (match(segment, /#[0-9]+/))
          id = substr(segment, RSTART + 1, RLENGTH - 1)
      }
      next
    }
    /mActivityComponent=/ {
      if (id != "" && index($0, "mActivityComponent=" pkg "/") > 0) {
        print id
        exit
      }
    }' || true
}
screen_wakefulness() {
  adb_cmd shell dumpsys power 2>/dev/null | tr -d '\r' \
    | sed -n 's/.*mWakefulness=\([A-Za-z]*\).*/\1/p' | head -n 1 || true
}
is_fg_app() {
  local fg; fg="$(fg_component)"
  [ "$fg" = "$COMPONENT" ]
}
is_fg_other() {
  local fg; fg="$(fg_component)"
  [ -n "$fg" ] && [ "${fg%%/*}" != "$TEST_PACKAGE" ]
}
wait_until() {
  local label="$1" predicate="$2" limit="${3:-$TIMEOUT_SECONDS}"
  local start=$SECONDS
  while [ $((SECONDS - start)) -lt "$limit" ]; do
    if "$predicate"; then return 0; fi
    sleep 0.4
  done
  fail "$label: not reached within ${limit}s (fg='$(fg_component)', pid='$(app_pid)')"
  return 1
}

# --- fixture / proxy / cdp helpers -----------------------------------------
fixture_reset() {
  admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__reset" >/dev/null 2>&1 \
    || blocked "fixture /__reset failed"
  admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__proxy/reset" >/dev/null 2>&1 \
    || blocked "fixture /__proxy/reset failed"
}
fixture_events_count() {
  local json
  json="$(admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__events" 2>/dev/null)" || {
    printf '%s' "$BLOCKED_SENTINEL"; return 1; }
  printf '%s' "$json" | python3 -c 'import sys,json,re; d=json.load(sys.stdin); pat=sys.argv[1]; print(sum(1 for e in d["events"] if re.search(pat, "role="+e["role"]+" path="+e["path"]+" query="+e["query"])))' "$1" 2>/dev/null \
    || { printf '%s' "$BLOCKED_SENTINEL"; return 1; }
}
double_back_events_ready() {
  local c; c="$(fixture_events_count 'nativeBack')"
  [ "$c" != "$BLOCKED_SENTINEL" ] && [ "$c" -ge 2 ]
}
proxy_blocked_count() {
  local json
  json="$(admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__proxy/events" 2>/dev/null)" || {
    printf '%s' "$BLOCKED_SENTINEL"; return 1; }
  printf '%s' "$json" | python3 -c 'import sys,json,re; d=json.load(sys.stdin); pat=sys.argv[1]; print(sum(1 for b in d["blocked"] if re.search(pat, "host="+str(b.get("host",""))+" port="+str(b.get("port",""))+" url="+str(b.get("url","")))))' "$1" 2>/dev/null \
    || { printf '%s' "$BLOCKED_SENTINEL"; return 1; }
}
proxy_allowed_count() {
  local json
  json="$(admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__proxy/events" 2>/dev/null)" || {
    printf '%s' "$BLOCKED_SENTINEL"; return 1; }
  printf '%s' "$json" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(d.get("allowedCount",0))' 2>/dev/null \
    || { printf '%s' "$BLOCKED_SENTINEL"; return 1; }
}
logcat_clear() { adb_cmd logcat -c >/dev/null 2>&1 || true; }
logcat_text() {
  local out
  if ! out="$(adb_cmd logcat -d 2>/dev/null)"; then
    printf '%s' "$BLOCKED_SENTINEL"; return 1
  fi
  printf '%s' "$out" | tr -d '\r'
}
logcat_count() {
  local pat="$1" text
  text="$(logcat_text)"
  if [ "$text" = "$BLOCKED_SENTINEL" ]; then printf '%s' "$BLOCKED_SENTINEL"; return 1; fi
  printf '%s\n' "$text" | grep -cE "$pat" || true
}
logcat_has() {
  local text; text="$(logcat_text)"
  [ "$text" != "$BLOCKED_SENTINEL" ] && grep -qE "$1" <<< "$text"
}
wait_logcat() {
  local label="$1" pat="$2" limit="${3:-$TIMEOUT_SECONDS}"
  local start=$SECONDS
  while [ $((SECONDS - start)) -lt "$limit" ]; do
    if logcat_has "$pat"; then return 0; fi
    sleep 0.3
  done
  fail "$label: logcat pattern '$pat' not seen within ${limit}s"
  return 1
}
ensure_cdp() {
  local pid list target owned="$WORK/cdp-forward.owned"
  pid="$(app_pid)"
  [ -n "$pid" ] || return 1
  if ! list="$(adb_cmd forward --list 2>/dev/null)"; then
    blocked "adb forward --list failed"; return 1
  fi
  target="$(printf '%s\n' "$list" | awk -v port="tcp:$CDP_PORT" '$0 ~ ("(^|[[:space:]])" port "([[:space:]]|$)") { print $NF; exit }')"
  if [ -n "$target" ]; then
    if [ "$target" = "localabstract:webview_devtools_remote_$pid" ]; then
      printf '%s\n' "$pid" > "$owned"
      return 0
    fi
    if printf '%s' "$target" | grep -qE '^localabstract:webview_devtools_remote_[0-9]+$' \
        && [ -f "$owned" ]; then
      adb_cmd forward --remove "tcp:$CDP_PORT" >/dev/null 2>&1 || {
        blocked "could not remove owned stale CDP forward"; return 1; }
      rm -f "$owned"
    else
      blocked "foreign/pre-existing adb forward on tcp:$CDP_PORT ($target); refusing to use old target"
      return 1
    fi
  fi
  if ! adb_cmd forward "tcp:$CDP_PORT" "localabstract:webview_devtools_remote_$pid" >/dev/null 2>&1; then
    blocked "adb forward tcp:$CDP_PORT -> webview_devtools_remote_$pid failed"
    return 1
  fi
  printf '%s\n' "$pid" > "$owned"
  if ! list="$(adb_cmd forward --list 2>/dev/null)"; then
    blocked "adb forward --list failed after create"; return 1
  fi
  printf '%s\n' "$list" | grep -qE "tcp:$CDP_PORT[[:space:]]+localabstract:webview_devtools_remote_$pid([[:space:]]|$)" \
    || { blocked "CDP forward verification failed"; return 1; }
  return 0
}
cdp_state() {
  ensure_cdp || { printf '%s' "$BLOCKED_SENTINEL"; return 1; }
  local out
  out="$("$NODE" "$CDP_SCRIPT" --port "$CDP_PORT" --timeout 5000 state 2>/dev/null)" || {
    blocked "cdp state failed"; printf '%s' "$BLOCKED_SENTINEL"; return 1; }
  printf '%s' "$out"
}
cdp_eval() {
  ensure_cdp || { printf '%s' "$BLOCKED_SENTINEL"; return 1; }
  local out
  if out="$("$NODE" "$CDP_SCRIPT" --port "$CDP_PORT" --timeout 5000 eval "$1" 2>/dev/null)"; then
    printf '%s' "$out"
  else
    blocked "cdp eval failed (refusing stale port): $1"
    printf '%s' "$BLOCKED_SENTINEL"
    return 1
  fi
}
wait_cdp_url() {
  local label="$1" needle="$2" limit="${3:-$TIMEOUT_SECONDS}"
  local start=$SECONDS url
  while [ $((SECONDS - start)) -lt "$limit" ]; do
    url="$(cdp_eval 'location.href')"
    [ "$url" = "$BLOCKED_SENTINEL" ] && { fail "$label: CDP unavailable"; return 1; }
    case "$url" in *"$needle"*) return 0 ;; esac
    sleep 0.4
  done
  fail "$label: URL did not contain '$needle' within ${limit}s (got '$url')"
  return 1
}
wait_cdp_eval_eq() {
  local label="$1" expr="$2" expected="$3" limit="${4:-$TIMEOUT_SECONDS}"
  local start=$SECONDS val
  while [ $((SECONDS - start)) -lt "$limit" ]; do
    val="$(cdp_eval "$expr")"
    [ "$val" = "$BLOCKED_SENTINEL" ] && { fail "$label: CDP unavailable"; return 1; }
    [ "$val" = "$expected" ] && return 0
    sleep 0.3
  done
  fail "$label: '$expr' expected '$expected', got '$val' within ${limit}s"
  return 1
}

# launch_route <url> <wait-substring> [extra am args...]
start_owned_app() {
  APP_OWNED=1
  adb_cmd shell am start "$@"
}

launch_route() {
  local url="$1" wait_sub="$2"; shift 2
  # From here on this run owns the test package: it force-stops and starts it.
  APP_OWNED=1
  adb_cmd shell am force-stop "$TEST_PACKAGE" >/dev/null 2>&1 || true
  logcat_clear
  fixture_reset
  start_owned_app -W -n "$COMPONENT" \
    --es gitgit.test.app "$APP_ORIGIN" \
    --es gitgit.test.oauth "$OAUTH_ORIGIN" \
    --es gitgit.test.external "$EXTERNAL_ORIGIN" \
    --es gitgit.test.start "$url" "$@" >/dev/null 2>&1 || true
  wait_until "launch $url reaches foreground" is_fg_app 15
  wait_cdp_url "launch $url" "$wait_sub" 15
  sleep 1
}

# Check a fixture page's origin via CDP (exact prefix).
assert_current_origin() {
  local label="$1" want="$2" got
  got="$(cdp_eval 'location.origin')"
  check_eq "$label" "$want" "$got"
}

# ============================================================================
# DEVICE SETUP (isolation gate already passed; verify persisted fixture prefs)
# ============================================================================
info "device setup: strict fixture prefs after first launch"
launch_route "$APP_ORIGIN/spa" "$APP_ORIGIN/spa"
sleep 1
if prefs_after="$(adb_cmd shell run-as "$TEST_PACKAGE" cat shared_prefs/gitgit.xml 2>/dev/null)"; then
  prefs_after="$(printf '%s' "$prefs_after" | tr -d '\r')"
  verdict="$(printf '%s' "$prefs_after" | python3 "$SCRIPT_DIR/prefs_check.py" \
      "$APP_ORIGIN" "$OAUTH_ORIGIN" "$EXTERNAL_ORIGIN" - 2>&1)" \
    && check_eq "launch persisted strict fixture prefs" "FIXTURE" "$verdict" \
    || fail "post-launch prefs invalid: $verdict"
else
  blocked "could not read prefs after launch"
fi
assert_current_origin "initial page origin" "$APP_ORIGIN"
check_eq "initial fixture view" "home" "$(cdp_eval 'document.getElementById("view-state").textContent')"
check_eq "fixture epoch token injected" "true" "$(cdp_eval 'typeof window.__gitgitNativeBackEpoch === "number"')"
check_eq "bridge facade installed" "true" "$(cdp_eval 'String(window.__gitgitBridgeReady)')"
check_contains "fixture cards rendered" "$(cdp_eval '[...document.querySelectorAll("[data-card]")].map(e=>e.dataset.card).join(",")')" "CARD-A"
check_eq "fixture card A is the first visible card" "CARD-A" "$(cdp_eval '(()=>{const r=[...document.querySelectorAll("[data-card]")].find(e=>{const b=e.getBoundingClientRect();return b.bottom>0&&b.top<innerHeight});return r?r.dataset.card:""})()')"

if [ "$AFFECTED_ONLY" != 1 ]; then
# ---------------------------------------------------------------------------
info "1. controlled card + scroll + HOME + return + screen off/on"
PID0="$(app_pid)"; TASK0="$(app_task_id)"
check_nonempty "initial pid" "$PID0"
check_nonempty "initial task id" "$TASK0"
cdp_eval 'window.scrollTo(0,700); "ok"' >/dev/null
sleep 0.5
SCROLL0="$(cdp_eval 'window.scrollY')"
check_eq "scroll position after controlled scroll" "700" "$SCROLL0"
TOP_CARD_700="$(cdp_eval '(()=>{const r=[...document.querySelectorAll("[data-card]")].filter(e=>{const b=e.getBoundingClientRect();return b.bottom>0&&b.top<innerHeight});return r.length?r[0].dataset.card:""})()')"
check_eq "visible card at scroll 700" "CARD-B" "$TOP_CARD_700"

adb_cmd shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
wait_until "HOME moves app to background" is_fg_other 10
sleep 1
check_eq "HOME: process still alive" "$PID0" "$(app_pid)"
check_eq "HOME: task kept in recents" "$TASK0" "$(app_task_id)"
start_owned_app -W -n "$COMPONENT" >/dev/null 2>&1 || true
wait_until "return from HOME reaches foreground" is_fg_app 10
sleep 1
check_eq "return from HOME: same pid" "$PID0" "$(app_pid)"
check_eq "return from HOME: same task" "$TASK0" "$(app_task_id)"
check_eq "return from HOME: same scroll position" "700" "$(cdp_eval 'window.scrollY')"
check_eq "return from HOME: same visible card" "CARD-B" "$(cdp_eval '(()=>{const r=[...document.querySelectorAll("[data-card]")].filter(e=>{const b=e.getBoundingClientRect();return b.bottom>0&&b.top<innerHeight});return r.length?r[0].dataset.card:""})()')"

adb_cmd shell input keyevent KEYCODE_SLEEP >/dev/null 2>&1 || true
start=$SECONDS
while [ "$(screen_wakefulness)" != "Asleep" ] && [ $((SECONDS - start)) -lt "$TIMEOUT_SECONDS" ]; do sleep 0.5; done
check_eq "screen off: device asleep" "Asleep" "$(screen_wakefulness)"
check_eq "screen off: process alive" "$PID0" "$(app_pid)"
adb_cmd shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
sleep 0.5
adb_cmd shell wm dismiss-keyguard >/dev/null 2>&1 || true
wait_until "wake reaches foreground" is_fg_app 10
sleep 1
check_eq "wake: same process" "$PID0" "$(app_pid)"
check_eq "wake: same scroll position" "700" "$(cdp_eval 'window.scrollY')"

# ---------------------------------------------------------------------------
info "2. root BACK = moveTaskToBack; return keeps card/scroll"
logcat_clear
adb_cmd shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
wait_until "root BACK moves app to background" is_fg_other 10
sleep 1
check_eq "root BACK: process alive" "$PID0" "$(app_pid)"
check_eq "root BACK: task kept (not finished)" "$TASK0" "$(app_task_id)"
check_eq "root BACK: app page handler called" "1" "$(fixture_events_count 'nativeBack.*view=home')"
start_owned_app -W -n "$COMPONENT" >/dev/null 2>&1 || true
wait_until "return after root BACK reaches foreground" is_fg_app 10
sleep 1
check_eq "return after root BACK: same pid" "$PID0" "$(app_pid)"
check_eq "return after root BACK: scroll kept" "700" "$(cdp_eval 'window.scrollY')"

# ---------------------------------------------------------------------------
info "3. SPA back (slow handler within timeout) stays in app"
launch_route "$APP_ORIGIN/spa-secondary?slow=300" "/spa-secondary"
PID1="$(app_pid)"
check_eq "SPA secondary initial view" "secondary" "$(cdp_eval 'document.getElementById("view-state").textContent')"
logcat_clear
adb_cmd shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
wait_cdp_eval_eq "SPA secondary back switches to home" 'document.getElementById("view-state").textContent' "home" 8
sleep 0.5
check_eq "SPA back: stays foreground" "$COMPONENT" "$(fg_component)"
check_eq "SPA back: same process" "$PID1" "$(app_pid)"
check_eq "SPA back: page handler logged" "1" "$(fixture_events_count 'nativeBack.*view=secondary')"
check_eq "SPA back: accepted result logged" "1" "$(logcat_count 'backResult id=1 .*result="1".*sameDocument=true')"

# ---------------------------------------------------------------------------
info "4. rapid double BACK (queued press evaluated after SPA state change)"
launch_route "$APP_ORIGIN/spa-secondary?slow=400" "/spa-secondary"
PID2="$(app_pid)"
logcat_clear
adb_cmd shell 'input keyevent KEYCODE_BACK; input keyevent KEYCODE_BACK' >/dev/null 2>&1 || true
wait_until "double BACK leaves foreground on root" is_fg_other 12
sleep 1
# The page's /__log fetch is async; wait briefly for both events instead of racing it.
wait_until "double BACK: both presses logged" double_back_events_ready 10 || true
check_eq "double BACK: both presses logged" "2" "$(fixture_events_count 'nativeBack')"
check_eq "double BACK: second press evaluated on home" "1" "$(fixture_events_count 'nativeBack.*view=home')"
check_eq "double BACK: process retained" "$PID2" "$(app_pid)"
check_eq "double BACK: two askWeb requests" "2" "$(logcat_count 'askWeb id=')"

# ---------------------------------------------------------------------------
info "5. Back timeout + late callback + queued second press after GO_BACK commit"
launch_route "$APP_ORIGIN/spa" "/spa"
PID3="$(app_pid)"
cdp_eval 'location.href="/spa-secondary?slow=1500"; "nav"' >/dev/null
wait_cdp_url "navigate to slow secondary" "/spa-secondary" 8
sleep 0.5
logcat_clear
adb_cmd shell 'input keyevent KEYCODE_BACK; input keyevent KEYCODE_BACK' >/dev/null 2>&1 || true
wait_until "after timeout GO_BACK + queued home reaches background" is_fg_other 15
sleep 2
check_eq "timeout: backTimeout logged" "1" "$(logcat_count 'backTimeout id=1')"
check_eq "timeout: late result ignored" "1" "$(logcat_count 'backResultIgnored id=1 .*not-in-flight')"
check_eq "timeout: queued press ran on new page after commit" "1" "$(fixture_events_count 'nativeBack.*view=home&path=%2Fspa')"
if [ "$(fixture_events_count 'path=/spa ')" -ge 2 ]; then
  pass "timeout: new page loaded at least twice"
else
  fail "timeout: expected /spa to load twice, got $(fixture_events_count 'path=/spa ')"
fi
check_eq "timeout: old slow handler ran only once" "1" "$(fixture_events_count 'nativeBack.*view=secondary')"
check_eq "timeout: app process retained" "$PID3" "$(app_pid)"
BUG_LINE="$(logcat_text | grep 'askWeb id=2' | tail -1)"
check_contains "timeout: queued askWeb was against the new page" "$BUG_LINE" "url=$APP_ORIGIN/spa"

# ---------------------------------------------------------------------------
info "6. navigation during back never calls the next page's handler"
launch_route "$APP_ORIGIN/nav-during-back" "/nav-during-back"
logcat_clear
adb_cmd shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
wait_cdp_url "nav-during-back lands on nav-target" "/nav-target" 10
sleep 1
check_eq "nav-during-back: stays foreground" "$COMPONENT" "$(fg_component)"
check_eq "nav-during-back: source handler called" "1" "$(fixture_events_count 'nativeBack.*page=nav-during-back')"
check_eq "nav-during-back: target handler NOT called" "0" "$(fixture_events_count 'nativeBack.*page=nav-target')"
check_eq "nav-during-back: stale result cancelled" "1" "$(logcat_count 'backResult id=1 .*sameDocument=false')"

info "6b. navigation during back to EXTERNAL fixture never calls trap handler"
launch_route "$APP_ORIGIN/nav-during-back-external" "/nav-during-back-external"
logcat_clear
adb_cmd shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
wait_cdp_url "nav-during-back-external lands on external" "$EXTERNAL_ORIGIN/nav-target" 10
sleep 1
check_eq "nav-during-back-external: stays foreground" "$COMPONENT" "$(fg_component)"
check_eq "nav-during-back-external: source handler called" "1" "$(fixture_events_count 'nativeBack.*page=nav-during-back')"
check_eq "nav-during-back-external: external trap NOT called" "0" "$(fixture_events_count 'nativeBack.*page=external-nav-target')"

# ---------------------------------------------------------------------------
info "7. OAuth cancel: warm (history back) and cold (load home)"
launch_route "$APP_ORIGIN/oauth-redirect" "$OAUTH_ORIGIN/login"
logcat_clear
adb_cmd shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
wait_cdp_url "warm OAuth cancel returns to app page" "$APP_ORIGIN/oauth-redirect" 10
sleep 1
check_eq "warm OAuth cancel: stays foreground" "$COMPONENT" "$(fg_component)"
check_eq "warm OAuth cancel: OAuth trap NOT called" "0" "$(fixture_events_count 'nativeBack.*page=oauth-login')"

launch_route "$OAUTH_ORIGIN/login?cold=1" "$OAUTH_ORIGIN/login"
logcat_clear
adb_cmd shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
wait_cdp_url "cold OAuth cancel loads fixture home" "$APP_ORIGIN/" 10
sleep 1
check_contains "cold OAuth cancel: fixture home URL" "$(cdp_eval 'location.href')" "$APP_ORIGIN/"
check_eq "cold OAuth cancel: stays foreground" "$COMPONENT" "$(fg_component)"
check_eq "cold OAuth cancel: OAuth trap NOT called" "0" "$(fixture_events_count 'nativeBack.*page=oauth-login')"

# ---------------------------------------------------------------------------
info "8. 503 isolated fixture: native overlay stays, Retry recovers"
launch_route "$APP_ORIGIN/flaky-once" "/flaky-once"
wait_logcat "503 overlay shown" "errorOverlay visible" 10
sleep 1
check_eq "503: overlay still visible (not cleared by onPageStarted)" "0" "$(logcat_count 'errorOverlay hidden')"
adb_cmd shell uiautomator dump /sdcard/gitgit-window.xml >/dev/null 2>&1 || true
UI_XML="$(adb_cmd exec-out cat /sdcard/gitgit-window.xml 2>/dev/null | tr -d '\r' || true)"
check_eq "503: uiautomator shows fixture failure text" "1" "$(printf '%s' "$UI_XML" | grep -c "server isn't responding\|服务器暂时没响应" || true)"
TAP="$(printf '%s' "$UI_XML" | python3 -c '
import sys,re
x=sys.stdin.read()
m=re.search(r"text=\"(Retry|重试)\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", x)
if not m:
    # attribute order may put bounds before text; fallback: scan node blocks
    for blk in re.finditer(r"<node[^>]*>", x):
        s=blk.group(0)
        if ("text=\"Retry\"" in s or "text=\"重试\"" in s) and "bounds=" in s:
            b=re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", s)
            if b:
                print((int(b.group(1))+int(b.group(3)))//2, (int(b.group(2))+int(b.group(4)))//2); sys.exit(0)
    sys.exit(1)
print((int(m.group(2))+int(m.group(4)))//2, (int(m.group(3))+int(m.group(5)))//2)
' 2>/dev/null || true)"
if [ -n "$TAP" ]; then
  pass "503: Retry button found in native UI"
  adb_cmd shell input tap $TAP >/dev/null 2>&1 || true
  wait_logcat "503: overlay hidden after Retry" "errorOverlay hidden" 10
  wait_cdp_eval_eq "503: retry loads fixture card" '[...document.querySelectorAll("[data-card]")].map(e=>e.dataset.card).join(",")' "CARD-RETRY" 10
  check_eq "503: flaky endpoint hit twice" "2" "$(fixture_events_count 'path=/flaky-once')"
else
  fail "503: Retry button bounds not found in uiautomator dump"
fi

# ---------------------------------------------------------------------------
info "9. renderer crash (Page.crash) -> WebView rebuilt, same pid, page reloaded"
launch_route "$APP_ORIGIN/spa" "/spa"
PID_CRASH="$(app_pid)"
cdp_eval 'window.scrollTo(0,700); "ok"' >/dev/null
sleep 0.4
EPOCH_BEFORE="$(cdp_eval 'window.__gitgitNativeBackEpoch')"
LOADS_BEFORE="$(fixture_events_count 'path=/spa ')"
"$NODE" "$CDP_SCRIPT" --port "$CDP_PORT" --timeout 5000 crash >/dev/null 2>&1 || true
wait_cdp_url "renderer crash reloads last URL" "/spa" 15
sleep 2
check_eq "renderer crash: same app pid" "$PID_CRASH" "$(app_pid)"
check_eq "renderer crash: foreground still app" "$COMPONENT" "$(fg_component)"
check_eq "renderer crash: page reloaded" "$((LOADS_BEFORE + 1))" "$(fixture_events_count 'path=/spa ')"
EPOCH_AFTER="$(cdp_eval 'window.__gitgitNativeBackEpoch')"
check_ne "renderer crash: new document epoch token" "$EPOCH_BEFORE" "$EPOCH_AFTER"
check_eq "renderer crash: DOM usable again" "CARD-A" "$(cdp_eval '(()=>{const r=document.querySelector("[data-card][data-card=CARD-A]");return r?r.dataset.card:""})()')"
cdp_eval 'window.scrollTo(0,300); "ok"' >/dev/null
sleep 0.4
check_eq "renderer crash: scroll works after reload" "300" "$(cdp_eval 'window.scrollY')"

# ---------------------------------------------------------------------------
info "10. process death: am kill -> task kept, new pid, localStorage data kept"
launch_route "$APP_ORIGIN/spa" "/spa"
cdp_eval 'localStorage.setItem("gitgitFixtureMarker","v1"); localStorage.getItem("gitgitFixtureMarker")' >/dev/null
PID_DEAD="$(app_pid)"; TASK_DEAD="$(app_task_id)"
adb_cmd shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
wait_until "HOME before process death" is_fg_other 10
kill_start=$SECONDS
while [ -n "$(app_pid)" ] && [ $((SECONDS - kill_start)) -lt "$TIMEOUT_SECONDS" ]; do
  adb_cmd shell am kill "$TEST_PACKAGE" >/dev/null 2>&1 || true
  sleep 1
done
check_eq "process death: pid gone" "" "$(app_pid)"
check_eq "process death: task id retained" "$TASK_DEAD" "$(app_task_id)"
start_owned_app -W -n "$COMPONENT" >/dev/null 2>&1 || true
wait_until "relaunch after process death" is_fg_app 15
wait_cdp_url "relaunch loads fixture page" "$APP_ORIGIN" 15
sleep 1
PID_NEW="$(app_pid)"
check_nonempty "process death: new pid" "$PID_NEW"
check_ne "process death: pid changed" "$PID_DEAD" "$PID_NEW"
check_eq "process death: same task retained" "$TASK_DEAD" "$(app_task_id)"
check_eq "process death: localStorage data retained" "v1" "$(cdp_eval 'localStorage.getItem("gitgitFixtureMarker")')"

fi

# ---------------------------------------------------------------------------
info "11. local canary network isolation (no production hostname requested)"
launch_route "$APP_ORIGIN/net-probe" "/net-probe"
wait_cdp_eval_eq "net-probe completes" 'String(window.__netProbe && window.__netProbe.done)' "true" 20
sleep 1
NET_RESULT="$(cdp_eval 'JSON.stringify(window.__netProbe.results)')"
echo "net-probe results: $NET_RESULT"
check_contains "net-probe: same-origin fixture allowed" "$NET_RESULT" '"sameOrigin":"status:204"'
check_contains "net-probe: oauth fixture origin allowed" "$NET_RESULT" '"oauthFixture":"status:204"'
check_contains "net-probe: external fixture origin allowed" "$NET_RESULT" '"externalFixture":"status:204"'
for key in canaryFetch canaryAltFetch canaryHostFetch canaryXhr canaryImg canaryScript redirectCanaryImg; do
  check_contains "net-probe: $key blocked" "$NET_RESULT" "\"$key\":\"blocked:"
done
check_eq "net-probe: app blocked canary fetch logged" "1" "$(logcat_count 'blockedRequest http://10\.0\.2\.2:8898/__probe_canary_fetch')"
check_eq "net-probe: app blocked synthetic host fetch logged" "1" "$(logcat_count 'blockedRequest http://canary\.invalid/__probe_canary_host')"
check_eq "net-probe: app blocked canary XHR logged" "1" "$(logcat_count 'blockedRequest http://10\.0\.2\.2:8898/__probe_canary_xhr')"
check_eq "net-probe: app blocked canary img logged" "1" "$(logcat_count 'blockedRequest http://10\.0\.2\.2:8898/__probe_canary_img\.png')"
check_eq "net-probe: app blocked canary script logged" "1" "$(logcat_count 'blockedRequest http://10\.0\.2\.2:8898/__probe_canary_script\.js')"
check_eq "net-probe: no new canary hits beyond setup probe" "$CANARY_BASELINE" "$(isolation_value canaryHitsTotal)"
check_eq "net-probe: cumulative production-host blocks still zero" "0" "$(isolation_value productionHostBlockedTotal)"
check_eq "net-probe: fixture received same-origin probe" "1" "$(fixture_events_count 'probe=same-origin')"
check_eq "net-probe: fixture oauth received probe" "1" "$(fixture_events_count 'probe=oauth-fixture')"
check_eq "net-probe: fixture external received probe" "1" "$(fixture_events_count 'probe=external-fixture')"

info "11b. main-frame JS redirect to local canary blocked by app policy"
logcat_clear
adb_cmd shell am force-stop "$TEST_PACKAGE" >/dev/null 2>&1 || true
fixture_reset
start_owned_app -W -n "$COMPONENT" \
  --es gitgit.test.app "$APP_ORIGIN" \
  --es gitgit.test.oauth "$OAUTH_ORIGIN" \
  --es gitgit.test.external "$EXTERNAL_ORIGIN" \
  --es gitgit.test.start "$APP_ORIGIN/redirect-canary-main" >/dev/null 2>&1 || true
wait_until "canary redirect launch foreground" is_fg_app 15
wait_logcat "canary redirect blocked by app policy" "blockedNavigation http://10\.0\.2\.2:8898/__redirect_main_probe" 10
sleep 1
REDIRECT_DOC_URL="$(cdp_eval 'location.href')"
case "$REDIRECT_DOC_URL" in
  *10.0.2.2:8898*) fail "main-frame redirect: document reached local canary ($REDIRECT_DOC_URL)" ;;
  *) pass "main-frame redirect: document never landed on local canary ('$REDIRECT_DOC_URL')" ;;
esac
check_eq "main-frame redirect: app policy logged blocked navigation" "1" \
  "$(logcat_count 'blockedNavigation http://10\.0\.2\.2:8898/__redirect_main_probe')"
check_eq "main-frame redirect: no new canary hits beyond setup probe" "$CANARY_BASELINE" "$(isolation_value canaryHitsTotal)"

info "11c. fixture HTTP redirect is allowed"
launch_route "$APP_ORIGIN/redirect-same" "$APP_ORIGIN/spa"
sleep 0.5
check_eq "fixture redirect: reached fixture /spa" "$APP_ORIGIN/spa" "$(cdp_eval 'location.href')"

# ---------------------------------------------------------------------------
info "12. service worker on fixture: SW fetch to local canary blocked"
SW_READY=1
for p in "$FIXTURE_APP_PORT" "$FIXTURE_OAUTH_PORT" "$FIXTURE_EXTERNAL_PORT"; do
  if adb_cmd reverse "tcp:$p" "tcp:$p" >/dev/null 2>&1; then
    REVERSES_CREATED="$REVERSES_CREATED $p"
  else
    SW_READY=0
    blocked "adb reverse tcp:$p -> tcp:$p failed; skipping SW scenario"
  fi
done
SW_APP="http://localhost:$FIXTURE_APP_PORT"
SW_OAUTH="http://localhost:$FIXTURE_OAUTH_PORT"
SW_EXT="http://localhost:$FIXTURE_EXTERNAL_PORT"
if [ "$SW_READY" = 1 ]; then
  adb_cmd shell am force-stop "$TEST_PACKAGE" >/dev/null 2>&1 || true
  logcat_clear
  fixture_reset
  start_owned_app -W -n "$COMPONENT" \
    --es gitgit.test.app "$SW_APP" \
    --es gitgit.test.oauth "$SW_OAUTH" \
    --es gitgit.test.external "$SW_EXT" \
    --es gitgit.test.start "$SW_APP/sw-test" >/dev/null 2>&1 || true
  wait_until "SW launch foreground" is_fg_app 15
  wait_cdp_url "SW test page" "$SW_APP/sw-test" 15
  wait_cdp_eval_eq "SW probe completes" 'String(window.__swProbe && window.__swProbe.done)' "true" 20
  SW_RESULT="$(cdp_eval 'window.__swProbe.result')"
  echo "SW probe result: $SW_RESULT"
  check_contains "SW: same-origin fetch through SW allowed" "$SW_RESULT" '"same":"status:204"'
  check_contains "SW: canary fetch blocked" "$SW_RESULT" '"canary":"blocked:'
  check_contains "SW: canary alt fetch blocked" "$SW_RESULT" '"canaryAlt":"blocked:'
  check_contains "SW: synthetic host fetch through SW blocked" "$SW_RESULT" '"canaryHost":"blocked:'
  check_contains "SW: app-level blocked SW canary fetch logged" \
    "$(logcat_text)" "blockedRequest http://10.0.2.2:8898/__sw_canary_fetch"
  check_eq "SW: no new canary hits beyond setup probe" "$CANARY_BASELINE" "$(isolation_value canaryHitsTotal)"
  check_eq "SW: fixture received SW same-origin probe" "1" "$(fixture_events_count 'probe=sw-same-origin')"
else
  fail "SW scenario not runnable (adb reverse unavailable)"
fi

# ---------------------------------------------------------------------------
info "13. bridge trust boundary: facade/token, nested frame, non-app docs"
launch_route "$APP_ORIGIN/bridge-app" "/bridge-app"
sleep 2
check_eq "bridge app: facade installed" "true" "$(cdp_eval 'String(window.__gitgitBridgeReady)')"
check_eq "bridge app: openExternal blocked in test mode" "1" \
  "$(logcat_count 'blockedExternal https://example\.invalid/login/device')"
check_eq "bridge app: openSettings blocked in test mode" "1" \
  "$(logcat_count 'blockedSettings')"
check_eq "bridge app: saveImage blocked in test mode" "1" \
  "$(logcat_count 'blockedSaveImage bridge\.png')"
check_eq "bridge app: raw tokenless openSettings rejected" "1" \
  "$(logcat_count 'bridgeRejected openSettings ')"
check_eq "bridge app: raw tokenless saveImage rejected" "1" \
  "$(logcat_count 'bridgeRejected saveImage .*reason=bad-token')"
check_eq "bridge app: stays foreground" "$COMPONENT" "$(fg_component)"

# nested cross-origin iframe inside an app document: frame block or rejection
launch_route "$APP_ORIGIN/nested-frame" "/nested-frame"
sleep 2
NESTED_BRIDGE_EVENTS="$(fixture_events_count 'role=external path=/bridge-probe')"
check_eq "nested frame: no external bridge-probe page loaded" "0" "$NESTED_BRIDGE_EVENTS"
check_eq "nested frame: app logged blockedFrame" "1" "$(logcat_count 'blockedFrame http://10\.0\.2\.2:8801/bridge-probe')"
check_eq "nested frame: stays foreground" "$COMPONENT" "$(fg_component)"

# top-level external page: bridge removed or tokenless calls rejected
launch_route "$EXTERNAL_ORIGIN/bridge-probe" "$EXTERNAL_ORIGIN/bridge-probe"
sleep 2
check_eq "bridge external: stays foreground" "$COMPONENT" "$(fg_component)"
check_eq "bridge external: no TEST gate reached" "0" \
  "$(logcat_count 'blockedExternal https://example\.invalid/login/device')"
check_eq "bridge external: no blockedSettings reached" "0" "$(logcat_count 'blockedSettings')"
check_eq "bridge external: no blockedSaveImage reached" "0" "$(logcat_count 'blockedSaveImage')"
EXT_UNDEF="$(fixture_events_count 'name=bridgeType.*result=undefined')"
EXT_REJECT="$(logcat_count 'bridgeRejected')"
if [ "$EXT_UNDEF" -ge 1 ] || { [ "$EXT_REJECT" != "0" ] && [ "$EXT_REJECT" != "$BLOCKED_SENTINEL" ]; }; then
  pass "bridge external: bridge absent or tokenless calls rejected"
else
  fail "bridge external: bridge was exposed without rejection"
fi

# top-level OAuth page: same
launch_route "$OAUTH_ORIGIN/login/bridge-probe" "$OAUTH_ORIGIN/login/bridge-probe"
sleep 2
check_eq "bridge oauth: stays foreground" "$COMPONENT" "$(fg_component)"
check_eq "bridge oauth: no TEST gate reached" "0" \
  "$(logcat_count 'blockedExternal https://example\.invalid/login/device')"
check_eq "bridge oauth: no blockedSettings reached" "0" "$(logcat_count 'blockedSettings')"
check_eq "bridge oauth: no blockedSaveImage reached" "0" "$(logcat_count 'blockedSaveImage')"
OAUTH_UNDEF="$(fixture_events_count 'name=bridgeType.*result=undefined')"
OAUTH_REJECT="$(logcat_count 'bridgeRejected')"
if [ "$OAUTH_UNDEF" -ge 1 ] || { [ "$OAUTH_REJECT" != "0" ] && [ "$OAUTH_REJECT" != "$BLOCKED_SENTINEL" ]; }; then
  pass "bridge oauth: bridge absent or tokenless calls rejected"
else
  fail "bridge oauth: bridge was exposed without rejection"
fi

# ---------------------------------------------------------------------------
info "13b. queued Back across a slow LOAD_HOME navigation"
launch_route "$EXTERNAL_ORIGIN/trap-cold" "$EXTERNAL_ORIGIN/trap-cold"
admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__home-delay?ms=1200" >/dev/null 2>&1 \
  || blocked "could not configure slow home route"
logcat_clear
adb_cmd shell 'input keyevent KEYCODE_BACK; input keyevent KEYCODE_BACK' >/dev/null 2>&1 || true
wait_until "slow LOAD_HOME then queued Back reaches background" is_fg_other 15
sleep 1
check_eq "slow home: home loaded once for two presses" "1" "$(fixture_events_count 'path=/ ')"
check_eq "slow home: second press queued while navigating" "1" \
  "$(logcat_count 'backQueued inFlight=0 (loading=true|loading=false navPending=true)')"
check_eq "slow home: queued press dispatched once after commit" "1" \
  "$(logcat_count 'backQueuedDispatch')"
check_eq "slow home: home handler consulted once" "1" \
  "$(logcat_count 'askWeb id=.*url=http://10\.0\.2\.2:8799/')"

# ---------------------------------------------------------------------------
info "13c. injected ServiceWorker interception failure fails closed"
adb_cmd shell am force-stop "$TEST_PACKAGE" >/dev/null 2>&1 || true
logcat_clear
fixture_reset
start_owned_app -W -n "$COMPONENT" \
  --es gitgit.test.app "$APP_ORIGIN" \
  --es gitgit.test.oauth "$OAUTH_ORIGIN" \
  --es gitgit.test.external "$EXTERNAL_ORIGIN" \
  --es gitgit.test.start "$APP_ORIGIN/spa" \
  --ez gitgit.test.fail.sw true >/dev/null 2>&1 || true
wait_until "sw-failure launch reaches foreground" is_fg_app 15
sleep 2
check_eq "sw failure: isolationFailed logged" "1" \
  "$(logcat_count 'isolationFailed serviceWorkerClient')"
check_eq "sw failure: no page load started" "0" "$(logcat_count 'onPageStarted ')"
check_contains "sw failure: fail-closed error overlay shown" "$(logcat_text)" "errorOverlay visible"

# ---------------------------------------------------------------------------
info "14. final whole-run isolation evidence (unreset cumulative counters)"
FINAL_PID="$(isolation_value pid)"
FINAL_STARTED="$(isolation_value startedAt)"
FINAL_CANARY="$(isolation_value canaryHitsTotal)"
FINAL_PROD_BLOCKED="$(isolation_value productionHostBlockedTotal)"
FINAL_OVERFLOW="$(isolation_value overflowDropped)"
check_eq "final: fixture server pid unchanged" "$FIXTURE_SERVER_PID" "$FINAL_PID"
check_eq "final: fixture server startedAt unchanged" "$FIXTURE_SERVER_STARTED_AT" "$FINAL_STARTED"
check_eq "final: canary hits equal setup baseline (no app egress)" "$CANARY_BASELINE" "$FINAL_CANARY"
check_eq "final: cumulative production-host blocks zero (never targeted)" "0" "$FINAL_PROD_BLOCKED"
check_eq "final: cumulative evidence overflow zero" "0" "$FINAL_OVERFLOW"
ALLOWED_BAD="$(admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__isolation" 2>/dev/null | python3 -c '
import sys, json, re
d = json.load(sys.stdin)
ports = {int(x) for x in sys.argv[1:5] if x.isdigit()}
bad = []
for k in (d.get("proxyAllowedByTarget") or {}):
    m = re.match(r"^(10\.0\.2\.2|127\.0\.0\.1|localhost):(\d+)$", k)
    if not m or int(m.group(2)) not in ports:
        bad.append(k)
print(len(bad))
' "$FIXTURE_APP_PORT" "$FIXTURE_OAUTH_PORT" "$FIXTURE_EXTERNAL_PORT" "$FIXTURE_PROXY_PORT" 2>/dev/null || echo "__BLOCKED__")"
check_eq "final: proxy allowed only fixture targets" "0" "$ALLOWED_BAD"
ISO_FINAL="$(admin_curl "http://127.0.0.1:$FIXTURE_APP_PORT/__isolation" 2>/dev/null || true)"
echo "final isolation evidence: $ISO_FINAL"
echo "fixture events total: $(fixture_events_count '.*')"

echo "----"
VERDICT_LABEL="$(isolation_verdict_label "$FIXTURE_ONLY" "$DIRECT_PROBE_STATE")"
if [ "$BLOCKED_COUNT" -gt 0 ]; then
  echo "RESULT: ${PASS_COUNT} passed, ${FAIL_COUNT} failed, ${BLOCKED_COUNT} blocked (evidence collection failure; $VERDICT_LABEL)"
  exit 3
fi
if [ "$FAIL_COUNT" -gt 0 ]; then
  echo "RESULT: ${PASS_COUNT} passed, ${FAIL_COUNT} failed ($VERDICT_LABEL)"
  exit 1
fi
echo "RESULT: ${PASS_COUNT} passed, 0 failed ($VERDICT_LABEL)"
exit 0

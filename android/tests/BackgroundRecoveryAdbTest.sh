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
#       --candidate-apk android/gitgit-1.0.64-test.apk
#   --preflight-only   run all read-only safety checks and exit (no mutations)
#
# ENVIRONMENT / FLAGS (all optional except serial/avd/candidate):
#   --serial / GITGIT_TEST_SERIAL     explicit emulator serial (required)
#   --avd / GITGIT_TEST_AVD          disposable AVD name, must match ^gitgit_ (required)
#   --candidate-apk / GITGIT_CANDIDATE_APK  locally built test APK (required)
#   FIXTURE_HOST=10.0.2.2, FIXTURE_APP_PORT=8799, FIXTURE_OAUTH_PORT=8800,
#   FIXTURE_EXTERNAL_PORT=8801, FIXTURE_PROXY_PORT=8899
#   GITGIT_FIXTURE_AUTOSTART=1 (start fixture-server.mjs if health check fails)
#   PACKAGE / COMPONENT are fixed to the test package and cannot be overridden
#   to the production package.
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ADB="${ADB:-adb}"
NODE="${NODE:-node}"
TEST_PACKAGE="win.songsong.gitgit.test"
COMPONENT="$TEST_PACKAGE/win.songsong.gitgit.MainActivity"
RELEASE_CERT_SHA256="c378d4da969e2f0c131eab8977b60888b95502dc3a36a3dc5159aff5b36fd48d"

SERIAL="${GITGIT_TEST_SERIAL:-}"
AVD="${GITGIT_TEST_AVD:-}"
CANDIDATE="${GITGIT_CANDIDATE_APK:-}"
PREFLIGHT_ONLY=0

usage() {
  sed -n '2,/^set -uo pipefail/{/^set -uo pipefail/d;p;}' "$0" | sed 's/^# \{0,1\}//'
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --serial) shift; [ "$#" -gt 0 ] || { echo "--serial needs a value" >&2; exit 2; }; SERIAL="$1" ;;
    --avd) shift; [ "$#" -gt 0 ] || { echo "--avd needs a value" >&2; exit 2; }; AVD="$1" ;;
    --candidate-apk) shift; [ "$#" -gt 0 ] || { echo "--candidate-apk needs a value" >&2; exit 2; }; CANDIDATE="$1" ;;
    --preflight-only) PREFLIGHT_ONLY=1 ;;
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
MUTATED=0
PREFLIGHT_FAILED=0
PASS_COUNT=0
FAIL_COUNT=0

adb_cmd() {
  "$ADB" -s "$SERIAL" "$@"
}

preflight_fail() {
  echo "PREFLIGHT FAIL: $*" >&2
  PREFLIGHT_FAILED=1
}

cleanup() {
  # Device cleanup ONLY after preflight passed and mutations began.
  if [ "$MUTATED" = 1 ] && [ -n "$SERIAL" ]; then
    adb_cmd shell settings put global http_proxy :0 >/dev/null 2>&1 || true
    adb_cmd forward --remove "tcp:$CDP_PORT" >/dev/null 2>&1 || true
    for p in "$FIXTURE_APP_PORT" "$FIXTURE_OAUTH_PORT" "$FIXTURE_EXTERNAL_PORT"; do
      adb_cmd reverse --remove "tcp:$p" >/dev/null 2>&1 || true
    done
  fi
  if [ -n "$STARTED_FIXTURE_PID" ]; then
    kill "$STARTED_FIXTURE_PID" 2>/dev/null || true
  fi
  rm -rf "$WORK"
}
trap cleanup EXIT

sha256_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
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

fixture_health() {
  curl -fsS --max-time 2 "http://127.0.0.1:$FIXTURE_APP_PORT/__health" 2>/dev/null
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
  return 0
}

# ============================================================================
# PREFLIGHT (read-only on device; any failure exits before mutations)
# ============================================================================

# 1) Static configuration checks (no adb, no network).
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
    "external:$FIXTURE_EXTERNAL_PORT" "proxy:$FIXTURE_PROXY_PORT"; do
  port="${pair#*:}"
  case "$port" in
    ''|*[!0-9]*) preflight_fail "invalid fixture port in $pair" ;;
    *) [ "$port" -ge 1 ] && [ "$port" -le 65535 ] || preflight_fail "fixture port out of range in $pair" ;;
  esac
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
if [ "$PREFLIGHT_FAILED" = 0 ]; then
  BADGING="$("$AAPT2" dump badging "$CANDIDATE" 2>/dev/null || true)"
  if ! printf '%s\n' "$BADGING" | grep -q "^package: name='$TEST_PACKAGE'"; then
    preflight_fail "candidate is not the isolated test package $TEST_PACKAGE"
  fi
  if ! printf '%s\n' "$BADGING" | grep -q '^application-debuggable'; then
    preflight_fail "candidate is not debuggable (not an internal test build)"
  fi
  CANDIDATE_VERSION="$(printf '%s\n' "$BADGING" | sed -n "s/^package:.*versionName='\([^']*\)'.*/\1/p" | head -n 1)"
  verify_cert_info "$CANDIDATE"
  rc=$?
  if [ "$rc" = 1 ]; then
    preflight_fail "candidate failed apksigner verify: $CANDIDATE"
  elif [ "$rc" = 2 ]; then
    preflight_fail "candidate must have exactly one signer: $CANDIDATE"
  else
    CANDIDATE_CERT="$CERT_SHA"
    CANDIDATE_DN="$CERT_DN"
    if [ "$CANDIDATE_CERT" = "$RELEASE_CERT_SHA256" ]; then
      preflight_fail "candidate is signed with the published release certificate"
    fi
    if ! printf '%s' "$CANDIDATE_DN" | grep -q 'CN=Android Debug'; then
      preflight_fail "candidate signer is not the Android Debug certificate: $CANDIDATE_DN"
    fi
  fi
  CANDIDATE_SHA="$(sha256_file "$CANDIDATE")"
fi

# 2) Isolated fixture server + allow-list proxy (host side; starts server only
#    after static config/candidate checks, before any device mutation).
if [ "$PREFLIGHT_FAILED" = 0 ]; then
  if ! assert_fixture_healthy; then
    if [ "${GITGIT_FIXTURE_AUTOSTART:-1}" = 1 ]; then
      "$NODE" "$FIXTURE_SERVER" \
        --app-port "$FIXTURE_APP_PORT" \
        --oauth-port "$FIXTURE_OAUTH_PORT" \
        --external-port "$FIXTURE_EXTERNAL_PORT" \
        --proxy-port "$FIXTURE_PROXY_PORT" \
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
    preflight_fail "isolated fixture server/proxy is not healthy on ports $FIXTURE_APP_PORT/$FIXTURE_OAUTH_PORT/$FIXTURE_EXTERNAL_PORT/$FIXTURE_PROXY_PORT (autostart=${GITGIT_FIXTURE_AUTOSTART:-1})"
  fi
fi

# 3) Allow-list proxy self-test: fixture allowed, non-fixture port and
#    production hostname blocked at the proxy without any egress.
if [ "$PREFLIGHT_FAILED" = 0 ]; then
  code="$(curl -sS --max-time 4 -x "http://127.0.0.1:$FIXTURE_PROXY_PORT" \
    -o /dev/null -w '%{http_code}' \
    "http://10.0.2.2:$FIXTURE_APP_PORT/__log?probe=preflight" 2>/dev/null || true)"
  [ "$code" = "204" ] || preflight_fail "allow-list proxy did not forward a fixture request (got HTTP '$code')"
  code="$(curl -sS --max-time 4 -x "http://127.0.0.1:$FIXTURE_PROXY_PORT" \
    -o /dev/null -w '%{http_code}' \
    "http://10.0.2.2:$FIXTURE_PROXY_PORT/__blocked_selftest" 2>/dev/null || true)"
  [ "$code" = "403" ] || preflight_fail "allow-list proxy did not block a non-fixture port (got HTTP '$code')"
  code="$(curl -sS --max-time 4 -x "http://127.0.0.1:$FIXTURE_PROXY_PORT" \
    -o /dev/null -w '%{http_code}' \
    "http://gitgit.songsong.win/__proxy_selftest" 2>/dev/null || true)"
  [ "$code" = "403" ] || preflight_fail "allow-list proxy did not block production host (got HTTP '$code')"
  if ! curl -fsS --max-time 3 "http://127.0.0.1:$FIXTURE_APP_PORT/__proxy/events" 2>/dev/null \
      | grep -q 'gitgit.songsong.win'; then
    preflight_fail "allow-list proxy did not record the blocked production self-test"
  fi
  curl -fsS --max-time 3 "http://127.0.0.1:$FIXTURE_APP_PORT/__proxy/reset" >/dev/null 2>&1 || true
  curl -fsS --max-time 3 "http://127.0.0.1:$FIXTURE_APP_PORT/__reset" >/dev/null 2>&1 || true
fi

# 4) Device + installed APK verification (READ-ONLY adb only).
INSTALLED_PATH=""
if [ "$PREFLIGHT_FAILED" = 0 ]; then
  state="$(adb_cmd get-state 2>/dev/null | tr -d '\r' || true)"
  [ "$state" = "device" ] || preflight_fail "adb device '$SERIAL' is not ready (get-state='$state')"

  reported_avd="$(adb_cmd emu avd name 2>/dev/null | tr -d '\r' | sed -n '1p' || true)"
  [ "$reported_avd" = "$AVD" ] || preflight_fail "serial $SERIAL runs AVD '$reported_avd', expected '$AVD'"

  qemu="$(adb_cmd shell getprop ro.kernel.qemu 2>/dev/null | tr -d '\r' | head -n 1 || true)"
  [ "$qemu" = "1" ] || preflight_fail "device '$SERIAL' is not an emulator (ro.kernel.qemu='$qemu')"
  boot_avd="$(adb_cmd shell getprop ro.boot.qemu.avd_name 2>/dev/null | tr -d '\r' | head -n 1 || true)"
  [ "$boot_avd" = "$AVD" ] || preflight_fail "boot AVD property '$boot_avd' does not match '$AVD'"

  paths="$(adb_cmd shell pm path "$TEST_PACKAGE" 2>/dev/null | tr -d '\r' || true)"
  count="$(printf '%s\n' "$paths" | grep -c '^package:' || true)"
  [ "$count" -eq 1 ] || preflight_fail "test package $TEST_PACKAGE is not installed exactly once (found $count)"
  if [ "$count" -eq 1 ]; then
    INSTALLED_PATH="$(printf '%s\n' "$paths" | sed -n 's/^package://p' | head -n 1)"
    [ -n "$INSTALLED_PATH" ] || preflight_fail "could not read installed APK path"
  fi

  if [ -n "$INSTALLED_PATH" ]; then
    installed_sha="$(adb_cmd shell sha256sum "$INSTALLED_PATH" 2>/dev/null | tr -d '\r' | awk '{print $1}' || true)"
    [ "$installed_sha" = "$CANDIDATE_SHA" ] || preflight_fail "installed APK sha256 '$installed_sha' != candidate '$CANDIDATE_SHA'"
    adb_cmd exec-out cat "$INSTALLED_PATH" > "$WORK/installed.apk" 2>/dev/null || true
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

  dump="$(adb_cmd shell dumpsys package "$TEST_PACKAGE" 2>/dev/null | tr -d '\r' || true)"
  printf '%s\n' "$dump" | grep -q "Package \[$TEST_PACKAGE\]" || preflight_fail "dumpsys does not report package $TEST_PACKAGE"
  printf '%s\n' "$dump" | grep -q 'DEBUGGABLE' || preflight_fail "installed package $TEST_PACKAGE is not debuggable"
  printf '%s\n' "$dump" | grep -q "dataDir=/data/user/0/$TEST_PACKAGE" || preflight_fail "installed package data dir is not isolated to $TEST_PACKAGE"
  [ -n "$CANDIDATE_VERSION" ] && { printf '%s\n' "$dump" | grep -q "versionName=$CANDIDATE_VERSION" || preflight_fail "installed versionName differs from candidate '$CANDIDATE_VERSION'"; }

  # Existing fixture prefs (if any) must already point only at fixture origins.
  prefs="$(adb_cmd shell run-as "$TEST_PACKAGE" cat shared_prefs/gitgit.xml 2>/dev/null | tr -d '\r' || true)"
  if [ -n "$prefs" ]; then
    printf '%s' "$prefs" | grep -q ">$APP_ORIGIN<" || preflight_fail "existing testAppOrigin is not the fixture app origin $APP_ORIGIN"
    printf '%s' "$prefs" | grep -q ">$OAUTH_ORIGIN<" || preflight_fail "existing testOAuthOrigin is not the fixture oauth origin $OAUTH_ORIGIN"
    printf '%s' "$prefs" | grep -q ">$EXTERNAL_ORIGIN<" || preflight_fail "existing testExternalOrigin is not the fixture external origin $EXTERNAL_ORIGIN"
    if printf '%s' "$prefs" | grep -qE 'gitgit\.songsong\.win|gitgit\.pages\.dev|github\.com'; then
      preflight_fail "existing test prefs contain a production host"
    fi
  fi
fi

if [ "$PREFLIGHT_FAILED" != 0 ]; then
  echo "PREFLIGHT ABORTED: zero device-changing commands were issued." >&2
  exit 2
fi

echo "PREFLIGHT OK: serial=$SERIAL avd=$AVD package=$TEST_PACKAGE"
echo "  candidate: $CANDIDATE"
echo "  apk sha256: $CANDIDATE_SHA"
echo "  debug cert: $CANDIDATE_CERT ($CANDIDATE_DN)"
echo "  fixture origins: app=$APP_ORIGIN oauth=$OAUTH_ORIGIN external=$EXTERNAL_ORIGIN proxy-port=$FIXTURE_PROXY_PORT"
if [ -n "${prefs:-}" ]; then
  echo "  existing prefs: fixture origins verified"
else
  echo "  existing prefs: none (launch extras will provision fixture origins)"
fi
if [ "$PREFLIGHT_ONLY" = 1 ]; then
  echo "PREFLIGHT-ONLY: done (no device mutations)."
  exit 0
fi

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
check_eq() {
  if [ "$2" = "$3" ]; then pass "$1 ($3)"; else fail "$1: expected '$2', got '$3'"; fi
}
check_ne() {
  if [ -n "$3" ] && [ "$3" != "$2" ]; then pass "$1 ($3)"; else fail "$1: expected != '$2', got '$3'"; fi
}
check_nonempty() {
  if [ -n "$2" ]; then pass "$1 ($2)"; else fail "$1: expected non-empty"; fi
}
check_contains() {
  case "$2" in *"$3"*) pass "$1 (contains $3)" ;; *) fail "$1: '$2' does not contain '$3'" ;; esac
}
check_not_contains() {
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
  curl -fsS --max-time 3 "http://127.0.0.1:$FIXTURE_APP_PORT/__reset" >/dev/null 2>&1 || true
  curl -fsS --max-time 3 "http://127.0.0.1:$FIXTURE_APP_PORT/__proxy/reset" >/dev/null 2>&1 || true
}
fixture_events_count() {
  curl -fsS --max-time 3 "http://127.0.0.1:$FIXTURE_APP_PORT/__events" 2>/dev/null \
    | python3 -c 'import sys,json,re; d=json.load(sys.stdin); pat=sys.argv[1]; print(sum(1 for e in d["events"] if re.search(pat, "role="+e["role"]+" path="+e["path"]+" query="+e["query"])))' "$1" 2>/dev/null || echo 0
}
double_back_events_ready() {
  [ "$(fixture_events_count 'nativeBack')" -ge 2 ]
}
proxy_blocked_count() {
  curl -fsS --max-time 3 "http://127.0.0.1:$FIXTURE_APP_PORT/__proxy/events" 2>/dev/null \
    | python3 -c 'import sys,json,re; d=json.load(sys.stdin); pat=sys.argv[1]; print(sum(1 for b in d["blocked"] if re.search(pat, "host="+str(b.get("host",""))+" port="+str(b.get("port",""))+" url="+str(b.get("url","")))))' "$1" 2>/dev/null || echo 0
}
proxy_allowed_count() {
  curl -fsS --max-time 3 "http://127.0.0.1:$FIXTURE_APP_PORT/__proxy/events" 2>/dev/null \
    | python3 -c 'import sys,json; d=json.load(sys.stdin); print(d.get("allowedCount",0))' 2>/dev/null || echo 0
}
logcat_clear() { adb_cmd logcat -c >/dev/null 2>&1 || true; }
logcat_text() { adb_cmd logcat -d 2>/dev/null | tr -d '\r' || true; }
logcat_has() { logcat_text | grep -qE "$1"; }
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
  local pid; pid="$(app_pid)"
  [ -n "$pid" ] || return 1
  adb_cmd forward --remove "tcp:$CDP_PORT" >/dev/null 2>&1 || true
  adb_cmd forward "tcp:$CDP_PORT" "localabstract:webview_devtools_remote_$pid" >/dev/null 2>&1 || return 1
}
cdp_state() {
  ensure_cdp || true
  "$NODE" "$CDP_SCRIPT" --port "$CDP_PORT" --timeout 5000 state 2>/dev/null || true
}
cdp_eval() {
  ensure_cdp || true
  "$NODE" "$CDP_SCRIPT" --port "$CDP_PORT" --timeout 5000 eval "$1" 2>/dev/null || true
}
wait_cdp_url() {
  local label="$1" needle="$2" limit="${3:-$TIMEOUT_SECONDS}"
  local start=$SECONDS url
  while [ $((SECONDS - start)) -lt "$limit" ]; do
    ensure_cdp || true
    url="$(cdp_eval 'location.href')"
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
    [ "$val" = "$expected" ] && return 0
    sleep 0.3
  done
  fail "$label: '$expr' expected '$expected', got '$val' within ${limit}s"
  return 1
}

# launch_route <url> <wait-substring> [extra am args...]
launch_route() {
  local url="$1" wait_sub="$2"; shift 2
  adb_cmd shell am force-stop "$TEST_PACKAGE" >/dev/null 2>&1 || true
  logcat_clear
  fixture_reset
  adb_cmd shell am start -W -n "$COMPONENT" \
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
# DEVICE SETUP (mutations start here; preflight already passed)
# ============================================================================
info "device setup: isolated proxy on disposable AVD $AVD"
prefs_get="$(adb_cmd shell settings get global http_proxy 2>/dev/null | tr -d '\r' || true)"
echo "previous http_proxy: ${prefs_get:-<unset>}"
adb_cmd shell settings put global http_proxy "$FIXTURE_HOST:$FIXTURE_PROXY_PORT" >/dev/null 2>&1 || fail "could not set global http_proxy"
proxyset="$(adb_cmd shell settings get global http_proxy 2>/dev/null | tr -d '\r' || true)"
check_eq "global proxy points at allow-list proxy" "$FIXTURE_HOST:$FIXTURE_PROXY_PORT" "$proxyset"

# First launch must persist fixture origins and prove the config actually took.
launch_route "$APP_ORIGIN/spa" "$APP_ORIGIN/spa"
sleep 1
prefs_after="$(adb_cmd shell run-as "$TEST_PACKAGE" cat shared_prefs/gitgit.xml 2>/dev/null | tr -d '\r' || true)"
check_contains "launch persisted fixture app origin in prefs" "$prefs_after" ">$APP_ORIGIN<"
check_contains "launch persisted fixture oauth origin in prefs" "$prefs_after" ">$OAUTH_ORIGIN<"
check_contains "launch persisted fixture external origin in prefs" "$prefs_after" ">$EXTERNAL_ORIGIN<"
assert_current_origin "initial page origin" "$APP_ORIGIN"
check_eq "initial fixture view" "home" "$(cdp_eval 'document.getElementById("view-state").textContent')"
check_eq "fixture epoch token injected" "true" "$(cdp_eval 'typeof window.__gitgitNativeBackEpoch === "number"')"
check_contains "fixture cards rendered" "$(cdp_eval '[...document.querySelectorAll("[data-card]")].map(e=>e.dataset.card).join(",")')" "CARD-A"
check_eq "fixture card A is the first visible card" "CARD-A" "$(cdp_eval '(()=>{const r=[...document.querySelectorAll("[data-card]")].find(e=>{const b=e.getBoundingClientRect();return b.bottom>0&&b.top<innerHeight});return r?r.dataset.card:""})()')"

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
adb_cmd shell am start -W -n "$COMPONENT" >/dev/null 2>&1 || true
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
adb_cmd shell am start -W -n "$COMPONENT" >/dev/null 2>&1 || true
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
check_eq "SPA back: accepted result logged" "1" "$(logcat_text | grep -c 'backResult id=1 .*result="1".*sameDocument=true' || true)"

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
check_eq "double BACK: two askWeb requests" "2" "$(logcat_text | grep -c 'askWeb id=' || true)"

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
check_eq "timeout: backTimeout logged" "1" "$(logcat_text | grep -c 'backTimeout id=1' || true)"
check_eq "timeout: late result ignored" "1" "$(logcat_text | grep -c 'backResultIgnored id=1 .*not-in-flight' || true)"
check_eq "timeout: queued press ran on new page after commit" "1" "$(fixture_events_count 'nativeBack.*view=home&path=%2Fspa')"
if [ "$(fixture_events_count 'path=/spa ')" -ge 2 ]; then
  pass "timeout: new page loaded at least twice"
else
  fail "timeout: expected /spa to load twice, got $(fixture_events_count 'path=/spa ')"
fi
check_eq "timeout: old slow handler ran only once" "1" "$(fixture_events_count 'nativeBack.*view=secondary')"
check_eq "timeout: app process retained" "$PID3" "$(app_pid)"
BUG_LINE="$(logcat_text | grep 'askWeb id=2' | tail -1 || true)"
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
check_eq "nav-during-back: stale result cancelled" "1" "$(logcat_text | grep -c 'backResult id=1 .*sameDocument=false' || true)"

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
check_eq "503: overlay still visible (not cleared by onPageStarted)" "0" "$(logcat_text | grep -c 'errorOverlay hidden' || true)"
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
adb_cmd shell am start -W -n "$COMPONENT" >/dev/null 2>&1 || true
wait_until "relaunch after process death" is_fg_app 15
wait_cdp_url "relaunch loads fixture page" "$APP_ORIGIN" 15
sleep 1
PID_NEW="$(app_pid)"
check_nonempty "process death: new pid" "$PID_NEW"
check_ne "process death: pid changed" "$PID_DEAD" "$PID_NEW"
check_eq "process death: same task retained" "$TASK_DEAD" "$(app_task_id)"
check_eq "process death: localStorage data retained" "v1" "$(cdp_eval 'localStorage.getItem("gitgitFixtureMarker")')"

# ---------------------------------------------------------------------------
info "11. network isolation: fetch/XHR/img/script to production & canary blocked"
launch_route "$APP_ORIGIN/net-probe" "/net-probe"
wait_cdp_eval_eq "net-probe completes" 'String(window.__netProbe && window.__netProbe.done)' "true" 20
sleep 1
NET_RESULT="$(cdp_eval 'JSON.stringify(window.__netProbe.results)')"
echo "net-probe results: $NET_RESULT"
check_contains "net-probe: same-origin fixture allowed" "$NET_RESULT" '"sameOrigin":"status:204"'
check_contains "net-probe: oauth fixture origin allowed" "$NET_RESULT" '"oauthFixture":"status:204"'
check_contains "net-probe: external fixture origin allowed" "$NET_RESULT" '"externalFixture":"status:204"'
for key in canaryFetch prodAppFetch prodMirrorFetch githubFetch canaryXhr canaryImg canaryScript redirectCanaryImg; do
  check_contains "net-probe: $key blocked" "$NET_RESULT" "\"$key\":\"blocked:"
done
check_eq "net-probe: app-level blocked production/canary requests logged" "7" "$(logcat_text | grep -c 'GITGITDBG blockedRequest' || true)"
check_contains "net-probe: production app fetch logged as blocked" "$(logcat_text)" "blockedRequest https://gitgit.songsong.win/__probe_prod_fetch"
check_contains "net-probe: mirror fetch logged as blocked" "$(logcat_text)" "blockedRequest https://gitgit.pages.dev/__probe_prod_mirror"
check_contains "net-probe: github fetch logged as blocked" "$(logcat_text)" "blockedRequest https://github.com/__probe_github"
check_contains "net-probe: canary XHR logged as blocked" "$(logcat_text)" "blockedRequest http://10.0.2.2:$FIXTURE_PROXY_PORT/__probe_canary_xhr"
check_contains "net-probe: canary img logged as blocked" "$(logcat_text)" "blockedRequest http://10.0.2.2:$FIXTURE_PROXY_PORT/__probe_canary_img.png"
check_contains "net-probe: canary script logged as blocked" "$(logcat_text)" "blockedRequest http://10.0.2.2:$FIXTURE_PROXY_PORT/__probe_canary_script.js"
check_eq "net-probe: zero production hosts reached the proxy" "0" "$(proxy_blocked_count 'gitgit\.songsong\.win|gitgit\.pages\.dev|github\.com')"
if [ "$(proxy_allowed_count)" -gt 0 ]; then
  pass "net-probe: proxy forwarded fixture traffic ($(proxy_allowed_count) requests)"
else
  fail "net-probe: proxy forwarded no fixture traffic (proxy not in path?)"
fi
check_eq "net-probe: fixture received same-origin probe" "1" "$(fixture_events_count 'probe=same-origin')"
check_eq "net-probe: fixture oauth received probe" "1" "$(fixture_events_count 'probe=oauth-fixture')"
check_eq "net-probe: fixture external received probe" "1" "$(fixture_events_count 'probe=external-fixture')"
check_eq "net-probe: canary redirect blocked at proxy (subresource redirect)" "1" "$(proxy_blocked_count '10\.0\.2\.2.*'$FIXTURE_PROXY_PORT)"

info "11b. main-frame redirect to production blocked by app policy"
BEFORE_PROD_BLOCKED="$(proxy_blocked_count 'gitgit\.songsong\.win|gitgit\.pages\.dev|github\.com')"
adb_cmd shell am force-stop "$TEST_PACKAGE" >/dev/null 2>&1 || true
logcat_clear
fixture_reset
adb_cmd shell am start -W -n "$COMPONENT" \
  --es gitgit.test.app "$APP_ORIGIN" \
  --es gitgit.test.oauth "$OAUTH_ORIGIN" \
  --es gitgit.test.external "$EXTERNAL_ORIGIN" \
  --es gitgit.test.start "$APP_ORIGIN/redirect-prod" >/dev/null 2>&1 || true
wait_until "main-frame redirect launch foreground" is_fg_app 15
wait_logcat "main-frame redirect blocked by app policy" "blockedNavigation https://gitgit.songsong.win/__redirect_main_probe" 10
sleep 1
REDIRECT_DOC_URL="$(cdp_eval 'location.href')"
case "$REDIRECT_DOC_URL" in
  *gitgit.songsong.win*|*gitgit.pages.dev*|*github.com*) fail "main-frame redirect: document reached production ($REDIRECT_DOC_URL)" ;;
  *) pass "main-frame redirect: document never landed on production ('$REDIRECT_DOC_URL')" ;;
esac
check_eq "main-frame redirect: app policy logged blocked navigation" "1" "$(logcat_text | grep -c 'blockedNavigation https://gitgit.songsong.win/__redirect_main_probe' || true)"
check_eq "main-frame redirect: zero new production proxy attempts" "$BEFORE_PROD_BLOCKED" "$(proxy_blocked_count 'gitgit\.songsong\.win|gitgit\.pages\.dev|github\.com')"

info "11c. fixture HTTP redirect is allowed"
launch_route "$APP_ORIGIN/redirect-same" "$APP_ORIGIN/spa"
sleep 0.5
check_eq "fixture redirect: reached fixture /spa" "$APP_ORIGIN/spa" "$(cdp_eval 'location.href')"

# ---------------------------------------------------------------------------
info "12. service worker on fixture: SW fetch to production/canary blocked"
for p in "$FIXTURE_APP_PORT" "$FIXTURE_OAUTH_PORT" "$FIXTURE_EXTERNAL_PORT"; do
  adb_cmd reverse "tcp:$p" "tcp:$p" >/dev/null 2>&1 || true
done
SW_APP="http://localhost:$FIXTURE_APP_PORT"
SW_OAUTH="http://localhost:$FIXTURE_OAUTH_PORT"
SW_EXT="http://localhost:$FIXTURE_EXTERNAL_PORT"
adb_cmd shell am force-stop "$TEST_PACKAGE" >/dev/null 2>&1 || true
logcat_clear
fixture_reset
adb_cmd shell am start -W -n "$COMPONENT" \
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
check_contains "SW: production app fetch blocked" "$SW_RESULT" '"prod":"blocked:'
check_contains "SW: production mirror fetch blocked" "$SW_RESULT" '"mirror":"blocked:'
check_contains "SW: github fetch blocked" "$SW_RESULT" '"github":"blocked:'
check_eq "SW: app-level blocked SW requests logged" "1" "$(logcat_text | grep -c "blockedRequest https://gitgit.songsong.win/__sw_prod_fetch" || true)"
check_eq "SW: zero production hosts reached proxy (overall)" "0" "$(proxy_blocked_count 'gitgit\.songsong\.win|gitgit\.pages\.dev|github\.com')"
check_eq "SW: fixture received SW same-origin probe" "1" "$(fixture_events_count 'probe=sw-same-origin')"

# ---------------------------------------------------------------------------
info "13. JavascriptInterface source checks on app / external / OAuth pages"
# App page: source allowed, but test mode blocks external hand-off.
launch_route "$APP_ORIGIN/bridge-app" "/bridge-app"
sleep 1
check_eq "bridge app: openExternal blocked in test mode" "1" "$(logcat_text | grep -c "blockedExternal https://github.com/login/device" || true)"
check_eq "bridge app: stays foreground" "$COMPONENT" "$(fg_component)"

# External fixture page: every sensitive bridge must be rejected.
launch_route "$EXTERNAL_ORIGIN/bridge-probe" "$EXTERNAL_ORIGIN/bridge-probe"
sleep 2
check_eq "bridge external: stays foreground (openSettings rejected)" "$COMPONENT" "$(fg_component)"
for m in setTheme setLanguage openSettings openExternal saveImage; do
  check_eq "bridge external: $m rejected" "1" "$(logcat_text | grep -c "bridgeRejected $m" || true)"
done
check_eq "bridge external: openExternal TEST gate not reached from untrusted page" "0" "$(logcat_text | grep -c 'blockedExternal https://github.com/login/device' || true)"

# OAuth fixture page: same rejection.
launch_route "$OAUTH_ORIGIN/login/bridge-probe" "$OAUTH_ORIGIN/login/bridge-probe"
sleep 2
check_eq "bridge oauth: stays foreground (openSettings rejected)" "$COMPONENT" "$(fg_component)"
for m in setTheme setLanguage openSettings openExternal saveImage; do
  check_eq "bridge oauth: $m rejected" "1" "$(logcat_text | grep -c "bridgeRejected $m" || true)"
done
check_eq "bridge oauth: openExternal TEST gate not reached from untrusted page" "0" "$(logcat_text | grep -c 'blockedExternal https://github.com/login/device' || true)"

# ---------------------------------------------------------------------------
info "14. final zero-production-traffic check"
check_eq "final: zero production hosts in all proxy blocked events" "0" "$(proxy_blocked_count 'gitgit\.songsong\.win|gitgit\.pages\.dev|github\.com')"
check_eq "final: zero production hosts in fixture events/queries" "0" "$(fixture_events_count 'gitgit\.songsong\.win|gitgit\.pages\.dev')"
PROXY_EVENTS="$(curl -fsS --max-time 3 "http://127.0.0.1:$FIXTURE_APP_PORT/__proxy/events" 2>/dev/null || true)"
echo "proxy events: $PROXY_EVENTS"
echo "fixture events total: $(fixture_events_count '.*')"

echo "----"
echo "RESULT: ${PASS_COUNT} passed, ${FAIL_COUNT} failed"
[ "$FAIL_COUNT" -eq 0 ]

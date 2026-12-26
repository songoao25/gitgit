#!/usr/bin/env bash
# Mock negative + ownership regression tests for the fail-closed acceptance
# harness. Pure fake adb + local fixture/canary server; no device, no egress to
# production, no repository writes (build candidate only if missing).
#
# Run:  source /Users/songsong/code/android-env/env.sh
#       NODE=/opt/homebrew/opt/node@24/bin/node bash android/tests/HarnessSafetyTest.sh
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
source "$SCRIPT_DIR/isolation_verdict.sh"
ANDROID_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$ANDROID_DIR/.." && pwd)"
HARNESS="$SCRIPT_DIR/BackgroundRecoveryAdbTest.sh"
CANDIDATE="$ANDROID_DIR/gitgit-1.0.64-test.apk"
RELEASE_APK="$REPO_ROOT/site/download/gitgit-1.0.64.apk"
NODE="${NODE:-node}"
ADMIN_TOKEN="harness-safety-$$"
WORK="$(mktemp -d)"
FIXTURE_PID=""
PASS=0
FAIL=0

cleanup() {
  [ -n "$FIXTURE_PID" ] && kill "$FIXTURE_PID" 2>/dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT

pass() { PASS=$((PASS + 1)); printf 'PASS  %s\n' "$*"; }
fail() { FAIL=$((FAIL + 1)); printf 'FAIL  %s\n' "$*" >&2; }

if [ -z "${ANDROID_HOME:-}" ]; then
  echo "ANDROID_HOME is not set; source android-env/env.sh first" >&2
  exit 2
fi
if [ ! -f "$CANDIDATE" ]; then
  echo "candidate missing; run: bash android/build.sh --test" >&2
  exit 2
fi
CANDIDATE_SHA="$(shasum -a 256 "$CANDIDATE" | awk '{print $1}')"
BUILD_INFO="$(unzip -p "$CANDIDATE" assets/build-info.txt 2>/dev/null)" || {
  echo "candidate lacks assets/build-info.txt; rebuild" >&2; exit 2; }
SOURCE_SHA="$(printf '%s\n' "$BUILD_INFO" | sed -n 's/^source_sha=//p' | head -n 1)"
SOURCE_DIRTY="$(printf '%s\n' "$BUILD_INFO" | sed -n 's/^source_dirty=//p' | head -n 1)"
EXTRA_SOURCE_ENV=()
[ "$SOURCE_DIRTY" = true ] && EXTRA_SOURCE_ENV=(GITGIT_ALLOW_DIRTY_SOURCE=1)

# Start the isolated fixture server once with a known harness admin token.
if ! curl -fsS --max-time 2 -H "x-harness-token: $ADMIN_TOKEN" \
    http://127.0.0.1:8799/__health >/dev/null 2>&1; then
  "$NODE" "$SCRIPT_DIR/fixture-server.mjs" --admin-token "$ADMIN_TOKEN" \
    > "$WORK/fixture.log" 2>&1 &
  FIXTURE_PID=$!
  i=0
  while [ "$i" -lt 24 ]; do
    curl -fsS --max-time 2 -H "x-harness-token: $ADMIN_TOKEN" \
      http://127.0.0.1:8799/__health >/dev/null 2>&1 && break
    sleep 0.25
    i=$((i + 1))
  done
fi
if ! curl -fsS --max-time 2 -H "x-harness-token: $ADMIN_TOKEN" \
    http://127.0.0.1:8799/__health >/dev/null 2>&1; then
  echo "fixture server unavailable for mock tests" >&2
  exit 2
fi

# --- fake adb ---------------------------------------------------------------
cat > "$WORK/fake-adb" <<'FAKE_ADB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$FAKE_ADB_LOG"
SERIAL_FAKE=""
if [ "${1:-}" = "-s" ]; then SERIAL_FAKE="${2:-}"; shift 2; fi
cmd="${1:-}"; shift || true
case "$cmd" in
  get-state)
    [ "${FAKE_GETSTATE_FAIL:-0}" = 1 ] && exit 1
    printf '%s\n' "${FAKE_STATE:-device}" ;;
  emu)
    if [ "${1:-}" = "avd" ] && [ "${2:-}" = "name" ]; then
      printf '%s\nOK\n' "${FAKE_AVD_NAME:-gitgit_test_api35}"
    fi ;;
  shell)
    line="$*"
    case "$line" in
      "settings get global http_proxy")
        if [ -n "${FAKE_SETTINGS_GET_FAIL_ON:-}" ]; then
          countfile="${FAKE_PROXY_FILE}.getcount"
          n=0
          [ -f "$countfile" ] && n="$(cat "$countfile" 2>/dev/null || echo 0)"
          n=$((n + 1))
          printf '%s\n' "$n" > "$countfile"
          [ "$n" = "$FAKE_SETTINGS_GET_FAIL_ON" ] && exit 1
        fi
        if [ -f "$FAKE_PROXY_FILE" ]; then cat "$FAKE_PROXY_FILE";
        else printf '%s\n' "${FAKE_PROXY_INITIAL:-:0}"; fi ;;
      "settings put global http_proxy "*)
        [ "${FAKE_PROXY_PUT_FAIL:-0}" = 1 ] && exit 1
        val="${line#settings put global http_proxy }"
        if [ -n "${FAKE_PROXY_PUT_FAIL_VALUE:-}" ] && [ "$val" = "$FAKE_PROXY_PUT_FAIL_VALUE" ]; then
          exit 1
        fi
        if [ "${FAKE_PROXY_IGNORE_PUT:-0}" != 1 ]; then
          printf '%s\n' "$val" > "$FAKE_PROXY_FILE"
        fi ;;
      "settings delete global http_proxy") rm -f "$FAKE_PROXY_FILE" ;;
      "echo __GITGIT_CLEANUP_PROBE__")
        [ "${FAKE_SHELL_PROBE_FAIL:-0}" = 1 ] && exit 1
        printf '__GITGIT_CLEANUP_PROBE__\n' ;;
      "getprop ro.kernel.qemu") printf '%s\n' "${FAKE_QEMU:-1}" ;;
      "getprop ro.boot.qemu.avd_name") printf '%s\n' "${FAKE_AVD_NAME:-gitgit_test_api35}" ;;
      "command -v nc") printf '/system/bin/nc\n' ;;
      "pm path "*)
        if [ "${FAKE_INSTALLED:-1}" = 1 ]; then
          printf 'package:/data/app/fake/%s/base.apk\n' "${FAKE_PKG:-win.songsong.gitgit.test}"
        fi ;;
      "sha256sum "*)
        [ "${FAKE_SHA_FAIL:-0}" = 1 ] && exit 1
        printf '%s  %s\n' "${FAKE_INSTALLED_SHA:-}" "${line#sha256sum }" ;;
      "dumpsys package "*)
        if [ "${FAKE_DUMPSYS:-ok}" = ok ]; then
          printf '  Package [%s] (fake)\n    versionCode=65 minSdk=26 targetSdk=35\n    versionName=1.0.64\n    flags=[ DEBUGGABLE HAS_CODE ]\n      dataDir=/data/user/0/%s\n' \
            "${FAKE_PKG:-win.songsong.gitgit.test}" "${FAKE_PKG:-win.songsong.gitgit.test}"
        else
          printf '  Package [%s] (fake)\n    flags=[ HAS_CODE ]\n' "${FAKE_PKG:-win.songsong.gitgit.test}"
        fi ;;
      "dumpsys activity activities")
        printf '  topResumedActivity=ActivityRecord{1 u0 %s/.MainActivity t1}\n' "${FAKE_PKG:-win.songsong.gitgit.test}" ;;
      "dumpsys activity recents")
        printf '  * Recent #0: Task{1 #1 type=standard A=win.songsong.gitgit.test}\n    mActivityComponent=win.songsong.gitgit.test/.MainActivity\n' ;;
      "dumpsys power") printf '  mWakefulness=Awake\n' ;;
      "pidof "*)
        if [ "${FAKE_PIDOF_FAIL:-0}" = 1 ]; then
          echo "error: device offline" >&2
          exit 1
        fi
        if [ -f "${FAKE_APP_STATE_FILE:-/nonexistent}" ]; then
          [ "$(cat "$FAKE_APP_STATE_FILE" 2>/dev/null)" = "running" ] && printf '4242\n'
        elif [ "${FAKE_APP_PREEXISTING:-0}" = 1 ]; then
          printf '4242\n'
        fi ;;
      "logcat -c") : ;;
      "logcat -d") printf '%s\n' "${FAKE_LOGCAT:-}" ;;
      "run-as "*" id")
        if [ "${FAKE_RUN_AS_FAIL:-0}" = 1 ]; then echo "run-as: permission denied" >&2; exit 1; fi
        printf 'uid=10209(u0_a209) gid=10209(u0_a209)\n' ;;
      "run-as "*" cat shared_prefs/gitgit.xml")
        if [ "${FAKE_RUN_AS_FAIL:-0}" = 1 ]; then echo "run-as: permission denied" >&2; exit 1; fi
        case "${FAKE_PREFS_MODE:-fixture}" in
          fixture) printf '<?xml version="1.0" encoding="utf-8"?>\n<map>\n<string name="testAppOrigin">%s</string>\n<string name="testOAuthOrigin">%s</string>\n<string name="testExternalOrigin">%s</string>\n</map>\n' \
              "${FAKE_APP_ORIGIN:-http://10.0.2.2:8799}" \
              "${FAKE_OAUTH_ORIGIN:-http://10.0.2.2:8800}" \
              "${FAKE_EXTERNAL_ORIGIN:-http://10.0.2.2:8801}" ;;
          absent) echo "cat: shared_prefs/gitgit.xml: No such file or directory" >&2; exit 1 ;;
          raw) printf '%s\n' "${FAKE_PREFS_RAW:-}" ;;
          *) echo "cat: shared_prefs/gitgit.xml: Permission denied" >&2; exit 1 ;;
        esac ;;
      "am start "*)
        [ -n "${FAKE_APP_STATE_FILE:-}" ] && printf 'running\n' > "$FAKE_APP_STATE_FILE"
        : ;;
      "am force-stop "*)
        if [ "${FAKE_FORCE_STOP_STUCK:-0}" != 1 ] && [ -n "${FAKE_APP_STATE_FILE:-}" ]; then
          printf 'stopped\n' > "$FAKE_APP_STATE_FILE"
        fi ;;
      "am kill "*|"input "*|"wm dismiss"*|"uiautomator"*) : ;;
      *"printf 'GET "*)
        case "$line" in
          *__health*)
            if [ "${FAKE_PROBE_FIXTURE_FAIL:-0}" = 1 ]; then exit 1; fi
            printf 'HTTP/1.1 200 OK\r\ncontent-type: application/json\r\n\r\n{"ok":true,"role":"app"}\n' ;;
          *__direct_canary_probe*)
            mode="${FAKE_DIRECT_PROBE_MODE:-}"
            if [ -z "$mode" ]; then
              if [ "${FAKE_DIRECT_CANARY_LEAK:-0}" = 1 ]; then mode=leak; else mode=blocked; fi
            fi
            case "$mode" in
              leak) printf 'HTTP/1.1 200 OK\r\n\r\ncanary reached\n__GITGIT_DIRECT_NC_RC=0\n' ;;
              empty) printf '\n__GITGIT_DIRECT_NC_RC=1\n' ;;
              nc-fail) printf "nc: invalid option -- 'w'\n__GITGIT_DIRECT_NC_RC=1\n" ;;
              no-marker) printf 'partial output without rc marker\n' ;;
              adb-fail) echo "error: device offline" >&2; exit 1 ;;
              *) printf 'nc: connect to 10.0.2.2 port 8898 failed: Connection refused\n__GITGIT_DIRECT_NC_RC=1\n' ;;
            esac ;;
          *8898*|*canary.invalid*)
            if [ "${FAKE_PROXY_CANARY_LEAK:-0}" = 1 ]; then
              printf 'HTTP/1.1 200 OK\r\n\r\ncanary reached\n'
            else
              printf 'HTTP/1.1 403 Forbidden\r\n\r\nblocked by fixture proxy\n'
            fi ;;
          *) printf 'HTTP/1.1 403 Forbidden\r\n\r\nblocked\n' ;;
        esac ;;
      *) : ;;
    esac ;;
  exec-out)
    if [ "${1:-}" = "cat" ]; then cat "${FAKE_INSTALLED_APK:-$CANDIDATE}"; fi ;;
  forward)
    sub="${1:-}"; shift || true
    case "$sub" in
      --list) [ -f "$FAKE_FWD_LIST" ] && cat "$FAKE_FWD_LIST" ;;
      tcp:*)
        [ "${FAKE_FORWARD_FAIL:-0}" = 1 ] && exit 1
        local_port="${sub#tcp:}"
        target="${1:-}"
        printf '%s tcp:%s %s\n' "${SERIAL_FAKE:-emulator-5556}" "$local_port" "$target" >> "$FAKE_FWD_LIST" ;;
      --remove)
        port="${2#tcp:}"
        if [ -f "$FAKE_FWD_LIST" ]; then
          grep -v " tcp:$port " "$FAKE_FWD_LIST" > "$FAKE_FWD_LIST.tmp" || true
          mv "$FAKE_FWD_LIST.tmp" "$FAKE_FWD_LIST"
        fi ;;
    esac ;;
  reverse)
    sub="${1:-}"; shift || true
    case "$sub" in
      --list) [ -f "$FAKE_REV_LIST" ] && cat "$FAKE_REV_LIST" ;;
      tcp:*)
        [ "${FAKE_REVERSE_FAIL:-0}" = 1 ] && exit 1
        printf 'host tcp:%s device tcp:%s\n' "${sub#tcp:}" "${sub#tcp:}" >> "$FAKE_REV_LIST" ;;
      --remove)
        port="${2#tcp:}"
        if [ -f "$FAKE_REV_LIST" ]; then
          grep -v "tcp:$port " "$FAKE_REV_LIST" > "$FAKE_REV_LIST.tmp" || true
          mv "$FAKE_REV_LIST.tmp" "$FAKE_REV_LIST"
        fi ;;
    esac ;;
  *) : ;;
esac
FAKE_ADB
chmod +x "$WORK/fake-adb"

LAUNCH_RE='am start|am force-stop|am kill|input keyevent|input tap|wm dismiss|uiautomator'
# Simpler single-run function returning rc + globals.
run_harness() {
  local name="$1"; shift
  local args=() envs=() reading_env=0
  for a in "$@"; do
    if [ "$a" = "--env" ]; then reading_env=1; continue; fi
    if [ "$reading_env" = 1 ]; then envs+=("$a"); else args+=("$a"); fi
  done
  local log="$WORK/$name.adb.log" out="$WORK/$name.out" proxy="$WORK/$name.proxy"
  local fwd="$WORK/$name.fwd" rev="$WORK/$name.rev" state="$WORK/$name.appstate"
  : > "$log"; : > "$fwd"; : > "$rev"; rm -f "$state" "$proxy.getcount"
  printf '%s\n' "${PROXY_SEED:-:0}" > "$proxy"
  [ -n "${FWD_SEED:-}" ] && printf '%s\n' "$FWD_SEED" > "$fwd"
  [ -n "${REV_SEED:-}" ] && printf '%s\n' "$REV_SEED" > "$rev"
  env ADB="$WORK/fake-adb" FAKE_ADB_LOG="$log" \
      GITGIT_FIXTURE_AUTOSTART=0 GITGIT_FIXTURE_ADMIN_TOKEN="$ADMIN_TOKEN" \
      GITGIT_CANDIDATE_APK="$CANDIDATE" \
      FAKE_INSTALLED_APK="$CANDIDATE" FAKE_INSTALLED_SHA="$CANDIDATE_SHA" \
      FAKE_PROXY_FILE="$proxy" FAKE_FWD_LIST="$fwd" FAKE_REV_LIST="$rev" \
      FAKE_APP_STATE_FILE="$state" \
      ${EXTRA_SOURCE_ENV[@]+"${EXTRA_SOURCE_ENV[@]}"} ${envs[@]+"${envs[@]}"} \
      bash "$HARNESS" "${args[@]}" > "$out" 2>&1
  RC=$?
  OUT="$out"; LOG="$log"; PROXY_FILE="$proxy"; FWD_FILE="$fwd"; REV_FILE="$rev"
}

start_harness_bg() {
  local name="$1"; shift
  local args=() envs=() reading_env=0
  for a in "$@"; do
    if [ "$a" = "--env" ]; then reading_env=1; continue; fi
    if [ "$reading_env" = 1 ]; then envs+=("$a"); else args+=("$a"); fi
  done
  local log="$WORK/$name.adb.log" out="$WORK/$name.out" proxy="$WORK/$name.proxy"
  local fwd="$WORK/$name.fwd" rev="$WORK/$name.rev" state="$WORK/$name.appstate"
  : > "$log"; : > "$fwd"; : > "$rev"; rm -f "$state" "$proxy.getcount"
  printf '%s\n' "${PROXY_SEED:-:0}" > "$proxy"
  env ADB="$WORK/fake-adb" FAKE_ADB_LOG="$log" \
      GITGIT_FIXTURE_AUTOSTART=0 GITGIT_FIXTURE_ADMIN_TOKEN="$ADMIN_TOKEN" \
      GITGIT_CANDIDATE_APK="$CANDIDATE" \
      FAKE_INSTALLED_APK="$CANDIDATE" FAKE_INSTALLED_SHA="$CANDIDATE_SHA" \
      FAKE_PROXY_FILE="$proxy" FAKE_FWD_LIST="$fwd" FAKE_REV_LIST="$rev" \
      FAKE_APP_STATE_FILE="$state" \
      ${EXTRA_SOURCE_ENV[@]+"${EXTRA_SOURCE_ENV[@]}"} ${envs[@]+"${envs[@]}"} \
      bash "$HARNESS" "${args[@]}" > "$out" 2>&1 &
  BG_PID=$!
  BG_LOG="$log"; BG_OUT="$out"; BG_PROXY="$proxy"; BG_FWD="$fwd"; BG_REV="$rev"
}

assert_no_launch() {
  local name="$1"
  if grep -qE "$LAUNCH_RE" "$LOG"; then
    fail "$name: issued APK launch/device mutation commands: $(grep -E "$LAUNCH_RE" "$LOG" | head -2 | tr '\n' ';')"
  else
    pass "$name: zero APK launch/UI mutation commands"
  fi
}
assert_explicit_serial() {
  local name="$1"
  if grep -qvE '^-s [^ ]+ ' "$LOG"; then
    fail "$name: adb invoked without explicit -s SERIAL"
  else
    pass "$name: all adb calls use explicit -s SERIAL"
  fi
}

echo "== preflight: static / device / APK / source binding"
# run_case above always supplies --serial; use explicit negative invocations below
run_harness no_serial --preflight-only --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE"
[ "$RC" -ne 0 ] && pass "no_serial: rejected (rc=$RC)" || fail "no_serial: accepted"
assert_no_launch no_serial
run_harness prod_package_env --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env PACKAGE=win.songsong.gitgit
[ "$RC" -ne 0 ] && pass "prod_package_env: rejected" || fail "prod_package_env: accepted"
assert_no_launch prod_package_env
run_harness missing_avd --preflight-only --serial emulator-5556 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE"
[ "$RC" -ne 0 ] && pass "missing_avd: rejected" || fail "missing_avd: accepted"
run_harness generic_avd --preflight-only --serial emulator-5556 --avd Pixel_7_API_35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE"
[ "$RC" -ne 0 ] && pass "generic_avd: rejected" || fail "generic_avd: accepted"
run_harness missing_candidate --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk /nonexistent/test.apk
[ "$RC" -ne 0 ] && pass "missing_candidate: rejected" || fail "missing_candidate: accepted"
run_harness source_sha_mismatch --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha 0000000000000000000000000000000000000000 --candidate-apk "$CANDIDATE"
[ "$RC" -ne 0 ] && pass "source_sha_mismatch: rejected" || fail "source_sha_mismatch: accepted"
run_harness fixture_prod_host --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FIXTURE_HOST=gitgit.songsong.win
[ "$RC" -ne 0 ] && pass "fixture_prod_host: rejected" || fail "fixture_prod_host: accepted"
run_harness physical_device --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_QEMU=0
[ "$RC" -ne 0 ] && pass "physical_device: rejected" || fail "physical_device: accepted"
run_harness avd_mismatch --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_AVD_NAME=gitgit_other_api35
[ "$RC" -ne 0 ] && pass "avd_mismatch: rejected" || fail "avd_mismatch: accepted"
run_harness package_missing --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_INSTALLED=0
[ "$RC" -ne 0 ] && pass "package_missing: rejected" || fail "package_missing: accepted"
run_harness hash_mismatch --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_INSTALLED_SHA=deadbeef
[ "$RC" -ne 0 ] && pass "hash_mismatch: rejected" || fail "hash_mismatch: accepted"
run_harness not_debuggable --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_DUMPSYS=nodebug
[ "$RC" -ne 0 ] && pass "not_debuggable: rejected" || fail "not_debuggable: accepted"
run_harness candidate_release --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$RELEASE_APK"
[ "$RC" -ne 0 ] && pass "candidate_release: rejected" || fail "candidate_release: accepted"
for c in prod_origin wrong_port; do
  if [ "$c" = prod_origin ]; then raw='<map><string name="testAppOrigin">https://gitgit.songsong.win</string></map>';
  else raw='<map><string name="testAppOrigin">http://10.0.2.2:9999</string><string name="testOAuthOrigin">http://10.0.2.2:8800</string><string name="testExternalOrigin">http://10.0.2.2:8801</string></map>'; fi
  run_harness "prefs_$c" --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_PREFS_MODE=raw --env "FAKE_PREFS_RAW=$raw"
  [ "$RC" -ne 0 ] && pass "prefs_$c: rejected" || fail "prefs_$c: accepted"
  assert_no_launch "prefs_$c"
done

echo "== preflight: reviewer config counterexamples (wrong key / missing / duplicate / swapped)"
for case_name in wrong_key_missing_key duplicate_key swapped_values malformed_xml read_error; do
  case "$case_name" in
    wrong_key_missing_key) raw='<map><string name="testOAuthOrigin">http://10.0.2.2:8799</string><string name="testAppOrigin">http://10.0.2.2:9999</string><string name="testExternalOrigin">http://10.0.2.2:8801</string></map>' ;;
    duplicate_key) raw='<map><string name="testAppOrigin">http://10.0.2.2:9999</string><string name="testAppOrigin">http://10.0.2.2:8799</string><string name="testOAuthOrigin">http://10.0.2.2:8800</string><string name="testExternalOrigin">http://10.0.2.2:8801</string></map>' ;;
    swapped_values) raw='<map><string name="testAppOrigin">http://10.0.2.2:8800</string><string name="testOAuthOrigin">http://10.0.2.2:8799</string><string name="testExternalOrigin">http://10.0.2.2:8801</string></map>' ;;
    malformed_xml) raw='<map><string name="testAppOrigin">http://10.0.2.2:8799</string>' ;;
    read_error) raw='' ;;
  esac
  if [ "$case_name" = read_error ]; then
    run_harness "prefs_$case_name" --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_RUN_AS_FAIL=1
  else
    run_harness "prefs_$case_name" --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_PREFS_MODE=raw --env "FAKE_PREFS_RAW=$raw"
  fi
  if [ "$RC" -ne 0 ]; then pass "prefs_$case_name: rejected"; else fail "prefs_$case_name: accepted (counterexample regressed)"; fi
  assert_no_launch "prefs_$case_name"
done
run_harness valid_preflight_empty --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_PREFS_MODE=absent
[ "$RC" -eq 0 ] && pass "valid_preflight_empty: accepted absent prefs" || fail "valid_preflight_empty: rejected: $(tail -3 "$OUT")"
assert_no_launch valid_preflight_empty

echo "== setup gate: proxy/readback/device-canary/direct-egress failures abort before APK launch"
SETUP_ARGS="--setup-check-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha $SOURCE_SHA --candidate-apk $CANDIDATE"
# shellcheck disable=SC2086
setup_case() {
  local name="$1" expect_rc="$2"; shift 2
  # shellcheck disable=SC2086
  run_harness "$name" $SETUP_ARGS "$@"
  if [ "$expect_rc" = 0 ]; then
    [ "$RC" -eq 0 ] && pass "$name: rc=0" || fail "$name: expected rc=0, got $RC: $(tail -5 "$OUT")"
  else
    [ "$RC" -ne 0 ] && pass "$name: aborted rc=$RC" || fail "$name: expected abort, got rc=0"
    assert_no_launch "$name"
  fi
}
setup_case proxy_put_fail 1 --env FAKE_PROXY_PUT_FAIL=1
setup_case proxy_readback_mismatch 1 --env FAKE_PROXY_IGNORE_PUT=1 --env FAKE_PROXY_INITIAL=:0
setup_case device_probe_fixture_fail 1 --env FAKE_PROBE_FIXTURE_FAIL=1
setup_case device_probe_canary_leak 1 --env FAKE_PROXY_CANARY_LEAK=1
setup_case direct_canary_leak 1 --env FAKE_DIRECT_CANARY_LEAK=1
setup_case direct_probe_empty 1 --env FAKE_DIRECT_PROBE_MODE=empty
setup_case direct_probe_nc_fail 1 --env FAKE_DIRECT_PROBE_MODE=nc-fail
setup_case direct_probe_no_marker 1 --env FAKE_DIRECT_PROBE_MODE=no-marker
setup_case direct_probe_adb_fail 1 --env FAKE_DIRECT_PROBE_MODE=adb-fail
setup_case direct_probe_blocked_valid 0
if grep -q 'state=blocked' "$OUT" && grep -q 'not a complete security-isolation pass' "$OUT"; then
  pass "direct_probe_blocked_valid: explicit deny classified blocked but still not a complete security pass"
else
  fail "direct_probe_blocked_valid: missing blocked classification or caveat: $(tail -4 "$OUT")"
fi
setup_case unowned_app_probe_fail 1 --env FAKE_APP_PREEXISTING=1 --env FAKE_DIRECT_PROBE_MODE=empty
if grep -qE 'am start|am force-stop' "$LOG"; then
  fail "unowned_app_probe_fail: touched pre-existing/unowned test app (force-stop/start present)"
else
  pass "unowned_app_probe_fail: unowned pre-existing app not touched"
fi
if [ "$(cat "$PROXY_FILE")" = ":0" ]; then
  pass "unowned_app_probe_fail: previous proxy restored after unowned app"
else
  fail "unowned_app_probe_fail: previous proxy not restored (got '$(cat "$PROXY_FILE")')"
fi
# valid setup run with a pre-existing unrelated forward/reverse + proxy, then
# verify requirements are restored and unrelated mappings are untouched.
PROXY_SEED="10.0.2.2:1234"
FWD_SEED="emulator-5556 tcp:9555 localabstract:foreign-cdp"
REV_SEED="host tcp:9555 device tcp:9555"
run_harness valid_setup_restore $SETUP_ARGS --env FAKE_DIRECT_CANARY_LEAK=0
if [ "$RC" -eq 0 ]; then pass "valid_setup_restore: rc=0"; else fail "valid_setup_restore: rc=$RC: $(tail -5 "$OUT")"; fi
# Capture pre-seeded mappings from files written by fake adb? Seed via run env not supported; check cleanup restored proxy.
if grep -q 'settings put global http_proxy 10.0.2.2:1234' "$LOG"; then
  pass "valid_setup_restore: previous proxy 10.0.2.2:1234 restored"
else
  fail "valid_setup_restore: previous proxy was not restored"
fi
assert_no_launch valid_setup_restore
if grep -q 'tcp:9555' "$FWD_FILE" && grep -q 'tcp:9555' "$REV_FILE"; then
  pass "valid_setup_restore: pre-existing unrelated forward/reverse mappings untouched"
else
  fail "valid_setup_restore: removed a pre-existing unrelated mapping"
fi
run_harness fixture_only_direct_leak --setup-check-only --fixture-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_DIRECT_CANARY_LEAK=1
[ "$RC" -eq 0 ] && pass "fixture_only_direct_leak: allowed in fixture-only mode (explicit non-isolation)" || fail "fixture_only_direct_leak: rc=$RC: $(tail -3 "$OUT")"
assert_no_launch fixture_only_direct_leak
if grep -q 'state=reachable' "$OUT" && grep -q 'fixture-only; NOT a security-isolation pass' "$OUT"; then
  pass "fixture_only_direct_leak: reachable recorded and labelled non-security fixture-only"
else
  fail "fixture_only_direct_leak: missing reachable state or non-security label: $(tail -4 "$OUT")"
fi
for mode in empty nc-fail; do
  run_harness "fixture_only_probe_${mode}" --setup-check-only --fixture-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env "FAKE_DIRECT_PROBE_MODE=$mode"
  if [ "$RC" -eq 0 ] && grep -q 'state=probe-failed' "$OUT" \
      && grep -q 'fixture-only; NOT a security-isolation pass' "$OUT"; then
    pass "fixture_only_probe_${mode}: inconclusive probe kept fixture-only/non-security"
  else
    fail "fixture_only_probe_${mode}: rc=$RC or wrong state/label: $(tail -4 "$OUT")"
  fi
  assert_no_launch "fixture_only_probe_${mode}"
done

echo "== isolation verdict helper: fixture-only always non-security; IPv4 deny never complete"
lbl="$(isolation_verdict_label 1 blocked)"
case "$lbl" in *"fixture-only; NOT a security-isolation pass"*) pass "verdict: fixture-only blocked is non-security" ;; *) fail "verdict: fixture-only blocked label '$lbl'" ;; esac
lbl="$(isolation_verdict_label 1 probe-failed)"
case "$lbl" in *"fixture-only; NOT a security-isolation pass"*) pass "verdict: fixture-only probe-failed is non-security" ;; *) fail "verdict: fixture-only probe-failed label '$lbl'" ;; esac
lbl="$(isolation_verdict_label 0 blocked)"
if printf '%s' "$lbl" | grep -q 'not a complete security-isolation pass' \
    && printf '%s' "$lbl" | grep -q 'DNS/IPv6/HTTPS/UDP'; then
  pass "verdict: IPv4 blocked is caveated incomplete"
else
  fail "verdict: IPv4 blocked label '$lbl'"
fi
lbl="$(isolation_verdict_label 0 probe-failed)"
case "$lbl" in *"not confirmed"*"NOT isolated"*) pass "verdict: probe failure not isolated" ;; *) fail "verdict: probe-failed label '$lbl'" ;; esac

echo "== cleanup: owned app stopped+confirmed BEFORE proxy restore; stuck stop retains proxy"
cleanup_signal_case() {
  local name="$1" mode="$2"
  local extra=()
  case "$mode" in
    stuck) extra=(--env FAKE_FORCE_STOP_STUCK=1) ;;
    pidof-fail) extra=(--env FAKE_PIDOF_FAIL=1) ;;
    probe-fail) extra=(--env FAKE_SHELL_PROBE_FAIL=1) ;;
  esac
  PROXY_SEED="10.0.2.2:1234"
  start_harness_bg "$name" --fixture-only --affected-only \
    --serial emulator-5556 --avd gitgit_test_api35 \
    --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" \
    --env TIMEOUT_SECONDS=1 --env FAKE_FORWARD_FAIL=1 \
    ${extra[@]+"${extra[@]}"}
  local i=0
  while [ "$i" -lt 100 ] && ! grep -q 'am start' "$BG_LOG" 2>/dev/null; do
    sleep 0.1
    i=$((i + 1))
  done
  if ! grep -q 'am start' "$BG_LOG" 2>/dev/null; then
    fail "$name: fake harness never reached APK launch: $(tail -5 "$BG_OUT")"
    kill "$BG_PID" 2>/dev/null || true
    wait "$BG_PID" 2>/dev/null || true
    return
  fi
  kill -TERM "$BG_PID" 2>/dev/null || true
  ( sleep 12; kill -KILL "$BG_PID" 2>/dev/null || true ) &
  local killer=$!
  wait "$BG_PID" 2>/dev/null
  local rc=$?
  kill "$killer" 2>/dev/null || true
  wait "$killer" 2>/dev/null || true
  local am_line fs_line ps_line
  am_line="$(grep -n 'am start' "$BG_LOG" | head -n 1 | cut -d: -f1)"
  fs_line="$(grep -n 'am force-stop' "$BG_LOG" | tail -n 1 | cut -d: -f1)"
  ps_line="$(grep -n 'settings put global http_proxy 10.0.2.2:1234' "$BG_LOG" | tail -n 1 | cut -d: -f1)"
  if [ "$rc" -ne 0 ]; then
    pass "$name: abnormal-exit run ended non-zero (rc=$rc)"
  else
    fail "$name: abnormal-exit run unexpectedly succeeded"
  fi
  if [ "$mode" != normal ]; then
    if grep -q 'CLEANUP BLOCKED: owned win.songsong.gitgit.test still running' "$BG_OUT"; then
      pass "$name: stuck app stop reported CLEANUP BLOCKED"
    else
      fail "$name: missing CLEANUP BLOCKED output: $(tail -6 "$BG_OUT")"
    fi
    if [ "$(cat "$BG_PROXY")" = "10.0.2.2:8899" ]; then
      pass "$name: proxy retained while app still running"
    else
      fail "$name: proxy was not retained (got '$(cat "$BG_PROXY")')"
    fi
    if grep -q 'settings put global http_proxy 10.0.2.2:1234' "$BG_LOG"; then
      fail "$name: restored previous proxy despite unconfirmed app stop"
    else
      pass "$name: previous proxy not restored while app may be running"
    fi
  else
    if grep -q 'owned win.songsong.gitgit.test confirmed stopped before proxy/resource restore' "$BG_OUT"; then
      pass "$name: owned app stop confirmed before restore"
    else
      fail "$name: stop-before-restore log missing: $(tail -8 "$BG_OUT")"
    fi
    if [ -n "$am_line" ] && [ -n "$fs_line" ] && [ "$fs_line" -gt "$am_line" ] \
        && [ -n "$ps_line" ] && [ "$ps_line" -gt "$fs_line" ]; then
      pass "$name: force-stop/log order start < stop < previous-proxy restore"
    else
      fail "$name: wrong cleanup order (am=$am_line fs=$fs_line ps=$ps_line)"
    fi
    if [ "$(cat "$BG_PROXY")" = "10.0.2.2:1234" ]; then
      pass "$name: previous proxy restored after confirmed stop"
    else
      fail "$name: previous proxy not restored (got '$(cat "$BG_PROXY")')"
    fi
  fi
}
cleanup_signal_case cleanup_owned_app normal
cleanup_signal_case cleanup_app_force_stop_stuck stuck
cleanup_signal_case cleanup_app_pidof_error pidof-fail
cleanup_signal_case cleanup_app_adb_probe_fail probe-fail

echo "== cleanup: proxy restore command/readback failure is BLOCKED, not success"
PROXY_SEED="10.0.2.2:1234"
run_harness cleanup_proxy_readback_fail --setup-check-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_SETTINGS_GET_FAIL_ON=3
if [ "$RC" -ne 0 ] && grep -q 'CLEANUP BLOCKED: proxy restore readback failed' "$OUT" \
    && [ "$(cat "$PROXY_FILE")" = "10.0.2.2:1234" ]; then
  pass "cleanup_proxy_readback_fail: readback error blocks cleanup (rc=$RC)"
else
  fail "cleanup_proxy_readback_fail: rc=$RC proxy='$(cat "$PROXY_FILE")' out=$(tail -5 "$OUT")"
fi
assert_no_launch cleanup_proxy_readback_fail
PROXY_SEED="null"
run_harness cleanup_proxy_unset_readback_fail --setup-check-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_SETTINGS_GET_FAIL_ON=3
if [ "$RC" -ne 0 ] && grep -q 'CLEANUP BLOCKED: proxy restore readback failed' "$OUT"; then
  pass "cleanup_proxy_unset_readback_fail: empty readback only accepted with rc=0 (rc=$RC)"
else
  fail "cleanup_proxy_unset_readback_fail: rc=$RC out=$(tail -5 "$OUT")"
fi
assert_no_launch cleanup_proxy_unset_readback_fail
PROXY_SEED="10.0.2.2:1234"
run_harness cleanup_proxy_put_fail --setup-check-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE" --env FAKE_PROXY_PUT_FAIL_VALUE=10.0.2.2:1234
if [ "$RC" -ne 0 ] && grep -q 'CLEANUP BLOCKED: proxy restore command failed' "$OUT" \
    && [ "$(cat "$PROXY_FILE")" = "10.0.2.2:8899" ]; then
  pass "cleanup_proxy_put_fail: failed previous-proxy write blocks cleanup (rc=$RC)"
else
  fail "cleanup_proxy_put_fail: rc=$RC proxy='$(cat "$PROXY_FILE")' out=$(tail -5 "$OUT")"
fi
assert_no_launch cleanup_proxy_put_fail
unset PROXY_SEED

echo "== preflight-only valid case (must not mutate device)"
run_harness valid_preflight_only --preflight-only --serial emulator-5556 --avd gitgit_test_api35 --source-sha "$SOURCE_SHA" --candidate-apk "$CANDIDATE"
[ "$RC" -eq 0 ] && pass "valid_preflight_only: rc=0" || fail "valid_preflight_only: rc=$RC: $(tail -3 "$OUT")"
assert_no_launch valid_preflight_only
if grep -qE 'settings (put|delete)|forward (tcp|--remove)|reverse (tcp|--remove)|am start' "$LOG"; then
  fail "valid_preflight_only: issued device mutation command(s)"
else
  pass "valid_preflight_only: zero device mutations"
fi

echo "== static: device suite never targets production hostnames"
if grep -nE 'gitgit\.songsong\.win|gitgit\.pages\.dev|github\.com' "$SCRIPT_DIR/fixture-server.mjs" "$SCRIPT_DIR/BackgroundRecoveryAdbTest.sh" >/dev/null; then
  fail "device suite still contains production hostname targets"
else
  pass "device suite contains no production hostname targets"
fi

echo "----"
echo "HarnessSafetyTest: ${PASS} passed, ${FAIL} failed"
[ "$FAIL" -eq 0 ]

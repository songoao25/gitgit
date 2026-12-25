#!/usr/bin/env bash
# Mock negative regression tests for the fail-closed acceptance harness.
#
# Uses a fake adb (no device, no production access) to prove that
# BackgroundRecoveryAdbTest.sh aborts with ZERO mutating device commands when
# any prerequisite is missing or wrong: no serial, production package, generic
# AVD, physical device, AVD mismatch, missing/mismatched/release APK, wrong
# fixture origin, dead fixture server, or poisoned prefs. Also proves a valid
# --preflight-only run passes without mutating the device.
#
# Run:  source /Users/songsong/code/android-env/env.sh
#       bash android/tests/HarnessSafetyTest.sh
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ANDROID_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$ANDROID_DIR/.." && pwd)"
HARNESS="$SCRIPT_DIR/BackgroundRecoveryAdbTest.sh"
CANDIDATE_DEFAULT="$ANDROID_DIR/gitgit-1.0.64-test.apk"
RELEASE_APK="$REPO_ROOT/site/download/gitgit-1.0.64.apk"
NODE="${NODE:-node}"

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
if [ ! -f "$CANDIDATE_DEFAULT" ]; then
  echo "building test candidate first..."
  (cd "$ANDROID_DIR" && bash build.sh --test >/dev/null) || { echo "build failed" >&2; exit 2; }
fi
CANDIDATE_SHA="$(shasum -a 256 "$CANDIDATE_DEFAULT" | awk '{print $1}')"

# Ensure the isolated fixture server is up once for the valid/positive cases.
if ! curl -fsS --max-time 2 http://127.0.0.1:8799/__health >/dev/null 2>&1; then
  "$NODE" "$SCRIPT_DIR/fixture-server.mjs" > "$WORK/fixture.log" 2>&1 &
  FIXTURE_PID=$!
  i=0
  while [ "$i" -lt 24 ]; do
    curl -fsS --max-time 2 http://127.0.0.1:8799/__health >/dev/null 2>&1 && break
    sleep 0.25
    i=$((i + 1))
  done
fi
if ! curl -fsS --max-time 2 http://127.0.0.1:8799/__health >/dev/null 2>&1; then
  echo "fixture server unavailable for mock tests" >&2
  exit 2
fi

# --- fake adb ---------------------------------------------------------------
cat > "$WORK/fake-adb" <<'FAKE_ADB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$FAKE_ADB_LOG"
if [ "${1:-}" = "-s" ]; then shift 2; fi
cmd="${1:-}"; shift || true
case "$cmd" in
  get-state) printf '%s\n' "${FAKE_STATE:-device}" ;;
  emu)
    if [ "${1:-}" = "avd" ] && [ "${2:-}" = "name" ]; then
      printf '%s\nOK\n' "${FAKE_AVD_NAME:-gitgit_test_api35}"
    fi ;;
  shell)
    sub="${1:-}"; shift || true
    case "$sub" in
      getprop)
        case "${1:-}" in
          ro.kernel.qemu) printf '%s\n' "${FAKE_QEMU:-1}" ;;
          ro.boot.qemu.avd_name) printf '%s\n' "${FAKE_AVD_NAME:-gitgit_test_api35}" ;;
          *) printf '\n' ;;
        esac ;;
      pm)
        if [ "${1:-}" = "path" ] && [ "${FAKE_INSTALLED:-1}" = 1 ]; then
          printf 'package:/data/app/fake/%s/base.apk\n' "${FAKE_PKG:-win.songsong.gitgit.test}"
        fi ;;
      sha256sum) printf '%s  %s\n' "${FAKE_INSTALLED_SHA:-}" "${1:-}" ;;
      dumpsys)
        if [ "${FAKE_DUMPSYS:-ok}" = ok ]; then
          printf '  Package [%s] (fake)\n    versionCode=65 minSdk=26 targetSdk=35\n    versionName=1.0.64\n    flags=[ DEBUGGABLE HAS_CODE ]\n      dataDir=/data/user/0/%s\n' \
            "${FAKE_PKG:-win.songsong.gitgit.test}" "${FAKE_PKG:-win.songsong.gitgit.test}"
        else
          printf '  Package [%s] (fake)\n    flags=[ HAS_CODE ]\n' "${FAKE_PKG:-win.songsong.gitgit.test}"
        fi ;;
      run-as)
        case "${FAKE_PREFS_MODE:-fixture}" in
          fixture)
            cat <<EOF
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <string name="testExternalOrigin">${FAKE_EXTERNAL_ORIGIN:-http://10.0.2.2:8801}</string>
    <string name="testOAuthOrigin">${FAKE_OAUTH_ORIGIN:-http://10.0.2.2:8800}</string>
    <string name="testAppOrigin">${FAKE_APP_ORIGIN:-http://10.0.2.2:8799}</string>
</map>
EOF
            ;;
          empty) : ;;
          raw) printf '%s\n' "${FAKE_PREFS_RAW:-}" ;;
        esac ;;
      *) : ;;
    esac ;;
  exec-out)
    if [ "${1:-}" = "cat" ]; then cat "${FAKE_INSTALLED_APK:-}"; fi ;;
  *) : ;;
esac
FAKE_ADB
chmod +x "$WORK/fake-adb"

MUTATION_RE='input keyevent|KEYCODE_|wm dismiss|am force-stop|am start|am kill|settings put|settings get|input tap|uiautomator|forward tcp|reverse tcp|install |uninstall |pm clear|monkey'

# run_case <name> <expect:fail|ok> <args-string> [env assignments...]
run_case() {
  local name="$1" expect="$2" args="$3"; shift 3
  local log="$WORK/$name.adb.log" out="$WORK/$name.out" rc
  : > "$log"
  env ADB="$WORK/fake-adb" FAKE_ADB_LOG="$log" \
      GITGIT_FIXTURE_AUTOSTART=0 \
      GITGIT_CANDIDATE_APK="$CANDIDATE_DEFAULT" \
      FAKE_INSTALLED_APK="$CANDIDATE_DEFAULT" \
      FAKE_INSTALLED_SHA="$CANDIDATE_SHA" \
      "$@" \
      bash "$HARNESS" $args --preflight-only > "$out" 2>&1
  rc=$?
  local label="$name"
  if [ "$expect" = fail ]; then
    if [ "$rc" -ne 0 ]; then pass "$label: rejected (rc=$rc)"; else fail "$label: expected rejection, got rc=0"; fi
  else
    if [ "$rc" -eq 0 ]; then pass "$label: accepted preflight (rc=0)"; else fail "$label: expected rc=0, got $rc: $(tail -3 "$out")"; fi
  fi
  if grep -qE "$MUTATION_RE" "$log"; then
    fail "$label: issued mutating device command(s): $(grep -E "$MUTATION_RE" "$log" | head -2 | tr '\n' ';')"
  else
    pass "$label: zero mutating commands"
  fi
  if [ "$(wc -l < "$log" | tr -d ' ')" -gt 0 ] && grep -qv '^-s ' "$log"; then
    fail "$label: adb invoked without explicit -s SERIAL"
  fi
  if grep -qE 'win\.songsong\.gitgit( |$|/)' "$log"; then
    fail "$label: touched production package in adb calls"
  fi
}

BASE_ARGS="--serial emulator-5556 --avd gitgit_test_api35"
VALID_ENV=(FAKE_PREFS_MODE=fixture)

echo "== static / reviewer reproduction cases"
run_case no_serial fail "--avd gitgit_test_api35"
run_case prod_package_env fail "$BASE_ARGS" PACKAGE=win.songsong.gitgit FAKE_PREFS_MODE=fixture
run_case missing_avd fail "--serial emulator-5556"
run_case generic_avd fail "--serial emulator-5556 --avd Pixel_7_API_35" FAKE_PREFS_MODE=fixture
run_case missing_candidate fail "$BASE_ARGS" GITGIT_CANDIDATE_APK=/nonexistent/test.apk FAKE_PREFS_MODE=fixture
run_case fixture_prod_host fail "$BASE_ARGS" FIXTURE_HOST=gitgit.songsong.win FAKE_PREFS_MODE=fixture
run_case fixture_unreachable fail "$BASE_ARGS" FIXTURE_APP_PORT=18799 FIXTURE_OAUTH_PORT=18800 FIXTURE_EXTERNAL_PORT=18801 FIXTURE_PROXY_PORT=18899 FAKE_PREFS_MODE=fixture

echo "== device identity cases (fake adb read-only responses)"
run_case physical_device fail "$BASE_ARGS" FAKE_QEMU=0 FAKE_PREFS_MODE=fixture
run_case avd_mismatch fail "$BASE_ARGS" FAKE_AVD_NAME=gitgit_other_api35 FAKE_PREFS_MODE=fixture
run_case package_missing fail "$BASE_ARGS" FAKE_INSTALLED=0 FAKE_PREFS_MODE=fixture

echo "== installed APK / certificate cases"
run_case hash_mismatch fail "$BASE_ARGS" FAKE_INSTALLED_SHA=deadbeef FAKE_PREFS_MODE=fixture
run_case installed_bytes_tampered fail "$BASE_ARGS" FAKE_INSTALLED_APK="$RELEASE_APK" FAKE_PREFS_MODE=fixture
run_case not_debuggable fail "$BASE_ARGS" FAKE_DUMPSYS=nodebug FAKE_PREFS_MODE=fixture
run_case candidate_release_apk fail "$BASE_ARGS" GITGIT_CANDIDATE_APK="$RELEASE_APK" FAKE_PREFS_MODE=fixture

echo "== fixture prefs cases"
run_case prefs_prod_origin fail "$BASE_ARGS" FAKE_PREFS_MODE=raw \
  FAKE_PREFS_RAW='<map><string name="testAppOrigin">https://gitgit.songsong.win</string></map>'
run_case prefs_wrong_fixture_port fail "$BASE_ARGS" FAKE_PREFS_MODE=raw \
  FAKE_PREFS_RAW='<map><string name="testAppOrigin">http://10.0.2.2:9999</string><string name="testOAuthOrigin">http://10.0.2.2:8800</string><string name="testExternalOrigin">http://10.0.2.2:8801</string></map>'

echo "== valid fake device: preflight-only succeeds without mutation"
run_case valid_preflight_only ok "--serial emulator-5556 --avd gitgit_test_api35" FAKE_PREFS_MODE=fixture
run_case valid_preflight_empty_prefs ok "--serial emulator-5556 --avd gitgit_test_api35" FAKE_PREFS_MODE=empty

echo "----"
echo "HarnessSafetyTest: ${PASS} passed, ${FAIL} failed"
[ "$FAIL" -eq 0 ]

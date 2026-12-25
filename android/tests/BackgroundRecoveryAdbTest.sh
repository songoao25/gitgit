#!/usr/bin/env bash
# Background-recovery acceptance test for the gitgit Android shell.
#
# Everything here is asserted from live device state over adb: the resumed
# activity, the app process pid, and the task kept in recents. No source-code
# strings are grepped and no page content is assumed (the anonymous feed
# changes order between loads, so card identity is not a stable assertion).
#
# Default checks:
#   1. fresh launch      -> MainActivity resumed, process pid P, task T
#   2. HOME              -> app leaves foreground, pid P stays alive, task T kept
#   3. return from HOME  -> MainActivity resumed, same pid P and task T
#   4. BACK at root      -> app leaves foreground (moveTaskToBack, not finish),
#                           pid P alive, task T still in recents
#   5. return after BACK -> MainActivity resumed, same pid P and task T
#
# Optional checks:
#   --with-screen-off    sleep -> wake/dismiss keyguard: same pid P and task T
#   --with-process-death HOME -> am kill -> pid gone -> relaunch: MainActivity
#                        resumed with a NEW pid and task still present. Card
#                        identity is NOT asserted: WebView saveState does not
#                        carry SPA card/scroll state (documented in BASELINE.md).
#
# Usage:
#   ADB=/path/to/adb ./BackgroundRecoveryAdbTest.sh [--serial SERIAL]
#       [--with-screen-off] [--with-process-death]
#
# Environment: ADB (default: adb), ANDROID_SERIAL (or --serial), PACKAGE,
#              COMPONENT, SETTLE_SECONDS (default 4), TIMEOUT_SECONDS (default 15).
# Prerequisites: a booted emulator/device, the debug test build installed and
# already onboarded, screen lock without a secure PIN (wm dismiss-keyguard).
# The script force-stops and relaunches the app at the start so each run is
# repeatable. It never changes device settings, network state, or nav mode.
set -uo pipefail

ADB="${ADB:-adb}"
COMPONENT="${COMPONENT:-win.songsong.gitgit/.MainActivity}"
PACKAGE="${PACKAGE:-${COMPONENT%%/*}}"
HOME_URL="${HOME_URL:-https://gitgit.songsong.win/}"
SETTLE_SECONDS="${SETTLE_SECONDS:-4}"
TIMEOUT_SECONDS="${TIMEOUT_SECONDS:-15}"
WITH_SCREEN_OFF=0
WITH_PROCESS_DEATH=0

usage() {
  sed -n '2,/^set -uo pipefail/{/^set -uo pipefail/d;p;}' "$0" | sed 's/^# \{0,1\}//'
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --with-screen-off) WITH_SCREEN_OFF=1 ;;
    --with-process-death) WITH_PROCESS_DEATH=1 ;;
    --serial)
      shift
      [ "$#" -gt 0 ] || { echo "--serial needs a value" >&2; exit 2; }
      ANDROID_SERIAL="$1"
      ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown argument: $1 (try --help)" >&2; exit 2 ;;
  esac
  shift
done

# Normalize the component for comparison with dumpsys (pkg/.Act or pkg/pkg.Act).
PKG_PART="${COMPONENT%%/*}"
CLS_PART="${COMPONENT#*/}"
case "$CLS_PART" in
  .*) FULL_COMPONENT="$PKG_PART/$PKG_PART$CLS_PART" ;;
  *) FULL_COMPONENT="$COMPONENT" ;;
esac

PASS_COUNT=0
FAIL_COUNT=0

adb_cmd() {
  if [ -n "${ANDROID_SERIAL:-}" ]; then
    "$ADB" -s "$ANDROID_SERIAL" "$@"
  else
    "$ADB" "$@"
  fi
}

pass() {
  PASS_COUNT=$((PASS_COUNT + 1))
  printf 'PASS  %s\n' "$*"
}

fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))
  printf 'FAIL  %s\n' "$*" >&2
}

check_eq() {
  local label="$1" expected="$2" actual="$3"
  if [ "$expected" = "$actual" ]; then
    pass "$label ($actual)"
  else
    fail "$label: expected '$expected', got '$actual'"
  fi
}

check_nonempty() {
  local label="$1" actual="$2"
  if [ -n "$actual" ]; then
    pass "$label ($actual)"
  else
    fail "$label: expected a non-empty value, got nothing"
  fi
}

check_ne() {
  local label="$1" unexpected="$2" actual="$3"
  if [ -n "$actual" ] && [ "$actual" != "$unexpected" ]; then
    pass "$label ($actual)"
  else
    fail "$label: expected a value different from '$unexpected', got '$actual'"
  fi
}

# --- live state readers -----------------------------------------------------

fg_component() {
  # Resumed activity as reported by ActivityTaskManager. topResumedActivity is
  # present on recent APIs; ResumedActivity is the fallback on older ones.
  adb_cmd shell dumpsys activity activities 2>/dev/null | tr -d '\r' \
    | sed -n 's/.*topResumedActivity=ActivityRecord{[^ ]* [^ ]* \([^ ]*\).*/\1/p; s/.*ResumedActivity: ActivityRecord{[^ ]* [^ ]* \([^ ]*\).*/\1/p' \
    | head -n 1 || true
}

fg_window() {
  adb_cmd shell dumpsys window 2>/dev/null | tr -d '\r' \
    | sed -n 's/.*mCurrentFocus=Window{[^ ]* [^ ]* \([^} ]*\).*/\1/p' \
    | tail -n 1 || true
}

app_pid() {
  adb_cmd shell pidof "$PACKAGE" 2>/dev/null | tr -d '\r' \
    | awk '{print $1}' || true
}

app_task_id() {
  # Recents entry that owns the app's MainActivity: "* Recent #N: Task{...#id ...}"
  # followed by "mActivityComponent=<pkg>/<activity>".
  adb_cmd shell dumpsys activity recents 2>/dev/null | tr -d '\r' | awk -v pkg="$PKG_PART" '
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

is_fg_app() {
  local fg
  fg="$(fg_component)"
  [ "$fg" = "$COMPONENT" ] || [ "$fg" = "$FULL_COMPONENT" ]
}

is_fg_other() {
  local fg
  fg="$(fg_component)"
  [ -n "$fg" ] && [ "${fg%%/*}" != "$PKG_PART" ]
}

app_process_gone() {
  [ -z "$(app_pid)" ]
}

wait_until() {
  local label="$1" predicate="$2"
  local deadline=$((SECONDS + TIMEOUT_SECONDS))
  while [ "$SECONDS" -lt "$deadline" ]; do
    if "$predicate"; then return 0; fi
    sleep 0.5
  done
  fail "$label: not reached within ${TIMEOUT_SECONDS}s (foreground='$(fg_component)', pid='$(app_pid)')"
  return 1
}

screen_wakefulness() {
  adb_cmd shell dumpsys power 2>/dev/null | tr -d '\r' \
    | sed -n 's/.*mWakefulness=\([A-Za-z]*\).*/\1/p' \
    | head -n 1 || true
}

cleanup() {
  # Never leave the emulator display off if a screen-off check fails midway.
  if [ "$WITH_SCREEN_OFF" = 1 ] && [ "$(screen_wakefulness)" = "Asleep" ]; then
    adb_cmd shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
    adb_cmd shell wm dismiss-keyguard >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

# --- environment ------------------------------------------------------------

command -v "$ADB" >/dev/null 2>&1 || { echo "adb not found: $ADB" >&2; exit 2; }
if ! adb_cmd get-state >/dev/null 2>&1; then
  echo "no adb device (ANDROID_SERIAL=${ANDROID_SERIAL:-unset}); start the emulator first" >&2
  exit 2
fi
if ! adb_cmd shell pm path "$PACKAGE" 2>/dev/null | tr -d '\r' | grep -q '^package:'; then
  echo "package $PACKAGE is not installed on the device" >&2
  exit 2
fi

echo "device: ${ANDROID_SERIAL:-default} | package: $PACKAGE | component: $COMPONENT"

# Start from a known state: fresh process on the home root.
adb_cmd shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
adb_cmd shell wm dismiss-keyguard >/dev/null 2>&1 || true
adb_cmd shell am force-stop "$PACKAGE" >/dev/null 2>&1 || true
sleep 1

# Explicit home URL + component: the shell loads HOME instead of restoring a
# secondary SPA route or deep link, so BACK really exercises the root branch.
adb_cmd shell am start -W -a android.intent.action.VIEW -d "$HOME_URL" -n "$COMPONENT" >/dev/null 2>&1 || true
wait_until "fresh launch reaches foreground" is_fg_app
sleep "$SETTLE_SECONDS"

fg="$(fg_component)"
if [ "$fg" = "$COMPONENT" ] || [ "$fg" = "$FULL_COMPONENT" ]; then
  pass "1. fresh launch: MainActivity resumed ($fg)"
else
  fail "1. fresh launch: expected MainActivity, got foreground='$fg' (window='$(fg_window)')"
fi
PID0="$(app_pid)"
TASK0="$(app_task_id)"
check_nonempty "1. fresh launch: app process pid" "$PID0"
check_nonempty "1. fresh launch: app task id in recents" "$TASK0"

# Warm background via HOME: the process and task must stay alive.
adb_cmd shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
wait_until "2. HOME moves another app to foreground" is_fg_other
sleep 1
FG_HOME="$(fg_component)"
if [ -n "$FG_HOME" ] && [ "${FG_HOME%%/*}" != "$PKG_PART" ]; then
  pass "2. HOME: app left foreground (foreground=$FG_HOME)"
else
  fail "2. HOME: app still foreground ('$FG_HOME')"
fi
check_eq "2. HOME: background process still alive" "$PID0" "$(app_pid)"
check_eq "2. HOME: task retained in recents" "$TASK0" "$(app_task_id)"

# Return to the same task from the launcher/recents path.
adb_cmd shell am start -W -n "$COMPONENT" >/dev/null 2>&1 || true
wait_until "3. return from HOME reaches foreground" is_fg_app
sleep 1
fg="$(fg_component)"
if [ "$fg" = "$COMPONENT" ] || [ "$fg" = "$FULL_COMPONENT" ]; then
  pass "3. return from HOME: MainActivity resumed ($fg)"
else
  fail "3. return from HOME: expected MainActivity, got foreground='$fg'"
fi
check_eq "3. return from HOME: same process (no restart)" "$PID0" "$(app_pid)"
check_eq "3. return from HOME: same task (brought to front)" "$TASK0" "$(app_task_id)"

# Root BACK must moveTaskToBack: leave foreground without finishing task/process.
adb_cmd shell input keyevent KEYCODE_BACK >/dev/null 2>&1 || true
wait_until "4. BACK at root moves app to background" is_fg_other
sleep 1
FG_BACK="$(fg_component)"
if [ -n "$FG_BACK" ] && [ "${FG_BACK%%/*}" != "$PKG_PART" ]; then
  pass "4. BACK at root: app left foreground (foreground=$FG_BACK)"
else
  fail "4. BACK at root: app still foreground ('$FG_BACK')"
fi
check_eq "4. BACK at root: process still alive (not killed)" "$PID0" "$(app_pid)"
check_eq "4. BACK at root: task still in recents (not finished)" "$TASK0" "$(app_task_id)"

# Return again: same task/process resumes.
adb_cmd shell am start -W -n "$COMPONENT" >/dev/null 2>&1 || true
wait_until "5. return after BACK reaches foreground" is_fg_app
sleep 1
fg="$(fg_component)"
if [ "$fg" = "$COMPONENT" ] || [ "$fg" = "$FULL_COMPONENT" ]; then
  pass "5. return after BACK: MainActivity resumed ($fg)"
else
  fail "5. return after BACK: expected MainActivity, got foreground='$fg'"
fi
check_eq "5. return after BACK: same process (no restart)" "$PID0" "$(app_pid)"
check_eq "5. return after BACK: same task (not recreated)" "$TASK0" "$(app_task_id)"

# Optional: screen off/on is another warm-background path (no reload expected).
if [ "$WITH_SCREEN_OFF" = 1 ]; then
  PID_PRE_SLEEP="$(app_pid)"
  TASK_PRE_SLEEP="$(app_task_id)"
  adb_cmd shell input keyevent KEYCODE_SLEEP >/dev/null 2>&1 || true
  waited=0
  while [ "$(screen_wakefulness)" != "Asleep" ] && [ "$waited" -lt "$TIMEOUT_SECONDS" ]; do
    sleep 0.5
    waited=$((waited + 1))
  done
  if [ "$(screen_wakefulness)" = "Asleep" ]; then
    pass "6. screen off: device asleep"
  else
    fail "6. screen off: device did not sleep (wakefulness='$(screen_wakefulness)')"
  fi
  check_eq "6. screen off: background process still alive" "$PID_PRE_SLEEP" "$(app_pid)"
  adb_cmd shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  sleep 0.5
  adb_cmd shell wm dismiss-keyguard >/dev/null 2>&1 || true
  wait_until "6. wake reaches foreground" is_fg_app
  sleep 1
  check_eq "6. wake: same process (no restart)" "$PID_PRE_SLEEP" "$(app_pid)"
  check_eq "6. wake: same task (no recreate)" "$TASK_PRE_SLEEP" "$(app_task_id)"
fi

# Optional: whole-process death. The app must relaunch; card identity is not
# asserted because the anonymous feed order changes and WebView state does not
# capture SPA card/scroll state.
if [ "$WITH_PROCESS_DEATH" = 1 ]; then
  PID_PRE_KILL="$(app_pid)"
  TASK_PRE_KILL="$(app_task_id)"
  adb_cmd shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
  wait_until "7. HOME before process death" is_fg_other
  sleep 1
  # `am kill` is a no-op while the process is still perceptible (for example a
  # WebView media card right after HOME), and a slow emulator can take a few
  # seconds to drop the process to a killable state. Retry instead of asserting
  # on one fixed-millisecond call.
  kill_deadline=$((SECONDS + TIMEOUT_SECONDS))
  while ! app_process_gone && [ "$SECONDS" -lt "$kill_deadline" ]; do
    adb_cmd shell am kill "$PACKAGE" >/dev/null 2>&1 || true
    sleep 1
  done
  if app_process_gone; then
    pass "7. process death: background process gone"
  else
    fail "7. process death: not removed within ${TIMEOUT_SECONDS}s (pid='$(app_pid)')"
  fi
  check_eq "7. process death: task id retained before relaunch" "$TASK_PRE_KILL" "$(app_task_id)"
  adb_cmd shell am start -W -n "$COMPONENT" >/dev/null 2>&1 || true
  wait_until "7. relaunch after process death reaches foreground" is_fg_app
  sleep "$SETTLE_SECONDS"
  fg="$(fg_component)"
  if [ "$fg" = "$COMPONENT" ] || [ "$fg" = "$FULL_COMPONENT" ]; then
    pass "7. relaunch after process death: MainActivity resumed ($fg)"
  else
    fail "7. relaunch after process death: expected MainActivity, got foreground='$fg'"
  fi
  PID_AFTER_KILL="$(app_pid)"
  check_nonempty "7. relaunch after process death: new process pid" "$PID_AFTER_KILL"
  check_ne "7. relaunch after process death: new pid (process restarted)" "$PID_PRE_KILL" "$PID_AFTER_KILL"
  check_eq "7. relaunch after process death: same task id retained" "$TASK_PRE_KILL" "$(app_task_id)"
fi

echo "----"
echo "RESULT: ${PASS_COUNT} passed, ${FAIL_COUNT} failed"
[ "$FAIL_COUNT" -eq 0 ]

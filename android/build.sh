#!/usr/bin/env bash
# gitgit Android build — no Gradle: aapt2 + javac + d8 + zipalign + apksigner.
# Keystore + password live OUTSIDE the repo (.android-release-keystore[.pass]),
# never committed. Output: android/gitgit-<version>.apk
#
#   ./build.sh            release-signed APK (needs the release keystore)
#   ./build.sh --test     internal test APK signed with the Android debug key
#
# The test build exists because the release keystore is not on every machine.
# It is for emulator/device testing only: it can never replace or upgrade an
# installed release-signed gitgit, and it must not be published.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
MODE="${1:-release}"
case "$MODE" in
  release|--release) MODE=release ;;
  test|--test) MODE=test ;;
  *) echo "usage: $0 [--test]" >&2; exit 2 ;;
esac
export JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/jdk17}"
export PATH="$JAVA_HOME/bin:$PATH"
SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
BT="$SDK/build-tools/36.0.0"
PLATFORM="$SDK/platforms/android-36/android.jar"
VERSION="$(grep -o 'versionName="[^"]*"' AndroidManifest.xml | cut -d'"' -f2)"
if [ "$MODE" = test ]; then OUT="gitgit-$VERSION-test.apk"; else OUT="gitgit-$VERSION.apk"; fi
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# 1) resources + manifest -> unsigned apk skeleton + R.java
"$BT/aapt2" compile --dir res -o "$WORK/res.zip"
"$BT/aapt2" link -o "$WORK/base.apk" -I "$PLATFORM" \
  --manifest AndroidManifest.xml --java "$WORK/gen" "$WORK/res.zip"

# 2) compile + dex
mkdir -p "$WORK/classes"
javac -encoding UTF-8 -source 17 -target 17 -cp "$PLATFORM" -d "$WORK/classes" \
  $(find src "$WORK/gen" -name '*.java')
"$BT/d8" --lib "$PLATFORM" --min-api 26 --output "$WORK" \
  $(find "$WORK/classes" -name '*.class')

# 3) merge dex, align, sign
cp "$WORK/base.apk" "$WORK/merged.apk"
(cd "$WORK" && zip -q merged.apk classes.dex)
"$BT/zipalign" -f 4 "$WORK/merged.apk" "$WORK/aligned.apk"
if [ "$MODE" = test ]; then
  # Internal test signing only. Standard Android debug keystore location.
  KS="${ANDROID_USER_HOME:-$HOME/.android}/debug.keystore"
  if [ ! -f "$KS" ]; then
    mkdir -p "$(dirname "$KS")"
    keytool -genkeypair -keystore "$KS" -storepass android \
      -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 \
      -validity 10000 -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
  fi
  "$BT/apksigner" sign --ks "$KS" --ks-key-alias androiddebugkey \
    --ks-pass pass:android --key-pass pass:android \
    --out "$OUT" "$WORK/aligned.apk"
  echo "INTERNAL TEST BUILD: debug-signed, not a release artifact, do not publish"
else
  KS="${GITGIT_KEYSTORE:-$ROOT/.android-release-keystore}"
  PASS_FILE="${GITGIT_KEYSTORE_PASS:-$ROOT/.android-release-keystore.pass}"
  if [ ! -f "$KS" ] || [ ! -f "$PASS_FILE" ]; then
    echo "release keystore missing: $KS / $PASS_FILE" >&2
    echo "put the release keystore back, or use '$0 --test' for an internal debug-signed build" >&2
    exit 1
  fi
  "$BT/apksigner" sign --ks "$KS" --ks-key-alias gitgit \
    --ks-pass "file:$PASS_FILE" --key-pass "file:$PASS_FILE" \
    --out "$OUT" "$WORK/aligned.apk"
fi
"$BT/apksigner" verify --verbose "$OUT" | sed -n "1,5p"
"$BT/aapt2" dump badging "$OUT" | sed -n "1,5p"
# v230 P0 guard: compat scaling (anyDensity=false / targetSdk<4)
# zoomed the whole app several x on real Android — never ship it
BADGING="$("$BT/aapt2" dump badging "$OUT")"
echo "$BADGING" | grep -q "supports-any-density: 'true'" || { echo "FAIL anyDensity"; exit 1; }
echo "$BADGING" | grep -q "targetSdkVersion:'35'" || { echo "FAIL targetSdk"; exit 1; }
echo "density guard ok"
echo "built $OUT"

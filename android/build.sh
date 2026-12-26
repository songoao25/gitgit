#!/usr/bin/env bash
# gitgit Android build — no Gradle: aapt2 + javac + d8 + zipalign + apksigner.
# Keystore + password live OUTSIDE the repo (.android-release-keystore[.pass]),
# never committed. Output: android/gitgit-<version>.apk
#
#   ./build.sh            release-signed APK (needs the release keystore)
#   ./build.sh --test     internal test APK signed with the Android debug key
#   ./build.sh --check-release-cert <apk>
#                         verify <apk> is signed by the published 1.0.64 cert
#
# The test build exists because the release keystore is not on every machine.
# It is for disposable-emulator testing only and is built as a separate
# applicationId (win.songsong.gitgit.test) with its own data directory, so it
# can never upgrade/collide with an installed release build. Test builds are
# debuggable, reject the published release cert, only allow cleartext to the
# fixture loopback hosts, and remove the production deep-link intent filters.
#
# Environment (test build only):
#   GITGIT_TEST_VERSION_CODE=66   override versionCode for upgrade-retention tests
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ORIG_PWD="$(pwd)"
cd "$SCRIPT_DIR"
ROOT="$(cd .. && pwd)"
export JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/jdk17}"
export PATH="$JAVA_HOME/bin:$PATH"
SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
BT="$SDK/build-tools/36.0.0"
PLATFORM="$SDK/platforms/android-36/android.jar"
# Published 1.0.64 APK (site/download/gitgit-1.0.64.apk) signer certificate.
EXPECTED_RELEASE_CERT_SHA256="c378d4da969e2f0c131eab8977b60888b95502dc3a36a3dc5159aff5b36fd48d"
TEST_PACKAGE="win.songsong.gitgit.test"

usage() {
  sed -n '2,/^set -euo pipefail/{/^set -euo pipefail/d;p;}' "$0" \
    | sed 's/^# \{0,1\}//'
}

sha256_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

# apksigner verify MUST exit 0 before its printed certificate is trusted.
# (Printing a cert does not mean the signature verified.)
apk_cert_sha256() {
  local apk="$1" out
  "$BT/apksigner" verify "$apk" >/dev/null 2>&1 || return 1
  out="$("$BT/apksigner" verify --print-certs "$apk" 2>&1)" || return 1
  printf '%s\n' "$out" \
    | sed -n 's/^.*certificate SHA-256 digest: //p' \
    | tr 'A-F' 'a-f'
}

apk_signer_dn() {
  local apk="$1" out
  "$BT/apksigner" verify "$apk" >/dev/null 2>&1 || return 1
  out="$("$BT/apksigner" verify --print-certs "$apk" 2>&1)" || return 1
  printf '%s\n' "$out" | sed -n 's/^.*certificate DN: //p'
}

check_one_signer() {
  local apk="$1" label="$2" certs lines unique
  if ! certs="$(apk_cert_sha256 "$apk")"; then
    echo "FAIL $label: apksigner verify failed for $apk" >&2
    return 1
  fi
  lines="$(printf '%s\n' "$certs" | grep -c '^[0-9a-f]\{64\}$' || true)"
  unique="$(printf '%s\n' "$certs" | grep '^[0-9a-f]\{64\}$' | sort -u | grep -c . || true)"
  if [ "$lines" -ne 1 ] || [ "$unique" -ne 1 ]; then
    echo "FAIL $label: expected exactly 1 signer, found $lines cert line(s)/$unique unique in $apk" >&2
    return 1
  fi
  printf '%s\n' "$certs" | head -n 1
}

check_release_cert() {
  local apk="$1" certs
  [ -f "$apk" ] || { echo "FAIL release certificate: missing APK $apk" >&2; return 1; }
  certs="$(check_one_signer "$apk" "release certificate")" || return 1
  if [ "$certs" != "$EXPECTED_RELEASE_CERT_SHA256" ]; then
    echo "FAIL release certificate mismatch in $apk" >&2
    echo "  expected: $EXPECTED_RELEASE_CERT_SHA256" >&2
    echo "  actual:   $certs" >&2
    return 1
  fi
  echo "release certificate ok: $certs"
}

check_test_cert() {
  local apk="$1" certs dn
  certs="$(check_one_signer "$apk" "test certificate")" || return 1
  if [ "$certs" = "$EXPECTED_RELEASE_CERT_SHA256" ]; then
    echo "FAIL test build must not be signed with the published release cert" >&2
    return 1
  fi
  if ! dn="$(apk_signer_dn "$apk")"; then
    echo "FAIL test certificate: apksigner verify failed for $apk" >&2
    return 1
  fi
  if ! printf '%s\n' "$dn" | grep -q 'CN=Android Debug'; then
    echo "FAIL test build is not signed with the Android Debug certificate: $dn" >&2
    return 1
  fi
  echo "test certificate ok: $certs ($dn)"
}

MODE="${1:-release}"
case "$MODE" in
  release|--release) MODE=release ;;
  test|--test) MODE=test ;;
  --check-release-cert)
    [ "$#" -eq 2 ] || { echo "usage: $0 --check-release-cert <apk>" >&2; exit 2; }
    APK="$2"
    if [ ! -f "$APK" ] && [ -f "$ORIG_PWD/$APK" ]; then APK="$ORIG_PWD/$APK"; fi
    check_release_cert "$APK"
    exit $?
    ;;
  -h|--help) usage; exit 0 ;;
  *) echo "usage: $0 [--test] | --check-release-cert <apk>" >&2; exit 2 ;;
esac

VERSION="$(grep -o 'versionName="[^"]*"' AndroidManifest.xml | cut -d'"' -f2)"
if [ "$MODE" = test ]; then OUT="gitgit-$VERSION-test.apk"; else OUT="gitgit-$VERSION.apk"; fi
WORK="$(mktemp -d)"
BUILD_OK=0
cleanup() {
  [ -n "${WORK:-}" ] && rm -rf "$WORK"
  # Never leave a stale or failed candidate behind at the public output path.
  if [ "$BUILD_OK" != 1 ]; then
    rm -f "$OUT" "$OUT.idsig"
  fi
}
trap cleanup EXIT
# Remove a previous output up front so an early failure cannot leave an old
# APK looking like the result of this build.
rm -f "$OUT" "$OUT.idsig"

# Test-only manifest: separate applicationId/data dir, debuggable, no
# production deep links, cleartext limited to fixture loopback hosts. The
# production AndroidManifest.xml is never modified.
if [ "$MODE" = test ]; then
  MANIFEST="$WORK/AndroidManifest.xml"
  python3 - "$MANIFEST" <<'PY'
import re
import sys

src = open("AndroidManifest.xml", encoding="utf-8").read()
# Comments are not needed in the generated test manifest (and mention prod hosts).
src = re.sub(r"<!--.*?-->", "", src, flags=re.S)
# Drop the production deep-link intent filters; the test package owns no
# production links and cannot autoVerify against the published assetlinks.
src = re.sub(r'\s*<intent-filter android:autoVerify="true">.*?</intent-filter>',
             "", src, flags=re.S)
replacements = [
    ('package="win.songsong.gitgit"', 'package="win.songsong.gitgit.test"'),
    ('android:label="gitgit"',
     'android:debuggable="true" android:label="gitgit"'),
    ('android:usesCleartextTraffic="false"',
     'android:usesCleartextTraffic="false"'
     ' android:networkSecurityConfig="@xml/network_security_config"'),
    ('android:name=".MainActivity"',
     'android:name="win.songsong.gitgit.MainActivity"'),
    ('android:name=".SettingsActivity"',
     'android:name="win.songsong.gitgit.SettingsActivity"'),
    ('android:name=".FeedWidgetProvider"',
     'android:name="win.songsong.gitgit.FeedWidgetProvider"'),
]
for old, new in replacements:
    if old not in src:
        raise SystemExit("test manifest: pattern missing: " + old)
    src = src.replace(old, new, 1)
open(sys.argv[1], "w", encoding="utf-8").write(src)
PY
  grep -q "package=\"$TEST_PACKAGE\"" "$MANIFEST" \
    || { echo "FAIL test manifest: package not $TEST_PACKAGE" >&2; exit 1; }
  grep -q 'android:debuggable="true"' "$MANIFEST" \
    || { echo "FAIL test manifest: debuggable flag not set" >&2; exit 1; }
  grep -q 'android:networkSecurityConfig="@xml/network_security_config"' "$MANIFEST" \
    || { echo "FAIL test manifest: network security config not set" >&2; exit 1; }
  grep -q 'android:name="win.songsong.gitgit.MainActivity"' "$MANIFEST" \
    || { echo "FAIL test manifest: MainActivity not fully qualified" >&2; exit 1; }
  if grep -q 'autoVerify\|gitgit\.songsong\.win\|gitgit\.pages\.dev' "$MANIFEST"; then
    echo "FAIL test manifest: production deep-link filters/schemes remain" >&2
    exit 1
  fi
else
  MANIFEST="AndroidManifest.xml"
fi

LINK_EXTRA=""
if [ "$MODE" = test ] && [ -n "${GITGIT_TEST_VERSION_CODE:-}" ]; then
  case "$GITGIT_TEST_VERSION_CODE" in
    ''|*[!0-9]*)
      echo "FAIL invalid GITGIT_TEST_VERSION_CODE: $GITGIT_TEST_VERSION_CODE" >&2
      exit 2 ;;
  esac
  LINK_EXTRA="--version-code $GITGIT_TEST_VERSION_CODE"
fi

# 1) resources + manifest -> unsigned apk skeleton + R.java
"$BT/aapt2" compile --dir res -o "$WORK/res.zip"
if [ "$MODE" = test ]; then
  SOURCE_SHA="$(git -C "$ROOT" rev-parse HEAD 2>/dev/null || echo unknown)"
  if [ -n "$(git -C "$ROOT" status --porcelain -- android/src android/res android/tests android/build.sh android/AndroidManifest.xml 2>/dev/null || true)" ]; then
    SOURCE_DIRTY=true
  else
    SOURCE_DIRTY=false
  fi
  SOURCE_DIGEST="$(python3 "$SCRIPT_DIR/tests/source_digest.py")"
  mkdir -p "$WORK/assets"
  cat > "$WORK/assets/build-info.txt" <<EOF
source_sha=$SOURCE_SHA
source_dirty=$SOURCE_DIRTY
source_digest=$SOURCE_DIGEST
version=$VERSION
EOF
  "$BT/aapt2" link -o "$WORK/base.apk" -I "$PLATFORM" \
    $LINK_EXTRA --custom-package win.songsong.gitgit \
    -A "$WORK/assets" \
    --manifest "$MANIFEST" --java "$WORK/gen" "$WORK/res.zip"
else
  "$BT/aapt2" link -o "$WORK/base.apk" -I "$PLATFORM" \
    $LINK_EXTRA --custom-package win.songsong.gitgit \
    --manifest "$MANIFEST" --java "$WORK/gen" "$WORK/res.zip"
fi

# Compile-time build mode (test hooks are unreachable/false in release builds).
mkdir -p "$WORK/gen/win/songsong/gitgit"
if [ "$MODE" = test ]; then TEST_FLAG=true; else TEST_FLAG=false; fi
cat > "$WORK/gen/win/songsong/gitgit/BuildMode.java" <<EOF
package win.songsong.gitgit;

final class BuildMode {
    static final boolean TEST = $TEST_FLAG;
    private BuildMode() {}
}
EOF

# 2) compile + dex
mkdir -p "$WORK/classes"
javac -encoding UTF-8 -source 17 -target 17 -cp "$PLATFORM" -d "$WORK/classes" \
  $(find src "$WORK/gen" -name '*.java')
"$BT/d8" --lib "$PLATFORM" --min-api 26 --output "$WORK" \
  $(find "$WORK/classes" -name '*.class')

# 3) merge dex, align, sign into a temp file and only publish it after every
#    verification passes.
cp "$WORK/base.apk" "$WORK/merged.apk"
(cd "$WORK" && zip -q merged.apk classes.dex)
"$BT/zipalign" -f 4 "$WORK/merged.apk" "$WORK/aligned.apk"
SIGNED="$WORK/signed.apk"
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
    --out "$SIGNED" "$WORK/aligned.apk"
  if ! check_test_cert "$SIGNED"; then
    echo "test build rejected: signature/certificate verification failed" >&2
    exit 1
  fi
  echo "INTERNAL TEST BUILD: debug-signed, separate applicationId $TEST_PACKAGE"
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
    --out "$SIGNED" "$WORK/aligned.apk"
  # A custom keystore is allowed only if its signer certificate is exactly the
  # certificate of the published 1.0.64 APK; otherwise fail before the output
  # is moved into place (and any stale output was already removed).
  if ! check_release_cert "$SIGNED"; then
    echo "release build rejected: signer is not the published gitgit certificate" >&2
    exit 1
  fi
fi
mv "$SIGNED" "$OUT"
"$BT/apksigner" verify --verbose "$OUT" | sed -n "1,5p"
"$BT/aapt2" dump badging "$OUT" | sed -n "1,5p"
# v230 P0 guard: compat scaling (anyDensity=false / targetSdk<4)
# zoomed the whole app several x on real Android — never ship it
BADGING="$("$BT/aapt2" dump badging "$OUT")"
echo "$BADGING" | grep -q "supports-any-density: 'true'" || { echo "FAIL anyDensity"; exit 1; }
echo "$BADGING" | grep -q "targetSdkVersion:'35'" || { echo "FAIL targetSdk"; exit 1; }
echo "density guard ok"
if [ "$MODE" = test ]; then
  echo "test package: $TEST_PACKAGE"
  echo "test build source sha: $SOURCE_SHA (dirty=$SOURCE_DIRTY)"
  echo "test build source digest: $SOURCE_DIGEST"
  echo "test build cert sha256: $(apk_cert_sha256 "$OUT")"
  echo "test build apk sha256: $(sha256_file "$OUT")"
fi
BUILD_OK=1
echo "built $OUT"

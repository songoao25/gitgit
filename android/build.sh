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
# It is for emulator/device testing only: it can never replace or upgrade an
# installed release-signed gitgit, and it must not be published. Test builds
# are also marked debuggable and allow cleartext only for the isolated fixture
# server, and they are rejected if signed by the published release cert.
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

apk_cert_sha256() {
  "$BT/apksigner" verify --print-certs "$1" 2>/dev/null \
    | sed -n 's/^.*certificate SHA-256 digest: //p' \
    | tr 'A-F' 'a-f' | sort -u
}

check_release_cert() {
  local apk="$1" certs count
  [ -f "$apk" ] || { echo "FAIL release certificate: missing APK $apk" >&2; return 1; }
  certs="$(apk_cert_sha256 "$apk" || true)"
  count="$(printf '%s\n' "$certs" | grep -c '^[0-9a-f]\{64\}$' || true)"
  if [ "$count" -ne 1 ]; then
    echo "FAIL release certificate: expected exactly 1 signer, found $count in $apk" >&2
    return 1
  fi
  if [ "$certs" != "$EXPECTED_RELEASE_CERT_SHA256" ]; then
    echo "FAIL release certificate mismatch in $apk" >&2
    echo "  expected: $EXPECTED_RELEASE_CERT_SHA256" >&2
    echo "  actual:   $certs" >&2
    return 1
  fi
  echo "release certificate ok: $certs"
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
trap 'rm -rf "$WORK"' EXIT

# Test-only manifest: debuggable (enables WebView devtools for fixture
# assertions and `run-as`) and cleartext allowed for the local fixture server.
# The production AndroidManifest.xml is never modified.
if [ "$MODE" = test ]; then
  MANIFEST="$WORK/AndroidManifest.xml"
  sed -e 's/android:usesCleartextTraffic="false"/android:usesCleartextTraffic="true"/' \
      -e 's/android:label="gitgit"/android:debuggable="true" android:label="gitgit"/' \
      AndroidManifest.xml > "$MANIFEST"
  grep -q 'android:debuggable="true"' "$MANIFEST" \
    || { echo "FAIL test manifest: debuggable flag not set" >&2; exit 1; }
  grep -q 'android:usesCleartextTraffic="true"' "$MANIFEST" \
    || { echo "FAIL test manifest: cleartext flag not set" >&2; exit 1; }
else
  MANIFEST="AndroidManifest.xml"
fi

# 1) resources + manifest -> unsigned apk skeleton + R.java
"$BT/aapt2" compile --dir res -o "$WORK/res.zip"
"$BT/aapt2" link -o "$WORK/base.apk" -I "$PLATFORM" \
  --manifest "$MANIFEST" --java "$WORK/gen" "$WORK/res.zip"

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
  TEST_CERT="$(apk_cert_sha256 "$OUT" || true)"
  if [ "$TEST_CERT" = "$EXPECTED_RELEASE_CERT_SHA256" ]; then
    rm -f "$OUT" "$OUT.idsig"
    echo "FAIL test build must not be signed with the published release cert" >&2
    exit 1
  fi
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
  # A custom keystore is allowed only if its signer certificate is exactly the
  # certificate of the published 1.0.64 APK; otherwise delete the output and
  # fail before anything can be published or installed as an upgrade.
  if ! check_release_cert "$OUT"; then
    rm -f "$OUT" "$OUT.idsig"
    echo "release build rejected: signer is not the published gitgit certificate" >&2
    exit 1
  fi
fi
"$BT/apksigner" verify --verbose "$OUT" | sed -n "1,5p"
"$BT/aapt2" dump badging "$OUT" | sed -n "1,5p"
# v230 P0 guard: compat scaling (anyDensity=false / targetSdk<4)
# zoomed the whole app several x on real Android — never ship it
BADGING="$("$BT/aapt2" dump badging "$OUT")"
echo "$BADGING" | grep -q "supports-any-density: 'true'" || { echo "FAIL anyDensity"; exit 1; }
echo "$BADGING" | grep -q "targetSdkVersion:'35'" || { echo "FAIL targetSdk"; exit 1; }
echo "density guard ok"
if [ "$MODE" = test ]; then
  echo "test build cert sha256: $TEST_CERT"
  echo "test build apk sha256: $(sha256_file "$OUT")"
fi
echo "built $OUT"

#!/usr/bin/env bash
# Compile and run the pure Java policy tests (no Android device needed).
# Generates a test-mode BuildMode (TEST=true) so TestGuard is exercised too.
set -euo pipefail
cd "$(dirname "$0")/.."
JAVAC="${JAVAC:-javac}"
JAVA="${JAVA:-java}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/win/songsong/gitgit" "$WORK/classes"
cat > "$WORK/win/songsong/gitgit/BuildMode.java" <<'EOF'
package win.songsong.gitgit;
final class BuildMode {
    static final boolean TEST = true;
    private BuildMode() {}
}
EOF
"$JAVAC" -encoding UTF-8 -d "$WORK/classes" \
  src/win/songsong/gitgit/BackNavigation.java \
  src/win/songsong/gitgit/BridgePolicy.java \
  src/win/songsong/gitgit/OriginPolicy.java \
  src/win/songsong/gitgit/TestGuard.java \
  "$WORK/win/songsong/gitgit/BuildMode.java" \
  tests/BackNavigationTest.java \
  tests/BridgePolicyTest.java
"$JAVA" -cp "$WORK/classes" win.songsong.gitgit.BackNavigationTest
"$JAVA" -cp "$WORK/classes" win.songsong.gitgit.BridgePolicyTest

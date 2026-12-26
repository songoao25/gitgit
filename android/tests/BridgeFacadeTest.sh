#!/usr/bin/env bash
# Compile the production bridge policy + script emitter and run the Node VM
# regression against the actually generated facade script. No device, no
# network, no album or external app side effects.
set -euo pipefail
cd "$(dirname "$0")/.."
JAVAC="${JAVAC:-javac}"
JAVA="${JAVA:-java}"
NODE="${NODE:-node}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/classes"
"$JAVAC" -encoding UTF-8 -d "$WORK/classes" \
  src/win/songsong/gitgit/BackNavigation.java \
  src/win/songsong/gitgit/BridgePolicy.java \
  src/win/songsong/gitgit/OriginPolicy.java \
  tests/BridgeFacadeEmitter.java
JAVA="$JAVA" JAVA_CP="$WORK/classes" "$NODE" tests/bridge_facade_test.mjs

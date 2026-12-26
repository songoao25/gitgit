#!/usr/bin/env python3
"""Deterministic digest of the Android test-build source inputs.

Both build.sh (when embedding build-info into the test APK) and the adb
acceptance harness (when verifying the candidate APK) call this script, so a
candidate can only pass if its embedded digest matches the current source
tree. BASELINE.md and other docs are intentionally excluded; code, resources,
tests, the build script and the manifest are included.
"""
import hashlib
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TREES = ("src", "res", "tests")
FILES = ("build.sh", "AndroidManifest.xml")


def iter_files():
    for tree in TREES:
        base = os.path.join(ROOT, tree)
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames.sort()
            for name in sorted(filenames):
                path = os.path.join(dirpath, name)
                if os.path.isfile(path):
                    yield path
    for name in FILES:
        path = os.path.join(ROOT, name)
        if os.path.isfile(path):
            yield path


def main():
    digest = hashlib.sha256()
    paths = sorted(iter_files(), key=lambda p: os.path.relpath(p, ROOT))
    for path in paths:
        rel = os.path.relpath(path, ROOT).replace(os.sep, "/")
        with open(path, "rb") as fh:
            data = fh.read()
        digest.update(rel.encode("utf-8") + b"\0")
        digest.update(hashlib.sha256(data).hexdigest().encode("ascii") + b"\n")
    print(digest.hexdigest())


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Strict validator for the internal test build's SharedPreferences XML.

The acceptance harness used to grep the raw XML for the expected fixture
origin strings. That accepted a wrong mapping for the app key as long as the
same string appeared under any other key, accepted duplicate keys, and could
not tell a missing file from a failed read. This parser only checks the exact
key/value structure:

  * no duplicate keys for the three fixture origin keys,
  * testAppOrigin/testOAuthOrigin/testExternalOrigin are exact strings and
    either all three are present with the exact expected values, or none is,
  * no production host appears anywhere in the preferences,
  * malformed XML, read errors and wrong types are rejected.

Exit codes: 0 ok (prints EMPTY or FIXTURE), 1 invalid preferences,
2 usage/read failure.
"""
import re
import sys
import xml.etree.ElementTree as ET

ORIGIN_KEYS = ("testAppOrigin", "testOAuthOrigin", "testExternalOrigin")
PROD_RE = re.compile(r"gitgit\.songsong\.win|gitgit\.pages\.dev|github\.com", re.I)


def fail(message, code=1):
    print("PREFS_INVALID: " + message, file=sys.stderr)
    raise SystemExit(code)


def main(argv):
    if len(argv) != 5:
        fail("usage: prefs_check.py <app> <oauth> <external> <file|->", 2)
    expected = {
        "testAppOrigin": argv[1],
        "testOAuthOrigin": argv[2],
        "testExternalOrigin": argv[3],
    }
    path = argv[4]
    try:
        raw = sys.stdin.read() if path == "-" else open(path, "r", encoding="utf-8").read()
    except OSError as exc:
        fail("could not read preferences: %s" % exc, 2)
    if not raw.strip():
        fail("preferences XML is empty")
    try:
        root = ET.fromstring(raw)
    except ET.ParseError as exc:
        fail("malformed preferences XML: %s" % exc)
    if root.tag != "map":
        fail("preferences root is <%s>, expected <map>" % root.tag)

    seen = {}
    for child in root:
        name = child.attrib.get("name")
        if not name:
            fail("preferences entry without name: <%s>" % child.tag)
        if name in seen:
            fail("duplicate preferences key: %s" % name)
        value = child.text if child.text is not None else ""
        if child.tag != "string":
            value = child.attrib.get("value", value)
        seen[name] = (child.tag, value)
        if PROD_RE.search(name) or PROD_RE.search(value):
            fail("production host found in test preferences (%s)" % name)

    present = [k for k in ORIGIN_KEYS if k in seen]
    if not present:
        print("EMPTY")
        return 0
    missing = [k for k in ORIGIN_KEYS if k not in seen]
    if missing:
        fail("missing fixture origin key(s): " + ", ".join(missing))
    for key in ORIGIN_KEYS:
        tag, value = seen[key]
        if tag != "string":
            fail("%s must be a <string>, got <%s>" % (key, tag))
        if value != expected[key]:
            fail("%s=%r does not equal expected %r" % (key, value, expected[key]))
    print("FIXTURE")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))

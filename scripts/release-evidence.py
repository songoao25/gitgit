#!/usr/bin/env python3
"""v239 release evidence package (兜兜 gate 2/5): fail-closed.
Checks STABILITY spec, rollback script, workflow SHA pins, secret patterns;
writes .release-evidence.json with timestamps + key file sha256."""
import hashlib, json, os, re, sys
from datetime import datetime, timezone
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def read(p):
    with open(os.path.join(ROOT, p), encoding="utf-8", errors="ignore") as f: return f.read()
fails = []
for p in ("STABILITY.md", "scripts/rollback.py", "OPS.md", "COMPONENTS.md"):
    if not os.path.exists(os.path.join(ROOT, p)): fails.append(f"missing {p}")
for wf in os.listdir(os.path.join(ROOT, ".github/workflows")):
    for m in re.finditer(r"uses:\s*(\S+)", read(f".github/workflows/{wf}")):
        if not re.search(r"@[0-9a-f]{40}$", m.group(1)): fails.append(f"unpinned action {wf}: {m.group(1)}")
secret_re = re.compile(r"(ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk-[A-Za-z0-9]{32,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)")
for base in ("site", "scripts", "tests"):
    for dp, _, fns in os.walk(os.path.join(ROOT, base)):
        for fn in fns:
            p = os.path.relpath(os.path.join(dp, fn), ROOT)
            if fn.endswith((".png", ".jpg", ".apk", ".ico")): continue
            if secret_re.search(read(p)): fails.append(f"secret pattern in {p}")
ver = re.search(r"\?v=(\d+)", read("site/index.html")).group(1)
hashes = {p: hashlib.sha256(open(os.path.join(ROOT, p), "rb").read()).hexdigest()
          for p in ("site/index.html", "site/styles.css", "site/app.js", "STABILITY.md")}
ev = {"version": int(ver), "at": datetime.now(timezone.utc).isoformat(),
      "gates": {"static_secret_scan": not fails, "deps_pinned": not any("unpinned" in f for f in fails),
                "spec_present": os.path.exists(os.path.join(ROOT, "STABILITY.md")),
                "rollback_present": os.path.exists(os.path.join(ROOT, "scripts/rollback.py")),
                "independent_audit": "兜兜 long-term audit 1-5 (v239)",
                "real_device_acceptance": "pending 维护者"},
      "sha256": hashes, "fails": fails}
with open(os.path.join(ROOT, ".release-evidence.json"), "w") as f: json.dump(ev, f, ensure_ascii=False, indent=1)
if fails: sys.exit("RELEASE EVIDENCE FAIL: " + "; ".join(fails))
print(f"release evidence OK v{ver} -> .release-evidence.json")

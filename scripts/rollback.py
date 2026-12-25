#!/usr/bin/env python3
"""v239 rollback (兜兜 gate 3): dry-run by default lists Pages deployments;
--execute rolls back to the previous production deployment via wrangler."""
import subprocess, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = ["python3", os.path.join(ROOT, "wrangler_run.py"), "pages", "deployment", "list",
        "--project-name", "gitgit", "--environment", "production"]
print(" ".join(args[2:])); r = subprocess.run(args, capture_output=True, text=True)
print(r.stdout[-2000:] or r.stderr[-1000:])
if "--execute" not in sys.argv:
    print("dry-run only; re-run with --execute <deployment-id> to roll back"); sys.exit(0)
dep = sys.argv[sys.argv.index("--execute") + 1]
sys.exit(subprocess.run(["python3", os.path.join(ROOT, "wrangler_run.py"), "pages",
    "deployment", "rollback", dep, "--project-name", "gitgit"]).returncode)

#!/usr/bin/env python3
"""Deploy-lag watchdog (2026-12-25, 维护者: why is every update late?).

Root cause was batch accumulation: v274 live while local stacked to
v293, review + quota gate + acceptance all serial, no fixed cadence,
so one screenshot-gate failure (overflow) blocked 19 versions at once.

This check only MEASURES and ALERTS; it never deploys (publish stays
维护者's manual call, deploy stays scripts/deploy-serial.py only).

Alert rule (OPS 及时部署机制): local ahead of live by >2 versions,
or any lag older than 24h, is an alert that must be pushed forward
the same day (fix gate -> deploy -> readback), not stacked further.

Usage: python3 scripts/deploy-lag-check.py [--json]
Exit: 0 in sync / 2 lagging within budget / 3 alert / 4 unknown.
State: scripts/.deploy-lag-state.json records when the current lag
was first seen, so the 24h clock survives across runs.
"""
import json
import os
import re
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://gitgit.songsong.win"
STATE = os.path.join(ROOT, "scripts", ".deploy-lag-state.json")
MAX_LAG_VERSIONS = 1
MAX_LAG_HOURS = 24


def local_version():
    with open(os.path.join(ROOT, "site", "index.html"), encoding="utf-8") as f:
        m = re.search(r"styles\.css\?v=(\d+)", f.read())
    return int(m.group(1)) if m else None


def live_version():
    # curl, same as deploy-serial fetch_full: urllib gets CF 403 here.
    proc = subprocess.run(
        ["curl", "-s", "-m", "30", "-H", "Cache-Control: no-cache",
         SITE + "/?lagcheck=1"],
        capture_output=True, timeout=40)
    html = proc.stdout.decode("utf-8", "replace")
    m = re.search(r"styles\.css\?v=(\d+)", html)
    return int(m.group(1)) if m else None


def quota_blocked():
    return [n for n in (".quota-stop", ".quota-unknown")
            if os.path.exists(os.path.join(ROOT, "scripts", n))]


def main():
    as_json = "--json" in sys.argv
    now = time.time()
    try:
        local, live = local_version(), live_version()
    except Exception as e:  # unknown is reported, never treated as 0
        print(json.dumps({"status": "unknown", "error": str(e)})
              if as_json else f"DEPLOY-LAG UNKNOWN: {e}")
        return 4
    if local is None or live is None:
        print(f"DEPLOY-LAG UNKNOWN: local={local} live={live}")
        return 4
    lag = local - live
    state = {}
    if os.path.exists(STATE):
        try:
            with open(STATE, encoding="utf-8") as f:
                state = json.load(f)
        except Exception:
            state = {}
    if lag <= 0:
        state = {"local": local, "live": live, "lag_since": None}
        status, code = "in-sync", 0
        age_h = 0.0
    else:
        # clock starts when this (or a smaller) lag was first seen;
        # a growing lag never resets the 24h deadline.
        since = state.get("lag_since") or now
        state = {"local": local, "live": live, "lag_since": since}
        age_h = (now - since) / 3600
        if lag > MAX_LAG_VERSIONS or age_h > MAX_LAG_HOURS:
            status, code = "alert", 3
        else:
            status, code = "lagging", 2
    with open(STATE, "w", encoding="utf-8") as f:
        json.dump(state, f)
    out = {"status": status, "local": local, "live": live, "lag": lag,
           "lag_age_hours": round(age_h, 2),
           "quota_blocked": quota_blocked(),
           "rule": f"lag>{MAX_LAG_VERSIONS} versions or >{MAX_LAG_HOURS}h = alert"}
    if as_json:
        print(json.dumps(out, ensure_ascii=False))
    else:
        print(f"DEPLOY-LAG {status.upper()}: local v{local} live v{live} "
              f"lag {lag} version(s), age {age_h:.1f}h"
              + (f", quota blocked {out['quota_blocked']}"
                 if out["quota_blocked"] else ""))
        if status == "alert":
            print("推进: 当天修门->串行部署->回读, 禁继续攒批 (OPS 及时部署机制)")
    return code


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Cloudflare 全额度监控（成体系，2026-12-22 维护者定）。

查 KV / D1 / Workers / Pages Functions / Analytics Engine 当日(UTC)用量，
按 10/20/30/50/70/90% 分级；快速消耗 = 最近 1 小时用量 > 日限额 10%
或 > 此前小时中位数 5 倍（且绝对量 > 日限额 2%）。
快速消耗或 >=90% 时写 scripts/.quota-stop 制止标记：push_repo.py 见标记
拒绝推送部署类高写入，等维护者审核后删标记才继续（--clear-stop）。
退出码：0 正常 / 2 达 10%+ 分级提醒 / 3 快速消耗或 >=90% 必须报告审核。
凭证走 surrogate，永不打印。用法: python3 scripts/cf-quota-monitor.py [--json] [--clear-stop]
"""
import json
import os
import statistics
import sys
import urllib.request
from datetime import datetime, timedelta, timezone

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STOP = os.path.join(ROOT, "scripts", ".quota-stop")
UNKNOWN_STOP = os.path.join(ROOT, "scripts", ".quota-unknown")
STATE = os.path.join(ROOT, "scripts", ".cf-quota-state.json")
ACCOUNT = "e21f389344caa38ff8027ebd794865a0"
THRESHOLDS = [10, 20, 30, 50, 70, 90]
# 免费档日限额（UTC 日重置 = 北京时间 08:00）
LIMITS = {
    "kv_read": 100_000, "kv_write": 1_000, "kv_delete": 1_000, "kv_list": 1_000,
    "d1_rows_read": 5_000_000, "d1_rows_written": 100_000,
    # v190 Pages Functions count against the SAME Workers Free
    # 100k/day pool; separate limits understated usage (13.9+10.3
    # reported, 24.2 actual). One merged key; sources keep split.
    "workers_requests": 100_000,
    "analytics_engine_writes": 100_000,
}
LABELS = {
    "kv_read": "KV 读", "kv_write": "KV 写", "kv_delete": "KV 删", "kv_list": "KV 列",
    "d1_rows_read": "D1 读行", "d1_rows_written": "D1 写行",
    "workers_requests": "Workers+Pages Functions 请求",
    "analytics_engine_writes": "Analytics Engine 写",
}


def gql(query):
    body = json.dumps({"query": query}).encode()
    req = urllib.request.Request(
        "https://api.cloudflare.com/client/v4/graphql", data=body,
        headers={"Content-Type": "application/json"})
    add_surrogate_to_request(req, "custom.cloudflare",
                             allowed_hosts=["api.cloudflare.com"])
    with urllib.request.urlopen(req, timeout=30) as resp:
        return read_json_response(resp)


def account_query(inner, start, end):
    return ('{ viewer { accounts(filter:{accountTag:"%s"}) { %s } } }'
            % (ACCOUNT, inner.replace("$S", start).replace("$E", end)))


def rows_of(data, dataset):
    try:
        return data["data"]["viewer"]["accounts"][0][dataset] or []
    except (KeyError, IndexError, TypeError):
        return None


def collect():
    now = datetime.now(timezone.utc)
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    fmt = "%Y-%m-%dT%H:%M:%SZ"
    start, end = day_start.strftime(fmt), now.strftime(fmt)
    # 每小时桶：datetimeHour 分组，快速消耗判定用
    queries = {
        "kv": account_query(
            'kvOperationsAdaptiveGroups(limit:1000, filter:{datetime_geq:"$S",datetime_lt:"$E"})'
            '{ sum{requests} dimensions{actionType datetimeHour} }', start, end),
        "d1": account_query(
            'd1AnalyticsAdaptiveGroups(limit:1000, filter:{datetime_geq:"$S",datetime_lt:"$E"})'
            '{ sum{rowsRead rowsWritten} dimensions{databaseId datetimeHour} }', start, end),
        "workers": account_query(
            'workersInvocationsAdaptive(limit:1000, filter:{datetime_geq:"$S",datetime_lt:"$E"})'
            '{ sum{requests} dimensions{scriptName datetimeHour} }', start, end),
        "pages": account_query(
            'pagesFunctionsInvocationsAdaptiveGroups(limit:1000, filter:{datetime_geq:"$S",datetime_lt:"$E"})'
            '{ sum{requests} dimensions{scriptName datetimeHour} }', start, end),
    }
    totals = {k: 0 for k in LIMITS}
    hourly = {k: {} for k in LIMITS}   # key -> {hour_iso: n}
    sources = {k: {} for k in LIMITS}  # key -> {source: n}
    unknown = []

    def add(key, n, hour, source):
        totals[key] += n
        if hour:
            hourly[key][hour] = hourly[key].get(hour, 0) + n
        if source:
            sources[key][source] = sources[key].get(source, 0) + n

    for name, q in queries.items():
        try:
            data = gql(q)
        except Exception as e:  # 网络/权限：报未知，不假装 0
            unknown.append(f"{name}: {type(e).__name__}")
            continue
        if data.get("errors"):
            unknown.append(f"{name}: {data['errors'][0].get('message', 'error')[:120]}")
            continue
        # v190 limit:1000 silent truncation understates quota:
        # exactly-1000 rows = possibly truncated -> unknown, never normal.
        for _ds in ("kvOperationsAdaptiveGroups", "d1AnalyticsAdaptiveGroups",
                    "workersInvocationsAdaptive",
                    "pagesFunctionsInvocationsAdaptiveGroups"):
            _rows = rows_of(data, _ds)
            if _rows is not None and len(_rows) >= 1000:
                unknown.append(f"{name}: truncated at limit 1000")
        if name == "kv":
            rows = rows_of(data, "kvOperationsAdaptiveGroups")
            if rows is None:
                unknown.append("kv: no data"); continue
            for r in rows:
                act = (r.get("dimensions") or {}).get("actionType", "")
                key = {"read": "kv_read", "write": "kv_write",
                       "delete": "kv_delete", "list": "kv_list"}.get(act)
                if key:
                    add(key, (r.get("sum") or {}).get("requests", 0),
                        (r.get("dimensions") or {}).get("datetimeHour"), act)
        elif name == "d1":
            rows = rows_of(data, "d1AnalyticsAdaptiveGroups")
            if rows is None:
                unknown.append("d1: no data"); continue
            for r in rows:
                d = r.get("dimensions") or {}
                add("d1_rows_read", (r.get("sum") or {}).get("rowsRead", 0),
                    d.get("datetimeHour"), d.get("databaseId"))
                add("d1_rows_written", (r.get("sum") or {}).get("rowsWritten", 0),
                    d.get("datetimeHour"), d.get("databaseId"))
        elif name == "workers":
            rows = rows_of(data, "workersInvocationsAdaptive")
            if rows is None:
                unknown.append("workers: no data"); continue
            for r in rows:
                d = r.get("dimensions") or {}
                add("workers_requests", (r.get("sum") or {}).get("requests", 0),
                    d.get("datetimeHour"), d.get("scriptName"))
        elif name == "pages":
            rows = rows_of(data, "pagesFunctionsInvocationsAdaptiveGroups")
            if rows is None:
                unknown.append("pages: no data"); continue
            for r in rows:
                d = r.get("dimensions") or {}
                add("workers_requests", (r.get("sum") or {}).get("requests", 0),
                    d.get("datetimeHour"), "pages:" + str(d.get("scriptName")))  # v190 merged pool
    # Analytics Engine 无 GraphQL 数据集：走 SQL API 数近 24h 数据点
    # （gitgit_events 唯一数据集；近 24h 是日限额的保守上界）
    try:
        q = ("SELECT SUM(_sample_interval) AS n FROM gitgit_events "
             "WHERE timestamp > NOW() - INTERVAL '1' DAY FORMAT JSON")
        req = urllib.request.Request(
            f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}"
            "/analytics_engine/sql", data=q.encode(),
            headers={"Content-Type": "text/plain"})
        add_surrogate_to_request(req, "custom.cloudflare",
                                 allowed_hosts=["api.cloudflare.com"])
        with urllib.request.urlopen(req, timeout=30) as resp:
            ae = read_json_response(resp)
        add("analytics_engine_writes", int(ae["data"][0]["n"]), None,
            "gitgit_events(近24h)")
    except Exception as e:
        unknown.append(f"ae: {type(e).__name__}")
    return totals, hourly, sources, unknown, now


def assess(totals, hourly, sources, now, prev_state=None):
    items, worst = [], 0
    cur_hour = now.replace(minute=0, second=0, microsecond=0)
    for key, limit in LIMITS.items():
        used = totals[key]
        pct = used / limit * 100 if limit else 0
        level = max([t for t in THRESHOLDS if pct >= t], default=0)
        # v189 rolling 60min: current bucket + previous bucket weighted
        # by the minutes of it still inside the window. The old max()
        # missed cross-bucket bursts (90+90 across the hour = 18% of
        # a 1000 limit read as 90) and kept flagging a finished hour.
        buckets = hourly[key]
        parsed = {}
        for h, n in buckets.items():
            try:
                parsed[datetime.fromisoformat(h.replace("Z", "+00:00"))] = n
            except ValueError:
                continue
        frac_prev = (60 - now.minute) / 60
        last = parsed.get(cur_hour, 0) + \
            parsed.get(cur_hour - timedelta(hours=1), 0) * frac_prev
        if not parsed and prev_state and not prev_state.get("unknown"):  # v202 unknown partial zeros must not poison AE diff
            # AE has no hourly buckets: diff consecutive state totals
            try:
                prev_at = datetime.strptime(
                    prev_state["at_utc"], "%Y-%m-%dT%H:%M:%SZ").replace(
                        tzinfo=now.tzinfo)
                mins = (now - prev_at).total_seconds() / 60
                prev_used = next(i["used"] for i in prev_state["items"]
                                 if i["key"] == key)
                if 5 <= mins <= 180 and used >= prev_used:
                    last = (used - prev_used) * 60 / mins
            except Exception:
                pass
        prev = [n for h, n in buckets.items()
                if h < (cur_hour - timedelta(hours=1)).strftime("%Y-%m-%dT%H:00:00Z")]
        median = statistics.median(prev) if prev else 0
        rapid = last > limit * 0.10 or (
            median > 0 and last > median * 5 and last > limit * 0.02)
        top = sorted(sources[key].items(), key=lambda x: -x[1])[:3]
        items.append({"key": key, "label": LABELS[key], "used": used,
                      "limit": limit, "pct": round(pct, 2), "level": level,
                      "last_hour": last, "rapid": rapid,
                      "top_sources": top})
        if rapid or pct >= 90:
            worst = max(worst, 3)
        elif level >= 10:
            worst = max(worst, 2)
    return items, worst


def main():
    if "--clear-stop" in sys.argv:
        if os.path.exists(STOP):
            os.remove(STOP)
            print("制止标记已清除（维护者审核后）")
        else:
            print("无制止标记")
        return 0
    totals, hourly, sources, unknown, now = collect()
    prev_state = None
    try:
        with open(STATE) as f:
            prev_state = json.load(f)
    except Exception:
        pass
    items, worst = assess(totals, hourly, sources, now, prev_state)
    report = {"at_utc": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
              "items": items, "unknown": unknown, "worst": worst}
    # v200 unknown must not overwrite last-known usage with partial
    # zeros, and must STOP high writes at the execution layer
    # (deploy/push), not just print a warning. Recovery (a clean
    # run) clears the unknown marker automatically; rapid/90%
    # stop still needs 维护者 review (--clear-stop).
    if unknown and prev_state and not prev_state.get("unknown"):
        report["last_known"] = {"at_utc": prev_state.get("at_utc"),
                                "items": prev_state.get("items")}
    elif prev_state and prev_state.get("last_known"):
        report["last_known"] = prev_state["last_known"]
    _tmp = STATE + ".tmp"
    with open(_tmp, "w") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
        f.flush()
        os.fsync(f.fileno())
    os.replace(_tmp, STATE)
    if unknown:
        with open(UNKNOWN_STOP, "w") as f:
            f.write(json.dumps({"at": report["at_utc"], "unknown": unknown},
                               ensure_ascii=False))
    elif os.path.exists(UNKNOWN_STOP):
        os.remove(UNKNOWN_STOP)
    if worst >= 3:
        bad = [i for i in items if i["rapid"] or i["pct"] >= 90]
        with open(STOP, "w") as f:
            f.write(json.dumps({"at": report["at_utc"], "bad": bad},
                               ensure_ascii=False))
    if "--json" in sys.argv:
        print(json.dumps(report, ensure_ascii=False, indent=1))
    else:
        print(f"CF 额度 {report['at_utc']} UTC（日限额，北京 08:00 重置）")
        for i in items:
            flag = " ⚠快速消耗" if i["rapid"] else (
                f" ⚠{i['level']}%" if i["level"] else "")
            src = "，来源 " + ", ".join(f"{s}:{n}" for s, n in i["top_sources"]) \
                if i["top_sources"] and i["used"] else ""
            print(f"- {i['label']}: {i['used']}/{i['limit']} ({i['pct']}%)"
                  f" 最近1h {i['last_hour']}{flag}{src}")
        for u in unknown:
            print(f"- 未知（查询失败，不当 0）: {u}")
        if worst >= 3:
            print("结论: 快速消耗或 >=90%，已写制止标记，停高写入并报告维护者审核。")
        elif worst == 2:
            print("结论: 已达 10%+ 分级，报告维护者知悉。")
        elif unknown:
            print("结论: 监控查询失败，额度未知，已写 .quota-unknown 制止标记，"
                  "停高写入；监控恢复自动清除。")
        else:
            print("结论: 全部 <10%，正常。")
    return 3 if unknown else worst  # v200 blind monitor = stop, exit 3


if __name__ == "__main__":
    sys.exit(main())

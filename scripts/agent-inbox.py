#!/usr/bin/env python3
"""Agent inbox for gitgit: discover authorized tasks and GPT review feedback.

Read-only discovery. Trust boundary, in order:
1. The author must be the maintainer account with OWNER association.
   A "GPT-REVIEW:" marker from anyone else is data, never actionable,
   and its body is never emitted.
2. A review must be structured: first line "GPT-REVIEW:<full 40-hex
   SHA>", a "负责人：Muse" line, and a conclusion line. On a pull
   request the SHA must equal that PR's current head SHA; stale-head
   reviews are not actionable.
3. Only allowlisted work is queued: watched issues and PR branches
   explicitly mapped below. Every other open PR (including other
   agents' client PRs) is ignored, not treated as a work queue.

Delivery is pending/ack: a trusted item is stored as pending and
re-emitted until the executor acknowledges it with --ack, so a failed
run never loses a task and an acked item is never delivered again.
State lives outside the repo, is guarded by a single-writer lock, and
is saved atomically. Any helper failure aborts before state advances.
Only GET requests are made; nothing here writes to GitHub.
"""
import fcntl
import json
import os
import re
import subprocess
import sys

HELPER = os.path.expanduser(
    "~/workspace/custom-connectors/custom.github-classic/bin/gh_api.py")
STATE = os.path.expanduser("~/.config/gitgit/agent-inbox-state.json")
REPO = "songoao25/gitgit"
MAINTAINER = "songoao25"
WATCH_ISSUES = [28, 30, 34]
# branch -> authorized scope. PRs not listed here are never queued.
AUTHORIZED_PRS = {
    "fix/issue-28-feed-resilience-30-env-isolation": {"issues": [28, 30]},
    "infra/issue-34-agent-inbox": {"issues": [34]},
    # Paused: overlaps the feed-resilience PR. Discovered, not queued.
    "fix/issue-28-30-first-batch": {"issues": [28, 30], "paused": True},
}
REVIEW_HEAD = re.compile(r"^GPT-REVIEW:([0-9a-f]{40})\s*$")
CONCLUSIONS = ("PASS", "CHANGES_REQUIRED", "BLOCKED")


class InboxError(RuntimeError):
    pass


def gh(path):
    env = dict(os.environ, GH_FULL="1")
    out = subprocess.run(["python3", HELPER, "GET", path],
                         capture_output=True, text=True, env=env, timeout=60)
    if out.returncode != 0:
        raise InboxError(f"helper failed for {path}: rc={out.returncode}")
    try:
        return json.loads(out.stdout)
    except (ValueError, TypeError) as exc:
        raise InboxError(f"helper returned non-JSON for {path}") from exc


def gh_all(path, fetch=gh):
    """Fetch every page of a list endpoint; fail loudly on bad shape."""
    items, page = [], 1
    sep = "&" if "?" in path else "?"
    while True:
        batch = fetch(f"{path}{sep}per_page=100&page={page}")
        if not isinstance(batch, list):
            raise InboxError(f"expected list from {path}, got "
                             f"{type(batch).__name__}")
        items.extend(batch)
        if len(batch) < 100:
            return items
        page += 1


def parse_review(body):
    """Return the reviewed SHA if body is a structured review, else None."""
    if not isinstance(body, str):
        return None
    lines = body.splitlines()
    if not lines:
        return None
    match = REVIEW_HEAD.match(lines[0].strip())
    if not match:
        return None
    head = "\n".join(lines[:6])
    if "负责人：Muse" not in head and "负责人: Muse" not in head:
        return None
    if not any(word in head for word in CONCLUSIONS):
        return None
    return match.group(1)


def is_trusted_author(comment):
    user = comment.get("user") or {}
    return (user.get("login") == MAINTAINER
            and comment.get("author_association") == "OWNER")


def classify(comment, *, source, number, head_sha=None, paused=False):
    """Return a queue item for a trusted comment, else None.

    Untrusted or unverifiable comments produce nothing at all: their
    bodies never reach the executor's prompt.
    """
    if paused or not is_trusted_author(comment):
        return None
    body = comment.get("body") or ""
    reviewed = parse_review(body)
    if source == "pr":
        # On a PR only a structured review of the current head counts.
        if reviewed is None or reviewed != head_sha:
            return None
        kind = "review"
    else:
        # On a watched issue a maintainer task counts; a review marker
        # there cannot be tied to a current head, so it does not.
        if reviewed is not None or "GPT-REVIEW:" in body:
            return None
        kind = "task"
    return {
        "key": f"{source}:{number}:{comment['id']}:{reviewed or '-'}",
        "kind": kind,
        "source": source,
        "number": number,
        "comment_id": comment["id"],
        "reviewed_sha": reviewed,
        "body": body,
    }


def collect(fetch=gh):
    """All currently actionable trusted items. Pure read; no state."""
    items = []
    for num in WATCH_ISSUES:
        for c in gh_all(f"/repos/{REPO}/issues/{num}/comments", fetch):
            item = classify(c, source="issue", number=num)
            if item:
                items.append(item)
    for pr in gh_all(f"/repos/{REPO}/pulls?state=open", fetch):
        branch = (pr.get("head") or {}).get("ref")
        scope = AUTHORIZED_PRS.get(branch)
        if scope is None:
            continue  # not authorized work; never queued
        head_sha = pr["head"]["sha"]
        paused = bool(scope.get("paused"))
        for endpoint in (f"/repos/{REPO}/issues/{pr['number']}/comments",
                         f"/repos/{REPO}/pulls/{pr['number']}/reviews"):
            for c in gh_all(endpoint, fetch):
                item = classify(c, source="pr", number=pr["number"],
                                head_sha=head_sha, paused=paused)
                if item:
                    item["branch"] = branch
                    item["issues"] = scope["issues"]
                    items.append(item)
    return items


def load_state(path=STATE):
    if not os.path.exists(path):
        return {"pending": {}, "acked": [], "acked_shas": []}
    with open(path) as fh:
        state = json.load(fh)
    state.setdefault("pending", {})
    state.setdefault("acked", [])
    state.setdefault("acked_shas", [])
    return state


def save_state(state, path=STATE):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.tmp.{os.getpid()}"
    with open(tmp, "w") as fh:
        json.dump(state, fh, ensure_ascii=False)
        fh.flush()
        os.fsync(fh.fileno())
    os.replace(tmp, path)


def merge_pending(state, items):
    """Add newly trusted items to pending; acked items never return."""
    acked = set(state["acked"])
    for item in items:
        if item["key"] not in acked:
            state["pending"][item["key"]] = item
    return state


def ack(state, keys):
    for key in keys:
        item = state["pending"].pop(key, None)
        if key not in state["acked"]:
            state["acked"].append(key)
        if item and item.get("reviewed_sha"):
            if item["reviewed_sha"] not in state["acked_shas"]:
                state["acked_shas"].append(item["reviewed_sha"])
    state["acked"] = state["acked"][-1000:]
    state["acked_shas"] = state["acked_shas"][-200:]
    return state


def main(argv=None, fetch=gh, state_path=STATE):
    argv = list(sys.argv[1:] if argv is None else argv)
    os.makedirs(os.path.dirname(state_path), exist_ok=True)
    lock_fh = open(state_path + ".lock", "a+")
    try:
        fcntl.flock(lock_fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print(json.dumps({"wake": False, "locked": True, "pending": []}))
        return 3
    state = load_state(state_path)
    if argv[:1] == ["--ack"]:
        save_state(ack(state, argv[1:]), state_path)
        print(json.dumps({"wake": bool(state["pending"]),
                          "pending": sorted(state["pending"])}))
        return 0
    # Collect first: on any helper failure this raises and the state
    # file is left untouched, so nothing is marked seen or lost.
    items = collect(fetch)
    merge_pending(state, items)
    save_state(state, state_path)
    pending = [state["pending"][k] for k in sorted(state["pending"])]
    print(json.dumps({"wake": bool(pending), "pending": pending},
                     ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except InboxError as exc:
        print(json.dumps({"wake": False, "error": str(exc)}))
        sys.exit(1)

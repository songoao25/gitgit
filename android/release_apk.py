#!/usr/bin/env python3
"""Publish gitgit APK to GitHub Releases (songoao25/gitgit).
Credential stays a surrogate; never printed. Keystore never uploaded."""
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request  # noqa: E402

ROOT = os.path.dirname(os.path.abspath(__file__))
VERSION = __import__("re").search(r'versionName="([^"]+)"', open(os.path.join(ROOT,"AndroidManifest.xml")).read()).group(1)
APK = os.path.join(ROOT, f"gitgit-{VERSION}.apk")
TAG = f"v{VERSION}"


def call(method, url, body=None, raw=None, ctype="application/json"):
    headers = {"Accept": "application/vnd.github+json",
               "X-GitHub-Api-Version": "2022-11-28",
               "User-Agent": "gitgit-release/1.0"}
    payload = raw if raw is not None else (json.dumps(body).encode() if body else None)
    if payload:
        headers["Content-Type"] = ctype
    req = urllib.request.Request(url, data=payload, method=method, headers=headers)
    add_surrogate_to_request(req, "custom.github-classic",
                             allowed_hosts=["api.github.com", "uploads.github.com"])
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


data = open(APK, "rb").read()
sha = hashlib.sha256(data).hexdigest()
notes = (
    "gitgit 安卓官方安装包 / Official Android package\n\n"
    "- 包名 Package: `win.songsong.gitgit`\n"
    "- 全屏 WebView 套壳 https://gitgit.songsong.win，深链直达作者主页 / Fullscreen shell with deep links\n"
    "- 网页版加主屏幕同样可用，APK 为安卓可选 / Home-screen web app works too\n"
    f"- SHA-256: `{sha}`\n"
    f"- 下载 Download: https://gitgit.songsong.win/download/gitgit-{VERSION}.apk\n"
    "- 更新：新版在本页发布，站内「添加到主屏幕」入口同步更新链接 / Updates ship here; the in-site install entry follows\n"
)
s, rel = call("GET", f"https://api.github.com/repos/songoao25/gitgit/releases/tags/{TAG}")
if s != 200:
    s, rel = call("POST", "https://api.github.com/repos/songoao25/gitgit/releases", {
        "tag_name": TAG, "name": f"gitgit {TAG}", "body": notes, "draft": False,
        "prerelease": False})
    print("create release:", s)
else:
    print("release exists:", s)
    s, rel = call("PATCH", rel["url"], {"body": notes})
    print("update notes:", s)
for asset in rel.get("assets", []):
    if asset["name"] == os.path.basename(APK):
        s, _ = call("DELETE", asset["url"])
        print("delete old asset:", s)
upload_url = rel["upload_url"].split("{")[0] + f"?name={os.path.basename(APK)}"
s, asset = call("POST", upload_url, raw=data,
                ctype="application/vnd.android.package-archive")
print("upload asset:", s)
print("download:", asset.get("browser_download_url"))

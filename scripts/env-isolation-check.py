#!/usr/bin/env python3
"""Environment isolation gate (issue #30).

Fails closed if preview/staging could write to production:
- site/wrangler.toml must declare env.production and env.preview
  explicitly, each specifying every non-inheritable key present
  at top level (vars, d1_databases, analytics_engine_datasets),
  per Cloudflare Pages wrangler-configuration docs.
- Preview must not reference the production D1 database id, the
  production analytics dataset, or the production OAuth client
  unless it also declares its own OAUTH_REDIRECT_URI (separate
  OAuth app) — and even then the client id must differ.
- Functions must not hardcode the production auth landing or
  production edge-cache keys outside _lib/session.js helpers.

Read-only: no deploy, no Cloudflare API, no secrets.
Run: python3 scripts/env-isolation-check.py
"""
import pathlib
import re
import sys
import tomllib

ROOT = pathlib.Path(__file__).resolve().parent.parent
NON_INHERITABLE = ("vars", "d1_databases", "analytics_engine_datasets")
PROD_REDIRECT = "https://gitgit.songsong.win/api/auth/callback"


def main() -> int:
    errors = []
    cfg = tomllib.loads((ROOT / "site/wrangler.toml").read_text())
    env = cfg.get("env", {})
    for name in ("production", "preview"):
        if name not in env:
            errors.append(f"env.{name} missing from site/wrangler.toml")
            continue
        for key in NON_INHERITABLE:
            if key in cfg and key not in env[name]:
                errors.append(
                    f"env.{name} does not specify {key} "
                    "(non-inheritable: deploy validation would fail)")
    if errors:
        return report(errors)

    prod, prev = env["production"], env["preview"]
    if prod.get("vars", {}).get("APP_ENV") != "production":
        errors.append("env.production APP_ENV must be 'production'")
    if prev.get("vars", {}).get("APP_ENV") != "preview":
        errors.append("env.preview APP_ENV must be 'preview'")

    prod_d1 = {d.get("database_id") for d in prod.get("d1_databases", [])}
    prev_d1 = {d.get("database_id") for d in prev.get("d1_databases", [])}
    if not prod_d1:
        errors.append("env.production has no D1 binding")
    if prod_d1 & prev_d1:
        errors.append("preview shares the production D1 database id")

    prod_ae = {d.get("dataset") for d in prod.get("analytics_engine_datasets", [])}
    prev_ae = {d.get("dataset") for d in prev.get("analytics_engine_datasets", [])}
    if prod_ae & prev_ae:
        errors.append("preview shares the production analytics dataset")

    prod_client = prod.get("vars", {}).get("GITHUB_CLIENT_ID")
    prev_vars = prev.get("vars", {})
    prev_client = prev_vars.get("GITHUB_CLIENT_ID")
    if prev_client and prev_client == prod_client:
        errors.append("preview uses the production OAuth client id")
    if prev_client and not prev_vars.get("OAUTH_REDIRECT_URI"):
        errors.append("preview OAuth client without its own OAUTH_REDIRECT_URI")
    if prev_vars.get("OAUTH_REDIRECT_URI") == PROD_REDIRECT:
        errors.append("preview OAUTH_REDIRECT_URI points at production")

    # No production auth landing / cache key hardcoded outside the
    # session helpers that namespace by environment.
    for path in sorted((ROOT / "site/functions").rglob("*.js")):
        if path.name == "session.js":
            continue
        text = path.read_text()
        if "gitgit.songsong.win/?auth=" in text:
            errors.append(f"{path.relative_to(ROOT)} hardcodes production "
                          "auth landing; use authLandingOrigin()")
        if re.search(r'new Request\(\s*`https://gitgit\.songsong\.win/', text) or \
           re.search(r'new Request\(\s*"https://gitgit\.songsong\.win/', text):
            errors.append(f"{path.relative_to(ROOT)} hardcodes a production "
                          "edge-cache key; use envCacheKey()")
    return report(errors)


def report(errors) -> int:
    if errors:
        for e in errors:
            print(f"FAIL env-isolation: {e}")
        return 1
    print("PASS env-isolation: preview cannot reach production "
          "D1/analytics/OAuth/cache; both environments explicit")
    return 0


if __name__ == "__main__":
    sys.exit(main())

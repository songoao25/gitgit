# Release gate plan (issue #30)

## Current state
main is unprotected. feed.yml used to push site/feed.json straight
to main. deploy-serial.py deployed to Pages, then pushed; CI guards
ran after the fact.

## What this PR changes
1. feed publishes through the feed-pool branch and a PR with
   auto-merge. Only site/feed.json changes. Guards run on the PR.
   The bot never bypasses the code gate. Rollback is reverting the
   squash merge commit; the pool also self-heals next refresh.
2. deploy-serial.py gains --check-only: guards, browser
   regressions, server behaviour and feed logic run first, the
   candidate snapshot sha256 is printed for the approval record,
   and nothing is deployed, pushed or refreshed.
3. guards.yml runs tests/browser-regressions.mjs on every PR.

## Needs maintainer confirmation (not done here)
Turn on main branch protection after this PR merges and one feed
PR cycle is observed green:
- Require a pull request before merging
- Require status check: guards
- Block force pushes and branch deletion
- Allow auto-merge (needed by the feed PR)
Deploy then becomes: PR merged (checked commit) -> check-only
snapshot approved -> deploy that tree -> readback version/SHA ->
rollback by redeploying the previous version tree.

## Rollback drill record (2026-12-25, dry run)
- check-only on v357: PASS, snapshot
  sha256=fc7395afc69fea7d8ff28f2614d605a1deb3f5934f42fc3162a5375bfc703f10
- Nothing was deployed or pushed during the drill.
- Full preview -> approve -> deploy -> readback -> rollback drill
  still needs a preview deploy slot; not run against production.

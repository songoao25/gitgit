# Environments: Dev / Staging / Production (issue #30)

## What exists after this change

| | Dev | Staging (Preview) | Production |
|---|---|---|---|
| Address | local `wrangler pages dev` | `staging.gitgit.pages.dev` branch alias once a `staging` branch is deployed as preview; every PR branch also gets its own `<hash>.gitgit.pages.dev` preview | `gitgit.songsong.win` (+ `gitgit.pages.dev` mirror) |
| Config | top-level `site/wrangler.toml` | `[env.preview]` | `[env.production]` |
| `APP_ENV` | `development` | `preview` | `production` |
| Comments D1 | local simulation only, never `--remote` | **none bound** — comments API returns 503 | `gitgit-comments` |
| Analytics | none | **none bound** — stats are a no-op | `gitgit_events` |
| OAuth | disabled (no redirect URI) | disabled until a separate preview OAuth app exists | production OAuth app, exact registered redirect |
| Edge cache keys | namespaced | namespaced (`/__env/preview/...`) | canonical |
| Indexing | n/a | Cloudflare sends `X-Robots-Tag: noindex` on preview deployments by default | indexed |

Preview deployments are public by default. Before staging carries
anything sensitive, enable the Cloudflare Access policy for preview
deployments in the dashboard (Settings → General → Enable access
policy). That is a maintainer dashboard action; no code change can
do it, and this PR does not change account permissions.

## Rules

1. Development never writes production. No direct deploy to the
   production branch from a working tree; a candidate is a reviewed
   commit, deployed to preview first, checked there (core paths +
   failure injection), then the same artifact is promoted.
2. Preview must never reference production D1/KV/Analytics/OAuth
   or session secrets. `python3 scripts/env-isolation-check.py`
   enforces this in CI and fails closed.
3. Secrets are per environment (`wrangler pages secret put` /
   dashboard), never in the repo. Preview secrets must be different
   values from production secrets.
4. To enable staging sign-in or comments later: create a separate
   staging D1 database / OAuth app, name them under `[env.preview]`
   in `site/wrangler.toml`, set preview-only secrets, and let the
   isolation gate verify they differ from production. Database
   migrations for staging never run against production; production
   migrations need separate maintainer approval.
5. Absolute URLs: auth landings and edge-cache keys are
   environment-aware (`authLandingOrigin`, `envCacheKey` in
   `site/functions/_lib/session.js`). The service worker and its
   caches are per-origin, so preview cannot write the production
   shell or feed cache. The pool mirror line
   (`gitgit.pages.dev/feed.json`) is a read-only public pool.
6. Rollback: redeploy the previous known-good production commit;
   preview rollback is redeploying the previous preview commit.
   Post-deploy verification is a read-only probe of first-screen
   render + feed + auth state, not HTTP 200 alone.

## Not done here (needs maintainer)

- No deployment was performed by this change: no preview URL is
  live yet, production is untouched. First staging deploy:
  `wrangler pages deploy . --project-name gitgit --branch staging`
  from the sealed candidate tree, then verify
  `staging.gitgit.pages.dev` (actual alias as returned by
  Cloudflare), production unchanged, and preview comments/auth
  degraded as above.
- Cloudflare Access policy for previews (dashboard).
- Separate staging D1/OAuth app if staging needs sign-in/comments.
- Branch protection and the approved-SHA production gate are
  tracked in the release-gate work (PR #31); this document does
  not replace them.

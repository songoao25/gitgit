# gitgit recommendation algorithm

English | [简体中文](ALGORITHM.zh-CN.md)

gitgit's feed ranking is fully open source. This document describes
exactly what runs in production; the code is `orderLocal()` and
`learnTaste()` in [`site/app.js`](site/app.js), the pool builder is
[`scripts/build-feed.mjs`](scripts/build-feed.mjs), and the pool score
is `scoreRepo()` in [`site/functions/_lib/enrich.js`](site/functions/_lib/enrich.js).
If this document and the code ever disagree, the code wins and the
document is a bug.

## Design constraints

- **Zero server quota for browsing.** Signed-out visitors download one
  static pool file and rank locally. No per-user server compute, no
  tracking profile on a server.
- **Taste stays on the device.** Language/topic/author preferences are
  learned and stored in `localStorage` only. They are never uploaded.
- **Honest freshness.** The pool rebuilds hourly; signed-in users also
  get a realtime supplement on their own GitHub quota. gitgit never
  claims signed-out realtime recommendation, because GitHub has no
  recommendation or Trending API.

## The funnel

Like every large feed system, gitgit is a funnel — recall, ranking,
re-ranking — scaled down to a static pool of ~420 repositories.

### 1. Recall (candidate generation)

Multiple candidate sources, merged and deduplicated:

| Source | What it finds |
| --- | --- |
| Hourly multi-query pool | GitHub Search queries per channel (hot, today, new, AI, self-hosted, tools, fun), rotating hourly so composition turns over |
| Signed-in live supplement | Fresh search results, followed authors' new repos, starred-adjacent repos, notification-related repos — on the user's own GitHub quota, interleaved 1:3, source-labelled |
| Following channel | New repos from followed authors (live, signed-in only) |

Hard filters before ranking: blocked authors, not-interested repos,
already-starred repos (signed-in), duplicates.

### 2. Ranking

Pool score (`scoreRepo`, computed at pool build time):

- `log10(stars+1) × 18` — popularity, log-scaled so mega-repos cannot
  permanently occupy the feed
- `min(30, log10(stars/ageDays+1) × 14)` — star velocity (rising)
- recency of last push: +14 (<2d) / +10 (<7d) / +6 (<30d) / +2 (<90d) / −6
- fork/star ratio, capped — real adoption, not just applause
- media: demo video +16, GIF +14, screenshot +10, +2 per extra slide
- description +5, license +4, topics up to +5 — completeness/quality

Local ranking (`orderLocal`, per device, per session):

```
w = poolScore × jitter(0.82–1.18, session-seeded)
  × freshness        1 + 0.12 × freshScale × 0.5^(pushAgeDays/14)
  × mediaQuality     1.06 (≥2 slides) / 1.03 (1) / 0.94 (none)
  × languageTaste    clamp(1 + langPref × 0.06 × personalScale, 0.4, 1.5)
  × topicTaste       clamp(1 + avgTopicPref × 0.07 × personalScale, 0.5, 1.45)
  × authorTaste      clamp(1 + authorPref × 0.05 × personalScale, 0.5, 1.4)
  × seenPenalty      0.35 if already seen
```

Randomness is deliberately small: jitter only breaks near-ties within
a session; it cannot promote a weak repo over a strong one.

### 3. Behaviour weights (taste learning)

In the spirit of the publicly described Douyin/TikTok objective
`Σ P(action) × V(action)`, each action teaches the on-device taste
model with a fixed value weight:

| Action | Weight |
| --- | --- |
| Fork (confirmed) | +2.5 |
| Star | +2.0 |
| Watch later | +1.2 |
| Open detail | +0.6 |
| Dwell ≥ 6s on a card | +0.5 |
| Quick skip < 1.2s | −0.15 |
| Unstar | −1.0 |
| Not interested | −1.5 |

A weight updates three preference tables: language (×1.0), each topic
(×0.7), author (×0.8), each clamped to [−5, 8]. Learning is immediate
(the next batch already reflects it) — the small-scale analogue of
real-time training.

### 4. Re-ranking: diversity + exploration

Greedy MMR-style selection (Maximal Marginal Relevance, Carbonell &
Goldstein 1998): each next card maximises score × similarity penalty
against the previous three cards — same language ×0.86 each, shared
topics up to −30%. The same author never appears twice in a row.

Exploration slot: every 6th card (every 4th/10th by panel setting,
one more often during cold start) prefers a strong candidate whose
topics the taste model knows least about, provided it is at least 55%
as strong as the best remaining candidate. Bounded exploration: the
feed keeps discovering new areas without ever serving a random weak
card, so it cannot collapse into a filter bubble.

### 5. User controls

Settings → Recommendation exposes three Less/Standard/More controls —
Explore new areas, Freshness, Match my taste — plus a one-tap taste
reset. The panel scales the constants above (`exploreEvery`,
`freshScale`, `personalScale`); it does not hide a second algorithm.

Personalization can be switched off entirely: off stops taste learning
and zeroes `personalScale`, leaving heat, freshness and exploration.
Following an author teaches author taste (+1.8; unfollow −1.2). Taste
decays with a 30-day half-life so old interests fade. The panel shows
your top languages/topics, and cold start offers interest picks that
seed topic taste directly.

## What we borrowed, and from whom

- **Douyin/TikTok (public descriptions):** the behaviour-value
  objective `Σ P(action) × V(action)`; multi-source recall; a
  re-ranking stage for diversity and exploration; cold-start
  exploration. Exact production weights are not public and are not
  claimed here.
- **ByteDance Monolith (open source, RecSys 2022):** real-time
  learning from fresh feedback instead of stale batch profiles —
  gitgit's version is immediate on-device updates.
- **Xiaohongshu (public engineering write-ups):** recall → coarse
  rank → fine rank funnel; minute-level freshness of the candidate
  pool; strong exposure for new content (our new/today channels and
  freshness decay).
- **X/Twitter (open-sourced algorithm):** named candidate sources with
  quotas, hard filters before scoring, weighted multi-action scoring.
- **YouTube / industry two-stage systems:** cheap recall first,
  expensive ranking second; never let one source dominate.
- **MMR (1998) and bandit exploration:** diversity penalty and a
  bounded exploration budget instead of pure exploitation.

## What we deliberately do not do

- No collaborative filtering ("users like you"): it would require
  collecting everyone's behaviour on a server. gitgit has no user
  behaviour database, by design.
- No engagement-maximising dark patterns: no infinite autoplay traps,
  no outrage weighting, no hidden sponsored insertion.
- No opaque personalisation: every constant above is in the public
  source, and the user can turn personalisation down or reset it.

## License

MITNC-1.0, same as the rest of gitgit. See [LICENSE](LICENSE).

- Comment weights: open comments +0.4, post comment +1.5 (v49, documented v122).

## How open is everyone (2026-12-25 research)

X open-sources code (not training data or model weights);
TikTok/Douyin publish principles and signal lists (no weight
values); Xiaohongshu publishes its engineering funnel and
minute-level updates (no official traffic-pool sizes or action
score tables). gitgit publishes every constant, keeps taste
on-device, and lets users switch it off or clear it. Full study
and landing list: `design/recommendation-research-20261225.md`.
Landed v297: why-this-repo explanations (detail + long-press
menu), search signals into taste (+0.35 per topic/language/keyword
term; exact repo/user lookups excluded), keyword blocking
(local list, matching repos leave the feed), and manual taste
sliders in settings (Douyin-style user control, -5..+8 per
topic/language). Next: explicit new-content exposure quota.

# Development process

Why regressions kept happening: one 8,000-line stylesheet with
tail overrides, mobile rules applied globally, no breakpoint
matrix in acceptance, and fixes verified on one surface only.
This process makes each change controlled and reversible.

## Rules

1. One writer per surface. Parallel agents audit and propose;
   a single owner edits a given file at a time.
2. Scope every rule. Mobile styles live inside their media
   query; a global rule must be justified for desktop too.
   No new tail-override blocks: edit the owning rule.
3. Component registry first. New surfaces reuse registered
   components (COMPONENTS.md); unregistered forms are rejected
   in review, not shipped.
4. Breakpoint matrix before deploy: 360 / 390 / 430 / 768 /
   1024 / 1440, light and dark, Chinese and English. Screenshot
   every changed surface at every width it renders at, measure
   alignment, optical centre (within 1px), overlap and spacing,
   fix, then screenshot again before presenting.
5. Guards stay minimal and fast: assert rendered values and
   geometry where practical, never source substrings, and add
   one only if the whole verification loop stays under 60
   seconds. Do not grow guard suites to paper over an incomplete
   fix.
6. Small batches, deploy immediately, read back live version
   and content hashes. Never stack un-deployed versions.
7. Render and review visual changes before presenting them.
   For authorized releases, passing CI on the current revision
   permits deployment and live verification. QAQ feedback is
   advisory. Record maintainer device acceptance separately.
8. Rollback is one step: each deploy is a single commit with a
   human message; reverting it restores the previous state.
9. Repository hygiene: no personal or decision-private material,
   no process artifacts (screenshots, shot scripts) in the
   public repo; old branches are deleted promptly.
10. Acceptance is the maintainer's real device. Sandbox evidence
    is labelled as such and never reported as acceptance.
11. Complete-system thinking: a change to logic, interaction,
    design or process is done only when its whole set of
    branches, states, counterparts, callers and affected stages
    is accounted for. If one side, case or path works, ask why
    the rest do not. Self-check before reporting; reviewers and
    acceptance must look for half-done work, missing branches,
    states, callers and workflow steps, not only the path shown
    — if the right side reveals the next tab, the left side
    cannot be left behind. Record what was verified and what is
    still missing.
12. Verification budget: test, review, push, deploy and merge
    must stay within one minute end to end. Do not add bulky
    guard tests or slow browser suites; fix the root cause and
    self-review the whole affected system first. If a check pushes
    the loop past one minute, shrink the check instead of slowing
    the pipeline.

## Review and acceptance self-check

Before any review or acceptance sign-off, think in complete
systems, not just the path that was demonstrated:

- What is the full set this change belongs to — branches, edge and
  failure cases, counterparts, same-pattern call sites, states,
  sizes, themes, languages, platforms, docs and release steps?
  Which members are done and which are not?
- Did we check the mirror/adjacent cases and the same pattern
  elsewhere, or only what the author touched? (If the right side
  reveals the next tab, why does the left side not?)
- Is the root cause fixed rather than a symptom patched, and is
  the verification covering the whole affected set instead of
  stacked guards?
- Does the whole test, review, push, deploy and merge loop still
  finish within one minute? If not, shrink the test weight instead
  of slowing the pipeline.
- If anything is partial, report an incomplete result and fix it
  before sign-off.

## Final refactor plan (IntentLoop adversarial review, 2026-12-25)

Verdict from proposer, red team and acceptance roles: do not
change language wholesale, change architecture. No stop-the-world
rewrite, no all-Rust frontend, no framework rewrite.

1. Compute layer: Rust to WASM, expand wiring (pool resident,
   search index, springs, ambient), JS fallback kept.
2. Interface layer: TypeScript strict mode, split by view,
   lazy load non-first-screen surfaces.
3. Style layer: native CSS layers, split by surface, delete
   duplicate selectors, mobile rules inside media queries.
4. Gesture layer: unified Pointer Events plus arbiter table,
   one state machine for channel, back, pull, carousel, sheet.
5. Native: Android Kotlin Compose, iOS SwiftUI, UniFFI Rust core.
6. Guards assert rendered values and geometry; breakpoint
   matrix screenshots gate every deploy; each step independent
   and revertible.

100x claims only per measured layer with denominator and daily
scale; end-to-end targets are first-screen gzip about 552KB to
about 300KB and deploy stable under 60 seconds.

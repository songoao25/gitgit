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
5. Computed-style guards for known regressions: assert the
   rendered values (transform, background, radius, visibility),
   not source substrings. Every fixed bug becomes a guard.
6. Small batches, deploy immediately, read back live version
   and content hashes. Never stack un-deployed versions.
7. Preview before production for visual system changes;
   production only after maintainer acceptance on a real device.
8. Rollback is one step: each deploy is a single commit with a
   human message; reverting it restores the previous state.
9. Repository hygiene: no personal or decision-private material,
   no process artifacts (screenshots, shot scripts) in the
   public repo; old branches are deleted promptly.
10. Acceptance is the maintainer's real device. Sandbox evidence
    is labelled as such and never reported as acceptance.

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

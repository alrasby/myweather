# Nabdh Resource-Efficient Engineering (NREE)

Owner-approved engineering standard (2026-12-22).

## Mandatory safeguards

- Diagnose first; inspect relevant files, exact revision and evidence, make minimal maintainable changes, and record test results and blockers. No unverified success claims.
- Run targeted checks before expensive integration builds; retain every applicable security, privacy, lint, unit, instrumentation, compatibility, real-device, signing, certificate-lineage and upgrade/release gate. Never substitute a debug signature or a stale/unverified artifact for a release.
- Deduplicate only overlapping verification of the same development update. Preserve default-branch, required tag/release and manual execution. Cancel superseded verification only within the same pull request and workflow; isolate non-PR runs and do not cancel unrelated/manual/signing/release/physical-device/publisher jobs. Check caller/reusable workflow identity before editing concurrency.
- Use exact commit/tree, checksums, toolchain and dependency locks for artifact/cache reuse. Never cache signing material or user data; keep the published artifact, proven upgrade baseline, provenance and current retention policies intact. Never weaken verification to save minutes.
- Diagnose failed jobs before a targeted retry; do not repeat entire successful matrices or repeatedly rerun an unexplained failure. Keep failures visible and block merge/release when a necessary gate fails.
- Measure total runner-seconds per job/matrix and comparable complete workflows, not just elapsed wall time. Separate estimates, canceled work and actual billed usage. Do not alter billing, budget, runner tiers, branch protection, deployment or release settings without owner approval.
- Apply changes incrementally, per repository, in a distinct branch/PR; retain a safe revert path. Explicit approval for merge/release remains required where applicable. Keep project-specific instructions and acceptance criteria.

## Project-specific phase 1

Keep all existing Android CI branches/paths and the isolated PR #90 grouping. Limit cancellation of Android CI and native city-search IME to the same PR; independent main/push/manual runs no longer cancel each other. Do not alter signed Play-candidate, device-perf, forecast/tide/geocoding or other live/offline QA, exact signed upgrade or review gates. Next: examine whether historic feature-branch push subscriptions are still needed; remove only with evidence and review.

### Existing release identity mismatch

The base main Android CI run 50454589424 and this PR's first run 50963393957 failed at the source import identity check. The checked-in Gradle versionCode, buildInfo.ts and the independent Play preflight all require build 100; align the stale import assertion (96) and signed APK badging assertion (98) to 100, avoiding a known false rejection while retaining exact application ID, version, certificate and alignment gates. No app version or release secret changed. Signed APK verification remains required on its configured release events; the PR does not publish a release.

## Phase 2 — security-first verification (2026-12-22)

The prior audit reported eight vulnerable nodes (one critical, five high, one moderate and one low); patch Vite, minimatch, semver and plist without downgrading Capacitor. Local npm audit on the regenerated lock reports zero; Android CI and native IME/status-bar checks remain mandatory. The status inset is allocated by either native Capacitor SystemBars or the modern WebView CSS path; verify actual screenshot, icons, exact combined inset and both app modes. Reuse a build only when variant, source, signing identity, environment and artifact SHA are identical; do not reuse a debug package as a signed candidate. Measure setup/build times from these runs before changing the build graph.

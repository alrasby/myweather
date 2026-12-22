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


### Phase 2 — narrowly retry a Maven Central rate limit (2026-12-22)

Existing [run 50967128413](https://github.com/alrasby/myweather/actions/runs/50967128413) attempt 1 consumed 142 runner-seconds and failed before the Android unit tests could run: `:app:compileDebugUnitTestJavaWithJavac`, unresolved `:app:debugUnitTestCompileClasspath`, Maven Central GET of `junit:junit:4.13.2` POM returned 429 Too Many Requests. The existing retry recognized 502/503/504 and timeouts, not this condition. Attempt 2 succeeded in 216s, including 88s preceding Gradle unit tests that had to execute again. Add a single retry after 45 seconds only for this exact Gradle classpath-resolution failure plus Maven Central HTTP 429, excluding an actual app unit-test failure; use the same unit-test command (without forced full dependency refresh for this new case). Existing 5xx/timeout behavior remains unchanged. If the retry fails, the job fails normally. Tests, audits, main/feature/PR/manual triggers, signing and release gates are unchanged. If a comparable 429 resolves after the cooldown, the 88s repeated prefix minus 45s cooldown suggests roughly 43 runner-seconds potential avoidance, not a measured or guaranteed saving; a persistent 429 adds the wait/retry and still fails.

Local structural YAML comparison found only the Gradle unit-test retry block changed; bash syntax and nine actual local Bash scenarios using a fake Gradle executable and fake sleep passed: initial success, matching 429 recovery, persistent failure, real assertion failure, 429 missing resolution context, 429 on wrong host, mixed assertion failure, original 503 behavior, compilation failure. No actual Gradle or Actions workflow run was dispatched for this patch. Stage branch without opening a PR solely to launch CI; integrate with the next planned verification after owner approval.

Current source main `732407bdea99c8714df8592381c7bc767294bd41` (build101): existing Android CI [50979711359](https://github.com/alrasby/myweather/actions/runs/50979711359) succeeded (234s); signed Play candidate [50979711280](https://github.com/alrasby/myweather/actions/runs/50979711280) succeeded (1057s), including signed AAB/APK, R8 and manifest checks, widgets on API36/API35 and exact build100 upgrade on API34. Play draft upload did not execute. Total 1291 runner-seconds; the three emulator tests account for 870s, so retain those acceptance gates. Android CI and Play candidate both compile but their WebView environments differ (the Play candidate explicitly enables EOT20 and its gateway), and their native/signing acceptance differs. Do not reuse or substitute these artifacts across variants. No release/publication or billing/settings change was made by this review.

## Phase 3 — reviewed measurement proposal

See [phase 3 policy and offline evidence](NREE-phase3.md). This advisory proposal preserves all existing workflow, security, signing, upgrade and release gates; no workflow dispatch or merge is authorized by the measurement.

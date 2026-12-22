# Resource-Efficient Engineering

Owner-approved workflow for myweather (2026-11-30).
Preferred Codex model: GPT-6.2 Sol, Medium reasoning, Standard speed; select it in the client if available. This file cannot change the running model or account quota. Do not switch models, enable premium speed, or spawn agents merely to save time without a specific need.

- Start with PROJECT_STATE.md and the relevant section of docs/ROADMAP.md; inspect git status/diff and only affected files. Respect nested instructions and the approved scope. Do not re-read the whole repository or old conversations without need.
- Diagnose root causes before edits. Preserve working features, branding, security, licensing, upstream contracts and user data. Make the smallest maintainable change; no speculative rewrites or fake functionality.
- Complete related work as a single coherent change, not a series of partial user-facing releases. Prefer one agent; delegate only independent work when justified. Keep context, tool output and logs focused.
- Run targeted unit/source checks first; then required integration, regression, Android build and signing gates once the relevant changes are stable. Reuse valid caches/evidence for the exact revision; never skip necessary checks to reduce quota. Diagnose failures before retrying; do not repeat identical failing commands.
- Do not trigger unnecessary expensive Android builds for documentation-only edits. Do not cancel unrelated runs or merge/publish an unverified release. Protect signing credentials and never add secrets to Git.
- Report actual changed files, commit/PR, tests run and their outcomes, untested device cases, blockers and remaining work. Never represent a plan, generated code or successful compile as a completed feature. Update PROJECT_STATE.md concisely at meaningful checkpoints; retain verified evidence and exact SHAs.
- Arabic/English and RTL, accessibility, device diversity, performance and privacy remain release requirements where affected. Avoid ADB-dependent instructions for ordinary end users.

Use project/ for the Android/Capacitor application. Preserve working weather providers, map layers, time/location handling and adaptive icon identity. Read docs/DEVELOPMENT.md for current build commands.

## Nabdh Resource-Efficient Engineering (NREE)

Follow the owner-approved [NREE standard](.github/NREE.md) for CI, testing, build, signing, upgrade, release, and cost optimization. Preserve all project-specific acceptance gates. Do not change billing or remove required checks to reduce consumption.

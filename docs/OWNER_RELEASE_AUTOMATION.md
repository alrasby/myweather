# Owner release automation

This is an artifact-only release bridge. It never uploads to Google Play or publishes a GitHub Release. The existing signing workflow, credentials, signing verification and test gates remain authoritative.

From the authenticated repository owner account, create a new issue only after approving the exact current `main` commit and the required physical-device QA.

- Dry run title: `Release dry-run <40-character main SHA>`
- Dry run body: `DRY RUN ONLY`
- Actual release title: `Release approved <40-character main SHA>`
- Actual release body: `APPROVED: SIGNED ARTIFACTS ONLY`

Do not create a release request without explicit approval. No secrets or personal information in issues. Requests from non-owners or with stale SHA are rejected/skipped. The bridge requests the existing `android-play-candidate.yml` workflow using the short-lived repository Actions token scoped to actions:write; the target independently checks the requested revision. Manual workflow dispatch still works. A successful bridge is not proof of a successful release: check the final target workflow conclusion, verified artifacts, and device acceptance. Do not rerun a completed signing request just to recover an artifact.

The automated bridge also requires successful Android CI on the exact current main revision and explicitly disables internal Play upload. Existing source-specific candidate push triggers are preserved; editing the candidate workflow alone no longer signs a build.

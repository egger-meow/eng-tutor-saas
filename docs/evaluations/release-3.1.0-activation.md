# Release `rel_3.1.0` Activation Evidence (Pipeline 2.0)

- **Date**: 2026-12-22
- **Source commit (activation & CAP audit unification)**: `34fadfb0dbe10021cd67bbd0a6855bd9ea11b909`
- **Previous alignment commit (Finisher, Schema `3.0.0` submit RPC, zero-bloat bundle)**: `7f434b5`
- **Activation path**: Direct transactional upgrade `rel_1.12.0` → `rel_3.1.0` (authorized under zero-active-learner iteration window)

## Manifest & Bundle Identity

| Field | Value |
| --- | --- |
| `releaseId` | `rel_3.1.0` |
| `schemaVersion` | `3.0.0` |
| `promptVersion` | `3.2.0` |
| `engineVersion` | `2.2.0` |
| `workerVersion` | `2.2.0` |
| `rendererVersion` | `2.1.0` |
| `bundleVersion` | `3.2.0-prod` |
| `bundleSha256` | `a1bd1a11c3cf3b9466613b71c413cdcae7b2c47b5bdfc6dc819eff6bf983811c` |
| Bundle size | `32,974` chars (`author-filtered = 30,690` chars; `2.16.0` was `102,188` chars) |

## Applied Production Supabase Migrations (`local = remote`)

1. `20261227090000_project_reading_illustration_v11.sql` (`paper-cut/1.1` student projection)
2. `20261228090000_project_reading_illustration_v2.sql` (`paper-cut/2` student projection)
3. `20261229090000_project_reading_illustration_v21.sql` (`paper-cut/2.1` student projection)
4. `20261229100000_accept_curriculum_schema_300.sql` (submit RPC allows Schema `3.0.0` alongside `2.4.0`–`2.8.0`)
5. `20261229110000_activate_pipeline_v2_rel_310.sql` (transactional contract switch + `material_pdf_settings.renderer_version = '2.1.0'`)

## Live Production Read-Back

- **`GET /functions/v1/authoring-bridge/contract`** (`200 OK`):
  ```json
  {"releaseId":"rel_3.1.0","bundleSha256":"a1bd1a11c3cf3b9466613b71c413cdcae7b2c47b5bdfc6dc819eff6bf983811c","bundleVersion":"3.2.0-prod","engineVersion":"2.2.0","promptVersion":"3.2.0","schemaVersion":"3.0.0","workerVersion":"2.2.0","rendererVersion":"2.1.0"}
  ```
- **`material_pdf_settings`** (`200 OK`):
  ```json
  [{"singleton":true,"renderer_version":"2.1.0"}]
  ```
- **Cloudflare Workers SPA (`wrangler.jsonc`)**: latest observed deployment `3948656e-0b3b-4d5a-b74f-2c186feb2e3f` (`2026-12-21T21:43:24.291Z`). Note: `wrangler deploy` was intentionally not invoked locally without confirming production `VITE_*` build env vars.
- **GitHub Actions**: `finish-curriculum-submissions.yml` and `publish-week1-fast.yml` run directly from `main` with no hardcoded legacy release or model locks.

## Compatibility & Conflict Resolution Verified

- `packages/generator/src/cap-precedent-audit.ts`: unified `governedAssessmentItems` to govern 4-option items and `cap-plan:*` items in Schema `3.0.0` adaptive practice stages (`mission`, `explore`, `challenge`, `apply`); unified `extractBlockTexts` and `READING_ANCHOR_LOCATION` so `fact-box`, `quote`, `subheading`, and `diagram` block anchors pass both `auditCapPrecedentPackage` and `auditReadingEvidenceBoundary`.
- `packages/generator/src/finisher-validate-curriculum-package.ts` & `validate-curriculum-package.ts`: aligned renderer-aware teen-pack check (`rendererVersion === '2.1.0'`) and nested `diagram` grounding claim location resolution.
- `packages/worker/src/pipeline.ts`: added `'3.0.0'` to `immutableClaim` schema check.
- `packages/worker/src/week1-fast-publisher.ts`: added best-effort `worker_advance_child_serial_arc`.
- `packages/illustrations/selector.mjs`: mapped Schema `3.0.0` `mood` presets (`day`, `dusk`, `night`, `clear`) to valid `bank.mjs` sky/palette keys.
- `supabase/tests/illustration-release.sql`: updated `new_ct` target fixture to `rel_3.1.0` (not executed against live DB; local disposable Docker DB test only).

## Local Verification Evidence (at `34fadfb`)

- `pnpm eval:golden`: **5/5 PASS** (`auditCritical=0 finisherCritical=0`)
- `pnpm typecheck`: **6/6 Done**
- `pnpm lint`: **0 errors** (8 pre-existing warnings)
- `pnpm test`: **242/242 files passed (2,094 passed | 3 skipped)**
- `pnpm build`: **6/6 Done**
- `pnpm generate:synthetic`: Student PDF `91,760 B`, Parent Answer PDF `73,484 B`

## Recovery Reference

If rollback is ever required, deploy a forward migration updating `public.material_pdf_settings.renderer_version` back to `'1.7.0'` (after draining `queued`/`rendering` rows) and restoring `public.worker_current_authoring_contract()` to `rel_1.12.0` (`2.8.0` / `2.16.0` / `1.9.0` / `1.9.0` / `1.7.0` / `2.16.0-prod` / `6ae93dbdd00d756b4cba9ac794cfc6dd710c1317733b76b0ec3613aeb40deb36`). Never relabel existing packets or claim snapshots.

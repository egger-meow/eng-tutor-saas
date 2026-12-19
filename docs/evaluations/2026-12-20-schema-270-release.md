# Schema 2.7.0 / Prompt 2.15.0 Release (`rel_1.10.0`)

Target: `rel_1.10.0` / Engine `1.9.0` / Schema `2.7.0` / Prompt `2.15.0` / Worker `1.8.0` / Renderer `1.6.1` / Quality Profile `1.2.0`.

Bundle: `2.15.0-prod`, SHA-256 `57501b585f1af6793bea3ac87b142244af809cce74978ed31ee1ea3a75649f70`.

## Version decisions

- **Schema** advances `2.6.0 → 2.7.0` to add optional `parentConversationStarterZh` (top-level) and `studentLesson.childToParentQuiz` (`{ questionZh, optionsZh, correctIndex, funFactZh }`).
- **Prompt** advances `2.14.1 → 2.15.0` to instruct planning/authoring/critic/repair on Exam Sprint mode (`context.examSprint?.mode === 'exam_sprint'`) and the two optional family-connection fields.
- **Release** advances `rel_1.9.1 → rel_1.10.0` because schema, prompt, and bundle contents changed.
- **Engine, Worker, Renderer, Quality Profile** remain unchanged because no generator algorithm, worker protocol, PDF layout, or quality-floor contract changed.
- **Historical archives preserved**:
  - `prompts/2.14.1/*` and older frozen prompts remain byte-for-byte untouched.
  - `packages/generator/bundles/2.14.1-production-authoring-bundle.md` archived (`d72ca08a83b41c34f64d703541f34d6120d629bc2b0d4919037a749808591211`) for `PREVIOUS_AUTHORING_CONTRACT` (`rel_1.9.1`).
  - `packages/generator/bundles/2.14.0-production-authoring-bundle.md` retained (`971e2b7d3f497c9448bf95171b5ab9258d278312bd3ea43d2f1d5ba531ed526c`) for `LEGACY_AUTHORING_CONTRACT` (`rel_1.9.0`).

## Consumer alignment audit

- `apps/admin`: derives all version labels/exports dynamically from `@paper-english/generator/engine-version` (zero hardcoded version drift in runtime code).
- `apps/web`: `ChildToParentQuizCard` reads `studentLesson.childToParentQuiz` safely (returns `null` for `2.6.0` packets).
- `supabase/functions/line-completion-report`: reads `canonical_source.parentConversationStarterZh` safely (optional slot).
- `packages/generator`: `CurriculumPackageV27Schema`, `FinisherCurriculumPackageV27Schema`, and `validateCurriculumPackage` updated; `2.0.0–2.6.0` validators retained.
- `packages/worker`: `authoring-claim-contract.ts` and `pipeline.ts` updated to support `rel_1.10.0` (current), `rel_1.9.1` (previous), and `rel_1.9.0` (legacy).

## Verification results

- `pnpm compile:bundle`: deterministic `2.15.0-prod` bundle compiled with SHA-256 `57501b585f1af6793bea3ac87b142244af809cce74978ed31ee1ea3a75649f70`.
- `pnpm typecheck`: passed across all 6 workspace projects.
- Targeted release compatibility Vitest suites:
  - `curriculum-v27-schema.test.ts`, `bundle-compiler.test.ts`, `pedagogy-contract.test.ts`, `multi-week-trajectory-eval.test.ts`, `production-failure-regression.test.ts` — passed.
  - `authoring-claim-contract.test.ts` (32 tests), `authoring-helpers.test.ts` (23 tests), `consumer-release-policy.test.ts` (32 tests Finisher + Week 1 Fast Publisher), `production-runner.test.ts` (26 tests) — passed.
  - `apps/admin/src/server/admin-service.test.ts` — passed.

## Activation sequencing & status

- Activation migration: `supabase/migrations/20261221120000_activate_schema_270_release.sql`.
- Guarded: refuses to run unless `public.worker_current_authoring_contract()` currently returns exact `rel_1.9.1` (`d72ca08a...1211`).
- **Status**: Applied and active in production via `npx supabase db push --include-all` (`20261221120000_activate_schema_270_release.sql`). Notice that the guard verified production was at exact `rel_1.9.1` before switching. `authoring-bridge` reads `worker_current_authoring_contract()` dynamically from Postgres; GitHub Actions workflows (`finish-curriculum-submissions.yml`, `publish-week1-fast.yml`) and Cloudflare Workers (`deploy-cloudflare-workers.yml`) run directly from `main`.
- **Follow-up**: No separate manual worker binary deployment is required beyond `main`; verify the next real run uses `rel_1.10.0` / `2.7.0` / `2.15.0`.
- Recovery: do not relabel or re-claim in-flight work. Existing `rel_1.9.1` and `rel_1.9.0` claims continue resolving their frozen archived bundles.

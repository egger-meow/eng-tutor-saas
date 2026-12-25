# Release `rel_3.2.0` Activation Evidence (WS 4 — Real-Material Quality & Anti-Bloat Prompt `3.3.0`)

- **Date**: 2026-12-25
- **Source commit (WS 4 fixes & `rel_3.2.0` activation)**: `e3abe07`
- **Previous baseline commit**: `1e6b991` (`rel_3.1.0`)
- **Activation path**: Consumer-first upgrade `rel_3.1.0` → `rel_3.2.0` (`20261231140000` projection consumer verified live before `20261231150000` contract activation)
- **Privacy note**: Findings below summarize defect classes audited across the two live `3.2.0` materials with zero learner PII, child names, or raw student payloads.

## Manifest & Bundle Identity

| Field | Value |
| --- | --- |
| `releaseId` | `rel_3.2.0` |
| `schemaVersion` | `3.0.0` |
| `promptVersion` | `3.3.0` |
| `engineVersion` | `2.3.0` |
| `workerVersion` | `2.3.0` |
| `rendererVersion` | `2.2.0` |
| `qualityProfileVersion` | `2.1.0` |
| `bundleVersion` | `3.3.0-prod` |
| `bundleSha256` | `c5aa00d8e4e1f1b0407c509e1a3aec0b3474fa9c54ccce304c10d84ea7c6730e` |
| Bundle size | `32,005` chars / `32,156` bytes (`author-filtered = 29,721` chars; `3.2.0` was `32,974` chars; `2.16.0` was `102,188` chars — `68.7%` smaller) |
| Archived `3.2.0` bundle | `packages/generator/bundles/3.2.0-production-authoring-bundle.md` (SHA-256 `a1bd1a11c3cf3b9466613b71c413cdcae7b2c47b5bdfc6dc819eff6bf983811c`) |

## Seven Real-Material Audit Defect Classes Fixed

1. **Raw internal IDs & schema jargon leaked to Student/Parent views**: Added `formatDisplayQuestionLabel` and `buildQuestionDisplayLabelMap` across PDF renderers (`question-renderer.ts`, `practice-renderer.ts`, `student-renderer.ts`, `parent-renderer.ts`) so Student and Parent PDFs display matching `Q1..QN` labels and 1-based `[1]`/`(1)` unit badges instead of raw slug IDs or unit IDs (`q1_...`, `q3-u3`).
2. **Inverted vocabulary ceiling & elementary `new` vocab waste**: Updated `packages/generator/src/audit-curriculum.ts` (ASCII tokenization so CJK punctuation never forms fake English tokens, warning-only elementary `new` vocab waste diagnostics) and tightened Prompt `3.3.0` + Constitution lexical ceiling guidance while keeping `lexical-ceiling` advisory (`warning`) so Finisher is never blocked by heuristic lists.
3. **Read-First instruction order contradiction**: Updated `apps/web/src/components/materials/renderer/OpeningRenderer.tsx` `direct-reading` copy to Read-First order and added advisory Schema `3.0.0` Read-First contradiction detection in `audit-curriculum.ts`.
4. **Double-slash IPA & missing Student PDF IPA**: Normalized IPA slash wrapping in `VocabularyRenderer.tsx` and `VocabPeekWord.tsx`, and rendered normalized `.vocab-ipa` in Student PDF (`vocabulary-renderer.ts`, `styles.ts`).
5. **Web Homework numbering reset**: Added `questionNumberOffset` across `HomeworkRenderer.tsx` and `StudentLessonRenderer.tsx` so Web numbering continues smoothly across Practice + Homework (`Q1..QN`).
6. **3/3 all-same-letter MCQ pattern missed**: Lowered the advisory all-same-letter check threshold in `audit-curriculum.ts` from `mcqTotal >= 4` to `mcqTotal >= 3` (still `warning`-only for the Independent Critic).
7. **Hardcoded wrong minute totals & Pre-Critic advisory dossier**: Added advisory checks for hardcoded total minutes diverging `>= 5` min from `learningPlan.estimatedMinutes` and raw ID/schema terms (`fact-box`, `（supported）`, `q6`); exported `buildCriticAdvisorySummary` and attached `PRE-CRITIC ADVISORY DIAGNOSTICS` inside `buildIndependentCriticPresentation()` (`packages/worker/src/authoring-pipeline.ts`).

## Compatibility Matrix Verified

| Scenario | Evidence | Result |
| --- | --- | --- |
| Target `rel_3.2.0` acceptance (bundle, schema `3.0.0`, prompt `3.3.0`, renderer `2.2.0`) | `bundle-compiler.test.ts`, `authoring-claim-contract.test.ts`, `curriculum-v30-schema.test.ts`, `eval:golden` | **PASS** |
| Historical `rel_3.1.0` & earlier claim snapshot immutability | `authoring-claim-contract.test.ts` (9 contracts incl. `rel-3.1`, archived `3.2.0` hash pin) | **PASS** |
| Mismatched contract rejection (`releaseId`, `schemaVersion`, `promptVersion`, `engineVersion`, `workerVersion`, `rendererVersion`, bundle hash) | `authoring-claim-contract.test.ts` | **PASS** |
| Renderer `2.2.0` teen-pack (`paper-cut/2.1`) compatibility while `2.0.0` still rejects teen pack | `selector.mjs`, `validate-curriculum-package.ts`, `finisher-validate-curriculum-package.ts`, `curriculum-v30-schema.test.ts` | **PASS** |
| Live DB student projection accepts `rendererVersion = '2.2.0'` with `paper-cut/2.1` and preserves `1.7.0`–`2.1.0` | `pg_get_functiondef('private_study.get_student_material_projection_for_child(uuid,uuid)'::regprocedure)` read-back | **PASS** |
| Advisory heuristic checks (`lexical-ceiling`, `student-facing-leakage`, `mcq-position-leakage`) never block Finisher | `audit-curriculum.test.ts`, `curriculum-v30-schema.test.ts`, `production-failure-regression.test.ts` | **PASS** |
| Worker Pre-Critic advisory dossier attaches `PRE-CRITIC ADVISORY DIAGNOSTICS` | `authoring-claim-contract.test.ts` | **PASS** |

## Applied Production Supabase Migrations (Consumer-First)

Applied via `npx supabase db query --linked -f <sql>` and marked applied via `npx supabase migration repair --status applied <version>`:

1. `20261231140000_project_reading_illustration_renderer_220.sql` — consumer projection updated and verified live prior to contract switch.
2. `20261231150000_activate_rel_320_curriculum_quality.sql` — transactional upgrade from `rel_3.1.0` to `rel_3.2.0` and `material_pdf_settings.renderer_version = '2.2.0'`.

No `supabase/functions/` files were modified in this release.

## Fresh Production Read-Back

```json
{
  "contract": {
    "bundleSha256": "c5aa00d8e4e1f1b0407c509e1a3aec0b3474fa9c54ccce304c10d84ea7c6730e",
    "bundleVersion": "3.3.0-prod",
    "engineVersion": "2.3.0",
    "promptVersion": "3.3.0",
    "releaseId": "rel_3.2.0",
    "rendererVersion": "2.2.0",
    "schemaVersion": "3.0.0",
    "workerVersion": "2.3.0"
  },
  "pdf_renderer_version": "2.2.0",
  "recent_migrations": [
    "20261231120000",
    "20261231130000",
    "20261231140000",
    "20261231150000"
  ]
}
```

## Local Verification Evidence (at `e3abe07`)

- `pnpm eval:golden`: **5/5 PASS** (`bundle-diet`, `illustration-v21`, `concept-infographics`, `planner-8-personas`, `schema-v30-canonical`)
- `pnpm typecheck`: **6/6 Done**
- `pnpm lint`: **0 errors** (pre-existing Fast Refresh warnings only)
- `pnpm test`: **251/251 test files passed (2,280 passed | 3 skipped)**
- `pnpm build`: **6/6 Done**
- `pnpm generate:synthetic`: Student PDF `91,760` B, Parent Answer PDF `73,484` B
- Paid LLM API calls executed: **0**

## Rollback Reference

If rollback is ever required, deploy a forward migration updating `public.material_pdf_settings.renderer_version` back to `'2.1.0'` (after draining `queued`/`rendering` rows) and restoring `public.worker_current_authoring_contract()` to `rel_3.1.0` (`3.0.0` / `3.2.0` / `2.2.0` / `2.2.0` / `2.1.0` / `3.2.0-prod` / `a1bd1a11c3cf3b9466613b71c413cdcae7b2c47b5bdfc6dc819eff6bf983811c`). Keep `rendererVersion = '2.2.0'` projection support in place and never relabel existing packets or immutable claim snapshots.

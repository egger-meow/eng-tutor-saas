# Generation Workflow

## Status

The repository-owned local Windows Codex runner is the sole curriculum author. It reads the current compiled bundle from the local `main` checkout and uses service-role-only bridge RPCs to claim work, receive controlled context, validate, repair, and submit canonical JSON. It does not use the OpenAI API, ChatGPT apps/plugins, or the Supabase connector.

## Canonical Generation and PDF Boundary

The local Codex runner must produce JSON matching `CurriculumPackageSchema` in `packages/generator/src/curriculum-package-schema.ts`; it must not generate or edit PDF layout directly. The repository validates the learning plan, self-study Student lesson, Parent answer projection, tracking delta, and quality evidence, then creates separate bilingual HTML projections and uses `@paper-english/pdf` to render the pair with Chromium. Both PDFs must succeed before either may be uploaded or recorded as complete. The legacy `WeeklyLessonSchema` path remains only for existing synthetic compatibility and must not be used for new child deliveries.

Use `pnpm generate:synthetic` to test this boundary without Supabase or private credentials. The command writes only synthetic, git-ignored files under `output/pdf/`. It is a development proof, not a replacement for the scheduled worker, queue claiming, entitlement checks, private Storage upload, or transactional completion.

## Deterministic Finisher Commands

The local authoring runner never renders PDFs. After it submits canonical JSON to `private_generation.curriculum_submissions`, GitHub Actions uses server-only repository secrets to run the deterministic finisher:

```powershell
pnpm worker process-submissions --processor github-actions-finisher --limit 15 --drain
```

The Finisher drains the eligible submission queue in bounded claim batches. The batch limit controls how many rows are leased at once, not how many submissions one workflow may finish. A technical failure is processed at most once per drain invocation and remains retryable by a later invocation. It validates all relationships and critical quality checks, renders and inspects both PDFs, uploads them under `weekly-materials/<child-id>/<job-id>/`, and calls the transactional completion RPC. A rendering, upload, or completion failure records a sanitized failure. A package that has not passed independent critique and repository-owned audit is never publishable.

## Week 1 Initial Scheduling

When a child's subscription is first created (trialing or active), a trigger creates the initial generation job with:

* `release_at` = next calendar day at 00:00 in the child's timezone (local date anchor, not the registration moment);
* `scheduled_for` = now (immediately eligible for the next 00:15 local authoring run);
* `generation_due_at` = `release_at - 24 hours` (per the existing schedule constraint);
* `feedback_cutoff_at` = `release_at - 48 hours` (invariant-derived placeholder; not an actionable feedback deadline since Week 1 has no prior material);
* `material_week` = next calendar day date in the child's timezone.

This gives the local authoring task at least one 00:15 window before the parent's expected delivery date. If the material is quality-rejected and re-authored, the `release_at` remains unchanged; the parent-facing UI falls back to a neutral preparation state once the expected date has passed without material, while cases without an owned job display the pre-onboarding expectation.

## Daily Run


1. The local runner resolves the exact current Git SHA and reads the compiled production authoring bundle.
2. It loads existing server-only Supabase credentials locally and calls only the reviewed public service-role bridge wrappers.
3. Read `operational_settings.daily_generation_limit`; use `15` only as the database default for normal capacity.
4. Atomically claim every eligible mandatory job whose `generation_due_at` has passed, even when this exceeds normal capacity. If fewer mandatory jobs exist, fill the remaining capacity with eligible normal jobs.
5. Order mandatory work first, then `generation_due_at`, then `created_at`. Never claim a job still waiting for feedback merely to fill unused capacity.
6. For each claimed job, load only the owning child's required profile, prior materials, qualifying feedback, and entitlement state. Feedback qualifies only when it belongs to `source_material_id` and was submitted by `feedback_cutoff_at`.
   The context also includes privacy-safe quality trends for this child over the last 90 days. These are evidence for the critic and rubric review, not automatic prompt mutation.
7. Generate canonical lesson JSON using the recorded rule version. If `feedback_missing` is true, continue from existing learning state without assuming successful completion.
8. Submit the canonical JSON to the private bridge. GitHub Actions independently validates it with `CurriculumPackageSchema` and repository-owned quality gates, renders and inspects the separate Student and Parent PDFs, and rejects the pair on any structure, answer-consistency, identifier, learning-stage, hidden-difficulty, critique, or rendering failure.
9. GitHub Actions uploads both PDFs to private Storage and transactionally records the material and completed job. Completion creates the next job from the existing release anchor with `release_at + 7 days`, `feedback_cutoff_at = release_at - 48 hours`, and `generation_due_at = release_at - 24 hours`.
10. After completion, call `worker_record_curriculum_observations` with the canonical package. It records vocabulary exposure, grammar targets, compact weekly history, verification hypotheses, and critic observations. This write-back must never silently claim mastery.
    The same lifecycle records or verifies the immutable weekly Student Library snapshot. Identical retries return the existing snapshot; a conflicting reconstruction fails closed and refreshes no projection.
11. On deterministic quality rejection, preserve the immutable submission plus structured findings. If authoring attempts remain, return the job to the local authoring runner with the prior package and exact repair context; otherwise mark it HUMAN_REVIEW_REQUIRED. On rendering, upload, or completion failure, retry the same submission in the deterministic finisher without spending another LLM authoring attempt.
12. End with a concise run report: waiting for feedback, mandatory/overdue, claimed, completed, failed, deferred, observation-write failures, and oldest outstanding deadline.

## Release and Notification Dispatch

Material release and email notification are separate state machines. The deterministic finisher may complete a package before `release_at`; no notification is eligible until the job is completed and `release_at <= now()`. At that moment the existing Dashboard release rules make it available even if email is unavailable.

An independent lightweight GitHub Actions schedule runs `pnpm worker dispatch-material-emails --worker github-actions-material-email --limit 15` every ten minutes during the **`07:30–21:30` Asia/Taipei** awake window (starting with the `07:30` Asia/Taipei / `23:30 UTC` morning flush), and daytime completions from `publish-week1-fast.yml` or `finish-curriculum-submissions.yml` also wake `dispatch-material-emails.yml` immediately. During quiet hours (`21:30–07:30` Asia/Taipei), materials still publish immediately to the Dashboard, while `dispatchMaterialEmails` skips claiming/sending unless `--ignore-quiet-hours` (or `workflow_dispatch` input `ignore_quiet_hours: true`) is explicitly provided. It does not install Chromium or run the PDF finisher. The database discovers newly eligible material, snapshots the owning account/login email, and atomically leases retryable rows with `FOR UPDATE SKIP LOCKED`. Attempts are bounded at five. The dispatcher calls a provider-neutral transactional-email interface; Gmail SMTP is the current adapter. A stable application idempotency key becomes a stable RFC Message-ID, while the unique delivery row, leases, durable `send_started_at`, and terminal `sent_at` remain authoritative. Explicit SMTP failures clear send-start state and are retryable. Because SMTP cannot prove exactly-once delivery after an interrupted transaction, an expired lease with send-start recorded is moved to an observable uncertain/dead state instead of being automatically resent; after an accepted send, completion is retried in-process and never reclassified as sendable. Failures never mutate material release or Dashboard availability.

Each delivery has one 90-day access token deterministically derived with the server-only `MATERIAL_LINK_SECRET`; only its hash is stored. Rotation globally revokes outstanding links, and individual rows support explicit revocation. Token validity does not depend on `sent_at`, so a recipient can use an accepted email even if the dispatcher crashes before its success acknowledgement is stored. The no-login resolver grants only the linked material and mints 30-minute URLs for its two exact private objects. The browser retains the raw token only in that tab's `sessionStorage` after removing it from the visible URL. It never grants Dashboard access or creates a Supabase Auth session.

> **Email = notification + scoped convenience access. Dashboard = canonical authenticated material history.**

V1 sends only to the Supabase account/login email. A verified alternate delivery email is future work.

## Guardrails

- Never commit generated PDFs, child data, secrets, or copied database rows.
- Never answer exercises on behalf of the learner in the student packet.
- Do not treat `trackingDelta` as proven mastery; it contains hypotheses to verify through future evidence.
- Keep learner-performance feedback separate from packet-quality feedback. Repeated packet-quality signals become reviewed rubric candidates rather than silently mutating prompts in production.
- Preserve prompt, rubric, curriculum, renderer, model, and input-fingerprint versions with every material.
- Never mutate a completed material; create a corrected version with traceability.
- Stop generation for inactive entitlements or missing required context.
- Exceed normal capacity only for mandatory jobs; report the overflow explicitly.
- Do not use feedback submitted after a job's cutoff for that delivery.
- Do not fetch `eng-tutor` at runtime; use only production rules committed here.

## Recovery

Operators may adjust normal capacity in Supabase, manually invoke the same worker procedure, or requeue a reviewed failure. Mandatory work still bypasses normal capacity. A rerun must reuse the idempotency key and detect already-uploaded artifacts. Repeated failures require human review rather than unbounded retries.

12. End with a concise run report: waiting for feedback, mandatory/overdue, claimed, completed, failed, deferred, observation-write failures, and oldest outstanding deadline.

## Release and Notification Dispatch

Material release and email notification are separate state machines. The deterministic finisher may complete a package before `release_at`; no notification is eligible until the job is completed and `release_at <= now()`. At that moment the existing Dashboard release rules make it available even if email is unavailable.

An independent lightweight GitHub Actions schedule runs `pnpm worker dispatch-material-emails --worker github-actions-material-email --limit 15` every ten minutes during the **`07:30–21:30` Asia/Taipei** awake window (starting with the `07:30` Asia/Taipei / `23:30 UTC` morning flush), and daytime completions from `publish-week1-fast.yml` or `finish-curriculum-submissions.yml` also wake `dispatch-material-emails.yml` immediately. During quiet hours (`21:30–07:30` Asia/Taipei), materials still publish immediately to the Dashboard, while `dispatchMaterialEmails` skips claiming/sending unless `--ignore-quiet-hours` (or `workflow_dispatch` input `ignore_quiet_hours: true`) is explicitly provided. It does not install Chromium or run the PDF finisher. The database discovers newly eligible material, snapshots the owning account/login email, and atomically leases retryable rows with `FOR UPDATE SKIP LOCKED`. Attempts are bounded at five. The dispatcher calls a provider-neutral transactional-email interface; Gmail SMTP is the current adapter. A stable application idempotency key becomes a stable RFC Message-ID, while the unique delivery row, leases, durable `send_started_at`, and terminal `sent_at` remain authoritative. Explicit SMTP failures clear send-start state and are retryable. Because SMTP cannot prove exactly-once delivery after an interrupted transaction, an expired lease with send-start recorded is moved to an observable uncertain/dead state instead of being automatically resent; after an accepted send, completion is retried in-process and never reclassified as sendable. Failures never mutate material release or Dashboard availability.

Each delivery has one 90-day access token deterministically derived with the server-only `MATERIAL_LINK_SECRET`; only its hash is stored. Rotation globally revokes outstanding links, and individual rows support explicit revocation. Token validity does not depend on `sent_at`, so a recipient can use an accepted email even if the dispatcher crashes before its success acknowledgement is stored. The no-login resolver grants only the linked material and mints 30-minute URLs for its two exact private objects. The browser retains the raw token only in that tab's `sessionStorage` after removing it from the visible URL. It never grants Dashboard access or creates a Supabase Auth session.

> **Email = notification + scoped convenience access. Dashboard = canonical authenticated material history.**

V1 sends only to the Supabase account/login email. A verified alternate delivery email is future work.

## Guardrails

- Never commit generated PDFs, child data, secrets, or copied database rows.
- Never answer exercises on behalf of the learner in the student packet.
- Do not treat `trackingDelta` as proven mastery; it contains hypotheses to verify through future evidence.
- Keep learner-performance feedback separate from packet-quality feedback. Repeated packet-quality signals become reviewed rubric candidates rather than silently mutating prompts in production.
- Preserve prompt, rubric, curriculum, renderer, model, and input-fingerprint versions with every material.
- Never mutate a completed material; create a corrected version with traceability.
- Stop generation for inactive entitlements or missing required context.
- Exceed normal capacity only for mandatory jobs; report the overflow explicitly.
- Do not use feedback submitted after a job's cutoff for that delivery.
- Do not fetch `eng-tutor` at runtime; use only production rules committed here.

## Recovery

Operators may adjust normal capacity in Supabase, manually invoke the same worker procedure, or requeue a reviewed failure. Mandatory work still bypasses normal capacity. A rerun must reuse the idempotency key and detect already-uploaded artifacts. Repeated failures require human review rather than unbounded retries.

### Historical Student Library backfill

`worker_backfill_student_library(p_child_id, p_limit)` is service-only and processes completed materials in canonical delivery order. Use small batches (the default is 100) and rerun safely until `created = 0`. Historical completion/release time is preserved as `recorded_at`; execution time is stored separately as `backfilled_at`. Missing historical facts remain null or empty, and answer keys never create learner evidence. A conflicting existing snapshot aborts the transaction rather than overwriting history.

Repository implementation and CI must not invoke a production backfill. Operators run it only in the intended environment after migrations, RLS checks, and a staging rehearsal.

## Longitudinal generation memory

`worker_generation_context()` preserves the existing server-owned fingerprint boundary and bounded compact history. It additionally returns lifetime counts and bounded target IDs for due, weak, uncertain, evidence-mastered, and regression targets, plus targeted older incorrect/partial evidence. Superseded feedback revisions are excluded. Full snapshots, canonical packets, prompts, and answer keys are never serialized into lifetime context.

## Direct Assessment Evidence in Generation

`worker_generation_context()` incorporates compact diagnostic evidence from `public.child_assessment_state` under strict claim snapshot boundaries:

1. **Snapshot Boundary Enforcement**:
   - `assessed_at <= v_cutoff`, where `v_cutoff` is resolved from the job's immutable claim snapshot (`private_generation.generation_claim_snapshots`) if claimed, or `now()` if unclaimed.
   - Any assessment completed after the claim cutoff timestamp ($T_2 > T_1$) is excluded from $T_1$'s snapshot and prompt context. Retrying or replaying a claimed job at $T_3$ preserves the original $T_1$ cutoff and reproduces identical context and input fingerprints.
   - A subsequent new job claim at $T_4$ after the assessment will incorporate the diagnostic evidence with freshly calculated age and freshness.

2. **Assessment Freshness Lifecycle**:
   - `fresh`: $\le 90$ days from cutoff. High/medium confidence signals actively calibrate initial difficulty and scaffolding when weekly evidence is absent.
   - `aging`: $91$–$180$ days from cutoff. Diagnostic signals provide soft guidance; demonstrated weekly homework/feedback overrides them.
   - `stale`: $> 180$ days from cutoff. Treated as historical baseline context only. Must not constrain vocabulary ceilings, grammar targets, or passage difficulty.

3. **Evidence Precedence and Conflict Resolution**:
   - **Rule A (Specific > Broad)**: Demonstrated weekly homework/feedback takes precedence over broad assessment domains.
   - **Rule B (Demonstrated Weakness Wins)**: Weekly learning struggles are targeted regardless of assessment scores.
   - **Rule C (Newer Success Wins)**: Recent weekly successes supersede older assessment weakness.
   - **Rule D (Assessment Beats Self-Report)**: Fresh high/medium confidence assessment beats parent baseline self-report for untested curriculum areas.
   - **Rule E (Low Confidence is Advisory)**: Low-confidence diagnostic signals prompt gentle confirmation, never aggressive remediation.
   - **Rule F (Stale is Non-Restricting)**: Stale assessment (> 180d) never restricts learner growth or ceilings.

4. **Skill Mapping & Bounding Discipline**:
   - Diagnostic reading skills map deterministically to canonical CAP skills:
     - `explicit_information` $\to$ `explicit_detail`
     - `main_idea` $\to$ `main_idea`
     - `vocabulary_in_context` $\to$ `vocabulary_in_context`
     - `inference` $\to$ `local_inference`
     - `information_integration` $\to$ `information_integration`
   - Bounded to maximum 8 priority skills (ordered: `needs_support` > `developing` > `secure`, high confidence first).
   - Only compact signals (`level`, `confidence`, `direction`) are transmitted. Zero raw item responses, item IDs, or grading secrets are ever exposed to generation prompts or learner-facing text.


## Schedule Activation Checklist

- Staging migration and RLS checks pass.
- A synthetic child completes a v2 Week 1 and feedback-driven v2 Week 2 package.
- Private downloads are ownership-tested.
- GitHub Actions and the local runner have `SUPABASE_URL` and server-only `SUPABASE_SECRET_KEY` in their private environments; the browser and ChatGPT connector do not.
- Manual run and recovery are proven before enabling the daily schedule.

Run `pnpm test:e2e` against the local Supabase stack for the repeatable synthetic proof. It covers queue claim, canonical validation, PDF rendering, private upload, parent-owned signed download, feedback submission, and Week 2 context propagation. A controlled manual production run is required before the Windows scheduled task is enabled.

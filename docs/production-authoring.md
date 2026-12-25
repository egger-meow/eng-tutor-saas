# Executor-Agnostic Production Authoring Protocol

## 1. Overview and Core Architectural Rule

Curriculum authoring in Paper English is **executor-agnostic**. The authoring system is not tied to a single proprietary runtime or local machine.

The canonical protocol is designed so that multiple executors can fulfill the authoring stage interchangeably:

1. **Interactive local agents** (e.g. Antigravity, local Codex CLI interactive sessions)
2. **Codex Desktop Scheduler** (scheduled background authoring tasks)
3. **Repository local helper/runner** (CLI batch authoring)
4. **ChatGPT online / manual execution** (staged claims, browser prompt execution)
5. **ChatGPT Scheduled Work** (daily server-side scheduled claims via pg_cron)
6. **ChatGPT Week 1 Fast Lane** (`chatgpt-week1-fast`, event-triggered first-packet authoring)

Local Windows execution is a primary local environment, but it is **one client of the protocol, not the protocol itself**. Database state, claim leases, immutable submissions, and server-owned publication state are the source of truth.

Week 1 has one deliberate publication-path exception: it skips the independent normal Finisher semantic/audit pass and goes from an already Author/Critic-approved immutable submission into the objective-integrity-only **Week 1 Fast Publisher**. Week 2+ continues through the normal deterministic Finisher.

```text
               Authoritative Queue & Claim
             (Supabase: generation_jobs)
                          │
         ┌────────────────┴────────────────┐
         ▼                                 ▼
   [Normal Authors]                 [Week 1 Fast Author]
Local / Scheduled / Manual             chatgpt-week1-fast
         │                                 │
         └────────────────┬────────────────┘
                          ▼
            Author / Critic / Targeted Repair
                          │
                          ▼
             Immutable Submission Bridge
        (private_generation.curriculum_submissions)
                           │
               ┌───────────┴───────────┐
               ▼                       ▼
      Week 1 Fast Publisher       Normal Finisher
    (Week 1 only,       (Week 2+ only,
     objective integrity)       full audit & recovery)
               │                       │
               └───────────┬───────────┘
                           ▼
              Storage / Private weekly PDFs
```

---

## 2. Mandatory Input: Compiled Production Authoring Bundle

Before performing any curriculum generation or repair work, every authoring executor MUST:
1. **Read the bundle matching the claim contract**: Resolve fresh `GET /contract` before claiming, then use the immutable contract in the claim. The desired bundle is `packages/generator/bundles/production-authoring-bundle.md`; supported in-flight claims use the same bundle if the hash matches, otherwise their matching archived bundles in `packages/generator/bundles/`. Verify its SHA-256 against the bound contract. Treat this current compiled bundle as the authoritative, non-negotiable curriculum-generation contract (or the matching archived bundle for supported in-flight claims). Do not rely on agents discovering the bundle indirectly through `AGENTS.md` or `SPEC.md`.
2. **Verify and record bundle provenance**: Check and record the current repository Git commit SHA and the bundle frontmatter metadata (`bundleVersion`, `promptVersion`, `schemaVersion`) before claiming any production queue batch.
3. **Strict real data fidelity**: Adhere strictly to the core pedagogical guidelines, CAP alignment, and real data rules in the bundle. Forbid invented learner, private, or source facts, while explicitly authoring the new educational passages and exercises required by the production bundle.

---

### Active authoring versions

Resolve active versions from fresh production GET /contract, not a permanent version tuple in this document. Follow [Production release consistency policy](production-release-policy.md) for every release. The policy requires deployed compatibility verification before activation; full automated enforcement is not yet established. The bundle compiler selects prompt stages and metadata from `engine-version.ts`; changing the deployment release alone does not select a prompt suite. Every executor must refresh the repository/bundle before a new batch. Record versions actually used; never relabel an existing immutable attempt or completed PDF.

Online executors must call `GET /contract` before the single `POST /start`. The returned contract is also embedded in each new server-owned claim snapshot. Verify the current bundle SHA-256 against `bundleSha256`; if the matching bundle cannot be read, stop before authoring or submission. Never infer the active contract from completed-material metadata. Submission fails closed when schema, prompt, engine, worker, renderer, or release metadata differs from the claimed contract.

### Shared interest exploration and compact context (Prompt 2.13.2)

Every entry point uses the bundle's shared `interest-exploration.md` policy. Privately extract public artists, groups, works, characters and specific questions; screen out learner identity and learning records before research. Choose the evidence-supported angle and information structure together after setting the learning target. A creative process or fictional decision can supply substantive knowledge; neither news nor science is mandatory. Preserve good science explanations when they fit.

Choose response formats for the thinking required: timelines, evidence-to-inference organizers, comparisons, sorting and partial worked examples can use existing Schema 2.5.0 tables/organizers/sequences. Keep useful cues, blank answer spaces, and matching parent answers. There is no table frequency quota. Critic and repair preserve useful formats and judge their educational function.

The bundle routing index uses a lossless dictionary table with explicit decoding instructions; selected CAP shards still come from the same recorded Git SHA. Immutable claim snapshots and fingerprints are unchanged. For repairs, retain the latest complete candidate once, all distinct findings and repair instructions; omit an older candidate only when a newer local candidate is actually present. Fixed schema and quality requirements remain available. This reduces serialization duplication, not the required validation or evidence.

## 3. Queue & Lease Protocol (Collision Prevention)

Normal production authoring supports multiple active workers. The short start/claim critical section is transaction-serialized, while row leases / `FOR UPDATE SKIP LOCKED` prevent duplicate job ownership. A worker that already owns an active unsubmitted batch must recover it instead of claiming again. Other worker identities do not block a new claim.

### Normal Lease Checking
- **Helper CLI**: `pnpm worker production-authoring status [--worker <worker_id>]`
- **Database RPC**: `public.worker_get_active_generation_leases()`
- **Rules**:
  - If an active lease is already held by *this* worker, recover that batch rather than claiming again.
  - Active leases owned by *other* worker/run identities do not block claiming.
  - The claim transaction and row locks are the collision boundary; long-running authoring work is intentionally parallelizable.

### Normal Authoritative Batch Claim
- **Helper CLI**: `pnpm worker production-authoring claim --worker <worker_id>`
- **Database RPC**: `public.worker_claim_local_authoring_batch(worker_id)` (or `private_generation.chatgpt_claim_generation_batch(worker_id)`)
- Claims at most `operational_settings.authoring_batch_limit` jobs per invocation across overdue and normal candidates (covering both Week 1 `source_material_id IS NULL` and Week 2+ `source_material_id IS NOT NULL`), holding a 2-hour batch lease (`interval '2 hours'`). This is the single configurable batch-size authority, not a daily throughput limit.
- Generates and records an immutable `inputFingerprint` in the claim snapshot.
- See [local-codex-production-authoring.md](local-codex-production-authoring.md) for the `00:10` Codex + `12:10` Antigravity dual-scheduler schedule (Asia/Taipei) and the Week 1 LLM API toggle.

### Online Manual Run Identity
- Preferred start RPC: `public.worker_start_online_manual_authoring_batch()`. It takes no caller worker ID and returns a server-generated `runId` plus `workerId = chatgpt-online-manual:<runId>`.
- The HTTP `POST /start` adapter delegates to that same RPC.
- Parallel conversations therefore own separate batches and separate recovery contexts.
- `GET /batch?run_id=<runId>` recovers only that manual run.
- Direct database tooling must use the returned run-scoped `workerId` for recovery/submission rather than the legacy shared `chatgpt-online-manual` identity.

### Week 1 Fast Claim
- **Authoring Bridge**: `POST /week1/start`
- **Recovery**: `GET /week1/batch`
- **Pinned worker**: `chatgpt-week1-fast`
- **Scope**: only jobs with `source_material_id IS NULL`.
- The fast worker may coexist with an already-running normal authoring batch. It must never claim Week 2+.

---

## 4. Authoritative Retry & Targeted Repair Contract

When a claimed job has an existing authoring attempt that failed validation or quality review, the claim payload includes an authoritative `retryContext`.

### Invariants for Authoring & Retries:
1. **Authoritative Curriculum Bundle**: Authoring executors MUST resolve and hash-check the bundle matching the immutable claim contract, including the archived bundle for supported previous claims. A new desired release never changes an existing attempt’s contract.
2. **Evidence-Driven**: Targeted repair MUST be guided strictly by `retryContext.findings` and `retryContext.failureEvidence`.
3. **Immutability & Preservation**: Preserve all valid package content, stable IDs, stage ordering, learning objectives, and `inputFingerprint`.
4. **Never Synthesize Fake Data**: Follow the Strict Real Data Rule (`rules/strict-data-fidelity.md`). Never invent placeholder data or bypass author/critic quality requirements.
5. **Response and evidence integrity**
   - Non-MCQ questions (`translation`, `sentence-production`, `short-response`) require `writingLines >= 1` or a valid `responseLayout` (`lines`, `table`, `organizer`, or `sequence`).
   - Follow the bound bundle for `cap-plan:<questionId>` coverage, including four-option assessments in adaptive missions. Mark intentional vocabulary or grammar retrieval explicitly.
   - Anchor reading-dependent items to canonical reading blocks in their CAP or evidence plan.

Week 1 speed does **not** mean skipping Author, Critic, research, or targeted repair. It removes only the second independent publication-time semantic Finisher gate.

---

## 5. Pre-Submit Validation

Every package must be validated before submitting over the wire.

- **Helper CLI**:
  ```powershell
  pnpm worker production-authoring validate --package <path-to-package.json> --context <path-to-context.json>
  ```
- The helper and local Author check the immutable claim and use the Week 2+ Finisher’s objective validation and workload policy ([SPEC §205](SPEC.md#205-curriculum-agent-instructions)). Use the claim context, including `profile.weekly_minutes`. Strict curriculum diagnostics inform the Critic and do not independently veto submission.

Submission is blocked unless pre-submit validation succeeds. Week 1 Fast Publisher relies on this already-approved immutable source and performs only objective publication integrity checks afterward.

---

## 6. Immutable Submission & Read-After-Write Verification

### Submission Bridge
- **Helper CLI**:
  ```powershell
  pnpm worker production-authoring submit --worker <worker_id> --job <job_id> --package <path-to-package.json>
  ```
- **Database RPC**:
  `public.worker_submit_local_curriculum_package(p_job_id, p_generation_worker_id, p_payload_text)`
- Stores the canonical package into `private_generation.curriculum_submissions` at `authoring_attempt = job.attempt_count`.
- Idempotent: re-submitting the exact same package for the same attempt returns `deduplicated: true`.

Every Week 1 submission is server-routed to `publication_path = 'week1_fast'` regardless of which approved production author created it. Every Week 2+ submission remains on the normal Finisher path.

### Read-After-Write Status Verification
- **Helper CLI**:
  ```powershell
  pnpm worker production-authoring submission-status --worker <worker_id> --job <job_id>
  ```
- **Database RPC**:
  `public.worker_local_curriculum_submission_status(job_id, worker_id)`
- Verifies that the immutable submission exists before the author stops.

---

## 7. Publication Paths

### 7.1 Week 1 Fast Publisher

Week 1 is defined by `generation_jobs.source_material_id IS NULL`.

The Fast Publisher:
1. claims only Week 1 immutable submissions;
2. performs strict schema / identity / release / artifact-path integrity checks;
3. **does not call `auditCurriculumPackageForFinisher()` and does not re-author or repair content**;
4. renders deterministic Student and Parent Answer PDFs;
5. inspects the PDF pair and rejects broken/non-matching artifacts;
6. uploads to private Supabase Storage;
7. atomically creates `public.materials`, completes the job/submission, and releases Week 1 immediately;
8. reanchors Week 2 to the actual Week 1 release plus seven days.

GitHub `repository_dispatch` is only a wake signal. Supabase is the authoritative queue. A five-minute workflow schedule is a publication fallback if the immediate publish doorbell is lost.

### 7.2 Normal Deterministic Finisher (Week 2+)

The normal Finisher claims Week 2+ submissions through `public.worker_claim_curriculum_submissions`. Week 1 is exclusively claimed and recovered by the objective-integrity Fast Publisher. Atomic ownership and lease checks prevent duplicate processing across both lanes.

- **Finisher Processor Command**:
  ```powershell
  pnpm worker process-submissions --processor github-actions-finisher --limit 15 --drain
  ```
- `--limit 15` is the per-claim batch size, not a whole-workflow cap. With `--drain`, one Finisher invocation repeatedly claims and processes batches until no eligible submission remains.
- Each drain invocation uses a run-scoped processor identity. A `technical_failed` submission is not immediately reclaimed by the same drain run, so one persistent failure cannot create an infinite retry loop; it remains retryable by a later invocation.
- Before rendering, repeat the checks in §5 against the immutable submission and claim.
- Hidden-vocabulary difficulty remains learner-aware Author/Critic semantic judgment; the Finisher does not substitute a fixed 2000-word allowlist or morphology heuristic for that review.
- After passing the gate it renders/uploads PDFs, creates materials, and completes normal submissions.

---

## 8. Scheduler Modes: Local vs. Online

Paper English supports switching between local authoring and server-side online authoring without changing the normal Week 2+ schema or product behavior.

### Mode Inspection & Switching
- **View current mode**:
  ```powershell
  pnpm worker production-authoring mode
  ```
- **Set local mode**:
  ```powershell
  pnpm worker production-authoring mode --set local
  ```
- **Set online mode**:
  ```powershell
  pnpm worker production-authoring mode --set online
  ```

The Week 1 Fast Lane is an orthogonal event-triggered path. It does not change the selected normal scheduler mode.

---

## 9. Supported Executor Adapters

| Executor | Documentation / Guide | Claim / Ingestion Path | Submission Path | Publication / Status |
| :--- | :--- | :--- | :--- | :--- |
| **Interactive Codex / Antigravity Agent** | `docs/production-authoring.md` | `pnpm worker production-authoring claim` | `pnpm worker production-authoring submit` | Week 2+ Finisher; Week 1 Fast Publisher |
| **Codex Desktop Scheduler** | `docs/local-codex-production-authoring.md` | Scheduled runner task invoking helper CLI | Helper CLI `submit` | Server-routed by week |
| **Local Batch Runner** | `docs/local-codex-production-authoring.md` | normal queue claim | bridge submission | Server-routed by week |
| **ChatGPT Online Manual** | `docs/chatgpt-work-daily-schedule.md` | Authoring Bridge `POST /start` / `GET /batch` | `POST /submit` | Server-routed by week |
| **ChatGPT Online Scheduled Work** | `docs/chatgpt-work-daily-schedule.md` | scheduled normal batch | bridge submission | Week 2+ Finisher; Week 1 fallback Fast Publisher |
| **ChatGPT Week 1 Fast Lane** | `docs/superpowers/specs/2026-09-05-week1-fast-lane-design.md` | `POST /week1/start` / `GET /week1/batch` | existing immutable bridge | Fast Publisher only |
| **Direct LLM API (Week 1 Hybrid / Optional Normal)** | `packages/worker/src/api-authoring.ts` | `pnpm worker author-api --scope week1` (`worker_start_week1_fast_batch` or `--scope all`) | shared `worker_submit_local_curriculum_package` | Fast Publisher (Week 1) / Finisher (Week 2+) |

### Model provenance

Record the actual authoring model in `metadata.model`. Validators accept non-empty model identifiers without a fixed model whitelist. Executor defaults select a model; they do not restrict submission compatibility. Changing models never waives schema, identity, fingerprint, grounding, answer, or quality checks, and must never be hidden by relabeling the model.

### Reviewed bundle-hash errata for existing claims

If a recovered claim has a bundle hash mismatch, call the read-only service-role RPC `worker_resolve_authoring_bundle({ claim_contract: context.activeAuthoringContract })` using the repository client. Compare the returned `bundleSha256` to SHA-256 computed from the actual bundle bytes. Continue only on exact equality; save the returned resolution alongside private run artifacts. Do not replace `activeAuthoringContract`, `inputFingerprint`, or any part of the immutable context. Unknown malformed hashes are rejected; well-formed hashes are returned unchanged and still require exact artifact equality.

Correction `20260909181131_bundle_hash_typo` recognizes only the exact historical contract containing the truncated hash. This is a server-reviewed transcription correction, not a version upgrade or authorization to skip verification. Resume owned jobs through read-only recovery without another claim. Fresh production contract may be read through `worker_current_authoring_contract()` or authenticated `GET /contract`; equivalent reviewed RPC access does not require an Edge Function secret.

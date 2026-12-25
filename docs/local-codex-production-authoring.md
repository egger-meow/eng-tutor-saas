# Local Codex & Windows Runner Production Authoring Adapter

This document describes the local Windows adapter for the canonical [production-authoring.md](production-authoring.md) protocol.

## Architecture

The local authoring adapter executes the canonical production authoring protocol using local tools:

```text
Windows Task Scheduler / Interactive Agent / Codex CLI
→ checkActiveLeaseState (collision check)
→ claimProductionBatch / worker_claim_local_authoring_batch
→ privacy-screened generalized live-web research
→ authoritative authoring (actual executor model)
→ validatePreSubmitPackage (Schema 2.5.0, audit floor, inputFingerprint)
→ submitProductionPackage (immutable curriculum submission)
→ read-after-write verification (getSubmissionStatus)
→ GitHub Actions Finisher (deterministic PDFs, storage, materials)
```

The authoring protocol is executor-agnostic. Top-level agents (such as Antigravity or an interactive Codex CLI session), the Codex Desktop Scheduler, and the repository CLI runner all interact with the database using the same helper layer (`packages/worker/src/authoring-helpers.ts`).

## Dual-Scheduler Production Schedule (Asia/Taipei)

Production authoring uses two daily local schedulers with distinct fixed worker identities:

| Window (Asia/Taipei) | Executor | Fixed `workerId` | Claim Scope & Routing |
| --- | --- | --- | --- |
| `00:10` | Codex Scheduler | `local-codex-scheduler` | Claims Week 1 (`source_material_id IS NULL`) and Week 2+ (`source_material_id IS NOT NULL`) with a 2-hour batch lease |
| `12:10` | Antigravity Scheduler | `local-antigravity-scheduler` | Claims Week 1 (`source_material_id IS NULL`) and Week 2+ (`source_material_id IS NOT NULL`) with a 2-hour batch lease |

Both schedulers share `worker_claim_local_authoring_batch`, use `FOR UPDATE SKIP LOCKED` with distinct `workerId` values so they never collide, and recover only their own unsubmitted leases. Submitting any Week 1 package routes automatically to `week1_fast` (published within ~5 minutes), while Week 2+ continues through the normal Finisher.

### Notification Delivery Window (Asia/Taipei)

Material publication (`materials` + Dashboard availability) happens immediately at any hour, while parent-facing LINE and Email notifications (`dispatch-material-emails`) follow an **`07:30–21:30` Asia/Taipei** awake window:

- **Quiet hours (`21:30–07:30` Asia/Taipei)**: Materials authored by the `00:10` Codex run still publish immediately to the web/Dashboard, while LINE/Email notifications remain safely queued until the **`07:30` Asia/Taipei** (`23:30 UTC`) morning flush.
- **Awake hours (`07:30–21:30` Asia/Taipei)**: When `publish-week1-fast.yml` or `finish-curriculum-submissions.yml` publishes at least one material during daytime (such as right after the `12:10` Antigravity run), it immediately triggers `dispatch-material-emails.yml` so parents are notified within minutes.
- **Manual override**: Pass `--ignore-quiet-hours` to `pnpm worker dispatch-material-emails` or set `ignore_quiet_hours: true` on `dispatch-material-emails.yml` `workflow_dispatch` to send immediately during quiet hours.

## Codex Desktop Scheduler Prompt

When configuring a Codex Desktop scheduled task (`00:10` Asia/Taipei), use this exact prompt:

```text
Open C:\IDEA\eng-tutor-saas.

Read AGENTS.md and follow its SPEC-reading protocol for curriculum generation.

Then read:
- docs/production-authoring.md
- docs/local-codex-production-authoring.md
- packages/generator/bundles/production-authoring-bundle.md

Treat the bundle selected by the immutable claim contract as authoritative: the current compiled bundle for the desired release, or a matching current or archived bundle for supported in-flight claims. Verify the bytes against activeAuthoringContract.bundleSha256 before authoring.

Execute exactly one production authoring run using the local adapter.

Use the local Supabase credentials and repository-owned claim/submit/validation helpers with fixed worker identity `--worker local-codex-scheduler` (or `PAPERBOND_LOCAL_WORKER_ID=local-codex-scheduler`).
You are the production author: perform planning, privacy-safe web research, grounding, authoring, independent critic, targeted repair, validation, and submission yourself.

Do not spawn another Codex process.
Never claim more than once.
One invocation claims at most the configured `authoring_batch_limit`. Re-entering with the same worker recovers its batch; a distinct worker identity may run in parallel.
Preserve every server-owned inputFingerprint exactly.
Treat retryContext as authoritative.
Never render or upload PDFs; hand accepted submissions to the deterministic Finisher.
```

## Antigravity Scheduler Prompt (12:10 Asia/Taipei)

When configuring the `12:10` Asia/Taipei Antigravity scheduled task, use this exact prompt:

```text
Open C:\IDEA\eng-tutor-saas.

Read AGENTS.md and follow its SPEC-reading protocol for curriculum generation.

Then read:
- docs/production-authoring.md
- docs/local-codex-production-authoring.md
- packages/generator/bundles/production-authoring-bundle.md

Treat the bundle selected by the immutable claim contract as authoritative: the current compiled bundle for the desired release, or a matching current or archived bundle for supported in-flight claims. Verify the bytes against activeAuthoringContract.bundleSha256 before authoring.

Execute exactly one production authoring run using fixed worker ID `local-antigravity-scheduler`:
1. `pnpm worker production-authoring status --worker local-antigravity-scheduler`
2. `pnpm worker production-authoring claim --worker local-antigravity-scheduler`
3. For each claimed job (both Week 1 and Week 2+): perform planning, privacy-safe web research, grounding, authoring, independent critic, and targeted repair yourself.
4. `pnpm worker production-authoring validate --package <path-to-pkg> --context <path-to-context>`
5. `pnpm worker production-authoring submit --worker local-antigravity-scheduler --job <job-id> --package <path-to-pkg>`
6. `pnpm worker production-authoring submission-status --worker local-antigravity-scheduler --job <job-id>`

Never claim more than once. Preserve every server-owned inputFingerprint exactly. Treat retryContext as authoritative. Never render or upload PDFs; hand accepted submissions to the deterministic Finisher or Week 1 Fast Publisher.
```

## Week 1 LLM API Toggle (OFF by Default)

Week 1 LLM API authoring is kept intact but disabled by default (`$0` API spend) while local schedulers handle both Week 1 and Week 2+:

| Mode | GitHub Repo Variable `WEEK1_API_AUTHOR_ENABLED` | Supabase Edge Secret `WEEK1_WAKE_MODE` | Behavior |
| --- | --- | --- | --- |
| **OFF (Default)** | unset / `false` | `disabled` | `week1-fast-dispatch` skips wake doorbells without touching outbox; `publish` doorbells remain active; local `00:10` / `12:10` schedulers author Week 1 |
| **Hybrid ON** | `true` | `repository_dispatch` | Week 1 jobs wake `author-week1-api.yml` immediately via LLM API; Week 2+ remains on local schedulers |

## Interactive / Agent Authoring Workflow

When an interactive agent or engineer runs production authoring:

1. **Verify lease status**:
   ```powershell
   pnpm worker production-authoring status --worker <worker-id>
   ```
2. **Claim the batch**:
   ```powershell
   pnpm worker production-authoring claim --worker <worker-id>
   ```
3. **Plan, research, and author** each package according to prompt rules, preserving `inputFingerprint` and applying `retryContext` failure evidence.
4. **Validate package locally**:
   ```powershell
   pnpm worker production-authoring validate --package <path-to-pkg> --context <path-to-context>
   ```
5. **Submit immutably**:
   ```powershell
   pnpm worker production-authoring submit --worker <worker-id> --job <job-id> --package <path-to-pkg>
   ```
6. **Verify read-after-write status**:
   ```powershell
   pnpm worker production-authoring submission-status --worker <worker-id> --job <job-id>
   ```
7. **Run Finisher**:
   ```powershell
   pnpm worker process-submissions --processor github-actions-finisher --limit 15
   ```

## Automated Local Runner (`pnpm worker author-local-codex`)

From `C:\IDEA\eng-tutor-saas`:

```powershell
pnpm worker author-local-codex
# Or pin an explicit scheduler identity:
pnpm worker author-local-codex --worker local-codex-scheduler
```

The worker loads `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from `.env`. Pass `--worker <worker-id>` or set `PAPERBOND_LOCAL_WORKER_ID` to pin the worker identity (otherwise it defaults to `local-codex-<hostname>`). One invocation performs exactly one authoritative batch claim. It processes returned jobs in order, preserves server-owned fingerprints and retry context, validates locally, performs at most two surgical repair rounds, and submits immutable canonical JSON. It never renders PDFs.

Private context is available only to planning and authoring stages that set `web_search="disabled"`. Planning receives a bounded topic-only capsule, while authoring receives the complete authoritative context. Inputs are streamed over stdin rather than placed in command-line arguments or delegated to Codex filesystem tools. A separate live-search stage receives only a validated, digit-free generalized brief; the runner rejects identifiers, contact data, personal attributes, profile/feedback language, URLs, and exact sensitive context values before that stage starts.

Private contexts and candidate packages live only under the git-ignored `.runtime/` directory.

## Windows Task Scheduler

Install or update the daily `00:10` task idempotently (defaults to `-DailyAt '00:10'` and `-WorkerId 'local-codex-scheduler'`):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-production-authoring-task.ps1
```

The task uses the current Windows account. It wakes the computer, starts as soon as possible after a missed time, ignores overlapping starts, uses a hidden non-interactive PowerShell process, requires a clean `main`, fetches `origin/main`, and permits only a fast-forward update.

Run the launcher manually:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-production-authoring.ps1 -WorkerId local-codex-scheduler
```

Disable the schedule:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-production-authoring-task.ps1 -Disable
```

The local mutex `Local\PaperEnglishProductionAuthoring` prevents overlapping author runs. A nonzero exit code means preflight, Git update, authoring, validation, submission, or recovery failed.

### Model provenance

Record the actual authoring model in `metadata.model`. Validators accept non-empty model identifiers without a fixed model whitelist. Executor defaults select a model; they do not restrict submission compatibility. Changing models never waives schema, identity, fingerprint, grounding, answer, or quality checks, and must never be hidden by relabeling the model.

### Reviewed bundle-hash errata for existing claims

If a recovered claim has a bundle hash mismatch, call the read-only service-role RPC `worker_resolve_authoring_bundle({ claim_contract: context.activeAuthoringContract })` using the repository client. Compare the returned `bundleSha256` to SHA-256 computed from the actual bundle bytes. Continue only on exact equality; save the returned resolution alongside private run artifacts. Do not replace `activeAuthoringContract`, `inputFingerprint`, or any part of the immutable context. Unknown malformed hashes are rejected; well-formed hashes are returned unchanged and still require exact artifact equality.

Correction `20260909181131_bundle_hash_typo` recognizes only the exact historical contract containing the truncated hash. This is a server-reviewed transcription correction, not a version upgrade or authorization to skip verification. Resume owned jobs through read-only recovery without another claim. Fresh production contract may be read through `worker_current_authoring_contract()` or authenticated `GET /contract`; equivalent reviewed RPC access does not require an Edge Function secret.

# Main practice progression · rel_3.2.2

Activated 2026-12-28 (Taipei). New authoring across levels and weeks starts practice with a short contextual task. Existing Golden editions and completed packets remain unchanged. See the [Gemini handoff](../pipeline/supported-review-update.md).

| Artifact | Verified identity |
| --- | --- |
| Consumer source on main | 386557687ad28473869ad32f5231355135a763ff |
| Activation on main | 00ccc45c3453dd74cd798c134006d47d8044fb76 |
| engine-version.ts SHA-256 | 94285c5ecd21edf69836e7007b99ea9194da4cdffe50673942019f49d1c17a3c |
| Prompt 3.3.2 / Worker 2.3.2 | Shared rule and planner delivery |
| Schema 3.0.0 / Engine 2.3.0 / Renderer 2.2.0 / Quality 2.1.0 | Unchanged data, workload, layout and validation |
| 3.3.2-prod SHA-256 | 36a9e7ff427e62d06c7ac997d376c230004ea8669e734733ed6c8306f095ecff |
| Archived 3.3.1-prod SHA-256 | af27068d0545700ceac511b798b9186177c144bb62ba3980eb8a49eee1b1b08e |

## Evidence

- Typecheck, build and synthetic Student and Parent PDFs passed. Generator, worker, PDF and admin service tests passed (1,307 passed, 3 skipped). The planner, plan retry, Author, Critic and repair receive one copy from the bound bundle. The previous two contracts retain their original rules. Tests covered local and API authoring, version mismatch, historical validation, Week 1 Fast Publisher and normal Finisher completion.
- Applied the migration twice in an isolated rollback transaction. Both claim paths bound the target contract, rejected six metadata mismatches and a forged fingerprint at submit, and accepted valid submissions. Original claims survived three successive release transitions through 3.2.2. Whitespace-normalized definitions of both claim RPCs and submit matched production.
- Verified remote default main and matching trees before switching. Generator 3e7c06b10e997e85cd72a112d8129af3facf2892, worker a97bedbd81e13934eea847a80310970511a5d6c7, PDF ddac8be53bd0da887764ff159acb6fc4cd862e66, workflows 5837b051192f137bfff4e536bbeb617e339fc669. The Week 1 API author, publisher and Finisher check out the event revision on demand. No learner jobs claimed, live Actions run or immediate dispatch verified. The [previous dispatch credential issue](release-3.2.1-activation.md) remains untested here.
- Applied only 20270101012000 and registered it in linked migration history. Fresh authoring-bridge v24 GET /contract returned 200 with the target versions and hash. SQL confirmed the same contract, migration row, renderer and no anon/authenticated execute grants. Remote HEAD still matched activation.

For recovery use a forward migration guarded by the exact target, restoring the previous contract in 20270101012000 for new claims only. Keep the archived bundles and immutable claims.

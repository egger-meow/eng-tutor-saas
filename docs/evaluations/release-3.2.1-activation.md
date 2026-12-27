# Supported review release rel_3.2.1

Activated 2026-12-28 (Taipei). Generator and worker source feb2f06, activation 76b0219d9cb6fb6be905fff3ae07d88c5ad93135 on remote default branch main. [Scope and Gemini handoff](../pipeline/supported-review-update.md).

| Artifact | Verified value |
| --- | --- |
| engine-version.ts SHA-256 | c5807122b6e436dbb3e3c99d8a63987d4ecf5f5be1684a500d2def2fd2f6c51f |
| Prompt / Worker | 3.3.1 / 2.3.1 for the shared rule and planner delivery |
| Schema / Engine / Renderer / Quality | 3.0.0 / 2.3.0 / 2.2.0 / 2.1.0, same structure, workload, rendering and checks |
| 3.3.1-prod SHA-256 | af27068d0545700ceac511b798b9186177c144bb62ba3980eb8a49eee1b1b08e |
| Archived 3.3.0-prod SHA-256 | c5aa00d8e4e1f1b0407c509e1a3aec0b3474fa9c54ccce304c10d84ea7c6730e |

## Verification

- Typecheck, build, synthetic Student and Parent PDF generation and 1,242 tests passed (3 skipped). Activation rerun passed 124 tests across compiler, API author, claim contract, Week 1 Fast Publisher and Finisher, including isolated completion handling.
- The migration ran twice in a local rollback transaction. Both claim paths accepted target submissions and rejected six version mismatches and a forged fingerprint. Prior claims submitted with the original snapshot across both 3.1.0 → 3.2.0 and 3.2.0 → 3.2.1. Production definitions of both claim functions and submit matched local definitions after whitespace normalization.
- Verified remote HEAD before and after activation. Git trees for workflows 5837b051192f137bfff4e536bbeb617e339fc669, generator 8154cc371cd736a3646a0ca62287b6a39e27fc6b, worker 4f432e2a6aa4674e322701bf47ff63f480db3003 and PDF ddac8be53bd0da887764ff159acb6fc4cd862e66 match the tested source. API author, fast publisher and Finisher check out the event revision on demand. No live Actions run was verified. GitHub returned 401 for the Week 1 dispatch credential. Immediate dispatch remains unverified.
- Production authoring-bridge v24 returned HTTP 200 with the exact target contract and bundle hash after migration 20270101011000. Direct SQL matched, renderer 2.2.0, anon and authenticated execute privileges false. Migration history confirmed applied. Two prior remote-only school migrations (20261231090000 and 20261231100000) required applying only the targeted SQL and registering it separately.

For recovery, use a forward migration guarded by the exact target contract to restore the previous contract defined in 20270101011000 for new claims. Retain both bundles and immutable snapshots.

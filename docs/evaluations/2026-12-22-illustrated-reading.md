# Illustrated reading · P4/P5

## Frozen inputs

Implementation on main at `98b706b245ce9e0ca0d60d25ed7b127158446549`. Desired release `rel_1.12.0` advances Worker to 1.9.0 for publication summaries and Renderer to 1.7.0 for student artwork. Engine 1.9.0, Schema 2.8.0, Prompt 2.16.0 and Quality 1.2.0 stay fixed because author output, scoring and curriculum rules are unchanged.

| SHA-256 input | Digest |
|---|---|
| engine-version.ts Git bytes | 0e00143e6048e74d06f0587c8395dec48621a1275f9bed28e7788d5ff9bfa0c6 |
| Recompiled 2.16.0-prod | 6ae93dbdd00d756b4cba9ac794cfc6dd710c1317733b76b0ec3613aeb40deb36 |
| paper-cut/1 LF source in test order | 86e7e5738a975ac4a3c11be5c44cc04806e773ee9a180432c219382ac155ff90 |
| Projection migration | 959943f006d0723316576ac8d74bde32762aaef5febc319831815062ec3f69c8 |
| Staged activation SQL | 64bc16f42c3ac2240dc61bbe0f8ee228c9dfe60464cb22271a5ca1813f6dcd07 |
| Finisher workflow | 5680ecac5bc106f2a8d21d05ef2fa54cb01026dd557fc6eac863980c9085080e |
| Week 1 workflow | 5c0785aa56ff91507d0877ed09292e665ee87fccde53382fb90a3796fe560c7b |

## Isolated acceptance

- 240 suites, 2,060 tests passed with PAPERBOND_ART_PROOF enabled. Build, typecheck, lint (warnings), synthetic generation and isolated Supabase migration replay passed. DB suite passed before and after local activation. Both SQL claim lanes submitted contract-bound metadata and rejected six mismatches per lane and forged fingerprints. Pre-switch snapshot and submission remained unchanged. Projection excluded unapproved keys and answer data.
- Actual local authoring and pre-submit validators tested against current, pre-art, 2.7 and 2.6 packages. Both publication functions used real PDF render and inspection with synthetic data and stubbed completion RPC and storage. No learner claims, notifications or uploads. Reprints select by immutable source renderer. Unsupported subjects leave the text layout intact.
- After the full run, the visual proof received worked answers and bilingual vocabulary examples. Its four tests and worker typecheck passed. Visual fixture only, separate from validated pipeline inputs. Student 5 pages, parent 2 pages. Student page 4 keeps writing instructions with P1. Reviewed screenshots from Chromium and WebKit at 320, 390, 768 and 1440 pixels with the real desk reader and synthetic projection. Verified matching SVG source, decoding, aspect ratio and horizontal fit. These are emulated viewports. Reproduce via [the bank README](../../packages/illustrations/README.md).

- End-to-end check after local activation used a second synthetic piano lesson at 390 × 844, Mailpit session, local Auth/PostgREST, in-process Edge handlers and intercepted LINE. Verified the exact SVG URL through the actual database projection before answering and after locked submission. Sibling isolation, missing table cells, persisted draft reload, concurrent submit, one notification, hidden results and link revocation passed. No messages left the test environment.

## Deployment boundary

GitHub blob read-back matched both workflow files, both publication entry points, the manifest and selector at the source SHA. Both publisher workflows check out source per invocation. The active local Codex daily automation points at this repository and the production protocol. The optional Windows task under the default installer name was absent. Local helper resolves the frozen contract and verifies bundle bytes. Manual, scheduled and Week 1 adapters share the bridge contract. Revised online instructions remove a historical fixed tuple.

Production migration 20261226090000 applied and remote history matched. CLI catalog cache export warned about a missing pg-delta CA file after apply. Active authoring-bridge v19 returned HTTP 200 with rel_1.11.0, Worker 1.8.0, Renderer 1.6.1 and the same bundle digest. PDF settings agreed and normal scheduler mode was local.

[CI 50852823468](https://github.com/egger-meow/eng-tutor-saas/actions/runs/50852823468) verified the source and deployed Cloudflare version `eefd88c0-679b-4baa-a0e2-1ba9f3ab6cca`. Production GET /assets/lesson-BvTZvG4o.js returned JavaScript with SHA-256 `76cf03297938ff9454a8baf6c277c19f427854cc4af3418cae0fe9bb55495e44`, matching the local build. Contract and PDF settings were rechecked after deployment.

**Initial review before explicit activation request.** GitHub had no scheduled, workflow-dispatched or repository-dispatched run evidence for either publication worker at this revision at review time. CI isolated behavior and checked-in workflow identities do not establish running instances. Installed external online manual, scheduled and first-week executor instructions and bundle verification could not be read back from this environment. No live work was started for testing.

The initial decision was to keep [activation SQL](../../supabase/migrations/20261226100000_activate_illustrations.sql) outside migration replay until the release checks in [production release policy](../production-release-policy.md) pass. It checks the exact preceding contract and drained PDF queue, then switches the cache and claim contract in a single migration transaction. On failure before activation retain the existing contract. After activation stop new claims on drift and restore the prior claim function and cache setting together under the same guards after draining. Preserve all immutable submissions and keep both consumers supported.

# Schema 2.8.0 / Prompt 2.16.0 (`rel_1.11.0`) — Goal 3.5 Release Evidence

## Release Manifest
- **Release ID**: `rel_1.11.0`
- **Schema Version**: `2.8.0` (extends `2.7.0`, backward-compatible with `2.6.0` and `2.7.0`)
- **Prompt Version**: `2.16.0` (`packages/generator/prompts/2.16.0/`)
- **Engine Version**: `1.9.0` (unchanged)
- **Worker Version**: `1.8.0` (unchanged)
- **PDF Renderer Version**: `1.6.1` (unchanged)
- **Quality Profile Version**: `1.2.0` (unchanged)
- **Bundle Version**: `2.16.0-prod`
- **Bundle SHA-256**: `6ae93dbdd00d756b4cba9ac794cfc6dd710c1317733b76b0ec3613aeb40deb36`
- **Archived Previous Bundle**: `packages/generator/bundles/2.15.0-production-authoring-bundle.md` (`57501b585f1af6793bea3ac87b142244af809cce74978ed31ee1ea3a75649f70`)

## Scope (Goal 3.5 — Grounded 3-Episode Interactive Mini-Series)
- Optional `studentLesson.serialEpisode` (`SerialEpisodeSchema`) enforcing strict EP.01 / EP.02 / EP.03 lifecycle rules (no `recapZh` on EP.01, exact 2 distinct `nextChoices` on EP.01/02, `finaleNoteZh` and no `nextChoices` on EP.03).
- Real-world grounding & pedagogy targets always outrank narrative continuity; Exam Sprint (0–14 days) takes precedence over `serial` mode and pauses the active arc without abandoning it.
- Database migration `20261222090000_goal35_serial_mini_series.sql` adds `children.reading_mode`, `child_serial_arcs` (partial unique index: max 1 active arc per child, parent ownership RLS), `save_serial_episode_choice` (idempotent, never enqueues generation jobs), `set_child_reading_mode`, `start_new_serial_arc`, `get_child_serial_status`, `worker_get_child_serial_context`, and `worker_advance_child_serial_arc`.
- Schema gate migration `20261222100000_accept_curriculum_schema_280.sql` allows `2.8.0` alongside `2.4.0`–`2.7.0` in `private_generation.chatgpt_submit_curriculum_package`.
- Release activation migration `20261222110000_activate_schema_280_release.sql` transitions active authoring contract from `rel_1.10.0` to `rel_1.11.0` with exact guard check.
- Frontend UX: `SerialEpisodeBanner` + `SerialEpisodeChoiceCard` in `PaperReader.tsx`, `ChildSerialModeCard` in `DashboardPage.tsx`.
- PDF renderer: A4-safe serial badge/recap header and cliffhanger/finale footer in `student-renderer.ts`.
- LINE push: optional `serialEpisodeNumber` / `serialArcTitleZh` hook in `buildWorkerMaterialReadyFlexMessage`.

## Production Activation Gate (Pending Explicit Confirmation)
Compatible consumers (generator, worker, Finisher, Week 1 publisher, web/admin) MUST be deployed and verified before applying the three migrations (`20261222090000`, `20261222100000`, `20261222110000`) to production.

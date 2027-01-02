# Reader stability and bilingual headings · rel_3.2.3

Consumer revision 2d4835a1bc94842544c5df5e565190f0d91e7ca7. Consumer CI 53235777348 passed verification and deployed to Cloudflare. Earlier reader deployment 11a9e15 passed CI 53150343468. Word lookup v7 was verified against its four source files. The reviewed gloss overrides stale dictionary entries on the server and in the reader. Replaying a cache correction is unnecessary.

| Component | Identity |
| --- | --- |
| Generator tree | ca1bd3e2a1b55c0fec36551d384abaf0d2be077a |
| Worker tree | fe17e8bedd4c8da77bbe55d6b26419e6bc16894c |
| PDF tree | d157091a2e9ae03919fc53ec49009570beac5788 |
| Consumer workflow tree | be7b9368a897aeea03ab3c8c2d1775017420f1e0 |
| Manifest SHA-256 (LF) | 307f22816e13eeac94b07d2e8e376df770712d56b125c9ad703889e8ca8e3216 |
| Prompt 3.3.3-prod | f4c77115f161d03a9417911faeb0818574f669e18680b13d8cc608f0ffbf35db |
| Archived 3.3.2-prod | 36a9e7ff427e62d06c7ac997d376c230004ea8669e734733ed6c8306f095ecff |
| Activation SQL SHA-256 (LF) | d355e429616a2e7518b10f20de19e41f98716db8c76eb258c3314cae77a9e47b |

Engine 2.3.1 gates bilingual headings from prompt 3.3.3. Worker 2.3.3 forwards the bound rule. Schema 3.0.0, renderer 2.2.0 and quality profile 2.1.0 retain existing text fields, PDF layouts and workload rules. Previous claims retain their snapshots. Week 1 API author, Fast Publisher and Finisher check out the event revision. No learner claims, deliveries or notifications are needed to test compatibility.

## Repeatable checks

Run from repository root with Node 24 (local 24.13.1), pnpm 11.16.0 and the frozen lockfile. Use the same Chromium and installed fonts for PDF comparisons. The browser tests use the 90-minute Curry edition with a local synthetic data source. No student session is required.

~~~powershell
pnpm install --frozen-lockfile
pnpm --filter @paper-english/pdf pdf:install
pnpm --filter @paper-english/generator exec tsx scripts/compile-production-bundle.ts
$env:PAPERBOND_ART_PROOF='1'
pnpm test
pnpm typecheck
pnpm build
pnpm generate:synthetic
node scripts/test-lookup-recovery.mjs
$env:READER_MATRIX='1'
node scripts/test-reading-tools.mjs
node scripts/test-bilingual-recovery.mjs
pnpm exec tsx scripts/prepare-bilingual-editions.mts --render
pnpm exec tsx scripts/prepare-bilingual-editions.mts --render
~~~

For the optional audio check, download the public dictionary pronunciation and run the reader test with the pinned file. The test checks the hash before playback. The default run simulates failed media and verifies a single speech fallback. Click-to-DOM timing excludes paint, device hardware and external lookup latency.

~~~powershell
New-Item -ItemType Directory -Force tmp | Out-Null
Invoke-WebRequest https://api.dictionaryapi.dev/media/pronunciations/en/geometry-us.mp3 -OutFile tmp/geometry.mp3
$env:READER_MP3='tmp/geometry.mp3'
node scripts/test-reading-tools.mjs
Remove-Item Env:READER_MP3
~~~

Only one offline batch should write the same output directory at once. The runner validates reviewed R3 hashes, prepares inactive R4 candidates in output/pdf/bilingual-r4 and commits inspection.json last. Retry the same command after interruption. To isolate a failure add --slug=g7-standard-steph-curry-arc-v3-r4-m90. The one-time --inspect-legacy flag rechecked the 69 interrupted local pairs against matching candidates and file hashes. It is unnecessary for new runs. The remaining 159 were rendered. A repeat reused all 228. PDF metadata can change on fresh renders, so compare canonical content and extracted page text across renders, and exact bytes on reuse. Changes to system fonts require a fresh output directory. Independent editorial approval of each complete edition and both PDFs is still required before production publication. Keep R3 immutable.

## Activation procedure

Use the isolated CI Supabase database for pnpm test:db. The rollback test exercises both claim paths, six version mismatches, forged fingerprints and previous immutable submissions across four transitions. Local verification also applied the guarded SQL twice inside a transaction. Source tests, synthetic PDF generation, typecheck and build passed. Live authenticated GET /contract and SQL agreed on rel_3.2.2 before activation. The three normalized claim and submit function definitions matched the local database.

After green consumer CI and activation CI, verify remote main matches the activation commit. Use Supabase CLI 2.109.1 linked to the production project. Two old school migration IDs exist only remotely. The staging script adds fail-closed history markers only in an ignored CLI workspace. Stop if the dry run lists anything except 20270101141951 or an already current database. Never repair or remove historical rows.

~~~powershell
$dir = node scripts/stage-bilingual-release.mjs
if ($LASTEXITCODE) { throw 'Staging failed' }
supabase db push --workdir $dir --linked --dry-run
# After reviewing the exact pending version
supabase db push --workdir $dir --linked
supabase migration list --workdir $dir --linked
~~~

On interruption re-read the contract and migration history before retrying. An exact target is a no-op. Unexpected contract drift stops activation. Verify the bridge response against the manifest and bundle, renderer settings and restricted execute grants. To restore the previous version use a reviewed forward migration guarded by the exact target and restore the prior contract for new claims only. Keep both bundles and existing attempts unchanged.
## Deployed reader verification

Activation revision ba15297596d46263662a21ac1e4a3abc194dc12c changes only CI in the workflow tree. The author, Finisher and Fast Publisher blobs are cc40514d1189f82809869ccf1942394a197995d4, a6b464a62dab95aefdeb554b87a6aa3fbf634121 and 488d3387ac5d71d2642641a5968c6b1342e1c898. These identify the on-demand source. A live authoring dispatch and a real learner delivery were not exercised.

The deployed-build check allows static web GETs and intercepts the synthetic desk and lookup responses. Use a fresh PowerShell session from the repository root after the dependencies above are installed.

~~~powershell
pnpm exec playwright install webkit
$env:READER_DEPLOYED='1'
$env:READER_SHOTS='tmp/reader-proof'
$env:READER_WEBKIT='1'
node scripts/test-reading-tools.mjs
$env:READER_NO_SPEECH='1'
node scripts/test-reading-tools.mjs
Remove-Item Env:READER_NO_SPEECH
Remove-Item Env:READER_WEBKIT
$env:READER_MP3='tmp/geometry.mp3'
node scripts/test-reading-tools.mjs
~~~

WebKit 26.5 on Windows passed interaction checks at widths 320, 390 and 1280. At 390 the deployed Chromium run played the pinned pronunciation through the ended event. Decoded duration was 1.252 s with peak 0.657. Windows WebKit lacked native speech synthesis and rejected MP3 playback with media error 4, including a local blob. Only simulated speech fallback and the unavailable-audio error, retry and dismissal were verified there. No iOS or LINE hardware result is implied. The local Chromium matrix also covered 375, 430 and 768. The default CI path simulates failed audio and checks recovery from a transient 504.
## Activation result · 2027-01-02 Taipei

CI 53236864203 passed verification and deployment. Remote main matched ba15297 before and after activation. Only migration 20270101141951 was pending and applied. The CLI reported a local catalog cache certificate warning after successful migration. The staging script now copies the linked pgdelta CA when present. Both the original and refreshed workdirs reported an up-to-date remote database on dry run. Migration history, direct SQL and authenticated HTTP 200 confirmed rel_3.2.3, the exact bundle hash above, renderer 2.2.0 and no anonymous or authenticated execute grant on the contract function. Recheck with `node --env-file=.env --import tsx scripts/verify-active-reading-contract.mts` from the matching checkout. This reads and verifies the bundle without starting an authoring job.

The active library remains 228 R3 editions across 57 articles. The web reader supplies reviewed bilingual labels for these titles and section headings. No existing PDF, learner record or delivery was replaced.

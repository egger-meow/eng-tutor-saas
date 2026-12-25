# Textbook Knowledge Base (`data/textbooks/`)

This directory stores Git-versioned structured curriculum mappings for Taiwan junior high English textbooks (康軒、翰林、南一, volumes 1–6 = 18 volumes).

## Strict Real Data & Copyright Rules
1. **No fabricated content**: Never guess or backfill unit titles, vocabulary lists, or grammar placements. Unverified volumes and units must remain `verificationStatus: "unverified"` with empty `units: []`.
2. **Permitted sources**: Publisher public TOCs, school/county public curriculum plans, and authorized physical textbook TOC/index inspections.
3. **Copyright boundary**: Store only structured metadata and stable ID mappings (`vocabulary-2000.json` IDs, `grammar-appendix-6.json` IDs, canonical CAP skill IDs). Never store full textbook reading passages, workbook exercises, teacher answer keys, or scanned pages in Git.
4. **Validation**: Every change to these JSON files must pass `validatePublisherCatalog` in `packages/generator/src/textbook-kb/validator.ts`.

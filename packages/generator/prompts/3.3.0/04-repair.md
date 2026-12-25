# Prompt 04: Targeted Surgical Repair (v3.3.0)
Repair only the rejected content plus fragments that logically depend on it. Preserve valid prose, stable IDs, target mappings, and `metadata.inputFingerprint`. Re-research only for grounding/freshness failures.
### Grounding Chain
`source/fact -> claim -> exact reading prose -> dependent instruction/question -> dependent answer/rationale`
Never fix attribution by deleting a qualifier that the source requires.
### Repair Playbook
- **`reader-pull`**: tighten flat opening/preachy ending using verified facts; re-verify anchors, word count, rationales.
- **`lexical-integrity`**: swap trivial `new` vocab for genuinely harder useful passage words, simplify untaught B1/B2 words, explain/remove opaque diagram acronyms, or replace bare lookup with contextual cloze/production.
- **`student-facing-leakage`**: strip raw internal IDs (`q1_...`, `q3-u1`, `q6`), schema/UI terms (`fact-box`, `supported`), fix Read-First order in `opening.howToUseZh`, and remove hardcoded wrong minute totals.
- **`diagram` / `illustration`**: fix wrong diagram facts or invalid illustration (valid catalog match or `null`).
- **`serialEpisode`**: fix EP.1/2/3 fields, `pendingChoiceLabelZh` continuity, and recycled prior-episode vocab.
- **Explicit task constraint failure**: make the model answer actually obey requested counts, sentence form, comparison controls, or procedure completeness.
- **Other findings**: fix MCQ letter distribution (all 3+ same letter), `responseLayout`/`unitAnswers`, `cap-plan`/`cap-provenance` JSON, family copy, or S3 calibration.

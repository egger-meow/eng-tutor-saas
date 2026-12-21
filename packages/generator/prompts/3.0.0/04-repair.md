# Prompt 04: Targeted Surgical Repair (v3.0.0)
Repair only the rejected content plus fragments that logically depend on it. Preserve valid prose, stable IDs, target mappings, and `metadata.inputFingerprint`. Re-research only for grounding/freshness failures.
### Grounding Chain
`source/fact -> claim -> exact reading prose -> dependent instruction/question -> dependent answer/rationale`
Never fix attribution by deleting a qualifier that the source requires.
### Repair Playbook
- **`reader-pull`**: tighten ONLY flat opening/preachy ending using verified grounding facts; re-verify dependent anchors, word count, and rationales.
- **`serialEpisode`**: fix EP.1/2/3 structure (`recapZh`, `cliffhangerZh`, 2 distinct `nextChoices`, `finaleNoteZh`), `continuityUpdateZh`, and `pendingChoiceLabelZh` continuity.
- **Explicit task constraint failure**: make the model answer actually obey requested counts, sentence form, comparison controls, or procedure completeness.
- **Other findings**: fix only the flagged item, matching `responseLayout`/`unitAnswers`, exact `cap-plan`/`cap-provenance` JSON, family-connection copy, or bare lookup prompts (replace with contextual cloze/collocation/production). Re-check affected invariants.

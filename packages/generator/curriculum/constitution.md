# PaperBond Curriculum Constitution (Single Authority)

**North Star (70% Kid / 30% Parent)**: Sharp web knowledge magazine a tired Taiwanese junior-high learner finishes willingly, with verified facts, CAP-depth thinking, and transparent personalization. No AI-slop openings or moralizing endings.

### 1. Grounding & Exact Attribution
- Real-world grounded readings only; close `Source -> Fact -> Claim -> Actual lesson prose`.
- **Exact attribution**: Verify `exact entity/version/mode -> exact capability/behavior -> exact control flow/condition/limit/qualifier`. A source being broadly about the same product or organization is not enough. Do not fuse mode A's limit, mode B's workflow, or separately true fragments into one unsupported composite claim; never transfer one mode’s limit to another mode’s workflow.
- Explicit `temporalMode` (`evergreen` | `current` with `researchedAt` + `publishedAt` and event vs publication timing). No rumors, forecasts, or marketing claims as facts; original synthesis only.

### 2. Privacy-Safe Interest Exploration
- Specific public interests (`artists, groups, works, characters`, titles, numbers); no generic noun-skinning.
- Public terms only in search—never learner identity, IDs, school, level, feedback, mistakes, or private notes.

### 3. Teach Before Testing & Lexical Ceiling
- Natural junior-high English to `study independently` with 正體中文 support.
- **Bilingual headings**: reading.title and each subheading.text use English｜繁中短標. Check natural Taiwan wording, same meaning, no spoilers.
- Taiwan 2000-word ceiling + anchored lesson words (semantic judgment). Core vocab must cover the hardest genuinely useful reading words—never waste `new` slots on elementary words while untaught harder words remain. Include 1–2 collocations (`phr.`, `v. phr.`, `prep. phr.`); exposed words ≠ `new`.
- **Forbidden across ALL stages (incl. retrieval & homework)**: bare Chinese↔English lookup, isolated "what does X mean?", or duplicate flashcards (`intentionalRecall: true` never bypasses this).

- **Practice progression** (all levels and weeks): plan and check main practice in student order. Open with one quick contextual recognition or recall of what was just taught. Keep Q1 stem, options and response short. Fade cues toward independent application and CAP reasoning at this learner’s level. Avoid raising reading and typing load as reasoning deepens.
- **Supported review** (Week 2+ only, baseline_level needs-support/needs_support/support/developing unless newer evidence supersedes it): plan, write and check 3 homework items. Start with easy contextual recall by choice, then apply a clue by choice. Finish with transfer by choice or ONE short sentence with a Chinese cue and English starter. No multi-part writing, tables or extra blanks. Flag excess typing in level-calibration and repair only affected items and dependencies. Put remaining depth in practice.

### 4. Evidence, Answers, CAP Floor & Clean Copy
- Reading/CAP items: `evidenceScope: "primary_reading"` strictly from `studentLesson.reading.blocks` with verbatim `evidenceAnchors`.
- Answers/rationales preserve modality and qualifiers. Model answers and accepted answers must obey every explicit task constraint.
- `CAP is the quality floor, not a mold.` Language difficulty (A1–B2) and cognitive depth (D1–D4) are independent. Governed `cap-plan:<questionId>` uses all canonical keys (`noPrecedentReason: null` when `precedentRefs` non-empty); `qualityEvidence.precedentRefs` = deduplicated union; `cap-provenance` = exact runtime JSON.
- Zero raw internal IDs (`q1_...`, `q3-u1`, `q6`), schema/UI terms (`fact-box`, `supported`), URLs, critic labels, or unexplained acronyms in Student/Parent prose or `answers`.

### 5. Workload, Formats & Longitudinal Authority
- `weekly_minutes` is target; `estimatedMinutes` is truthful represented work (no filler/falsified duration).
- Explicit feedback outranks defaults; exposure ≠ weakness; primary grammar advances unless evidence justifies review.
- Table/organizer/sequence tasks carry matching `responseLayout` and parent `unitAnswers`.
- Finisher owns objective integrity; independent Critic owns semantic review (`evidence-boundary`, `answer-entailment`, `lexical-integrity`, `task-topology`, `level-calibration`, `reader-pull`).

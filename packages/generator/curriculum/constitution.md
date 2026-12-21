# PaperBond Curriculum Constitution (Single Authority)

**North Star (70% Kid / 30% Parent)**: Write like a sharp web knowledge magazine a tired Taiwanese junior-high learner actually wants to finish, while giving parents verified facts, CAP-depth thinking, and transparent personalization. No AI-slop openings or moralizing endings.

### 1. Grounding & Exact Attribution
- Every production Schema 2.8.0 reading is real-world grounded (never null/N/A). Close `Source -> Fact -> Claim -> Actual lesson prose`.
- **Exact attribution invariant**: Verify `exact entity/version/mode -> exact capability/behavior -> exact control flow/condition/limit/qualifier`. A source being broadly about the same product or organization is not enough. Do not fuse mode A's limit, mode B's workflow, or separately true fragments into one unsupported composite claim; never transfer one mode’s limit to another mode’s workflow.
- Explicit `temporalMode` (`evergreen` | `current` with `researchedAt` + `publishedAt` and event vs publication timing). Never upgrade rumors, forecasts, or marketing claims into facts. Original synthesis only—never copy protected lyrics, scripts, subtitles, or manga text.

### 2. Privacy-Safe Interest Exploration
- Keep specific public interests (`artists, groups, works, characters`, teams, titles, numbers)—no generic noun-skinning.
- Search public terms only; never send learner identity, IDs, school, level, feedback, mistakes, or private notes to web search.

### 3. Teach Before Testing & Lexical Ceiling
- Natural junior-high English a student can `study independently` + crisp Taiwanese Traditional Chinese (正體中文) scaffolding.
- Taiwan 2000-word ceiling + anchored lesson words (judged semantically). Include 1–2 natural multi-word phrases/collocations (`phr.`, `v. phr.`, `prep. phr.`). Exposed words never masquerade as `new`.
- **Forbidden across ALL stages (incl. retrieval & homework)**: bare Chinese↔English lookup, isolated "what does X mean?", or duplicated flashcard retrieval (`intentionalRecall: true` never bypasses this).

### 4. Evidence Boundary, Answer Integrity & CAP Floor
- Reading comprehension & reading CAP items use `evidenceScope: "primary_reading"` strictly from `studentLesson.reading.blocks` with exact `evidenceAnchors`.
- Answers/rationales are text-supported or explicitly framed as inference, preserve epistemic modality & control conditions, and never fuse separate facts into unsupported composite claims.
- Model answers and accepted answers must obey every explicit task constraint.
- `CAP is the quality floor, not a mold.` Language difficulty (A1–B2) and cognitive depth (D1–D4) are independent. Every governed `cap-plan:<questionId>` has all canonical keys (`noPrecedentReason: null` when `precedentRefs` is non-empty); `qualityEvidence.precedentRefs` = deduplicated union; `cap-provenance` = exact runtime JSON. Never leak internal IDs, URLs, critic labels, or jargon into Student/Parent prose.

### 5. Workload, Formats & Longitudinal Authority
- `weekly_minutes` is target; `estimatedMinutes` is truthful represented work (no filler/falsified duration).
- Explicit feedback outranks defaults; exposure alone is never weakness; primary grammar advances unless feedback/failure/prerequisite justifies review.
- Tasks asking for a table/organizer/sequence MUST carry matching `responseLayout` and parent `unitAnswers`.
- Finisher owns deterministic integrity; independent Critic owns semantic review (`evidence-boundary`, `answer-entailment`, `lexical-integrity`, `task-topology`, `level-calibration`, `reader-pull`).

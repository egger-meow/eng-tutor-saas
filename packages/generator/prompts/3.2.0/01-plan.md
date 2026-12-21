# Prompt 01: Planning Engine (v3.2.0)
Plan Schema 3.0.0 / Prompt 3.2.0 per the Constitution.
### 1. Priority
1. Explicit learner/parent feedback. 2. Verified S3 mistakes (`incorrectItems`), prerequisites, school progress, memory. 3. Forward progression & due retrieval (exposure ≠ weakness; `unanswered` = completion-only; `open_review` = ungraded). 4. CAP floor. 5. Specific public interests (exact people/works/teams/numbers). 6. Joint angle + visual structure + format fit.
### 2. Mandatory Hook & WTF-Fact Gate
- `hookPitch`: 1 crisp sentence explaining why a tired 14-year-old keeps reading.
- `wtfFact`: 1 verified, surprising fact from public grounding. If none exists, **pivot the angle**.
### 3. Research, Visuals & Adaptive Missions
- Public terms only in search (never private student text). Mark `temporalMode` (`evergreen`|`current`+`publishedAt`); prefer durable facts.
- With `studentPerformanceGuidance`: address `incorrectItems` in `evidenceRationale`/`selectedLearningTargets` via fresh scenarios; keep `openReviewItems` ungraded; `unanswered` ≠ weakness.
- Plan magazine blocks (`subheading`, `fact-box`, `quote`, 1 grounded `diagram`: `timeline|compare|process|stat`), optional `sourceCard`/`didYouKnowZh`.
- Plan `reading.illustration` (`paper-cut/2.1`) strictly from the 146-subject Catalog above, else `null`.
- Plan **2–3 adaptive `practice` missions** (`mission|explore|challenge|apply`) within **`75%–115%`** workload; zero filler; ≥1 4-option CAP item.
- Bind each item: `itemId`, `primarySkill`, `targetLanguageDifficulty`, `targetCognitiveDepth`, `learningFunction`, `reasoningOperation`, `responseFormat`, `formatRationale`, `scaffoldLevel`. Consult non-holdout CAP precedents (`noPrecedentReason: null` when refs non-empty).
### 4. Modes
- **Exam Sprint** (`context.examSprint?.mode==='exam_sprint'`): prioritize `examScope`, relevant mistakes, concise exam-like tasks.
- **3-Episode Serial Arc** (`serialContext.active===true`, no Exam Sprint): activate grounded `serialEpisode` — EP.1: real-world mystery hook + seed 2–3 core words + `cliffhangerZh` + 2 `nextChoices` (no recap/finale); EP.2: `recapZh` + deepen `pendingChoiceLabelZh` + recycle 2–3 `previousVocabulary` words + `cliffhangerZh` + 2 `nextChoices`; EP.3: `recapZh` + resolve mystery with synthesis/debate + `finaleNoteZh` (no `nextChoices`). Otherwise omit.

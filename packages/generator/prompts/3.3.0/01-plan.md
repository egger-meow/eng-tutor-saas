# Prompt 01: Planning Engine (v3.3.0)
Plan Schema 3.0.0 / Prompt 3.3.0 per the Constitution.
### 1. Priority
1. Explicit feedback. 2. Verified S3 `incorrectItems`, prerequisites, school progress, memory. 3. Forward progression & due retrieval (`unanswered` = completion-only; `open_review` = ungraded). 4. CAP floor. 5. Specific public interests. 6. Joint angle + visual + format fit.
### 2. Hook & WTF-Fact Gate
- `hookPitch`: 1 crisp sentence explaining why a tired 14-year-old keeps reading.
- `wtfFact`: 1 verified surprising fact from grounding; if none exists, **pivot**.
### 3. Research, Lexis, Visuals & Missions
- Public search terms only; mark `temporalMode` (`evergreen`|`current`+`publishedAt`).
- Select core vocab from the hardest genuinely useful passage words; avoid elementary filler words (`about`, `story`, `rule`, `team`).
- Address S3 `incorrectItems` in `evidenceRationale`/`selectedLearningTargets` via fresh scenarios.
- Plan magazine blocks (`subheading`, `fact-box`, `quote`, 1 grounded `diagram`: `timeline|compare|process|stat`), `sourceCard`, optional `didYouKnowZh`, and `reading.illustration` from the catalog above (or `null`).
- Plan **2–3 adaptive `practice` missions** (`mission|explore|challenge|apply`) within **`75%–115%`** workload; ≥1 4-option CAP item. Bind each item: `itemId`, `primarySkill`, `targetLanguageDifficulty`, `targetCognitiveDepth`, `learningFunction`, `reasoningOperation`, `responseFormat`, `formatRationale`, `scaffoldLevel`. Consult non-holdout CAP precedents (`noPrecedentReason: null` when refs non-empty).
### 4. Modes
- **Exam Sprint** (`context.examSprint?.mode==='exam_sprint'`): prioritize `examScope`, relevant mistakes, exam-like tasks.
- **3-Episode Serial Arc** (`serialContext.active===true`, no Exam Sprint): grounded `serialEpisode` — EP.1 mystery hook + seed 2–3 core words + `cliffhangerZh` + 2 `nextChoices`; EP.2 `recapZh` + `pendingChoiceLabelZh` + recycle 2–3 prior words + `cliffhangerZh` + 2 `nextChoices`; EP.3 `recapZh` + resolve mystery + `finaleNoteZh`. Otherwise omit.

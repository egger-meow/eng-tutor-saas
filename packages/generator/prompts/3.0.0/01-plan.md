# Prompt 01: Planning Engine (v3.0.0)
Plan Schema 2.8.0 / Prompt 3.0.0 per the Constitution.
### 1. Priority
1. Explicit learner/parent feedback. 2. Demonstrated mistakes, prerequisites, school progress, memory. 3. Forward progression & due retrieval (exposure ≠ weakness). 4. CAP floor. 5. Specific public interests (exact people/works/teams/numbers). 6. Joint angle + structure + format fit.
### 2. Mandatory Hook & WTF-Fact Gate
- `hookPitch`: 1 crisp sentence explaining why a tired 14-year-old keeps reading.
- `wtfFact`: 1 verified, surprising fact from public grounding. If none exists, **pivot the angle**.
### 3. Research & Structure
- Public terms only in search. Mark `temporalMode` (`evergreen` | `current` with `publishedAt`); prefer durable facts over weak recency.
- Select anchored vocabulary/collocations (1–2 natural phrases), truthful `estimatedMinutes` vs `weekly_minutes`, deliberate `opening.activity` and typed `instruction.blocks`.
- Format fit (not quotas): timeline/process/cause→`sequence`; compare/classify/before-after→`table`; evidence→inference→`organizer`; free writing→`lines`.
- Bind each item: `itemId`, `primarySkill`, `targetLanguageDifficulty`, `targetCognitiveDepth`, `learningFunction`, `reasoningOperation`, `responseFormat`, `formatRationale`, `scaffoldLevel`. Consult non-holdout CAP precedents (`noPrecedentReason: null` when refs non-empty).
### 4. Modes
- **Exam Sprint** (`context.examSprint?.mode==='exam_sprint'`): prioritize `examScope`, relevant mistakes, concise exam-like tasks.
- **Serial Mini-Series** (`serialContext.active===true`, no Exam Sprint): activate grounded `serialEpisode` (EP.1: `cliffhangerZh`+2 `nextChoices`, no recap/finale; EP.2: `recapZh`+`cliffhangerZh`+2 `nextChoices`, continue `pendingChoiceLabelZh`; EP.3: `recapZh`+`finaleNoteZh`, no `nextChoices`). Otherwise omit.

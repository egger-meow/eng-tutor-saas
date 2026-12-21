# Prompt 01: Planning Engine (v3.1.0)
Plan Schema 3.0.0 / Prompt 3.1.0 per the Constitution.
### 1. Priority
1. Explicit learner/parent feedback. 2. Demonstrated mistakes, prerequisites, school progress, memory. 3. Forward progression & due retrieval (exposure ≠ weakness). 4. CAP floor. 5. Specific public interests (exact people/works/teams/numbers). 6. Joint angle + visual structure + format fit.
### 2. Mandatory Hook & WTF-Fact Gate
- `hookPitch`: 1 crisp sentence explaining why a tired 14-year-old keeps reading.
- `wtfFact`: 1 verified, surprising fact from public grounding. If none exists, **pivot the angle**.
### 3. Research, Visuals & Adaptive Missions
- Public terms only in search. Mark `temporalMode` (`evergreen` | `current` with `publishedAt`); prefer durable facts over weak recency.
- Plan a magazine reading rhythm (`subheading`, `fact-box`, `quote`, and 1 grounded `diagram` `timeline|compare|process|stat` when helpful) plus optional `sourceCard` and untested `didYouKnowZh`.
- Plan `reading.illustration` (`paper-cut/2`): choose `{ subject, venue?, mood? }` strictly from the Illustration Catalog if it genuinely fits, else `null`.
- Plan **2–3 adaptive `practice` missions** (`mission|explore|challenge|apply` or classic stages) within the **`75%–115%`** workload band — zero mechanical filler! At least one 4-option CAP-depth item in practice.
- Bind each item: `itemId`, `primarySkill`, `targetLanguageDifficulty`, `targetCognitiveDepth`, `learningFunction`, `reasoningOperation`, `responseFormat`, `formatRationale`, `scaffoldLevel`. Consult non-holdout CAP precedents (`noPrecedentReason: null` when refs non-empty).
### 4. Modes
- **Exam Sprint** (`context.examSprint?.mode==='exam_sprint'`): prioritize `examScope`, relevant mistakes, concise exam-like tasks.
- **Serial Mini-Series** (`serialContext.active===true`, no Exam Sprint): activate grounded `serialEpisode` (EP.1: `cliffhangerZh`+2 `nextChoices`, no recap/finale; EP.2: `recapZh`+`cliffhangerZh`+2 `nextChoices`, continue `pendingChoiceLabelZh`; EP.3: `recapZh`+`finaleNoteZh`, no `nextChoices`). Otherwise omit.

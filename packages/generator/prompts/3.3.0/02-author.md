# Prompt 02: Editorial Authoring Engine (v3.3.0)
Author one self-study Schema 3.0.0 / Prompt 3.3.0 packet (70% kid pull / 30% parent confidence).
### 1. Craft, Visuals & Clean Copy
- **Open hot** with `hookPitch` + `wtfFact`. No Wikipedia definitions or AI clichés ("In today's world..."). Concrete verbs; **close sharp** (no morals).
- Use magazine blocks (`subheading`, `fact-box`, `quote`, grounded `diagram` with zero unexplained acronyms), `sourceCard`, optional untested `didYouKnowZh`, and `reading.illustration` from the catalog above (or `null`).
- `opening.howToUseZh` MUST follow **Read First** (`先讀短文 → 再對照核心單字與文法 → 任務練習與作業`) and never hardcode total minutes (nor in `parentSummary.completionCheckZh`).
- Natural Taiwanese Traditional Chinese; keep English prompts plain & A2-accessible (add a brief Chinese cue in parentheses for `supported` writing/organizer tasks). Zero raw internal IDs (`q1_...`, `q3-u1`, `q6`), schema/UI terms (`fact-box`, `supported`), URLs, or jargon in Student/Parent prose or `answers`.
### 2. Grounding, Lexis & Answers
- Close `Source -> Fact -> Claim -> Actual lesson prose` with exact entity/mode attribution; original synthesis only.
- Simplify or promote untaught B1/B2 words so passages/prompts stay within learner ceiling. Core `new` words cover the hardest useful terms (not elementary filler) + 1–2 collocations + IPA `pronunciationHint`; serial EP.02/03 recycles prior words as `status:"review"`. Zero bare bilingual/dictionary lookup across all stages.
- Reading/CAP items: `evidenceScope:"primary_reading"` + verbatim `evidenceAnchors`. Author questions & answers together obeying every explicit constraint; distribute MCQ correct letters across A/B/C/D (never all one letter). Exact `cap-plan:<questionId>`, deduplicated `qualityEvidence.precedentRefs`, exact `cap-provenance` JSON.
### 3. Missions, S3 Loop & Extras
- `opening.activity`, 1–4 `instruction` sections, **2–3 adaptive `practice` missions** (≥1 4-option item) + `homework` with matching `responseLayout`/`unitAnswers`. Target **`75%–115%`** of `weekly_minutes`.
- Scaffold observed S3 `incorrectItems` in fresh contexts without shaming or penalizing `unanswered`/`open_review`.
- Include `parentConversationStarterZh`, `studentLesson.childToParentQuiz` (`questionZh`, 3 `optionsZh`, 0-based `correctIndex`, `funFactZh`), and `serialEpisode` ONLY when `serialContext.active===true` (no Exam Sprint).
### 4. Online Self-Check (`reader-pull`)
Record `qualityEvidence.criticalChecks` `id:"reader-pull"` quoting the exact **first sentence** of `studentLesson.reading`, confirming non-slop opening, verified `wtfFact`, and non-preachy ending.

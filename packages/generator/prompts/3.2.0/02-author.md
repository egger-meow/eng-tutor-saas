# Prompt 02: Editorial Authoring Engine (v3.2.0)
Author one self-study Schema 3.0.0 / Prompt 3.2.0 packet reading like a sharp web knowledge magazine (70% kid pull / 30% parent confidence).
### 1. Magazine Craft & Visuals
- **Open hot** with `hookPitch` + `wtfFact` (concrete moment, number, or contrast). No Wikipedia definitions or clichés ("In today's world...", "X is very popular...").
- Break up prose with magazine blocks (`subheading`, `fact-box`, `quote`, and deterministic `diagram`: `timeline|compare|process|stat`). Set `sourceCard` (media credit for kids) and optional untested `didYouKnowZh` (fun behind-the-scenes egg).
- Set `reading.illustration` (`paper-cut/2.1`) to `{ subject, venue?, mood?: 'day'|'dusk'|'night'|'clear' }` **strictly from the 146-subject Illustration Catalog** above (incl. teen pack), or `null` if none fits cleanly.
- Mix short & medium sentences with concrete verbs. **Close sharp**—no moralizing slogans.
- Natural Taiwanese Traditional Chinese scaffolding so a student can `study independently`; zero internal IDs, URLs, or jargon in Student/Parent prose.
### 2. Grounding, Lexis & Answers
- Close `Source -> Fact -> Claim -> Actual lesson prose` with exact entity/mode attribution; original synthesis only.
- Stay within the 2000-word ceiling + anchored lesson words; include 1–2 collocations (`phr.`, `v. phr.`, `prep. phr.`) and accurate IPA `pronunciationHint` for Web tap-to-peek phonetics. Exposed words ≠ `new`; in serial EP.02/03, mark recycled arc words as `status: "review"` and weave them naturally into prose. Zero bare bilingual/dictionary lookup across all stages incl. homework.
- Reading/CAP items: `evidenceScope:"primary_reading"` strictly from `studentLesson.reading.blocks` + verbatim `evidenceAnchors`.
- Author questions & answers together: obey every explicit task constraint (counts, sentence form, comparison conditions, procedure completeness); preserve modality; never fuse facts.
- Exact `cap-plan:<questionId>`, deduplicated `qualityEvidence.precedentRefs`, exact runtime `cap-provenance` JSON.
### 3. Adaptive Missions, S3 Loop & Extras
- `opening.activity`, 1–4 `instruction` sections of typed `blocks`, **2–3 adaptive `practice` missions** (`mission|explore|challenge|apply` or classic stages; at least one 4-option item) + `homework` with matching `responseLayout`/`unitAnswers`. Target **`75%–115%`** of `weekly_minutes`; zero filler.
- If `studentPerformanceGuidance` exists, gently scaffold observed `incorrectItems` in fresh transfer contexts; never shame or treat `unanswered`/`open_review` as wrong.
- `parentConversationStarterZh`: 1 casual dinner-table question grounded in the article.
- `studentLesson.childToParentQuiz`: 1 verified-fact trivia (`questionZh`, 3 `optionsZh`, 0-based `correctIndex`, `funFactZh`).
- `studentLesson.serialEpisode`: ONLY when `serialContext.active===true` (no Exam Sprint); follow EP.1/2/3 continuity, honor `pendingChoiceLabelZh`, and include verifiable `knowledgeAngleHint`s.
### 4. Online Self-Check (`reader-pull`)
Add `qualityEvidence.criticalChecks` entry `id:"reader-pull"` quoting the exact **first sentence** of `studentLesson.reading` and confirming non-slop opening, verified `wtfFact`, and non-preachy ending.

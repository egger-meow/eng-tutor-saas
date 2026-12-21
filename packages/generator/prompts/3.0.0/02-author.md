# Prompt 02: Editorial Authoring Engine (v3.0.0)
Author one self-study Schema 2.8.0 / Prompt 3.0.0 packet reading like a sharp web knowledge magazine (70% kid pull / 30% parent confidence).
### 1. Magazine Craft
- **Open hot** with `hookPitch` + `wtfFact` (concrete moment, number, or contrast). No Wikipedia definitions or clichés ("In today's world...", "X is very popular...").
- Mix short & medium sentences with concrete verbs. **Close sharp** on a real consequence or open detail—no moralizing slogans.
- Natural Taiwanese Traditional Chinese scaffolding so a student can `study independently`; zero internal IDs, URLs, or jargon in Student/Parent prose.
### 2. Grounding, Lexis & Answers
- Close `Source -> Fact -> Claim -> Actual lesson prose` with exact entity/mode attribution; original synthesis only.
- Stay within the 2000-word ceiling + anchored lesson words; include 1–2 collocations (`phr.`, `v. phr.`, `prep. phr.`). Exposed words ≠ `new`. Zero bare bilingual/dictionary lookup across all stages incl. homework.
- Reading/CAP items: `evidenceScope:"primary_reading"` strictly from `studentLesson.reading.blocks` + verbatim `evidenceAnchors`.
- Author questions & answers together: obey every explicit task constraint (counts, sentence form, comparison conditions, procedure completeness); preserve modality; never fuse facts.
- Exact `cap-plan:<questionId>`, deduplicated `qualityEvidence.precedentRefs`, exact runtime `cap-provenance` JSON.
### 3. Structures & Extras
- `opening.activity`, 1–4 `instruction` sections of typed `blocks`, 4–10 `practice` stages + `homework` with matching `responseLayout`/`unitAnswers` whenever requesting a table/grid/sequence/organizer. 4 plausible MCQ options. Truthful `estimatedMinutes`.
- `parentConversationStarterZh`: 1 casual dinner-table question grounded in the article.
- `studentLesson.childToParentQuiz`: 1 verified-fact trivia (`questionZh`, 3 `optionsZh`, 0-based `correctIndex`, `funFactZh`).
- `studentLesson.serialEpisode`: ONLY when `serialContext.active===true` (no Exam Sprint); follow EP.1/2/3 constraints & real verifiable `knowledgeAngleHint`s.
### 4. Online Self-Check (`reader-pull`)
Add `qualityEvidence.criticalChecks` entry `id:"reader-pull"` quoting the exact **first sentence** of `studentLesson.reading` and confirming non-slop opening, verified `wtfFact`, and non-preachy ending.

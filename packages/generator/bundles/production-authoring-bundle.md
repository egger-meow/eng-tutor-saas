---
bundleVersion: "3.2.0-prod"
schemaVersion: "3.0.0"
promptVersion: "3.2.0"
engineVersion: "2.2.0"
generatedAt: "2026-12-22T00:00:00.000Z"
sourceHashes:
  "packages/generator/curriculum/constitution.md": "ed5a1d84055bbe90838c7e15d24c34b55d56674b24a1c125f5d73f4a77599a42"
  "packages/generator/src/compact-schema-contract.ts": "04e891734990d2d13c513edaf09f0a5691188ffff5bc134a451385bc8d8468db"
  "packages/generator/src/compact-routing-index.ts": "6e1348e3b42948f8ad30334e64699612b1ff6b1b620828feece168fab6aa1d6d"
  "packages/generator/prompts/3.2.0/01-plan.md": "e43ed4d066f4e58ab975d76c10117bc3378339efe10382b369319240278c2cf3"
  "packages/generator/prompts/3.2.0/02-author.md": "51eee63258a0f01635545a10a85c117bf0bd72ad9cceebe2aec15e1d9d97b19b"
  "packages/generator/prompts/3.2.0/03-critic.md": "46d1f7037c2dccb3f58cfbf004adb3128701b58e23df98eff3b1f03913875e7c"
  "packages/generator/prompts/3.2.0/04-repair.md": "3784f8b3e4c57e448c491469d8b01d5a9d387b4c3318fd4b5636547cedbf6026"
  "packages/generator/quality-profiles/default.md": "d016ce8f8567e02c2be4f60bf064f9c37a0847f2e4f56a9265676046d7d710e4"
  "packages/generator/quality-profiles/gpt-editorial.md": "7e5098160cbb7fc08bd8035c9df2d783c65f82ee1c65b1456a8f9ec35876f206"
  "packages/generator/quality-profiles/gemini-3.7-flash.md": "0f4a4b84dfed27b42df6a3afc9d0840029eff1ec1941664f8c229192b2d2a193"
  "packages/generator/curriculum/cap-precedent-contract.md": "6c3ad9aa3ac36ee59015bde9c7367fa547ed95955928098606685c71754faf4d"
  "packages/generator/src/cap-assessment-plan-contract.ts": "5ed552ce3254b6b3eefe4c0b66861ba125b0ef76d372d7e4f10073676c30bcec"
  "packages/generator/curriculum/cap-precedent-cards.json": "23d051d7811591d5604fcd82309c639a078c3dc61c2b4e79646bf443df85452e"
  "packages/generator/curriculum/cap-precedent-routing-index.json": "eca426ee315000a72d977d297384e29855c087f7950f9537f6af5e4dbd5a3773"
---

# 紙屬英文 Production Authoring Bundle

> Deterministically compiled contract. Recompile with `pnpm compile:bundle`.

## 1. Curriculum Constitution
# PaperBond Curriculum Constitution (Single Authority)

**North Star (70% Kid / 30% Parent)**: Write like a sharp web knowledge magazine a tired Taiwanese junior-high learner actually wants to finish, while giving parents verified facts, CAP-depth thinking, and transparent personalization. No AI-slop openings or moralizing endings.

### 1. Grounding & Exact Attribution
- Every production reading is real-world grounded (never null/N/A). Close `Source -> Fact -> Claim -> Actual lesson prose`.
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

## 2A. CAP Precedent-First Contract
# CAP Precedent-First Assessment Contract

## Invariant

Consult authoritative non-holdout knowledge first. **CAP is the floor, not the mold.**

## Retrieval and plan

Route by skill or structural relevance. Read only selected same-SHA shards; never raw sources or holdouts. Quality outranks diversity.

Every governed `cap-plan:<questionId>` matches the machine contract below. Aliases are invalid.

Modes may change structure. Package refs equal item refs. Relevant CAP requires `precedentRefs`. Only when no relevant authoritative precedent exists may refs be empty, and then a specific `noPrecedentReason` is required. Recall is only vocabulary/grammar outside CAP transfer. A1/A2 may retain D2/D3 reasoning.

## Quality, critic, and provenance

Finisher fails closed on objective machine-provable integrity: unavailable authority, provenance/hash mismatch, unknown/holdout refs, missing consultation, invalid recall, inconsistent refs, or bare bilingual/dictionary lookup—not repeated refs or structural novelty. Semantic review belongs to the Critic: copying, ambiguous/unsupported answers, decorative comprehension, depth collapse, and weak four-option distractors.

Critic rejects mechanically repetitive work but permits pedagogically justified practice. `cap-provenance` records versions.

### Canonical CAP Assessment Plan Contract
```json
{"contractVersion":"1.1.0","additionalProperties":false,"required":["learningObjective","primarySkill","secondarySkills","genre","targetLanguageDifficulty","targetCognitiveDepth","evidenceMode","evidenceSpan","evidenceScope","evidenceAnchors","reasoningOperations","distractorStrategies","precedentRefs","precedentMode","intentionalRecall","noPrecedentReason"],"forbiddenAliases":["objective","languageDifficulty","cognitiveDepth","isRecall"],"modes":{"anchor":["borrowedDesignPrinciples"],"blend":["synthesizedDesignPrinciples"],"calibration":["benchmarkQualities","noveltyRationale"]},"serializedExamples":{"anchor":{"learningObjective":"Infer a result by combining two clues.","primarySkill":"local_inference","secondarySkills":["information_integration"],"genre":"article_informational","targetLanguageDifficulty":"A2_basic","targetCognitiveDepth":"D2_single_step_inference","evidenceMode":"text_only","evidenceSpan":"cross_sentence_local","evidenceScope":"primary_reading","evidenceAnchors":[{"location":"studentLesson.reading.blocks.0.text","anchorText":"Mia saw wet streets.","isExplicit":true}],"reasoningOperations":["connect two clues"],"distractorStrategies":["partial_truth"],"precedentRefs":["cap-0123456789ab"],"precedentMode":"anchor","intentionalRecall":false,"noPrecedentReason":null,"borrowedDesignPrinciples":["make both clues necessary"]},"blend":{"learningObjective":"Compare evidence before choosing a claim.","primarySkill":"information_integration","secondarySkills":["local_inference"],"genre":"multi_document_comparison","targetLanguageDifficulty":"A2_basic","targetCognitiveDepth":"D3_multi_step_synthesis","evidenceMode":"multi_document","evidenceSpan":"multi_paragraph_global","evidenceScope":"primary_reading","evidenceAnchors":[{"location":"studentLesson.reading.blocks.0.text","anchorText":"The first report showed high numbers.","isExplicit":true},{"location":"studentLesson.reading.blocks.1.text","anchorText":"The second report showed lower numbers.","isExplicit":true}],"reasoningOperations":["compare claims across sources"],"distractorStrategies":["unsupported_world_knowledge"],"precedentRefs":["cap-0123456789ab"],"precedentMode":"blend","intentionalRecall":false,"noPrecedentReason":null,"synthesizedDesignPrinciples":["combine comparison with causal elimination"]},"calibration":{"learningObjective":"Evaluate which explanation best fits all evidence.","primarySkill":"purpose_speaker_intent","secondarySkills":["information_integration"],"genre":"dialogue","targetLanguageDifficulty":"A2_basic","targetCognitiveDepth":"D3_multi_step_synthesis","evidenceMode":"text_only","evidenceSpan":"multi_paragraph_global","evidenceScope":"primary_reading","evidenceAnchors":[{"location":"studentLesson.reading.blocks.0.text","anchorText":"Jay said the battery was hot.","isExplicit":true}],"reasoningOperations":["test each explanation against all evidence"],"distractorStrategies":["partial_truth"],"precedentRefs":["cap-0123456789ab"],"precedentMode":"calibration","intentionalRecall":false,"noPrecedentReason":null,"benchmarkQualities":["requires evidence integration"],"noveltyRationale":"Uses a new evidence arrangement while preserving the reasoning floor."}}}
```

## 2B. Retrieved Authoritative CAP Precedent Cards (Selective)
Anchor, blend, or calibrate against these retrieved cards without structural imitation.
```json
[]
```

## 3. Model Quality Profile Resolution & Provenance

Preserve exact runtime `actualModel`. Match family/filename pattern (lowercase, strip `models/`); else `default` `(fallback)`. Record one passing `qualityEvidence.criticalChecks` entry `id: "model-quality-profile"` with evidence: `actualModel=<model> | resolvedQualityProfile=<profile> | qualityProfileVersion=<version> | engineVersion=<engineVersion>`.

### Profile: default
> profileVersion: 2.1.0 | patterns: default, fallback, *

# Default Quality Profile

Applied when no family-specific profile matches. Relies on the Constitution and global validators.

## Active Quality Rules

### Profile: gpt-editorial
> profileVersion: 2.1.0 | patterns: gpt-, chatgpt, o3, o4

# GPT Editorial Quality Profile

## Active Quality Rules

### 1. Hook-First Opening
- **Target Area:** `english-naturalness`
- **Rule ID:** `gpt-hook-01`
- **Description:** Ban Wikipedia/essay openings ("In today's world...", "X is very popular...", "Have you ever wondered..."). Open in a concrete moment, verified number, or contrast.
- **Check Points:**
  - BAD: "Basketball is a very popular sport." / GOOD: "Before tip-off, Steph Curry only counts swishes—rim bounces score zero."

### 2. Non-Preachy Ending
- **Target Area:** `english-naturalness`
- **Rule ID:** `gpt-ending-02`
- **Description:** Ban moralizing closings ("This teaches us that..."). End on a real consequence, surprising detail, or open curiosity hook.
- **Check Points:**
  - BAD: "Practice helps us succeed." / GOOD: "When defenders step out to the logo, the lane opens wide."

### 3. Magazine Pacing
- **Target Area:** `english-naturalness`
- **Rule ID:** `gpt-voice-03`
- **Description:** Mix short + medium sentences with concrete verbs; cut filler transitions ("Moreover", "In conclusion").

### 4. Taiwanese Traditional Chinese
- **Target Area:** `chinese-naturalness`
- **Rule ID:** `gpt-zh-04`
- **Description:** Use natural Taiwanese Traditional Chinese (正體中文); no translationese or Mainland terms (`初中` -> `國中`).

### 5. Exact Attribution & Causality
- **Target Area:** `explanation-causality`
- **Rule ID:** `gpt-grounding-05`
- **Description:** Keep exact entity/mode attribution, control conditions, and causal answer explanations without fusing separate facts.

### 6. S3 Feedback & Serial Continuity
- **Target Area:** `level-calibration`
- **Rule ID:** `gpt-loop-06`
- **Description:** Address verified `incorrect` items gently with fresh scenarios (never penalize `unanswered`/`open_review`), and make EP.02/03 serial packets organically recycle prior-arc vocabulary instead of rebooting cold.

### Profile: gemini-3.7-flash
> profileVersion: 2.1.0 | patterns: gemini-, gemini-3.7-flash, gemini-3-7-flash, models/gemini-3.7-flash, models/gemini-3-7-flash, gemini-2.5-flash, models/gemini-2.5-flash

# Gemini Family Quality Profile

## Active Quality Rules

### 1. English Naturalness
- **Target Area:** `english-naturalness`
- **Rule ID:** `gemini-nat-01`
- **Description:** Fix unnatural collocations, translated-Chinese phrasing, and robotic dialogue; prefer natural junior-high English.

### 2. Agreement & Collocations
- **Target Area:** `grammar-collocations`
- **Rule ID:** `gemini-gram-02`
- **Description:** Verify 3rd-person `-s`, tense consistency, articles, possessives, and prepositions (`interested in`, `good at`, `listen to`).

### 3. Taiwanese Chinese Naturalness
- **Target Area:** `chinese-naturalness`
- **Rule ID:** `gemini-zh-03`
- **Description:** Fluent Taiwanese Traditional Chinese (正體中文); remove translationese and Mainland terms (`初中` -> `國中`).

### 4. Causal Explanations
- **Target Area:** `explanation-causality`
- **Rule ID:** `gemini-exp-04`
- **Description:** Cite passage evidence/rules and eliminate key MCQ distractors with clear causality for solo study.

### 5. Textual Entailment
- **Target Area:** `answer-entailment`
- **Rule ID:** `gemini-entail-05`
- **Description:** Every MC key and rationale must be entailed by the source; never fuse separate facts into unsupported composites.

### 6. Reading Evidence Boundary
- **Target Area:** `evidence-boundary`
- **Rule ID:** `gemini-evid-06`
- **Description:** Reading/CAP items draw evidence strictly from `studentLesson.reading.blocks` with verbatim anchors.

### 7. Epistemic Modality
- **Target Area:** `answer-entailment`
- **Rule ID:** `gemini-modality-07`
- **Description:** Preserve qualifiers; never turn hypotheticals into asserted facts.

### 8. Task Topology
- **Target Area:** `task-topology`
- **Rule ID:** `gemini-topology-08`
- **Description:** Mix retrieval, condition-result, causal deduction, and lexical transfer; avoid template collapse.

## 4. Curriculum Package Schema
```typescript
// Schema 3.0.0 — strict objects (NO unknown keys). Text=trimmed non-empty string. StableId=/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/. ISO=ISO-8601 datetime.
type Evidence={source:'profile'|'school'|'learning-state'|'vocabulary'|'grammar'|'weekly-history'|'feedback'|'curriculum';detail:Text};
type ReadingGenre='article'|'narrative'|'dialogue'|'notice'|'schedule'|'instructions'|'mini-report';
type ConceptDiagram={type:'diagram';kind:'timeline';titleZh:Text;items:{label:Text;detail:Text}[2..6]}|{type:'diagram';kind:'compare';titleZh:Text;leftTitle:Text;rightTitle:Text;rows:{aspect:Text;left:Text;right:Text}[1..6]}|{type:'diagram';kind:'process';titleZh:Text;steps:{step:Text;detail?:Text}[2..6]}|{type:'diagram';kind:'stat';titleZh:Text;stats:{label:Text;value:Text;barPercent?:number(0..100)}[1..6]};
type ReadingBlock={type:'paragraph';text:Text}|{type:'dialogue';speaker:Text;text:Text}|{type:'notice';heading?:Text;text:Text}|{type:'schedule-row';timeOrStep:Text;event:Text;detail?:Text}|{type:'subheading';text:Text}|{type:'fact-box';title:Text;items:Text[1..5]}|{type:'quote';speaker:Text;text:Text;role?:Text}|ConceptDiagram;
type ReadingSourceCard={title:Text;publisher:Text;dateLabel?:Text};
type IllustrationChoice={subject:StableId;venue?:StableId;mood?:'day'|'dusk'|'night'|'clear'}|null; // subject & venue MUST exist in Illustration Catalog
type OpeningActivity={type:'question';titleZh:Text;prompt:Text;writingLines:int(1..6)}|{type:'observation';titleZh:Text;examples:Text[2..4];noticeZh:Text}|{type:'reading-purpose';titleZh:Text;purposeZh:Text}|{type:'direct-reading'};
type InstructionBlock={type:'prose';titleZh?:Text;textZh:Text}|{type:'bullets';titleZh?:Text;itemsZh:Text[1..8]}|{type:'comparison';titleZh?:Text;headers:Text[2..4];rows:Text[2..4][1..8];takeawayZh?:Text}|{type:'steps';titleZh?:Text;itemsZh:Text[1..8]}|{type:'worked-example';titleZh?:Text;example:Text;walkthroughZh:Text}|{type:'error-analysis';titleZh?:Text;wrong:Text;corrected:Text;whyZh:Text}; // comparison row.length===headers.length
type GridCell={text?:Text;responseUnitId?:StableId;placeholder?:Text};
type LayoutRow={label?:Text;values?:Text[];cells?:GridCell[]}; // not both values&cells; label?+cols===headers.length
type SeqItem={stepNumber?:int|Text;label?:Text;content?:Text;placeholder?:Text;responseUnitId?:StableId;relationToNext?:Text};
type ResponseLayout={type:'lines';lineCount?:int(1..10)}|{type:'table'|'organizer';headers:Text[2..6];rows:LayoutRow[1..8]}|{type:'sequence';layoutDirection?:'vertical'|'horizontal';items:SeqItem[2..8]};
type Question={id:StableId;targetIds:StableId[1..4];itemType:'vocabulary'|'grammar'|'main-idea'|'detail'|'sequence'|'inference'|'context-clue'|'author-purpose'|'cloze'|'translation'|'sentence-production'|'short-response';prompt:Text;options?:Text[4];writingLines:int(0..10);difficulty:'supported'|'on-level'|'stretch';responseLayout?:ResponseLayout};
type AdaptiveExtension={id:StableId;placement:'after-reading'|'after-practice';purpose:'strategy'|'reasoning'|'pronunciation'|'real-world-application'|'creative-depth';titleZh:Text;contentZh:Text;taskZh?:Text|null;taskWritingLines?:int(0..6)};
type UnitAnswer={unitId:StableId;answer:Text;acceptedAnswers?:Text[];explanationZh?:Text};
type ChildToParentQuiz={questionZh:Text;optionsZh:Text[2..4];correctIndex:int(0..optionsZh.length-1);funFactZh:Text};
type SerialEpisodeChoice={id:StableId;labelZh:Text;teaserZh:Text;knowledgeAngleHint:Text};
type SerialEpisode={arcId:StableId;arcTitleZh:Text;episodeNumber:1|2|3;totalEpisodes:3;recapZh?:Text;cliffhangerZh?:Text;nextChoices?:SerialEpisodeChoice[2];finaleNoteZh?:Text;continuityUpdateZh:Text};
type Grounding={topic:Text;knowledgeType:'event'|'person'|'place'|'process'|'concept'|'comparison'|'other';temporalMode:'evergreen'|'current';researchedAt:ISO;sources:{id:StableId;url:URL;title:Text;publisher:Text;publishedAt?:ISO;accessedAt:ISO}[1..];facts:{id:StableId;text:Text;sourceIds:StableId[1..];classification:'fact'|'inference'}[1..];claims:{id:StableId;factIds:StableId[1..];location:Text;text:Text}[1..]};
type CurriculumPackage={
 metadata:{schemaVersion:'3.0.0';jobId:StableId;childId:StableId;weekNumber:int(>0);grade:int(7..9);gradeStage:'incoming_grade_7'|'grade_7'|'grade_8'|'grade_9';title:Text;generatedAt:ISO;curriculumVersion:Text;promptVersion:Text;rubricVersion:Text;rendererVersion:Text;model:Text;inputFingerprint:StableId;engineVersion?:Text;workerVersion?:Text;releaseId?:Text};
 learnerSnapshot:{schoolProgress:Text|null;specificInterests:Text[0..20];changedInterests:Text[0..10];avoid:Text[0..10];recentDifficulty:'too-easy'|'appropriate'|'too-hard'|'unknown';feedbackSummary:Text;recurringMistakes:Text[0..20];reviewDue:Text[0..30]};
 learningPlan:{estimatedMinutes:int(30..240);difficultyBand:Text;targets:{id:StableId;domain:'vocabulary'|'grammar'|'reading'|'writing'|'communication'|'review';description:Text;evidence:Evidence[1..];successCriteria:Text}[3..10];prerequisites:Text[0..12];reviewStrategy:Text[1..12];personalizationStrategy:Text;exclusions:Text[0..12]};
 grounding:Grounding;
 studentLesson:{
  opening:{goalsZh:Text[2..6];howToUseZh:Text;activity:OpeningActivity};
  vocabulary:{id:StableId;word:Text;partOfSpeech:Text;meaningZh:Text;pronunciationHint:Text|null;exampleEn:Text;exampleZh:Text;status:'new'|'review'|'repeated-miss'|'extension'}[1..30];
  reading:{title:Text;contextZh:Text;genre:ReadingGenre;blocks:ReadingBlock[1..24];wordCount:int(120..900);readingTipsZh:Text[1..6];sourceNote?:Text|null;sourceCard?:ReadingSourceCard|null;didYouKnowZh?:Text|null;illustration?:IllustrationChoice};
  adaptiveExtension?:AdaptiveExtension|null;
  instruction:{id:StableId;titleZh:Text;blocks:InstructionBlock[1..12]}[1..4];
  practice:{id:StableId;stage:'mission'|'explore'|'challenge'|'apply'|'guided'|'independent'|'cap-transfer'|'production'|'retrieval';missionTagZh?:Text;titleZh:Text;instructionsZh:Text;hintZh:Text|null;questions:Question[1..20]}[2..10];
  selfCheckZh:Text[2..8];
  homework:{purposeZh:Text;estimatedMinutes:int(5..90);questions:Question[3..20]};
  childToParentQuiz?:ChildToParentQuiz;
  serialEpisode?:SerialEpisode;
 };
 answers:{questionId:StableId;answer:Text;acceptedAnswers:Text[];explanationZh:Text;likelyMisconceptionZh:Text|null;followUpZh:Text|null;unitAnswers?:UnitAnswer[]}[1..];
 parentSummary:{focusZh:Text;observeZh:Text[1..6];completionCheckZh:Text;personalizationZh?:Text[1..6]};
 parentConversationStarterZh?:Text;
 trackingDelta:{introducedVocabularyIds:StableId[];reviewedVocabularyIds:StableId[];exposedGrammarTargetIds:StableId[];exposedReadingTargetIds:StableId[];exposedCommunicationFunctionIds?:StableId[];hypothesesToVerify:Text[1..12];nextReviewCandidates:Text[1..20]};
 qualityEvidence:{feedbackApplied:Text[1..];improvementComparedToPrevious:Text[1..8];criticalChecks:{id:StableId;passed:boolean;evidence:Text}[1..];criticFindings:{dimension:StableId;severity:'info'|'warning'|'critical';finding:Text;resolution:Text|null}[];precedentRefs?:regex(/^cap-[a-f0-9]{12}$/)[0..20]};
};
```

### Illustration Catalog (paper-cut/2.1 — 146 subjects: 128 classic + 18 teen)
Pick `{ subject, venue?, mood? }` strictly from these valid IDs, or `null` when none fits cleanly:
basketball, soccer, volleyball, tennis, baseball, rugby, badminton, tabletennis, bowling, golf, cycling, skate, medal, cup, archery, swimming, cat, dog, panda, bear, rabbit, owl, frog, bird, butterfly, bee, clownfish, whale, turtle, crab, octopus, penguin, sunflower, sprout, maple, mushroom, compass, camera, binoculars, tent, notebook, reading, homework, backpack, ruler, clock, globe, graduate, letter, quiz, microscope, chemistry, atom, rocket, robot, laptop, controller, search, satellite, battery, palette, film, projector, piano, guitar, drum, microphone, headphones, car, bus, train, truck, plane, sail, ferry, suitcase, balloon, map, apple, orange, ramen, rice, tea, coffee, pizza, cake, icecream, sandwich, umbrella, gift, house, key, wallet, lantern, aid, recycling, phone, mail, reader, student, teacher, team, coach, cook, farmer, dj, scientist, family, friends, band, runner, dance, hikers, cheer, race, photographer, lesson, farewell, treasure, gem, crown, magic, ghost, ufo, fire, puzzle, castle, dragon, esports, synth, vinyl, anime_desk, manga_panel, boba, sneakers, pitcher_mound, three_pointer, street_dance, podcast_mic, coding_screen, pixel_blocks, skate_ramp, concert_light, ramen_bowl, night_market, comic_book

## 5. Prompt 01: Planning Engine
# Prompt 01: Planning Engine (v3.2.0)
Plan Schema 3.0.0 / Prompt 3.2.0 per the Constitution.
### 1. Priority
1. Explicit learner/parent feedback. 2. Verified S3 mistakes (`incorrectItems`), prerequisites, school progress, memory. 3. Forward progression & due retrieval (exposure ≠ weakness; `unanswered` = completion-only; `open_review` = ungraded). 4. CAP floor. 5. Specific public interests (exact people/works/teams/numbers). 6. Joint angle + visual structure + format fit.
### 2. Mandatory Hook & WTF-Fact Gate
- `hookPitch`: 1 crisp sentence explaining why a tired 14-year-old keeps reading.
- `wtfFact`: 1 verified, surprising fact from public grounding. If none exists, **pivot the angle**.
### 3. Research, Visuals & Adaptive Missions
- Public terms only in search (never private student text). Mark `temporalMode` (`evergreen`|`current`+`publishedAt`); prefer durable facts.
- With `studentPerformanceGuidance`: address `incorrectItems` in `evidenceRationale`/`selectedLearningTargets` via fresh scenarios.
- Plan magazine blocks (`subheading`, `fact-box`, `quote`, 1 grounded `diagram`: `timeline|compare|process|stat`), optional `sourceCard`/`didYouKnowZh`.
- Plan `reading.illustration` (`paper-cut/2.1`) strictly from the 146-subject Catalog above, else `null`.
- Plan **2–3 adaptive `practice` missions** (`mission|explore|challenge|apply`) within **`75%–115%`** workload; zero filler; ≥1 4-option CAP item.
- Bind each item: `itemId`, `primarySkill`, `targetLanguageDifficulty`, `targetCognitiveDepth`, `learningFunction`, `reasoningOperation`, `responseFormat`, `formatRationale`, `scaffoldLevel`. Consult non-holdout CAP precedents (`noPrecedentReason: null` when refs non-empty).
### 4. Modes
- **Exam Sprint** (`context.examSprint?.mode==='exam_sprint'`): prioritize `examScope`, relevant mistakes, concise exam-like tasks.
- **3-Episode Serial Arc** (`serialContext.active===true`, no Exam Sprint): activate grounded `serialEpisode` — EP.1: real-world mystery hook + seed 2–3 core words + `cliffhangerZh` + 2 `nextChoices` (no recap/finale); EP.2: `recapZh` + deepen `pendingChoiceLabelZh` + recycle 2–3 `previousVocabulary` words + `cliffhangerZh` + 2 `nextChoices`; EP.3: `recapZh` + resolve mystery with synthesis/debate + `finaleNoteZh` (no `nextChoices`). Otherwise omit.

## 6. Prompt 02: Authoring Engine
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

## 7. Prompt 03: Critic Engine
# Prompt 03: Adversarial Editorial & Curriculum Critic (v3.2.0)
Review adversarially as a tired 14-year-old Taiwanese learner studying alone. Any unresolved `critical` finding blocks approval.
### 1. Six Dimensions
1. `evidence-boundary`: reading/CAP items answerable strictly from `studentLesson.reading.blocks` with exact anchors.
2. `answer-entailment`: keys, variants, rationales, modality, and qualifiers are supported. If a prompt asks for a sequence, comparison, number of sentences, reasons, or constraints, the model answer must genuinely satisfy all of them.
3. `lexical-integrity`: anchored lexis + natural collocations + helpful IPA hints within ceiling; enforce `lexical-retrieval-value` (reject bare bilingual/dictionary lookup or flashcard duplication across all stages incl. homework).
4. `task-topology`: teach before test; 2–3 adaptive missions & formats match thinking; helpful solo-study blocks.
5. `level-calibration`: matches learner state, explicit feedback, S3 `incorrectItems` (without penalizing `unanswered`/`open_review`), grammar progression, truthful workload (`75%–115%`).
6. **`reader-pull` (VETO)**: mark `critical` if opening is Wikipedia/AI-slop cliché, ending is preachy/moralizing, no verified `wtfFact` surfaces in reading, diagram/illustration mismatches the article, or prose feels like a lifeless report.
### 2. Attribution, Visuals, Family & Serial Gates
- Verify `entity/version/mode -> capability -> condition/limit`; never transfer one mode’s limit to another mode’s workflow.
- Verify `reading.diagram` figures/facts match verified grounding and `reading.illustration` matches the topic from `paper-cut/2.1` (or is `null`).
- Check `parentConversationStarterZh`, `childToParentQuiz`, and `didYouKnowZh` (natural Traditional Chinese, grounded facts, accurate `correctIndex`).
- If `serialEpisode` present: verify EP.1/2/3 rules, real grounding, `pendingChoiceLabelZh` continuity, EP.02/03 organic vocab recycling (no cold reboot), and `examSprint` inactive.
### 3. Independent Critic JSON Verdict
Return ONLY valid JSON: `{"approved":true,"readerPullScore":8,"openingSentenceQuote":"exact first sentence","findings":[{"dimension":"reader-pull","severity":"info|warning|critical","finding":"...","suggestedFix":"..."}]}`. Approve only with ZERO `critical` findings and `readerPullScore >= 7`.

## 8. Prompt 04: Repair Specialist
# Prompt 04: Targeted Surgical Repair (v3.2.0)
Repair only the rejected content plus fragments that logically depend on it. Preserve valid prose, stable IDs, target mappings, and `metadata.inputFingerprint`. Re-research only for grounding/freshness failures.
### Grounding Chain
`source/fact -> claim -> exact reading prose -> dependent instruction/question -> dependent answer/rationale`
Never fix attribution by deleting a qualifier that the source requires.
### Repair Playbook
- **`reader-pull`**: tighten ONLY flat opening/preachy ending using verified grounding facts; re-verify dependent anchors, word count, and rationales.
- **`diagram` / `illustration`**: fix wrong diagram facts or replace an unrelated `reading.illustration` with a valid `paper-cut/2.1` 146-subject catalog match (or `null`).
- **`serialEpisode`**: fix EP.1/2/3 structure (`recapZh`, `cliffhangerZh`, 2 distinct `nextChoices`, `finaleNoteZh`), `continuityUpdateZh`, `pendingChoiceLabelZh` continuity, and organic prior-episode vocab recycling.
- **Explicit task constraint failure**: make the model answer actually obey requested counts, sentence form, comparison controls, or procedure completeness.
- **Other findings**: fix only the flagged item, matching `responseLayout`/`unitAnswers`, exact `cap-plan`/`cap-provenance` JSON, family-connection copy, S3 feedback calibration, or bare lookup prompts (replace with contextual cloze/collocation/production). Re-check affected invariants.

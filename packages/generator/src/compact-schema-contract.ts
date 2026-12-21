/**
 * Concise TypeScript contract for ONLY the active Schema 3.0.0 (CurriculumPackage).
 * Excludes legacy 2.0-2.8 schemas and migration helpers to keep bundles compact.
 */
export function renderCompactSchemaContract(): string {
  return `// Schema 3.0.0 — strict objects (NO unknown keys). Text=trimmed non-empty string. StableId=/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/. ISO=ISO-8601 datetime.
type Evidence={source:'profile'|'school'|'learning-state'|'vocabulary'|'grammar'|'weekly-history'|'feedback'|'curriculum';detail:Text};
type ReadingGenre='article'|'narrative'|'dialogue'|'notice'|'schedule'|'instructions'|'mini-report';
type ConceptDiagram={type:'diagram';kind:'timeline';titleZh:Text;items:{label:Text;detail:Text}[2..6]}|{type:'diagram';kind:'compare';titleZh:Text;leftTitle:Text;rightTitle:Text;rows:{aspect:Text;left:Text;right:Text}[1..6]}|{type:'diagram';kind:'process';titleZh:Text;steps:{step:Text;detail?:Text}[2..6]}|{type:'diagram';kind:'stat';titleZh:Text;stats:{label:Text;value:Text;barPercent?:number(0..100)}[1..6]};
type ReadingBlock={type:'paragraph';text:Text}|{type:'dialogue';speaker:Text;text:Text}|{type:'notice';heading?:Text;text:Text}|{type:'schedule-row';timeOrStep:Text;event:Text;detail?:Text}|{type:'subheading';text:Text}|{type:'fact-box';title:Text;items:Text[1..5]}|{type:'quote';speaker:Text;text:Text;role?:Text}|ConceptDiagram;
type ReadingSourceCard={title:Text;publisher:Text;dateLabel?:Text};
type IllustrationChoice={subject:StableId;venue?:StableId;mood?:'day'|'dusk'|'night'|'clear';captionZh?:Text}|null; // subject & venue MUST exist in Illustration Catalog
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
};`
}

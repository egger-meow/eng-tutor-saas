export type GenerationJob = {
  id: string
  childId: string
  materialWeek: string
  ruleVersion: string
  idempotencyKey: string
}

export type GenerationContext = {
  childId?: string
  grade: 7 | 8 | 9
  preferences: ReadonlyArray<string>
  priorFeedback: ReadonlyArray<string>
  compactWeeklyHistory?: ReadonlyArray<unknown>
  lifetimeLearningMemory?: {
    vocabulary: LifetimeTargetMemory
    grammar: LifetimeTargetMemory
    communication: LifetimeTargetMemory
  }
  targetedOlderEvidence?: ReadonlyArray<{
    targetType: 'vocabulary' | 'grammar' | 'communication' | 'reading'
    targetId: string | null
    result: 'correct' | 'incorrect' | 'partial' | 'unknown'
    observedAt: string
  }>
  memoryPolicyVersion?: 'evidence-v1'
}

export type LifetimeTargetMemory = {
  total: number
  dueTargetIds: ReadonlyArray<string>
  verifiedWeakTargetIds: ReadonlyArray<string>
  uncertainTargetIds: ReadonlyArray<string>
  masteredTargetIds: ReadonlyArray<string>
  regressionTargetIds: ReadonlyArray<string>
}

export { WeeklyLessonSchema } from './lesson-schema.js'
export type { WeeklyLesson } from './lesson-schema.js'
export { parseWeeklyLesson, validateWeeklyLesson } from './validate-lesson.js'
export type { LessonValidationIssue, LessonValidationResult } from './validate-lesson.js'
export { syntheticWeekOne } from './fixtures/synthetic-week-1.js'
export { renderCompactSchemaContract } from './compact-schema-contract.js'
export {
  CurriculumPackageSchema,
  CurriculumPackageV30Schema,
  CurriculumPackageV28Schema,
  CurriculumPackageV27Schema,
  CurriculumPackageV26Schema,
  CurriculumPackageV25Schema,
  CurriculumPackageV24Schema,
  CurriculumPackageV23Schema,
  CurriculumPackageV22Schema,
  GroundingSchema,
  CurriculumPackageV21Schema,
  CurriculumPackageV20Schema,
  ReadingBlockSchema,
  ReadingBlockV30Schema,
  ConceptDiagramBlockSchema,
  ReadingSourceCardSchema,
  AuthorIllustrationSelectionSchema,
  PracticeStageV30Schema,
  ReadingGenreSchema,
  AdaptiveExtensionSchema,
  AdaptiveExtensionPurposeSchema,
  AdaptiveExtensionPlacementSchema,
  QuestionSchema,
  QuestionV25Schema,
  QuestionV24Schema,
  QuestionLegacySchema,
  ResponseLayoutSchema,
  ResponseLayoutRowSchema,
  ResponseGridCellSchema,
  SequenceItemSchema,
  UnitAnswerSchema,
  AnswerItemV25Schema,
  upgradeV23ToV24,
  upgradeV24ToV25,
} from './curriculum-package-schema.js'
export type {
  CurriculumPackage,
  CurriculumPackageV30,
  CurriculumPackageV28,
  CurriculumPackageV26,
  CurriculumPackageV25,
  CurriculumPackageV24,
  CurriculumPackageV23,
  CurriculumPackageV22,
  CurriculumPackageV21,
  CurriculumPackageV20,
  CurriculumQuestion,
  CurriculumQuestionV25,
  QuestionV25,
  QuestionV24,
  QuestionLegacy,
  ResponseLayout,
  ResponseLayoutRow,
  ResponseGridCell,
  SequenceItem,
  UnitAnswer,
  AnswerItemV25,
  ReadingBlock,
  ReadingBlockV30,
  ConceptDiagramBlock,
  ReadingSourceCard,
  AuthorIllustrationSelection,
  PracticeStageV30,
  ReadingGenre,
  AdaptiveExtension,
  AdaptiveExtensionPurpose,
  AdaptiveExtensionPlacement,
} from './curriculum-package-schema.js'
export { makeGroundedCurriculumPackage } from './fixtures/grounded-curriculum-packages.js'
export type { GroundedFixtureTheme } from './fixtures/grounded-curriculum-packages.js'
export { upgradeV20ToV21 } from './upgrade-v20-to-v21.js'
export { upgradeV21ToV22 } from './upgrade-v21-to-v22.js'
export {
  validateCurriculumPackage,
  findForbiddenPersonalizationJargon,
  FORBIDDEN_PERSONALIZATION_JARGON_PATTERNS,
} from './validate-curriculum-package.js'
export { validateCurriculumPackageForFinisher } from './finisher-validate-curriculum-package.js'
export type { CurriculumValidationResult } from './validate-curriculum-package.js'
export { auditCurriculumPackage, buildCriticAdvisorySummary } from './audit-curriculum.js'
export { auditForPublication, auditCurriculumPackageForFinisher, applyFinisherAuditPolicy } from './finisher-audit-policy.js'
export type { CurriculumAuditFinding, CurriculumAuditReport, CurriculumAuditTier } from './audit-curriculum.js'
export * from './lexical-retrieval-audit.js'
export { auditCapPrecedentFloor, auditCapPrecedentPackage, auditReadingEvidenceBoundary, retrieveCapPrecedents, capRuntimeMetadata } from './cap-precedent-audit.js'
export type { CapAssessmentIntent, CapAssessmentPlan, CapDesignAnchor, CapPrecedentAuditResult, CapPrecedentRuntimeBundle, EvidenceBoundaryAuditResult, GenericEvidencePlan } from './cap-precedent-audit.js'
export { CAP_ASSESSMENT_PLAN_BASE_KEYS, CAP_ASSESSMENT_PLAN_CONTRACT, validateCapAssessmentPlan } from './cap-assessment-plan-contract.js'
export type { CapEvidenceScope, CapEvidenceAnchor } from './cap-assessment-plan-contract.js'
export {
  countWords,
  extractBlockTexts,
  cleanOptionPrefix,
  countActiveResponseSlots,
  computeQuestionDuration,
  computeDeterministicHomeworkMinutes,
  computeDeterministicPlanMinutes,
  normalizeCurriculumPackage,
  stripTrailingTotalDuration,
  resolveQuestionAnswerLetter,
  remapOptionLettersInText,
  reorderQuestionOptions,
  balanceCurriculumMcqPositions,
} from './normalize-curriculum-package.js'
export {
  DEFAULT_WORKLOAD_LOWER_RATIO,
  DEFAULT_WORKLOAD_UPPER_RATIO,
  WORKLOAD_EXCEPTION_LOWER_RATIO,
  WORKLOAD_EXCEPTION_UPPER_RATIO,
  WORKLOAD_BUDGET_EXCEPTION_CHECK_ID,
  evaluateWorkloadFit,
  isWithinWorkloadExceptionBand,
} from './workload-fit.js'
export type { WorkloadFitCode, WorkloadFitResult } from './workload-fit.js'

// CAP Curriculum Maps & Coverage Tracking
export {
  createEmptyStudentCurriculumStore,
  recordExposureFromTrackingDelta,
  recordLearnerAssessmentEvidence,
  mapToCanonicalVocabId,
  VALID_GRAMMAR_UNIT_IDS,
  VALID_COMMUNICATION_FUNCTION_IDS,
} from './curriculum-maps/student-curriculum-tracker.js'
export type {
  CurriculumEvidenceRecord,
  StudentCurriculumStore,
} from './curriculum-maps/student-curriculum-tracker.js'
export { buildCapCoverageCapsule } from './curriculum-maps/build-cap-coverage-capsule.js'
export type { CapCoverageCapsule, DomainCoverageMetric } from './curriculum-maps/build-cap-coverage-capsule.js'
export {
  communicationFamilies,
  getCommunicationFamily,
  findFamilyByOfficialFunctionId,
} from './curriculum-maps/derived/communication-families.js'
export type { CommunicationFamily } from './curriculum-maps/derived/communication-families.js'
export { grammarProgressionUnits, getGrammarUnit, getUnitsByGradeStage } from './curriculum-maps/derived/grammar-progression.js'
export type { GrammarProgressionUnit } from './curriculum-maps/derived/grammar-progression.js'
export {
  buildDiversityCapsule,
  extractHistoricalPackageSummary,
  extractDeliveryMemory,
  aggregateRecentResponseForms,
  aggregateRecentDeliveryMemory,
} from './curriculum-maps/diversity-capsule.js'
export {
  buildFormatPlanningCapsule,
  FORMAT_SELECTION_RULES,
  CANONICAL_PEDAGOGICAL_FORMAT_CANDIDATES,
} from './curriculum-maps/format-planning-capsule.js'
export type {
  DiversityCapsule,
  HistoricalPackageSummary,
  DeliveryMemoryProjection,
} from './curriculum-maps/diversity-capsule.js'
export type {
  FormatPlanningCapsule,
} from './curriculum-maps/format-planning-capsule.js'

// CAP & History Selective Retrieval
export {
  filterAndRankCapPrecedents,
  batchRetrieveCapCandidates,
  expandCapPrecedents,
  prepareSelectiveAuthoringBundle,
  scoreRoutingCard,
  retrievePrecedentsForAssessmentPlans,
  adaptAssessmentIntent,
  resolveDifficultyFromProfileOrGrade,
} from './cap-retrieval.js'
export {
  assembleSelectiveAuthoringBundle,
} from './selective-bundle-assembler.js'
export type {
  CapCandidateSummary,
  CapRetrievalIntent,
  CapRetrievalOptions,
  CapRetrievalResult,
  CapRoutingCard,
  CapRoutingIndex,
  ItemPrecedentRetrievalResult,
  MultiItemPrecedentRetrievalResult,
  RawAssessmentPlan,
} from './cap-retrieval.js'
export {
  retrieveTargetedStudentHistory,
  verifyLifetimeTarget,
} from './history-retrieval.js'
export type {
  HistoryRetrievalQuery,
  RetrievedTargetHistory,
  MissingTargetIndicator,
  StudentHistoryRetrievalResult,
  LifetimeTargetVerificationResult,
  LifetimeTargetVerificationStatus,
} from './history-retrieval.js'

// Lexical Term-Matching Benchmark & Deferred Vector Infrastructure
export {
  runLexicalTermBenchmark,
  runRetrievalBenchmark,
  assertChildIsolation,
  buildContextualHeader,
  CANONICAL_BENCHMARK_CASES,
} from './retrieval-experiment/lexical-term-benchmark.js'
export type {
  RetrievalBenchmarkCase,
  LexicalTermMethodResult,
  RetrievalMethodResult,
  LexicalTermBenchmarkReport,
  HybridSearchEvaluationReport,
} from './retrieval-experiment/lexical-term-benchmark.js'

// Model-Specific Pre-Submit Quality Profiles & Critic Layer
export {
  DEFAULT_QUALITY_PROFILES_DIR,
  parseQualityProfileMarkdown,
  normalizeModelIdentifier,
  loadQualityProfileFromFile,
  resolveQualityProfile,
} from './quality-profile-loader.js'
export type {
  QualityProfile,
  QualityProfileRule,
  QualityProfileTargetArea,
} from './quality-profile-loader.js'
export { applyModelQualityProfile } from './model-quality-profile.js'
export type {
  ModelQualityProfileOptions,
  ProfileProvenance,
  PreSubmitResult,
} from './model-quality-profile.js'

// Canonical Central Engine Versioning
export {
  CURRENT_RELEASE_ID,
  CURRENT_ENGINE_VERSION,
  CURRENT_SCHEMA_VERSION,
  CURRENT_PROMPT_VERSION,
  CURRENT_ERA_TAG,
  CURRENT_QUALITY_PROFILE_VERSION,
  CURRENT_WORKER_VERSION,
  CURRENT_PDF_RENDERER_VERSION,
  CURRENT_ENGINE_MANIFEST,
  formatEngineEraLabel,
  formatEngineVersion,
  normalizePromptVersion,
  isPromptVersionGte,
} from './engine-version.js'
export type { EraTag } from './engine-version.js'

// Deterministic Learner Evidence Resolver (assessment-evidence-v1)
export {
  ASSESSMENT_EVIDENCE_POLICY_VERSION,
  ASSESSMENT_READING_TO_CAP_SKILL_MAP,
  calculateAssessmentFreshness,
  resolveLearnerEvidence,
} from './evidence-resolver.js'
export type {
  AssessmentFreshness,
  DiagnosticLevel,
  DiagnosticConfidence,
  SignalSource,
  SkillDirection,
  CompactDiagnosticSkill,
  CompactDiagnosticDomain,
  AssessmentEvidenceCapsule,
  ResolvedDomainSignal,
  ResolvedSkillSignal,
  ResolvedEvidenceCapsule,
  EvidenceResolverOptions,
} from './evidence-resolver.js'

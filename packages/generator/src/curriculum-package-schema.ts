import { z } from 'zod'

const Text = z.string().trim().min(1)
const StableId = Text.regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/, 'Must be a stable identifier')
const Evidence = z.strictObject({ source: z.enum(['profile', 'school', 'learning-state', 'vocabulary', 'grammar', 'weekly-history', 'feedback', 'curriculum']), detail: Text })

export const ResponseGridCellSchema = z.strictObject({
  text: Text.optional(),
  responseUnitId: StableId.optional(),
  placeholder: Text.optional(),
})

export type ResponseGridCell = z.infer<typeof ResponseGridCellSchema>

export const SequenceItemSchema = z.strictObject({
  stepNumber: z.union([z.number().int(), Text]).optional(),
  label: Text.optional(),
  content: Text.optional(),
  placeholder: Text.optional(),
  responseUnitId: StableId.optional(),
  relationToNext: Text.optional(),
})

export type SequenceItem = z.infer<typeof SequenceItemSchema>

export const ResponseLayoutRowSchema = z.strictObject({
  label: Text.optional(),
  values: z.array(Text).optional(),
  cells: z.array(ResponseGridCellSchema).optional(),
}).refine((row) => !(row.values !== undefined && row.cells !== undefined), {
  message: 'Row cannot define both values and cells simultaneously',
})

export type ResponseLayoutRow = z.infer<typeof ResponseLayoutRowSchema>

function refineGridRowHeaderShape(
  layout: { headers: string[]; rows: Array<{ label?: string; values?: string[]; cells?: any[] }> },
  ctx: z.RefinementCtx,
): void {
  const headerCount = layout.headers.length
  for (let i = 0; i < layout.rows.length; i++) {
    const row = layout.rows[i]!
    const labelCount = row.label !== undefined ? 1 : 0
    if (row.cells !== undefined) {
      const colCount = labelCount + row.cells.length
      if (colCount !== headerCount) {
        ctx.addIssue({
          code: 'custom',
          path: ['rows', i, 'cells'],
          message: `Row column count (${colCount}: ${labelCount ? '1 label + ' : ''}${row.cells.length} cells) does not match header count (${headerCount})`,
        })
      }
    } else if (row.values !== undefined && row.values.length > 0) {
      const colCount = labelCount + row.values.length
      if (colCount !== headerCount) {
        ctx.addIssue({
          code: 'custom',
          path: ['rows', i, 'values'],
          message: `Row column count (${colCount}: ${labelCount ? '1 label + ' : ''}${row.values.length} values) does not match header count (${headerCount})`,
        })
      }
    }
  }
}

export const ResponseLayoutSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('lines'),
    lineCount: z.number().int().min(1).max(10).optional(),
  }),
  z.strictObject({
    type: z.literal('table'),
    headers: z.array(Text).min(2).max(6),
    rows: z.array(ResponseLayoutRowSchema).min(1).max(8),
  }).superRefine(refineGridRowHeaderShape),
  z.strictObject({
    type: z.literal('organizer'),
    headers: z.array(Text).min(2).max(6),
    rows: z.array(ResponseLayoutRowSchema).min(1).max(8),
  }).superRefine(refineGridRowHeaderShape),
  z.strictObject({
    type: z.literal('sequence'),
    layoutDirection: z.enum(['vertical', 'horizontal']).optional().default('vertical'),
    items: z.array(SequenceItemSchema).min(2).max(8),
  }),
])

export type ResponseLayout = z.infer<typeof ResponseLayoutSchema>

function requireWritingSpace(question: { itemType: string; options?: string[]; writingLines: number; responseLayout?: ResponseLayout }, ctx: z.RefinementCtx): void {
  const writtenResponse = !question.options && ['translation', 'sentence-production', 'short-response'].includes(question.itemType)
  const hasWritingSpace = question.writingLines >= 1
    || (question.responseLayout?.type === 'lines' && (question.responseLayout.lineCount ?? 0) >= 1)
    || question.responseLayout?.type === 'table'
    || question.responseLayout?.type === 'organizer'
    || question.responseLayout?.type === 'sequence'
  if (writtenResponse && !hasWritingSpace) {
    ctx.addIssue({ code: 'custom', path: ['writingLines'], message: 'Written responses require writing space' })
  }
}

export const QuestionLegacySchema = z.strictObject({
  id: StableId,
  targetIds: z.array(StableId).min(1).max(4),
  itemType: z.enum(['vocabulary', 'grammar', 'main-idea', 'detail', 'sequence', 'inference', 'context-clue', 'author-purpose', 'cloze', 'translation', 'sentence-production', 'short-response']),
  prompt: Text,
  options: z.array(Text).length(4).optional(),
  writingLines: z.number().int().min(0).max(10),
  difficulty: z.enum(['supported', 'on-level', 'stretch']),
}).superRefine(requireWritingSpace)

export type QuestionLegacy = z.infer<typeof QuestionLegacySchema>

export const QuestionV24Schema = z.strictObject({
  id: StableId,
  targetIds: z.array(StableId).min(1).max(4),
  itemType: z.enum(['vocabulary', 'grammar', 'main-idea', 'detail', 'sequence', 'inference', 'context-clue', 'author-purpose', 'cloze', 'translation', 'sentence-production', 'short-response']),
  prompt: Text,
  options: z.array(Text).length(4).optional(),
  writingLines: z.number().int().min(0).max(10),
  difficulty: z.enum(['supported', 'on-level', 'stretch']),
  responseLayout: ResponseLayoutSchema.optional(),
}).superRefine(requireWritingSpace)

export type QuestionV24 = z.infer<typeof QuestionV24Schema>

export const QuestionV25Schema = QuestionV24Schema
export type QuestionV25 = QuestionV24
export const QuestionSchema = QuestionV25Schema
export type Question = QuestionV25

export const ReadingBlockSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('paragraph'), text: Text }),
  z.strictObject({ type: z.literal('dialogue'), speaker: Text, text: Text }),
  z.strictObject({ type: z.literal('notice'), heading: Text.optional(), text: Text }),
  z.strictObject({ type: z.literal('schedule-row'), timeOrStep: Text, event: Text, detail: Text.optional() }),
])

export type ReadingBlock = z.infer<typeof ReadingBlockSchema>

export const ReadingGenreSchema = z.enum([
  'article',
  'narrative',
  'dialogue',
  'notice',
  'schedule',
  'instructions',
  'mini-report',
])

export type ReadingGenre = z.infer<typeof ReadingGenreSchema>

export const AdaptiveExtensionPurposeSchema = z.enum([
  'strategy',
  'reasoning',
  'pronunciation',
  'real-world-application',
  'creative-depth',
])

export type AdaptiveExtensionPurpose = z.infer<typeof AdaptiveExtensionPurposeSchema>

export const AdaptiveExtensionPlacementSchema = z.enum([
  'after-reading',
  'after-practice',
])

export type AdaptiveExtensionPlacement = z.infer<typeof AdaptiveExtensionPlacementSchema>

export const AdaptiveExtensionSchema = z.strictObject({
  id: StableId,
  placement: AdaptiveExtensionPlacementSchema,
  purpose: AdaptiveExtensionPurposeSchema,
  titleZh: Text,
  contentZh: Text,
  taskZh: Text.nullable().optional().default(null),
  taskWritingLines: z.number().int().min(0).max(6).optional().default(0),
})

export type AdaptiveExtension = z.infer<typeof AdaptiveExtensionSchema>

export const GroundingSourceSchema = z.strictObject({
  id: StableId,
  url: z.url(),
  title: Text,
  publisher: Text,
  publishedAt: z.iso.datetime().optional(),
  accessedAt: z.iso.datetime(),
})

export const GroundingFactSchema = z.strictObject({
  id: StableId,
  text: Text,
  sourceIds: z.array(StableId).min(1),
  classification: z.enum(['fact', 'inference']),
})

export const GroundingClaimSchema = z.strictObject({
  id: StableId,
  factIds: z.array(StableId).min(1),
  location: Text,
  text: Text,
})

export const GroundingSchema = z.strictObject({
  topic: Text,
  knowledgeType: z.enum(['event', 'person', 'place', 'process', 'concept', 'comparison', 'other']),
  temporalMode: z.enum(['evergreen', 'current']),
  researchedAt: z.iso.datetime(),
  sources: z.array(GroundingSourceSchema).min(1),
  facts: z.array(GroundingFactSchema).min(1),
  claims: z.array(GroundingClaimSchema).min(1),
})

// Legacy 2.2.0 production schema. Historical packages remain renderable but are
// never upgraded by inventing grounding metadata.
export const CurriculumPackageV22Schema = z.strictObject({
  metadata: z.strictObject({
    schemaVersion: z.literal('2.2.0'),
    jobId: StableId,
    childId: StableId,
    weekNumber: z.number().int().positive(),
    grade: z.number().int().min(7).max(9),
    gradeStage: z.enum(['incoming_grade_7', 'grade_7', 'grade_8', 'grade_9']),
    title: Text,
    generatedAt: z.iso.datetime(),
    curriculumVersion: Text,
    promptVersion: Text,
    rubricVersion: Text,
    rendererVersion: Text,
    model: Text,
    inputFingerprint: StableId,
    engineVersion: Text.optional(),
    workerVersion: Text.optional(),
    releaseId: Text.optional(),
  }),
  learnerSnapshot: z.strictObject({
    schoolProgress: Text.nullable(),
    specificInterests: z.array(Text).max(20),
    changedInterests: z.array(Text).max(10),
    avoid: z.array(Text).max(10),
    recentDifficulty: z.enum(['too-easy', 'appropriate', 'too-hard', 'unknown']),
    feedbackSummary: Text,
    recurringMistakes: z.array(Text).max(20),
    reviewDue: z.array(Text).max(30),
  }),
  learningPlan: z.strictObject({
    estimatedMinutes: z.number().int().min(30).max(240),
    difficultyBand: Text,
    targets: z.array(z.strictObject({ id: StableId, domain: z.enum(['vocabulary', 'grammar', 'reading', 'writing', 'communication', 'review']), description: Text, evidence: z.array(Evidence).min(1), successCriteria: Text })).min(3).max(10),
    prerequisites: z.array(Text).max(12),
    reviewStrategy: z.array(Text).min(1).max(12),
    personalizationStrategy: Text,
    exclusions: z.array(Text).max(12),
  }),
  studentLesson: z.strictObject({
    opening: z.strictObject({ goalsZh: z.array(Text).min(2).max(6), howToUseZh: Text, warmUp: Text }),
    vocabulary: z.array(z.strictObject({ id: StableId, word: Text, partOfSpeech: Text, meaningZh: Text, pronunciationHint: Text.nullable(), exampleEn: Text, exampleZh: Text, status: z.enum(['new', 'review', 'repeated-miss', 'extension']) })).min(7).max(15),
    reading: z.strictObject({
      title: Text,
      contextZh: Text,
      genre: ReadingGenreSchema,
      blocks: z.array(ReadingBlockSchema).min(1).max(20),
      wordCount: z.number().int().min(120).max(900),
      readingTipsZh: z.array(Text).min(1).max(6),
      sourceNote: Text.nullable().optional(),
    }),
    adaptiveExtension: AdaptiveExtensionSchema.nullable().optional(),
    instruction: z.array(z.strictObject({ id: StableId, titleZh: Text, explanationZh: Text, patterns: z.array(Text).min(1).max(8), workedExamples: z.array(z.strictObject({ example: Text, walkthroughZh: Text })).min(2).max(8), commonMistakes: z.array(z.strictObject({ wrong: Text, corrected: Text, whyZh: Text })).min(1).max(6) })).min(1).max(4),
    practice: z.array(z.strictObject({ id: StableId, stage: z.enum(['guided', 'independent', 'cap-transfer', 'production', 'retrieval']), titleZh: Text, instructionsZh: Text, hintZh: Text.nullable(), questions: z.array(QuestionLegacySchema).min(1).max(20) })).min(4).max(10),
    selfCheckZh: z.array(Text).min(2).max(8),
    homework: z.strictObject({ purposeZh: Text, estimatedMinutes: z.number().int().min(5).max(90), questions: z.array(QuestionLegacySchema).min(3).max(20) }),
  }),
  answers: z.array(z.strictObject({ questionId: StableId, answer: Text, acceptedAnswers: z.array(Text), explanationZh: Text, likelyMisconceptionZh: Text.nullable(), followUpZh: Text.nullable() })).min(1),
  parentSummary: z.strictObject({
    focusZh: Text,
    observeZh: z.array(Text).min(1).max(6),
    completionCheckZh: Text,
    personalizationZh: z.array(Text).min(1).max(6).optional(),
  }),
  trackingDelta: z.strictObject({
    introducedVocabularyIds: z.array(StableId),
    reviewedVocabularyIds: z.array(StableId),
    exposedGrammarTargetIds: z.array(StableId),
    exposedReadingTargetIds: z.array(StableId),
    exposedCommunicationFunctionIds: z.array(StableId).default([]),
    hypothesesToVerify: z.array(Text).min(1).max(12),
    nextReviewCandidates: z.array(Text).min(1).max(20),
  }),
  qualityEvidence: z.strictObject({
    feedbackApplied: z.array(Text).min(1),
    improvementComparedToPrevious: z.array(Text).min(1).max(8),
    criticalChecks: z.array(z.strictObject({ id: StableId, passed: z.boolean(), evidence: Text })).min(1),
    criticFindings: z.array(z.strictObject({ dimension: StableId, severity: z.enum(['info', 'warning', 'critical']), finding: Text, resolution: Text.nullable() })),
  }),
})

// Legacy 2.3.0 Production Schema
export const CurriculumPackageV23Schema = CurriculumPackageV22Schema.extend({
  metadata: CurriculumPackageV22Schema.shape.metadata.extend({
    schemaVersion: z.literal('2.3.0'),
  }),
  grounding: GroundingSchema,
  qualityEvidence: CurriculumPackageV22Schema.shape.qualityEvidence.extend({
    precedentRefs: z.array(z.string().regex(/^cap-[a-f0-9]{12}$/)).max(20).default([]),
  }),
})

// Canonical 2.4.0 Production Schema
export const CurriculumPackageV24Schema = CurriculumPackageV23Schema.extend({
  metadata: CurriculumPackageV23Schema.shape.metadata.extend({
    schemaVersion: z.literal('2.4.0'),
  }),
  studentLesson: CurriculumPackageV23Schema.shape.studentLesson.extend({
    vocabulary: z.array(z.strictObject({
      id: StableId,
      word: Text,
      partOfSpeech: Text,
      meaningZh: Text,
      pronunciationHint: Text.nullable(),
      exampleEn: Text,
      exampleZh: Text,
      status: z.enum(['new', 'review', 'repeated-miss', 'extension']),
    })).min(1).max(30),
    practice: z.array(z.strictObject({
      id: StableId,
      stage: z.enum(['guided', 'independent', 'cap-transfer', 'production', 'retrieval']),
      titleZh: Text,
      instructionsZh: Text,
      hintZh: Text.nullable(),
      questions: z.array(QuestionV24Schema).min(1).max(20),
    })).min(4).max(10),
    homework: z.strictObject({
      purposeZh: Text,
      estimatedMinutes: z.number().int().min(5).max(90),
      questions: z.array(QuestionV24Schema).min(3).max(20),
    }),
  }),
})

export const UnitAnswerSchema = z.strictObject({
  unitId: StableId,
  answer: Text,
  acceptedAnswers: z.array(Text).default([]),
  explanationZh: Text.optional(),
})

export type UnitAnswer = z.infer<typeof UnitAnswerSchema>

export const AnswerItemV25Schema = z.strictObject({
  questionId: StableId,
  answer: Text,
  acceptedAnswers: z.array(Text),
  explanationZh: Text,
  likelyMisconceptionZh: Text.nullable(),
  followUpZh: Text.nullable(),
  unitAnswers: z.array(UnitAnswerSchema).optional(),
}).superRefine((item, ctx) => {
  if (item.unitAnswers && item.unitAnswers.length > 0) {
    const seen = new Set<string>()
    for (let i = 0; i < item.unitAnswers.length; i++) {
      const u = item.unitAnswers[i]!
      if (seen.has(u.unitId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['unitAnswers', i, 'unitId'],
          message: `Duplicate unitAnswer for unitId "${u.unitId}" in question "${item.questionId}"`,
        })
      }
      seen.add(u.unitId)
    }
  }
})

export type AnswerItemV25 = z.infer<typeof AnswerItemV25Schema>

// Canonical 2.5.0 Production Schema
export const CurriculumPackageV25Schema = CurriculumPackageV24Schema.extend({
  metadata: CurriculumPackageV24Schema.shape.metadata.extend({
    schemaVersion: z.literal('2.5.0'),
  }),
  studentLesson: CurriculumPackageV24Schema.shape.studentLesson.extend({
    practice: z.array(z.strictObject({
      id: StableId,
      stage: z.enum(['guided', 'independent', 'cap-transfer', 'production', 'retrieval']),
      titleZh: Text,
      instructionsZh: Text,
      hintZh: Text.nullable(),
      questions: z.array(QuestionV25Schema).min(1).max(20),
    })).min(4).max(10),
    homework: z.strictObject({
      purposeZh: Text,
      estimatedMinutes: z.number().int().min(5).max(90),
      questions: z.array(QuestionV25Schema).min(3).max(20),
    }),
  }),
  answers: z.array(AnswerItemV25Schema).min(1),
})

/** Opening questions are ungraded reflection; assessed items belong in practice. */
export const OpeningActivitySchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('question'), titleZh: Text, prompt: Text, writingLines: z.number().int().min(1).max(6) }),
  z.strictObject({ type: z.literal('observation'), titleZh: Text, examples: z.array(Text).min(2).max(4), noticeZh: Text }),
  z.strictObject({ type: z.literal('reading-purpose'), titleZh: Text, purposeZh: Text }),
  z.strictObject({ type: z.literal('direct-reading') }),
])
export type OpeningActivity = z.infer<typeof OpeningActivitySchema>

export const InstructionBlockSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('prose'), titleZh: Text.optional(), textZh: Text }),
  z.strictObject({ type: z.literal('bullets'), titleZh: Text.optional(), itemsZh: z.array(Text).min(1).max(8) }),
  z.strictObject({
    type: z.literal('comparison'), titleZh: Text.optional(),
    headers: z.array(Text).min(2).max(4),
    rows: z.array(z.array(Text).min(2).max(4)).min(1).max(8),
    takeawayZh: Text.optional(),
  }).superRefine((block, ctx) => {
    block.rows.forEach((row, index) => {
      if (row.length !== block.headers.length) {
        ctx.addIssue({ code: 'custom', path: ['rows', index], message: 'Comparison row must match header count' })
      }
    })
  }),
  z.strictObject({ type: z.literal('steps'), titleZh: Text.optional(), itemsZh: z.array(Text).min(1).max(8) }),
  z.strictObject({ type: z.literal('worked-example'), titleZh: Text.optional(), example: Text, walkthroughZh: Text }),
  z.strictObject({ type: z.literal('error-analysis'), titleZh: Text.optional(), wrong: Text, corrected: Text, whyZh: Text }),
])
export type InstructionBlock = z.infer<typeof InstructionBlockSchema>

// New packets select teaching blocks deliberately; historical layouts stay frozen.
export const CurriculumPackageV26Schema = CurriculumPackageV25Schema.extend({
  metadata: CurriculumPackageV25Schema.shape.metadata.extend({ schemaVersion: z.literal('2.6.0') }),
  studentLesson: CurriculumPackageV25Schema.shape.studentLesson.extend({
    opening: z.strictObject({ goalsZh: z.array(Text).min(2).max(6), howToUseZh: Text, activity: OpeningActivitySchema }),
    instruction: z.array(z.strictObject({ id: StableId, titleZh: Text, blocks: z.array(InstructionBlockSchema).min(1).max(12) })).min(1).max(4),
  }),
})

export const ChildToParentQuizSchema = z.strictObject({
  questionZh: Text,
  optionsZh: z.array(Text).min(2).max(4),
  correctIndex: z.number().int().min(0).max(3),
  funFactZh: Text,
}).superRefine((value, ctx) => {
  if (value.correctIndex >= value.optionsZh.length) {
    ctx.addIssue({ code: 'custom', path: ['correctIndex'], message: 'correctIndex must reference an existing option' })
  }
})
export type ChildToParentQuiz = z.infer<typeof ChildToParentQuizSchema>

// 2.7.0 adds optional family-connection fields while keeping 2.6.0 packets valid.
export const CurriculumPackageV27Schema = CurriculumPackageV26Schema.extend({
  metadata: CurriculumPackageV26Schema.shape.metadata.extend({ schemaVersion: z.literal('2.7.0') }),
  parentConversationStarterZh: Text.optional(),
  studentLesson: CurriculumPackageV26Schema.shape.studentLesson.extend({
    childToParentQuiz: ChildToParentQuizSchema.optional(),
  }),
})

export const SerialEpisodeChoiceSchema = z.strictObject({
  id: StableId,
  labelZh: Text,
  teaserZh: Text,
  knowledgeAngleHint: Text,
})
export type SerialEpisodeChoice = z.infer<typeof SerialEpisodeChoiceSchema>

export const SerialEpisodeSchema = z.strictObject({
  arcId: StableId,
  arcTitleZh: Text,
  episodeNumber: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  totalEpisodes: z.literal(3),
  recapZh: Text.optional(),
  cliffhangerZh: Text.optional(),
  nextChoices: z.array(SerialEpisodeChoiceSchema).length(2).optional(),
  finaleNoteZh: Text.optional(),
  continuityUpdateZh: Text,
}).superRefine((value, ctx) => {
  if (value.episodeNumber === 1) {
    if (value.recapZh !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['recapZh'], message: 'EP.01 must not include recapZh' })
    }
    if (!value.cliffhangerZh) {
      ctx.addIssue({ code: 'custom', path: ['cliffhangerZh'], message: 'EP.01 requires cliffhangerZh' })
    }
    if (!value.nextChoices || value.nextChoices.length !== 2) {
      ctx.addIssue({ code: 'custom', path: ['nextChoices'], message: 'EP.01 requires exactly 2 nextChoices' })
    }
    if (value.finaleNoteZh !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['finaleNoteZh'], message: 'EP.01 must not include finaleNoteZh' })
    }
  } else if (value.episodeNumber === 2) {
    if (!value.recapZh) {
      ctx.addIssue({ code: 'custom', path: ['recapZh'], message: 'EP.02 requires recapZh' })
    }
    if (!value.cliffhangerZh) {
      ctx.addIssue({ code: 'custom', path: ['cliffhangerZh'], message: 'EP.02 requires cliffhangerZh' })
    }
    if (!value.nextChoices || value.nextChoices.length !== 2) {
      ctx.addIssue({ code: 'custom', path: ['nextChoices'], message: 'EP.02 requires exactly 2 nextChoices' })
    }
    if (value.finaleNoteZh !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['finaleNoteZh'], message: 'EP.02 must not include finaleNoteZh' })
    }
  } else {
    if (!value.recapZh) {
      ctx.addIssue({ code: 'custom', path: ['recapZh'], message: 'EP.03 requires recapZh' })
    }
    if (value.nextChoices !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['nextChoices'], message: 'EP.03 must not include nextChoices' })
    }
    if (!value.finaleNoteZh) {
      ctx.addIssue({ code: 'custom', path: ['finaleNoteZh'], message: 'EP.03 requires finaleNoteZh' })
    }
  }
  if (value.nextChoices && value.nextChoices.length === 2 && value.nextChoices[0]!.id === value.nextChoices[1]!.id) {
    ctx.addIssue({ code: 'custom', path: ['nextChoices', 1, 'id'], message: 'nextChoices IDs must be distinct' })
  }
})
export type SerialEpisode = z.infer<typeof SerialEpisodeSchema>

// 2.8.0 adds optional grounded 3-episode mini-series metadata inside studentLesson while keeping 2.7.0 / 2.6.0 packets valid.
export const CurriculumPackageV28Schema = CurriculumPackageV27Schema.extend({
  metadata: CurriculumPackageV27Schema.shape.metadata.extend({ schemaVersion: z.literal('2.8.0') }),
  studentLesson: CurriculumPackageV27Schema.shape.studentLesson.extend({
    serialEpisode: SerialEpisodeSchema.optional(),
  }),
})
export type CurriculumPackageV28 = z.infer<typeof CurriculumPackageV28Schema>

// 3.0.0: Magazine reading blocks, 4 deterministic SVG concept infographics, sourceCard,
// untested didYouKnowZh bonus card, paper-cut/2 author illustration selection, and adaptive 2-3 practice missions.
export const ConceptDiagramBlockSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    type: z.literal('diagram'),
    kind: z.literal('timeline'),
    titleZh: Text,
    items: z.array(z.strictObject({ label: Text, detail: Text })).min(2).max(6),
  }),
  z.strictObject({
    type: z.literal('diagram'),
    kind: z.literal('compare'),
    titleZh: Text,
    leftTitle: Text,
    rightTitle: Text,
    rows: z.array(z.strictObject({ aspect: Text, left: Text, right: Text })).min(1).max(6),
  }),
  z.strictObject({
    type: z.literal('diagram'),
    kind: z.literal('process'),
    titleZh: Text,
    steps: z.array(z.strictObject({ step: Text, detail: Text.optional() })).min(2).max(6),
  }),
  z.strictObject({
    type: z.literal('diagram'),
    kind: z.literal('stat'),
    titleZh: Text,
    stats: z.array(z.strictObject({
      label: Text,
      value: Text,
      barPercent: z.number().min(0).max(100).optional(),
    })).min(1).max(6),
  }),
])
export type ConceptDiagramBlock = z.infer<typeof ConceptDiagramBlockSchema>

export const ReadingBlockV30Schema = z.union([
  z.strictObject({ type: z.literal('paragraph'), text: Text }),
  z.strictObject({ type: z.literal('dialogue'), speaker: Text, text: Text }),
  z.strictObject({ type: z.literal('notice'), heading: Text.optional(), text: Text }),
  z.strictObject({ type: z.literal('schedule-row'), timeOrStep: Text, event: Text, detail: Text.optional() }),
  z.strictObject({ type: z.literal('subheading'), text: Text }),
  z.strictObject({ type: z.literal('fact-box'), title: Text, items: z.array(Text).min(1).max(5) }),
  z.strictObject({ type: z.literal('quote'), speaker: Text, text: Text, role: Text.optional() }),
  ConceptDiagramBlockSchema,
])
export type ReadingBlockV30 = z.infer<typeof ReadingBlockV30Schema>

export const ReadingSourceCardSchema = z.strictObject({
  title: Text,
  publisher: Text,
  dateLabel: Text.optional(),
})
export type ReadingSourceCard = z.infer<typeof ReadingSourceCardSchema>

export const AuthorIllustrationSelectionSchema = z.strictObject({
  subject: StableId,
  venue: StableId.optional(),
  mood: z.enum(['day', 'dusk', 'night', 'clear']).optional(),
  captionZh: Text.optional(),
})
export type AuthorIllustrationSelection = z.infer<typeof AuthorIllustrationSelectionSchema>

export const PracticeStageV30Schema = z.strictObject({
  id: StableId,
  stage: z.enum(['mission', 'explore', 'challenge', 'apply', 'guided', 'independent', 'cap-transfer', 'production', 'retrieval']),
  missionTagZh: Text.optional(),
  titleZh: Text,
  instructionsZh: Text,
  hintZh: Text.nullable(),
  questions: z.array(QuestionV25Schema).min(1).max(20),
})
export type PracticeStageV30 = z.infer<typeof PracticeStageV30Schema>

export const CurriculumPackageV30Schema = CurriculumPackageV28Schema.extend({
  metadata: CurriculumPackageV28Schema.shape.metadata.extend({ schemaVersion: z.literal('3.0.0') }),
  studentLesson: CurriculumPackageV28Schema.shape.studentLesson.extend({
    reading: CurriculumPackageV28Schema.shape.studentLesson.shape.reading.extend({
      blocks: z.array(ReadingBlockV30Schema).min(1).max(24),
      sourceCard: ReadingSourceCardSchema.nullable().optional(),
      didYouKnowZh: Text.nullable().optional(),
      illustration: AuthorIllustrationSelectionSchema.nullable().optional(),
    }),
    practice: z.array(PracticeStageV30Schema).min(2).max(10),
  }),
})
export type CurriculumPackageV30 = z.infer<typeof CurriculumPackageV30Schema>

/** The one canonical schema used for all newly authored production packages. */
export const CurriculumPackageSchema = CurriculumPackageV30Schema

// Legacy 2.1.0 Schema
export const CurriculumPackageV21Schema = z.strictObject({
  metadata: z.strictObject({
    schemaVersion: z.literal('2.1.0'),
    jobId: StableId,
    childId: StableId,
    weekNumber: z.number().int().positive(),
    grade: z.number().int().min(7).max(9),
    gradeStage: z.enum(['incoming_grade_7', 'grade_7', 'grade_8', 'grade_9']),
    title: Text,
    generatedAt: z.iso.datetime(),
    curriculumVersion: Text,
    promptVersion: Text,
    rubricVersion: Text,
    rendererVersion: Text,
    model: Text,
    inputFingerprint: StableId,
    engineVersion: Text.optional(),
    workerVersion: Text.optional(),
    releaseId: Text.optional(),
  }),
  learnerSnapshot: z.strictObject({
    schoolProgress: Text.nullable(),
    specificInterests: z.array(Text).max(20),
    changedInterests: z.array(Text).max(10),
    avoid: z.array(Text).max(10),
    recentDifficulty: z.enum(['too-easy', 'appropriate', 'too-hard', 'unknown']),
    feedbackSummary: Text,
    recurringMistakes: z.array(Text).max(20),
    reviewDue: z.array(Text).max(30),
  }),
  learningPlan: z.strictObject({
    estimatedMinutes: z.number().int().min(30).max(240),
    difficultyBand: Text,
    targets: z.array(z.strictObject({ id: StableId, domain: z.enum(['vocabulary', 'grammar', 'reading', 'writing', 'review']), description: Text, evidence: z.array(Evidence).min(1), successCriteria: Text })).min(3).max(10),
    prerequisites: z.array(Text).max(12),
    reviewStrategy: z.array(Text).min(1).max(12),
    personalizationStrategy: Text,
    exclusions: z.array(Text).max(12),
  }),
  studentLesson: z.strictObject({
    opening: z.strictObject({ goalsZh: z.array(Text).min(2).max(6), howToUseZh: Text, warmUp: Text }),
    vocabulary: z.array(z.strictObject({ id: StableId, word: Text, partOfSpeech: Text, meaningZh: Text, pronunciationHint: Text.nullable(), exampleEn: Text, exampleZh: Text, status: z.enum(['new', 'review', 'repeated-miss', 'extension']) })).min(7).max(15),
    reading: z.strictObject({
      title: Text,
      contextZh: Text,
      genre: ReadingGenreSchema,
      blocks: z.array(ReadingBlockSchema).min(1).max(20),
      wordCount: z.number().int().min(120).max(900),
      readingTipsZh: z.array(Text).min(1).max(6),
      sourceNote: Text.nullable().optional().default(null),
    }),
    instruction: z.array(z.strictObject({ id: StableId, titleZh: Text, explanationZh: Text, patterns: z.array(Text).min(1).max(8), workedExamples: z.array(z.strictObject({ example: Text, walkthroughZh: Text })).min(2).max(8), commonMistakes: z.array(z.strictObject({ wrong: Text, corrected: Text, whyZh: Text })).min(1).max(6) })).min(1).max(4),
    practice: z.array(z.strictObject({ id: StableId, stage: z.enum(['guided', 'independent', 'cap-transfer', 'production', 'retrieval']), titleZh: Text, instructionsZh: Text, hintZh: Text.nullable(), questions: z.array(QuestionLegacySchema).min(1).max(20) })).min(4).max(10),
    selfCheckZh: z.array(Text).min(2).max(8),
    homework: z.strictObject({ purposeZh: Text, estimatedMinutes: z.number().int().min(5).max(90), questions: z.array(QuestionLegacySchema).min(3).max(20) }),
  }),
  answers: z.array(z.strictObject({ questionId: StableId, answer: Text, acceptedAnswers: z.array(Text), explanationZh: Text, likelyMisconceptionZh: Text.nullable(), followUpZh: Text.nullable() })).min(1),
  parentSummary: z.strictObject({
    focusZh: Text,
    observeZh: z.array(Text).min(1).max(6),
    completionCheckZh: Text,
    personalizationZh: z.array(Text).min(1).max(6).optional(),
  }),
  trackingDelta: z.strictObject({
    introducedVocabularyIds: z.array(StableId),
    reviewedVocabularyIds: z.array(StableId),
    grammarTargets: z.array(StableId),
    readingTargets: z.array(StableId),
    hypothesesToVerify: z.array(Text).min(1).max(12),
    nextReviewCandidates: z.array(Text).min(1).max(20),
  }),
  qualityEvidence: z.strictObject({
    feedbackApplied: z.array(Text).min(1),
    improvementComparedToPrevious: z.array(Text).min(1).max(8),
    criticalChecks: z.array(z.strictObject({ id: StableId, passed: z.boolean(), evidence: Text })).min(1),
    criticFindings: z.array(z.strictObject({ dimension: StableId, severity: z.enum(['info', 'warning', 'critical']), finding: Text, resolution: Text.nullable() })),
  }),
})

// Legacy 2.0.0 Schema
export const CurriculumPackageV20Schema = z.strictObject({
  metadata: z.strictObject({
    schemaVersion: z.literal('2.0.0'),
    jobId: StableId,
    childId: StableId,
    weekNumber: z.number().int().positive(),
    grade: z.number().int().min(7).max(9),
    gradeStage: z.enum(['incoming_grade_7', 'grade_7', 'grade_8', 'grade_9']),
    title: Text,
    generatedAt: z.iso.datetime(),
    curriculumVersion: Text,
    promptVersion: Text,
    rubricVersion: Text,
    rendererVersion: Text,
    model: Text,
    inputFingerprint: StableId,
    engineVersion: Text.optional(),
    workerVersion: Text.optional(),
    releaseId: Text.optional(),
  }),
  learnerSnapshot: z.strictObject({
    schoolProgress: Text.nullable(),
    specificInterests: z.array(Text).max(20),
    changedInterests: z.array(Text).max(10),
    avoid: z.array(Text).max(10),
    recentDifficulty: z.enum(['too-easy', 'appropriate', 'too-hard', 'unknown']),
    feedbackSummary: Text,
    recurringMistakes: z.array(Text).max(20),
    reviewDue: z.array(Text).max(30),
  }),
  learningPlan: z.strictObject({
    estimatedMinutes: z.number().int().min(30).max(240),
    difficultyBand: Text,
    targets: z.array(z.strictObject({ id: StableId, domain: z.enum(['vocabulary', 'grammar', 'reading', 'writing', 'review']), description: Text, evidence: z.array(Evidence).min(1), successCriteria: Text })).min(3).max(10),
    prerequisites: z.array(Text).max(12),
    reviewStrategy: z.array(Text).min(1).max(12),
    personalizationStrategy: Text,
    exclusions: z.array(Text).max(12),
  }),
  studentLesson: z.strictObject({
    opening: z.strictObject({ goalsZh: z.array(Text).min(2).max(6), howToUseZh: Text, warmUp: Text }),
    vocabulary: z.array(z.strictObject({ id: StableId, word: Text, partOfSpeech: Text, meaningZh: Text, pronunciationHint: Text.nullable(), exampleEn: Text, exampleZh: Text, status: z.enum(['new', 'review', 'repeated-miss', 'extension']) })).min(7).max(15),
    reading: z.strictObject({ title: Text, contextZh: Text, paragraphs: z.array(Text).min(3).max(12), wordCount: z.number().int().min(120).max(900), readingTipsZh: z.array(Text).min(1).max(6), sourceNote: Text.nullable().optional().default(null) }),
    instruction: z.array(z.strictObject({ id: StableId, titleZh: Text, explanationZh: Text, patterns: z.array(Text).min(1).max(8), workedExamples: z.array(z.strictObject({ example: Text, walkthroughZh: Text })).min(2).max(8), commonMistakes: z.array(z.strictObject({ wrong: Text, corrected: Text, whyZh: Text })).min(1).max(6) })).min(1).max(4),
    practice: z.array(z.strictObject({ id: StableId, stage: z.enum(['guided', 'independent', 'cap-transfer', 'production', 'retrieval']), titleZh: Text, instructionsZh: Text, hintZh: Text.nullable(), questions: z.array(QuestionLegacySchema).min(1).max(20) })).min(4).max(10),
    selfCheckZh: z.array(Text).min(2).max(8),
    homework: z.strictObject({ purposeZh: Text, estimatedMinutes: z.number().int().min(5).max(90), questions: z.array(QuestionLegacySchema).min(3).max(20) }),
  }),
  answers: z.array(z.strictObject({ questionId: StableId, answer: Text, acceptedAnswers: z.array(Text), explanationZh: Text, likelyMisconceptionZh: Text.nullable(), followUpZh: Text.nullable() })).min(1),
  parentSummary: z.strictObject({
    focusZh: Text,
    observeZh: z.array(Text).min(1).max(6),
    completionCheckZh: Text,
    personalizationZh: z.array(Text).min(1).max(6).optional(),
  }),
  trackingDelta: z.strictObject({
    introducedVocabularyIds: z.array(StableId),
    reviewedVocabularyIds: z.array(StableId),
    grammarTargets: z.array(StableId),
    readingTargets: z.array(StableId),
    hypothesesToVerify: z.array(Text).min(1).max(12),
    nextReviewCandidates: z.array(Text).min(1).max(20),
  }),
  qualityEvidence: z.strictObject({
    feedbackApplied: z.array(Text).min(1),
    improvementComparedToPrevious: z.array(Text).min(1).max(8),
    criticalChecks: z.array(z.strictObject({ id: StableId, passed: z.boolean(), evidence: Text })).min(1),
    criticFindings: z.array(z.strictObject({ dimension: StableId, severity: z.enum(['info', 'warning', 'critical']), finding: Text, resolution: Text.nullable() })),
  }),
})

export type CurriculumPackageV26 = z.infer<typeof CurriculumPackageV26Schema>
export type CurriculumPackageV25 = z.infer<typeof CurriculumPackageV25Schema>
export type CurriculumPackageV24 = z.infer<typeof CurriculumPackageV24Schema>
export type CurriculumPackageV23 = z.infer<typeof CurriculumPackageV23Schema>
export type CurriculumPackageV22 = z.infer<typeof CurriculumPackageV22Schema>
export type CurriculumPackage = CurriculumPackageV30 | CurriculumPackageV28 | CurriculumPackageV26 | CurriculumPackageV25 | CurriculumPackageV24 | CurriculumPackageV23 | CurriculumPackageV22
export type CurriculumPackageV21 = z.infer<typeof CurriculumPackageV21Schema>
export type CurriculumPackageV20 = z.infer<typeof CurriculumPackageV20Schema>
export type CurriculumQuestionV25 = z.infer<typeof QuestionV25Schema>
export type CurriculumQuestionV24 = z.infer<typeof QuestionV24Schema>
export type CurriculumQuestionLegacy = z.infer<typeof QuestionLegacySchema>
export type CurriculumQuestion = CurriculumQuestionV25 | CurriculumQuestionV24 | (CurriculumQuestionLegacy & { responseLayout?: undefined })

export function upgradeV23ToV24(pkg: CurriculumPackageV23): CurriculumPackageV24 {
  return {
    ...pkg,
    metadata: {
      ...pkg.metadata,
      schemaVersion: '2.4.0',
    },
    studentLesson: {
      ...pkg.studentLesson,
      practice: pkg.studentLesson.practice.map((sec) => ({
        ...sec,
        questions: sec.questions.map((q) => ({ ...q })),
      })),
      homework: {
        ...pkg.studentLesson.homework,
        questions: pkg.studentLesson.homework.questions.map((q) => ({ ...q })),
      },
    },
  }
}

export function upgradeV24ToV25(pkg: CurriculumPackageV24): CurriculumPackageV25 {
  return {
    ...pkg,
    metadata: {
      ...pkg.metadata,
      schemaVersion: '2.5.0',
    },
    studentLesson: {
      ...pkg.studentLesson,
      practice: pkg.studentLesson.practice.map((sec) => ({
        ...sec,
        questions: sec.questions.map((q) => ({ ...q })),
      })),
      homework: {
        ...pkg.studentLesson.homework,
        questions: pkg.studentLesson.homework.questions.map((q) => ({ ...q })),
      },
    },
    answers: pkg.answers.map((ans) => ({ ...ans })),
  }
}

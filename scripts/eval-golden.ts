#!/usr/bin/env tsx
/**
 * PaperBond Pipeline 2.0 — 8-Persona Golden Evaluation & Regression Harness (`pnpm eval:golden`).
 *
 * Strictly deterministic machine checks over the real production bundle, illustrations,
 * infographics, Stage 1 Planner S3/Serial prompts, and Schema 3.0.0 contract.
 * Never fabricates LLM outputs or mock evaluation scores.
 *
 * Usage:
 *   pnpm eval:golden         # run deterministic regression gates
 *   pnpm eval:golden --live  # also print live Codex CLI command for human-supervised A/B evaluation
 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import {
  CURRENT_ENGINE_MANIFEST,
  capRuntimeMetadata,
  validateCurriculumPackage,
  auditCurriculumPackage,
  auditCurriculumPackageForFinisher,
} from '../packages/generator/src/index.js'
import {
  VALID_ILLUSTRATION_SUBJECTS,
  illustrationUrl,
  selectIllustration,
} from '../packages/illustrations/selector.mjs'
import { teenSubjectIds } from '../packages/illustrations/teen-pack.mjs'
import { renderConceptDiagramSvg } from '../packages/illustrations/infographics.mjs'
import { buildPacketPlanningPrompt } from '../packages/worker/src/packet-planning.js'
import { filterBundleQualityProfiles } from '../packages/worker/src/authoring-context.js'
import { validatePublicResearchBrief } from '../packages/worker/src/local-codex-authoring.js'

const REPO_ROOT = resolve(import.meta.dirname, '..')

interface CheckResult {
  id: string
  passed: boolean
  detail: string
}

interface GoldenPersona {
  id: string
  grade: number
  label: string
  subject: string
  venue?: string
  diagramKind?: 'timeline' | 'compare' | 'process' | 'stat'
  context: Record<string, unknown>
}

const PERSONAS: GoldenPersona[] = [
  {
    id: 'P1_g7_basketball',
    grade: 7,
    label: 'G7 Basketball / Curry & Shohei',
    subject: 'three_pointer',
    venue: 'hoop',
    diagramKind: 'compare',
    context: {
      child: { grade: 7, preferences: { interests: ['basketball', 'Steph Curry', 'Shohei Ohtani'] } },
      profile: { grade: 7, weekly_minutes: 45, baseline_level: 'A2_basic' },
    },
  },
  {
    id: 'P2_g8_anime_ep1',
    grade: 8,
    label: 'G8 Anime / Shinkai (Serial EP.01)',
    subject: 'anime_desk',
    venue: 'studio',
    diagramKind: 'process',
    context: {
      child: { grade: 8, reading_mode: 'serial', preferences: { interests: ['anime', 'Makoto Shinkai', 'manga'] } },
      profile: { grade: 8, weekly_minutes: 50, baseline_level: 'A2_basic' },
      serialContext: { readingMode: 'serial', examSprintPaused: false, active: true, nextEpisodeNumber: 1, totalEpisodes: 3, arc: null },
    },
  },
  {
    id: 'P3_g8_synth_ep2',
    grade: 8,
    label: 'G8 K-pop & Synth Producer (Serial EP.02 vocab recycle)',
    subject: 'synth',
    venue: 'stage',
    diagramKind: 'timeline',
    context: {
      child: { grade: 8, reading_mode: 'serial', preferences: { interests: ['K-pop', 'synth production'] } },
      profile: { grade: 8, weekly_minutes: 50, baseline_level: 'B1_intermediate' },
      serialContext: {
        readingMode: 'serial',
        examSprintPaused: false,
        active: true,
        nextEpisodeNumber: 2,
        totalEpisodes: 3,
        arc: {
          id: 'arc-synth-golden',
          titleZh: '為什麼這首副歌這麼抓耳',
          premiseZh: '拆解流行歌編曲背後的聲音設計',
          currentEpisode: 1,
          continuitySummary: [{ episode: 1, summary: '發現製作人常在副歌前抽掉鼓聲製造反差。' }],
          pendingChoiceId: 'branch-layers',
          pendingChoiceLabelZh: '看製作人怎麼疊合成器層次',
          previousVocabulary: ['tempo', 'contrast', 'chorus'],
        },
      },
    },
  },
  {
    id: 'P4_g9_cap_s3_feedback',
    grade: 9,
    label: 'G9 Exam Sprint + S3 Study Desk incorrect & open_review',
    subject: 'coding_screen',
    venue: 'lab',
    diagramKind: 'stat',
    context: {
      child: { grade: 9, preferences: { interests: ['coding', 'AI tools'] } },
      profile: { grade: 9, weekly_minutes: 40, baseline_level: 'B1_intermediate' },
      learningMemory: {
        studentPerformanceEvidence: {
          projectionVersion: 'student-performance-v1',
          recentSubmissions: [{ materialId: 'mat-golden-4', counts: { correct: 3, incorrect: 1, unanswered: 0, ungraded: 1 } }],
          items: [
            {
              questionId: 'C1',
              status: 'incorrect',
              promptNote: 'Infer why the engineer paused the batch.',
              responseNote: 'GOLDEN_PRIVATE_WRONG_ANSWER',
              canonicalAnswerNote: 'GOLDEN_CANONICAL_SECRET',
              skillClassification: 'local_inference',
            },
            {
              questionId: 'O1',
              status: 'open_review',
              responseNote: 'GOLDEN_PRIVATE_OPEN_REFLECTION',
              gradingBasis: 'ungraded',
            },
          ],
          unansweredMeaning: 'completion_only_not_incorrect',
          ungradedMeaning: 'not_assessed_not_incorrect',
          masteryInference: 'none',
        },
      },
    },
  },
  {
    id: 'P5_g7_esports',
    grade: 7,
    label: 'G7 Minecraft & Esports Strategy',
    subject: 'esports',
    venue: 'studio',
    context: {
      child: { grade: 7, preferences: { interests: ['esports', 'Minecraft', 'game design'] } },
      profile: { grade: 7, weekly_minutes: 40, baseline_level: 'A2_basic' },
    },
  },
  {
    id: 'P6_g8_boba_night_market',
    grade: 8,
    label: 'G8 Taiwan Boba & Night Market Culture',
    subject: 'boba',
    venue: 'street',
    context: {
      child: { grade: 8, preferences: { interests: ['boba tea', 'night market', 'Taiwan food'] } },
      profile: { grade: 8, weekly_minutes: 45, baseline_level: 'A2_basic' },
    },
  },
  {
    id: 'P7_g9_dance_ep3',
    grade: 9,
    label: 'G9 Street Dance & Sneakers (Serial EP.03 finale)',
    subject: 'street_dance',
    venue: 'stage',
    context: {
      child: { grade: 9, reading_mode: 'serial', preferences: { interests: ['street dance', 'sneakers'] } },
      profile: { grade: 9, weekly_minutes: 50, baseline_level: 'B1_intermediate' },
      serialContext: {
        readingMode: 'serial',
        examSprintPaused: false,
        active: true,
        nextEpisodeNumber: 3,
        totalEpisodes: 3,
        arc: {
          id: 'arc-dance-golden',
          titleZh: '地板動作裡的摩擦力物理',
          premiseZh: '從街舞旋轉與球鞋大底看力學設計',
          currentEpisode: 2,
          continuitySummary: [
            { episode: 1, summary: '觀察鞋底橡膠紋路如何影響急停。' },
            { episode: 2, summary: '比較木地板與戶外地坪的摩擦力差異。' },
          ],
          pendingChoiceId: null,
          pendingChoiceLabelZh: null,
          previousVocabulary: ['friction', 'grip', 'balance'],
        },
      },
    },
  },
  {
    id: 'P8_g7_skate_unanswered',
    grade: 7,
    label: 'G7 Skateboarding & Podcast (S3 unanswered-only completion)',
    subject: 'skate_ramp',
    venue: 'park',
    context: {
      child: { grade: 7, preferences: { interests: ['skateboarding', 'podcasts'] } },
      profile: { grade: 7, weekly_minutes: 35, baseline_level: 'A2_basic' },
      learningMemory: {
        studentPerformanceEvidence: {
          projectionVersion: 'student-performance-v1',
          recentSubmissions: [{ materialId: 'mat-golden-8', counts: { correct: 2, incorrect: 0, unanswered: 2, ungraded: 0 } }],
          items: [],
          unansweredMeaning: 'completion_only_not_incorrect',
          ungradedMeaning: 'not_assessed_not_incorrect',
          masteryInference: 'none',
        },
      },
    },
  },
]

function makeCanonicalV30Sample() {
  const precedent = 'cap-ea8d068eb1d8'
  const blocks = [
    { type: 'subheading' as const, text: 'The Swish-Only Rule' },
    {
      type: 'paragraph' as const,
      text: 'Before tip-off, Steph Curry counts only clean swishes during his warmup drill. Rim bounces score zero. A clean swish forces every shooter to repeat the same calm balance, high elbow lift, and soft wrist release under pressure. When a basketball drops straight down into the hoop from a steeper angle, the circular opening looks wider to the ball than a flat line drive does. Coaches track practice arcs closely because even a small shift in launch angle changes how much room the ball has to clear the front rim and drop softly through the net during late fourth-quarter possessions against aggressive perimeter defenders.',
    },
    { type: 'fact-box' as const, title: 'Warmup Numbers', items: ['Clean swishes count as 1', 'High arc widens entry room'] },
    {
      type: 'diagram' as const,
      kind: 'compare' as const,
      titleZh: '平射 vs 高弧度',
      leftTitle: '平射',
      rightTitle: '高弧度',
      rows: [{ aspect: '進框角度', left: '較窄', right: '較寬容' }],
    },
  ]
  return {
    metadata: {
      schemaVersion: '3.0.0' as const,
      jobId: 'job-golden-v30',
      childId: 'child-golden-v30',
      weekNumber: 2,
      grade: 7,
      gradeStage: 'grade_7' as const,
      title: 'Why Only Swishes Count',
      generatedAt: '2026-12-22T00:00:00.000Z',
      curriculumVersion: 'curriculum/3.0.0',
      promptVersion: `prompt/${CURRENT_ENGINE_MANIFEST.prompt}`,
      rubricVersion: 'rubric/3.0.0',
      rendererVersion: CURRENT_ENGINE_MANIFEST.pdfRenderer,
      model: 'gpt-6.3',
      inputFingerprint: 'fp-golden-001',
      engineVersion: CURRENT_ENGINE_MANIFEST.engine,
      workerVersion: CURRENT_ENGINE_MANIFEST.worker,
      releaseId: CURRENT_ENGINE_MANIFEST.releaseId,
    },
    learnerSnapshot: {
      schoolProgress: '一般現在式',
      specificInterests: ['basketball', 'Steph Curry'],
      changedInterests: [],
      avoid: [],
      recentDifficulty: 'appropriate' as const,
      feedbackSummary: '孩子喜歡運動背後的真實數字。',
      recurringMistakes: [],
      reviewDue: [],
    },
    learningPlan: {
      estimatedMinutes: 40,
      difficultyBand: '國一適中',
      targets: [
        { id: 't-read', domain: 'reading' as const, description: '抓出對比與推論', evidence: [{ source: 'curriculum' as const, detail: 'reading' }], successCriteria: '指出原文線索' },
        { id: 't-vocab', domain: 'vocabulary' as const, description: '語境理解片語', evidence: [{ source: 'curriculum' as const, detail: 'vocab' }], successCriteria: '正確選詞' },
        { id: 't-gram', domain: 'grammar' as const, description: '一般現在式規則', evidence: [{ source: 'curriculum' as const, detail: 'grammar' }], successCriteria: '寫出完整句' },
      ],
      prerequisites: [],
      reviewStrategy: ['搭配詞情境提取'],
      personalizationStrategy: '以真實籃球投籃弧度承載閱讀推論。',
      exclusions: [],
    },
    grounding: {
      topic: 'Steph Curry high-arc shooting',
      knowledgeType: 'concept' as const,
      temporalMode: 'evergreen' as const,
      researchedAt: '2026-12-22T00:00:00.000Z',
      sources: [{ id: 'src-1', url: 'https://example.com/curry-arc', title: 'Shooting Arc Basics', publisher: 'Sports Science Desk', accessedAt: '2026-12-22T00:00:00.000Z' }],
      facts: [{ id: 'f-1', text: 'A higher entry angle widens the effective rim target for a basketball.', sourceIds: ['src-1'], classification: 'fact' as const }],
      claims: [{ id: 'c-1', factIds: ['f-1'], location: 'studentLesson.reading.blocks.1.text', text: 'the circular opening looks wider to the ball than a flat line drive does.' }],
    },
    studentLesson: {
      opening: { goalsZh: ['看懂投籃對比圖表', '用原文證據回答推論'], howToUseZh: '先讀文章，再點生字聽發音。', activity: { type: 'direct-reading' as const } },
      vocabulary: [
        { id: 'v1', word: 'tip-off', partOfSpeech: 'n.', meaningZh: '跳球開賽', pronunciationHint: 'ˈtɪp.ɔːf', exampleEn: 'Fans cheered before tip-off.', exampleZh: '觀眾在開賽前歡呼。', status: 'new' as const },
      ],
      reading: {
        title: 'Why Only Swishes Count',
        contextZh: 'NBA 球星如何在練習中磨練三分球弧度。',
        genre: 'article' as const,
        blocks,
        wordCount: 108,
        readingTipsZh: ['先看圖表標題再回頭讀段落。'],
        sourceCard: { title: 'Shooting Arc Basics', publisher: 'Sports Science Desk', dateLabel: '2026' },
        didYouKnowZh: '弧度越高，球看到籃框的「有效直徑」就越寬。',
        illustration: { subject: 'three_pointer', venue: 'hoop', mood: 'dusk' },
      },
      instruction: [
        { id: 'inst-1', titleZh: '讀懂關鍵對比', blocks: [{ type: 'prose' as const, textZh: '一般現在式描述球員常態性的訓練規則：He counts only clean swishes.' }] },
      ],
      practice: [
        {
          id: 'm-1',
          stage: 'mission' as const,
          missionTagZh: '任務 1',
          titleZh: '從數據看關鍵',
          instructionsZh: '根據文章與圖表作答。',
          hintZh: null,
          questions: [
            { id: 'Q1', targetIds: ['t-read'], itemType: 'inference' as const, prompt: 'Why does a higher arc help?', options: ['It widens the target from above.', 'It makes the ball heavier.', 'It lowers the rim.', 'It pauses the clock.'], writingLines: 0, difficulty: 'on-level' as const },
            { id: 'Q2', targetIds: ['t-vocab'], itemType: 'context-clue' as const, prompt: 'In the warmup rule, what counts as one point?', options: ['A clean swish.', 'A rim bounce.', 'A free pass.', 'A timeout.'], writingLines: 0, difficulty: 'supported' as const },
          ],
        },
        {
          id: 'm-2',
          stage: 'apply' as const,
          missionTagZh: '任務 2',
          titleZh: '換你寫一句',
          instructionsZh: '用一般現在式寫下一個訓練規則。',
          hintZh: null,
          questions: [
            { id: 'Q3', targetIds: ['t-gram'], itemType: 'sentence-production' as const, prompt: 'Write one rule for your own practice.', writingLines: 2, difficulty: 'on-level' as const },
            { id: 'Q4', targetIds: ['t-read'], itemType: 'detail' as const, prompt: 'Which shot type scores zero points during the warmup drill?', options: ['A rim bounce.', 'A clean swish.', 'A high arc shot.', 'A corner three.'], writingLines: 0, difficulty: 'supported' as const },
          ],
        },
      ],
      selfCheckZh: ['我看懂圖表', '我能寫出一句練習規則'],
      homework: {
        purposeZh: '隔天用英文描述一個規律。',
        estimatedMinutes: 10,
        questions: [
          { id: 'H1', targetIds: ['t-gram'], itemType: 'short-response' as const, prompt: 'Describe one habit you practice daily.', writingLines: 2, difficulty: 'on-level' as const },
          { id: 'H2', targetIds: ['t-read'], itemType: 'short-response' as const, prompt: 'Why might a flat shot bounce out?', writingLines: 2, difficulty: 'on-level' as const },
          { id: 'H3', targetIds: ['t-vocab'], itemType: 'short-response' as const, prompt: 'Use tip-off in a short sentence.', writingLines: 2, difficulty: 'on-level' as const },
        ],
      },
      childToParentQuiz: {
        questionZh: '熱身時怎麼樣才算進一球？',
        optionsZh: ['空心進框', '彈框兩下', '擦板進框'],
        correctIndex: 0,
        funFactZh: '這個規則能強迫射手調整出更穩定的高弧度。',
      },
    },
    answers: ['Q1', 'Q2', 'Q3', 'Q4', 'H1', 'H2', 'H3'].map((questionId) => ({
      questionId,
      answer: questionId === 'Q1' || questionId === 'Q2' || questionId === 'Q4' ? 'A' : 'Sample answer grounded in the passage.',
      acceptedAnswers: [],
      explanationZh: '答案直接對應原文與圖表線索。',
      likelyMisconceptionZh: null,
      followUpZh: null,
    })),
    parentSummary: {
      focusZh: '高弧度數據推論與一般現在式',
      observeZh: ['能搭配圖表回查文章線索'],
      completionCheckZh: '確認 2 個任務與作業完成。',
      personalizationZh: ['配合孩子喜歡的籃球主題，加入數據資訊圖。'],
    },
    parentConversationStarterZh: '如果投籃弧度變高籃框就變大，那為什麼大家不全部丟超高球？',
    trackingDelta: {
      introducedVocabularyIds: ['v1'],
      reviewedVocabularyIds: [],
      exposedGrammarTargetIds: [],
      exposedReadingTargetIds: [],
      exposedCommunicationFunctionIds: [],
      hypothesesToVerify: ['圖表搭配閱讀能提升完成率'],
      nextReviewCandidates: ['tip-off'],
    },
    qualityEvidence: {
      feedbackApplied: ['加入資訊圖提升可讀性'],
      improvementComparedToPrevious: ['改用 2 關自適應任務與雜誌式排版'],
      precedentRefs: [precedent],
      criticalChecks: [
        { id: 'cap-provenance', passed: true, evidence: JSON.stringify(capRuntimeMetadata()) },
        { id: 'reader-pull', passed: true, evidence: 'Before tip-off, Steph Curry counts only clean swishes during his warmup drill.' },
        {
          id: 'model-quality-profile',
          passed: true,
          evidence: `actualModel=gpt-6.3 | resolvedQualityProfile=gpt-editorial | qualityProfileVersion=${CURRENT_ENGINE_MANIFEST.qualityProfile} | engineVersion=${CURRENT_ENGINE_MANIFEST.engine}`,
        },
        {
          id: 'cap-plan:Q1',
          passed: true,
          evidence: JSON.stringify({
            learningObjective: 'infer shooting arc advantage',
            primarySkill: 'local_inference',
            secondarySkills: ['detail'],
            genre: 'article_informational',
            targetLanguageDifficulty: 'A2_basic',
            targetCognitiveDepth: 'D2_single_step_inference',
            evidenceMode: 'text_only',
            evidenceSpan: 'cross_sentence_local',
            evidenceScope: 'primary_reading',
            precedentRefs: [precedent],
            precedentMode: 'anchor',
            borrowedDesignPrinciples: ['compare two conditions from text'],
            distractorStrategies: ['unsupported_world_knowledge'],
            evidenceAnchors: [{ location: 'studentLesson.reading.blocks.1.text', anchorText: 'the circular opening looks wider to the ball' }],
            reasoningOperations: ['comparison'],
            intentionalRecall: false,
            noPrecedentReason: null,
          }),
        },
        {
          id: 'cap-plan:Q2',
          passed: true,
          evidence: JSON.stringify({
            learningObjective: 'identify warmup scoring rule from fact box',
            primarySkill: 'detail',
            secondarySkills: ['vocabulary_in_context'],
            genre: 'article_informational',
            targetLanguageDifficulty: 'A2_basic',
            targetCognitiveDepth: 'D1_recall_locate',
            evidenceMode: 'text_only',
            evidenceSpan: 'single_sentence',
            evidenceScope: 'primary_reading',
            precedentRefs: [precedent],
            precedentMode: 'anchor',
            borrowedDesignPrinciples: ['locate exact condition'],
            distractorStrategies: ['unsupported_world_knowledge'],
            evidenceAnchors: [
              { location: 'studentLesson.reading.blocks.2.items.0', anchorText: 'Clean swishes count as 1' },
              { location: 'studentLesson.reading.blocks.3.rows.0.right', anchorText: '較寬容' },
            ],
            reasoningOperations: ['locate_rule'],
            intentionalRecall: false,
            noPrecedentReason: null,
          }),
        },
        {
          id: 'cap-plan:Q4',
          passed: true,
          evidence: JSON.stringify({
            learningObjective: 'verify zero-point warmup condition',
            primarySkill: 'detail',
            secondarySkills: ['information_integration'],
            genre: 'article_informational',
            targetLanguageDifficulty: 'A2_basic',
            targetCognitiveDepth: 'D1_recall_locate',
            evidenceMode: 'text_only',
            evidenceSpan: 'single_sentence',
            evidenceScope: 'primary_reading',
            precedentRefs: [precedent],
            precedentMode: 'anchor',
            borrowedDesignPrinciples: ['match negated rule in passage'],
            distractorStrategies: ['unsupported_world_knowledge'],
            evidenceAnchors: [{ location: 'studentLesson.reading.blocks.1.text', anchorText: 'Rim bounces score zero.' }],
            reasoningOperations: ['locate_rule'],
            intentionalRecall: false,
            noPrecedentReason: null,
          }),
        },
        { id: 'evidence-boundary', passed: true, evidence: 'All reading items anchor directly to reading.blocks incl. fact-box and diagram.' },
        { id: 'answer-entailment', passed: true, evidence: 'All keys match exact grounded passage facts.' },
        { id: 'lexical-integrity', passed: true, evidence: 'Anchored lexis and zero bare bilingual lookup.' },
        { id: 'task-topology', passed: true, evidence: '2 adaptive missions cover targets without mechanical tax.' },
        { id: 'level-calibration', passed: true, evidence: 'Aligned to grade 7 A2_basic baseline.' },
      ],
      criticFindings: [],
    },
  }
}

async function main() {
  const checks: CheckResult[] = []

  // 1. Bundle Diet Gate (2.16.0 monolith vs current 3.2.0-prod)
  const frozen216 = await readFile(resolve(REPO_ROOT, 'packages/generator/bundles/2.16.0-production-authoring-bundle.md'), 'utf8')
  const currentBundle = await readFile(resolve(REPO_ROOT, 'packages/generator/bundles/production-authoring-bundle.md'), 'utf8')
  const authorFiltered = filterBundleQualityProfiles(currentBundle, 'gpt-6.3')
  const totalReduction = ((frozen216.length - currentBundle.length) / frozen216.length) * 100
  const authorReduction = ((frozen216.length - authorFiltered.length) / frozen216.length) * 100
  const currentSha = createHash('sha256').update(currentBundle).digest('hex')
  checks.push({
    id: 'bundle-diet',
    passed: currentBundle.length <= 35_000 && totalReduction >= 65 && authorReduction >= 65,
    detail: `2.16.0=${frozen216.length} -> ${CURRENT_ENGINE_MANIFEST.prompt}-prod=${currentBundle.length} (${totalReduction.toFixed(1)}% smaller) | author-filtered=${authorFiltered.length} (${authorReduction.toFixed(1)}% smaller) | sha=${currentSha.slice(0, 12)}`,
  })

  // 2. Illustration paper-cut/2.1 catalog & all 8 persona teen subjects
  const totalSubjects = Object.keys(VALID_ILLUSTRATION_SUBJECTS).length
  const teenCount = teenSubjectIds.length
  let teenPass = true
  const failedSubjects: string[] = []
  for (const p of PERSONAS) {
    const recipe = selectIllustration({
      metadata: { rendererVersion: '2.1.0', schemaVersion: '3.0.0', jobId: p.id, weekNumber: 1 },
      studentLesson: {
        reading: {
          title: p.label,
          contextZh: p.label,
          illustration: { subject: p.subject, ...(p.venue ? { venue: p.venue } : {}) },
        },
      },
    })
    const url = illustrationUrl(recipe)
    if (!recipe || recipe.version !== 'paper-cut/2.1' || !url?.startsWith('data:image/svg+xml')) {
      teenPass = false
      failedSubjects.push(p.subject)
    }
  }
  const homonymRecipe = selectIllustration({
    metadata: { rendererVersion: '2.1.0', schemaVersion: '3.0.0', jobId: 'homonym', weekNumber: 1 },
    studentLesson: { reading: { title: 'How MLB Pitchers Train', contextZh: '投手如何訓練控制球速' } },
  })
  const homonymOk = homonymRecipe?.subject !== 'train'
  checks.push({
    id: 'illustration-v21',
    passed: totalSubjects === 146 && teenCount === 18 && teenPass && homonymOk,
    detail: `catalog=${totalSubjects} (128 classic + ${teenCount} teen) | 8/8 personas=${teenPass ? 'OK' : `FAIL(${failedSubjects.join(',')})`} | homonym(train)=${homonymOk ? 'OK' : 'FAIL'}`,
  })

  // 3. Concept Infographics SVG (4 types + XSS escape)
  const diagramPayloads = [
    { type: 'diagram', kind: 'timeline', titleZh: '演進<script>alert(1)</script>', items: [{ label: '2015', detail: '第一步' }] },
    { type: 'diagram', kind: 'compare', titleZh: '對比', leftTitle: 'A', rightTitle: 'B', rows: [{ aspect: '角度', left: '平', right: '高' }] },
    { type: 'diagram', kind: 'process', titleZh: '流程', steps: [{ step: '讀', detail: '先讀文章' }, { step: '練', detail: '完成任務' }] },
    { type: 'diagram', kind: 'stat', titleZh: '數據', stats: [{ label: '命中率', value: '80%', barPercent: 80 }] },
  ]
  const diagramOk = diagramPayloads.every((d) => {
    const svg = renderConceptDiagramSvg(d)
    return svg.startsWith('<svg') && !svg.includes('<script>')
  })
  checks.push({
    id: 'concept-infographics',
    passed: diagramOk,
    detail: diagramOk ? '4/4 kinds render grayscale-safe SVG & escape XSS' : 'One or more diagram SVGs failed',
  })

  // 4. Stage 1 Planner S3 Study Desk & 3-Episode Serial Arc gates across all 8 personas
  let plannerOk = true
  const plannerErrors: string[] = []
  for (const p of PERSONAS) {
    const prompt = buildPacketPlanningPrompt(p.context, 'Verified public grounding fact.')
    if (!prompt.includes('hookPitch') || !prompt.includes('wtfFact')) {
      plannerOk = false
      plannerErrors.push(`${p.id}:missing-hook-gate`)
    }
    if (p.id === 'P3_g8_synth_ep2' && (!prompt.includes('EP.02/03') || !prompt.includes('previousVocabulary') || !prompt.includes('看製作人怎麼疊合成器層次'))) {
      plannerOk = false
      plannerErrors.push(`${p.id}:missing-ep2-recycle`)
    }
    if (p.id === 'P4_g9_cap_s3_feedback') {
      if (!prompt.includes('studentPerformanceGuidance') || !prompt.includes('openReviewItems') || !prompt.includes('NEVER classify them as mistakes')) {
        plannerOk = false
        plannerErrors.push(`${p.id}:missing-s3-guidance`)
      }
      try {
        validatePublicResearchBrief({ queries: ['GOLDEN_PRIVATE_WRONG_ANSWER'], topicSummary: 'Coding' }, p.context)
        plannerOk = false
        plannerErrors.push(`${p.id}:privacy-leak-not-blocked`)
      } catch (err) {
        if (!(err instanceof Error) || !err.message.includes('PRIVATE_DATA')) {
          plannerOk = false
          plannerErrors.push(`${p.id}:unexpected-privacy-error`)
        }
      }
    }
    if (p.id === 'P7_g9_dance_ep3' && !prompt.includes('EP.03/03')) {
      plannerOk = false
      plannerErrors.push(`${p.id}:missing-ep3-finale`)
    }
    if (p.id === 'P8_g7_skate_unanswered' && !prompt.includes('completion_only_not_incorrect')) {
      plannerOk = false
      plannerErrors.push(`${p.id}:missing-unanswered-rule`)
    }
  }
  checks.push({
    id: 'planner-8-personas',
    passed: plannerOk,
    detail: plannerOk ? '8/8 personas pass hook/wtf, S3 privacy+guidance & EP.01-03 continuity' : plannerErrors.join('; '),
  })

  // 5. Schema 3.0.0 canonical validation + adaptive 2-mission practice + audit
  const sample = makeCanonicalV30Sample()
  let schemaDetail = ''
  let schemaOk = false
  try {
    const validated = validateCurriculumPackage(sample)
    if (!validated.success) {
      schemaDetail = JSON.stringify(validated.issues).slice(0, 180)
    } else {
      const audit = auditCurriculumPackage(validated.curriculumPackage)
      const finisherAudit = auditCurriculumPackageForFinisher(validated.curriculumPackage)
      const blocking = audit.findings.filter((f) => f.severity === 'critical')
      const finisherBlocking = finisherAudit.findings.filter((f) => f.severity === 'critical')
      schemaOk = audit.passed && finisherAudit.passed && blocking.length === 0 && finisherBlocking.length === 0
      schemaDetail = `schema=3.0.0 missions=${validated.curriculumPackage.studentLesson.practice.length} auditCritical=${blocking.length} finisherCritical=${finisherBlocking.length}`
    }
  } catch (err) {
    schemaDetail = err instanceof Error ? err.message : String(err)
  }
  checks.push({ id: 'schema-v30-canonical', passed: schemaOk, detail: schemaDetail })

  console.log(`\n=== PaperBond Golden Eval (${CURRENT_ENGINE_MANIFEST.releaseId} / prompt ${CURRENT_ENGINE_MANIFEST.prompt} / renderer ${CURRENT_ENGINE_MANIFEST.pdfRenderer}) ===`)
  for (const c of checks) {
    console.log(`${c.passed ? '[PASS]' : '[FAIL]'} ${c.id.padEnd(22)} ${c.detail}`)
  }

  if (process.argv.includes('--live')) {
    console.log('\nLive Codex evaluation command (run manually when authenticated):')
    console.log('  pnpm tsx scripts/eval-phase1-ab.ts')
    console.log('No live LLM calls were executed or mocked during deterministic CI check.')
  }

  const failed = checks.filter((c) => !c.passed)
  console.log(`\nSummary: ${checks.length - failed.length}/${checks.length} checks passed.\n`)
  if (failed.length > 0) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

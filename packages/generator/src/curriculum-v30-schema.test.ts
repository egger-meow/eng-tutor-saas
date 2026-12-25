import { describe, expect, it } from 'vitest'
import {
  CurriculumPackageSchema,
  CurriculumPackageV28Schema,
  CurriculumPackageV30Schema,
  CURRENT_ENGINE_MANIFEST,
  auditCurriculumPackage,
  auditCurriculumPackageForFinisher,
  capRuntimeMetadata,
  validateCurriculumPackage,
  validateCurriculumPackageForFinisher,
} from './index.js'
import { conceptDiagramUrl, renderConceptDiagramSvg } from '../../illustrations/infographics.mjs'
import { selectIllustration, illustrationUrl, validateAuthorIllustrationChoice } from '../../illustrations/selector.mjs'

function makeV30Package() {
  const precedent = 'cap-ea8d068eb1d8'
  const blocks = [
    { type: 'subheading' as const, text: 'The Swish-Only Rule' },
    { type: 'paragraph' as const, text: 'Before tip-off, Steph Curry counts only clean swishes during his warmup drill. Rim bounces score zero. A clean swish forces every shooter to repeat the same calm balance, high elbow lift, and soft wrist release under pressure. When a basketball drops straight down into the hoop from a steeper angle, the circular opening looks wider to the ball than a flat line drive does. Coaches track practice arcs closely because even a small shift in launch angle changes how much room the ball has to clear the front rim and drop softly through the net during late fourth-quarter possessions against aggressive perimeter defenders.' },
    { type: 'fact-box' as const, title: 'Warmup Numbers', items: ['High arc improves entry angle', 'Clean swishes count as 1'] },
    { type: 'quote' as const, speaker: 'Sports Analyst', text: 'A higher arc makes the target larger from above.', role: 'Biomechanics Note' },
    {
      type: 'diagram' as const,
      kind: 'timeline' as const,
      titleZh: '三分球訓練演進',
      items: [
        { label: '2009', detail: '進入聯盟建立高弧度出手' },
        { label: '2015', detail: '三分線外兩步成為常態威脅' },
      ],
    },
    {
      type: 'diagram' as const,
      kind: 'compare' as const,
      titleZh: '平射 vs 高弧度',
      leftTitle: '平射',
      rightTitle: '高弧度',
      rows: [{ aspect: '進框角度', left: '較窄', right: '較寬容' }],
    },
    {
      type: 'diagram' as const,
      kind: 'process' as const,
      titleZh: '出手三步驟',
      steps: [
        { step: '腳步站穩', detail: '重心下沉' },
        { step: '流暢上舉', detail: '手腕帶弧' },
        { step: '空心追蹤', detail: '觀察進框' },
      ],
    },
    {
      type: 'diagram' as const,
      kind: 'stat' as const,
      titleZh: '命中對比',
      stats: [{ label: '空心球比例', value: '80%', barPercent: 80 }],
    },
  ]

  return {
    metadata: {
      schemaVersion: '3.0.0' as const,
      jobId: 'job-v30-1',
      childId: 'child-v30-1',
      weekNumber: 2,
      grade: 7,
      gradeStage: 'grade_7' as const,
      title: 'Why Only Swishes Count',
      generatedAt: '2026-12-22T00:00:00.000Z',
      curriculumVersion: 'curriculum/3.0.0',
      promptVersion: 'prompt/3.1.0',
      rubricVersion: 'rubric/3.0.0',
      rendererVersion: '2.0.0',
      model: 'gpt-6.3',
      inputFingerprint: 'fp-v30-001',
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
      estimatedMinutes: 45,
      difficultyBand: '國一適中',
      targets: [
        { id: 't-read', domain: 'reading' as const, description: '抓出數據與推論', evidence: [{ source: 'curriculum' as const, detail: 'reading' }], successCriteria: '指出原文線索' },
        { id: 't-vocab', domain: 'vocabulary' as const, description: '語境理解片語', evidence: [{ source: 'curriculum' as const, detail: 'vocab' }], successCriteria: '正確選詞' },
        { id: 't-gram', domain: 'grammar' as const, description: '一般現在式規則', evidence: [{ source: 'curriculum' as const, detail: 'grammar' }], successCriteria: '寫出完整句' },
      ],
      prerequisites: [],
      reviewStrategy: ['搭配詞情境提取'],
      personalizationStrategy: '以真實籃球投籃弧度與數據承載閱讀推論。',
      exclusions: [],
    },
    grounding: {
      topic: 'Steph Curry high-arc shooting',
      knowledgeType: 'concept' as const,
      temporalMode: 'evergreen' as const,
      researchedAt: '2026-12-22T00:00:00.000Z',
      sources: [{ id: 'src-1', url: 'https://example.com/curry-arc', title: 'Shooting Arc Basics', publisher: 'Sports Science Desk', accessedAt: '2026-12-22T00:00:00.000Z' }],
      facts: [{ id: 'f-1', text: 'A higher entry angle widens the effective rim target for a basketball.', sourceIds: ['src-1'], classification: 'fact' as const }],
      claims: [{ id: 'c-1', factIds: ['f-1'], location: 'studentLesson.reading.blocks.3.text', text: 'A higher arc makes the target larger from above.' }],
    },
    studentLesson: {
      opening: { goalsZh: ['看懂投籃數據圖表', '用原文證據回答推論'], howToUseZh: '先讀文章，再點生字聽發音。', activity: { type: 'direct-reading' as const } },
      vocabulary: [
        { id: 'v1', word: 'tip-off', partOfSpeech: 'n.', meaningZh: '跳球開賽', pronunciationHint: 'ˈtɪp.ɔːf', exampleEn: 'Fans cheered before tip-off.', exampleZh: '觀眾在開賽前歡呼。', status: 'new' as const },
      ],
      reading: {
        title: 'Why Only Swishes Count',
        contextZh: 'NBA 球星如何在練習中磨練三分球弧度。',
        genre: 'article' as const,
        blocks,
        wordCount: 160,
        readingTipsZh: ['先看圖表標題再回頭讀段落。'],
        sourceCard: { title: 'Shooting Arc Basics', publisher: 'Sports Science Desk', dateLabel: '2026' },
        didYouKnowZh: '弧度越高，球看到籃框的「有效面積」其實越大！',
        illustration: { subject: 'basketball', venue: 'hoop', mood: 'day' as const } as { subject: string; venue?: string; mood?: 'day' | 'dusk' | 'night' | 'clear' } | null,
      },
      instruction: [
        { id: 'i-1', titleZh: '現在式表達規律', blocks: [{ type: 'prose' as const, textZh: '描述訓練習慣或科學事實時，使用一般現在式。' }] },
      ],
      // Only 2 adaptive missions (breaks old 4-stage forced tax!)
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
    answers: ['Q1', 'Q2', 'Q3', 'H1', 'H2', 'H3'].map((questionId) => ({
      questionId,
      answer: questionId === 'Q1' || questionId === 'Q2' ? 'A' : 'Sample answer grounded in the passage.',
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
    parentConversationStarterZh: '你覺得練習時只算空心球會不會太嚴格？',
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
          id: 'cap-plan:Q1',
          passed: true,
          evidence: JSON.stringify({
            learningObjective: 'infer shooting arc advantage',
            primarySkill: 'local_inference',
            secondarySkills: ['information_integration'],
            genre: 'article_informational',
            targetLanguageDifficulty: 'A2_basic',
            targetCognitiveDepth: 'D2_single_step_inference',
            evidenceMode: 'text_only',
            evidenceSpan: 'cross_sentence_local',
            evidenceScope: 'primary_reading',
            precedentRefs: [precedent],
            precedentMode: 'anchor',
            borrowedDesignPrinciples: ['connect quote and context'],
            distractorStrategies: ['unsupported_world_knowledge'],
            evidenceAnchors: [{ location: 'studentLesson.reading.blocks.3.text', anchorText: 'A higher arc makes the target larger from above.' }],
            reasoningOperations: ['link explanation to result'],
            intentionalRecall: false,
            noPrecedentReason: null,
          }),
        },
        {
          id: 'evidence-plan:Q2',
          passed: true,
          evidence: JSON.stringify({
            evidenceScope: 'primary_reading',
            evidenceAnchors: [{ location: 'studentLesson.reading.blocks.1.text', anchorText: 'Rim bounces score zero.' }],
          }),
        },
      ],
      criticFindings: [],
    },
  }
}

describe('Schema 3.0.0 (rel_3.0.0) — Magazine Blocks, Infographics SVG, paper-cut/2 & Adaptive Missions', () => {
  it('points CurriculumPackageSchema to 3.0.0 and rejects 3.0.0 in V28 schema', () => {
    expect(CurriculumPackageSchema).toBe(CurriculumPackageV30Schema)
    expect(CURRENT_ENGINE_MANIFEST.schema).toBe('3.0.0')
    expect(CURRENT_ENGINE_MANIFEST.releaseId).toBe('rel_3.2.0')
    expect(CURRENT_ENGINE_MANIFEST.pdfRenderer).toBe('2.2.0')
    const pkg = makeV30Package()
    expect(CurriculumPackageV28Schema.safeParse(pkg).success).toBe(false)
  })

  it('validates magazine 3.0.0 packet with 2 adaptive missions in both strict and finisher validators', () => {
    const pkg = makeV30Package()
    const strict = validateCurriculumPackage(pkg)
    expect(strict.success, JSON.stringify(strict)).toBe(true)
    const finisher = validateCurriculumPackageForFinisher(pkg)
    expect(finisher.success, JSON.stringify(finisher)).toBe(true)
  })

  it.each([119, 120])('uses the actual reading length at the Schema 3.0 boundary (%i words)', length => {
    const pkg = makeV30Package()
    const claim = pkg.grounding.claims[0]!.text
    const reading = {
      ...pkg.studentLesson.reading,
      wordCount: 250,
      blocks: [
        { type: 'paragraph', text: Array(length - claim.split(' ').length - 2).fill('shot').join(' ') },
        { type: 'paragraph', text: 'Practice' },
        { type: 'paragraph', text: 'Basketball' },
        { type: 'paragraph', text: claim },
      ],
    }
    const input = { ...pkg, studentLesson: { ...pkg.studentLesson, reading } }
    for (const validate of [validateCurriculumPackage, validateCurriculumPackageForFinisher]) {
      const result = validate(input)
      expect(result.success).toBe(length === 120)
      if (result.success) expect(result.curriculumPackage.studentLesson.reading.wordCount).toBe(length)
      else expect(result.issues.map(issue => issue.path)).toEqual(['studentLesson.reading.wordCount'])
    }
  })

  it('rejects unknown illustration subjects fail-closed and honors explicit null', () => {
    expect(validateAuthorIllustrationChoice({ subject: 'nonexistent_unicorn' }).valid).toBe(false)
    expect(validateAuthorIllustrationChoice(null).valid).toBe(true)
    const badPkg = makeV30Package()
    badPkg.studentLesson.reading.illustration = { subject: 'nonexistent_unicorn', venue: 'hoop' }
    expect(validateCurriculumPackage(badPkg).success).toBe(false)
    expect(validateCurriculumPackageForFinisher(badPkg).success).toBe(false)
    const nullPkg = makeV30Package()
    nullPkg.studentLesson.reading.illustration = null as any
    expect(selectIllustration(nullPkg)).toBeNull()
  })

  it('renders deterministic paper-cut/2 SVG and all 4 concept infographic SVG layouts safely', () => {
    const pkg = makeV30Package()
    const recipe = selectIllustration(pkg)
    expect(recipe).toMatchObject({ version: 'paper-cut/2', subject: 'basketball', venue: 'hoop' })
    expect(illustrationUrl(recipe)).toContain('data:image/svg+xml')
    for (const block of pkg.studentLesson.reading.blocks.filter((b) => b.type === 'diagram')) {
      const svg = renderConceptDiagramSvg(block)
      expect(svg).toContain('<svg')
      expect(conceptDiagramUrl(block)).toContain('data:image/svg+xml')
    }
    // XSS escape verification
    const xssSvg = renderConceptDiagramSvg({
      type: 'diagram',
      kind: 'timeline',
      titleZh: '<script>alert(1)</script>',
      items: [{ label: '2026', detail: '<b>safe</b>' }, { label: '2027', detail: 'ok' }],
    })
    expect(xssSvg).not.toContain('<script>')
    expect(xssSvg).toContain('&lt;script&gt;')
  })

  it('enforces renderer-aware teen-pack illustration validation and maps mood presets', () => {
    const v20Pkg = makeV30Package()
    v20Pkg.metadata.rendererVersion = '2.0.0'
    v20Pkg.studentLesson.reading.illustration = { subject: 'boba', venue: 'street' }
    expect(validateCurriculumPackage(v20Pkg).success).toBe(false)
    expect(validateCurriculumPackageForFinisher(v20Pkg).success).toBe(false)

    const v21Pkg = makeV30Package()
    v21Pkg.metadata.rendererVersion = '2.1.0'
    v21Pkg.studentLesson.reading.illustration = { subject: 'boba', venue: 'street', mood: 'night' }
    expect(validateCurriculumPackage(v21Pkg).success).toBe(true)
    expect(validateCurriculumPackageForFinisher(v21Pkg).success).toBe(true)
    expect(selectIllustration(v21Pkg)).toMatchObject({
      version: 'paper-cut/2.1',
      subject: 'boba',
      venue: 'street',
      sky: 'crescent',
      palette: 'midnight',
    })

    const v22Pkg = makeV30Package()
    v22Pkg.metadata.rendererVersion = '2.2.0'
    v22Pkg.studentLesson.reading.illustration = { subject: 'boba', venue: 'street', mood: 'night' }
    expect(validateCurriculumPackage(v22Pkg).success).toBe(true)
    expect(validateCurriculumPackageForFinisher(v22Pkg).success).toBe(true)
    expect(selectIllustration(v22Pkg)).toMatchObject({
      version: 'paper-cut/2.1',
      subject: 'boba',
      venue: 'street',
      sky: 'crescent',
      palette: 'midnight',
    })
  })

  it('validates grounding claims bound to diagram block fields in both strict and finisher validators', () => {
    const pkg = makeV30Package()
    const diagramText = '80% of clean warmup shots entered straight without touching the rim'
    ;(pkg.studentLesson.reading.blocks[7] as any).stats[0].value = diagramText
    pkg.grounding.facts.push({
      id: 'f-diag',
      text: 'Eighty percent of tracked clean warmup shots entered straight.',
      sourceIds: ['src-1'],
      classification: 'fact',
    })
    pkg.grounding.claims.push({
      id: 'c-diag',
      factIds: ['f-diag'],
      location: 'studentLesson.reading.blocks.7.stats.0.value',
      text: diagramText,
    })
    const strict = validateCurriculumPackage(pkg)
    expect(strict.success, JSON.stringify(strict)).toBe(true)
    const finisher = validateCurriculumPackageForFinisher(pkg)
    expect(finisher.success, JSON.stringify(finisher)).toBe(true)
  })

  it('accepts evidence from an adaptive mission after guided practice without a four-question quota', () => {
    const pkg = makeV30Package()
    const [first, second] = pkg.studentLesson.practice
    const practice = [
      { ...first, stage: 'guided', questions: [first!.questions[0]] },
      { ...second, questions: [{ ...second!.questions[0], targetIds: ['t-read', 't-gram'] }] },
    ]
    const compact = {
      ...pkg,
      studentLesson: {
        ...pkg.studentLesson, practice,
        homework: {
          ...pkg.studentLesson.homework,
          questions: pkg.studentLesson.homework.questions.map(q => ({ ...q, targetIds: ['t-gram', 't-vocab'] })),
        },
      },
      answers: pkg.answers.filter(answer => answer.questionId !== 'Q2'),
    }
    for (const audit of [auditCurriculumPackage, auditCurriculumPackageForFinisher]) {
      const report = audit(compact)
      expect(report.summary.questions).toBe(5)
      expect(report.findings.filter(f => f.message.includes('至少 4 題') || f.message.includes('只有引導練習'))).toEqual([])
    }
  })

  it('keeps reader-pull coverage in strict diagnostics and advisory in production', () => {
    const pkg = makeV30Package()
    const precedent = 'cap-ea8d068eb1d8'
    pkg.metadata.promptVersion = 'prompt/3.2.0'
    pkg.metadata.rendererVersion = '2.1.0'
    // Adaptive mission 4-option items (Q1, Q2, Q4) are all CAP-governed and reconcile with precedentRefs
    ;(pkg.studentLesson.practice[1]!.questions as any[]).push({
      id: 'Q4',
      targetIds: ['t-read'],
      itemType: 'detail' as const,
      prompt: 'Which shot type scores zero points during the warmup drill?',
      options: ['A rim bounce.', 'A clean swish.', 'A high arc shot.', 'A corner three.'],
      writingLines: 0,
      difficulty: 'supported' as const,
    })
    pkg.answers.push({
      questionId: 'Q4',
      answer: 'A',
      acceptedAnswers: [],
      explanationZh: '原文指出 Rim bounces score zero。',
      likelyMisconceptionZh: null,
      followUpZh: null,
    })
    pkg.qualityEvidence.criticalChecks.push(
      {
        id: 'cap-plan:Q2',
        passed: true,
        evidence: JSON.stringify({
          learningObjective: 'identify warmup rule from fact-box and compare diagram',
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
            { location: 'studentLesson.reading.blocks.2.items.0', anchorText: 'High arc improves entry angle' },
            { location: 'studentLesson.reading.blocks.5.rows.0.right', anchorText: '較寬容' },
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
      { id: 'evidence-boundary', passed: true, evidence: 'Reading items anchor directly to reading.blocks.' },
      { id: 'answer-entailment', passed: true, evidence: 'Keys match exact passage facts.' },
      { id: 'lexical-integrity', passed: true, evidence: 'No bare bilingual lookup.' },
      { id: 'task-topology', passed: true, evidence: '2 adaptive missions cover targets.' },
      { id: 'level-calibration', passed: true, evidence: 'Aligned to grade 7.' },
    )
    const strictPass = auditCurriculumPackage(pkg)
    const finisherPass = auditCurriculumPackageForFinisher(pkg)
    expect(strictPass.findings.filter((f) => f.dimension === 'retrieval')).toEqual([])
    expect(strictPass.findings.filter((f) => f.dimension === 'cap-precedent-floor')).toEqual([])
    expect(strictPass.findings.filter((f) => f.dimension === 'evidence-boundary')).toEqual([])
    expect(strictPass.findings.filter((f) => f.severity === 'critical')).toEqual([])
    expect(strictPass.passed).toBe(true)
    expect(finisherPass.passed).toBe(true)

    // The strict diagnostic remains available independently of the production decision.
    pkg.qualityEvidence.criticalChecks = pkg.qualityEvidence.criticalChecks.filter((c) => c.id !== 'reader-pull')
    const strictFail = auditCurriculumPackage(pkg)
    const finisherStillAdvisory = auditCurriculumPackageForFinisher(pkg)
    expect(strictFail.passed).toBe(false)
    expect(strictFail.findings.some((f) => f.dimension === 'critic-coverage' && f.severity === 'critical' && f.message.includes('reader-pull'))).toBe(true)
    expect(finisherStillAdvisory.findings.some((f) => f.dimension === 'critic-coverage' && f.severity === 'warning' && f.message.includes('reader-pull'))).toBe(true)
    expect(finisherStillAdvisory.findings.some((f) => f.dimension === 'critic-coverage' && f.severity === 'critical')).toBe(false)
  })

  it('flags Schema 3.0 Read-First contradiction as advisory warning without blocking Finisher', () => {
    const pkg = makeV30Package()
    pkg.studentLesson.opening.howToUseZh = '先看核心單字，再讀短文。'
    const valid = validateCurriculumPackage(pkg)
    expect(valid.success, JSON.stringify(valid)).toBe(true)
    const report = auditCurriculumPackage(pkg)
    expect(report.findings.filter((f) => f.dimension === 'student-facing-leakage')).toContainEqual(
      expect.objectContaining({ severity: 'warning', message: expect.stringContaining('Read First') }),
    )
    expect(auditCurriculumPackageForFinisher(pkg).findings.some((f) => f.dimension === 'student-facing-leakage' && f.severity === 'critical')).toBe(false)
  })
})

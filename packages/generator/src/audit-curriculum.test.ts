import { describe, expect, it } from 'vitest'
import { auditCurriculumPackage } from './audit-curriculum.js'
import {
  balanceCurriculumMcqPositions,
  computeDeterministicPlanMinutes,
  reorderQuestionOptions,
  resolveQuestionAnswerLetter,
} from './normalize-curriculum-package.js'
import { validPackage } from './curriculum-package.test.js'
import { upgradeV20ToV21 } from './upgrade-v20-to-v21.js'
import { upgradeV21ToV22 } from './upgrade-v21-to-v22.js'

function canonicalPackage(): any {
  const v20 = validPackage()
  const v21 = upgradeV20ToV21(v20 as any)
  const v22 = upgradeV21ToV22(v21)
  delete (v22.studentLesson.reading as any).paragraphs
  return v22
}

describe('curriculum audit & lexical contract', () => {
  it('fails closed for an invalid package', () => {
    expect(auditCurriculumPackage({}).passed).toBe(false)
  })

  it('passes for a valid canonical package adhering to lexical anchor, ceiling, and multi-genre blocks', () => {
    const pkg = canonicalPackage()
    const report = auditCurriculumPackage(pkg)
    console.log('Valid canonical test findings:', report.findings)
    expect(report.passed).toBe(true)
    expect(report.findings.filter((f) => f.severity === 'critical')).toEqual([])
  })

  it('allows one meaningful supporting-target observation without filler duplication', () => {
    const pkg = canonicalPackage()
    const questions = [...pkg.studentLesson.practice.flatMap((stage: any) => stage.questions), ...pkg.studentLesson.homework.questions]
    for (const question of questions) question.targetIds = question.targetIds.filter((id: string) => id !== 'vocab-experiment')
    const production = pkg.studentLesson.practice.find((stage: any) => stage.stage === 'production')
    production.questions[0].targetIds.push('vocab-experiment')
    const questionCountBeforeAudit = questions.length

    const report = auditCurriculumPackage(pkg)

    expect(report.passed).toBe(true)
    expect(report.findings).toContainEqual(expect.objectContaining({
      dimension: 'evidence-plan',
      severity: 'warning',
      message: expect.stringContaining('vocab-experiment'),
    }))
    expect(report.summary.questions).toBe(questionCountBeforeAudit)
  })

  it('accepts short clear Traditional Chinese stage instructions', () => {
    const pkg = canonicalPackage()
    pkg.studentLesson.practice.find((stage: any) => stage.stage === 'independent').instructionsZh = '作答'
    pkg.studentLesson.practice.find((stage: any) => stage.stage === 'cap-transfer').instructionsZh = '自己完成'

    const report = auditCurriculumPackage(pkg)

    expect(report.passed).toBe(true)
    expect(report.findings.some((finding) => finding.dimension === 'self-study' && finding.severity === 'critical')).toBe(false)
    expect(report.findings.some((finding) => finding.dimension === 'self-study' && finding.severity === 'warning')).toBe(true)
  })

  it('rejects an empty stage instruction through structural validation', () => {
    const pkg = canonicalPackage()
    pkg.studentLesson.practice.find((stage: any) => stage.stage === 'independent').instructionsZh = ''

    const report = auditCurriculumPackage(pkg)

    expect(report.passed).toBe(false)
    expect(report.findings.some((finding) => finding.tier === 'structural-critical' && finding.severity === 'critical')).toBe(true)
  })

  it('rejects a non-executable stage instruction', () => {
    const pkg = canonicalPackage()
    pkg.studentLesson.practice.find((stage: any) => stage.stage === 'independent').instructionsZh = '加油'

    const report = auditCurriculumPackage(pkg)

    expect(report.passed).toBe(false)
    expect(report.findings.some((finding) => finding.dimension === 'self-study' && finding.severity === 'critical')).toBe(true)
  })

  it('preserves structural rejection for reading below 120 words', () => {
    const pkg = canonicalPackage()
    pkg.studentLesson.reading.blocks = [{ type: 'paragraph', text: 'This reading is intentionally too short.' }]
    pkg.studentLesson.reading.wordCount = 6

    const report = auditCurriculumPackage(pkg)

    expect(report.passed).toBe(false)
    expect(report.findings).toContainEqual(expect.objectContaining({
      tier: 'structural-critical',
      dimension: 'deterministic-validation',
      severity: 'critical',
      message: expect.stringContaining('studentLesson.reading.wordCount'),
    }))
  })
  it('reports an unanchored core vocabulary card as warning-only telemetry', () => {
    const pkg = canonicalPackage()
    pkg.studentLesson.vocabulary.push({
      id: 'vocab-unrelated',
      word: 'astronomy',
      partOfSpeech: 'n.',
      meaningZh: '天文學',
      pronunciationHint: null,
      exampleEn: 'Astronomy is the study of stars.',
      exampleZh: '天文學是研究星星的科學。',
      status: 'new',
    })

    const report = auditCurriculumPackage(pkg)
    const anchorFinding = report.findings.find((f) => f.dimension === 'lexical-anchor')
    expect(anchorFinding).toBeDefined()
    expect(anchorFinding?.severity).toBe('warning')
    expect(anchorFinding?.message).toContain('astronomy')
    expect(report.passed).toBe(true)
  })

  it('surfaces fixed-list lexical ceiling membership as advisory warning without blocking publication', () => {
    const pkg = canonicalPackage()
    pkg.studentLesson.practice[0].questions[0].prompt = 'Does the ephemeral juxtaposition cause ubiquitous dichotomy in empirical methodology?'
    pkg.studentLesson.practice[0].questions[0].options = [
      'The transcendent epistemology obfuscates the paradigm.',
      'Normal robot operation continues.',
      'None of the above.',
      'All of the above.',
    ]

    const report = auditCurriculumPackage(pkg)
    expect(report.findings.find((f) => f.dimension === 'lexical-ceiling')?.severity).toBe('warning')
    expect(report.passed).toBe(true)
  })

  it('flags genre-block mismatch when dialogue genre lacks dialogue blocks', () => {
    const pkg = canonicalPackage()
    pkg.studentLesson.reading.genre = 'dialogue'
    pkg.studentLesson.reading.blocks = [
      { type: 'paragraph', text: 'This is a normal paragraph without any dialogue block or speaker tags. The students are working together in the robotics workshop to assemble their mechanical chassis before the weekend competition. Each member takes responsibility for checking the motor mounting screws, calibrating the optical sensors, and testing the battery connections.' },
      { type: 'paragraph', text: 'Another long paragraph without dialogue blocks in this reading passage. They carefully measure each aluminum bracket, tighten the motor screws with hex wrenches, and verify that the drive wheels rotate smoothly on the test track. Even though they work late into the evening, nobody complains because they want their autonomous robot to win first place in the upcoming annual tournament against rival schools from neighboring districts and counties.' },
      { type: 'paragraph', text: 'Finally, the team supervisor reviews the complete electrical wiring diagram and gives helpful feedback on wire routing and safety shielding. With all hardware components firmly secured, the club prepares for full autonomous navigation tests tomorrow.' },
    ]

    const report = auditCurriculumPackage(pkg)
    const alignmentFinding = report.findings.find((f) => f.dimension === 'alignment' && f.message.includes('dialogue'))
    expect(alignmentFinding).toBeDefined()
    expect(alignmentFinding?.severity).toBe('critical')
  })

  it('keeps lexical-anchor morphology mismatches warning-only rather than blocking publication', () => {
    const pkg = canonicalPackage()
    pkg.studentLesson.reading.blocks = [
      { type: 'paragraph', text: 'Mia and Alex carry the heavy robot parts across the workshop to the main workbench. They are carrying extra batteries and testing instruments carefully before the regional robotics tournament begins tomorrow morning.' },
      { type: 'paragraph', text: 'The entire team works together after school every Tuesday in Taipei to calibrate each optical sensor and inspect the aluminum chassis. When unexpected circuit problems happen during testing, they record the exact error code, discuss possible solutions calmly with their teacher, and test each component step by step. Everyone agrees that careful preparation and good teamwork help them achieve excellent results in the competition. They check every screw and verify all electrical connections to ensure complete safety. By keeping detailed logs and testing repeatedly, the students build strong confidence for the big tournament match.' },
    ]
    pkg.studentLesson.reading.wordCount = 135
    pkg.studentLesson.vocabulary = [
      { id: 'v-car', word: 'car', partOfSpeech: 'n.', meaningZh: '車子', pronunciationHint: null, exampleEn: 'He drives a car.', exampleZh: '他開車。', status: 'new' },
      ...['workshop', 'team', 'sensor', 'error', 'prepare', 'result', 'tournament'].map((word, i) => ({ id: `v-${word}`, word, partOfSpeech: 'n.', meaningZh: `意思 ${i}`, pronunciationHint: null, exampleEn: `Example for ${word}.`, exampleZh: `例句 ${i}。`, status: 'new' as const })),
    ]

    const report = auditCurriculumPackage(pkg)
    const anchorFinding = report.findings.find((f) => f.dimension === 'lexical-anchor' && f.message.includes('car'))
    expect(anchorFinding).toBeDefined()
    expect(anchorFinding?.severity).toBe('warning')
    expect(report.passed).toBe(true)
  })

  it('accepts valid morphological variants: carry is anchored by carries or carrying', () => {
    const pkg = canonicalPackage()
    pkg.studentLesson.reading.blocks = [
      { type: 'paragraph', text: 'Mia carries the heavy robot parts across the workshop to the main test table. They are carrying extra batteries and instruments to ensure proper sensor calibration before the big robotics match.' },
      { type: 'paragraph', text: 'The entire team works together after school every Tuesday in Taipei to calibrate each optical sensor and inspect the aluminum chassis. When unexpected circuit problems happen during testing, they record the exact error code, discuss possible solutions calmly with their teacher, and test each component step by step. Everyone agrees that careful preparation and good teamwork help them achieve excellent results in the competition. They check every screw and verify all electrical connections to ensure complete safety. By keeping detailed logs and testing repeatedly, the students build strong confidence for the big tournament match.' },
    ]
    pkg.studentLesson.reading.wordCount = 135
    pkg.studentLesson.vocabulary = [
      {
        id: 'v-carry',
        word: 'carry',
        partOfSpeech: 'v.',
        meaningZh: '攜帶；搬運',
        pronunciationHint: null,
        exampleEn: 'She carries a box.',
        exampleZh: '她搬著一個箱子。',
        status: 'new',
      },
      ...['workshop', 'team', 'sensor', 'error', 'prepare', 'result', 'tournament'].map((word, i) => ({
        id: `v-${word}`,
        word,
        partOfSpeech: 'n.',
        meaningZh: `意思 ${i}`,
        pronunciationHint: null,
        exampleEn: `Example for ${word}.`,
        exampleZh: `例句 ${i}。`,
        status: 'new' as const,
      })),
    ]

    const report = auditCurriculumPackage(pkg)
    const anchorFinding = report.findings.find((f) => f.dimension === 'lexical-anchor' && f.message.includes('carry'))
    expect(anchorFinding).toBeUndefined()
  })

  it('treats an anchored phrase as one lexical unit without flagging its component words', () => {
    const pkg = canonicalPackage()
    pkg.studentLesson.reading.blocks[0].text += ' The students work together after school.'
    pkg.studentLesson.vocabulary[0] = {
      ...pkg.studentLesson.vocabulary[0],
      id: 'v-work-together',
      word: 'work together',
      partOfSpeech: 'phr.',
      meaningZh: '合作',
      exampleEn: 'The students work together after school.',
      exampleZh: '學生們放學後一起合作。',
    }

    const report = auditCurriculumPackage(pkg)
    expect(report.findings.find((f) => f.dimension === 'lexical-anchor' && f.message.includes('work together'))).toBeUndefined()
    expect(report.findings.find((f) => f.dimension === 'lexical-ceiling' && /work|together/u.test(f.message))).toBeUndefined()
  })

  it('accommodates up to four phrase cards cleanly and treats more than four as warning-only telemetry', () => {
    const pkg = canonicalPackage()
    const phrases = ['work together', 'after school', 'take notes', 'find out']
    phrases.forEach((word, index) => {
      pkg.studentLesson.vocabulary[index] = { ...pkg.studentLesson.vocabulary[index], word, partOfSpeech: 'phr.' }
    })

    const reportFour = auditCurriculumPackage(pkg)
    expect(reportFour.findings.find((f) => f.dimension === 'lexical-unit-mix')).toBeUndefined()

    pkg.studentLesson.vocabulary[4] = { ...pkg.studentLesson.vocabulary[4], word: 'look forward to', partOfSpeech: 'phr.' }
    const reportFive = auditCurriculumPackage(pkg)
    const finding = reportFive.findings.find((f) => f.dimension === 'lexical-unit-mix')
    expect(finding?.severity).toBe('warning')
    expect(reportFive.passed).toBe(true)
  })

  it('surfaces isolated off-list words as advisory warnings without blocking publication', () => {
    const pkg = canonicalPackage()
    pkg.studentLesson.reading.blocks[0] = { type: 'paragraph', text: 'A quantum device helps our daily robot testing procedures in the workshop today.' }
    const report = auditCurriculumPackage(pkg)
    const lexical = report.findings.find((f) => f.dimension === 'lexical-ceiling')
    expect(lexical?.severity).toBe('warning')
    expect(report.passed).toBe(true)
  })

  it('allows dialogue speakers, child interests, and standard educational proper nouns without warning', () => {
    const pkg = canonicalPackage()
    pkg.learnerSnapshot.specificInterests = ['Minecraft', 'Robotics']
    pkg.studentLesson.reading.genre = 'dialogue'
    pkg.studentLesson.reading.blocks = [
      { type: 'dialogue', speaker: 'Alex', text: 'Hello Mia, let us meet on Monday in Taipei for the robotics exhibition.' },
      { type: 'dialogue', speaker: 'Mia', text: 'Sure Alex, I will bring our Minecraft redstone simulation notes tomorrow.' },
      { type: 'paragraph', text: 'Both Alex and Mia work together every Tuesday after school in Taipei to prepare for their robotics presentation.' },
    ]
    const report = auditCurriculumPackage(pkg)
    const lexicalFinding = report.findings.find((f) => f.dimension === 'lexical-ceiling')
    expect(lexicalFinding).toBeUndefined()
  })

  it('verifies workload calibration against global sanity bounds (55 / 140 minutes)', () => {
    const pkg = canonicalPackage()
    // Make content valid (12 total items) but minimal workload (all MC, 125 words, 7 vocab -> ~42 minutes)
    pkg.studentLesson.reading.blocks = [
      {
        type: 'paragraph',
        text: 'Mina tests a small robot in the school workshop every Tuesday afternoon. Her partner Jay suggests that we sort each camera result carefully before the final match. They repeat the same test multiple times to compare every reading and check each electrical wire connection carefully. When unexpected sensor errors happen during testing, they record the problem calmly and discuss possible solutions with their teacher step by step. Everyone agrees that careful work and good teamwork produce excellent results for the upcoming tournament competition. By keeping detailed test records, the team learns from every single mistake and builds strong confidence for their next big robotics project.',
      },
      {
        type: 'paragraph',
        text: 'The club members clean the workshop table, charge all spare batteries, and prepare new materials for tomorrow.',
      },
    ]
    pkg.studentLesson.vocabulary = pkg.studentLesson.vocabulary.slice(0, 7)

    for (const stage of pkg.studentLesson.practice) {
      for (const q of stage.questions) {
        q.itemType = 'grammar'
        q.options = ['opt A', 'opt B', 'opt C', 'opt D']
        q.writingLines = 0
      }
    }
    for (const q of pkg.studentLesson.homework.questions) {
      q.itemType = 'grammar'
      q.options = ['opt A', 'opt B', 'opt C', 'opt D']
      q.writingLines = 0
    }

    // 1. Lower global sanity bound (< 55 minutes)
    const reportLow = auditCurriculumPackage(pkg)
    const lowFinding = reportLow.findings.find((f) => f.dimension === 'workload-calibration')
    expect(lowFinding).toBeDefined()
    expect(lowFinding?.severity).toBe('warning')
    expect(lowFinding?.message).toContain('未提供每週可用時間')

    const matched = auditCurriculumPackage(pkg, computeDeterministicPlanMinutes(pkg))
    expect(matched.findings.some(f => f.dimension === 'workload-calibration')).toBe(false)

    // 2. Upper global sanity bound (> 140 minutes)
    const heavyPkg = canonicalPackage()
    heavyPkg.studentLesson.instruction = [
      heavyPkg.studentLesson.instruction[0],
      { ...heavyPkg.studentLesson.instruction[0], id: 'inst-2', titleZh: '進階語法 2' },
      { ...heavyPkg.studentLesson.instruction[0], id: 'inst-3', titleZh: '進階語法 3' },
    ]

    for (const stage of heavyPkg.studentLesson.practice) {
      stage.questions = Array.from({ length: 6 }, (_, i) => {
        const qId = `${stage.stage.slice(0, 2).toUpperCase()}_Q${i + 1}`
        if (stage.stage === 'cap-transfer' && i === 0) {
          return {
            id: qId,
            targetIds: ['grammar-do-does', 'vocab-experiment', 'reading-inference'],
            itemType: 'inference' as const,
            prompt: 'What does Mina do in the garden?',
            options: ['Option A', 'Option B', 'Option C', 'Option D'],
            writingLines: 0,
            difficulty: 'on-level' as const,
          }
        }
        return {
          id: qId,
          targetIds: ['grammar-do-does', 'vocab-experiment', 'reading-inference'],
          itemType: 'sentence-production' as const,
          prompt: 'Write a full sentence about the garden experiment.',
          writingLines: 4,
          difficulty: 'stretch' as const,
        }
      })
    }

    heavyPkg.studentLesson.homework.questions = Array.from({ length: 6 }, (_, i) => {
      const qId = `HW_Q${i + 1}`
      return {
        id: qId,
        targetIds: ['grammar-do-does', 'vocab-experiment', 'reading-inference'],
        itemType: 'sentence-production' as const,
        prompt: 'Write a full sentence about your plan.',
        writingLines: 4,
        difficulty: 'stretch' as const,
      }
    })

    const allQuestions = [
      ...heavyPkg.studentLesson.practice.flatMap((s: { questions: any[] }) => s.questions),
      ...heavyPkg.studentLesson.homework.questions,
    ]
    heavyPkg.answers = allQuestions.map((q: { id: string }) => ({
      questionId: q.id,
      answer: 'The plants grow well in the sun.',
      acceptedAnswers: ['The plants grow well in the sun.'],
      explanationZh: '依據課文第一段明確說明。',
      likelyMisconceptionZh: null,
      followUpZh: null,
    }))

    const reportHigh = auditCurriculumPackage(heavyPkg)
    const highFinding = reportHigh.findings.find((f) => f.dimension === 'workload-calibration')
    expect(highFinding).toBeDefined()
    expect(highFinding?.severity).toBe('warning')
    expect(highFinding?.message).toContain('未提供每週可用時間')
  })

  it('blocks normalized deviations from the declared workload budget', () => {
    const pkg = canonicalPackage()

    const reportMatched = auditCurriculumPackage(pkg, 80)
    expect(reportMatched.findings.find((f) => f.dimension === 'workload-calibration')).toBeUndefined()

    const reportUnder = auditCurriculumPackage(pkg, 100)
    const underFinding = reportUnder.findings.find((f) => f.dimension === 'workload-calibration')
    expect(underFinding).toBeDefined()
    expect(underFinding?.severity).toBe('critical')
    expect(underFinding?.message).toContain('BUDGET_UNDERFILLED')
    expect(reportUnder.passed).toBe(false)

    const reportOver = auditCurriculumPackage(pkg, { declaredWeeklyMinutes: 50 })
    const overFinding = reportOver.findings.find((f) => f.dimension === 'workload-calibration')
    expect(overFinding).toBeDefined()
    expect(overFinding?.severity).toBe('critical')
    expect(overFinding?.message).toContain('BUDGET_OVERFILLED')
    expect(reportOver.passed).toBe(false)
  })

  it('validates presence of core evidence organizer task in independent practice stage', () => {
    const pkg = canonicalPackage()
    const independent = pkg.studentLesson.practice.find((s: any) => s.stage === 'independent')
    if (independent) {
      independent.questions = [
        {
          id: 'I1',
          targetIds: ['grammar-do-does', 'vocab-experiment'],
          itemType: 'grammar',
          prompt: 'Choose the correct form.',
          options: ['do', 'does', 'did', 'doing'],
          writingLines: 0,
          difficulty: 'on-level',
        },
      ]
    }
    // Keep answers aligned
    pkg.answers = pkg.answers.filter((a: any) => a.questionId !== 'I2' && a.questionId !== 'I3')
    const report = auditCurriculumPackage(pkg)
    const orgFinding = report.findings.find((f) => f.dimension === 'evidence-organizer')
    expect(orgFinding).toBeDefined()
    expect(orgFinding?.severity).toBe('warning')
  })

  it('treats short but non-blank answer explanations as warning-only', () => {
    const pkg = canonicalPackage()
    pkg.answers[0]!.explanationZh = '見首段。'

    const report = auditCurriculumPackage(pkg)
    const finding = report.findings.find((item) => item.dimension === 'answer-explanation-depth')

    expect(finding?.severity).toBe('warning')
    expect(report.findings.some((item) => item.dimension === 'answer-integrity' && item.severity === 'critical')).toBe(false)
  })

  it('still hard-rejects blank answer explanations through structural validation', () => {
    const pkg = canonicalPackage()
    pkg.answers[0]!.explanationZh = '   '

    const report = auditCurriculumPackage(pkg)

    expect(report.passed).toBe(false)
    expect(report.findings.some((item) => item.tier === 'structural-critical' && item.severity === 'critical')).toBe(true)
  })

  it('accepts short non-empty workload exception evidence without an arbitrary character minimum', () => {
    const pkg = canonicalPackage()
    const targetMinutes = Math.round(computeDeterministicPlanMinutes(pkg) / 0.7)
    pkg.qualityEvidence.criticalChecks.push({ id: 'workload-budget-exception', passed: true, evidence: 'Temporary exception.' })

    const report = auditCurriculumPackage(pkg, targetMinutes)
    expect(report.findings.some((finding) => finding.message.includes('requires at least 80 characters'))).toBe(false)
    expect(report.passed).toBe(true)

    const outsideBand = auditCurriculumPackage(pkg, 600)
    const finding = outsideBand.findings.find((item) => item.dimension === 'workload-calibration')
    expect(finding).toBeDefined()
    expect(finding?.severity).toBe('critical')
    expect(outsideBand.passed).toBe(false)
  })
})

function make12McqPackage(answerLetters: string[]): any {
  const pkg = canonicalPackage()
  const validTargetIds = pkg.learningPlan.targets.map((t: any) => t.id)
  let qIndex = 0
  const stages = [
    { stage: 'guided', count: 2 },
    { stage: 'independent', count: 2 },
    { stage: 'cap-transfer', count: 3 },
    { stage: 'production', count: 1 },
    { stage: 'retrieval', count: 1 },
  ] as const

  const baseOptions = [
    'Mina tests the camera carefully.',
    'Ken checks the light above the camera.',
    'The club needs new parts.',
    'The robot works well today.',
  ]

  pkg.studentLesson.practice = stages.map(({ stage, count }) => {
    const stageQuestions: any[] = []
    for (let i = 0; i < count; i++) {
      const qId = `${stage.slice(0, 1).toUpperCase()}${i + 1}`
      const letter = answerLetters[qIndex] ?? 'A'
      stageQuestions.push({
        id: qId,
        targetIds: validTargetIds,
        itemType: 'inference',
        prompt: `Why does Mina test the robot in question ${qId}?`,
        options: [...baseOptions],
        writingLines: 0,
        difficulty: 'on-level',
      })
      qIndex++
    }
    return {
      id: `stage-${stage}`,
      stage,
      titleZh: `Stage ${stage}`,
      instructionsZh: '請根據文章細心回答問題。',
      hintZh: null,
      questions: stageQuestions,
    }
  })

  const hwQuestions: any[] = []
  while (qIndex < answerLetters.length || hwQuestions.length < 3) {
    const qId = `H${hwQuestions.length + 1}`
    const letter = answerLetters[qIndex] ?? 'A'
    hwQuestions.push({
      id: qId,
      targetIds: validTargetIds,
      itemType: 'inference',
      prompt: `Why does Mina record the result in question ${qId}?`,
      options: [...baseOptions],
      writingLines: 0,
      difficulty: 'on-level',
    })
    qIndex++
  }

  pkg.studentLesson.homework = {
    purposeZh: '隔日延遲提取與會考轉移練習。',
    estimatedMinutes: 15,
    questions: hwQuestions,
  }

  const allQuestions = [
    ...pkg.studentLesson.practice.flatMap((s: any) => s.questions),
    ...pkg.studentLesson.homework.questions,
  ]

  pkg.answers = allQuestions.map((q: any, idx: number) => {
    const letter = answerLetters[idx] ?? 'A'
    const letterIdx = letter.charCodeAt(0) - 65
    const optText = baseOptions[letterIdx] ?? baseOptions[0]
    return {
      questionId: q.id,
      answer: `${letter}. ${optText}`,
      acceptedAnswers: [letter, `(${letter})`],
      explanationZh: `解析：答案為 ${letter}，第二段明確指出相關證據。`,
      likelyMisconceptionZh: '選其他選項者因部分線索誤判。',
      followUpZh: null,
    }
  })

  return pkg
}

describe('MCQ answer-position leakage telemetry', () => {
  it('reports all-A concentration without blocking publication', () => {
    const pkg = make12McqPackage(Array.from({ length: 12 }, () => 'A'))
    const report = auditCurriculumPackage(pkg)
    expect(report.passed).toBe(true)
    const findings = report.findings.filter((f) => f.dimension === 'mcq-position-leakage')
    expect(findings.some((f) => f.severity === 'warning' && f.message.includes('run >= 4'))).toBe(true)
    expect(findings.some((f) => f.severity === 'warning' && f.message.includes('嚴重答案位置集中洩漏'))).toBe(true)
  })

  it('reports strongly concentrated patterns without blocking publication', () => {
    const concentrated = ['A', 'A', 'A', 'B', 'A', 'A', 'A', 'C', 'A', 'A', 'A', 'D']
    const report = auditCurriculumPackage(make12McqPackage(concentrated))
    expect(report.passed).toBe(true)
    const findings = report.findings.filter((f) => f.dimension === 'mcq-position-leakage')
    expect(findings.some((f) => f.severity === 'warning' && f.message.includes('過度集中於位置 "A"'))).toBe(true)
  })

  it('reports long identical-position runs without blocking publication', () => {
    const longRun = ['A', 'A', 'A', 'A', 'B', 'B', 'B', 'C', 'C', 'C', 'D', 'D']
    const report = auditCurriculumPackage(make12McqPackage(longRun))
    expect(report.passed).toBe(true)
    const findings = report.findings.filter((f) => f.dimension === 'mcq-position-leakage')
    expect(findings.some((f) => f.severity === 'warning' && f.message.includes('run >= 4'))).toBe(true)
  })

  it('accepts naturally mixed distributions without requiring artificial 25/25/25/25 balancing', () => {
    // 1. Equal balanced distribution (3 A, 3 B, 3 C, 3 D)
    const dist1 = ['A', 'B', 'C', 'D', 'A', 'B', 'C', 'D', 'A', 'B', 'C', 'D']
    const report1 = auditCurriculumPackage(make12McqPackage(dist1))
    expect(report1.findings.filter((f) => f.dimension === 'mcq-position-leakage')).toEqual([])
    expect(report1.passed).toBe(true)

    // 2. Natural variation with pairs (3 A, 3 B, 3 C, 3 D, maxRun = 2)
    const dist2 = ['A', 'A', 'B', 'C', 'B', 'B', 'C', 'D', 'A', 'C', 'D', 'D']
    const report2 = auditCurriculumPackage(make12McqPackage(dist2))
    expect(report2.findings.filter((f) => f.dimension === 'mcq-position-leakage')).toEqual([])
    expect(report2.passed).toBe(true)

    // 3. Natural variation with run of 3 (maxRun = 3, allowed)
    const dist3 = ['A', 'A', 'A', 'B', 'B', 'C', 'C', 'D', 'D', 'A', 'B', 'C']
    const report3 = auditCurriculumPackage(make12McqPackage(dist3))
    expect(report3.findings.filter((f) => f.dimension === 'mcq-position-leakage')).toEqual([])
    expect(report3.passed).toBe(true)

    // 4. Uneven natural distribution (5 A, 3 B, 2 C, 2 D = 41.7% max)
    const dist4 = ['A', 'B', 'A', 'C', 'A', 'D', 'B', 'C', 'A', 'B', 'D', 'C']
    const report4 = auditCurriculumPackage(make12McqPackage(dist4))
    expect(report4.findings.filter((f) => f.dimension === 'mcq-position-leakage')).toEqual([])
    expect(report4.passed).toBe(true)

    // 5. Uneven natural distribution (6 A, 3 B, 2 C, 1 D = 50% max)
    const dist5 = ['A', 'B', 'A', 'A', 'B', 'C', 'D', 'A', 'B', 'C', 'A', 'D']
    const report5 = auditCurriculumPackage(make12McqPackage(dist5))
    expect(report5.findings.filter((f) => f.dimension === 'mcq-position-leakage')).toEqual([])
    expect(report5.passed).toBe(true)
  })

  it('reorders question options while preserving semantic answer correctness and distractor explanations', () => {
    const question = {
      id: 'Q1',
      prompt: 'Why does Mina test the robot again?',
      options: ['To isolate the error', 'To buy new parts', 'To quit the club', 'To paint the robot'],
    }
    const answer = {
      questionId: 'Q1',
      answer: 'A. To isolate the error',
      acceptedAnswers: ['A', '(A)'],
      explanationZh: '第 3 句明確說明答案為 A，選 B 者忽略了材料庫存，選 C 者誤解態度。',
      likelyMisconceptionZh: '選 B 者常因看見零件而過度推論。',
      followUpZh: null,
    }

    // Swap position 0 (A) with position 1 (B): permutation [1, 0, 2, 3]
    const { question: reorderedQ, answerItem: reorderedA } = reorderQuestionOptions(
      question,
      [1, 0, 2, 3],
      answer,
    )

    // Options are reordered
    expect(reorderedQ.options).toEqual(['To buy new parts', 'To isolate the error', 'To quit the club', 'To paint the robot'])
    // Answer is now B
    expect(reorderedA?.answer).toBe('B. To isolate the error')
    expect(reorderedA?.acceptedAnswers).toEqual(['B', '(B)'])
    // Explanation and misconceptions mapped correctly: A -> B, B -> A
    expect(reorderedA?.explanationZh).toBe('第 3 句明確說明答案為 B，選 A 者忽略了材料庫存，選 C 者誤解態度。')
    expect(reorderedA?.likelyMisconceptionZh).toBe('選 A 者常因看見零件而過度推論。')
  })

  it('can still balance an all-A package as optional deterministic cleanup', () => {
    const pkg = make12McqPackage(Array.from({ length: 12 }, () => 'A'))
    expect(auditCurriculumPackage(pkg).passed).toBe(true)

    const balanced = balanceCurriculumMcqPositions(pkg)
    const report = auditCurriculumPackage(balanced)
    expect(report.findings.filter((f) => f.dimension === 'mcq-position-leakage')).toEqual([])
    expect(report.passed).toBe(true)
    expect(balanced.answers.map((a: any) => a.answer[0])).toEqual(['A', 'B', 'C', 'D', 'A', 'B', 'C', 'D', 'A', 'B', 'C', 'D'])
  })

  it('safely escapes punctuation/parentheses tokens in unapprovedWord regex checks', () => {
    const pkg = make12McqPackage(Array.from({ length: 12 }, (_, i) => (['A', 'B', 'C', 'D'] as const)[i % 4]))
    pkg.studentLesson.reading.blocks[0].text = 'The release note mentioned v1)、dec in passing.'
    pkg.studentLesson.practice[0].questions[0].itemType = 'context-clue'
    pkg.studentLesson.practice[0].questions[0].prompt = 'What does the note mean in context?'
    expect(() => auditCurriculumPackage(pkg)).not.toThrow()
  })

  it('flags student-facing leaks, Read-First contradiction, hardcoded minutes, trivial vocab, and 3/3 all-A MCQs as advisory', async () => {
    const { auditCurriculumPackageForFinisher, buildCriticAdvisorySummary } = await import('./finisher-validate-curriculum-package.js').then(async () => await import('./index.js'))
    const pkg = make12McqPackage(Array.from({ length: 12 }, (_, i) => (i < 3 ? 'A' : (['B', 'C', 'D'] as const)[i % 3])))
    // Keep 3 MCQs all answered A to verify 3/3 all-A advisory warning cleanly
    const targetIds = pkg.learningPlan.targets.map((t: any) => t.id)
    pkg.studentLesson.practice = [pkg.studentLesson.practice[0]]
    pkg.studentLesson.practice[0].questions = pkg.studentLesson.practice[0].questions.slice(0, 2)
    pkg.studentLesson.homework.questions = [
      { id: 'H1', targetIds, itemType: 'short-response', prompt: 'Write one key takeaway.', writingLines: 1, difficulty: 'on-level' },
      { id: 'H2', targetIds, itemType: 'short-response', prompt: 'Write one short reflection.', writingLines: 1, difficulty: 'on-level' },
      { id: 'H3', targetIds, itemType: 'short-response', prompt: 'Write one follow-up sentence.', writingLines: 1, difficulty: 'on-level' },
    ]
    const keptIds = new Set(pkg.studentLesson.practice[0].questions.map((q: any) => q.id))
    pkg.answers = pkg.answers.filter((a: any) => keptIds.has(a.questionId))
    pkg.answers.push(
      { questionId: 'H1', answer: 'Sample takeaway.', acceptedAnswers: [], explanationZh: '範例說明文字。', likelyMisconceptionZh: null, followUpZh: null },
      { questionId: 'H2', answer: 'Sample reflection.', acceptedAnswers: [], explanationZh: '範例說明文字。', likelyMisconceptionZh: null, followUpZh: null },
      { questionId: 'H3', answer: 'Sample follow-up.', acceptedAnswers: [], explanationZh: '範例說明文字。', likelyMisconceptionZh: null, followUpZh: null },
    )
    for (const q of pkg.studentLesson.practice[0].questions) q.targetIds = targetIds
    const shortStages = [
      { id: 'prac-ind', stage: 'independent', titleZh: '練習', instructionsZh: '請完成下列問題。', qid: 'I1', prompt: 'Write one sentence.' },
      { id: 'prac-prod', stage: 'production', titleZh: '產出', instructionsZh: '請寫一句話。', qid: 'P1', prompt: 'Write one sentence using the rule.' },
      { id: 'prac-ret', stage: 'retrieval', titleZh: '提取', instructionsZh: '請再寫一次。', qid: 'R1', prompt: 'Write one takeaway sentence.' },
    ]
    for (const s of shortStages) {
      pkg.studentLesson.practice.push({
        id: s.id, stage: s.stage, titleZh: s.titleZh, instructionsZh: s.instructionsZh, hintZh: null,
        questions: [{ id: s.qid, targetIds, itemType: 'short-response', prompt: s.prompt, writingLines: 1, difficulty: 'on-level' }],
      })
      pkg.answers.push({ questionId: s.qid, answer: 'Sample.', acceptedAnswers: [], explanationZh: '範例說明文字。', likelyMisconceptionZh: null, followUpZh: null })
    }
    pkg.studentLesson.practice.push({
      id: 'prac-cap', stage: 'cap-transfer', titleZh: '轉移', instructionsZh: '請選出最合適的答案。', hintZh: null,
      questions: [{ id: 'C1', targetIds, itemType: 'inference', prompt: 'Which option best fits the clue?', options: ['A clue option.', 'Wrong B.', 'Wrong C.', 'Wrong D.'], writingLines: 0, difficulty: 'on-level' }],
    })
    pkg.answers.push({ questionId: 'C1', answer: 'A. A clue option.', acceptedAnswers: ['A', '(A)'], explanationZh: '依據文章線索選 A。', likelyMisconceptionZh: null, followUpZh: null })
    pkg.learningPlan.estimatedMinutes = 70
    pkg.studentLesson.opening.howToUseZh = '請閱讀本文，約 90 分鐘完成。'
    pkg.studentLesson.reading.blocks[0].text = 'Moderators published a constitution guideline describing autonomous collaborators across jurisdictions.'
    pkg.studentLesson.vocabulary = [
      { id: 'v-about', word: 'about', partOfSpeech: 'prep.', meaningZh: '關於', pronunciationHint: null, exampleEn: 'It is about rules.', exampleZh: '這是關於規則。', status: 'new' },
      { id: 'v-story', word: 'story', partOfSpeech: 'n.', meaningZh: '故事', pronunciationHint: null, exampleEn: 'Read the story.', exampleZh: '閱讀這個故事。', status: 'new' },
      ...pkg.studentLesson.vocabulary,
    ]
    pkg.studentLesson.instruction[0] = {
      ...pkg.studentLesson.instruction[0],
      explanationZh: '請看上面的 fact-box 整理，並參考 q3-u3。',
    }
    pkg.parentSummary.focusZh = '本週重點練習（supported）。'
    pkg.answers[0].followUpZh = '寫完後請檢查你的 q6 句子。'

    const report = auditCurriculumPackage(pkg)
    expect(report.findings.filter((f) => f.severity === 'critical')).toEqual([])
    expect(report.passed).toBe(true)
    expect(auditCurriculumPackageForFinisher(pkg).passed).toBe(true)
    const lexicalWarnings = report.findings.filter((f) => f.dimension === 'lexical-ceiling')
    expect(lexicalWarnings.some((f) => f.severity === 'warning' && f.message.includes('偏基礎詞彙'))).toBe(true)
    const leakWarnings = report.findings.filter((f) => f.dimension === 'student-facing-leakage')
    expect(leakWarnings.every((f) => f.severity === 'warning')).toBe(true)
    expect(leakWarnings.some((f) => f.message.includes('q3-u3'))).toBe(true)
    expect(leakWarnings.some((f) => f.message.includes('fact-box'))).toBe(true)
    expect(leakWarnings.some((f) => f.message.includes('supported'))).toBe(true)
    expect(leakWarnings.some((f) => f.message.includes('90 分鐘'))).toBe(true)
    expect(leakWarnings.some((f) => f.message.includes('q6'))).toBe(true)
    const mcqWarnings = report.findings.filter((f) => f.dimension === 'mcq-position-leakage')
    expect(mcqWarnings.some((f) => f.severity === 'warning' && f.message.includes('所有 3 題'))).toBe(true)

    const summary = buildCriticAdvisorySummary(pkg)
    expect(summary).toContain('[lexical-ceiling]')
    expect(summary).toContain('[student-facing-leakage]')
    expect(summary).toContain('[mcq-position-leakage]')
  })
})

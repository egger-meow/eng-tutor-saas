import { describe, expect, it } from 'vitest'
import { buildWeek2Blueprint, isWeek1FreeUnlockEligible } from './week2-blueprint'
import type { SubmissionResult } from './student-material-api'

const baseSubmission: SubmissionResult = {
  submitted_at: '2026-12-25T10:00:00Z',
  answers: { q1: 'A', q2: 'B' },
  self_check: [],
  results: [
    {
      question_id: 'q1',
      status: 'correct',
      correct_answer: 'A',
    },
    {
      question_id: 'q2',
      status: 'incorrect',
      correct_answer: 'C',
      likely_misconception_zh: '複數名詞搭配的 be 動詞容易誤用 is，應使用 are。',
    },
  ],
}

describe('isWeek1FreeUnlockEligible', () => {
  it('returns true only when Week 1 is submitted, unpaid, and has no accepted next job', () => {
    expect(isWeek1FreeUnlockEligible({
      material: { week_number: 1 },
      submission: baseSubmission,
      hasActivePaidSubscription: false,
      hasAcceptedNextJob: false,
    })).toBe(true)

    expect(isWeek1FreeUnlockEligible({
      material: { week_number: 1 },
      submission: null,
      hasActivePaidSubscription: false,
      hasAcceptedNextJob: false,
    })).toBe(false)

    expect(isWeek1FreeUnlockEligible({
      material: { week_number: 1 },
      submission: baseSubmission,
      hasActivePaidSubscription: true,
      hasAcceptedNextJob: false,
    })).toBe(false)

    expect(isWeek1FreeUnlockEligible({
      material: { week_number: 2 },
      submission: baseSubmission,
      hasActivePaidSubscription: false,
      hasAcceptedNextJob: false,
    })).toBe(false)
  })
})

describe('buildWeek2Blueprint', () => {
  it('extracts real missed concepts, homework completion, reflection wish, and exam sprint', () => {
    const bp = buildWeek2Blueprint({
      childName: '小宇',
      materialTitle: 'Minecraft 紅石電腦',
      submission: baseSubmission,
      homeworkSubmission: {
        submitted_at: '2026-12-26T08:00:00Z',
        answers: {},
        results: [baseSubmission.results[0]],
      },
      reflection: {
        material_id: 'm1',
        difficulty_feel: 'hard',
        next_topic_wish: 'custom',
        custom_topic_note: '太陽能電池的原理',
        source: 'child_desk',
        updated_at: '2026-12-25T10:05:00Z',
      },
      examSprint: {
        active: true,
        daysUntil: 12,
        label: '第二次段考',
        scope: 'Unit 3-4',
      },
    })

    expect(bp.strengthLine).toContain('1 / 2 題')
    expect(bp.strengthLine).toContain('已完成隔天複習')
    expect(bp.evidence).toContain('複數名詞搭配的 be 動詞')
    expect(bp.pacingAdjustment).toContain('中文提示')
    expect(bp.topicDirection).toContain('太陽能電池的原理')
    expect(bp.examScopeLine).toContain('第二次段考')
  })

  it.each([[], ['unanswered'], ['open_review'], ['correct', 'unanswered']] as string[][])
    ('does not infer mastery from incomplete evidence %s', (...statuses) => {
      const results = statuses.map((status, i) => ({ ...baseSubmission.results[0], question_id: String(i), status })) as SubmissionResult['results']
      const bp = buildWeek2Blueprint({ childName: '測試', submission: { ...baseSubmission, results } })
      expect(JSON.stringify(bp)).not.toMatch(/全對|答對率|已完成本次/)
      if (statuses.includes('unanswered')) expect(bp.strengthLine).toContain('未作答')
    })

  it('keeps the cited misconception and the next exercise on the same scored item', () => {
    const questions = ['detail', 'grammar', 'inference'].map((itemType, i) => ({ id: 'q' + i, itemType, prompt: 'Choose' }))
    const submission: SubmissionResult = { ...baseSubmission, results: [
      { question_id: 'q0', status: 'incorrect', correct_answer: 'A', explanation_zh: '時間不同。' },
      { question_id: 'q1', status: 'incorrect', correct_answer: 'B', likely_misconception_zh: '主詞不同。' },
      { question_id: 'q2', status: 'open_review', correct_answer: null, explanation_zh: '未評分的推論' },
    ] }
    const build = (reviewId: string) => buildWeek2Blueprint({ childName: '測試', questions, submission, reviewId })
    expect(build('q1')).toMatchObject({ focus: '文法', evidence: '主詞不同。', practice: expect.stringContaining('換掉主詞') })
    expect(build('q2').evidence).toBe('時間不同。')
    expect(build('missing').practice).toContain('相似選項')
  })

  it('grounds a practice suggestion only in matched scored questions', () => {
    const bp = buildWeek2Blueprint({
      childName: '小宇',
      questions: ['detail', 'inference', 'grammar'].map((itemType, i) => ({ id: String(i), itemType, prompt: 'Choose' })),
      submission: { ...baseSubmission, results: [
        { question_id: '0', status: 'correct', correct_answer: 'A' },
        { question_id: '1', status: 'incorrect', correct_answer: 'B' },
        { question_id: '2', status: 'unanswered', correct_answer: null },
      ] },
    })
    expect(bp.strengthLine).toContain('小宇這次答對了「找細節」')
    expect(bp.strengthLine).toContain('「推論」有答錯')
    expect(bp.practice).toContain('兩個線索')
    expect(bp.strengthLine).not.toContain('文法')
  })

  it('uses honest fallbacks when score is 100% and no reflection was submitted', () => {
    const perfectSubmission: SubmissionResult = {
      ...baseSubmission,
      results: [{ question_id: 'q1', status: 'correct', correct_answer: 'A' }],
    }
    const bp = buildWeek2Blueprint({
      childName: '小安',
      submission: perfectSubmission,
      homeworkSubmission: null,
      reflection: null,
      examSprint: null,
    })

    expect(bp.evidence).toContain('全對')
    expect(bp.pacingAdjustment).toBe('')
    expect(bp.practice).toContain('理由')
    expect(bp.topicDirection).toContain('延續 小安 的興趣檔案')
    expect(bp.examScopeLine).toBeNull()
  })

  it('does not overpromise exam scope alignment when no active examSprint is set', () => {
    const bp = buildWeek2Blueprint({
      childName: '小宇',
      submission: baseSubmission,
      reflection: {
        material_id: 'm1',
        difficulty_feel: 'just_right',
        next_topic_wish: 'exam_sprint',
        custom_topic_note: null,
        source: 'child_desk',
        updated_at: '2026-12-25T10:05:00Z',
      },
      examSprint: null,
    })
    expect(bp.topicDirection).toContain('歡迎在檔案補上段考日期與範圍')
    expect(bp.topicDirection).not.toContain('重點對齊校內考試範圍')
  })
})

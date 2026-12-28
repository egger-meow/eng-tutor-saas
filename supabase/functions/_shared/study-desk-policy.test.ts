import { describe, expect, it } from 'vitest'
import {
  analyzeSubmissionQuality,
  extractPolicyQuestionsFromLesson,
  filterSubmissionForStudyDesk,
  hashStudyDeskToken,
  type PolicyQuestion,
} from './study-desk-policy'

describe('study-desk-policy', () => {
  it('hashes tokens deterministically per secret', async () => {
    const h1 = await hashStudyDeskToken('token-abc', 'secret-1')
    const h2 = await hashStudyDeskToken('token-abc', 'secret-1')
    const h3 = await hashStudyDeskToken('token-abc', 'secret-2')
    expect(h1).toBe(h2)
    expect(h1).not.toBe(h3)
    expect(h1).toHaveLength(64)
  })

  it('strips results and keys when revealResults is false', () => {
    const filtered = filterSubmissionForStudyDesk(
      {
        submitted_at: '2026-12-21T00:00:00Z',
        submitted_via: 'study_desk',
        answers: { q1: 'A', q2: 'My answer' },
        self_check: ['item1'],
        results: [
          {
            question_id: 'q1',
            status: 'correct',
            correct_answer: 'A',
            explanation_zh: 'Hidden explanation',
            likely_misconception_zh: 'Hidden misconception',
          },
          { question_id: 'q2', status: 'open_review', correct_answer: 'Sample answer' },
        ],
        flagged_question_ids: ['q2'],
      },
      false,
    )

    expect(filtered).toEqual({
      submitted_at: '2026-12-21T00:00:00Z',
      reveal_results: false,
      submitted_via: 'study_desk',
      answered_count: 2,
      total_count: 2,
    })
    expect(JSON.stringify(filtered)).not.toContain('Sample answer')
    expect(JSON.stringify(filtered)).not.toContain('correct_answer')
    expect(JSON.stringify(filtered)).not.toContain('Hidden explanation')
    expect(JSON.stringify(filtered)).not.toContain('Hidden misconception')
  })

  it('preserves per-question results when revealResults is true', () => {
    const filtered = filterSubmissionForStudyDesk(
      {
        submitted_at: '2026-12-21T00:00:00Z',
        submitted_via: 'study_desk',
        answers: { q1: 'A' },
        self_check: [],
        results: [{ question_id: 'q1', status: 'correct', correct_answer: 'A',
          explanation_zh: 'Released explanation', likely_misconception_zh: 'Released hint' }],
        flagged_question_ids: [],
      },
      true,
    )

    expect(filtered?.reveal_results).toBe(true)
    expect(filtered?.results).toHaveLength(1)
    expect(filtered?.results?.[0]).toEqual({
      question_id: 'q1', status: 'correct', correct_answer: 'A',
      explanation_zh: 'Released explanation', likely_misconception_zh: 'Released hint',
    })
  })

  it('detects missing questions and partial table responseUnits', () => {
    const questions: PolicyQuestion[] = [
      { id: 'q1', options: ['A. one', 'B. two'] },
      {
        id: 'q2',
        responseLayout: {
          type: 'table',
          rows: [
            { cells: [{ responseUnitId: 'q2_a' }, { responseUnitId: 'q2_b' }] },
          ],
        },
      },
    ]

    const partial = analyzeSubmissionQuality(questions, { q1: 'A', q2_a: 'filled' })
    expect(partial.missingQuestionIds).toEqual(['q2'])
    expect(partial.missingUnitIds).toEqual(['q2_b'])

    const complete = analyzeSubmissionQuality(questions, { q1: 'A', q2_a: 'Yes', q2_b: 'No' })
    expect(complete.missingQuestionIds).toEqual([])
    expect(complete.flaggedQuestionIds).toEqual([])
  })

  it('flags obvious gibberish/copy-paste while never flagging genuine short English answers', () => {
    const questions: PolicyQuestion[] = [
      { id: 'q1', prompt: 'Write a short response.' },
      { id: 'q2', prompt: 'Why did the character leave the room early?' },
      { id: 'q3', prompt: 'Describe your weekend.' },
      { id: 'q4', prompt: 'Explain the rule.' },
      { id: 'q5', prompt: 'Give one example.' },
      { id: 'q6', prompt: 'What did he say?' },
    ]

    const report = analyzeSubmissionQuality(questions, {
      q1: 'Yes.',
      q2: 'Why did the character leave the room early?',
      q3: 'asdfghjkl',
      q4: 'aaaaa',
      q5: 'He ran.',
      q6: '12345',
    })

    expect(report.missingQuestionIds).toEqual([])
    expect(report.flaggedQuestionIds).toContain('q2') // copied prompt
    expect(report.flaggedQuestionIds).toContain('q3') // keyboard mash
    expect(report.flaggedQuestionIds).toContain('q4') // repeated char
    expect(report.flaggedQuestionIds).toContain('q6') // digits only
    expect(report.flaggedQuestionIds).not.toContain('q1') // valid short "Yes."
    expect(report.flaggedQuestionIds).not.toContain('q5') // valid short "He ran."
  })

  it('flags identical text pasted across 3+ questions and warns on 6+ identical MCQs', () => {
    const questions: PolicyQuestion[] = [
      { id: 'm1', options: ['A. 1', 'B. 2'] },
      { id: 'm2', options: ['A. 1', 'B. 2'] },
      { id: 'm3', options: ['A. 1', 'B. 2'] },
      { id: 'm4', options: ['A. 1', 'B. 2'] },
      { id: 'm5', options: ['A. 1', 'B. 2'] },
      { id: 'm6', options: ['A. 1', 'B. 2'] },
      { id: 'w1', prompt: 'P1' },
      { id: 'w2', prompt: 'P2' },
      { id: 'w3', prompt: 'P3' },
    ]

    const report = analyzeSubmissionQuality(questions, {
      m1: 'A',
      m2: 'A',
      m3: 'A',
      m4: 'A',
      m5: 'A',
      m6: 'A',
      w1: 'idk lol',
      w2: 'idk lol',
      w3: 'idk lol',
    })

    expect(report.mcqStreakWarning).toBe(true)
    expect(report.flaggedQuestionIds).toEqual(['w1', 'w2', 'w3'])
  })

  it('excludes homework questions from main-lesson required submission policy', () => {
    const questions = extractPolicyQuestionsFromLesson({
      practice: [
        { id: 'p1', stage: 'guided', questions: [{ id: 'q1', options: ['A', 'B'] }] },
        { id: 'm-1', stage: 'mission', optionalExtension: true, questions: [{ id: 'E1', prompt: 'Ext' }] },
      ],
      homework: {
        purposeZh: '隔天複習',
        questions: [{ id: 'h1', options: ['A', 'B'] }],
      },
    })
    expect(questions.map(q => q.id)).toEqual(['q1'])
  })
})

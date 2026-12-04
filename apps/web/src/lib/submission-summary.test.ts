import { describe, expect, it } from 'vitest'
import { summarizeSubmission } from './submission-summary'
import type { StudentLesson } from '../types/student-material'

const sampleLesson: Pick<StudentLesson, 'practice' | 'homework'> = {
  practice: [
    {
      id: 'stage-1',
      titleZh: '練習',
      questions: [
        { id: 'mc-1', prompt: 'Q1', options: ['A', 'B', 'C', 'D'] },
        { id: 'mc-2', prompt: 'Q2', options: ['A', 'B', 'C', 'D'] },
        { id: 'mc-3', prompt: 'Q3', options: ['A', 'B', 'C', 'D'] },
        { id: 'open-1', prompt: 'Q4' },
      ],
    },
  ],
  homework: {
    purposeZh: '課後練習',
    questions: [
      { id: 'hw-1', prompt: 'H1' },
      { id: 'hw-2', prompt: 'H2' },
    ],
  },
}

describe('summarizeSubmission', () => {
  it('separates answered count, objective multiple-choice score, and open review count', () => {
    const summary = summarizeSubmission(sampleLesson, [
      { question_id: 'mc-1', status: 'correct' },
      { question_id: 'mc-2', status: 'incorrect' },
      { question_id: 'mc-3', status: 'unanswered' },
      { question_id: 'open-1', status: 'open_review' },
      { question_id: 'hw-1', status: 'open_review' },
      { question_id: 'hw-2', status: 'unanswered' },
    ])

    expect(summary).toEqual({
      answered: 4,
      total: 6,
      objectiveCorrect: 1,
      objectiveTotal: 3,
      openReview: 2,
    })
  })

  it('handles packets with zero objective questions without NaN or mixed scoring', () => {
    const summary = summarizeSubmission(
      { practice: [{ id: 's1', titleZh: '簡答', questions: [{ id: 'o1', prompt: 'Write.' }] }] },
      [{ question_id: 'o1', status: 'open_review' }],
    )

    expect(summary).toEqual({
      answered: 1,
      total: 1,
      objectiveCorrect: 0,
      objectiveTotal: 0,
      openReview: 1,
    })
  })

  it('falls back to result status when a submitted question is not in lesson options', () => {
    const summary = summarizeSubmission(
      { practice: [] },
      [
        { question_id: 'x1', status: 'correct' },
        { question_id: 'x2', status: 'incorrect' },
        { question_id: 'x3', status: 'open_review' },
      ],
    )

    expect(summary).toEqual({
      answered: 3,
      total: 3,
      objectiveCorrect: 1,
      objectiveTotal: 2,
      openReview: 1,
    })
  })
})

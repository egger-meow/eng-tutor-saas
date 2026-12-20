import { describe, expect, it } from 'vitest'
import type { Question } from '../types/student-material'
import { analyzeSubmissionQuality } from './submission-quality'

describe('analyzeSubmissionQuality', () => {
  it('blocks when any question or table cell is blank', () => {
    const questions: Question[] = [
      { id: 'q1', prompt: 'MCQ', options: ['A. one', 'B. two'] },
      {
        id: 'q2',
        prompt: 'Fill table',
        responseLayout: {
          type: 'table',
          headers: ['A', 'B'],
          rows: [{ cells: [{ responseUnitId: 'u1' }, { responseUnitId: 'u2' }] }],
        },
      },
    ]

    const res = analyzeSubmissionQuality(questions, { q1: 'A', u1: 'yes' })
    expect(res.missingQuestionIds).toEqual(['q2'])
    expect(res.missingUnitIds).toEqual(['u2'])
  })

  it('does not flag genuine short English answers', () => {
    const questions: Question[] = [
      { id: 'q1', prompt: 'Did he go?' },
      { id: 'q2', prompt: 'Who ran?' },
    ]
    const res = analyzeSubmissionQuality(questions, { q1: 'Yes.', q2: 'He ran.' })
    expect(res.missingQuestionIds).toEqual([])
    expect(res.flaggedQuestionIds).toEqual([])
  })

  it('warns on keyboard mash, repeated characters, copied prompt, and 3x duplicates', () => {
    const questions: Question[] = [
      { id: 'q1', prompt: 'Why did the dog bark at the mailman?' },
      { id: 'q2', prompt: 'Write a sentence.' },
      { id: 'q3', prompt: 'Explain why.' },
      { id: 'q4', prompt: 'D1' },
      { id: 'q5', prompt: 'D2' },
      { id: 'q6', prompt: 'D3' },
    ]
    const res = analyzeSubmissionQuality(questions, {
      q1: 'Why did the dog bark at the mailman?',
      q2: 'asdfgh',
      q3: 'aaaaa',
      q4: 'same text',
      q5: 'same text',
      q6: 'same text',
    })
    expect(res.flaggedQuestionIds).toEqual(['q1', 'q2', 'q3', 'q4', 'q5', 'q6'])
  })
})

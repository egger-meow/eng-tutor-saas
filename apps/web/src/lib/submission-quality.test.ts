import { describe, expect, it } from 'vitest'
import { analyzeSubmissionQuality, isOptionalExtensionStage } from './submission-quality'

describe('submission-quality optional Golden Week 1 extensions', () => {
  it('identifies m-* mission stages with E-prefixed questions as optional extensions', () => {
    expect(isOptionalExtensionStage({
      id: 'm-2',
      stage: 'mission',
      questions: [
        { id: 'E1', prompt: 'Rewrite note 1' },
        { id: 'E2', prompt: 'Rewrite note 2' },
      ],
    })).toBe(true)

    expect(isOptionalExtensionStage({
      id: 'stage-1',
      stage: 'guided',
      questions: [
        { id: 'P1', prompt: 'Choose the best answer', options: ['A', 'B', 'C', 'D'] },
      ],
    })).toBe(false)
  })

  it('allows submitting when required questions are answered and optional E1..E8 are blank', () => {
    const requiredQuestions = [
      { id: 'P1', prompt: 'Core MCQ', options: ['a', 'b', 'c', 'd'] },
      { id: 'H1', prompt: 'Homework MCQ', options: ['a', 'b', 'c', 'd'] },
    ]
    const report = analyzeSubmissionQuality(requiredQuestions, {
      P1: 'A',
      H1: 'B',
    })
    expect(report.missingQuestionIds).toEqual([])
    expect(report.missingUnitIds).toEqual([])
  })
})

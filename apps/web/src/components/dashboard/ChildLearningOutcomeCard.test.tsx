import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Material } from '../../lib/materials'

let mockProgress: {
  loading: boolean
  failed: boolean
  started: boolean
  submission: {
    submitted_at: string
    results: Array<{ question_id: string; status: string; correct_answer: string | null }>
  } | null
} = {
  loading: false,
  failed: false,
  started: false,
  submission: null,
}

vi.mock('../materials/MaterialProgress', () => ({
  useMaterialProgress: () => mockProgress,
}))

import { ChildLearningOutcomeCard } from './ChildLearningOutcomeCard'

const sampleMaterial: Material = {
  id: 'mat-1',
  child_id: 'child-1',
  material_week: '2026-W52',
  week_number: 1,
  revision: 1,
  student_pdf_path: '',
  parent_answer_pdf_path: '',
  feedback: null,
  answer_unlock_requires_submission: true,
  created_at: '2026-12-26T00:00:00Z',
  generation_summary: {
    title: 'Redstone Logic',
    learningFocus: '現在簡單式與複數名詞搭配',
  },
}

describe('ChildLearningOutcomeCard', () => {
  it('renders ready state when child has not started', () => {
    mockProgress = { loading: false, failed: false, started: false, submission: null }
    const html = renderToStaticMarkup(
      <ChildLearningOutcomeCard material={sampleMaterial} childName="小宇" />,
    )
    expect(html).toContain('本週學習重點')
    expect(html).toContain('現在簡單式與複數名詞搭配')
    expect(html).not.toContain('預覽本週教材 →')
  })

  it('renders consolidated outcome summary when submitted', () => {
    mockProgress = {
      loading: false,
      failed: false,
      started: true,
      submission: {
        submitted_at: '2026-12-26T08:00:00Z',
        results: [
          { question_id: 'q1', status: 'correct', correct_answer: 'A' },
          { question_id: 'q2', status: 'correct', correct_answer: 'B' },
          { question_id: 'q3', status: 'incorrect', correct_answer: 'C' },
        ],
      },
    }
    const html = renderToStaticMarkup(
      <ChildLearningOutcomeCard
        material={sampleMaterial}
        childName="小宇"
        examSprint={{ active: true, daysUntil: 5, label: '二段', scope: 'U5-U6' }}
      />,
    )
    expect(html).toContain('線上作答摘要')
    expect(html).toContain('2 / 3')
    expect(html).toContain('1 題')
    expect(html).toContain('段考倒數 5 天')
    expect(html).not.toContain('查看作答與解析 →')
  })
})

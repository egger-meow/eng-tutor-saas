import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HomeworkReviewPanel } from './HomeworkReviewPanel'
import type { HomeworkSection } from '../../../types/student-material'

const sampleHomework: HomeworkSection = {
  purposeZh: '隔天提取複習',
  estimatedMinutes: 11,
  questions: [
    { id: 'h1', prompt: 'Homework 1', options: ['A', 'B'] },
    { id: 'h2', prompt: 'Homework 2', options: ['A', 'B'] },
  ],
}

describe('HomeworkReviewPanel', () => {
  it('shows independent homework submit prompt and draft save status before homework submission', () => {
    const html = renderToStaticMarkup(
      <HomeworkReviewPanel
        homework={sampleHomework}
        answers={{ h1: 'A' }}
        homeworkSubmission={null}
        revealResults={true}
        busy={false}
        draftSaveStatus="saved"
        onSubmitHomework={vi.fn()}
      />,
    )
    expect(html).toContain('隔天複習（約 11 分鐘）')
    expect(html).toContain('已寫 1 / 2 題（獨立交卷，不影響主課完成）')
    expect(html).toContain('✓ 複習草稿已自動儲存')
    expect(html).toContain('送出隔天複習')
    expect(html).not.toContain('disabled=""')
  })

  it('shows partial completion notice when only part of homework was submitted', () => {
    const html = renderToStaticMarkup(
      <HomeworkReviewPanel
        homework={sampleHomework}
        answers={{ h1: 'A' }}
        homeworkSubmission={{
          submitted_at: '2026-12-27T08:00:00Z',
          answers: { h1: 'A' },
          results: [
            { question_id: 'h1', status: 'correct', correct_answer: 'A' },
            { question_id: 'h2', status: 'unanswered', correct_answer: 'A' },
          ],
          submitted_via: 'study_desk',
          reveal_results: true,
        }}
        revealResults={true}
        busy={false}
        onSubmitHomework={vi.fn()}
      />,
    )
    expect(html).toContain('✓ 已送出部分複習（完成 1 / 2 題，作答已鎖定）')
  })

  it('shows objective score when homework is submitted and revealResults is true', () => {
    const html = renderToStaticMarkup(
      <HomeworkReviewPanel
        homework={sampleHomework}
        answers={{ h1: 'A', h2: 'B' }}
        homeworkSubmission={{
          submitted_at: '2026-12-27T08:00:00Z',
          answers: { h1: 'A', h2: 'B' },
          results: [
            { question_id: 'h1', status: 'correct', correct_answer: 'A' },
            { question_id: 'h2', status: 'incorrect', correct_answer: 'A' },
          ],
          submitted_via: 'study_desk',
          reveal_results: true,
        }}
        revealResults={true}
        busy={false}
        onSubmitHomework={vi.fn()}
      />,
    )
    expect(html).toContain('✓ 隔天複習已完成')
    expect(html).toContain('1 / 2')
  })

  it('hides score when revealResults is false', () => {
    const html = renderToStaticMarkup(
      <HomeworkReviewPanel
        homework={sampleHomework}
        answers={{ h1: 'A', h2: 'B' }}
        homeworkSubmission={{
          submitted_at: '2026-12-27T08:00:00Z',
          answers: { h1: 'A', h2: 'B' },
          results: [],
          submitted_via: 'study_desk',
          reveal_results: false,
        }}
        revealResults={false}
        busy={false}
        onSubmitHomework={vi.fn()}
      />,
    )
    expect(html).toContain('✓ 隔天複習已完成')
    expect(html).toContain('已記錄這次的複習作答')
    expect(html).not.toContain('答對')
  })
})

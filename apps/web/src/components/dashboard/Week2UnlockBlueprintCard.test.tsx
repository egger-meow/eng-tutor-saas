import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Week2UnlockBlueprintCard } from './Week2UnlockBlueprintCard'
import type { SubmissionResult } from '../../lib/student-material-api'

const sampleSubmission: SubmissionResult = {
  submitted_at: '2026-12-25T10:00:00Z',
  answers: { q1: 'B' },
  self_check: [],
  results: [
    {
      question_id: 'q1',
      status: 'incorrect',
      correct_answer: 'A',
      likely_misconception_zh: '主詞與動詞單複數一致容易混淆。',
    },
  ],
}

describe('Week2UnlockBlueprintCard', () => {
  it('renders locked blueprint card with real evidence and billing unlock CTA', () => {
    const html = renderToStaticMarkup(
      <Week2UnlockBlueprintCard
        childId="child-123"
        childName="小宇"
        materialId="mat-456"
        materialTitle="Minecraft 紅石電腦"
        submission={sampleSubmission}
        reflection={{
          material_id: 'mat-456',
          difficulty_feel: 'just_right',
          next_topic_wish: 'keep_interest',
          custom_topic_note: null,
          source: 'child_desk',
          updated_at: '2026-12-25T10:05:00Z',
        }}
      />,
    )

    expect(html).toContain('第 2 份專屬教材設計單已就緒')
    expect(html).toContain('主詞與動詞單複數一致容易混淆')
    expect(html).toContain('維持目前節奏')
    expect(html).toContain('繼續目前這個興趣主題')
    expect(html).toContain('訂閱並立即啟動製作第 2 份')
    expect(html).toContain('/billing?childId=child-123')
  })
})

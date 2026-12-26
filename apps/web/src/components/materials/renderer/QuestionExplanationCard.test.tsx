import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { QuestionExplanationCard } from './QuestionExplanationCard'

describe('QuestionExplanationCard', () => {
  it('shows explanation_zh and likely_misconception_zh for wrong MCQ', () => {
    const html = renderToStaticMarkup(
      <QuestionExplanationCard
        result={{
          question_id: 'q3',
          status: 'incorrect',
          correct_answer: 'B',
          explanation_zh: '後面的 two redstone blocks 是複數，所以要用 are。',
          likely_misconception_zh: '容易看到 There 就直接選 is。',
        }}
      />,
    )
    expect(html).toContain('為什麼？')
    expect(html).toContain('後面的 two redstone blocks 是複數，所以要用 are。')
    expect(html).toContain('常見誤區：')
    expect(html).toContain('容易看到 There 就直接選 is。')
  })

  it('shows collapsible details for correct MCQ when explanation exists', () => {
    const html = renderToStaticMarkup(
      <QuestionExplanationCard
        result={{
          question_id: 'q1',
          status: 'correct',
          correct_answer: 'A',
          explanation_zh: '主詞為單數第三人稱，動詞加 s。',
        }}
      />,
    )
    expect(html).toContain('<details')
    expect(html).toContain('看解析')
    expect(html).toContain('主詞為單數第三人稱，動詞加 s。')
  })

  it('shows reference direction and non-graded self-check pills for open_review', () => {
    const html = renderToStaticMarkup(
      <QuestionExplanationCard
        result={{
          question_id: 'q6',
          status: 'open_review',
          correct_answer: 'There are two blocks.',
          explanation_zh: '先確認主詞單複數，再選 is 或 are。',
        }}
      />,
    )
    expect(html).toContain('參考方向')
    expect(html).toContain('自己檢查看看（不計分）')
    expect(html).toContain('我懂了')
    expect(html).toContain('想再練一次')
  })

  it('renders nothing for legacy objective results without explanation fields', () => {
    const html = renderToStaticMarkup(
      <QuestionExplanationCard
        result={{
          question_id: 'q-legacy',
          status: 'incorrect',
          correct_answer: 'A',
        }}
      />,
    )
    expect(html).toBe('')
  })
})

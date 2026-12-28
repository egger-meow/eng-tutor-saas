import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ItemReviewContext } from './use-submission-review'
import { QuestionExplanationCard } from './QuestionExplanationCard'

describe('QuestionExplanationCard', () => {
  it('attaches delayed child advice only to the cited main result and keeps the explanation', () => {
    const main = { question_id: 'q1', status: 'incorrect' as const, correct_answer: 'B', explanation_zh: '主詞是複數。' }
    const draw = (item: typeof main, card: { pending?: boolean; questionId?: string; text?: string }) =>
      renderToStaticMarkup(<ItemReviewContext.Provider value={{ results: [main], child: true, card }}>
        <QuestionExplanationCard result={item} />
      </ItemReviewContext.Provider>)
    const ready = { questionId: 'q1', text: '共兩題。圈出主詞。' }
    const html = draw(main, ready)
    expect(html).toContain('自己試試')
    expect(html).toContain('圈出主詞。')
    expect(html).not.toContain('共兩題')
    expect(html).not.toContain('陪孩子練習')
    expect(draw(main, { pending: true })).toContain('review-pending')
    expect(draw(main, { pending: true })).toContain('主詞是複數。')
    expect(draw({ ...main }, ready)).not.toContain('圈出主詞。')
    expect(draw(main, { ...ready, questionId: 'q2' })).not.toContain('圈出主詞。')
    expect(draw(main, {})).not.toContain('review-pending')
  })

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
    expect(html).toContain('本題講評')
    expect(html).toContain('自我檢核')
    expect(html).toContain('我懂了')
    expect(html).toContain('想再練一次')
  })

  it('prompts comparison without inventing a reason for legacy answers', () => {
    const html = renderToStaticMarkup(
      <QuestionExplanationCard
        result={{
          question_id: 'q-legacy',
          status: 'incorrect',
          correct_answer: 'A',
        }}
      />,
    )
    expect(html).toContain('比較你選的和正解')
  })
})

import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { LearningMemoryReceiptCard } from './LearningMemoryReceiptCard'

describe('LearningMemoryReceiptCard', () => {
  it('renders canonical personalization reasons and learning focus without jargon', () => {
    const html = renderToStaticMarkup(
      <LearningMemoryReceiptCard
        childName="小明"
        material={{
          week_number: 2,
          generation_summary: {
            learningFocus: '間接問句與過去式複習',
            personalizationZh: [
              '結合孩子喜歡的籃球主題撰寫閱讀短文',
              '針對上一份答錯的過去式變化安排新練習',
              'contains forbidden schema jargon baseline packet',
            ],
          },
        }}
      />,
    )

    expect(html).toContain('學習記憶收據')
    expect(html).toContain('為什麼這份教材這樣幫 小明 安排？')
    expect(html).toContain('間接問句與過去式複習')
    expect(html).toContain('結合孩子喜歡的籃球主題撰寫閱讀短文')
    expect(html).toContain('針對上一份答錯的過去式變化安排新練習')
    expect(html).not.toContain('baseline packet')
  })

  it('renders exam sprint pill and scope when active', () => {
    const html = renderToStaticMarkup(
      <LearningMemoryReceiptCard
        material={{
          week_number: 3,
          generation_summary: {
            personalizationZh: ['配合學校即將到來的段考加強文法'],
          },
        }}
        examSprint={{
          active: true,
          daysUntil: 10,
          label: '第二次段考',
          scope: 'L3-L4 比較級與間接問句',
        }}
      />,
    )

    expect(html).toContain('🔥 第二次段考 · 倒數 10 天')
    expect(html).toContain('本次考前範圍：L3-L4 比較級與間接問句')
  })

  it('renders nothing when no real personalization data or exam sprint exists', () => {
    const html = renderToStaticMarkup(
      <LearningMemoryReceiptCard
        material={{
          week_number: 2,
          generation_summary: {},
        }}
      />,
    )

    expect(html).toBe('')
  })
})

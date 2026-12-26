import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextPacketWishCard } from './NextPacketWishCard'

describe('NextPacketWishCard', () => {
  it('renders tap-to-save child difficulty and next-topic options without parent gate', () => {
    const html = renderToStaticMarkup(
      <NextPacketWishCard
        initialReflection={{
          material_id: 'm1',
          difficulty_feel: 'just_right',
          next_topic_wish: 'keep_interest',
          custom_topic_note: null,
          source: 'child_desk',
          updated_at: '2026-12-26T00:00:00Z',
        }}
        onSave={() => {}}
      />,
    )

    expect(html).toContain('這次的難度如何？')
    expect(html).toContain('太簡單')
    expect(html).toContain('剛剛好')
    expect(html).toContain('有點難')
    expect(html).toContain('類似的')
    expect(html).toContain('換個主題')
    expect(html).toContain('我有想法')
    expect(html).toContain('✓ 已記下')
    expect(html).not.toContain('帶入家長回饋')
    expect(html).not.toContain('申請下一份教材')
  })
})

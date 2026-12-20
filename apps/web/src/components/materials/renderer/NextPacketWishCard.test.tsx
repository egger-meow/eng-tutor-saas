import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextPacketWishCard } from './NextPacketWishCard'

describe('NextPacketWishCard', () => {
  it('renders tap-friendly difficulty and next-topic wish options', () => {
    const html = renderToStaticMarkup(
      <NextPacketWishCard disabled={false} pending={false} onReview={() => {}} />,
    )

    expect(html).toContain('下份教材許願卡')
    expect(html).toContain('太簡單')
    expect(html).toContain('剛剛好')
    expect(html).toContain('有點難')
    expect(html).toContain('延續原本興趣')
    expect(html).toContain('換個新主題')
    expect(html).toContain('快段考了')
    expect(html).toContain('帶入家長回饋，確認許願')
    expect(html).not.toContain('申請下一份教材')
  })
})

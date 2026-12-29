import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { LandingPage } from './LandingPage'

describe('Landing Page — Two Core Brains', () => {
  it('keeps the technical systems available in parent-readable language after the real sample', () => {
    const html = renderToStaticMarkup(<LandingPage />)

    expect(html).toContain('紙屬英文的兩顆核心大腦')
    expect(html).toContain('全網知識大腦')
    expect(html).toContain('會考命題大腦')
    expect(html).toContain('從孩子願意讀的主題，帶出一個值得學的新知。')
    expect(html).toContain('換一篇沒讀過的文章，也能練習找出答案的依據。')
    expect(html).toContain('111 至 115 年國中會考英語閱讀試題')
    expect(html).toContain('孩子現在的位置')
    expect(html).toContain('這一週，只屬於他的教材')
    expect(html).toContain('arrow-horizontal')
    expect(html).toContain('arrow-vertical')

    expect(html.indexOf('紙屬英文的兩顆核心大腦')).toBeGreaterThan(html.indexOf('從選第一篇文章，到安排下一次練習。'))
    expect(html.indexOf('紙屬英文的兩顆核心大腦')).toBeGreaterThan(html.indexOf('id="samples"'))
    expect(html).toContain('第一份怎麼選？後面的教材怎麼出題？')

    expect(html).not.toContain('Prompt 2.9.1')
    expect(html).not.toContain('non-holdout')
    expect(html).not.toContain('precedentRefs')
    expect(html).not.toContain('cap-provenance')
  })
})

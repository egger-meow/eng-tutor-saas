import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CheckupPage } from './CheckupPage'
import { parseRoute } from '../app/routes'
import { LandingPage } from './LandingPage'

describe('CheckupPage and /checkup route', () => {
  it('parses /checkup route', () => {
    expect(parseRoute('/checkup')).toEqual({ name: 'checkup', params: {}, path: '/checkup' })
  })

  it('renders warm, jargon-free intro with 4 grade stages and zero ETS hype', () => {
    const html = renderToStaticMarkup(<CheckupPage />)
    expect(html.replace(/<[^>]+>/g, '')).toContain('3 分鐘國中英文弱點體檢')
    expect(html.match(/<main\b/g)).toHaveLength(1)
    expect(html.match(/type="radio"/g)).toHaveLength(4)
    expect(html).toContain('小六升國一')
    expect(html).toContain('國一')
    expect(html).toContain('國二')
    expect(html).toContain('國三')
    expect(html).toContain('不用註冊')
    expect(html).toContain('開始 3 分鐘弱點體檢')
    expect(html).not.toContain('精準測出')
    expect(html).not.toContain('標準化測驗')
    expect(html).not.toContain('CEFR')
    expect(html).not.toContain('會考落點預測')
  })

  it('offers a checkup when parents estimate their child’s level in the tour', () => {
    const html = renderToStaticMarkup(<LandingPage />)
    expect(html).toContain('class="tour-checkup" href="/checkup"')
    expect(html).toContain('先做 3 分鐘弱點體檢')
  })
})

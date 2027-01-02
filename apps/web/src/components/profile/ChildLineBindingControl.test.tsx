import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ChildLineBindingControl } from './ChildLineBindingControl'

describe('ChildLineBindingControl', () => {
  it('renders child LINE binding disclosure collapsed by default without legacy creation affordance', () => {
    const html = renderToStaticMarkup(
      <ChildLineBindingControl childId="child-1" childName="小明" />,
    )
    expect(html).toContain('孩子 LINE 綁定與書桌設定')
    expect(html).toContain('讓孩子用自己的 LINE 收教材')
    expect(html).toContain('study-desk-control-card')
    expect(html).toContain('study-desk-control-summary')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('aria-controls=')
    expect(html).not.toContain('免註冊連結給他自己寫')
  })
})

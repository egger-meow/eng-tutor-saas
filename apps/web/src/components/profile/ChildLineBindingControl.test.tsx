import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ChildLineBindingControl } from './ChildLineBindingControl'

describe('ChildLineBindingControl', () => {
  it('renders child LINE binding summary copy without legacy creation affordance', () => {
    const html = renderToStaticMarkup(
      <ChildLineBindingControl childId="child-1" childName="小明" />,
    )
    expect(html).toContain('孩子 LINE 綁定（教材自動送到孩子手機）')
    expect(html).toContain('綁定後每週新教材會直接傳給孩子免登入開寫')
    expect(html).not.toContain('免註冊連結給他自己寫')
  })
})

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PayPage } from './PayPage'

describe('Retired payment links', () => {
  it('routes parents back to subscription management without loading checkout', () => {
    const html = renderToStaticMarkup(<PayPage />)
    expect(html).toContain('舊付款連結已停用')
    expect(html).toContain('href="/billing"')
    expect(html).not.toContain('Paddle')
  })
})

import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { FloatingLineConcierge, shouldShowFloatingLineConcierge } from './FloatingLineConcierge'

vi.mock('../../lib/social-auth', () => ({
  startLineAuth: vi.fn(),
}))

describe('shouldShowFloatingLineConcierge', () => {
  it('shows on public marketing and parent management routes', () => {
    expect(shouldShowFloatingLineConcierge('landing')).toBe(true)
    expect(shouldShowFloatingLineConcierge('sample')).toBe(true)
    expect(shouldShowFloatingLineConcierge('guide')).toBe(true)
    expect(shouldShowFloatingLineConcierge('about')).toBe(true)
    expect(shouldShowFloatingLineConcierge('checkup')).toBe(true)
    expect(shouldShowFloatingLineConcierge('dashboard')).toBe(true)
    expect(shouldShowFloatingLineConcierge('billing')).toBe(true)
  })

  it('hides on distraction-sensitive student material/assessment, checkout, and auth callback routes', () => {
    expect(shouldShowFloatingLineConcierge('pay')).toBe(false)
    expect(shouldShowFloatingLineConcierge('auth-callback')).toBe(false)
    expect(shouldShowFloatingLineConcierge('material')).toBe(false)
    expect(shouldShowFloatingLineConcierge('authenticated-material')).toBe(false)
    expect(shouldShowFloatingLineConcierge('child-assessment')).toBe(false)
  })
})

describe('FloatingLineConcierge markup', () => {
  it('renders nothing on hidden routes', () => {
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={false} routeName="pay" />)).toBe('')
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={true} routeName="material" />)).toBe('')
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={true} routeName="child-assessment" />)).toBe('')
  })

  it('renders login/inquiry trigger when unauthenticated and support/notification trigger when authenticated', () => {
    const guestHtml = renderToStaticMarkup(
      <FloatingLineConcierge isAuthenticated={false} routeName="landing" />,
    )
    expect(guestHtml).toContain('LINE 登入・詢問')
    expect(guestHtml).not.toContain('floating-line-root--with-dock')

    const parentHtml = renderToStaticMarkup(
      <FloatingLineConcierge isAuthenticated={true} routeName="dashboard" />,
    )
    expect(parentHtml).toContain('LINE 客服・通知')
    expect(parentHtml).toContain('floating-line-root--with-dock')
  })

  it('renders unauthenticated panel with LINE login, add-friend link, and support email', () => {
    const html = renderToStaticMarkup(
      <FloatingLineConcierge isAuthenticated={false} routeName="landing" defaultOpen={true} />,
    )

    expect(html).toContain('用 LINE 一鍵登入／註冊')
    expect(html).toContain('href="/#usage-modes"')
    expect(html).toContain('加入官方 LINE 好友')
    expect(html).toContain('https://line.me/R/ti/p/%40931kxayl')
    expect(html).toContain('@931kxayl')
    expect(html).toContain('paperbond@jjmowlab.com')
  })

  it('renders authenticated panel with official LINE link and notification bind action', () => {
    const html = renderToStaticMarkup(
      <FloatingLineConcierge isAuthenticated={true} routeName="dashboard" defaultOpen={true} />,
    )

    expect(html).toContain('href="/guide#study-desk"')
    expect(html).toContain('開啟紙屬英文官方 LINE')
    expect(html).toContain('一鍵綁定／重新連接 LINE 通知')
    expect(html).toContain('https://line.me/R/ti/p/%40931kxayl')
  })
})

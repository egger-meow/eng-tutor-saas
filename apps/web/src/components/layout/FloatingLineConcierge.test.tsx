import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { FloatingLineConcierge, shouldShowFloatingLineConcierge } from './FloatingLineConcierge'

vi.mock('../../lib/social-auth', () => ({
  startLineAuth: vi.fn(),
}))

describe('shouldShowFloatingLineConcierge', () => {
  it('shows on public marketing routes when unauthenticated', () => {
    expect(shouldShowFloatingLineConcierge('landing', false)).toBe(true)
    expect(shouldShowFloatingLineConcierge('sample', false)).toBe(true)
    expect(shouldShowFloatingLineConcierge('guide', false)).toBe(true)
    expect(shouldShowFloatingLineConcierge('about', false)).toBe(true)
    expect(shouldShowFloatingLineConcierge('checkup', false)).toBe(true)
  })

  it('hides everywhere when authenticated', () => {
    expect(shouldShowFloatingLineConcierge('landing', true)).toBe(false)
    expect(shouldShowFloatingLineConcierge('dashboard', true)).toBe(false)
    expect(shouldShowFloatingLineConcierge('billing', true)).toBe(false)
    expect(shouldShowFloatingLineConcierge('child-overview', true)).toBe(false)
    expect(shouldShowFloatingLineConcierge('material', true)).toBe(false)
  })

  it('hides on distraction-sensitive student material/assessment, checkout, and auth callback routes', () => {
    expect(shouldShowFloatingLineConcierge('pay', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('auth-callback', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('material', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('authenticated-material', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('child-assessment', false)).toBe(false)
  })
})

describe('FloatingLineConcierge markup', () => {
  it('renders nothing when authenticated or on hidden routes', () => {
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={false} routeName="pay" />)).toBe('')
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={true} routeName="dashboard" />)).toBe('')
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={true} routeName="material" />)).toBe('')
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={true} routeName="child-assessment" />)).toBe('')
  })

  it('renders login/inquiry trigger when unauthenticated', () => {
    const guestHtml = renderToStaticMarkup(
      <FloatingLineConcierge isAuthenticated={false} routeName="landing" />,
    )
    expect(guestHtml).toContain('LINE 登入・詢問')
    expect(guestHtml).not.toContain('floating-line-root--with-dock')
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
})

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
    expect(shouldShowFloatingLineConcierge('checkup', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('waitlist', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('child-materials', true)).toBe(false)
  })

  it('shows for authenticated unbound parents on non-dashboard parent routes', () => {
    expect(shouldShowFloatingLineConcierge('child-overview', true, false)).toBe(true)
    expect(shouldShowFloatingLineConcierge('child-new', true, false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('child-edit', true, false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('assessment', true, false)).toBe(true)
    expect(shouldShowFloatingLineConcierge('announcements', true, false)).toBe(true)
  })

  it('hides on dashboard for authenticated unbound parents (banner already shown)', () => {
    expect(shouldShowFloatingLineConcierge('dashboard', true, false)).toBe(false)
  })

  it('hides everywhere when authenticated and LINE is connected & friend', () => {
    expect(shouldShowFloatingLineConcierge('landing', true, true)).toBe(false)
    expect(shouldShowFloatingLineConcierge('dashboard', true, true)).toBe(false)
    expect(shouldShowFloatingLineConcierge('billing', true, true)).toBe(false)
    expect(shouldShowFloatingLineConcierge('child-overview', true, true)).toBe(false)
    expect(shouldShowFloatingLineConcierge('assessment', true, true)).toBe(false)
    expect(shouldShowFloatingLineConcierge('material', true, true)).toBe(false)
  })

  it('hides on distraction-sensitive student material/assessment, checkout, and auth callback routes', () => {
    expect(shouldShowFloatingLineConcierge('pay', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('billing', true, false)).toBe(false)
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated initialLineBound={false} routeName="billing" />)).toBe('')
    expect(shouldShowFloatingLineConcierge('auth-callback', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('material', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('study', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('study-material', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('authenticated-material', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('child-assessment', false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('material', true, false)).toBe(false)
    expect(shouldShowFloatingLineConcierge('child-assessment', true, false)).toBe(false)
  })
})

describe('FloatingLineConcierge markup', () => {
  it('renders nothing when bound, on dashboard while authenticated, or on hidden routes', () => {
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={false} routeName="pay" />)).toBe('')
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={true} initialLineBound={false} routeName="dashboard" />)).toBe('')
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={true} initialLineBound={true} routeName="child-overview" />)).toBe('')
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={true} initialLineBound={true} routeName="billing" />)).toBe('')
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={true} initialLineBound={false} routeName="material" />)).toBe('')
    expect(renderToStaticMarkup(<FloatingLineConcierge isAuthenticated={true} initialLineBound={false} routeName="child-assessment" />)).toBe('')
  })

  it('renders login/inquiry trigger with hide button when unauthenticated', () => {
    const guestHtml = renderToStaticMarkup(
      <FloatingLineConcierge isAuthenticated={false} routeName="landing" />,
    )
    expect(guestHtml).toContain('LINE 登入・詢問')
    expect(guestHtml).toContain('隱藏 LINE 按鈕')
    expect(guestHtml).not.toContain('floating-line-root--with-dock')
  })

  it('renders bind trigger without reserving fixed dock space for authenticated unbound parents', () => {
    const html = renderToStaticMarkup(
      <FloatingLineConcierge isAuthenticated={true} initialLineBound={false} routeName="child-overview" />,
    )
    expect(html).toContain('綁定 LINE 通知')
    expect(html).not.toContain('floating-line-root--with-dock')
  })

  it('renders bind panel with one-click bind CTA when authenticated and unbound', () => {
    const html = renderToStaticMarkup(
      <FloatingLineConcierge
        isAuthenticated={true}
        initialLineBound={false}
        routeName="child-overview"
        defaultOpen={true}
      />,
    )
    expect(html).toContain('綁定 LINE 接收教材通知')
    expect(html).toContain('一鍵綁定 LINE 通知')
    expect(html).toContain('綁定並加好友後，此提醒會自動隱藏')
    expect(html).toContain('https://line.me/R/ti/p/%40931kxayl')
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

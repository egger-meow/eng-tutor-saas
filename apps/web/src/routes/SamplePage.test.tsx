import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Session } from '@supabase/supabase-js'
import { SamplePage } from './SamplePage'

vi.mock('../lib/supabase', () => ({
  getSupabaseClient: vi.fn(() => ({
    auth: { signOut: vi.fn() },
  })),
}))

const mockSession: Session = {
  access_token: 'test-token',
  refresh_token: 'test-refresh',
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id: 'parent-1',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-08-01T00:00:00Z',
    email: 'parent@example.com',
  },
}

describe('SamplePage auth-aware navigation', () => {
  it('shows PublicHeader and login CTA when signed out', () => {
    const html = renderToStaticMarkup(<SamplePage />)

    expect(html).toContain('已有帳號，登入看教材')
    expect(html).toContain('href="/#login"')
    expect(html).not.toContain('parent-header')
  })

  it('shows ParentNavigation and dashboard CTA when signed in', () => {
    const html = renderToStaticMarkup(<SamplePage session={mockSession} />)

    expect(html).toContain('parent-header')
    expect(html).toContain('回到本週教材')
    expect(html).toContain('href="/dashboard"')
    expect(html).not.toContain('已有帳號，登入看教材')
    expect(html).not.toContain('href="/#login"')
  })
})

import { describe, expect, it } from 'vitest'
import { buildAuthRedirectUrl, parentDestination } from './auth-redirect'

describe('buildAuthRedirectUrl', () => {
  it('retains only parent report and billing targets after login', () => {
    expect(parentDestination('/materials/m-1?view=preview&t=secret#results')).toBe('/materials/m-1?view=preview')
    expect(parentDestination('/materials/m-1?t=secret#results')).toBe('/materials/m-1#results')
    expect(parentDestination('/billing?childId=kid&token=secret')).toBe('/billing?childId=kid')
    for (const path of ['//outside.invalid', '/study?t=secret', '/materials/..', 'https://outside.invalid']) {
      expect(parentDestination(path)).toBeNull()
    }
  })
  it('uses the Cloudflare production origin root', () => {
    expect(buildAuthRedirectUrl('https://paperbond.jjmowlab.com'))
      .toBe('https://paperbond.jjmowlab.com/')
  })

  it('uses the local origin for a root deployment', () => {
    expect(buildAuthRedirectUrl('http://localhost:5173'))
      .toBe('http://localhost:5173/')
  })

  it('appends query parameters when provided', () => {
    expect(buildAuthRedirectUrl('https://paperbond.jjmowlab.com', { aid: 'anon-uuid-123' }))
      .toBe('https://paperbond.jjmowlab.com/?aid=anon-uuid-123')
  })
})


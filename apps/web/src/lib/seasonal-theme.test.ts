import { describe, expect, it } from 'vitest'
import { getActiveSeasonalTheme } from './seasonal-theme'

describe('getActiveSeasonalTheme', () => {
  it('defaults to default when no query param or env override is set', () => {
    expect(getActiveSeasonalTheme('')).toBe('default')
  })

  it('activates lunar-new-year via ?theme=cny or ?theme=lunar-new-year', () => {
    expect(getActiveSeasonalTheme('?theme=cny')).toBe('lunar-new-year')
    expect(getActiveSeasonalTheme('?foo=1&theme=lunar-new-year')).toBe('lunar-new-year')
  })

  it('allows explicit ?theme=default override', () => {
    expect(getActiveSeasonalTheme('?theme=default')).toBe('default')
  })
})

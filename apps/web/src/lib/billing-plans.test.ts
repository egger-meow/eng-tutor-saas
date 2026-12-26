import { describe, expect, it } from 'vitest'
import {
  annualDailyEquivalentTwd,
  annualMonthlyEquivalentTwd,
  annualReferenceTotalTwd,
  annualSavingsPercent,
  annualSavingsTwd,
  effectiveSubscriptionPrice,
  formatPrice,
  planForSubscription,
} from './billing-plans'

describe('billing plan presentation', () => {
  it('returns stored catalog price directly', () => {
    expect(effectiveSubscriptionPrice(149)).toBe(149)
    expect(effectiveSubscriptionPrice(990)).toBe(990)
    expect(effectiveSubscriptionPrice(null)).toBe(null)
  })

  it('computes the annual value from canonical NT$299 / NT$2,190 prices', () => {
    expect(annualReferenceTotalTwd).toBe(3588)
    expect(annualSavingsTwd).toBe(1398)
    expect(annualMonthlyEquivalentTwd).toBe(182.5)
    expect(annualDailyEquivalentTwd).toBe(6)
    expect(annualSavingsPercent).toBe(39)
  })

  it('maps stored subscription data to the correct cadence', () => {
    expect(planForSubscription('standard_annual', 'year').key).toBe('annual')
    expect(planForSubscription('standard_monthly', 'month').key).toBe('monthly')
  })

  it('formats amounts with comma separator', () => {
    expect(formatPrice(1788)).toBe('1,788')
    expect(formatPrice(990)).toBe('990')
    expect(formatPrice(149)).toBe('149')
  })
})

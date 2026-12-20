export type BillingPlan = 'monthly' | 'annual'
export type BillingInterval = 'month' | 'year'

export const billingPlans = {
  monthly: {
    key: 'monthly',
    planCode: 'standard_monthly',
    label: '月繳方案',
    priceTwd: 149,
    cadenceLabel: '每月',
    interval: 'month',
  },
  annual: {
    key: 'annual',
    planCode: 'standard_annual',
    label: '年繳方案',
    priceTwd: 990,
    cadenceLabel: '每年',
    interval: 'year',
  },
} as const

export const annualReferenceTotalTwd = billingPlans.monthly.priceTwd * 12
export const annualSavingsTwd = annualReferenceTotalTwd - billingPlans.annual.priceTwd
export const annualMonthlyEquivalentTwd = Math.round((billingPlans.annual.priceTwd / 12) * 10) / 10
export const annualDailyEquivalentTwd = Math.round((billingPlans.annual.priceTwd / 365) * 100) / 100
export const annualSavingsPercent = Math.round((annualSavingsTwd / annualReferenceTotalTwd) * 100)

export function effectiveSubscriptionPrice(priceTwd: number | null, _isFounderMonthly?: boolean): number | null {
  return priceTwd
}

export function formatPrice(amount: number): string {
  return amount.toLocaleString('en-US')
}

export function planForSubscription(planCode: string | null, interval: BillingInterval | null) {
  if (planCode === billingPlans.annual.planCode || interval === 'year') return billingPlans.annual
  return billingPlans.monthly
}

// Public contract shared by the web, LINE and server-side checkout.
export const catalogVersion = 'tw-20261226-v1'
export const contractVersion = '2026-12-26-v1'
export type BillingPlan = 'monthly' | 'annual'
export type BillingInterval = 'month' | 'year'

export const billingPlans = {
  monthly: {
    key: 'monthly',
    planCode: 'standard_monthly',
    label: '月繳方案',
    priceTwd: 299,
    periods: 3,
    cadenceLabel: '每月',
    interval: 'month',
  },
  annual: {
    key: 'annual',
    planCode: 'standard_annual',
    label: '年繳方案',
    priceTwd: 2190,
    periods: 1,
    cadenceLabel: '每年',
    interval: 'year',
  },
} as const

export const annualReferenceTotalTwd = billingPlans.monthly.priceTwd * 12
export const annualSavingsTwd = annualReferenceTotalTwd - billingPlans.annual.priceTwd
export const annualMonthlyEquivalentTwd = Math.round((billingPlans.annual.priceTwd / 12) * 10) / 10
export const annualDailyEquivalentTwd = Math.round((billingPlans.annual.priceTwd / 365) * 100) / 100
export const annualSavingsPercent = Math.round((annualSavingsTwd / annualReferenceTotalTwd) * 100)

export function effectiveSubscriptionPrice(priceTwd: number | null): number | null {
  return priceTwd
}

export function formatPrice(amount: number): string {
  return amount.toLocaleString('en-US')
}

export function planForSubscription(planCode: string | null, interval: BillingInterval | null) {
  if (planCode === billingPlans.annual.planCode || interval === 'year') return billingPlans.annual
  return billingPlans.monthly
}

export const monthlyTotalTwd = billingPlans.monthly.priceTwd * billingPlans.monthly.periods
export const monthlyPrice = 'NT$' + formatPrice(billingPlans.monthly.priceTwd)
export const annualPrice = 'NT$' + formatPrice(billingPlans.annual.priceTwd)
export const monthlySchedule = '每月 ' + monthlyPrice + '，共 ' + billingPlans.monthly.periods + ' 期，合計 NT$' + formatPrice(monthlyTotalTwd)

export function taipeiDate(now: Date = new Date()) {
  return new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10)
}

export function calendarMonth(date: string, months: number) {
  const [year, month, day] = date.split('-').map(Number)
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate()
  return new Date(Date.UTC(year, month + months - 1, Math.min(day, last))).toISOString().slice(0, 10)
}

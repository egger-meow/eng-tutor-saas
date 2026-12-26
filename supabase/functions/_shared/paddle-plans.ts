export type BillingPlan = 'monthly' | 'annual'
export type BillingInterval = 'month' | 'year'


export type PaddlePlan = {
  key: BillingPlan
  planCode: 'standard_monthly' | 'standard_annual'
  billingInterval: BillingInterval
  priceTwd: number
  priceId: string
}

export type PaddleSubscriptionItem = {
  quantity?: number
  price?: {
    id?: string
    unit_price?: { amount?: string; currency_code?: string }
    billing_cycle?: { interval?: string; frequency?: number }
  }
}

// Historical webhook snapshots only.
export function legacyPlan(
  key: unknown,
  priceIds: { monthly: string; annual: string },
): PaddlePlan {
  if (key === 'monthly') {
    return { key, planCode: 'standard_monthly', billingInterval: 'month', priceTwd: 149, priceId: priceIds.monthly }
  }
  if (key === 'annual') {
    return { key, planCode: 'standard_annual', billingInterval: 'year', priceTwd: 990, priceId: priceIds.annual }
  }
  throw new Error('Unsupported billing plan')
}

export function getWebhookPlan(
  items: PaddleSubscriptionItem[] | undefined,
  priceIds: { monthly: string; annual: string },
): PaddlePlan {
  if (!items || items.length !== 1) throw new Error('Expected exactly one Paddle subscription item')
  const item = items[0]
  const plan = item.price?.id === priceIds.monthly
    ? legacyPlan('monthly', priceIds)
    : item.price?.id === priceIds.annual
      ? legacyPlan('annual', priceIds)
      : null
  if (!plan) throw new Error('Unknown Paddle subscription price')

  const amount = item.price?.unit_price?.amount
  const expectedMinorAmount = String(plan.priceTwd * 100)
  if (item.quantity !== 1
    || item.price?.billing_cycle?.interval !== plan.billingInterval
    || item.price?.billing_cycle?.frequency !== 1
    || item.price?.unit_price?.currency_code !== 'TWD'
    || amount !== expectedMinorAmount) {
    throw new Error('Paddle subscription price details do not match configured plan')
  }
  return plan
}

export function getPaddleApiBaseUrl(envValue: string | undefined): string {
  const trimmed = envValue?.trim()
  if (!trimmed) {
    throw new Error('PADDLE_API_BASE_URL is not configured')
  }
  return trimmed.replace(/\/+$/, '')
}

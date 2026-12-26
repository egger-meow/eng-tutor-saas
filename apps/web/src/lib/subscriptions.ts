import { getSupabaseClient } from './supabase'
import { billingPlans, catalogVersion, type BillingInterval, type BillingPlan } from './billing-plans'

export type PaymentProvider = 'paddle' | 'newebpay' | 'beta' | 'internal_test' | (string & {})
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'paused' | 'canceled'
export type SubscriptionView = { id: string; childId: string; provider?: PaymentProvider; autoRenew?: boolean; status: SubscriptionStatus; planCode: string | null; billingInterval: BillingInterval | null; priceTwd: number | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean }
type SubscriptionRow = { id: string; child_id: string; provider?: PaymentProvider; auto_renew?: boolean; status: SubscriptionStatus; plan_code: string | null; billing_interval: BillingInterval | null; price_twd: number | null; current_period_end: string | null; cancel_at_period_end: boolean }

export async function listOwnedSubscriptions(): Promise<SubscriptionView[]> {
  const { data, error } = await getSupabaseClient().from('subscriptions').select('id, child_id, provider, auto_renew, status, plan_code, billing_interval, price_twd, current_period_end, cancel_at_period_end')
  if (error) throw error
  return (data as SubscriptionRow[]).map((row) => ({ id: row.id, childId: row.child_id, provider: row.provider, autoRenew: row.auto_renew ?? true, status: row.status, planCode: row.plan_code, billingInterval: row.billing_interval, priceTwd: row.price_twd, currentPeriodEnd: row.current_period_end, cancelAtPeriodEnd: row.cancel_at_period_end }))
}

// Kept disconnected from the purchase button until the provider callback is live.
export async function prepareCheckout(childId: string, plan: BillingPlan) {
  const { data, error } = await getSupabaseClient().functions.invoke('newebpay-checkout', {
    body: { child_id: childId, plan, version: catalogVersion },
  })
  if (error) {
    const response = error.context as Response | undefined
    const body = response instanceof Response ? await response.clone().json().catch(() => null) : null
    if (body?.error === 'capacity_full_waitlisted') {
      throw new Error('目前學習名額已滿，孩子已進入候補；不會收費，有名額時會寄 Email 通知你。')
    }
    throw new Error('目前無法開啟安全付款，請稍後再試。')
  }
  const offer = billingPlans[plan]
  const target = plan === 'monthly' ? 'https://core.newebpay.com/MPG/period' : 'https://core.newebpay.com/MPG/mpg_gateway'
  if (data?.plan !== plan || data.version !== catalogVersion || data.amount_twd !== offer.priceTwd
    || data.periods !== offer.periods || data.total_twd !== offer.priceTwd * offer.periods || data.action !== target) {
    throw new Error('付款方案驗證失敗，請重新選擇方案。')
  }
  const keys = plan === 'monthly' ? ['MerchantID_', 'PostData_'] : ['MerchantID', 'TradeInfo', 'TradeSha', 'Version']
  if (!keys.every(key => typeof data.fields?.[key] === 'string' && data.fields[key].length > 0)) {
    throw new Error('付款資料不完整，請稍後再試。')
  }
  return { action: target, fields: Object.fromEntries(keys.map(key => [key, data.fields[key] as string])) }
}

export type SubscriptionActionResult = {
  cancelAtPeriodEnd: boolean
  currentPeriodEnd: string | null
  reconciliationPending: boolean
}

export async function cancelSubscription(childId: string, reason?: string, _provider: PaymentProvider = 'paddle'): Promise<SubscriptionActionResult> {
  if (_provider !== 'paddle') throw new Error('請透過客服處理此方案。')
  const { data, error } = await getSupabaseClient().functions.invoke('paddle-cancel-subscription', {
    body: { child_id: childId, reason: reason?.trim() || undefined },
  })
  if (error) {
    let code = ''
    try {
      const response = error.context as Response | undefined
      const body = response ? await response.clone().json() as { error?: string } : null
      code = body?.error ?? ''
    } catch { /* Fall through to the generic message. */ }
    if (code === 'subscription_not_cancellable') throw new Error('這個訂閱目前無法取消，請重新整理後再試。')
    throw new Error('取消訂閱時發生問題，訂閱狀態尚未變更，請稍後再試。')
  }
  if (data?.cancel_at_period_end !== true) throw new Error('取消訂閱時發生問題，請稍後再試。')
  return {
    cancelAtPeriodEnd: true,
    currentPeriodEnd: (data.current_period_end as string | null) ?? null,
    reconciliationPending: data.reconciliation_pending === true,
  }
}

export async function resumeSubscription(childId: string, _provider: PaymentProvider = 'paddle'): Promise<SubscriptionActionResult> {
  if (_provider !== 'paddle') throw new Error('請透過客服處理此方案。')
  const { data, error } = await getSupabaseClient().functions.invoke('paddle-update-subscription', {
    body: { child_id: childId, action: 'resume' },
  })
  if (error) {
    let code = ''
    try {
      const response = error.context as Response | undefined
      const body = response ? await response.clone().json() as { error?: string } : null
      code = body?.error ?? ''
    } catch { /* Fall through to the generic message. */ }
    if (code === 'subscription_not_resumable') throw new Error('這個訂閱目前無法恢復，請重新整理後再試。')
    throw new Error('恢復續訂時發生問題，請稍後再試。')
  }
  if (data?.cancel_at_period_end !== false) throw new Error('恢復續訂時發生問題，請稍後再試。')
  return {
    cancelAtPeriodEnd: false,
    currentPeriodEnd: (data.current_period_end as string | null) ?? null,
    reconciliationPending: data.reconciliation_pending === true,
  }
}


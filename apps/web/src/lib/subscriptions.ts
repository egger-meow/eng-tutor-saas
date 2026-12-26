import { getSupabaseClient } from './supabase'
import { billingPlans, catalogVersion, contractVersion, taipeiDate, type BillingInterval, type BillingPlan } from './billing-plans'

export class BillingNotice extends Error {}

export type PaymentProvider = 'paddle' | 'newebpay' | 'beta' | 'internal_test' | (string & {})
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'paused' | 'canceled'
export type SubscriptionView = { id: string; childId: string; provider?: PaymentProvider; orderId?: string; autoRenew?: boolean; status: SubscriptionStatus; planCode: string | null; billingInterval: BillingInterval | null; priceTwd: number | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean }
type SubscriptionRow = { id: string; child_id: string; provider?: PaymentProvider; provider_subscription_id?: string; auto_renew?: boolean; status: SubscriptionStatus; plan_code: string | null; billing_interval: BillingInterval | null; price_twd: number | null; current_period_end: string | null; cancel_at_period_end: boolean }

export async function listOwnedSubscriptions(): Promise<SubscriptionView[]> {
  const { data, error } = await getSupabaseClient().from('subscriptions').select('id, child_id, provider, provider_subscription_id, auto_renew, status, plan_code, billing_interval, price_twd, current_period_end, cancel_at_period_end')
  if (error) throw error
  return (data as SubscriptionRow[]).map((row) => ({ id: row.id, childId: row.child_id, provider: row.provider, orderId: row.provider === 'newebpay' ? row.provider_subscription_id : undefined, autoRenew: row.auto_renew ?? true, status: row.status, planCode: row.plan_code, billingInterval: row.billing_interval, priceTwd: row.price_twd, currentPeriodEnd: row.current_period_end, cancelAtPeriodEnd: row.cancel_at_period_end }))
}

export async function prepareCheckout(childId: string, plan: BillingPlan, date = taipeiDate()) {
  const { data, error } = await getSupabaseClient().functions.invoke('newebpay-checkout', {
    body: { action: 'confirm', child_id: childId, plan, version: catalogVersion, terms: contractVersion, date },
  })
  if (error) {
    const response = error.context as Response | undefined
    const body = response instanceof Response ? await response.clone().json().catch(() => null) : null
    if (body?.error === 'capacity_full_waitlisted') {
      throw new BillingNotice('目前學習名額已滿，孩子已進入候補；不會收費，有名額時會寄 Email 通知你。')
    }
    if (body?.error === 'refresh_offer') throw new BillingNotice('方案或日期已更新，請重新整理後再確認。')
    if (['payment_pending', 'existing_agreement'].includes(body?.error)) throw new BillingNotice('已有方案或待確認的付款，請勿重複刷卡。若未完成付款，請聯繫客服確認訂單。')
    if (body?.error === 'email_too_long') throw new BillingNotice('登入信箱超過藍新付款長度限制，請聯繫客服。')
    throw new BillingNotice('目前無法開啟安全付款，請稍後再試。')
  }
  const offer = billingPlans[plan]
  const target = plan === 'monthly' ? 'https://core.newebpay.com/MPG/period' : 'https://core.newebpay.com/MPG/mpg_gateway'
  if (data?.plan !== plan || data.version !== catalogVersion || data.amount_twd !== offer.priceTwd
    || data.periods !== offer.periods || data.total_twd !== offer.priceTwd * offer.periods || data.action !== target) {
    throw new BillingNotice('付款方案驗證失敗，請重新選擇方案。')
  }
  const keys = plan === 'monthly' ? ['MerchantID_', 'PostData_'] : ['MerchantID', 'TradeInfo', 'TradeSha', 'Version']
  if (!keys.every(key => typeof data.fields?.[key] === 'string' && data.fields[key].length > 0)) {
    throw new BillingNotice('付款資料不完整，請稍後再試。')
  }
  return { action: target, fields: Object.fromEntries(keys.map(key => [key, data.fields[key] as string])) }
}

export type SubscriptionActionResult = {
  cancelAtPeriodEnd: boolean
  currentPeriodEnd: string | null
  reconciliationPending: boolean
}

export async function cancelSubscription(childId: string, reason?: string, _provider: PaymentProvider = 'paddle'): Promise<SubscriptionActionResult> {
  if (_provider !== 'paddle') throw new BillingNotice('請透過客服處理此方案。')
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
    if (code === 'subscription_not_cancellable') throw new BillingNotice('這個訂閱目前無法取消，請重新整理後再試。')
    throw new BillingNotice('取消訂閱時發生問題，訂閱狀態尚未變更，請稍後再試。')
  }
  if (data?.cancel_at_period_end !== true) throw new BillingNotice('取消訂閱時發生問題，請稍後再試。')
  return {
    cancelAtPeriodEnd: true,
    currentPeriodEnd: (data.current_period_end as string | null) ?? null,
    reconciliationPending: data.reconciliation_pending === true,
  }
}

export async function resumeSubscription(childId: string, _provider: PaymentProvider = 'paddle'): Promise<SubscriptionActionResult> {
  if (_provider !== 'paddle') throw new BillingNotice('請透過客服處理此方案。')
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
    if (code === 'subscription_not_resumable') throw new BillingNotice('這個訂閱目前無法恢復，請重新整理後再試。')
    throw new BillingNotice('恢復續訂時發生問題，請稍後再試。')
  }
  if (data?.cancel_at_period_end !== false) throw new BillingNotice('恢復續訂時發生問題，請稍後再試。')
  return {
    cancelAtPeriodEnd: false,
    currentPeriodEnd: (data.current_period_end as string | null) ?? null,
    reconciliationPending: data.reconciliation_pending === true,
  }
}


export function redirectToCheckout(checkout: Awaited<ReturnType<typeof prepareCheckout>>, childId: string) {
  try { sessionStorage.setItem('billing-return-child', childId) } catch { /* status also refreshes on page load */ }
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = checkout.action
  for (const [name, value] of Object.entries(checkout.fields)) {
    const field = document.createElement('input')
    field.type = 'hidden'
    field.name = name
    field.value = value
    form.append(field)
  }
  document.body.append(form)
  // Keep the form connected until the browser commits this POST navigation.
  window.addEventListener('pagehide', () => form.remove(), { once: true })
  form.submit()
}

export async function stopMonthlyPayments(childId: string, orderId: string) {
  const { data, error } = await getSupabaseClient().functions.invoke('newebpay-checkout', {
    body: { action: 'terminate', child_id: childId, order_id: orderId },
  })
  if (error || data?.cancel_at_period_end !== true) throw new BillingNotice('尚未確認停止扣款，請聯繫客服確認。')
}

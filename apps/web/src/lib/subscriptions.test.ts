import { beforeEach, describe, expect, it, vi } from 'vitest'

const invoke = vi.fn()

vi.mock('./supabase', () => ({
  getSupabaseClient: () => ({ functions: { invoke } }),
}))

import { catalogVersion, contractVersion } from './billing-plans'
import { prepareCheckout, stopMonthlyPayments } from './subscriptions'

describe('subscription checkout boundary', () => {
  beforeEach(() => invoke.mockReset())

  it('requests a versioned plan without accepting client prices or a different gateway', async () => {
    const response = {
      order_id: 'PB' + 'a'.repeat(24), version: catalogVersion, plan: 'monthly', amount_twd: 299, periods: 3, total_twd: 897,
      action: 'https://core.newebpay.com/MPG/period', fields: { MerchantID_: 'fixture', PostData_: 'fixture' },
    }
    invoke.mockResolvedValueOnce({ data: response })
    await expect(prepareCheckout('child-1', 'monthly', '2026-12-26')).resolves.toMatchObject({ action: response.action })
    expect(invoke).toHaveBeenCalledWith('newebpay-checkout', {
      body: { action: 'confirm', child_id: 'child-1', plan: 'monthly', version: catalogVersion, terms: contractVersion, date: '2026-12-26' },
    })
    for (const changed of [{ order_id: '' }, { version: 'old' }, { plan: 'annual' }, { amount_twd: 149 }, { periods: 4 }, { total_twd: 299 }, { action: 'https://example.invalid' }]) {
      invoke.mockResolvedValueOnce({ data: { ...response, ...changed } })
      await expect(prepareCheckout('child-1', 'monthly')).rejects.toThrow('付款方案驗證失敗')
    }
  })

  it('only confirms termination when the NewebPay endpoint acknowledges it', async () => {
    invoke.mockResolvedValueOnce({ data: { cancel_at_period_end: false } })
    await expect(stopMonthlyPayments('child-1', 'order')).rejects.toThrow('尚未確認停止扣款')
    invoke.mockResolvedValueOnce({ data: { cancel_at_period_end: true } })
    await expect(stopMonthlyPayments('child-1', 'order')).resolves.toBeUndefined()
    expect(invoke).toHaveBeenCalledWith('newebpay-checkout', {
      body: { action: 'terminate', child_id: 'child-1', order_id: 'order' },
    })
  })

  it('explains an operator pause without suggesting a retry charge', async () => {
    invoke.mockResolvedValueOnce({ error: { context: Response.json({ error: 'sales_paused' }) } })
    await expect(prepareCheckout('child-1', 'monthly')).rejects.toThrow('暫停受理新訂單')
  })
})

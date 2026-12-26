import { beforeEach, describe, expect, it, vi } from 'vitest'

const invoke = vi.fn()

vi.mock('./supabase', () => ({
  getSupabaseClient: () => ({ functions: { invoke } }),
}))

import { catalogVersion, contractVersion } from './billing-plans'
import { cancelSubscription, prepareCheckout, resumeSubscription } from './subscriptions'

describe('subscription checkout boundary', () => {
  beforeEach(() => invoke.mockReset())

  it('requests a versioned plan without accepting client prices or a different gateway', async () => {
    const response = {
      version: catalogVersion, plan: 'monthly', amount_twd: 299, periods: 3, total_twd: 897,
      action: 'https://core.newebpay.com/MPG/period', fields: { MerchantID_: 'fixture', PostData_: 'fixture' },
    }
    invoke.mockResolvedValueOnce({ data: response })
    await expect(prepareCheckout('child-1', 'monthly', '2026-12-26')).resolves.toMatchObject({ action: response.action })
    expect(invoke).toHaveBeenCalledWith('newebpay-checkout', {
      body: { action: 'confirm', child_id: 'child-1', plan: 'monthly', version: catalogVersion, terms: contractVersion, date: '2026-12-26' },
    })
    for (const changed of [{ version: 'old' }, { plan: 'annual' }, { amount_twd: 149 }, { periods: 4 }, { total_twd: 299 }, { action: 'https://example.invalid' }]) {
      invoke.mockResolvedValueOnce({ data: { ...response, ...changed } })
      await expect(prepareCheckout('child-1', 'monthly')).rejects.toThrow('付款方案驗證失敗')
    }
  })

  it('never forwards a NewebPay agreement to legacy actions', async () => {
    await expect(cancelSubscription('child-1', '', 'newebpay')).rejects.toThrow()
    await expect(resumeSubscription('child-1', 'newebpay')).rejects.toThrow()
    expect(invoke).not.toHaveBeenCalled()
  })

  it('invokes paddle-cancel-subscription with child_id and reason', async () => {
    invoke.mockResolvedValue({
      data: { cancel_at_period_end: true, current_period_end: '2026-09-01T00:00:00Z', reconciliation_pending: false },
      error: null,
    })
    await expect(cancelSubscription('child-1', 'taking a break')).resolves.toEqual({
      cancelAtPeriodEnd: true,
      currentPeriodEnd: '2026-09-01T00:00:00Z',
      reconciliationPending: false,
    })
    expect(invoke).toHaveBeenCalledWith('paddle-cancel-subscription', {
      body: { child_id: 'child-1', reason: 'taking a break' },
    })
  })

  it('invokes paddle-update-subscription with action resume', async () => {
    invoke.mockResolvedValue({
      data: { cancel_at_period_end: false, current_period_end: '2026-09-01T00:00:00Z', reconciliation_pending: true },
      error: null,
    })
    await expect(resumeSubscription('child-1')).resolves.toEqual({
      cancelAtPeriodEnd: false,
      currentPeriodEnd: '2026-09-01T00:00:00Z',
      reconciliationPending: true,
    })
    expect(invoke).toHaveBeenCalledWith('paddle-update-subscription', {
      body: { child_id: 'child-1', action: 'resume' },
    })
  })
})


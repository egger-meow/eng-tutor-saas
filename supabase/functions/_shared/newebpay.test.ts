import { createDecipheriv, createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { billingPlans, catalogVersion, contractVersion } from './billing-catalog'
import { buildNewebPayForm, merchantConfig } from './newebpay'

const merchant = { id: 'Fixture123', key: 'a'.repeat(32), iv: 'b'.repeat(16) }
const callbacks = { notify: 'https://example.invalid/notify', returnTo: 'https://example.invalid/return' }
const order = {
  order_id: 'PB' + 'c'.repeat(24), version: catalogVersion, plan: 'monthly' as const,
  amount_twd: 299, periods: 3, total_twd: 897,
}
const now = new Date('2026-12-31T16:05:00Z')
function readFields(hex: string) {
  const cipher = createDecipheriv('aes-256-cbc', merchant.key, merchant.iv)
  const plain = Buffer.concat([cipher.update(Buffer.from(hex, 'hex')), cipher.final()])
  return Object.fromEntries(new URLSearchParams(plain.toString('utf8')))
}

it('keeps the database catalog and both published plans identical', () => {
  const sql = readFileSync(new URL('../../migrations/20270101001000_fixed_term_billing.sql', import.meta.url), 'utf8')
  for (const plan of Object.values(billingPlans)) {
    expect(sql).toContain("('" + catalogVersion + "','" + plan.key + "'," + plan.priceTwd + "," + plan.periods + ",'" + contractVersion + "')")
  }
})

it('uses only the production store and refuses stale prices and invalid settings', async () => {
  expect(() => merchantConfig(() => undefined)).toThrow()
  const env = new Map([['NEWEBPAY_MERCHANT_ID', merchant.id], ['NEWEBPAY_HashKey', merchant.key], ['NEWEBPAY_HashIV', merchant.iv]])
  expect(merchantConfig(k => env.get(k))).toEqual(merchant)
  await expect(buildNewebPayForm(merchant, { ...order, periods: 12 }, 'test@example.invalid', callbacks)).rejects.toThrow()
})

it('prepares exactly three monthly payments using the Taiwan calendar without wallet flags', async () => {
  const form = await buildNewebPayForm(merchant, order, 'test@example.invalid', callbacks, now)
  expect(form.action).toBe('https://core.newebpay.com/MPG/period')
  const fields = readFields(form.fields.PostData_!)
  expect(fields).toMatchObject({ PeriodType: 'M', PeriodPoint: '01', PeriodAmt: '299', PeriodTimes: '3',
    PeriodStartType: '2', MerOrderNo: order.order_id, NotifyURL: callbacks.notify, Version: '1.5' })
  expect(fields).not.toHaveProperty('APPLEPAY')
})

it('prepares a separate one-time annual payment and verifies its digest independently', async () => {
  const annual = { ...order, plan: 'annual' as const, periods: 1, amount_twd: 2190, total_twd: 2190 }
  const form = await buildNewebPayForm(merchant, annual, 'test@example.invalid', callbacks, now)
  expect(form.action).toBe('https://core.newebpay.com/MPG/mpg_gateway')
  const fields = readFields(form.fields.TradeInfo!)
  expect(fields).toMatchObject({ Amt: '2190', MerchantOrderNo: order.order_id, CREDIT: '1', APPLEPAY: '1' })
  expect(fields).not.toHaveProperty('PeriodTimes')
  const expected = createHash('sha256').update('HashKey=' + merchant.key + '&' + form.fields.TradeInfo + '&HashIV=' + merchant.iv)
  expect(form.fields.TradeSha).toBe(expected.digest('hex').toUpperCase())
})

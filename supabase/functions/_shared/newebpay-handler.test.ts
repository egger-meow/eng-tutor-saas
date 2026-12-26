import { createCipheriv, createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { calendarMonth, catalogVersion, contractVersion, taipeiDate } from './billing-catalog'
import { callback, checkout } from './newebpay-handler'
import { readPayment, queryTrade, terminateMandate } from './newebpay-results'

const m = { id: 'Fixture', key: 'a'.repeat(32), iv: 'b'.repeat(16) }
const id = 'PB' + 'c'.repeat(24)
const token = 'd'.repeat(24)
const child = 'c4b8eb6f-fecb-4328-8912-d1cfc2dfcc22'
const base = 'https://example.supabase.co'
const rpc = vi.fn(async () => ({ data: 'applied', error: null }))
const identity = { MerchantID: m.id, MerchantOrderNo: id, RespondCode: '00', TradeNo: '123456789' }
const initial = { ...identity, PeriodType: 'M', PeriodAmt: '299', AuthTimes: 3, AuthCode: '123456',
  AuthTime: '20261226084722', PeriodNo: 'Pfixture' }
const subsequent = { ...identity, AuthAmt: 299, TotalTimes: '3', AlreadyTimes: '2', OrderNo: id + '_2',
  AuthDate: '2027-01-26 07:22:33', PeriodNo: 'Pfixture' }
const annual = { ...identity, PaymentType: 'CREDIT', PaymentMethod: 'APPLEPAY', PayTime: '2026-12-26 18:10:56', Amt: 2190 }

function encrypted(result: object, status = 'SUCCESS') {
  const cipher = createCipheriv('aes-256-cbc', m.key, m.iv)
  return cipher.update(JSON.stringify({ Status: status, Result: result }), 'utf8', 'hex') + cipher.final('hex')
}
const hash = (s: string) => createHash('sha256').update(s).digest('hex').toUpperCase()
function mpg(result: object) {
  const trade = encrypted(result)
  return new URLSearchParams({ MerchantID: m.id, Status: 'SUCCESS', TradeInfo: trade,
    TradeSha: hash('HashKey=' + m.key + '&' + trade + '&HashIV=' + m.iv) })
}
const period = (r: object) => new URLSearchParams({ Period: encrypted(r) })
function receive(body: URLSearchParams, path = 'n') {
  return callback(new Request(base + '/functions/v1/newebpay-callback/' + path + '/' + token, { method: 'POST', body }), () => m, rpc)
}

describe('NewebPay notification boundaries', () => {
  it('verifies Apple Pay as a credit transaction, excluding card info from storage', async () => {
    rpc.mockClear()
    const body = mpg({ ...annual, Card4No: '1111' })
    const redirect = await receive(body, 'r')
    expect(redirect.status).toBe(303)
    expect(redirect.headers.get('location')).toBe('https://paperbond.jjmowlab.com/billing?payment=return')
    expect(rpc).not.toHaveBeenCalled()
    expect((await receive(body)).status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('receive_newebpay_payment', { p_order: id, p_trade: identity.TradeNo,
      p_channel: 'n', p_key: token, p_period: 1, p_periods: 1, p_amount: 2190, p_mandate: null, p_paid_at: '2026-12-26T10:10:56.000Z' })
    body.set('TradeSha', '0'.repeat(64))
    expect((await receive(body)).status).toBe(400)
    expect(rpc).toHaveBeenCalledTimes(1)
  })
  it('parses both Period schemas and only permits an authorized first payment on return', async () => {
    expect(await readPayment(m, period(initial), 'r')).toMatchObject({ p_amount: 299, p_period: 1, p_periods: 3,
      p_mandate: 'Pfixture', p_paid_at: '2026-12-26T00:47:22.000Z' })
    expect(await readPayment(m, period(subsequent), 'n')).toMatchObject({ p_period: 2, p_paid_at: '2027-01-25T23:22:33.000Z' })
    await expect(readPayment(m, period(subsequent), 'r')).rejects.toThrow()
  })
  it('rejects wrong merchant, denied bank, setup only, bad dates, mixed fields and non-credit results', async () => {
    rpc.mockClear()
    const cases = [period({ ...initial, MerchantID: 'other' }), period({ ...initial, RespondCode: '05' }),
      period({ ...initial, TradeNo: undefined }), period({ ...initial, AuthTime: '20260231084722' }),
      period({ ...initial, AuthCode: undefined }), period({ ...initial, PeriodType: 'D' }),
      period({ ...subsequent, AlreadyTimes: '3' }), mpg({ ...annual, Currency: 'USD' }),
      mpg({ ...annual, TradeStatus: 0 }), mpg({ ...annual, PaymentType: 'VACC' }),
      new URLSearchParams({ Period: encrypted(initial, 'FAIL') }), new URLSearchParams('Period=abc&Period=abc'),
      new URLSearchParams({ Period: encrypted(initial), TradeInfo: 'fake' })]
    for (const body of cases) expect((await receive(body)).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('checks authenticated terminal provider status against the exact order and mandate', async () => {
    const reply = (kind: string) => async () => Response.json({ period: encrypted({ MerOrderNo: id, PeriodNo: 'Pfixture', AlterType: kind }) })
    await expect(terminateMandate(m, id, 'Pfixture', reply('terminate'))).resolves.toBeUndefined()
    await expect(terminateMandate(m, id, 'Pwrong', reply('terminate'))).rejects.toThrow()
    await expect(terminateMandate(m, id, 'Pfixture', reply('suspend'))).rejects.toThrow()
  })
  it('checks the independent status lookup and refuses invalid CheckCode', async () => {
    const canonical = 'Amt=2190&MerchantID=Fixture&MerchantOrderNo=' + id
    const code = hash('HashIV=' + m.iv + '&' + canonical + '&TradeNo=' + identity.TradeNo + '&HashKey=' + m.key)
    const reply = (CheckCode: string) => async (_: unknown, init?: RequestInit) => {
      expect((init?.body as URLSearchParams).get('CheckValue')).toBe(hash('IV=' + m.iv + '&' + canonical + '&Key=' + m.key))
      return Response.json({ Status: 'SUCCESS', Result: { ...annual, TradeStatus: 1, CheckCode } })
    }
    await expect(queryTrade(m, id, 2190, reply(code))).resolves.toMatchObject({ status: '1', trade: identity.TradeNo })
    await expect(queryTrade(m, id, 2190, reply('wrong'))).rejects.toThrow()
  })
})

it('uses Taiwan dates and preserves the original month-end anchor', () => {
  expect(taipeiDate(new Date('2026-12-31T16:00:00Z'))).toBe('2027-01-01')
  expect(calendarMonth('2027-01-31', 1)).toBe('2027-02-28')
  expect(calendarMonth('2027-01-31', 2)).toBe('2027-03-31')
  expect(calendarMonth('2028-02-29', 12)).toBe('2029-02-28')
})

it('requires the parent session and explicit dated agreement, returning no callback keys', async () => {
  const body = { action: 'confirm', child_id: child, plan: 'annual', version: catalogVersion, terms: contractVersion, date: taipeiDate() }
  const reserve = vi.fn(async () => ({ data: { order_id: id, plan: 'annual', version: catalogVersion, amount_twd: 2190,
    periods: 1, total_twd: 2190, notify_key: token, return_key: 'a'.repeat(24) }, error: null }))
  const call = (extra: object, valid = true) => checkout(new Request(base, { method: 'POST', headers: { authorization: 'Bearer fixture' },
    body: JSON.stringify({ ...body, ...extra }) }), async () => valid ? { id: 'owner', email: 'test@example.invalid' } : null, () => m, base, reserve)
  expect((await call({}, false)).status).toBe(401)
  for (const input of [{ date: '2020-01-01' }, { terms: 'old' }, { action: null }, { amount: 1 }, { plan: 'constructor' }]) {
    expect((await call(input)).status).toBe(400)
  }
  expect(reserve).not.toHaveBeenCalled()
  const response = await call({})
  expect(response.status).toBe(200)
  expect(reserve).toHaveBeenCalledWith('begin_newebpay_checkout', expect.objectContaining({ p_parent: 'owner', p_child: child }))
  const result = await response.text()
  expect(result).not.toContain(token)
  expect(result).not.toContain('test@example')
  expect(result).not.toContain(m.key)
})

it('records the monthly schedule without a payment and parses 32-byte provider padding', async () => {
  rpc.mockClear()
  const result = { MerchantID: m.id, MerchantOrderNo: id, PeriodType: 'M', PeriodAmt: '299',
    PeriodNo: 'scheduled', AuthTimes: 3, DateArray: '2027-04-11,2027-05-11,2027-06-11' }
  const json = JSON.stringify({ Status: 'SUCCESS', Result: result })
  const raw = json.padEnd(Math.ceil(json.length / 32) * 32)
  const cipher = createCipheriv('aes-256-cbc', m.key, m.iv).setAutoPadding(false)
  const value = cipher.update(raw + ' '.repeat(32), 'utf8', 'hex') + cipher.final('hex')
  expect((await receive(new URLSearchParams({ Period: value }), 'r')).status).toBe(303)
  expect(rpc).toHaveBeenCalledWith('receive_renewal_schedule', expect.objectContaining({ p_dates: result.DateArray }))
  expect(rpc).toHaveBeenCalledTimes(1)
  expect(await readPayment(m, period({ ...subsequent, RespondCode: '0000', AlreadyTimes: 1, OrderNo: id + '_1' }), 'n'))
    .toMatchObject({ p_period: 1, p_amount: 299 })
})

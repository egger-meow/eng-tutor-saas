import { decryptResponse, encryptFields, sha256, type Merchant } from './newebpay.ts'

function requireValue(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid NewebPay result')
}

function positive(value: unknown) {
  requireValue((typeof value === 'number' || typeof value === 'string') && /^[1-9]\d{0,8}$/.test(String(value)))
  return Number(value)
}

function providerTime(value: unknown) {
  requireValue(typeof value === 'string')
  const local = value.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, '$1-$2-$3 $4:$5:$6')
  requireValue(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(local))
  const wall = local.replace(' ', 'T')
  requireValue(new Date(wall + 'Z').toISOString().slice(0, 19) === wall)
  return new Date(wall + '+08:00').toISOString()
}

function creditResult(result: Record<string, unknown>) {
  requireValue(result.PaymentType === 'CREDIT' && result.RespondCode === '00')
  requireValue(result.Inst == null || String(result.Inst) === '0')
  requireValue(!result.PaymentMethod || /^(CREDIT|FOREIGN|(?:APPLEPAY|GOOGLEPAY|SAMSUNGPAY)(?:_FOREIGN)?)$/.test(String(result.PaymentMethod)))
}

function validateIdentity(m: Merchant, result: Record<string, unknown>) {
  requireValue(result.MerchantID === m.id && (result.Currency === undefined || result.Currency === 'TWD'))
  requireValue(typeof result.TradeNo === 'string' && /^[A-Za-z0-9]{1,20}$/.test(result.TradeNo))
  return result.TradeNo
}

// MPG uses a signed TradeInfo envelope. Period returns an encrypted first
// authorization and a different schema for each subsequent notification.
// The DB additionally binds each channel to an independent random order key.
export async function readPayment(m: Merchant, fields: URLSearchParams, channel: 'r' | 'n', probe = false) {
  const periodic = fields.has('Period')
  const single = (key: string) => {
    const values = fields.getAll(key)
    requireValue(values.length === 1 && values[0])
    return values[0]
  }
  requireValue(periodic !== fields.has('TradeInfo'))
  const cipher = single(periodic ? 'Period' : 'TradeInfo')
  if (!periodic) {
    requireValue(channel === 'n' && single('MerchantID') === m.id && single('Status') === 'SUCCESS')
    const digest = await sha256('HashKey=' + m.key + '&' + cipher + '&HashIV=' + m.iv)
    requireValue(single('TradeSha') === digest)
  }
  const { Status, Result: r } = await decryptResponse(m, cipher)
  requireValue(Status === 'SUCCESS' && r)
  if (periodic && !probe && r.PeriodType === 'M' && !r.TradeNo && !r.AuthTime && !r.RespondCode && !r.AlreadyTimes) {
    requireValue(r.MerchantID === m.id && /^PB[a-f0-9]{24}$/.test(r.MerchantOrderNo)
      && /^[A-Za-z0-9]{1,20}$/.test(r.PeriodNo ?? '') && typeof r.DateArray === 'string'
      && r.DateArray.length <= 80 && positive(r.AuthTimes) === 3 && positive(r.PeriodAmt) === 299)
    return { p_order: String(r.MerchantOrderNo), p_mandate: String(r.PeriodNo), p_dates: r.DateArray }
  }
  requireValue(r.RespondCode === '00' || (periodic && r.AlreadyTimes !== undefined && r.RespondCode === '0000'))
  const trade = validateIdentity(m, r)
  requireValue(typeof r.MerchantOrderNo === 'string' && (probe
    ? periodic && /^PROBE[a-f0-9]{20}$/.test(r.MerchantOrderNo) : /^PB[a-f0-9]{24}$/.test(r.MerchantOrderNo)))
  const identity = { p_trade: trade, p_order: r.MerchantOrderNo as string }
  if (!periodic) {
    creditResult(r)
    requireValue(r.TradeStatus == null || String(r.TradeStatus) === '1')
    return { ...identity, p_amount: positive(r.Amt), p_period: 1, p_periods: 1,
      p_paid_at: providerTime(r.PayTime), p_mandate: null }
  }
  requireValue(typeof r.PeriodNo === 'string' && /^[A-Za-z0-9]{1,20}$/.test(r.PeriodNo))
  const mandate = r.PeriodNo
  if (r.AlreadyTimes !== undefined) {
    const period = positive(r.AlreadyTimes)
    requireValue(channel === 'n' && r.OrderNo === identity.p_order + '_' + period)
    return { ...identity, p_amount: positive(r.AuthAmt), p_period: period, p_periods: positive(r.TotalTimes),
      p_paid_at: providerTime(r.AuthDate), p_mandate: mandate }
  }
  requireValue(r.PeriodType === 'M' && r.OrderNo === undefined && r.AuthCode && r.AuthTime)
  return { ...identity, p_amount: positive(r.PeriodAmt), p_period: 1, p_periods: positive(r.AuthTimes),
    p_paid_at: providerTime(r.AuthTime), p_mandate: mandate }
}

export async function terminateMandate(m: Merchant, order: string, mandate: string, send = fetch) {
  const encrypted = await encryptFields(m, new URLSearchParams({
    RespondType: 'JSON', Version: '1.0', TimeStamp: String(Math.floor(Date.now() / 1000)),
    MerOrderNo: order, PeriodNo: mandate, AlterType: 'terminate',
  }))
  const response = await send('https://core.newebpay.com/MPG/period/AlterStatus', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
    body: new URLSearchParams({ MerchantID_: m.id, PostData_: encrypted }),
  })
  requireValue(response.ok)
  const body = await response.json()
  const { Status, Result: r } = await decryptResponse(m, body.period ?? body.Period)
  requireValue(Status === 'SUCCESS' && r.MerOrderNo === order && r.PeriodNo === mandate && r.AlterType === 'terminate')
}

// Explicit reconciliation only. Blind polling for unknown order numbers can
// lock the merchant's query API. Never trust a newly supplied trade id alone.
export async function queryTrade(m: Merchant, order: string, amount: number, send = fetch) {
  requireValue(/^PB[a-f0-9]{24}(?:_[1-3])?$/.test(order) || (amount === 1 && /^PROBE[a-f0-9]{20}_1$/.test(order)))
  const values = { Amt: String(positive(amount)), MerchantID: m.id, MerchantOrderNo: order }
  const canonical = new URLSearchParams(values).toString()
  const response = await send('https://core.newebpay.com/API/QueryTradeInfo', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
    body: new URLSearchParams({ ...values, Version: '1.3', RespondType: 'JSON',
      TimeStamp: String(Math.floor(Date.now() / 1000)),
      CheckValue: await sha256('IV=' + m.iv + '&' + canonical + '&Key=' + m.key) }),
  })
  requireValue(response.ok)
  const { Status, Result: r } = await response.json()
  requireValue(Status === 'SUCCESS' && r.MerchantOrderNo === order && positive(r.Amt) === amount)
  const trade = validateIdentity(m, r)
  const check = await sha256('HashIV=' + m.iv + '&' + canonical + '&TradeNo=' + trade + '&HashKey=' + m.key)
  requireValue(r.CheckCode === check)
  if (String(r.TradeStatus) !== '1') return { status: String(r.TradeStatus), trade, paidAt: null }
  creditResult(r)
  return { status: '1', trade, paidAt: providerTime(r.PayTime) }
}

import { createDecipheriv } from 'node:crypto'
// Edge/server only. The browser receives only the redirect target and encrypted fields.
import { billingPlans, catalogVersion, type BillingPlan } from './billing-catalog.ts'

const encode = (value: string) => new TextEncoder().encode(value)
const hex = (data: ArrayBuffer) => Array.from(new Uint8Array(data), b => b.toString(16).padStart(2, '0')).join('')

export function merchantConfig(get: (name: string) => string | undefined) {
  const id = get('NEWEBPAY_MERCHANT_ID')?.trim()
  const key = get('NEWEBPAY_HashKey')?.trim()
  const iv = get('NEWEBPAY_HashIV')?.trim()
  if (!id || !/^[A-Za-z0-9]{1,15}$/.test(id) || !key || encode(key).length !== 32 || !iv || encode(iv).length !== 16) {
    throw new Error('Invalid NewebPay merchant configuration')
  }
  return { id, key, iv }
}

export type Order = {
  first_charge?: string
  order_id: string
  version: string
  plan: BillingPlan
  amount_twd: number
  periods: number
  total_twd: number
}

// Accept only a service-side order and callback URLs supplied by the server.
export async function buildNewebPayForm(
  merchant: ReturnType<typeof merchantConfig>,
  order: Order,
  payerEmail: string,
  callbacks: { notify: string; returnTo: string },
  now = new Date(),
) {
  const monthly = order.plan === 'monthly'
  const plan = monthly ? billingPlans.monthly : billingPlans.annual
  if (order.version !== catalogVersion || order.plan !== plan.key || !/^PB[a-f0-9]{24}$/.test(order.order_id)
    || order.amount_twd !== plan.priceTwd || order.periods !== plan.periods
    || order.total_twd !== plan.priceTwd * plan.periods) throw new Error('Billing catalog mismatch')
  if (!/^[^@\s]+@[^@\s]+$/.test(payerEmail) || encode(payerEmail).length > 50) throw new Error('Invalid payer email')
  for (const value of [callbacks.notify, callbacks.returnTo]) {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || value.length > 100) throw new Error('Invalid callback')
  }
  const common = {
    TimeStamp: String(Math.floor(now.getTime() / 1000)),
    NotifyURL: callbacks.notify,
    ReturnURL: callbacks.returnTo,
    EmailModify: '0',
  }
  const params = monthly
    ? new URLSearchParams({
      ...common, RespondType: 'JSON', Version: '1.5', MerOrderNo: order.order_id,
      ProdDesc: '紙屬英文月繳方案', PayerEmail: payerEmail, PaymentInfo: 'N', OrderInfo: 'N',
      BackURL: 'https://paperbond.jjmowlab.com/billing', PeriodAmt: String(plan.priceTwd), PeriodType: 'M', PeriodStartType: order.first_charge ? '3' : '2',
      PeriodTimes: String(plan.periods),
      PeriodPoint: order.first_charge?.slice(-2) ?? new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', day: '2-digit' }).format(now),
    })
    : new URLSearchParams({
      ...common, RespondType: 'JSON', Version: '2.3', MerchantID: merchant.id,
      MerchantOrderNo: order.order_id, Amt: String(plan.priceTwd),
      ItemDesc: '紙屬英文年繳方案', Email: payerEmail,
      TradeLimit: '900', ClientBackURL: 'https://paperbond.jjmowlab.com/billing',
      CREDIT: '1', APPLEPAY: '1', ANDROIDPAY: '1', SAMSUNGPAY: '1',
    })
  const encrypted = await encryptFields(merchant, params)
  if (monthly) return {
    action: 'https://core.newebpay.com/MPG/period',
    fields: { MerchantID_: merchant.id, PostData_: encrypted },
  }
  const digest = await crypto.subtle.digest('SHA-256', encode('HashKey=' + merchant.key + '&' + encrypted + '&HashIV=' + merchant.iv))
  return {
    action: 'https://core.newebpay.com/MPG/mpg_gateway',
    fields: { MerchantID: merchant.id, TradeInfo: encrypted, TradeSha: hex(digest).toUpperCase(), Version: '2.3' },
  }
}

export type Merchant = ReturnType<typeof merchantConfig>

export async function encryptFields(merchant: Merchant, params: URLSearchParams) {
  const key = await crypto.subtle.importKey('raw', encode(merchant.key), 'AES-CBC', false, ['encrypt'])
  const encrypted = hex(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: encode(merchant.iv) }, key, encode(params.toString())))
  return encrypted
}

export async function sha256(value: string) {
  return hex(await crypto.subtle.digest('SHA-256', encode(value))).toUpperCase()
}

export async function decryptResponse(merchant: Merchant, cipher: string) {
  if (!/^(?:[a-fA-F0-9]{32})+$/.test(cipher) || cipher.length > 24000) throw new Error('Invalid ciphertext')
  const data = Uint8Array.from(cipher.match(/../g)!, pair => parseInt(pair, 16))
  // NDNP §4.2 uses 32-byte PKCS#7 padding. Native AES padding accepts only 16.
  const decipher = createDecipheriv('aes-256-cbc', encode(merchant.key), encode(merchant.iv))
  decipher.setAutoPadding(false)
  const plain = new Uint8Array([...decipher.update(data), ...decipher.final()])
  const pad = plain[plain.length - 1]
  if (!pad || pad > 32 || (pad > 16 && plain.length % 32 !== 0)
    || !plain.slice(-pad).every(byte => byte === pad)) throw new Error('Invalid response')
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain.slice(0, -pad)))
}

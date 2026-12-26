import { billingPlans, catalogVersion, contractVersion, taipeiDate } from './billing-catalog.ts'
import { buildNewebPayForm, type Merchant } from './newebpay.ts'
import { readPayment, terminateMandate } from './newebpay-results.ts'

type Rpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: { message: string } | null }>
type Account = { id: string; email?: string }
const headers = {
  'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'cache-control': 'no-store', 'referrer-policy': 'no-referrer',
}
const json = (status: number, body: unknown) => Response.json(body, { status, headers })
const failure = (code: string, status = 400) => json(status, { error: code })
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export async function checkout(req: Request, getAccount: (jwt: string) => Promise<Account | null>,
  config: () => Merchant, base: string, rpc: Rpc) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers })
  if (req.method !== 'POST') return failure('method_not_allowed', 405)
  const auth = req.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return failure('authentication_required', 401)
  try {
    const user = await getAccount(auth.slice(7))
    if (!user?.email) return failure('invalid_session', 401)
    const input = await req.json().catch(() => null)
    if (typeof input?.child_id !== 'string' || !uuid.test(input.child_id)) return failure('invalid_child')
    const identity = { p_parent: user.id, p_child: input.child_id }
    const merchant = config()
    if (input.action === 'terminate') {
      if (typeof input.order_id !== 'string' || !/^PB[a-f0-9]{24}$/.test(input.order_id)) return failure('invalid_order')
      const lookup = (mandate: string | null) => rpc('newebpay_termination', {
        ...identity, p_order: input.order_id, p_confirmed_mandate: mandate,
      })
      const existing = await lookup(null)
      if (existing.error || !existing.data?.mandate) return failure('subscription_not_cancellable', 409)
      if (!existing.data.stopped) {
        await terminateMandate(merchant, existing.data.order_id, existing.data.mandate)
        const saved = await lookup(existing.data.mandate)
        if (saved.error || !saved.data?.stopped) return failure('reconciliation_required', 503)
      }
      return json(200, { cancel_at_period_end: true, current_period_end: existing.data.paid_until })
    }
    const now = new Date()
    const renewal = 'previous' in input || 'start' in input
    if (renewal && (typeof input.previous !== 'string' || !/^PB[a-f0-9]{24}$/.test(input.previous)
      || typeof input.start !== 'string' || !Number.isFinite(Date.parse(input.start)))) return failure('refresh_offer')
    const first = renewal && input.plan === 'monthly' && taipeiDate(new Date(input.start)) > input.date
      ? taipeiDate(new Date(input.start)) : undefined
    if (input.first_charge !== first) return failure('refresh_offer')
    if (input.action !== 'confirm' || input.terms !== contractVersion || input.date !== taipeiDate(now)
      || input.version !== catalogVersion || !Object.hasOwn(billingPlans, input.plan) || typeof input.plan !== 'string'
      || Object.keys(input).some(k => !['action','child_id','version','plan','terms','date','previous','start','first_charge'].includes(k))) return failure('refresh_offer')
    if (new TextEncoder().encode(user.email).length > 50) return failure('email_too_long')
    const { data, error } = await rpc(first ? 'schedule_monthly_renewal' : 'begin_newebpay_checkout', {
      ...(first ? { p_first: first } : {}),
      ...(renewal ? { p_previous: input.previous, p_start: input.start } : {}),
      ...identity, p_plan: input.plan, p_version: input.version, p_date: input.date, p_terms: input.terms,
    })
    if (error) {
      const expected = ['sales_paused','payment_pending','existing_agreement','legal_acceptance_required','refresh_offer']
      return failure(expected.includes(error.message) ? error.message : 'order_unavailable', 409)
    }
    if (data?.error === 'capacity_full_waitlisted') return failure(data.error, 409)
    if (!data || data.first_charge !== first || data.plan !== input.plan) return failure('order_unavailable', 409)
    const { notify_key, return_key, ...order } = data
    const root = new URL('/functions/v1/newebpay-callback/', base).href
    const form = await buildNewebPayForm(merchant, order, user.email, {
      notify: root + 'n/' + notify_key, returnTo: root + 'r/' + return_key,
    }, now)
    return json(200, { ...order, ...form })
  } catch {
    return failure('provider_unavailable', 503)
  }
}

export async function callback(req: Request, config: () => Merchant, rpc: Rpc) {
  const route = new URL(req.url).pathname.match(/\/newebpay-callback\/(n|r|pn|pr)\/([a-f0-9]{24})$/)
  if (!route || req.method !== 'POST') return new Response('Invalid request', { status: 400 })
  const probe = route[1].startsWith('p')
  const returning = route[1].endsWith('r')
  const back = () => new Response(null, { status: 303, headers: {
    'cache-control': 'no-store', 'referrer-policy': 'no-referrer',
    location: probe ? 'https://paperbond.jjmowlab.com/' : 'https://paperbond.jjmowlab.com/billing?payment=return',
  } })
  try {
    const type = req.headers.get('content-type')?.split(';')[0]
    if (type !== 'application/x-www-form-urlencoded' || Number(req.headers.get('content-length')) > 32768) throw new Error()
    const body = await req.text()
    if (body.length > 32768) throw new Error()
    const fields = new URLSearchParams(body)
    // MPG is settled exclusively by the signed back-channel. The Period
    // first-authorization POST also carries the bank result on ReturnURL.
    if (returning && !fields.has('Period')) return back()
    const payment = await readPayment(config(), fields, returning ? 'r' : 'n', probe)
    const { data, error } = await rpc('p_dates' in payment ? 'receive_renewal_schedule' : probe ? 'receive_billing_probe' : 'receive_newebpay_payment', {
      ...payment, p_channel: returning ? 'r' : 'n', p_key: route[2],
    })
    if (error || !['applied','duplicate'].includes(data)) {
      console.error('NewebPay callback requires reconciliation')
      return returning ? back() : new Response('Retry', { status: 503 })
    }
    return returning ? back() : new Response('OK')
  } catch {
    return returning ? back() : new Response('Invalid notification', { status: 400 })
  }
}

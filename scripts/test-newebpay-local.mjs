// Disposable local stack only. Exercise Auth, PostgREST, RLS and the Edge handlers
// together. All merchant messages are synthetic and no payment host is contacted.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { checkout, callback } from '../supabase/functions/_shared/newebpay-handler.ts'
import { catalogVersion, contractVersion, taipeiDate, calendarMonth } from '../supabase/functions/_shared/billing-catalog.ts'

const { createClient } = createRequire(resolve('apps/web/package.json'))('@supabase/supabase-js')
const workdir = process.argv[2]
const port = new Map([['.runtime/ci', 55321], ['.runtime/billing-ci', 59321]]).get(workdir)
assert.ok(port, 'Specify a disposable CI stack')
const status = execFileSync('supabase', ['status', '-o', 'env', '--workdir', workdir],
  { encoding: 'utf8', stdio: ['ignore','pipe','ignore'] })
const env = Object.fromEntries([...status.matchAll(/^(\w+)="([^"]*)"/gm)].map(([,k,v]) => [k,v]))
const api = env.API_URL
assert.equal(api, 'http://127.0.0.1:' + port)
const merchant = { id: 'Synthetic', key: randomBytes(16).toString('hex'), iv: randomBytes(8).toString('hex') }
const host = 'https://billing.example.invalid'
const mandate = randomBytes(8).toString('hex')
const nativeFetch = globalThis.fetch
let stopCount = 0

function decode(value) {
  const cipher = createDecipheriv('aes-256-cbc', merchant.key, merchant.iv)
  return new URLSearchParams(Buffer.concat([cipher.update(value, 'hex'), cipher.final()]).toString())
}
function encrypt(Result) {
  const cipher = createCipheriv('aes-256-cbc', merchant.key, merchant.iv)
  return Buffer.concat([cipher.update(JSON.stringify({ Status: 'SUCCESS', Result })), cipher.final()]).toString('hex')
}
globalThis.fetch = async (url, options) => {
  if (String(url) === 'https://core.newebpay.com/MPG/period/AlterStatus') {
    stopCount++
    const args = decode(options.body.get('PostData_'))
    assert.equal(args.get('PeriodNo'), mandate)
    assert.equal(args.get('AlterType'), 'terminate')
    return Response.json({ period: encrypt(Object.fromEntries(args)) })
  }
  assert.ok(new URL(url.url ?? url).origin === api, 'External network blocked')
  return nativeFetch(url, { ...options, redirect: 'error' })
}

const auth = { autoRefreshToken: false, persistSession: false }
const admin = createClient(api, env.SERVICE_ROLE_KEY, { auth })
const rpc = (name, args) => admin.rpc(name, args)
async function data(query) {
  const result = await query
  if (result.error) throw Error(result.error.message)
  return result.data
}
async function account() {
  const credentials = { email: randomBytes(10).toString('hex') + '@example.com', password: randomUUID() }
  const db = createClient(api, env.ANON_KEY, { auth })
  await data(admin.auth.admin.createUser({ ...credentials, email_confirm: true }))
  const { user, session } = await data(db.auth.signInWithPassword(credentials))
  return { id: user.id, token: session.access_token, db }
}
const parent = await account()
const stranger = await account()
const [child, sibling] = [randomUUID(), randomUUID()]
await data(admin.from('children').insert([child, sibling].map((id, i) => ({
  id, parent_id: parent.id, display_name: 'Test ' + i, grade: 7, grade_stage: 'grade_7', is_active: true,
}))))
const subscription = id => data(parent.db.from('subscriptions').select('provider,status,price_twd,current_period_end,cancel_at_period_end')
  .eq('child_id', id).single())
const confirm = (child_id, plan) => ({ child_id, action: 'confirm', plan, date: taipeiDate(), version: catalogVersion, terms: contractVersion })
async function call(user, input, expected = 200) {
  const res = await checkout(new Request(host, { method: 'POST', body: JSON.stringify(input),
    headers: { Authorization: 'Bearer ' + user.token } }),
  async jwt => (await admin.auth.getUser(jwt)).data.user, () => merchant, host, rpc)
  const body = await res.json()
  assert.equal(res.status, expected, body.error)
  return body
}
async function notify(url, fields, expected) {
  const res = await callback(new Request(url, { method: 'POST', body: new URLSearchParams(fields) }), () => merchant, rpc)
  assert.equal(res.status, expected)
}

const monthly = confirm(child, 'monthly')
assert.equal((await call(parent, monthly, 409)).error, 'legal_acceptance_required')
for (const user of [parent, stranger]) {
  await data(user.db.rpc('accept_legal_terms', { p_terms_version: contractVersion, p_privacy_version: contractVersion }))
}
await call(stranger, monthly, 409)
await call(parent, { ...monthly, amount_twd: 1 }, 400)
assert.equal((await data(stranger.db.from('subscriptions').select('id'))).length, 0)
const order = await call(parent, monthly)
assert.equal((await call(parent, monthly, 409)).error, 'payment_pending')
assert.equal(order.total_twd, 897)
const params = decode(order.fields.PostData_)
assert.equal(params.get('PeriodAmt'), '299')
assert.equal(params.get('PeriodTimes'), '3')
assert.equal(params.get('PeriodStartType'), '2')
assert.equal(params.get('MerOrderNo'), order.order_id)
assert.equal((await subscription(child)).provider, 'beta')
const time = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ')
const date = time.slice(0, 10)
const result = id => ({ MerchantID: merchant.id, MerchantOrderNo: id, RespondCode: '00', TradeNo: randomBytes(10).toString('hex') })
const first = { Period: encrypt({ ...result(order.order_id), PeriodNo: mandate, PeriodType: 'M', PeriodAmt: 299,
  AuthTimes: 3, AuthCode: '123456', AuthTime: time }) }
await Promise.all([notify(params.get('ReturnURL'), first, 303), notify(params.get('NotifyURL'), first, 200)])
const paid = await subscription(child)
assert.equal(paid.provider, 'newebpay')
assert.equal(paid.status, 'active')
assert.equal(paid.price_twd, 299)
assert.equal(taipeiDate(new Date(paid.current_period_end)), calendarMonth(date, 1))
assert.equal(paid.cancel_at_period_end, false)
assert.equal((await subscription(sibling)).provider, 'beta')
const stop = { action: 'terminate', order_id: order.order_id, child_id: child }
await call(stranger, stop, 409)
await call(parent, stop)
await call(parent, stop)
assert.equal(stopCount, 1)
await notify(params.get('NotifyURL'), first, 200)
assert.deepEqual(await subscription(child), { ...paid, cancel_at_period_end: true })

const year = await call(parent, confirm(sibling, 'annual'))
const mpg = decode(year.fields.TradeInfo)
assert.equal(mpg.get('APPLEPAY'), '1')
assert.equal(mpg.get('Amt'), '2190')
assert.equal(mpg.get('MerchantOrderNo'), year.order_id)
const TradeInfo = encrypt({ ...result(year.order_id), PaymentType: 'CREDIT', PaymentMethod: 'APPLEPAY',
  Amt: 2190, PayTime: time })
const TradeSha = createHash('sha256').update('HashKey=' + merchant.key + '&' + TradeInfo + '&HashIV=' + merchant.iv)
  .digest('hex').toUpperCase()
const payment = { Status: 'SUCCESS', MerchantID: merchant.id, TradeInfo, TradeSha }
await notify(mpg.get('ReturnURL'), payment, 303)
await notify(mpg.get('NotifyURL'), { ...payment, TradeSha: 'invalid' }, 400)
assert.equal((await subscription(sibling)).provider, 'beta')
await notify(mpg.get('NotifyURL'), payment, 200)
const annual = await subscription(sibling)
assert.equal(annual.status, 'active')
assert.equal(annual.price_twd, 2190)
assert.equal(annual.cancel_at_period_end, true)
assert.equal(taipeiDate(new Date(annual.current_period_end)), calendarMonth(date, 12))
await notify(mpg.get('NotifyURL'), payment, 200)
assert.deepEqual(await subscription(sibling), annual)
assert.deepEqual(await subscription(child), { ...paid, cancel_at_period_end: true })
assert.equal((await data(stranger.db.from('subscriptions').select('id'))).length, 0)
console.log('Local billing passed: consent, ownership, 3-period checkout, concurrent callbacks, stop, Apple Pay, replay and RLS.')

// Operator probes exercise the actual Period parser, never customer billing.
const probeId = 'PROBE' + randomBytes(10).toString('hex')
const probeDb = sql => execFileSync('docker', ['exec','-i',workdir.endsWith('billing-ci') ? 'supabase_db_eng-tutor-billing-ci' : 'supabase_db_eng-tutor-saas',
  'psql','-XqtA','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'], { input: sql, encoding: 'utf8' }).trim()
const keys = probeDb("insert into private_generation.billing_probes(id) values('" + probeId + "') returning notify_key,return_key").split('|')
const sample = { Period: encrypt({ ...result(probeId), PeriodNo: randomBytes(9).toString('hex'), PeriodType: 'M',
  PeriodAmt: 1, AuthTimes: 3, AuthCode: '123456', AuthTime: new Date(Date.now()+28800000).toISOString().slice(0,19).replace('T',' ') }) }
const root = host + '/functions/v1/newebpay-callback/'
await notify(root + 'n/' + keys[0], sample, 400)
await notify(root + 'pn/' + keys[0], sample, 200)
await notify(root + 'pr/' + keys[1], sample, 303)
await notify(root + 'pn/' + keys[0], sample, 200)
assert.equal(probeDb("select count(*) from private_generation.billing_probe_receipts where probe='" + probeId + "'"), '1')
assert.equal(probeDb("select count(*) from private_generation.billing_orders where id='" + probeId + "'"), '0')
console.log('Isolated NT$1 probe verified, duplicate ignored, no customer entitlement.')

// Run from the linked worktree with Node 24. Never poll guessed order numbers.
// No payment, termination or refund request is sent. Applying a verified payment
// requires an explicit --apply and the same service contract as a notification.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { cliRows } from './newebpay-cli-rows.mjs'
import { merchantConfig } from '../supabase/functions/_shared/newebpay.ts'
import { queryTrade } from '../supabase/functions/_shared/newebpay-results.ts'

function sql(statement) {
  const output = execFileSync(process.platform === 'win32' ? 'supabase.exe' : 'supabase',
    ['db', 'query', '--linked', statement, '-o', 'json'], { encoding: 'utf8', stdio: ['ignore','pipe','pipe'] })
  const rows = cliRows(output, 'Reconcile')
  if (rows?.length !== 1) throw new Error('Order unavailable')
  return rows[0]
}

async function reconcile() {
  if (process.argv[2] === '--record-refund') {
    const [trade, refund, amount, at, confirm, extra] = process.argv.slice(3)
    if (!trade || !refund || !/^[a-zA-Z0-9]{1,20}$/.test(trade) || !/^[a-zA-Z0-9_-]{1,80}$/.test(refund)
      || !/^[1-9][0-9]{0,3}$/.test(amount) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(at)
      || !Number.isFinite(Date.parse(at)) || confirm !== '--confirmed-at-provider' || extra !== undefined) {
      throw new Error('Invalid refund receipt')
    }
    const row = sql("select public.record_billing_refund('" + trade + "','" + refund + "'," + amount + ",'" + at + "'::timestamptz) as outcome")
    console.log('Recorded verified refund in ledger only', row.outcome)
    return
  }
  const [path, merchantOrder, mode, extra] = process.argv.slice(2)
  const parts = /^(PB[a-f0-9]{24})(?:_([1-3]))?$/.exec(merchantOrder)
  if (!parts || !path || extra || !['--check','--apply'].includes(mode)) {
    throw new Error('Expected ENV_FILE EXACT_MERCHANT_ORDER --check|--apply')
  }
  const [, id, installment] = parts
  const ord = sql(`select plan,amount_twd,periods,mandate_id is not null as linked from private_generation.billing_orders
    where id='${id}' and state in ('pending','active') and confirmed_at is not null and stopped_at is null`)
  if ((ord.plan === 'monthly') !== Boolean(installment)) throw new Error('Check the exact trade order number')
  const env = parseEnv(readFileSync(path, 'utf8').split(/\r?\n/).filter(line =>
    /^\s*NEWEBPAY_(MERCHANT_ID|HashKey|HashIV)\s*=/.test(line)).join('\n'))
  const result = await queryTrade(merchantConfig(name => env[name]), merchantOrder, ord.amount_twd)
  console.log('Verified provider trade status', result.status, 'plan', ord.plan, 'installment', installment ?? 1)
  if (mode === '--check' || !result.paidAt) return
  if (ord.plan === 'monthly' && !ord.linked) throw new Error('Obtain the original mandate notification first')
  if (!/^[A-Za-z0-9]{1,20}$/.test(result.trade) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.000Z$/.test(result.paidAt)) throw new Error('Unexpected response')
  const posted = sql(`select public.receive_newebpay_payment(id,'n',notify_key,'${result.trade}',${installment ?? 1},
    amount_twd,periods,'${result.paidAt}'::timestamptz,mandate_id) as outcome
    from private_generation.billing_orders where id='${id}' and state in ('pending','active') and stopped_at is null`)
  console.log('Ledger', posted.outcome)
  if (!['applied','duplicate'].includes(posted.outcome)) process.exitCode = 1
}
reconcile().catch(() => {
  console.error('Could not reconcile. Check the linked project, exact order, mandate and provider status. Do not retry automatically.')
  process.exitCode = 1
})

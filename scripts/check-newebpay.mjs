// No network, no credential or payment payload output. Run with Node 24.
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { buildNewebPayForm, merchantConfig } from '../supabase/functions/_shared/newebpay.ts'
import { billingPlans, catalogVersion } from '../supabase/functions/_shared/billing-catalog.ts'

const selected = readFileSync(process.argv[2] ?? '.env', 'utf8')
  .split(/\r?\n/).filter(line => /^\s*NEWEBPAY_(MERCHANT_ID|HashKey|HashIV)\s*=/.test(line))
if (selected.length !== 3) throw new Error('Expected exactly three NewebPay merchant settings')
const env = parseEnv(selected.join('\n'))
const merchant = merchantConfig(name => env[name])
for (const plan of Object.values(billingPlans)) {
  const form = await buildNewebPayForm(merchant, {
    order_id: 'PB' + crypto.randomUUID().replaceAll('-', '').slice(0, 24),
    version: catalogVersion, plan: plan.key, amount_twd: plan.priceTwd,
    periods: plan.periods, total_twd: plan.priceTwd * plan.periods,
  }, 'fixture@example.invalid', {
    notify: 'https://example.invalid/notify', returnTo: 'https://example.invalid/return',
  }, new Date(0))
  if (new URL(form.action).origin !== 'https://core.newebpay.com') throw new Error('Unexpected endpoint')
  console.log(plan.key, 'local form generation OK (expired synthetic timestamp, no request sent)')
}

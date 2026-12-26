// Local operator only. Never link this form to a PaperBond order, user or entitlement.
// --check visits the hosted page only. --local offers a single manual checkout.
import { execFileSync } from 'node:child_process'
import { terminateMandate, queryTrade } from '../supabase/functions/_shared/newebpay-results.ts'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { parseEnv } from 'node:util'
import { cliRows } from './newebpay-cli-rows.mjs'
import { encryptFields, merchantConfig, sha256 } from '../supabase/functions/_shared/newebpay.ts'

const [, , envFile, mode, option] = process.argv
function sql(statement, operation) {
  let output
  try {
    output = execFileSync(process.platform === 'win32' ? 'supabase.exe' : 'supabase',
      ['db','query','--linked',statement,'-o','json'], { encoding: 'utf8', stdio: ['ignore','pipe','pipe'], windowsHide: true })
  } catch (error) {
    // Never log CLI output, SQL, callback keys or provider references.
    const reason = /EPERM|EACCES|permission denied/i.test(error.stderr ?? '') ? 'permission denied'
      : /timeout|connect|lookup/i.test(error.stderr ?? '') ? 'connection failed'
      : error.code ?? ('exit ' + error.status)
    throw new Error(operation + ': Supabase CLI ' + reason)
  }
  const rows = cliRows(output, operation)
  if (rows.length !== 1) throw new Error(operation + ': expected one probe, got ' + rows.length)
  return rows[0]
}
const inspect = ['--status','--stop','--verify-first'].includes(mode) && /^PROBE[a-f0-9]{20}$/.test(option)
if (!envFile || (!inspect && (!['--check', '--local'].includes(mode) || (option !== undefined && option !== '--period'))) || process.argv.length > 5) {
  throw new Error('Usage: node scripts/newebpay-one-dollar.mjs <merchant.env> --check|--local [--period] or --status|--stop|--verify-first PROBE_ID')
}
const env = parseEnv(readFileSync(envFile, 'utf8').split(/\r?\n/)
  .filter(line => /^\s*NEWEBPAY_(MERCHANT_ID|HashKey|HashIV)\s*=/.test(line)).join('\n'))
const merchant = merchantConfig(name => env[name])
if (inspect) {
  const probe = sql("select mandate,stopped_at,(select count(*) from private_generation.billing_probe_receipts where probe=id) as receipts from private_generation.billing_probes where id='" + option + "'", 'Read probe')
  console.log({ verifiedCharges: probe.receipts, stopConfirmedByTool: Boolean(probe.stopped_at) })
  if (mode === '--verify-first') {
    const result = await queryTrade(merchant, option + '_1', 1)
    console.log({ providerFirstPaymentVerified: Boolean(result.paidAt), tradeStatus: result.status })
    if (!result.paidAt) process.exitCode = 1
  }
  if (mode === '--stop' && !probe.stopped_at) {
    if (!/^[A-Za-z0-9]{1,20}$/.test(probe.mandate ?? '')) throw new Error('No verified mandate. Check NewebPay directly.')
    await terminateMandate(merchant, option, probe.mandate)
    sql("update private_generation.billing_probes set stopped_at=now() where id='" + option + "' returning id", 'Provider confirmed stop. Check dashboard before retrying local record')
    console.log('委託終止成功，請在藍新商店後台再次確認。')
  }
  process.exit(0)
}
const recurring = option === '--period'
const endpoint = recurring ? 'https://core.newebpay.com/MPG/period' : 'https://core.newebpay.com/MPG/mpg_gateway'
const order = (recurring ? 'PROBE' : 'VERIFY') + crypto.randomUUID().replaceAll('-', '').slice(0, 20)
const params = recurring ? new URLSearchParams({
  RespondType: 'JSON', TimeStamp: String(Math.floor(Date.now() / 1000)), Version: '1.5', MerOrderNo: order,
  ProdDesc: '紙屬英文一元定期驗證', PeriodAmt: '1', PeriodType: 'M', PeriodTimes: '3', PeriodStartType: '2',
  PeriodPoint: new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', day: '2-digit' }).format(new Date()),
  EmailModify: '1', PaymentInfo: 'Y', OrderInfo: 'Y',
}) : new URLSearchParams({
  MerchantID: merchant.id, RespondType: 'JSON', TimeStamp: String(Math.floor(Date.now() / 1000)),
  Version: '2.3', MerchantOrderNo: order, Amt: '1', ItemDesc: '紙屬英文一元付款驗證',
  CREDIT: '1', APPLEPAY: '1', TradeLimit: '300', EmailModify: '1',
})
if (recurring && mode === '--local') {
  const ref = readFileSync('supabase/.temp/project-ref','utf8').trim()
  if (!/^[a-z]{20}$/.test(ref)) throw new Error('Missing project reference')
  const root = 'https://' + ref + '.supabase.co/functions/v1/newebpay-callback/'
  console.log('本次驗證編號（尚未付款）', order)
  let keys
  try {
    keys = sql("insert into private_generation.billing_probes(id) values('" + order + "') returning notify_key,return_key", 'Create probe')
  } catch (error) {
    console.warn(error.message, '只回查同一筆驗證單，不重複寫入。')
    keys = sql("select notify_key,return_key from private_generation.billing_probes where id='" + order + "' and mandate is null and stopped_at is null and created_at > now()-interval '2 minutes'", 'Recover probe')
  }
  if (![keys.notify_key, keys.return_key].every(key => /^[a-f0-9]{24}$/.test(key))) throw new Error('Invalid callback keys')
  params.set('TimeStamp', String(Math.floor(Date.now() / 1000)))
  params.set('NotifyURL', root + 'pn/' + keys.notify_key)
  params.set('ReturnURL', root + 'pr/' + keys.return_key)
}
const info = await encryptFields(merchant, params)
const fields = recurring ? { MerchantID_: merchant.id, PostData_: info } : {
  MerchantID: merchant.id, TradeInfo: info, Version: '2.3',
  TradeSha: await sha256('HashKey=' + merchant.key + '&' + info + '&HashIV=' + merchant.iv),
}
if (mode === '--check') {
  const response = await fetch(endpoint, {
    method: 'POST', body: new URLSearchParams(fields), redirect: 'error', signal: AbortSignal.timeout(15000),
  })
  const html = await response.text()
  if (recurring) {
    const plain = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]*>/gi, ' ').replace(/\s+/g, ' ')
    const ok = response.ok && plain.includes(params.get('ProdDesc')) && /付款週期\s*月/.test(plain)
      && /每期金額\s*1\s+總授權期數\s*3\s+總授權金額\s*3\b/.test(plain) && /卡號/.test(plain) && /(?:NT\$|金額|TWD)\s*[:：]?\s*1\b/.test(plain)
    console.log({ status: response.status, recurringPageVerified: ok })
    if (!ok) process.exitCode = 1
  } else {
    const description = html.replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .includes(params.get('ItemDesc')) && html.includes(order)
    const price = /["']Amt["']\s*:\s*["']?1\b/i.test(html) || /(?:NT\$|TWD|金額)[^0-9]{0,30}1\b/.test(html)
    const card = /["']CREDIT["']\s*:\s*["']?1\b/i.test(html) || html.includes('信用卡')
    console.log({ status: response.status, description, price, card, applePay: /["']APPLEPAY["']\s*:\s*["']?1\b/i.test(html) })
    if (!response.ok || !description || !price || !card) throw new Error('Hosted one-dollar checkout not confirmed')
  }
} else {
  const path = '/' + crypto.randomUUID()
  let used = false
  const server = createServer((req, res) => {
    if (used || req.method !== 'GET' || req.url !== path || req.headers.host !== '127.0.0.1:' + server.address().port) {
      res.writeHead(404).end()
      return
    }
    used = true
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
      'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'; form-action " + endpoint,
    })
    res.end(`<!doctype html><html lang="zh-Hant"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>紙屬英文付款驗證</title><h1>藍新正式商店 · ${recurring ? '定期定額 NT$1 × 3 期' : '單次 NT$1'}</h1>
      <p>${recurring ? '本次實扣 NT$1 並建立委託，下兩個月各扣 NT$1，合計 NT$3。請在藍新商店後台終止並確認停扣。' : '本次實扣 NT$1，不會定期扣款。'}不會自動退款或開通教材。</p>
      <p>僅限商店允許的驗證。若只檢查付款頁，請在付款前關閉視窗。</p>
      <form action="${endpoint}" method="post">
      ${Object.entries(fields).map(([k,v]) => '<input type="hidden" name="' + k + '" value="' + v + '">').join('')}
      <button>前往藍新確認 NT$1</button></form></html>`)
    server.close()
  })
  server.listen(0, '127.0.0.1', () => {
    console.log(recurring ? '正式定期委託 NT$1 × 3，不開通教材。訂單' : '正式商店單次 NT$1，不開通教材。訂單', order)
    console.log('限本機一次開啟，兩分鐘內有效 http://127.0.0.1:' + server.address().port + path)
    setTimeout(() => server.close(), 120000).unref()
  })
}

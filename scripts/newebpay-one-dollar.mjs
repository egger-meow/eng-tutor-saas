// Local operator only. Never link this form to a PaperBond order, user or mandate.
// --check visits the hosted page only. --local offers a single manual checkout.
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { parseEnv } from 'node:util'
import { encryptFields, merchantConfig, sha256 } from '../supabase/functions/_shared/newebpay.ts'

const [, , envFile, mode] = process.argv
if (!envFile || !['--check', '--local'].includes(mode) || process.argv.length !== 4) {
  throw new Error('Usage: node scripts/newebpay-one-dollar.mjs <merchant.env> --check|--local')
}
const env = parseEnv(readFileSync(envFile, 'utf8').split(/\r?\n/)
  .filter(line => /^\s*NEWEBPAY_(MERCHANT_ID|HashKey|HashIV)\s*=/.test(line)).join('\n'))
const merchant = merchantConfig(name => env[name])
const endpoint = 'https://core.newebpay.com/MPG/mpg_gateway'
const order = 'VERIFY' + crypto.randomUUID().replaceAll('-', '').slice(0, 20)
const params = new URLSearchParams({
  MerchantID: merchant.id, RespondType: 'JSON', TimeStamp: String(Math.floor(Date.now() / 1000)),
  Version: '2.3', MerchantOrderNo: order, Amt: '1', ItemDesc: '紙屬英文一元付款驗證',
  CREDIT: '1', APPLEPAY: '1', TradeLimit: '300', EmailModify: '1',
})
const info = await encryptFields(merchant, params)
const fields = {
  MerchantID: merchant.id, TradeInfo: info, Version: '2.3',
  TradeSha: await sha256('HashKey=' + merchant.key + '&' + info + '&HashIV=' + merchant.iv),
}
if (mode === '--check') {
  const response = await fetch(endpoint, {
    method: 'POST', body: new URLSearchParams(fields), redirect: 'error', signal: AbortSignal.timeout(15000),
  })
  const html = await response.text()
  const description = html.replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .includes(params.get('ItemDesc')) && html.includes(order)
  const price = /["']Amt["']\s*:\s*["']?1\b/i.test(html) || /(?:NT\$|TWD|金額)[^0-9]{0,30}1\b/.test(html)
  const card = /["']CREDIT["']\s*:\s*["']?1\b/i.test(html) || html.includes('信用卡')
  console.log({ status: response.status, description, price, card, applePay: /["']APPLEPAY["']\s*:\s*["']?1\b/i.test(html) })
  if (!response.ok || !description || !price || !card) throw new Error('Hosted one-dollar checkout not confirmed')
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
      <title>紙屬英文付款驗證</title><h1>藍新正式商店 · 單次 NT$1</h1>
      <p>完成授權會實際支付一元，不會自動退款、不會定期扣款，也不會開通教材。</p>
      <p>僅限商店允許的驗證。若只檢查付款頁，請在付款前關閉視窗。</p>
      <form action="${endpoint}" method="post">
      ${Object.entries(fields).map(([k,v]) => '<input type="hidden" name="' + k + '" value="' + v + '">').join('')}
      <button>前往藍新確認 NT$1</button></form></html>`)
    server.close()
  })
  server.listen(0, '127.0.0.1', () => {
    console.log('正式商店單次 NT$1，不開通教材。訂單', order)
    console.log('限本機一次開啟，兩分鐘內有效 http://127.0.0.1:' + server.address().port + path)
    setTimeout(() => server.close(), 120000).unref()
  })
}

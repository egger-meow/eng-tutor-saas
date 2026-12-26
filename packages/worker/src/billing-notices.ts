import type { WorkerClient } from './pipeline.js'
import { isSyntheticLineEmail } from './line-push.js'
import type { TransactionalEmailProvider } from './transactional-email.js'

type Notice = {
  id: string; child: string; name: string; days: number; expiry: string
  line: string | null; email: string | null; lessons: number; reviews: number
}

export function noticeText(n: Notice) {
  const when = n.days === 7 ? '將於一週後到期' : n.days === 1 ? '明天到期' : n.days === 0 ? '今天到期' : '已到期一週'
  return [
    n.name + '的紙屬英文方案' + when + '（台灣時間 ' + n.expiry + '）。期滿不自動扣款。',
    n.days === 7 && '這期已交卷 ' + n.lessons + ' 份主課、' + n.reviews + ' 份複習。',
    n.days > 0 ? '月繳可預約到期日扣款，年繳今天付款。新方案從原方案到期時接續。' : '學習紀錄會保留，想繼續練習時可重新購買。',
    '查看方案或關閉到期提醒',
    'https://paperbond.jjmowlab.com/billing?childId=' + encodeURIComponent(n.child),
  ].filter(Boolean).join('\n')
}

export async function dispatchBillingNotices(client: Pick<WorkerClient, 'rpc'>, provider: TransactionalEmailProvider,
  from: string, token: string | undefined, limit: number) {
  let sent = 0
  let failed = 0
  for (let i = 0; i < Math.min(limit, 20); i++) {
    const claim = await client.rpc('claim_billing_notice', {})
    if (claim.error) throw new Error('Billing reminder claim failed')
    if (!claim.data) break
    const n = claim.data as Notice
    let ok = false
    try {
      const text = noticeText(n)
      if (n.line && token) {
        const response = await fetch('https://api.line.me/v2/bot/message/push', {
          method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-Line-Retry-Key': n.id },
          body: JSON.stringify({ to: n.line, messages: [{ type: 'text', text }] }), signal: AbortSignal.timeout(15000),
        })
        ok = response.ok
      } else if (n.email && !isSyntheticLineEmail(n.email)) {
        const html = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('\n', '<br>')
        const link = 'https://paperbond.jjmowlab.com/billing?childId=' + encodeURIComponent(n.child)
        const body = html.slice(0, -link.length) + '<a href="' + link + '">管理訂閱與到期提醒</a>'
        await provider.send({ from, to: n.email, subject: '紙屬英文｜方案到期提醒', html: body, idempotencyKey: 'billing-' + n.id })
        ok = true
      }
    } catch { /* Never log recipients or retry uncertain delivery via a second channel. */ }
    const done = await client.rpc('finish_billing_notice', { p_id: n.id, p_sent: ok })
    if (done.error) throw new Error('Billing reminder receipt failed')
    if (ok) sent++
    else failed++
  }
  return { sent, failed }
}

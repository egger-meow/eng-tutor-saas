import { useState } from 'react'
import { billingPlans, taipeiDate, calendarMonth, contractVersion, formatPrice, type BillingPlan } from '../../lib/billing-plans'

export function PaymentReview({ name, plan, date, start, busy, onBack, onConfirm }: {
  name: string
  plan: BillingPlan
  date: string
  start?: string
  busy?: boolean
  onBack: () => void
  onConfirm: () => void
}) {
  const [agreed, setAgreed] = useState(false)
  const offer = billingPlans[plan]
  const monthly = plan === 'monthly'
  const amount = 'NT$' + formatPrice(offer.priceTwd)
  const total = 'NT$' + formatPrice(offer.priceTwd * offer.periods)
  const dates = Array.from({ length: offer.periods }, (_, i) => calendarMonth(date, i))
  const end = calendarMonth(start ? taipeiDate(new Date(start)) : date, monthly ? offer.periods : 12)
  const method = monthly ? '信用卡定期定額' : '信用卡或 Apple Pay 等行動支付，依裝置及藍新付款頁為準'
  const nextPacket = start
    ? '今天收取首筆款項。新方案自 ' + new Date(start).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }) + ' 接續，屆時才重算額度。續購不會自動申請教材。'
    : '若孩子已交第一份且尚未申請第 2 份，付款成功後會自動申請第 2 份，計入本月額度。後續扣款不會自動申請教材。'
  const ending = '期滿不自動續約。可提前終止，停止後不再扣款，已預付但尚未開始的服務可申請全額退費。如需立即終止，請聯絡客服依實付金額和剩餘服務天數辦理退款。'
  const summary = ['紙屬英文・' + offer.label, method, ...dates.map(d => d + '　' + amount),
    '合計 ' + total, '預計期滿日 ' + end, '每服務月最多 4 份教材。', nextPacket, ending,
    '條款版本 ' + contractVersion, 'https://paperbond.jjmowlab.com/terms', 'https://paperbond.jjmowlab.com/refund'].join('\n')

  return (
    <section className="payment-review" aria-label="核對付款明細">
      <h3>{name}的{offer.label}</h3>
      <p>{method}</p>
      <ol>
        {dates.map((day, i) => (
          <li key={day}>
            <span>{i === 0 ? '今天付款' : '第 ' + (i + 1) + ' 期'}　{day.replaceAll('-', '/')}</span>
            <strong>{amount}</strong>
          </li>
        ))}
      </ol>
      <p><strong>合計 {total}</strong>，預計 {end.replaceAll('-', '/')} 期滿。</p>
      <p className="muted">以台灣時間計，{!start && '首筆付款成功後開始服務。'}{monthly && '如當月沒有約定日期，於該月最後一天扣款。'}每服務月最多 4 份教材。</p>
      <p className="muted">{nextPacket}</p>
      <p className="muted">{ending}</p>
      <a href={'data:text/plain;charset=utf-8,' + encodeURIComponent(summary)} download="紙屬英文付款明細.txt">下載付款明細</a>
      <label>
        <input type="checkbox" disabled={busy} checked={agreed} onChange={e => setAgreed(e.target.checked)} />
        我已核對孩子、扣款日期及合計金額，並同意付款與退款條件。
      </label>
      <button type="button" className="button" disabled={busy || !agreed} onClick={onConfirm}>
        {busy ? '正在準備安全付款…' : '確認並前往藍新支付 ' + amount}
      </button>
      <button type="button" className="button-link text-link" disabled={busy} onClick={onBack}>返回選擇方案</button>
    </section>
  )
}

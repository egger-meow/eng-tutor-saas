import { useEffect, useRef, useState } from 'react'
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
  const reviewRef = useRef<HTMLElement>(null)

  useEffect(() => {
    reviewRef.current?.focus({ preventScroll: true })
    reviewRef.current?.scrollIntoView({ behavior: 'instant', block: 'start' })
  }, [])

  const offer = billingPlans[plan]
  const monthly = plan === 'monthly'
  const amount = 'NT$' + formatPrice(offer.priceTwd)
  const total = 'NT$' + formatPrice(offer.priceTwd * offer.periods)
  const first = start && monthly ? taipeiDate(new Date(start)) : date
  const scheduled = first > date
  const dates = Array.from({ length: offer.periods }, (_, i) => calendarMonth(first, i))
  const end = calendarMonth(start ? taipeiDate(new Date(start)) : date, monthly ? offer.periods : 12)
  const method = monthly ? '信用卡定期定額' : '信用卡或 Apple Pay 等行動支付，依裝置及藍新付款頁為準'
  const nextPacket = scheduled
    ? '今天只建立扣款委託，不收費。首期於原方案到期日扣款，確認成功後接續並重算額度。若扣款未成功，服務將暫停，學習紀錄會保留。'
    : start
    ? '今天收取首筆款項。新方案自 ' + new Date(start).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }) + ' 接續，屆時才重算額度。續購不會自動申請教材。'
    : '若孩子已交第一份且尚未申請第 2 份，付款成功後會自動申請第 2 份，計入本月額度。後續扣款不會自動申請教材。'
  const ending = '期滿不自動續約。可提前終止，停止後不再扣款，已預付但尚未開始的服務可申請全額退費。如需立即終止，請聯絡客服依實付金額和剩餘服務天數辦理退款。'
  const summary = ['紙屬英文・' + offer.label, method, ...dates.map(d => d + '　' + amount),
    '合計 ' + total, '預計期滿日 ' + end, '每服務月最多 4 份教材。', nextPacket, ending,
    '條款版本 ' + contractVersion, 'https://paperbond.jjmowlab.com/terms', 'https://paperbond.jjmowlab.com/refund'].join('\n')

  return (
    <section ref={reviewRef} tabIndex={-1} className="payment-review" aria-label="核對付款明細">
      <div className="payment-review-grid">
        <div className="payment-receipt-card">
          <div className="payment-receipt-header">
            <h3>{name}的{offer.label}</h3>
            <p className="payment-method-pill">{method}</p>
          </div>
          <ol className="payment-schedule-list">
            {dates.map((day, i) => (
              <li key={day}>
                <span className="payment-schedule-label">
                  <span className={i === 0 ? 'payment-period-badge is-today' : 'payment-period-badge'}>
                    {i === 0 && !scheduled ? '今天付款' : '第 ' + (i + 1) + ' 期'}
                  </span>
                  <span>{day.replaceAll('-', '/')}</span>
                </span>
                <strong className="payment-schedule-amount">{amount}</strong>
              </li>
            ))}
          </ol>
          <p className="payment-total-box">
            <strong>合計 {total}</strong>
            <span>預計 {end.replaceAll('-', '/')} 期滿</span>
          </p>
          <a
            className="payment-download-link"
            href={'data:text/plain;charset=utf-8,' + encodeURIComponent(summary)}
            download="紙屬英文付款明細.txt"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            下載付款明細
          </a>
        </div>

        <div className="payment-confirm-card">
          <div className="payment-terms-list">
            <p className="payment-terms-item">
              <span className="payment-terms-dot" aria-hidden="true" />
              <span>以台灣時間計。{!start && '首筆付款成功後開始服務。'}{monthly && '如當月沒有約定日期，於該月最後一天扣款。'}每服務月最多 4 份教材。</span>
            </p>
            <p className="payment-terms-item">
              <span className="payment-terms-dot" aria-hidden="true" />
              <span>{nextPacket}</span>
            </p>
            <p className="payment-terms-item">
              <span className="payment-terms-dot" aria-hidden="true" />
              <span>{ending}</span>
            </p>
          </div>

          <label className={`payment-consent-box${agreed ? ' is-checked' : ''}`}>
            <input type="checkbox" disabled={busy} checked={agreed} onChange={e => setAgreed(e.target.checked)} />
            <span>我已核對孩子、扣款日期及合計金額，並同意付款與退款條件。</span>
          </label>

          <div className="payment-actions-stack">
            <button type="button" className="button payment-confirm-button" disabled={busy || !agreed} onClick={onConfirm}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="4.5" y="10.5" width="15" height="9.5" rx="2" />
                <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" />
              </svg>
              {busy ? '正在準備安全付款…' : scheduled ? '前往藍新預約扣款' : '確認並前往藍新支付 ' + amount}
            </button>
            <button type="button" className="button button-secondary payment-back-button" disabled={busy} onClick={onBack}>
              返回選擇方案
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

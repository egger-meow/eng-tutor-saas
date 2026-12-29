import { handleInternalLink } from '../../app/use-route'
import { productConfig } from '../../content/site'
import {
  monthlySchedule,
  annualDailyEquivalentTwd,
  annualMonthlyEquivalentTwd,
  annualReferenceTotalTwd,
  annualSavingsPercent,
  annualSavingsTwd,
  formatPrice,
} from '../../lib/billing-plans'
import { getEnrollmentCta, useEnrollmentState, type EnrollmentState } from '../../lib/enrollment'
import { CapacityStatus } from './CapacityStatus'
import { trackFreeTrialClick } from '../../lib/analytics'

export function PricingSection({ enrollment: propEnrollment, enrollmentError }: { enrollment?: EnrollmentState | null; enrollmentError?: boolean } = {}) {
  const { state: hookEnrollment } = useEnrollmentState(propEnrollment)
  const enrollment = propEnrollment !== undefined ? propEnrollment : hookEnrollment
  const cta = getEnrollmentCta(enrollment, enrollmentError)
  const capacityOpen = Boolean(enrollment && enrollment.status === 'open' && enrollment.remaining > 0)

  return <section className="public-section pricing-section" id="pricing" aria-labelledby="pricing-title">
    <div className="pricing-heading">
      <div>
        <p className="overline">
          每位孩子獨立計費
        </p>
        <h2 id="pricing-title">第一週免費體驗，之後再選方案</h2>
      </div>
      <p>第一份完整教材免費，免綁卡、不自動扣款。第二份起需有效訂閱，兩種方案都不自動續約。</p>
    </div>

    <div className="pricing-card">
      <div className="pricing-plan-grid">
        <article className="pricing-offer">
          <h3>月繳方案</h3>
          <p className="pricing-reference">每次訂閱 3 個月</p>
          <p className="price">NT${formatPrice(productConfig.standardPrice)}<span>／月</span></p>
          <p className="pricing-cadence">{monthlySchedule}</p>
          <p>信用卡按月扣款，第三期後停止。</p>
          <p>三個月最多 12 份教材</p>
        </article>
        <article className="pricing-offer pricing-offer-annual">
          <h3>年繳方案 <span>約省 {annualSavingsPercent}%</span></h3>
          <p className="pricing-reference">月繳 12 個月合計 <del>NT${formatPrice(annualReferenceTotalTwd)}</del></p>
          <p className="price">NT${formatPrice(productConfig.annualPrice)}<span>／年</span><strong>現省 NT${formatPrice(annualSavingsTwd)}</strong></p>
          <p className="pricing-cadence">一次付清，平均每月 NT${annualMonthlyEquivalentTwd}，<span>平均每天 NT${annualDailyEquivalentTwd}</span></p>
          <p>信用卡或 Apple Pay，依裝置與藍新付款頁為準。</p>
          <p>全年最多 48 份教材</p>
        </article>
      </div>
      <ul className="pricing-includes">
        <li>線上閱讀、作答與裝置朗讀</li>
        <li>空白學生 PDF，交卷後開放家長解答</li>
        <li>主課錯題分析與後續個人化練習</li>
        <li>交卷後申請下一份，每服務月最多 4 份</li>
      </ul>
      <p className="pricing-line-support"><strong>LINE 學習助理</strong>　各自綁定並加好友後，孩子收教材和符合條件的複習提醒，家長查進度、收交卷摘要。</p>
      <p className="pricing-request-note">教材不會每週自動寄出。第一份已線上交卷時，可在首次結帳時一併申請第二份，付款成功後送出。之後請在學習總覽申請。</p>
      <a className="button pricing-cta" href={cta.href === '#onboarding' ? '/#onboarding' : cta.href} onClick={event => { trackFreeTrialClick('pricing'); handleInternalLink(event) }}>{cta.label}</a>
      {capacityOpen && (
        <p className="pricing-delivery-note">
          目前開放申請。第一份準備好後，就能線上作答或下載列印。
        </p>
      )}
    </div>
    {enrollmentError ? <p role="status">目前無法確認名額，請稍後再試。</p> : <CapacityStatus enrollment={enrollment} />}
  </section>
}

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
import { SpotlightCard } from '../motion/SpotlightCard'
import { BorderBeam } from '../motion/BorderBeam'

export function PricingSection({ enrollment: propEnrollment, enrollmentError }: { enrollment?: EnrollmentState | null; enrollmentError?: boolean } = {}) {
  const { state: hookEnrollment } = useEnrollmentState(propEnrollment)
  const enrollment = propEnrollment !== undefined ? propEnrollment : hookEnrollment
  const cta = getEnrollmentCta(enrollment, enrollmentError)
  const capacityOpen = Boolean(enrollment && enrollment.status === 'open' && enrollment.remaining > 0)

  return <section className="public-section pricing-section" id="pricing" aria-labelledby="pricing-title">
    <div className="pricing-heading">
      <div>
        <p className="overline">
          清楚知道每週得到什麼
        </p>
        <h2 id="pricing-title">
          讓孩子擁有自己的英文教材
        </h2>
      </div>
      <p>
        第一份完整教材免費，免綁卡、不自動扣款。第二份起需有效訂閱，每服務月最多 4 份。
      </p>
    </div>

    <article className="pricing-card">
      <div className="pricing-plan-grid">
        <div className="pricing-offer">
          <p className="price">
            <span className="price-label">月繳方案・每位孩子</span>
            NT${formatPrice(productConfig.standardPrice)}
          </p>
          <p className="pricing-cadence">
            {monthlySchedule}。信用卡按月扣款，期滿停止。
          </p>
        </div>
        <SpotlightCard className="pricing-offer pricing-offer-annual">
          <BorderBeam />
          <p className="status-label">⭐ 年繳方案・約省 {annualSavingsPercent}%</p>
          <p className="price">
            <span>年繳方案・每位孩子</span>
            NT${formatPrice(productConfig.annualPrice)}
          </p>
          <p className="pricing-cadence">
            {`平均每月 NT$${annualMonthlyEquivalentTwd}・月繳 12 個月合計 `}
            <del>NT${formatPrice(annualReferenceTotalTwd)}</del>
            {` 省下 NT$${formatPrice(annualSavingsTwd)}・全年最多 48 份`}
            <br />可使用信用卡或 Apple Pay，依裝置與藍新付款頁為準。
          </p>
        </SpotlightCard>
      </div>
      <p className="pricing-tagline">
        <strong>年繳一次付清，平均每天 NT${annualDailyEquivalentTwd}。兩種方案都不自動續約。</strong>
      </p>
      <ul className="pricing-includes">
        <li>線上閱讀、作答與裝置朗讀</li>
        <li>空白學生 PDF；提交後查看解答</li>
        <li>依孩子程度、已提交表現與選填回饋調整</li>
        <li>家長可管理多位孩子</li>
      </ul>
      <a className="button pricing-cta" href={cta.href === '#onboarding' ? '/#onboarding' : cta.href} onClick={event => { trackFreeTrialClick('pricing'); handleInternalLink(event) }}>{cta.label}</a>
      {capacityOpen && (
        <p className="pricing-delivery-note">
          完成孩子資料後，第一份專屬教材會自動排入製作。完成後直接開放下載。
        </p>
      )}
    </article>
    {enrollmentError ? <p role="status">目前無法確認名額，請稍後再試。</p> : <CapacityStatus enrollment={enrollment} />}
    <p className="capacity-explainer">
      服務計數以孩子為單位，非家長帳戶。兩種方案皆享完整個人化教材與學習記憶功能。
    </p>
  </section>
}

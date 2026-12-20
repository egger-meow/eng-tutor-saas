import { handleInternalLink } from '../../app/use-route'
import { productConfig } from '../../content/site'
import { annualMonthlyEquivalentTwd, annualSavingsTwd, formatPrice } from '../../lib/billing-plans'
import { getEnrollmentCta, useEnrollmentState, type EnrollmentState } from '../../lib/enrollment'
import { CapacityStatus } from './CapacityStatus'
import { trackFreeTrialClick } from '../../lib/analytics'

export function PricingSection({ enrollment: propEnrollment, enrollmentError }: { enrollment?: EnrollmentState | null; enrollmentError?: boolean } = {}) {
  const { state: hookEnrollment } = useEnrollmentState(propEnrollment)
  const enrollment = propEnrollment !== undefined ? propEnrollment : hookEnrollment
  const cta = getEnrollmentCta(enrollment, enrollmentError)
  const foundingRemaining = enrollment ? Math.max(enrollment.foundingLimit - enrollment.foundingCount, 0) : null
  const capacityOpen = Boolean(enrollment && enrollment.status === 'open' && enrollment.remaining > 0)

  return <section className="public-section pricing-section" id="pricing" aria-labelledby="pricing-title">
    <div className="pricing-heading">
      <div>
        <p className="overline">
          清楚知道每週得到什麼
        </p>
        <h2 id="pricing-title">
          月繳或年繳，都以孩子為單位
        </h2>
      </div>
      <p>
        第一週免費體驗，免綁卡、不自動扣款；每位孩子限首份教材，第二份起需有效訂閱。訂閱後每服務月最多 4 份，提交後主動申請。
      </p>
    </div>

    <article className="pricing-card">
      <div className="pricing-plan-grid">
        <div className="pricing-offer">
          <p className="price">
            <span className="price-label">月繳・每位孩子</span>
            NT${formatPrice(productConfig.standardPrice)}
          </p>
          <p className="pricing-cadence">
            每月續訂
          </p>
        </div>
        <div className="pricing-offer pricing-offer-annual">
          <p className="price">
            <span>年繳・每位孩子</span>
            NT${formatPrice(productConfig.annualPrice)}
          </p>
          <p className="pricing-cadence">
            {`每年續訂・平均每月約 NT$${formatPrice(annualMonthlyEquivalentTwd)}・一年省 NT$${formatPrice(annualSavingsTwd)}`}
          </p>
        </div>
      </div>
      <ul className="pricing-includes"><li>線上閱讀、作答與裝置朗讀</li><li>空白學生 PDF；提交後查看解答</li><li>依孩子程度、已提交表現與選填回饋調整</li><li>家長可管理多位孩子</li></ul>
      {foundingRemaining !== null && foundingRemaining > 0 && (
        <div className="founding-offer">
          <p className="status-label">創始 30・{capacityOpen ? '月繳限定' : '仍有名額'}</p>
          <div className="founding-copy">
            <strong>創始 30 名限定・月繳 NT${formatPrice(productConfig.foundingPrice)}</strong>
            <span>
              {capacityOpen
                  ? '前 30 位啟用月繳的孩子，持續訂閱期間固定享有優惠。訂閱中斷後恢復標準價，免費體驗不佔席。'
                  : '候補不保留創始優惠。加入後以當時可用的月繳名額為準。'}
            </span>
          </div>
          <p className="founding-remaining">剩餘 {foundingRemaining} 席</p>
        </div>
      )}
      <a className="button pricing-cta" href={cta.href === '#onboarding' ? '/#onboarding' : cta.href} onClick={event => { trackFreeTrialClick('pricing'); handleInternalLink(event) }}>{cta.label}</a>
      {capacityOpen && (
        <p className="pricing-delivery-note">
          完成孩子資料後，第一份專屬教材會自動排入製作。完成後直接開放下載。
        </p>
      )}
    </article>
    {enrollmentError ? <p role="status">目前無法確認名額，請稍後再試。</p> : <CapacityStatus enrollment={enrollment} />}
    <p className="capacity-explainer">
      服務計數以孩子為單位，非家長帳戶。額滿後新加入者會先進入候補；已完成與正在準備中的教材不受影響，後續每週服務依訂閱方案繼續。
    </p>
  </section>
}

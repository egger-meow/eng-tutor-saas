import { productConfig } from '../../content/site'
import { annualMonthlyEquivalentTwd, annualSavingsTwd, formatPrice } from '../../lib/billing-plans'
import { getEnrollmentCta, useEnrollmentState, type EnrollmentState } from '../../lib/enrollment'
import { CapacityStatus } from './CapacityStatus'
import { trackFreeTrialClick } from '../../lib/analytics'

export function PricingSection({ enrollment: propEnrollment }: { enrollment?: EnrollmentState | null } = {}) {
  const { state: hookEnrollment } = useEnrollmentState(propEnrollment)
  const enrollment = propEnrollment !== undefined ? propEnrollment : hookEnrollment
  const cta = getEnrollmentCta(enrollment)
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

    <aside className="pricing-anchor-banner" aria-label="價值說明">
      <span className="pricing-anchor-kicker">
        持續追蹤・專屬客製・學習累積
      </span>
      <div>
        <strong>
          每月{productConfig.standardPrice}元，約一個便當的預算，讓每一次學習都成為下一份專屬教材的起點。
        </strong>
        <p>
          持續追蹤單字、文法、閱讀與錯題，累積孩子的學習記憶；每份教材都依程度、進度、興趣與作答回饋客製調整。
        </p>
      </div>
      <div className="pricing-value-proposition" aria-label="包含的持續價值">
        <span>追蹤學習表現</span>
        <span>每份專屬客製</span>
        <span>學習記憶持續累積</span>
      </div>
    </aside>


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
          <p className="status-label">創始 30・{capacityOpen ? '月繳限定' : '名額保留中'}</p>
          <div className="founding-copy">
            <strong>前 30 位持續訂閱期間固定 NT${formatPrice(productConfig.foundingPrice)}／月</strong>
            <span>
              {capacityOpen
                  ? '第一週免費。標準月費 NT$' + formatPrice(productConfig.standardPrice) + '；創始 30 每月省 NT$50。只要訂閱不中斷，創始價格持續保留；取消後若重新加入，依當時標準方案價格計費。'
                  : '創始 NT$99/月優惠目前仍有名額。新學員目前先登記候補，名額開放後即可選擇訂閱鎖定優惠價格。'}
            </span>
          </div>
          <p className="founding-remaining">🎟️ 創始 30 優惠目前仍有名額（剩餘 {foundingRemaining} 席）</p>
        </div>
      )}
      <a className="button pricing-cta" href={cta.href} onClick={() => trackFreeTrialClick('pricing')}>{cta.label}</a>
      {capacityOpen && (
        <p className="pricing-delivery-note">
          完成孩子資料後會立即開始製作第一份專屬教材；完成後直接開放下載。
        </p>
      )}
    </article>
    <CapacityStatus enrollment={enrollment} />
    <p className="capacity-explainer">
      服務計數以孩子為單位，非家長帳戶。額滿後新加入者會先進入候補；已完成與正在準備中的教材不受影響，後續每週服務依訂閱方案繼續。
    </p>
  </section>
}

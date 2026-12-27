import { useEffect, useRef, useState } from 'react'
import { PaymentReview } from './PaymentReview'
import type { Child } from '../../lib/children'
import { gradeStageLabel } from '../../lib/grade-stage'
import type { SubscriptionView } from '../../lib/subscriptions'
import type { OwnedWaitlistEntry } from '../../lib/waitlist'
import {
  monthlySchedule, taipeiDate, serviceDeadline,
  annualMonthlyEquivalentTwd,
  annualReferenceTotalTwd,
  annualSavingsPercent,
  annualSavingsTwd,
  billingPlans,
  formatPrice,
  planForSubscription,
  type BillingPlan,
} from '../../lib/billing-plans'

const labels = {
  trialing: ['首份教材免費體驗', '目前正在免費體驗第一份專屬教材；第二份起需有效訂閱，可於下方選擇月繳或年繳方案。'],
  active: ['訂閱中', '每服務月最多可申請 4 份專屬教材，依孩子目前的學習狀態持續準備。'],
  past_due: ['付款需要處理', '請確認付款方式，避免後續教材服務中斷。'],
  paused: ['訂閱暫停', '訂閱目前暫停中，處理完成後服務會恢復。'],
  canceled: ['訂閱已到期', '已完成的教材仍會完整保留在孩子的歷史紀錄。'],
} as const

function formatDate(value: string | null) {
  return value ? new Intl.DateTimeFormat('zh-TW', { dateStyle: 'medium', timeZone: 'Asia/Taipei' }).format(new Date(value)) : null
}

type Props = {
  child: Child
  subscription?: SubscriptionView
  waitlist?: OwnedWaitlistEntry | null
  busy?: boolean
  highlighted?: boolean
  activationPending?: boolean
  freePilotActive?: boolean
  termsRequired?: boolean
  onRequireTerms?: () => void
  onSubscribe?: (childId: string, plan: BillingPlan, date: string, renewal?: import('../../lib/subscriptions').Renewal) => void
  onCancel: (childId: string) => void
}

export function ChildSubscription({
  child,
  subscription,
  waitlist,
  busy,
  highlighted,
  activationPending,
  termsRequired,
  onRequireTerms,
  onSubscribe,
  onCancel,
}: Props) {
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const end = subscription?.currentPeriodEnd
  const upcoming = subscription?.upcoming
  const renewal = !upcoming && subscription?.provider === 'newebpay' && subscription.status === 'active'
    && subscription.orderId && subscription.cancelAtPeriodEnd && end && Date.parse(end) > Date.now()
    && taipeiDate(new Date(end)) <= taipeiDate(new Date(Date.now() + 14 * 86400000))
    ? { previous: subscription.orderId, start: end } : undefined
  const [reviewDate, setReviewDate] = useState('')
  const defaultPlan = renewal && subscription?.billingInterval === 'month' ? 'monthly' : 'annual'
  const [selectedPlan, setSelectedPlan] = useState<BillingPlan>(defaultPlan)

  useEffect(() => {
    setConfirmingCancel(false)
  }, [subscription?.cancelAtPeriodEnd, subscription?.status, upcoming?.order_id, subscription?.orderId])

  useEffect(() => {
    setReviewDate('')
    setSelectedPlan(defaultPlan)
  }, [child.id, defaultPlan, subscription?.orderId])

  const selectorRef = useRef<HTMLFieldSetElement>(null)
  const returningToPlans = useRef(false)
  useEffect(() => {
    if (!returningToPlans.current || reviewDate) return
    returningToPlans.current = false
    selectorRef.current?.querySelector<HTMLInputElement>('input:checked')?.focus({ preventScroll: true })
    selectorRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [reviewDate])

  const cardClass = highlighted ? 'subscription-card is-highlighted' : 'subscription-card'

  function renderPlanSelector() {
    const needsTermsFirst = !onSubscribe && Boolean(termsRequired && onRequireTerms)
    const inReview = Boolean(reviewDate && onSubscribe)

    return (
      <div className="subscription-action">
        {!renewal && <ol className="billing-steps" aria-label="訂閱步驟">
          <li className={`billing-step ${inReview ? 'is-done' : 'is-active'}`}>
            <span className="billing-step-num">{inReview ? '✓' : '1'}</span>
            <span>選擇方案</span>
          </li>
          <li className={`billing-step ${inReview ? 'is-active' : ''}`}>
            <span className="billing-step-num">2</span>
            <span>核對付款明細</span>
          </li>
          <li className="billing-step">
            <span className="billing-step-num">3</span>
            <span>藍新安全付款</span>
          </li>
        </ol>}

        {inReview && onSubscribe ? (
          <PaymentReview key={renewal?.start ?? child.id} start={renewal?.start} name={child.display_name} date={reviewDate} plan={selectedPlan} busy={busy}
            onBack={() => {
              returningToPlans.current = true
              setReviewDate('')
            }} onConfirm={() => onSubscribe(child.id, selectedPlan, reviewDate, renewal)} />
        ) : (
          <>
            <fieldset ref={selectorRef} className="billing-plan-selector" disabled={busy}>
              <legend>{renewal ? '下一期方案' : '選擇付款週期'}</legend>
              <label className={selectedPlan === 'monthly' ? 'is-selected' : ''}>
                <input
                  type="radio"
                  name={`billing-plan-${child.id}`}
                  value="monthly"
                  checked={selectedPlan === 'monthly'}
                  onChange={() => setSelectedPlan('monthly')}
                />
                <span>
                  <strong className="plan-price-line">
                    月繳 NT${formatPrice(billingPlans.monthly.priceTwd)}
                  </strong>
                  <small>{monthlySchedule}。</small>
                  <small>信用卡定期定額，期滿停止扣款。</small>
                </span>
              </label>
              <label className={selectedPlan === 'annual' ? 'is-selected' : ''}>
                <input
                  type="radio"
                  name={`billing-plan-${child.id}`}
                  value="annual"
                  checked={selectedPlan === 'annual'}
                  onChange={() => setSelectedPlan('annual')}
                />
                <span>
                  <strong className="plan-price-line">
                    年繳 NT${formatPrice(billingPlans.annual.priceTwd)}
                    <span className="badge badge-savings">約省 {annualSavingsPercent}%</span>
                  </strong>
                  <small>
                    一次付清，平均每月 NT${annualMonthlyEquivalentTwd}。全年最多 48 份。
                  </small>
                  <small>月繳 12 個月合計 <del>NT${formatPrice(annualReferenceTotalTwd)}</del>，<strong className="annual-saving">現省 NT${formatPrice(annualSavingsTwd)}</strong></small>
                  <small>
                    支援信用卡與 Apple Pay，依裝置及藍新付款頁為準。
                  </small>
                </span>
              </label>
            </fieldset>

            <button
              className={`button billing-review-cta${needsTermsFirst ? ' is-terms-cta' : ''}`}
              type="button"
              disabled={busy || (!onSubscribe && !needsTermsFirst)}
              onClick={() => {
                if (needsTermsFirst) {
                  onRequireTerms?.()
                  return
                }
                setReviewDate(taipeiDate())
              }}
            >
              {needsTermsFirst
                ? '↑ 請先確認上方服務條款'
                : !onSubscribe
                  ? '請先確認上方服務條款'
                  : busy
                    ? '正在準備安全付款…'
                    : renewal ? (selectedPlan === 'monthly' ? '繼續訂閱三個月・核對明細' : '續購一年・核對明細')
                    : `核對${selectedPlan === 'annual' ? '年繳' : '月繳'}付款明細`}
            </button>
            {!renewal && <div className="billing-value-box">
              <p className="billing-value-title">訂閱包含</p>
              <ul className="billing-value-list">
                <li>對齊段考與會考方向，每服務月最多 4 份專屬教材</li>
                <li>線上閱讀作答與可列印學生 PDF 雙版本</li>
                <li>內建裝置朗讀與點字查義</li>
                <li>交卷後可看解析，家長另有完整解答本</li>
              </ul>
              <section className="billing-line-support" aria-label="LINE 學習助理">
                <h3>LINE 學習助理</h3>
                <p>家長與孩子可各自綁定 LINE 並加入官方帳號好友。</p>
                <ul className="billing-value-list">
                  <li><strong>家長掌握進度</strong>　草稿存好後可查進度，交卷會收到作答摘要，點進去看解析與學習建議。</li>
                  <li><strong>孩子按步複習</strong>　新教材開放時收到書桌連結，符合條件時也會收到隔天複習提醒。</li>
                </ul>
              </section>
            </div>}
          </>
        )}
        <p className="billing-legal-note">
          兩種方案到期皆不自動續約。可隨時申請提前終止。請詳閱《
          <a href="/terms" target="_blank" rel="noreferrer">服務條款</a>
          》、《
          <a href="/refund" target="_blank" rel="noreferrer">退款政策</a>
          》與《
          <a href="/privacy" target="_blank" rel="noreferrer">隱私權政策</a>
          》。
        </p>
      </div>
    )
  }

  if (activationPending) {
    return (
      <article className={cardClass} id={`billing-child-${child.id}`}>
        <div className="subscription-card-body">
          <div>
            <p className="overline">{gradeStageLabel(child)}</p>
            <h2>{child.display_name}</h2>
          </div>
          <p><span className="status-label status-success">付款狀態確認中</span></p>
          <p>正在查詢付款結果，完成後這個頁面會自動更新。</p>
        </div>
      </article>
    )
  }

  const hasLivePaidSubscription = Boolean(subscription && ['active', 'past_due', 'paused'].includes(subscription.status))

  if (waitlist?.status === 'waiting' && !hasLivePaidSubscription) {
    return (
      <article className={cardClass} id={`billing-child-${child.id}`}>
        <div className="subscription-card-body">
          <div>
            <p className="overline">{gradeStageLabel(child)}</p>
            <h2>{child.display_name}</h2>
          </div>
          <p>
            <span className="status-label status-waitlist" style={{ background: '#78350f', color: '#fde68a' }}>
              等候名單中
            </span>
          </p>
          <p>目前學習名額等候中。我們會在名額開放時以 Email 通知您，屆時再啟用訂閱，目前不會產生任何費用。</p>
        </div>
      </article>
    )
  }

  if (waitlist?.status === 'released' && !hasLivePaidSubscription) {
    return (
      <article className={cardClass} id={`billing-child-${child.id}`}>
        <div className="subscription-card-body">
          <div>
            <p className="overline">{gradeStageLabel(child)}</p>
            <h2>{child.display_name}</h2>
          </div>
          <p>
            <span className="status-label status-released" style={{ background: '#064e3b', color: '#a7f3d0' }}>
              名額已開放
            </span>
          </p>
          <p>🎉 學習名額已為孩子開放！請選擇訂閱方案以繼續申請教材。</p>
        </div>
        {renderPlanSelector()}
      </article>
    )
  }

  if (!subscription) {
    return (
      <article className={cardClass} id={`billing-child-${child.id}`}>
        <div className="subscription-card-body">
          <h2>{child.display_name}</h2>
          <p>
            尚未建立訂閱。完成首份體驗後，我們會再引導你確認方案。
          </p>
        </div>
      </article>
    )
  }

  const periodEnd = subscription.status === 'trialing' ? null : serviceDeadline(subscription.currentPeriodEnd)
  const autoRenew = subscription.provider !== 'newebpay' && subscription.autoRenew !== false
  const isCanceledAutoRenew = Boolean(autoRenew && subscription.cancelAtPeriodEnd && ['active', 'past_due', 'paused'].includes(subscription.status))
  const isFirstPacketTrial = Boolean(subscription.status === 'trialing' && !subscription.currentPeriodEnd)

  const fixedMonthly = subscription.provider === 'newebpay' && subscription.billingInterval === 'month' && subscription.status === 'active'
  const expired = subscription.provider === 'newebpay' && subscription.status === 'active'
    && Boolean(subscription.currentPeriodEnd && Date.parse(subscription.currentPeriodEnd) <= Date.now())
  const [title, description] = expired
    ? ['本期已結束', '目前沒有有效的已付款期間。若已扣款，請勿重複購買，請聯繫客服確認。']
    : fixedMonthly && subscription.cancelAtPeriodEnd
    ? ['無後續扣款', '已付費期間內仍可使用。到期前 14 天起可重新選購。']
    : isCanceledAutoRenew
    ? ['已取消自動續訂', `目前方案仍可使用至 ${periodEnd ?? '本期結束'}。到期後可以重新選擇月繳或年繳方案。`]
    : isFirstPacketTrial
        ? ['首份教材免費體驗', '目前正在免費體驗第一份專屬教材；第二份起需有效訂閱，可於下方選擇月繳或年繳方案。']
        : fixedMonthly
            ? ['定期定額', '每月扣款，最多 3 期。可隨時停止後續扣款，期滿不自動續約。']
        : !autoRenew && subscription.status === 'active'
            ? ['已購期方案', `目前為一次付清方案，不自動續訂，可使用至 ${periodEnd ?? '本期結束'}。`]
            : labels[subscription.status]

  const canSubscribe = subscription.status === 'trialing' || subscription.status === 'canceled'
  const currentPlan = planForSubscription(subscription.planCode, subscription.billingInterval)

  return (
    <article className={cardClass} id={`billing-child-${child.id}`}>
      <div className="subscription-card-body">
        <div className="subscription-card-header">
          <div className="subscription-card-identity">
            <p className="overline">{gradeStageLabel(child)}</p>
            <h2>{child.display_name}</h2>
          </div>
          <span
            className={`status-label status-${isFirstPacketTrial ? 'first-packet' : isCanceledAutoRenew ? 'paused' : subscription.status}`}
            style={
              isFirstPacketTrial
                ? { background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' }
                : undefined
            }
          >
            {renewal ? currentPlan.label : upcoming ? ({ scheduled: '已預約續購', pending: '續購確認中', paid: '已提前續購', review: '請確認續購' })[upcoming.stage] : title}
          </span>
        </div>
        {!renewal && <p className="subscription-card-desc">{upcoming ? '學習紀錄與已完成的教材都會保留。' : description}</p>}
        {upcoming && (
          <div className="renewal-summary">
            <div><span>原方案・{billingPlans[upcoming.prior_plan].label}</span><strong>{serviceDeadline(upcoming.starts_at)} 到期</strong></div>
            <div><span>下一期・{billingPlans[upcoming.plan].label}</span>
              <strong>{upcoming.stage === 'paid' ? '已付款，期滿接續' : upcoming.stage === 'scheduled'
                ? formatDate(upcoming.starts_at) + ' 首扣 NT$299' : '請勿重複付款'}</strong>
              <p>{upcoming.stage === 'paid' ? '已付費至 ' + periodEnd : upcoming.stage === 'scheduled' && Date.parse(upcoming.starts_at) > Date.now()
                ? '扣款成功後接續，現在仍使用原方案額度。'
                : '若已完成藍新操作，請稍後重新整理。仍未確認請聯絡客服。'}</p>
            </div>
          </div>
        )}
        {!upcoming && !renewal && (subscription.priceTwd !== null || periodEnd) && (
          <div className="subscription-meta-grid">
            {subscription.priceTwd !== null && (
              <div className="subscription-meta-item">
                <strong>目前方案：</strong>
                <span>{currentPlan.label}・{currentPlan.cadenceLabel} NT${formatPrice(subscription.priceTwd)}</span>
              </div>
            )}
            {periodEnd && (
              <div className="subscription-meta-item">
                <strong>{isCanceledAutoRenew || !autoRenew ? '使用至' : '本期至'}：</strong>
                <span>{periodEnd}</span>
              </div>
            )}
          </div>
        )}
        {isCanceledAutoRenew && (
          <p className="notice">
            已取消自動續訂。目前方案仍可使用至 {periodEnd ?? '本期結束'}。到期後可以重新選擇月繳或年繳方案。
          </p>
        )}
      </div>

      {(upcoming ? upcoming.can_stop : fixedMonthly && subscription.orderId && !subscription.cancelAtPeriodEnd) && (
        <div className="subscription-action">
          <button type="button" className="button-link text-link" disabled={busy}
            onClick={() => setConfirmingCancel(!confirmingCancel)}>
            {confirmingCancel ? '保留定期定額' : upcoming?.stage === 'scheduled' ? '取消預約扣款' : '停止後續扣款'}
          </button>
          {confirmingCancel && (
            <div className="cancel-confirmation">
              <p>{upcoming?.stage === 'scheduled' ? '藍新確認取消後，這筆預約不再扣款。原方案' : '藍新確認停止後，這筆委託不再扣款。已付款的服務'}
                {expired ? '已到期。' : <>可使用至 <strong>{periodEnd ?? '本期結束'}</strong>，屆時服務結束。</>}</p>
              <p>歷史教材會保留。停止後無法恢復這筆委託，已扣款項不會自動退回。若需立即終止或退款，請聯絡客服。</p>
              <button className="button secondary" type="button" disabled={busy}
                onClick={() => onCancel(child.id)}>{busy ? '確認中…' : '確認停止後續扣款'}</button>
            </div>
          )}
        </div>
      )}

      {renewal && <div className="renewal-summary">
        <div><span>提前續購</span><strong>{periodEnd} 到期</strong></div>
        <div><strong>{selectedPlan === 'monthly' && taipeiDate(new Date(renewal.start)) > taipeiDate()
          ? '今天預約，到期日才扣款' : '今天付款，期滿接續'}</strong>
          <p>剩餘天數、當月額度和學習紀錄都會保留。</p></div>
      </div>}
      {!upcoming && (canSubscribe || renewal) && renderPlanSelector()}
    </article>
  )
}

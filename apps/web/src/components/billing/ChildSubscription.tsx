import { useEffect, useState } from 'react'
import { PaymentReview } from './PaymentReview'
import type { Child } from '../../lib/children'
import { gradeStageLabel } from '../../lib/grade-stage'
import type { SubscriptionView } from '../../lib/subscriptions'
import type { OwnedWaitlistEntry } from '../../lib/waitlist'
import {
  monthlySchedule, taipeiDate,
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
  onSubscribe?: (childId: string, plan: BillingPlan, date: string) => void
  onCancel: (childId: string, reason: string) => void
  onResume: (childId: string) => void
}

export function ChildSubscription({
  child,
  subscription,
  waitlist,
  busy,
  highlighted,
  activationPending,
  onSubscribe,
  onCancel,
  onResume,
}: Props) {
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [reason, setReason] = useState('')
  const [reviewDate, setReviewDate] = useState('')
  const [selectedPlan, setSelectedPlan] = useState<BillingPlan>('annual')

  useEffect(() => {
    setConfirmingCancel(false)
    setReason('')
  }, [subscription?.cancelAtPeriodEnd, subscription?.status])

  useEffect(() => {
    setReviewDate('')
    setSelectedPlan('annual')
  }, [child.id])

  const cardClass = highlighted ? 'subscription-card is-highlighted' : 'subscription-card'

  function renderPlanSelector() {
    return (
      <div className="subscription-action">
        {reviewDate && onSubscribe ? (
          <PaymentReview name={child.display_name} date={reviewDate} plan={selectedPlan} busy={busy}
            onBack={() => setReviewDate('')} onConfirm={() => onSubscribe(child.id, selectedPlan, reviewDate)} />
        ) : (
          <>
            <fieldset className="billing-plan-selector" disabled={busy}>
              <legend>選擇付款週期</legend>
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
                    ⭐ 年繳 NT${formatPrice(billingPlans.annual.priceTwd)}
                    <span className="badge badge-savings">約省 {annualSavingsPercent}%</span>
                  </strong>
                  <small>
                    平均每月 NT${annualMonthlyEquivalentTwd}（月繳 12 個月合計 <del>NT${formatPrice(annualReferenceTotalTwd)}</del> 現省 NT${formatPrice(annualSavingsTwd)}），全年最多 48 份。一次付清，支援信用卡與 Apple Pay。
                  </small>
                </span>
              </label>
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
                  <small>{monthlySchedule}。信用卡定期定額，期滿停止扣款。</small>
                </span>
              </label>
            </fieldset>

            <div className="billing-value-box">
              <p className="billing-value-title">訂閱包含</p>
              <ul className="billing-value-list">
                <li>對齊段考與會考方向，每服務月最多 4 份專屬教材</li>
                <li>線上閱讀作答與可列印學生 PDF 雙版本</li>
                <li>內建裝置朗讀與點字查義</li>
                <li>交卷後可看解析，家長另有完整解答本</li>
              </ul>
            </div>
            <button
              className="button"
              type="button"
              disabled={busy || !onSubscribe}
              onClick={() => setReviewDate(taipeiDate())}
            >
              {!onSubscribe ? '請先確認上方服務條款' : busy
                ? '正在準備安全付款…'
                : `核對${selectedPlan === 'annual' ? '年繳' : '月繳'}付款明細`}
            </button>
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

  const periodEnd = subscription.status === 'trialing' ? null : formatDate(subscription.currentPeriodEnd)
  const autoRenew = subscription.provider !== 'newebpay' && subscription.autoRenew !== false
  const isCanceledAutoRenew = Boolean(autoRenew && subscription.cancelAtPeriodEnd && ['active', 'past_due', 'paused'].includes(subscription.status))
  const isFirstPacketTrial = Boolean(subscription.status === 'trialing' && !subscription.currentPeriodEnd)

  const fixedMonthly = subscription.provider === 'newebpay' && subscription.billingInterval === 'month' && subscription.status === 'active'
  const expired = subscription.provider === 'newebpay' && subscription.status === 'active'
    && Boolean(subscription.currentPeriodEnd && Date.parse(subscription.currentPeriodEnd) <= Date.now())
  const [title, description] = expired
    ? ['本期已結束', '目前沒有有效的已付款期間。若已扣款，請勿重複購買，請聯繫客服確認。']
    : fixedMonthly && subscription.cancelAtPeriodEnd
    ? ['無後續扣款', '已付費期間內仍可使用，期滿後可重新選購。']
    : isCanceledAutoRenew
    ? ['已取消自動續訂', `目前方案仍可使用至 ${periodEnd ?? '本期結束'}。到期後可以重新選擇月繳或年繳方案。`]
    : isFirstPacketTrial
        ? ['首份教材免費體驗', '目前正在免費體驗第一份專屬教材；第二份起需有效訂閱，可於下方選擇月繳或年繳方案。']
        : fixedMonthly
            ? ['定期定額', '依約定期數按月付款，期滿不自動續約。']
        : !autoRenew && subscription.status === 'active'
            ? ['已購期方案', `目前為一次付清方案，不自動續訂，可使用至 ${periodEnd ?? '本期結束'}。`]
            : labels[subscription.status]

  const canSubscribe = subscription.status === 'trialing' || subscription.status === 'canceled'
  const canCancel = autoRenew && ['active', 'past_due', 'paused'].includes(subscription.status) && !subscription.cancelAtPeriodEnd
  const canResume = isCanceledAutoRenew
  const currentPlan = planForSubscription(subscription.planCode, subscription.billingInterval)

  return (
    <article className={cardClass} id={`billing-child-${child.id}`}>
      <div className="subscription-card-body">
        <div>
          <p className="overline">{gradeStageLabel(child)}</p>
          <h2>{child.display_name}</h2>
        </div>
        <p>
          <span
            className={`status-label status-${isFirstPacketTrial ? 'first-packet' : isCanceledAutoRenew ? 'paused' : subscription.status}`}
            style={
              isFirstPacketTrial
                ? { background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' }
                : undefined
            }
          >
            {title}
          </span>
        </p>
        <p>{description}</p>
        {subscription.priceTwd !== null && (
          <p>
            <strong>目前方案：</strong>
            {currentPlan.label}・{currentPlan.cadenceLabel} NT${formatPrice(subscription.priceTwd)}
          </p>
        )}
        {periodEnd && (
          <p>
            <strong>{isCanceledAutoRenew || !autoRenew ? '使用至' : '本期至'}：</strong>
            {periodEnd}
          </p>
        )}
        {isCanceledAutoRenew && (
          <p className="notice">
            已取消自動續訂。目前方案仍可使用至 {periodEnd ?? '本期結束'}。到期後可以重新選擇月繳或年繳方案。
          </p>
        )}
      </div>

      {fixedMonthly && subscription.orderId && !subscription.cancelAtPeriodEnd && (
        <div className="subscription-action">
          <button type="button" className="button-link text-link" disabled={busy}
            onClick={() => setConfirmingCancel(!confirmingCancel)}>
            {confirmingCancel ? '保留定期定額' : '停止後續扣款'}
          </button>
          {confirmingCancel && (
            <div className="cancel-confirmation">
              <p>停止後無法恢復這筆委託。已付費期間仍可使用，歷史教材會保留。若需立即終止或退款，請聯絡客服。</p>
              <button className="button secondary" type="button" disabled={busy}
                onClick={() => onCancel(child.id, '')}>{busy ? '確認中…' : '確認停止後續扣款'}</button>
            </div>
          )}
        </div>
      )}

      {canCancel && (
        <div className="subscription-action">
          <button
            className="button-link text-link"
            type="button"
            disabled={busy}
            onClick={() => setConfirmingCancel((current) => !current)}
          >
            {confirmingCancel ? '先不要取消' : '取消續訂'}
          </button>
          <p className="muted">
            如果只是想改付款週期也沒問題。本期結束後，可以重新選擇月繳或年繳方案。
          </p>
          {confirmingCancel && (
            <div className="cancel-confirmation">
              <p><strong>確定要取消續訂嗎？</strong></p>
              <p>
                取消的是「下一期自動續訂」，本期教材與學習權益會完整保留至 {periodEnd ?? '本期結束'}。孩子的學習紀錄與過去每週教材都不會消失。
              </p>
              <p className="cancel-hint">
                如果只是想改付款週期也沒問題。本期結束後，可以隨時重新選擇月繳或年繳方案。
              </p>
              <label htmlFor={`cancel-reason-${child.id}`}>想告訴我們原因嗎？（選填）</label>
              <textarea
                id={`cancel-reason-${child.id}`}
                rows={3}
                maxLength={1000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="例如：想改選年繳、先暫停一陣子、孩子最近比較忙…"
              />
              <button
                className="button secondary"
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirmingCancel(false)
                  setReason('')
                  onCancel(child.id, reason)
                }}
              >
                {busy ? '正在取消續訂…' : '確認取消續訂'}
              </button>
            </div>
          )}
        </div>
      )}

      {canResume && (
        <div className="subscription-action">
          <button
            className="button"
            type="button"
            disabled={busy}
            onClick={() => {
              setConfirmingCancel(false)
              setReason('')
              onResume(child.id)
            }}
          >
            {busy ? '正在恢復續訂…' : '恢復自動續訂'}
          </button>
          <p className="muted">
            點擊代表放棄更換／停止方案，繼續目前方案的自動續訂。若想更換為其他方案，請等本期結束後重新選擇。
          </p>
        </div>
      )}

      {canSubscribe && renderPlanSelector()}
    </article>
  )
}

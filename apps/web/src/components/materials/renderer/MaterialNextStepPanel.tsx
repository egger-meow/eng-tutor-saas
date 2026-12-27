import type { RefObject } from 'react'

export interface MaterialNextStepPanelProps {
  feedbackButtonRef?: RefObject<HTMLButtonElement | null>
  materialId: string
  childId?: string
  hasBlueprint?: boolean
  nextRequested: boolean
  canRequestNext?: boolean
  nextRequestStatus?: 'pending' | 'claimed' | 'completed' | 'failed' | 'canceled' | null
  requestMessage?: string | null
  actionBusy: boolean
  onRequestNext: () => void
  feedbackChoice: 'ask' | 'form' | 'saved' | 'skip' | 'closed'
  onOpenFeedback: () => void
  onSkipFeedback: () => void
}

export function MaterialNextStepPanel({
  materialId,
  childId,
  hasBlueprint,
  feedbackButtonRef,
  nextRequested,
  canRequestNext,
  nextRequestStatus,
  requestMessage,
  actionBusy,
  onRequestNext,
  feedbackChoice,
  onOpenFeedback,
  onSkipFeedback,
}: MaterialNextStepPanelProps) {
  const isAlreadyRequested = nextRequested
  const isLimitReached = requestMessage && requestMessage.includes('已使用')

  return (
    <div className="material-next-step-panel" role="region" aria-label="教材後續動作">
      {!hasBlueprint && <div className="next-step-header">
        <h3 className="next-step-title">下一步</h3>
        <a className="text-link" href="/dashboard">回總覽</a>
      </div>}

      {nextRequestStatus === 'failed' || nextRequestStatus === 'canceled' ? (
        <p className="notice notice-error" role="status">下一份教材未完成，請聯絡我們協助恢復；已提交的作答仍會保留。</p>
      ) : isAlreadyRequested ? (
        <div className="next-step-status status-requested">
          <p className="next-step-message">
            ✓ <strong>已收到下一份教材申請</strong>
            {nextRequestStatus === 'claimed' && ' · 製作中'}
            {nextRequestStatus === 'pending' && ' · 等待製作'}
            {nextRequestStatus === 'completed' && ' · 已製作完成'}
          </p>
          <p className="next-step-detail muted">
            教材開放後會寄信通知，回總覽就能看到。
          </p>
        </div>
      ) : isLimitReached ? (
        <div className="next-step-status status-limit">
          <p className="next-step-message">
            ⚠️ <strong>達到每服務月教材上限</strong>
          </p>
          <p className="next-step-detail muted">{requestMessage}</p>
        </div>
      ) : hasBlueprint ? <a className="text-link" href="/dashboard">回總覽</a> : canRequestNext === false ? (
        <div className="next-step-actions-container">
          <a className="button button-primary" href={childId ? `/billing?childId=${childId}` : '/billing'}>訂閱並繼續下一份教材</a>
          <p className="next-step-hint muted">第一週免費體驗包含首份完整教材；第二份起需有效訂閱。已完成教材與作答會保留。若第一份已線上交卷，首次付款成功後會自動申請第二份。之後可在這裡申請下一份。</p>
        </div>
      ) : (
        <div className="next-step-actions-container">
          <div className="next-step-primary-group">
            <button
              type="button"
              className="button button-primary"
              disabled={actionBusy}
              onClick={onRequestNext}
            >
              {actionBusy ? '申請中…' : '申請下一份教材'}
            </button>
          </div>
        </div>
      )}

      <div className="next-step-secondary-group" aria-label="補充孩子近況">
        {feedbackChoice === 'form' ? (
          <button ref={feedbackButtonRef} type="button" className="button button-quiet button-sm" disabled={actionBusy} aria-expanded={true} aria-controls={`reader-feedback-${materialId}`} onClick={onSkipFeedback}>收起近況補充</button>
        ) : (
          <button ref={feedbackButtonRef} type="button" className="text-link" disabled={actionBusy} aria-expanded={false} aria-controls={`reader-feedback-${materialId}`} onClick={onOpenFeedback}>
            {feedbackChoice === 'saved' ? '✓ 已補充孩子近況 · 修改' : '有其他事情想讓我們知道嗎？＋ 補充孩子近況'}
          </button>
        )}
      </div>

      {requestMessage && !isAlreadyRequested && !isLimitReached && (
        <p className="notice notice-info" role="status">
          {requestMessage}
        </p>
      )}
    </div>
  )
}

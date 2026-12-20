import type { RefObject } from 'react'

export interface MaterialNextStepPanelProps {
  feedbackButtonRef?: RefObject<HTMLButtonElement | null>
  materialId: string
  childId?: string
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

function focusSkipped(note: HTMLParagraphElement | null) {
  note?.focus({ preventScroll: true })
  note?.scrollIntoView({ block: 'center' })
}

export function MaterialNextStepPanel({
  materialId,
  childId,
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
      <div className="next-step-header">
        <h3 className="next-step-title">下一步</h3>
        <a className="text-link" href="/dashboard">回總覽</a>
      </div>
      {feedbackChoice === 'skip' && (
        <p className="next-step-saved-note" role="status" tabIndex={-1} ref={focusSkipped}>
          ✓ 已略過回饋，之後可補填。{!isAlreadyRequested && !isLimitReached && canRequestNext !== false && '下一份尚未申請。'}
        </p>
      )}

      {nextRequestStatus === 'failed' || nextRequestStatus === 'canceled' ? (
        <p className="notice notice-error" role="status">下一份教材未完成，請聯絡我們協助恢復；已提交的作答仍會保留。</p>
      ) : isAlreadyRequested ? (
        <div className="next-step-status status-requested">
          <p className="next-step-message">
            ✓ <strong>已收到下一份教材申請</strong>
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
      ) : canRequestNext === false ? (
        <div className="next-step-actions-container">
          <a className="button button-primary" href={childId ? `/billing?childId=${childId}` : '/billing'}>訂閱並繼續下一份教材</a>
          <p className="next-step-hint muted">第一週免費體驗包含首份完整教材；第二份起需有效訂閱。已完成教材與作答會保留，家長回饋仍可免費填寫。訂閱後請回本頁申請下一份。</p>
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
            {feedbackChoice === 'ask' && <p className="next-step-hint muted">可直接申請，不必填回饋。</p>}
          </div>

        </div>
      )}

      <div className="next-step-secondary-group" aria-label="家長觀察">
        {feedbackChoice === 'form' ? (
          <button ref={feedbackButtonRef} type="button" className="button button-secondary" disabled={actionBusy} aria-expanded={true} aria-controls={`reader-feedback-${materialId}`} onClick={onSkipFeedback}>收起回饋</button>
        ) : (
          <button ref={feedbackButtonRef} type="button" className="button button-secondary" disabled={actionBusy} aria-expanded={false} aria-controls={`reader-feedback-${materialId}`} onClick={onOpenFeedback}>
            {feedbackChoice === 'saved' ? '修改家長回饋' : '家長回饋（選填）'}
          </button>
        )}
        {feedbackChoice === 'ask' && <button type="button" className="button button-quiet" disabled={actionBusy} onClick={onSkipFeedback}>略過回饋</button>}
        {feedbackChoice === 'saved' && <p className="next-step-saved-note" role="status">✓ 家長回饋已儲存。</p>}
        {feedbackChoice === 'form' && <p className="next-step-hint muted">補填不會改動製作中的教材。</p>}
      </div>

      {requestMessage && !isAlreadyRequested && !isLimitReached && (
        <p className="notice notice-info" role="status">
          {requestMessage}
        </p>
      )}
    </div>
  )
}

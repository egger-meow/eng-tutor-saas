import { useState } from 'react'
import type { DraftAnswers, HomeworkSection } from '../../../types/student-material'
import type { HomeworkSubmissionResult } from '../../../lib/student-material-api'
import { countAnsweredQuestions } from '../../../lib/material-session-plan'

export interface HomeworkReviewPanelProps {
  homework?: HomeworkSection
  answers: DraftAnswers
  homeworkSubmission: HomeworkSubmissionResult | null
  revealResults: boolean
  busy: boolean
  draftSaveStatus?: 'idle' | 'saving' | 'saved' | 'error'
  error?: string
  onRetryDraftSave?: () => void
  onSubmitHomework: () => void
}

export function HomeworkReviewPanel({
  homework,
  answers,
  homeworkSubmission,
  revealResults,
  busy,
  draftSaveStatus = 'idle',
  error,
  onRetryDraftSave,
  onSubmitHomework,
}: HomeworkReviewPanelProps) {
  const [confirmingPartial, setConfirmingPartial] = useState(false)
  const questions = homework?.questions ?? []
  if (questions.length === 0) return null

  const answeredCount = countAnsweredQuestions(questions, answers)
  const remainingCount = Math.max(0, questions.length - answeredCount)

  if (homeworkSubmission) {
    const results = homeworkSubmission.results ?? []
    const objectiveResults = results.filter(r => r.status === 'correct' || r.status === 'incorrect')
    const correctCount = objectiveResults.filter(r => r.status === 'correct').length
    const submittedAnsweredCount = countAnsweredQuestions(questions, homeworkSubmission.answers ?? answers)
    const isComplete = submittedAnsweredCount >= questions.length

    return (
      <section className="homework-review-panel is-submitted" aria-label="隔天複習完成狀態">
        <div className="homework-review-header">
          <strong>
            {isComplete
              ? '✓ 隔天複習已完成'
              : `✓ 已送出部分複習（完成 ${submittedAnsweredCount} / ${questions.length} 題，作答已鎖定）`}
          </strong>
          <span className="muted">
            {new Date(homeworkSubmission.submitted_at).toLocaleString('zh-TW')}
          </span>
        </div>
        {revealResults && homeworkSubmission.reveal_results !== false && objectiveResults.length > 0 ? (
          <p style={{ margin: '0.35rem 0 0' }}>
            複習選擇題答對 <strong>{correctCount} / {objectiveResults.length}</strong> 題。可往上查看各題解析。
          </p>
        ) : (
          <p style={{ margin: '0.35rem 0 0' }}>
            已記錄這次的複習作答。
          </p>
        )}
      </section>
    )
  }

  return (
    <section className="homework-review-panel" aria-label="隔天複習交卷">
      <div className="homework-review-header">
        <strong>隔天複習{homework?.estimatedMinutes && homework.estimatedMinutes > 0 ? `（約 ${homework.estimatedMinutes} 分鐘）` : null}</strong>
        <span className="muted">已寫 {answeredCount} / {questions.length} 題（獨立交卷，不影響主課完成）</span>
      </div>
      <p className="muted" style={{ margin: '0.35rem 0 0.5rem' }}>
        複習可以單獨送出。{revealResults ? '送出後就能對照參考答案。' : '送出後會保留你的作答。'}
      </p>
      {draftSaveStatus !== 'idle' && (
        <p className="muted" role="status" style={{ fontSize: '0.85rem', margin: '0 0 0.6rem' }}>
          {draftSaveStatus === 'saving' && '⏳ 正在儲存複習草稿…'}
          {draftSaveStatus === 'saved' && '✓ 複習草稿已自動儲存'}
          {draftSaveStatus === 'error' && (
            <>
              ⚠️ 複習草稿暫時儲存失敗{' '}
              {onRetryDraftSave && (
                <button type="button" className="text-link" onClick={onRetryDraftSave}>
                  重試
                </button>
              )}
            </>
          )}
        </p>
      )}
      {error && <p className="error-text" role="alert">{error}</p>}
      {confirmingPartial && remainingCount > 0 ? (
        <div className="homework-partial-confirm" role="alertdialog" aria-label="確認送出部分複習">
          <p style={{ margin: '0 0 0.6rem', fontWeight: 600 }}>
            還有 {remainingCount} 題還沒寫完，送出後就會鎖定無法補寫。確定要現在送出嗎？
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <button
              type="button"
              className="button button-secondary button-sm"
              disabled={busy}
              onClick={() => setConfirmingPartial(false)}
            >
              回去補完剩下的 {remainingCount} 題
            </button>
            <button
              type="button"
              className="button button-primary button-sm"
              disabled={busy || answeredCount === 0}
              onClick={() => {
                setConfirmingPartial(false)
                onSubmitHomework()
              }}
            >
              {busy ? '送出中…' : `確定只送出已寫的 ${answeredCount} 題`}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="button button-primary button-sm"
          disabled={busy || answeredCount === 0}
          onClick={() => {
            if (remainingCount > 0) {
              setConfirmingPartial(true)
              return
            }
            onSubmitHomework()
          }}
        >
          {busy ? '送出中…' : '送出隔天複習'}
        </button>
      )}
    </section>
  )
}

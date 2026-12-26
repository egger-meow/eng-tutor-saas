import type { DraftAnswers, HomeworkSection } from '../../../types/student-material'
import type { HomeworkSubmissionResult } from '../../../lib/student-material-api'
import { countAnsweredQuestions } from '../../../lib/material-session-plan'

export interface HomeworkReviewPanelProps {
  homework?: HomeworkSection
  answers: DraftAnswers
  homeworkSubmission: HomeworkSubmissionResult | null
  revealResults: boolean
  busy: boolean
  error?: string
  onSubmitHomework: () => void
}

export function HomeworkReviewPanel({
  homework,
  answers,
  homeworkSubmission,
  revealResults,
  busy,
  error,
  onSubmitHomework,
}: HomeworkReviewPanelProps) {
  const questions = homework?.questions ?? []
  if (questions.length === 0) return null

  const answeredCount = countAnsweredQuestions(questions, answers)

  if (homeworkSubmission) {
    const results = homeworkSubmission.results ?? []
    const objectiveResults = results.filter(r => r.status === 'correct' || r.status === 'incorrect')
    const correctCount = objectiveResults.filter(r => r.status === 'correct').length

    return (
      <section className="homework-review-panel is-submitted" aria-label="隔天複習完成狀態">
        <div className="homework-review-header">
          <strong>✓ 隔天複習已完成</strong>
          <span className="muted">
            {new Date(homeworkSubmission.submitted_at).toLocaleString('zh-TW')}
          </span>
        </div>
        {revealResults && homeworkSubmission.reveal_results !== false && objectiveResults.length > 0 ? (
          <p style={{ margin: '0.35rem 0 0' }}>
            複習選擇題答對 <strong>{correctCount} / {objectiveResults.length}</strong> 題；下方可對照解析回顧。
          </p>
        ) : (
          <p style={{ margin: '0.35rem 0 0' }}>
            已記錄這次的複習作答，下次新教材會接續這份記憶安排。
          </p>
        )}
      </section>
    )
  }

  return (
    <section className="homework-review-panel" aria-label="隔天 3 分鐘複習交卷">
      <div className="homework-review-header">
        <strong>隔天 3 分鐘提取複習</strong>
        <span className="muted">已寫 {answeredCount} / {questions.length} 題（獨立交卷，不影響主課完成）</span>
      </div>
      <p className="muted" style={{ margin: '0.35rem 0 0.75rem' }}>
        寫完上面的複習題後就可以單獨送出，立刻看複習結果。
      </p>
      {error && <p className="error-text" role="alert">{error}</p>}
      <button
        type="button"
        className="button button-primary button-sm"
        disabled={busy || answeredCount === 0}
        onClick={onSubmitHomework}
      >
        {busy ? '送出中…' : '送出隔天複習'}
      </button>
    </section>
  )
}

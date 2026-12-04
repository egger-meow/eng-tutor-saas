import type { SubmissionSummary } from '../../../lib/submission-summary'

export function SubmissionSummaryStats({ summary }: { summary: SubmissionSummary }) {
  return (
    <div className="submission-summary-stats" role="group" aria-label="本次作答結果摘要">
      <div className="submission-stat-card">
        <span className="submission-stat-label">已作答</span>
        <strong className="submission-stat-value">{summary.answered}/{summary.total}</strong>
      </div>
      <div className="submission-stat-card">
        <span className="submission-stat-label">選擇題得分</span>
        <strong className="submission-stat-value">{summary.objectiveCorrect}/{summary.objectiveTotal}</strong>
      </div>
      <div className="submission-stat-card">
        <span className="submission-stat-label">開放題待核對</span>
        <strong className="submission-stat-value">{summary.openReview}</strong>
      </div>
    </div>
  )
}

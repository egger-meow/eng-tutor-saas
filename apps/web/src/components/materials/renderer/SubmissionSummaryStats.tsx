import type { SubmissionSummary } from '../../../lib/submission-summary'
import type { ResultFilterMode } from './SubmissionResultsContext'

export interface SubmissionSummaryStatsProps {
  summary: SubmissionSummary
  results?: Array<{ question_id: string; status: 'correct' | 'incorrect' | 'unanswered' | 'open_review' }>
  questionNumbers?: Record<string, number>
  flaggedCount?: number
  activeFilter?: ResultFilterMode
  onFilterChange?: (filter: ResultFilterMode) => void
  onJumpToQuestion?: (questionId: string) => void
}

export function SubmissionSummaryStats({
  summary,
  results = [],
  questionNumbers = {},
  flaggedCount = 0,
  activeFilter = 'all',
  onFilterChange,
  onJumpToQuestion,
}: SubmissionSummaryStatsProps) {
  const incorrectItems = results.filter((r) => r.status === 'incorrect')
  const unansweredCount = summary.total - summary.answered

  const summaryParts: string[] = onFilterChange ? [] : [`已作答 ${summary.answered}/${summary.total} 題`]
  if (summary.objectiveTotal > 0) {
    summaryParts.push(`選擇題 ${summary.objectiveCorrect}/${summary.objectiveTotal} 正確`)
  }
  if (summary.openReview > 0) {
    summaryParts.push(`${results.length ? '自我檢核' : '寫作題'} ${summary.openReview} 題${results.length ? '可看講評' : '請對照參考答案'}`)
  }
  if (unansweredCount > 0) {
    summaryParts.push(`未作答 ${unansweredCount} 題`)
  }

  const filterChips: Array<{ key: ResultFilterMode; label: string; count: number }> = [
    { key: 'all', label: '全部', count: summary.total },
    ...(incorrectItems.length > 0 ? [{ key: 'incorrect' as const, label: '答錯', count: incorrectItems.length }] : []),
    ...(unansweredCount > 0 ? [{ key: 'unanswered' as const, label: '未作答', count: unansweredCount }] : []),
    ...(summary.openReview > 0 ? [{ key: 'open_review' as const, label: '自我檢核', count: summary.openReview }] : []),
  ]

  return (
    <div className="submission-summary-revamped" role="group" aria-label="本次作答結果摘要">
      <div className="submission-summary-headline">
        <p className="submission-summary-line">
          {summaryParts.length > 0 ? summaryParts.join(' · ') : `已作答 ${summary.answered}/${summary.total} 題`}
        </p>
        {flaggedCount > 0 && (
          <span className="submission-flagged-pill">
            ⚠️ 疑似隨手打 {flaggedCount} 題
          </span>
        )}
      </div>

      {onFilterChange && filterChips.length > 1 && (
        <div className="submission-filter-chips" role="tablist" aria-label="篩選題目結果">
          {filterChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              role="tab"
              aria-selected={activeFilter === chip.key}
              className={`submission-filter-chip ${activeFilter === chip.key ? 'active' : ''}`}
              onClick={() => onFilterChange(chip.key)}
            >
              {chip.label} ({chip.count})
            </button>
          ))}
        </div>
      )}

      {onJumpToQuestion && incorrectItems.length > 0 && (
        <div className="submission-wrong-jump">
          <span className="submission-wrong-jump-label">答錯題目快速跳轉：</span>
          <div className="submission-wrong-jump-pills">
            {incorrectItems.map((item) => {
              const num = questionNumbers[item.question_id]
              return (
                <button
                  key={item.question_id}
                  type="button"
                  className="submission-wrong-pill"
                  onClick={() => onJumpToQuestion(item.question_id)}
                >
                  {num ? `Q${num}` : item.question_id}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

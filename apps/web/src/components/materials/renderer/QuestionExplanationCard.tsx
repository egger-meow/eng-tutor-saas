import { useState } from 'react'
import type { SubmissionResultItem } from '../../../lib/student-material-api'

export interface QuestionExplanationCardProps {
  result: SubmissionResultItem
}

export function QuestionExplanationCard({ result }: QuestionExplanationCardProps) {
  const [selfCheckChoice, setSelfCheckChoice] = useState<'understood' | 'retry' | null>(null)
  const explanation = result.explanation_zh?.trim() || ''
  const misconception = result.likely_misconception_zh?.trim() || ''

  if (result.status === 'correct') {
    if (!explanation) return null
    return (
      <details className="question-explanation-card is-correct">
        <summary>看解析</summary>
        <p>{explanation}</p>
      </details>
    )
  }

  if (result.status === 'incorrect' || result.status === 'unanswered') {
    if (!explanation && !misconception) return null
    return (
      <div className="question-explanation-card is-incorrect" role="note" aria-label="中文解析">
        {explanation && (
          <div className="question-explanation-block">
            <strong>為什麼？</strong>
            <p>{explanation}</p>
          </div>
        )}
        {misconception && (
          <div className="question-explanation-misconception">
            <strong>常見誤區：</strong>
            <span>{misconception}</span>
          </div>
        )}
      </div>
    )
  }

  // Open-ended response: show reference direction + non-graded self-check pills
  return (
    <div className="question-explanation-card is-open" role="note" aria-label="寫作自我檢核">
      {explanation && (
        <div className="question-explanation-block">
          <strong>參考方向</strong>
          <p>{explanation}</p>
        </div>
      )}
      {misconception && (
        <div className="question-explanation-misconception">
          <strong>檢查重點：</strong>
          <span>{misconception}</span>
        </div>
      )}
      <div className="question-self-check-row">
        <span className="muted">自己檢查看看（不計分）：</span>
        <div className="question-self-check-pills">
          <button
            type="button"
            className={`question-self-check-pill ${selfCheckChoice === 'understood' ? 'is-selected' : ''}`}
            aria-pressed={selfCheckChoice === 'understood'}
            onClick={() => setSelfCheckChoice('understood')}
          >
            我懂了
          </button>
          <button
            type="button"
            className={`question-self-check-pill ${selfCheckChoice === 'retry' ? 'is-selected' : ''}`}
            aria-pressed={selfCheckChoice === 'retry'}
            onClick={() => setSelfCheckChoice('retry')}
          >
            想再練一次
          </button>
        </div>
      </div>
    </div>
  )
}

import { useId } from 'react'
import { parentLearningCopy } from '../../lib/parent-learning-copy'
import { readGenerationSummary, type Material } from '../../lib/materials'

export type ExamSprintBadgeInfo = {
  active: boolean
  daysUntil: number
  label?: string | null
  scope?: string | null
}

export interface LearningMemoryReceiptCardProps {
  material: Pick<Material, 'generation_summary' | 'week_number'>
  childName?: string
  examSprint?: ExamSprintBadgeInfo | null
  compact?: boolean
}

export function LearningMemoryReceiptCard({
  material,
  childName,
  examSprint,
  compact = false,
}: LearningMemoryReceiptCardProps) {
  const titleId = useId()
  const summary = readGenerationSummary(material.generation_summary, material.week_number)
  const reasons = summary.personalizationReasons.slice(0, compact ? 2 : 4)
  const showExamSprint = Boolean(examSprint?.active)

  if (reasons.length === 0 && !summary.learningFocus && !showExamSprint) {
    return null
  }

  const heading = childName
    ? `為什麼這份教材這樣幫 ${childName} 安排？`
    : '為什麼這份教材這樣安排？'

  const receipt = (
    <section
      className={`learning-memory-receipt${compact ? ' is-compact' : ''}`}
      aria-labelledby={titleId}
    >
      <div className="learning-memory-receipt-header">
        <div>
          <p className="overline">學習記憶收據</p>
          <h3 id={titleId} className="learning-memory-receipt-title">{heading}</h3>
        </div>
        {showExamSprint && examSprint && (
          <span className="exam-sprint-pill" role="status">
            🔥 {examSprint.label?.trim() || '段考衝刺中'} · {examSprint.daysUntil === 0 ? '就是今天' : `倒數 ${examSprint.daysUntil} 天`}
          </span>
        )}
      </div>

      {summary.learningFocus && (
        <p className="learning-memory-receipt-focus">
          <span className="learning-memory-receipt-chip" aria-hidden="true">本週焦點</span>
          <span>{parentLearningCopy(summary.learningFocus)}</span>
        </p>
      )}

      {reasons.length > 0 && (
        <ul className="learning-memory-receipt-list">
          {reasons.map((reason, index) => (
            <li key={`${index}-${reason}`} className="learning-memory-receipt-item">
              <span className="learning-memory-receipt-dot" aria-hidden="true" />
              <span>{parentLearningCopy(reason)}</span>
            </li>
          ))}
        </ul>
      )}

      {showExamSprint && examSprint?.scope?.trim() && (
        <p className="learning-memory-receipt-scope">
          本次考前範圍：{examSprint.scope.trim()}
        </p>
      )}
    </section>
  )
  return compact ? (
    <details className="reader-receipt-wrapper">
      <summary>這份教材的學習重點</summary>
      {receipt}
    </details>
  ) : receipt
}

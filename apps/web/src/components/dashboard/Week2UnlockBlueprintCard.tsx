import { useEffect, useRef } from 'react'
import { handleInternalLink } from '../../app/use-route'
import { recordMaterialLearningEvent } from '../../lib/material-learning-analytics'
import type { Question } from '../../types/student-material'
import { buildWeek2Blueprint } from '../../lib/week2-blueprint'
import type {
  ChildMaterialReflection,
  HomeworkSubmissionResult,
  SubmissionResult,
} from '../../lib/student-material-api'
import type { ExamSprintBadgeInfo } from './LearningMemoryReceiptCard'

export interface Week2UnlockBlueprintCardProps {
  questions?: Question[]
  childId: string
  childName: string
  materialId: string
  materialTitle?: string | null
  learningFocus?: string | null
  submission: SubmissionResult
  homeworkSubmission?: HomeworkSubmissionResult | null
  reflection?: ChildMaterialReflection | null
  examSprint?: ExamSprintBadgeInfo | null
}

export function Week2UnlockBlueprintCard({
  childId,
  childName,
  questions,
  materialId,
  materialTitle,
  learningFocus,
  submission,
  homeworkSubmission,
  reflection,
  examSprint,
}: Week2UnlockBlueprintCardProps) {
  const cardRef = useRef<HTMLElement | null>(null)
  const viewedMaterialRef = useRef<string | null>(null)

  const blueprint = buildWeek2Blueprint({
    childName,
    questions,
    materialTitle,
    learningFocus,
    submission,
    homeworkSubmission,
    reflection,
    examSprint,
  })

  useEffect(() => {
    const node = cardRef.current
    if (!node || viewedMaterialRef.current === materialId) return

    const markViewed = () => {
      if (viewedMaterialRef.current === materialId) return
      viewedMaterialRef.current = materialId
      void recordMaterialLearningEvent(materialId, 'week2_blueprint_viewed')
    }

    if (typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) {
          markViewed()
          observer.disconnect()
        }
      },
      { threshold: 0.5 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [materialId])

  const billingHref = `/billing?childId=${encodeURIComponent(childId)}`

  return (
    <section
      ref={cardRef}
      className="week2-blueprint-card"
      aria-label="第 2 份專屬教材設計單"
    >
      <div className="week2-blueprint-head">
        <div>
          <span className="week2-blueprint-badge">下一份，我們建議這樣練</span>
          <h3>{childName}的下一步</h3>
        </div>
      </div>

      <p className="week2-blueprint-lead">{blueprint.strengthLine}</p>

      <div className="week2-blueprint-grid">
        <div className="week2-blueprint-item">
          <span className="week2-blueprint-label">從這次作答看起</span>
          <ul className="week2-blueprint-list">
            {blueprint.reviewTargets.map((target, idx) => (
              <li key={idx}>{target}</li>
            ))}
          </ul>
        </div>

        <div className="week2-blueprint-item">
          <span className="week2-blueprint-label">接下來怎麼練</span>
          <p>{blueprint.pacingAdjustment}</p>
        </div>

        <div className="week2-blueprint-item">
          <span className="week2-blueprint-label">下一份主題方向</span>
          <p>{blueprint.topicDirection}</p>
        </div>

        {blueprint.examScopeLine && (
          <div className="week2-blueprint-item">
            <span className="week2-blueprint-label">段考對齊</span>
            <p>{blueprint.examScopeLine}</p>
          </div>
        )}
      </div>

      <div className="week2-blueprint-locked-preview">
        <span>首次付款成功後會自動申請第 2 份，不必再填表。</span>
      </div>

      <div className="week2-blueprint-actions">
        <a
          className="button button-primary"
          href={billingHref}
          onClick={(event) => {
            void recordMaterialLearningEvent(materialId, 'week2_unlock_clicked')
            handleInternalLink(event)
          }}
        >
          訂閱並開始製作第 2 份
        </a>
      </div>
    </section>
  )
}

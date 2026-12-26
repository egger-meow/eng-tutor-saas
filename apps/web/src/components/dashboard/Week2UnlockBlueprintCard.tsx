import { useEffect } from 'react'
import { handleInternalLink } from '../../app/use-route'
import { recordMaterialLearningEvent } from '../../lib/material-learning-analytics'
import { buildWeek2Blueprint } from '../../lib/week2-blueprint'
import type {
  ChildMaterialReflection,
  HomeworkSubmissionResult,
  SubmissionResult,
} from '../../lib/student-material-api'
import type { ExamSprintBadgeInfo } from './LearningMemoryReceiptCard'

export interface Week2UnlockBlueprintCardProps {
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
  materialId,
  materialTitle,
  learningFocus,
  submission,
  homeworkSubmission,
  reflection,
  examSprint,
}: Week2UnlockBlueprintCardProps) {
  const blueprint = buildWeek2Blueprint({
    childName,
    materialTitle,
    learningFocus,
    submission,
    homeworkSubmission,
    reflection,
    examSprint,
  })

  useEffect(() => {
    void recordMaterialLearningEvent(materialId, 'week2_blueprint_viewed')
  }, [materialId])

  const billingHref = `/billing?childId=${encodeURIComponent(childId)}`

  return (
    <section
      className="week2-blueprint-card"
      aria-label="第 2 份專屬教材設計單"
    >
      <div className="week2-blueprint-head">
        <div>
          <span className="week2-blueprint-badge">🔒 第 2 份專屬教材設計單已就緒</span>
          <h3>依 {childName} 這次真實作答整理的下一份調整方向</h3>
        </div>
      </div>

      <p className="week2-blueprint-lead">{blueprint.strengthLine}</p>

      <div className="week2-blueprint-grid">
        <div className="week2-blueprint-item">
          <span className="week2-blueprint-label">第 2 份重點加強</span>
          <ul className="week2-blueprint-list">
            {blueprint.reviewTargets.map((target, idx) => (
              <li key={idx}>{target}</li>
            ))}
          </ul>
        </div>

        <div className="week2-blueprint-item">
          <span className="week2-blueprint-label">難度與節奏校準</span>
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

      <div className="week2-blueprint-locked-preview" aria-hidden="true">
        <span>第 2 份個人化文章與互動題組將於訂閱啟用後立即依以上設計單製作</span>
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
          🔓 訂閱並立即啟動製作第 2 份
        </a>
      </div>
    </section>
  )
}

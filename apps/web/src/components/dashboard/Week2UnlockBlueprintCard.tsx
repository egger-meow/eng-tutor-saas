import { useEffect, useRef, useState } from 'react'
import { handleInternalLink } from '../../app/use-route'
import { recordMaterialLearningEvent } from '../../lib/material-learning-analytics'
import { fetchStudentMaterialProjection } from '../../lib/student-material-api'
import { useSubmissionReview } from '../materials/renderer/use-submission-review'
import type { Question } from '../../types/student-material'
import { buildWeek2Blueprint } from '../../lib/week2-blueprint'
import type {
  ChildMaterialReflection,
  HomeworkSubmissionResult,
  SubmissionResult,
} from '../../lib/student-material-api'
import type { ExamSprintBadgeInfo } from './LearningMemoryReceiptCard'

export interface Week2UnlockBlueprintCardProps {
  analysis?: import('../../lib/study-desk-api').ReviewAnalysis
  reviewId?: string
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
  reviewId,
  analysis,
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

  // The dashboard has no lesson until the parent opens the preview.
  const [visibleId, setVisibleId] = useState('')
  const [lesson, setLesson] = useState<{ id: string; questions: Question[] }>()
  const loadPreview = questions === undefined && visibleId === materialId
  const preview = useSubmissionReview(materialId, undefined, loadPreview)
  useEffect(() => {
    if (!loadPreview) return
    let active = true
    void fetchStudentMaterialProjection(materialId).then(({ data }) => {
      if (active && data?.material_id === materialId) {
        setLesson({ id: materialId, questions: data.student_lesson.practice?.flatMap(stage => stage.questions ?? []) ?? [] })
      }
    })
    return () => { active = false }
  }, [loadPreview, materialId])

  const finding = analysis ?? (loadPreview ? preview.result?.analyses?.[0] : undefined)
  const match = finding && submission.results?.some(row => row.question_id === finding.questionId && row.status === 'incorrect')
    ? finding : undefined
  const blueprint = buildWeek2Blueprint({
    childName,
    questions: questions ?? (lesson?.id === materialId ? lesson.questions : undefined),
    reviewId: reviewId ?? (loadPreview ? preview.result?.questionId ?? undefined : undefined),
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
      setVisibleId(materialId)
      void recordMaterialLearningEvent(materialId, 'week2_blueprint_viewed')
    }

    if (typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        if (!questions && entries.some(entry => entry.isIntersecting)) setVisibleId(materialId)
        if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) {
          markViewed()
          observer.disconnect()
        }
      },
      { threshold: [0, 0.5] },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [materialId, questions])

  const billingHref = `/billing?childId=${encodeURIComponent(childId)}`

  return (
    <section
      ref={cardRef}
      className="week2-blueprint-card"
      aria-label="第 2 份專屬教材設計單"
    >
      <div className="week2-blueprint-head">
        <span className="week2-blueprint-badge">下一份，我們建議這樣練</span>
        <h3>{childName}的下一步 · {blueprint.focus}</h3>
        <p className="week2-blueprint-lead">{blueprint.strengthLine}</p>
      </div>
      <dl className="week2-plan">
        <div><dt>從這次作答看起</dt><dd>{match ? (questions ? match.focus : match.text) : blueprint.evidence}</dd></div>
        <div><dt>第 2 份練習方向</dt><dd>{match?.practice ?? blueprint.practice}</dd></div>
      </dl>
      <div className="week2-preferences">
        <b>{reflection?.difficulty_feel ? '難度與主題' : '主題方向'}</b>
        <p>{reflection?.difficulty_feel && blueprint.pacingAdjustment} {blueprint.topicDirection}</p>
        {blueprint.examScopeLine && <p>{blueprint.examScopeLine}</p>}
      </div>

      <div className="week2-blueprint-actions">
        <span>首次付款成功後會自動申請第 2 份，不必再填表。</span>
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

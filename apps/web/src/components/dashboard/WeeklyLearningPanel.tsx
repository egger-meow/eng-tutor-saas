import { useEffect, useState } from 'react'
import { ChildLineBindingControl } from '../profile/ChildLineBindingControl'
import { MaterialFeedbackPanel } from '../feedback/MaterialFeedbackPanel'
import { Disclosure } from '../layout/Disclosure'
import type { Material } from '../../lib/materials'
import { isMaterialReleased, readGenerationSummary } from '../../lib/materials'
import {
  fetchChildMaterialReflection,
  fetchStudentHomeworkSubmission,
  type ChildMaterialReflection,
  type HomeworkSubmissionResult,
} from '../../lib/student-material-api'
import { isWeek1FreeUnlockEligible } from '../../lib/week2-blueprint'
import { MaterialLearningStatus } from '../materials/MaterialLearningStatus'
import { MaterialActions } from '../materials/MaterialActions'
import { FirstPacketHandoffCard } from '../materials/FirstPacketHandoffCard'
import { ChildLearningOutcomeCard } from './ChildLearningOutcomeCard'
import { Week2UnlockBlueprintCard } from './Week2UnlockBlueprintCard'
import type { ExamSprintBadgeInfo } from './LearningMemoryReceiptCard'
import { MaterialProgressProvider, useMaterialProgress } from '../materials/MaterialProgress'
import { LearningBarrierCard } from './LearningBarrierCard'

type WeeklyLearningPanelProps = {
  material: Material
  childName: string
  examSprint?: ExamSprintBadgeInfo | null
  needsPaidUnlock?: boolean
  onFeedbackSaved?: () => void
}

export function WeeklyLearningPanel(props: WeeklyLearningPanelProps) {
  return <MaterialProgressProvider key={props.material.id} materialId={props.material.id} refreshOnReturn><WeeklyLearningContent {...props} /></MaterialProgressProvider>
}

function WeeklyLearningContent({ material, childName, examSprint, onFeedbackSaved, needsPaidUnlock = false }: WeeklyLearningPanelProps) {
  const progress = useMaterialProgress(material.id)
  const [reflection, setReflection] = useState<ChildMaterialReflection | null>(null)
  const [homeworkSubmission, setHomeworkSubmission] = useState<HomeworkSubmissionResult | null>(null)
  const summary = readGenerationSummary(material.generation_summary)
  const released = isMaterialReleased(material)
  const showWeek2UnlockBlueprint = released && isWeek1FreeUnlockEligible({
    material,
    submission: progress.submission,
    hasActivePaidSubscription: !needsPaidUnlock,
    hasAcceptedNextJob: Boolean(progress.submission?.next_requested || progress.submission?.next_request_status),
  })

  useEffect(() => {
    if (!showWeek2UnlockBlueprint) return
    let active = true
    void Promise.all([
      fetchChildMaterialReflection(material.id).catch(() => null),
      fetchStudentHomeworkSubmission(material.id).catch(() => null),
    ]).then(([refl, hw]) => {
      if (!active) return
      setReflection(refl)
      setHomeworkSubmission(hw)
    })
    return () => { active = false }
  }, [material.id, showWeek2UnlockBlueprint])

  return (
    <section className="weekly-panel" aria-labelledby={`weekly-title-${material.id}`}>
      <div className="weekly-copy coast-cover">
        <div className="weekly-cover-content">
          <p className="overline">本週學習 · {material.material_week}{material.week_number ? `　/　Week ${material.week_number}` : ''}</p>
          <h2 id={`weekly-title-${material.id}`}>
            {summary.title ?? '本週個人化英文教材'}
          </h2>
          {released && (
            <MaterialLearningStatus materialId={material.id} title={summary.title} dashboard>
              {!progress.loading && !progress.failed && !progress.submission && (
                <FirstPacketHandoffCard
                  started={progress.started}
                  material={material}
                  childName={childName}
                  title={summary.title ?? '本週個人化英文教材'}
                />
              )}
            </MaterialLearningStatus>
          )}
        </div>
        <img className="weekly-cover-art" src="/illustrations/paper-coast.svg" width="900" height="640" alt="" />
      </div>
      {released && (
        <ChildLearningOutcomeCard
          material={material}
          childName={childName}
          examSprint={examSprint}
        />
      )}
      {released && !progress.loading && !progress.failed && (progress.submission || material.answer_unlock_requires_submission === false) && onFeedbackSaved && (
        <MaterialFeedbackPanel material={material} onSaved={onFeedbackSaved} />
      )}
      <div className="weekly-tools">
        <MaterialActions material={material} childName={childName} compact />
        {released && <ChildLineBindingControl childId={material.child_id} childName={childName} />}
      </div>
      {showWeek2UnlockBlueprint && progress.submission && (
        <Disclosure title="第 2 份教材會練習什麼？">
        <Week2UnlockBlueprintCard
          childId={material.child_id}
          childName={childName}
          materialId={material.id}
          materialTitle={summary.title}
          learningFocus={summary.learningFocus}
          submission={progress.submission}
          homeworkSubmission={homeworkSubmission}
          reflection={reflection}
          examSprint={examSprint}
        />
        </Disclosure>
      )}
      {released && !progress.loading && !progress.failed && (
        <LearningBarrierCard
          materialId={material.id}
          childId={material.child_id}
          releasedAt={material.release_at ?? material.created_at}
          hasSubmission={Boolean(progress.submission)}
          hasAnswerStarted={progress.started}
          hasPaperStarted={Boolean(material.feedback && !material.answer_unlock_requires_submission)}
          answerUnlockRequiresSubmission={material.answer_unlock_requires_submission}
        />
      )}
    </section>
  )
}

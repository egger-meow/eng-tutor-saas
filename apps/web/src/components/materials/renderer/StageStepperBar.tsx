import type { MaterialSessionPlan } from '../../../lib/material-session-plan'
import { isStepCompleted } from '../../../lib/material-session-plan'
import type { DraftAnswers } from '../../../types/student-material'

const FRIENDLY_STAGE_LABELS: Record<string, string> = {
  'stage-1': '讀懂故事',
  'stage-2': '學會使用',
  'stage-3': '隔天再記一次',
}

export interface StageStepperBarProps {
  plan: MaterialSessionPlan
  activeStageId: string | null
  answers: DraftAnswers
  submitted: boolean
  homeworkSubmitted?: boolean
  onSelectStage: (stageId: string) => void
  onToggleFullPage: () => void
}

export function StageStepperBar({
  plan,
  activeStageId,
  answers,
  submitted,
  homeworkSubmitted = false,
  onSelectStage,
  onToggleFullPage,
}: StageStepperBarProps) {
  if (plan.steps.length < 2) return null

  const isFullPage = activeStageId === null

  return (
    <nav className="stage-stepper-bar" aria-label="分段學習導覽">
      <div className="stage-stepper-pills">
        {plan.steps.map((step, index) => {
          const isCurrent = activeStageId === step.id
          const isDone = step.id === 'stage-3'
            ? (homeworkSubmitted || isStepCompleted(step, answers))
            : (submitted || isStepCompleted(step, answers))
          const friendlyLabel = FRIENDLY_STAGE_LABELS[step.id] ?? step.label

          return (
            <button
              key={step.id}
              type="button"
              aria-current={isCurrent ? 'step' : undefined}
              className={`stage-stepper-pill ${isCurrent ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
              onClick={() => onSelectStage(step.id)}
            >
              <span className="stage-stepper-index" aria-hidden="true">
                {isDone ? '✓' : `${index + 1}`}
              </span>
              <span className="stage-stepper-label">{friendlyLabel}</span>
            </button>
          )
        })}
      </div>

      <button
        type="button"
        className="button button-quiet button-sm stage-stepper-toggle"
        aria-pressed={isFullPage}
        onClick={onToggleFullPage}
      >
        {isFullPage ? '回到分段學習' : '全頁檢視'}
      </button>
    </nav>
  )
}

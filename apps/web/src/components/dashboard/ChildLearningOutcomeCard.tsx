import { useEffect, useState } from 'react'
import { Disclosure } from '../layout/Disclosure'
import { readGenerationSummary, type Material } from '../../lib/materials'
import { fetchChildMaterialReflection, type ChildMaterialReflection } from '../../lib/student-material-api'
import { useMaterialProgress } from '../materials/MaterialProgress'
import type { ExamSprintBadgeInfo } from './LearningMemoryReceiptCard'

export interface ChildLearningOutcomeCardProps {
  material: Material
  childName: string
  examSprint?: ExamSprintBadgeInfo | null
}

const DIFFICULTY_FEEL_LABELS: Record<'easy' | 'just_right' | 'hard', string> = {
  easy: '有點簡單',
  just_right: '剛剛好',
  hard: '有點難',
}

export function ChildLearningOutcomeCard({
  material,
  childName,
  examSprint,
}: ChildLearningOutcomeCardProps) {
  const progress = useMaterialProgress(material.id)
  const [reflection, setReflection] = useState<ChildMaterialReflection | null>(null)
  const summary = readGenerationSummary(material.generation_summary)

  useEffect(() => {
    if (!progress.submission) return
    let active = true
    void fetchChildMaterialReflection(material.id).then((data) => {
      if (active) setReflection(data)
    }).catch(() => undefined)
    return () => { active = false }
  }, [material.id, progress.submission])

  if (progress.failed || progress.loading) return null

  const submission = progress.submission
  const results = submission?.results ?? []
  const correctCount = results.filter(r => r.status === 'correct').length
  const incorrectCount = results.filter(r => r.status === 'incorrect').length
  const objectiveTotal = correctCount + incorrectCount
  const unanswered = results.filter(r => r.status === 'unanswered').length
  const open = results.filter(r => r.status === 'open_review').length
  const difficultyLabel = reflection?.difficulty_feel ? DIFFICULTY_FEEL_LABELS[reflection.difficulty_feel] : null

  if (submission) {
    return (
      <section className="child-outcome-card is-submitted" aria-label="本週學習成果">
        <div className="child-outcome-head">
          <strong>線上作答摘要</strong>
          {examSprint?.active && examSprint.daysUntil !== null && (
            <span className="exam-sprint-pill">段考倒數 {examSprint.daysUntil} 天</span>
          )}
        </div>

        <dl className="child-outcome-stats">
          {objectiveTotal > 0 && (
            <div>
              <dt>已計分客觀題答對</dt>
              <dd>{correctCount} / {objectiveTotal}</dd>
            </div>
          )}
          {incorrectCount > 0 && (
            <div>
              <dt>需要複習</dt>
              <dd>{incorrectCount} 題</dd>
            </div>
          )}
          {unanswered > 0 && <div><dt>線上未作答</dt><dd>{unanswered} 題</dd></div>}
          {open > 0 && <div><dt>開放題（不計分）</dt><dd>{open} 題</dd></div>}
          {difficultyLabel && (
            <div>
              <dt>{childName}覺得</dt>
              <dd>{difficultyLabel}</dd>
            </div>
          )}
        </dl>
        <p className="muted">僅統計線上作答，不含未輸入的紙本答案。</p>

        {summary.learningFocus && (
          <p className="child-outcome-focus">
            <strong>這次學習重點：</strong>{summary.learningFocus}
          </p>
        )}

      </section>
    )
  }

  if (!summary.learningFocus && !examSprint?.active) return null
  return (
    <Disclosure title="本週學習重點">
      {examSprint?.active && examSprint.daysUntil !== null && <p>段考倒數 {examSprint.daysUntil} 天</p>}
      {summary.learningFocus && <p>{summary.learningFocus}</p>}
    </Disclosure>
  )
}

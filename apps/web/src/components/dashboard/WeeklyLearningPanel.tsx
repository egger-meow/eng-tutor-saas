import { useState } from 'react'
import { handleInternalLink } from '../../app/use-route'
import type { Material } from '../../lib/materials'
import { createChildShareLink, isMaterialReleased, readGenerationSummary } from '../../lib/materials'
import { MaterialFeedbackPanel } from '../feedback/MaterialFeedbackPanel'
import { MaterialLearningStatus } from '../materials/MaterialLearningStatus'
import { MaterialActions } from '../materials/MaterialActions'
import { MaterialEvidenceCard } from './MaterialEvidenceCard'
import { LearningMemoryReceiptCard, type ExamSprintBadgeInfo } from './LearningMemoryReceiptCard'
import { MaterialProgressProvider, useMaterialProgress } from '../materials/MaterialProgress'
import { LearningBarrierCard } from './LearningBarrierCard'

type WeeklyLearningPanelProps = {
  material: Material
  childName: string
  examSprint?: ExamSprintBadgeInfo | null
  onFeedbackSaved: () => void
}

export function WeeklyLearningPanel({ material, childName, examSprint, onFeedbackSaved }: WeeklyLearningPanelProps) {
  return <MaterialProgressProvider key={material.id} materialId={material.id}><WeeklyLearningContent material={material} childName={childName} examSprint={examSprint} onFeedbackSaved={onFeedbackSaved} /></MaterialProgressProvider>
}

function WeeklyLearningContent({ material, childName, examSprint, onFeedbackSaved }: WeeklyLearningPanelProps) {
  const progress = useMaterialProgress(material.id)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [shareBusy, setShareBusy] = useState(false)
  const [shareStatus, setShareStatus] = useState<{ type: 'copied' | 'ready' | 'error'; text: string } | null>(null)

  async function handleCopyChildLink() {
    setShareBusy(true)
    setShareStatus(null)
    try {
      const { url } = await createChildShareLink(material.id)
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url)
        setShareStatus({ type: 'copied', text: '已複製孩子免登入連結（30 天有效）' })
      } else {
        setShareStatus({ type: 'ready', text: url })
      }
    } catch {
      setShareStatus({ type: 'error', text: '連結產生失敗，請稍後再試' })
    } finally {
      setShareBusy(false)
    }
  }
  const summary = readGenerationSummary(material.generation_summary)
  const released = isMaterialReleased(material)
  return (
    <section className="weekly-panel" aria-labelledby={`weekly-title-${material.id}`}>
      <div className="weekly-copy coast-cover">
        <p className="overline">本週學習 · {material.material_week}{material.week_number ? `　/　Week ${material.week_number}` : ''}</p>
        <h2 id={`weekly-title-${material.id}`}>
          {released ? (
            <a
              href={`/materials/${material.id}`}
              onClick={handleInternalLink}
              className="text-link"
              style={{ color: 'inherit', textDecoration: 'none' }}
            >
              {summary.title ?? '本週個人化英文教材'}
            </a>
          ) : (
            summary.title ?? '本週個人化英文教材'
          )}
        </h2>
        {released && <MaterialLearningStatus materialId={material.id} />}
      </div>
      <div className="weekly-tools">
        <MaterialActions material={material} childName={childName} compact />
        {released && (
          <div className="child-share-row">
            <button
              type="button"
              className="button button-quiet button-sm"
              disabled={shareBusy}
              onClick={() => { void handleCopyChildLink() }}
            >
              {shareBusy ? '產生連結中…' : '複製孩子免登入連結'}
            </button>
            {shareStatus && (
              <span className="muted" role="status" style={{ fontSize: '0.85rem', wordBreak: 'break-all' }}>
                {shareStatus.text}
              </span>
            )}
          </div>
        )}
      </div>
      {released && (
        <LearningMemoryReceiptCard
          material={material}
          childName={childName}
          examSprint={examSprint}
        />
      )}
      {released && (
        <MaterialEvidenceCard
          materialId={material.id}
          answerUnlockRequiresSubmission={material.answer_unlock_requires_submission}
          learningFocus={summary.learningFocus}
          onOpenFeedback={() => setFeedbackOpen(true)}
        />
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
      {released && <MaterialFeedbackPanel material={material} open={feedbackOpen} onOpenChange={setFeedbackOpen} onSaved={onFeedbackSaved} />}
    </section>
  )
}

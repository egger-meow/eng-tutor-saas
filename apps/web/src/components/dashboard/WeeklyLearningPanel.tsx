import { useState } from 'react'
import { handleInternalLink } from '../../app/use-route'
import type { Material } from '../../lib/materials'
import { isMaterialReleased, readGenerationSummary } from '../../lib/materials'
import { createOrRotateStudyDeskLink, getStudyDeskLinkStatus } from '../../lib/study-desk-api'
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
  const [shareStatus, setShareStatus] = useState<{
    type: 'copied' | 'ready' | 'already-enabled' | 'error'
    text: string
    url?: string
  } | null>(null)

  async function handleSendToChild() {
    setShareBusy(true)
    setShareStatus(null)
    try {
      const current = await getStudyDeskLinkStatus(material.child_id)
      if (current.enabled) {
        setShareStatus({
          type: 'already-enabled',
          text: `${childName} 已開啟專屬書桌。若要重發或換新連結，可到孩子資料設定，或點右側「換新連結」。`,
        })
        return
      }
      const created = await createOrRotateStudyDeskLink(material.child_id, 'create')
      if (!created.url) throw new Error('missing_url')
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(created.url)
        setShareStatus({ type: 'copied', text: '已開啟並複製書桌連結！直接傳給孩子就能開始寫', url: created.url })
      } else {
        setShareStatus({ type: 'ready', text: created.url, url: created.url })
      }
    } catch {
      setShareStatus({ type: 'error', text: '連結產生失敗，請稍後再試' })
    } finally {
      setShareBusy(false)
    }
  }

  async function handleRotateChildLink() {
    if (!window.confirm(`確定要幫 ${childName} 換新書桌連結？舊連結會立刻失效。`)) return
    setShareBusy(true)
    setShareStatus(null)
    try {
      const rotated = await createOrRotateStudyDeskLink(material.child_id, 'rotate')
      if (!rotated.url) throw new Error('missing_url')
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(rotated.url)
        setShareStatus({ type: 'copied', text: '已換新連結並複製！', url: rotated.url })
      } else {
        setShareStatus({ type: 'ready', text: rotated.url, url: rotated.url })
      }
    } catch {
      setShareStatus({ type: 'error', text: '換新連結失敗，請稍後再試' })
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
              onClick={() => { void handleSendToChild() }}
            >
              {shareBusy ? '準備書桌中…' : '傳給孩子自己寫'}
            </button>
            {shareStatus && (
              <span className="muted" role="status" style={{ fontSize: '0.85rem', wordBreak: 'break-all', display: 'inline-flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <span>{shareStatus.text}</span>
                {shareStatus.url && (
                  <a
                    className="text-link"
                    href={`https://line.me/R/msg/text/?${encodeURIComponent(`${childName} 的英文專屬書桌連結：\n${shareStatus.url}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    用 LINE 傳給孩子 →
                  </a>
                )}
                {shareStatus.type === 'already-enabled' && (
                  <>
                    <button
                      type="button"
                      className="text-link"
                      disabled={shareBusy}
                      onClick={() => { void handleRotateChildLink() }}
                    >
                      換新連結並複製
                    </button>
                    <a className="text-link" href={`/children/${material.child_id}`} onClick={handleInternalLink}>
                      管理書桌
                    </a>
                  </>
                )}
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

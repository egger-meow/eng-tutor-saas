import { useEffect, useState } from 'react'
import { handleInternalLink } from '../../app/use-route'
import type { Material } from '../../lib/materials'
import { isMaterialReleased, readGenerationSummary } from '../../lib/materials'
import {
  createChildLineBindCode,
  getChildLineBindingStatus,
  type ChildLineBindCodeResult,
} from '../../lib/child-line-binding-api'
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

export function WeeklyLearningPanel({ material, childName, examSprint, needsPaidUnlock }: WeeklyLearningPanelProps) {
  return <MaterialProgressProvider key={material.id} materialId={material.id}><WeeklyLearningContent material={material} childName={childName} examSprint={examSprint} needsPaidUnlock={needsPaidUnlock} /></MaterialProgressProvider>
}

function WeeklyLearningContent({ material, childName, examSprint, needsPaidUnlock = false }: WeeklyLearningPanelProps) {
  const progress = useMaterialProgress(material.id)
  const [reflection, setReflection] = useState<ChildMaterialReflection | null>(null)
  const [homeworkSubmission, setHomeworkSubmission] = useState<HomeworkSubmissionResult | null>(null)
  const [bindBusy, setBindBusy] = useState(false)
  const [bindState, setBindState] = useState<{
    type: 'bound' | 'code' | 'error'
    text: string
    bindCode?: ChildLineBindCodeResult
  } | null>(null)

  const expiresAt = bindState?.bindCode?.expiresAt
  useEffect(() => {
    if (!expiresAt) return
    const timer = window.setTimeout(() => {
      setBindState({ type: 'error', text: '綁定碼已過期，請重新確認綁定狀態。' })
    }, Math.max(0, Date.parse(expiresAt) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [expiresAt])

  async function handleGenerateBindCode(isRebind = false) {
    if (!window.confirm('產生新綁定碼會使先前未使用的綁定碼失效。確定產生？')) return
    setBindBusy(true)
    setBindState(null)
    try {
      const created = await createChildLineBindCode(material.child_id)
      setBindState({
        type: 'code',
        text: isRebind ? `${childName} 的新換綁碼` : `${childName} 的綁定碼`,
        bindCode: created,
      })
    } catch {
      setBindState({ type: 'error', text: '綁定碼產生失敗，請稍後再試' })
    } finally {
      setBindBusy(false)
    }
  }

  async function handleBindChildLine() {
    setBindBusy(true)
    try {
      const current = await getChildLineBindingStatus(material.child_id)
      if (current.bound) {
        setBindState({
          type: 'bound',
          text: current.isFriend && !current.unfollowedAt
            ? `✅ 已綁定 ${childName} 的 LINE${current.lineDisplayName ? `（${current.lineDisplayName}）` : ''}，新教材會自動送到孩子手機。`
            : `⚠️ 已綁定 ${childName} 的 LINE，但孩子目前未加官方帳號好友或已封鎖 @931kxayl。`,
        })
        return
      }
      await handleGenerateBindCode(false)
    } catch {
      setBindState({ type: 'error', text: '無法確認孩子 LINE 綁定狀態，請重試。' })
    } finally {
      setBindBusy(false)
    }
  }

  async function handleCopyBindMessage() {
    if (!bindState?.bindCode) return
    try {
      await navigator.clipboard.writeText(bindState.bindCode.shareText)
    } catch {
      setBindState({ ...bindState, text: '無法複製，請改用 LINE 傳送或手動複製綁定碼。' })
      return
    }
    setBindState((prev) => prev ? {
      ...prev,
      text: `已複製訊息，請傳給孩子並讓孩子依指示輸入綁定碼。`,
    } : prev)
  }

  const summary = readGenerationSummary(material.generation_summary)
  const released = isMaterialReleased(material)
  const showWeek2UnlockBlueprint = released && isWeek1FreeUnlockEligible({
    material,
    submission: progress.submission,
    hasActivePaidSubscription: !needsPaidUnlock,
    hasAcceptedNextJob: false,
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
      {released && !progress.loading && !progress.failed && !progress.submission && (
        <FirstPacketHandoffCard
          started={progress.started}
          material={material}
          childName={childName}
          title={summary.title ?? '本週個人化英文教材'}
        />
      )}
      <div className="weekly-tools">
        <MaterialActions material={material} childName={childName} compact />
        {released && (
          <div className="child-share-row">
            <button
              type="button"
              className="button button-quiet button-sm"
              disabled={bindBusy}
              onClick={() => { void handleBindChildLine() }}
            >
              {bindBusy ? '準備綁定中…' : '孩子 LINE 綁定與通知'}
            </button>
            {bindState && (
              <span className="muted" role="status" style={{ fontSize: '0.85rem', wordBreak: 'break-word', display: 'inline-flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <span>{bindState.text}</span>
                {bindState.bindCode && (
                  <>
                    <strong style={{ fontSize: '1.05rem', letterSpacing: '0.12em', color: '#173f35' }}>
                      {bindState.bindCode.code}
                    </strong>
                    <span>有效至 {new Date(bindState.bindCode.expiresAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => { void handleCopyBindMessage() }}
                    >
                      複製綁定訊息給孩子
                    </button>
                    <a
                      className="text-link"
                      href={bindState.bindCode.lineShareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      用 LINE 傳給孩子 →
                    </a>
                  </>
                )}
                {bindState.type === 'bound' && (
                  <>
                    <button
                      type="button"
                      className="text-link"
                      disabled={bindBusy}
                      onClick={() => { void handleGenerateBindCode(true) }}
                    >
                      換綁手機（產生新 6 碼）
                    </button>
                    <a className="text-link" href={`/children/${material.child_id}`} onClick={handleInternalLink}>
                      管理孩子 LINE 綁定
                    </a>
                  </>
                )}
              </span>
            )}
          </div>
        )}
      </div>
      {released && (
        <ChildLearningOutcomeCard
          material={material}
          childName={childName}
          examSprint={examSprint}
        />
      )}
      {showWeek2UnlockBlueprint && progress.submission && (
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

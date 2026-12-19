import { useState } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { easings, durations } from '../motion/motion-tokens'
import type { ChildWithProfile } from '../../hooks/use-parent-data'
import { buildMaterialHistoryView, type Material } from '../../lib/materials'
import { handleInternalLink } from '../../app/use-route'
import { gradeStageLabel } from '../../lib/grade-stage'
import { getDeliveryViewModel } from '../../lib/delivery'
import { WeeklyLearningPanel } from './WeeklyLearningPanel'
import { PersonalizationSummary } from './PersonalizationSummary'
import { DeliveryStatus } from './DeliveryStatus'
import { MaterialHistory } from '../materials/MaterialHistory'
import { OwnedWeek1FastProgress } from '../materials/OwnedWeek1FastProgress'
import { LearningJourneyPanel } from './LearningJourneyPanel'
import { AssessmentRecommendation } from './AssessmentRecommendation'
import { ExamSprintEditor } from './ExamSprintEditor'
import { formatExamSprintBadge, getExamSprintState } from '../../lib/exam-sprint'
import { skipNextWeeklyGeneration } from '../../lib/children'
import { formatTaipeiDate } from '../../lib/delivery'
import { useEnrollmentState } from '../../lib/enrollment'

interface ChildCardProps {
  child: ChildWithProfile
  materials: Material[]
  onRefresh: () => void
  onLoadMoreMaterials: () => void
  hasMoreMaterials: boolean
  releasedMaterialCount: number
  loadingMoreMaterials: boolean
  defaultExpanded?: boolean
}

export function ChildCard({ child, materials, onRefresh, onLoadMoreMaterials, hasMoreMaterials, releasedMaterialCount, loadingMoreMaterials, defaultExpanded = false }: ChildCardProps) {
  const { state: enrollment } = useEnrollmentState()
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [examEditorOpen, setExamEditorOpen] = useState(false)
  const [skipBusy, setSkipBusy] = useState(false)
  const [skipNotice, setSkipNotice] = useState<string | null>(null)

  async function handleSkipWeek() {
    setSkipBusy(true)
    setSkipNotice(null)
    try {
      const result = await skipNextWeeklyGeneration(child.id)
      const nextDate = new Date(result.new_next_generation_at)
      setSkipNotice(`已暫停本週，下次將於 ${formatTaipeiDate(nextDate)} 準備新教材。`)
      onRefresh()
    } catch {
      setSkipNotice('目前無法暫停，請稍後再試。')
    } finally {
      setSkipBusy(false)
    }
  }
  const examSprint = getExamSprintState(child.upcoming_exam_date, child.upcoming_exam_label, child.upcoming_exam_scope)
  const examSprintBadge = formatExamSprintBadge(examSprint)
  const { latestMaterial, pastMaterials, futureMaterials, historyCount } = buildMaterialHistoryView(materials, releasedMaterialCount)
  const nextPreparedMaterial = futureMaterials[futureMaterials.length - 1] ?? null
  const delivery = getDeliveryViewModel(
    child,
    latestMaterial,
    nextPreparedMaterial,
    child.next_job_release_at,
    undefined,
    child.has_past_due_job,
    child.has_active_generation_failure,
    enrollment?.freePilotActive,
  )

  const reduceMotion = useReducedMotion()

  return (
    <motion.article
      initial={reduceMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: durations.cardExpansion, ease: easings.paperSettle }}
      className="child-dashboard-card"
    >
      <header className="child-card-header">
        <div className="child-card-identity">
          <div className="child-badge-group" style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="child-badge">{gradeStageLabel(child)}</span>
            {examSprintBadge && (
              <span className="exam-sprint-pill" role="status">{examSprintBadge}</span>
            )}
            {child.waitlist?.status === 'waiting' && (
              <span className="status-label status-waitlist" style={{ background: '#78350f', color: '#fde68a' }}>等候名單中</span>
            )}
            {child.waitlist?.status === 'released' && (
              <span className="status-label status-released" style={{ background: '#064e3b', color: '#a7f3d0' }}>名額已開放</span>
            )}
            {child.subscription?.foundingStatus === 'redeemed' && (
              <span className="status-label status-founder">創始 30</span>
            )}
            {child.subscription?.status === 'trialing' && (
              <span
                className="status-label status-trialing"
                style={
                  !child.subscription.currentPeriodEnd
                    ? { background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' }
                    : undefined
                }
              >
                {!child.subscription.currentPeriodEnd
                  ? '首份教材免費體驗'
                  : '體驗期'}
              </span>
            )}
            {child.subscription?.status === 'canceled' && (
              <span className="status-label status-canceled">已到期</span>
            )}
            {child.subscription?.status === 'active' && child.subscription.cancelAtPeriodEnd && (
              <span className="status-label status-paused">已取消續訂</span>
            )}
            {child.subscription?.status === 'active' && !child.subscription.cancelAtPeriodEnd && (
              <span className="status-label status-active">訂閱中</span>
            )}
          </div>
          <h2>{child.display_name} 的英文學習</h2>
          <p className="child-subtitle">
            {child.textbook_version ? `課本：${child.textbook_version}` : '自訂課本版本'}
          </p>
        </div>
        <div className="child-card-actions">
          <button
            className="child-card-toggle"
            type="button"
            aria-expanded={expanded}
            aria-controls={`child-card-content-${child.id}`}
            onClick={() => setExpanded((open) => !open)}
          >
            <span>{expanded ? '收起' : '展開本週內容'}</span>
            <span className={`toggle-arrow ${expanded ? 'expanded' : ''}`} aria-hidden="true">⌄</span>
          </button>
          <button
            className="button button-quiet button-sm"
            type="button"
            aria-expanded={examEditorOpen}
            onClick={() => setExamEditorOpen((open) => !open)}
          >
            {examSprint.hasExamDate ? '🔥 段考設定' : '🔥 快段考了？'}
          </button>
          <a className="button button-secondary button-sm" href={`/children/${child.id}`} onClick={handleInternalLink}>
            學習資料
          </a>
          <a className="button button-quiet button-sm" href={`/children/${child.id}/edit`} onClick={handleInternalLink}>
            編輯資料
          </a>
        </div>
      </header>

      {examEditorOpen && (
        <ExamSprintEditor
          child={child}
          onSaved={onRefresh}
          onClose={() => setExamEditorOpen(false)}
        />
      )}

      <AnimatePresence initial={false}>
        {expanded && (latestMaterial ? (
          <motion.div
            id={`child-card-content-${child.id}`}
            className="child-card-body"
            initial={reduceMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reduceMotion ? { opacity: 0, height: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: durations.cardExpansion, ease: easings.disclosure }}
          >
          <WeeklyLearningPanel
            material={latestMaterial}
            childName={child.display_name}
            examSprint={examSprint.active && examSprint.daysUntil !== null ? {
              active: true,
              daysUntil: examSprint.daysUntil,
              label: examSprint.label,
              scope: examSprint.scope,
            } : null}
            onFeedbackSaved={onRefresh}
          />
          <p className="muted">每週新教材完成後，會同步更新在這裡，並寄送通知至你的登入 Email。</p>

          <div className="dashboard-support">
            <PersonalizationSummary material={latestMaterial} />
            <DeliveryStatus delivery={delivery} />
            {child.next_generation_at && child.subscription?.status !== 'canceled' && (
              <div style={{ marginTop: '0.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  type="button"
                  className="button button-quiet button-sm"
                  disabled={skipBusy}
                  onClick={() => { void handleSkipWeek() }}
                >
                  {skipBusy ? '處理中…' : '本週先暫停一次'}
                </button>
                {skipNotice && <span className="muted" role="status" style={{ fontSize: '0.85rem' }}>{skipNotice}</span>}
              </div>
            )}
          </div>

          <LearningJourneyPanel childId={child.id} />
          <AssessmentRecommendation childId={child.id} childName={child.display_name} />

          <div className="history-toggle-section">
            <a className="text-link" href={`/children/${child.id}/materials`} onClick={handleInternalLink}>查看 {child.display_name} 的所有教材 →</a>
            <button
              className="button-link text-link history-toggle-btn"
              type="button"
              disabled={historyCount === 0}
              aria-expanded={historyOpen}
              aria-label={historyCount === 0 ? '目前沒有過往教材' : historyOpen ? '收起過往教材' : `查看過往教材，共 ${historyCount} 筆`}
              data-history-label={historyCount === 0 ? '過往教材：目前還沒有' : historyOpen ? '收起過往教材' : `查看過往教材（${historyCount} 筆）`}
              onClick={() => setHistoryOpen((prev) => !prev)}
            >
              <span>{historyOpen ? '收起過往教材' : `查看過往教材 (${historyCount} 份)`}</span>
              {historyCount > 0 && <span className={`toggle-arrow ${historyOpen ? 'expanded' : ''}`}>▼</span>}
            </button>

            <AnimatePresence>
              {historyOpen && (
                <motion.div
                  initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={reduceMotion ? { opacity: 0, height: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: durations.cardExpansion, ease: easings.disclosure }}
                  className="history-content-wrapper"
                >
                  <MaterialHistory materials={pastMaterials} childName={child.display_name} onFeedbackSaved={onRefresh} hasMore={hasMoreMaterials} loadingMore={loadingMoreMaterials} onLoadMore={onLoadMoreMaterials} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          </motion.div>
        ) : (
          <motion.div
            id={`child-card-content-${child.id}`}
            className="child-card-body empty-child-body"
            initial={reduceMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reduceMotion ? { opacity: 0, height: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: durations.cardExpansion, ease: easings.disclosure }}
          >
          <div className="dashboard-support">
            {child.waitlist?.status === 'waiting' ? (
              <section className="empty-state">
                <h2>學習檔案已建立（等候開放中）</h2>
                <p>目前系統名額等候中，我們不會收取任何費用。當名額開放時，系統會立即以 Email 通知您，屆時再決定是否啟用訂閱。</p>
              </section>
            ) : child.waitlist?.status === 'released' ? (
              <section className="empty-state" style={{ borderColor: '#059669', borderStyle: 'solid', borderRadius: '16px', background: '#064e3b15' }}>
                <h2 style={{ color: '#047857' }}>🎉 學習名額已為孩子開放！</h2>
                <p>系統已為 {child.display_name} 保留專屬名額，請前往訂閱頁面完成方案選擇與啟用。</p>
                <div style={{ marginTop: '12px' }}>
                  <a className="button button-primary button-sm" href={`/billing?childId=${child.id}`} onClick={handleInternalLink}>
                    立即前往啟用訂閱
                  </a>
                </div>
              </section>
            ) : nextPreparedMaterial ? (
              <section className="empty-state generation-progress generation-progress-ready">
                <div className="generation-progress-heading">
                  <span className="progress-check progress-check-large">✓</span>
                  <div>
                    <h2>第一份教材已準備完成</h2>
                    <p>第一份教材已完成，正在同步到孩子的教材區。</p>
                  </div>
                </div>
              </section>
            ) : (
              <section className="empty-state generation-progress">
                <OwnedWeek1FastProgress childId={child.id} onReady={onRefresh} />
                <p className="muted">可以留在這裡看進度，也可以先去做別的事；完成後會同步更新教材區並寄送通知。</p>
              </section>
            )}
            {!child.waitlist || child.waitlist.status === 'converted' ? (
              <DeliveryStatus delivery={delivery} />
            ) : null}
            <AssessmentRecommendation childId={child.id} childName={child.display_name} />
          </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.article>
  )
}

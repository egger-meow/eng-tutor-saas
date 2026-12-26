import type { StudyDeskMaterialSummary } from '../../lib/study-desk-api'

export interface StudyDeskHeroCardProps {
  childDisplayName: string
  currentWeek: StudyDeskMaterialSummary
  hasPastWeeks: boolean
  homeworkSubmitted?: boolean
  onOpenMaterial: (materialId: string, hash?: string) => void
  onOpenPastMaterials?: () => void
}

function computeProgressPct(item: StudyDeskMaterialSummary): number {
  if (item.submitted_at) return 100
  if (item.total_question_count <= 0) return 0
  return Math.min(100, Math.round((item.draft_answered_count / item.total_question_count) * 100))
}

export function StudyDeskHeroCard({
  childDisplayName,
  currentWeek,
  hasPastWeeks,
  homeworkSubmitted = false,
  onOpenMaterial,
  onOpenPastMaterials,
}: StudyDeskHeroCardProps) {
  const isMainSubmitted = Boolean(currentWeek.submitted_at)
  const isStarted = currentWeek.draft_answered_count > 0
  const readingDone = isMainSubmitted || currentWeek.draft_answered_count >= 2
  const practiceDone = isMainSubmitted
  const reviewDone = homeworkSubmitted

  const pct = computeProgressPct(currentWeek)

  let primaryCtaLabel = '開始今天的 10 分鐘'
  let primaryHash: string | undefined
  if (isMainSubmitted && !reviewDone) {
    primaryCtaLabel = '看看作答解析'
    primaryHash = '#results'
  } else if (isMainSubmitted && reviewDone) {
    primaryCtaLabel = '複習這份教材'
    primaryHash = '#results'
  } else if (isStarted) {
    primaryCtaLabel = '繼續上次的地方'
  }

  return (
    <section className="study-desk-hero" aria-label="本週教材">
      <div className="study-desk-hero-greeting">
        <p className="study-desk-hello">嗨，{childDisplayName} 👋</p>
        <p className="study-desk-nudge">
          {isMainSubmitted ? '這週主課已經完成了 ✓' : '今天先花 10 分鐘就好'}
        </p>
      </div>

      <div className="study-desk-hero-meta">
        <span className="study-desk-week-pill">Week {currentWeek.week_number}</span>
        <span className={`study-desk-status-pill ${isMainSubmitted ? 'done' : ''}`}>
          {isMainSubmitted ? '主課已完成 ✓' : isStarted ? '作答中' : '尚未開始'}
        </span>
      </div>

      <h2>{currentWeek.title}</h2>

      {currentWeek.total_question_count > 0 && (
        <div className="study-desk-progress">
          <div className="study-desk-progress-label">
            <span>作答進度</span>
            <strong>
              {isMainSubmitted
                ? `${currentWeek.total_question_count} / ${currentWeek.total_question_count} 題已完成`
                : `已寫 ${currentWeek.draft_answered_count} / ${currentWeek.total_question_count} 題`}
            </strong>
          </div>
          <div className="study-desk-progress-track" aria-hidden="true">
            <div className="study-desk-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      <ul className="study-desk-stage-checklist" aria-label="學習步驟">
        <li className={readingDone ? 'is-done' : !isStarted ? 'is-current' : ''}>
          <span aria-hidden="true">{readingDone ? '✓' : '●'}</span>
          <span>讀懂文章</span>
        </li>
        <li className={practiceDone ? 'is-done' : readingDone && !isMainSubmitted ? 'is-current' : ''}>
          <span aria-hidden="true">{practiceDone ? '✓' : readingDone ? '●' : '○'}</span>
          <span>接著練習英文</span>
        </li>
        <li className={reviewDone ? 'is-done' : isMainSubmitted ? 'is-current' : ''}>
          <span aria-hidden="true">{reviewDone ? '✓' : isMainSubmitted ? '●' : '○'}</span>
          <span>明天再複習</span>
        </li>
      </ul>

      <div className="study-desk-hero-actions">
        <button
          type="button"
          className="button button-primary"
          onClick={() => onOpenMaterial(currentWeek.material_id, primaryHash)}
        >
          {primaryCtaLabel} →
        </button>
      </div>

      {(isMainSubmitted || hasPastWeeks) && (
        <div className="study-desk-secondary-links">
          {isMainSubmitted && (
            <button
              type="button"
              className="text-link"
              onClick={() => onOpenMaterial(currentWeek.material_id, '#results')}
            >
              查看作答與解析 →
            </button>
          )}
          {hasPastWeeks && onOpenPastMaterials && (
            <button
              type="button"
              className="text-link"
              onClick={onOpenPastMaterials}
            >
              過去的教材 →
            </button>
          )}
        </div>
      )}
    </section>
  )
}

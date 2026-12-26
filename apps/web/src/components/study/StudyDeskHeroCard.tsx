import type { StudyDeskMaterialSummary } from '../../lib/study-desk-api'

export interface StudyDeskHeroCardProps {
  childDisplayName: string
  currentWeek: StudyDeskMaterialSummary
  hasPastWeeks: boolean
  revealResults?: boolean
  homeworkSubmitted?: boolean
  now?: Date
  onOpenMaterial: (materialId: string, hash?: string) => void
  onOpenPastMaterials?: () => void
}

function taipeiDateKey(value: Date | string): string {
  const d = typeof value === 'string' ? new Date(value) : value
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

export function isNextTaipeiDay(submittedAt: string | null, now = new Date()): boolean {
  if (!submittedAt) return false
  return taipeiDateKey(now) > taipeiDateKey(submittedAt)
}

function computeProgressPct(
  item: StudyDeskMaterialSummary,
  homeworkSubmitted: boolean,
  hasHomework: boolean,
): number {
  if (item.submitted_at) {
    if (!hasHomework || homeworkSubmitted) return 100
    const hwTotal = item.homework_question_count ?? 0
    const hwAnswered = item.homework_answered_count ?? 0
    const hwRatio = hwTotal > 0 ? Math.min(1, hwAnswered / hwTotal) : 0
    return Math.round(75 + hwRatio * 20)
  }
  if (item.total_question_count <= 0) return 0
  return Math.min(95, Math.round((item.draft_answered_count / item.total_question_count) * 100))
}

export function StudyDeskHeroCard({
  childDisplayName,
  currentWeek,
  hasPastWeeks,
  revealResults = true,
  homeworkSubmitted: homeworkSubmittedProp,
  now,
  onOpenMaterial,
  onOpenPastMaterials,
}: StudyDeskHeroCardProps) {
  const isMainSubmitted = Boolean(currentWeek.submitted_at)
  const isStarted = currentWeek.draft_answered_count > 0
  const readingDone = isMainSubmitted || currentWeek.draft_answered_count >= 2
  const practiceDone = isMainSubmitted
  const reviewDone = homeworkSubmittedProp ?? Boolean(currentWeek.homework_submitted_at)
  const hwTotal = currentWeek.homework_question_count ?? 0
  const hwAnswered = currentWeek.homework_answered_count ?? 0
  const partialReview = reviewDone && hwAnswered < hwTotal
  const hasHomework = hwTotal > 0 || reviewDone
  const nextDay = isNextTaipeiDay(currentWeek.submitted_at, now)
  const isNewWeekReady = !isMainSubmitted && !isStarted && (hasPastWeeks || currentWeek.week_number > 1)

  const pct = computeProgressPct(currentWeek, reviewDone, hasHomework)

  let primaryCtaLabel = '開始今天的 10 分鐘'
  let primaryHash: string | undefined
  if (isMainSubmitted && reviewDone) {
    primaryCtaLabel = '看看這週學會了什麼'
    primaryHash = '#results'
  } else if (isMainSubmitted && hasHomework && !reviewDone && nextDay) {
    primaryCtaLabel = '開始 3 分鐘複習'
    primaryHash = '#stage-3'
  } else if (isMainSubmitted) {
    primaryCtaLabel = '看看哪裡可以更好'
    primaryHash = '#results'
  } else if (isStarted) {
    primaryCtaLabel = '繼續上次的地方'
  } else if (isNewWeekReady) {
    primaryCtaLabel = '開始新的故事'
  }

  if (primaryHash === '#results' && !revealResults) primaryCtaLabel = '查看交卷紀錄'

  let nudgeText = '今天先花 10 分鐘就好'
  if (isMainSubmitted && reviewDone) {
    nudgeText = partialReview ? '主課已完成，複習已部分送出。' : '這週主課與複習都完成了 ✓'
  } else if (isMainSubmitted && hasHomework && nextDay) {
    nudgeText = '今天花 3 分鐘，試試看還記得多少！'
  } else if (isMainSubmitted) {
    nudgeText = '這週主課已經完成了 ✓'
  } else if (isNewWeekReady) {
    nudgeText = '新的每週故事準備好了 ✨'
  }

  let statusPillLabel = '尚未開始'
  if (isMainSubmitted && (!hasHomework || reviewDone)) {
    statusPillLabel = partialReview ? '複習已部分送出' : '本週已完成 ✓'
  } else if (isMainSubmitted) {
    statusPillLabel = hwAnswered > 0 && hwTotal > 0
      ? `複習作答中（${hwAnswered}/${hwTotal} 題）`
      : '主課已完成 · 待複習'
  } else if (isStarted) {
    statusPillLabel = '作答中'
  }

  return (
    <section className="study-desk-hero" aria-label="本週教材">
      <div className="study-desk-hero-greeting">
        <p className="study-desk-hello">嗨，{childDisplayName} 👋</p>
        <p className="study-desk-nudge">{nudgeText}</p>
      </div>

      <div className="study-desk-hero-meta">
        <span className="study-desk-week-pill">Week {currentWeek.week_number}</span>
        <span className={`study-desk-status-pill ${isMainSubmitted && (!hasHomework || reviewDone) ? 'done' : ''}`}>
          {statusPillLabel}
        </span>
      </div>

      <h2>{currentWeek.title}</h2>

      {(currentWeek.total_question_count > 0 || hwTotal > 0) && (
        <div className="study-desk-progress">
          <div className="study-desk-progress-label">
            <span>{isMainSubmitted && hasHomework ? '複習進度' : '作答進度'}</span>
            <strong>
              {isMainSubmitted && reviewDone
                ? (hwTotal > 0 ? `隔天複習已送出 ${hwAnswered} / ${hwTotal} 題` : '本週學習已完成')
                : isMainSubmitted && hasHomework
                  ? `隔天複習已寫 ${hwAnswered} / ${hwTotal} 題`
                  : isMainSubmitted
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
        {hasHomework && <li className={reviewDone ? 'is-done' : isMainSubmitted ? 'is-current' : ''}>
          <span aria-hidden="true">{reviewDone ? '✓' : isMainSubmitted ? '●' : '○'}</span>
          <span>{reviewDone ? '複習已送出' : nextDay ? '今天來複習' : '明天再複習'}</span>
        </li>}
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
          {isMainSubmitted && hasHomework && !reviewDone && primaryHash !== '#stage-3' && (
            <button
              type="button"
              className="text-link"
              onClick={() => onOpenMaterial(currentWeek.material_id, '#stage-3')}
            >
              先做 3 分鐘複習 →
            </button>
          )}
          {isMainSubmitted && primaryHash !== '#results' && (
            <button
              type="button"
              className="text-link"
              onClick={() => onOpenMaterial(currentWeek.material_id, '#results')}
            >
              {revealResults ? '查看作答與解析' : '查看交卷紀錄'} →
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

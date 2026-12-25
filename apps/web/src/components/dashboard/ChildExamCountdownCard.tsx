import { useEffect, useState } from 'react'
import { navigate } from '../../app/use-route'
import { updateChildExamSprint, type Child } from '../../lib/children'
import {
  loadChildSchoolState,
  resolveEffectiveExamSchedule,
  type ChildSchoolLoadedState,
} from '../../lib/child-school'

export function ChildExamCountdownCard({
  child,
  onRefresh,
  now,
}: {
  child: Child
  onRefresh?: () => void
  now?: Date
}) {
  const [schoolState, setSchoolState] = useState<ChildSchoolLoadedState | null>(null)
  const [editing, setEditing] = useState(false)
  const [examDate, setExamDate] = useState(child.upcoming_exam_date ?? '')
  const [examLabel, setExamLabel] = useState(child.upcoming_exam_label ?? '')
  const [examScope, setExamScope] = useState(child.upcoming_exam_scope ?? '')
  const [postExamNote, setPostExamNote] = useState('')
  const [postExamSaved, setPostExamSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setExamDate(child.upcoming_exam_date ?? '')
    setExamLabel(child.upcoming_exam_label ?? '')
    setExamScope(child.upcoming_exam_scope ?? '')
  }, [child.upcoming_exam_date, child.upcoming_exam_label, child.upcoming_exam_scope])

  useEffect(() => {
    let cancelled = false
    void loadChildSchoolState(child.id, child.grade)
      .then((loaded) => {
        if (!cancelled) setSchoolState(loaded)
      })
      .catch(() => {
        // Keep manual fallback when school tables are unavailable
      })
    return () => {
      cancelled = true
    }
  }, [child.id, child.grade])

  const schedule = resolveEffectiveExamSchedule(
    schoolState?.exams ?? [],
    schoolState?.confirmations ?? [],
    {
      upcoming_exam_date: child.upcoming_exam_date,
      upcoming_exam_label: child.upcoming_exam_label,
      upcoming_exam_scope: child.upcoming_exam_scope,
    },
    now,
  )

  async function handleSaveManual(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await updateChildExamSprint(child.id, {
        upcoming_exam_date: examDate || null,
        upcoming_exam_label: examLabel || null,
        upcoming_exam_scope: examScope || null,
      })
      setEditing(false)
      onRefresh?.()
    } catch {
      setError('目前無法更新段考設定，請稍後再試。')
    } finally {
      setBusy(false)
    }
  }

  function handlePostExamSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!postExamNote.trim()) return
    setPostExamSaved(true)
  }

  return (
    <section
      className="panel"
      aria-label={`${child.display_name} 段考倒數與學校進度`}
      style={{ marginTop: '0.85rem', padding: '1rem 1.15rem' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div>
          <p className="overline" style={{ marginBottom: '0.2rem' }}>段考倒數與進度</p>
          {schedule.source !== 'none' && schedule.daysUntil !== null ? (
            <>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>
                {schedule.examLabel} · {schedule.daysUntil === 0 ? '就是今天' : `倒數 ${schedule.daysUntil} 天`}
              </h3>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.88rem', color: 'var(--color-ink-muted, #57534e)' }}>
                日期：{schedule.englishExamDate
                  ? `${schedule.englishExamDate}（英文科）`
                  : schedule.startDate === schedule.endDate
                    ? schedule.startDate
                    : `${schedule.startDate}～${schedule.endDate}`}
                {schedule.scopeText ? ` · 範圍：${schedule.scopeText}` : ' · 範圍：尚未指定'}
                {' · '}
                <span>{schedule.source === 'school_confirmed' ? '來源：學校公告（已確認）' : '來源：家長手動設定'}</span>
              </p>
            </>
          ) : (
            <>
              <h3 style={{ margin: 0, fontSize: '1rem' }}>尚未設定下次段考時間</h3>
              <p style={{ margin: '0.3rem 0 0', fontSize: '0.88rem', color: 'var(--color-ink-muted, #57534e)' }}>
                選擇學校或手動填寫段考日期後，考前 14 天會自動進入段考衝刺模式。
              </p>
            </>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => navigate(`/children/${child.id}`)}
          >
            學校與課本設定
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => setEditing((prev) => !prev)}
          >
            {editing ? '收起手動設定' : '手動設定段考'}
          </button>
        </div>
      </div>

      {schedule.inSprintWindow && (
        <div
          role="status"
          style={{
            marginTop: '0.75rem',
            padding: '0.6rem 0.85rem',
            borderRadius: '6px',
            background: 'rgba(180, 83, 9, 0.08)',
            color: '#92400e',
            fontSize: '0.9rem',
            fontWeight: 600,
          }}
        >
          🔥 段考衝刺模式進行中：教材將優先強化段考範圍與近期弱點
        </div>
      )}

      {schedule.hasPendingChanges && (
        <div
          role="status"
          style={{
            marginTop: '0.75rem',
            padding: '0.65rem 0.85rem',
            borderRadius: '6px',
            background: 'rgba(3, 105, 161, 0.08)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: '0.88rem' }}>
            學校有新的段考時間或範圍待確認，確認後才會套用到教材。
          </span>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => navigate(`/children/${child.id}`)}
          >
            前往確認異動
          </button>
        </div>
      )}

      {schedule.recentlyEndedExam && !postExamSaved && (
        <form
          onSubmit={handlePostExamSubmit}
          style={{
            marginTop: '0.75rem',
            padding: '0.75rem',
            borderRadius: '6px',
            border: '1px solid var(--color-border, #e7e5e4)',
            display: 'grid',
            gap: '0.5rem',
          }}
        >
          <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>
            {schedule.recentlyEndedExam.examLabel}剛結束（選填）：這次哪個單元或題型比較吃力？
          </span>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <input
              type="text"
              aria-label="考後回饋（選填）"
              placeholder="例如：過去進行式判斷、克漏字時間不夠"
              value={postExamNote}
              onChange={(e) => setPostExamNote(e.target.value)}
              style={{ flex: '1 1 220px' }}
            />
            <button type="submit" className="button button-secondary">
              記下考後觀察
            </button>
          </div>
        </form>
      )}

      {postExamSaved && (
        <p role="status" style={{ marginTop: '0.65rem', fontSize: '0.88rem', color: 'var(--color-action, #166534)' }}>
          已記下考後觀察，接下來的教材會恢復一般進度並持續補強。
        </p>
      )}

      {editing && (
        <form
          onSubmit={(e) => void handleSaveManual(e)}
          style={{
            marginTop: '0.85rem',
            paddingTop: '0.85rem',
            borderTop: '1px solid var(--color-border, #e7e5e4)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: '0.65rem',
          }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <span>段考名稱</span>
            <input
              aria-label="段考名稱"
              placeholder="例如：第二次段考"
              value={examLabel}
              onChange={(e) => setExamLabel(e.target.value)}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <span>段考日期</span>
            <input
              type="date"
              aria-label="段考日期"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <span>英文範圍（選填）</span>
            <input
              aria-label="英文範圍"
              placeholder="例如：U3-U4"
              value={examScope}
              onChange={(e) => setExamScope(e.target.value)}
            />
          </label>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button type="submit" className="button" disabled={busy}>
              儲存段考設定
            </button>
          </div>
          {error && <p role="alert" style={{ gridColumn: '1 / -1', color: '#b91c1c', margin: 0 }}>{error}</p>}
        </form>
      )}
    </section>
  )
}

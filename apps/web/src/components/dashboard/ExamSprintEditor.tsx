import { useState, type FormEvent } from 'react'
import { updateChildExamSprint, type Child } from '../../lib/children'

interface ExamSprintEditorProps {
  child: Pick<Child, 'id' | 'display_name' | 'upcoming_exam_date' | 'upcoming_exam_label' | 'upcoming_exam_scope'>
  onSaved: () => void
  onClose: () => void
}

export function ExamSprintEditor({ child, onSaved, onClose }: ExamSprintEditorProps) {
  const [examDate, setExamDate] = useState(child.upcoming_exam_date ?? '')
  const [examLabel, setExamLabel] = useState(child.upcoming_exam_label ?? '')
  const [examScope, setExamScope] = useState(child.upcoming_exam_scope ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await updateChildExamSprint(child.id, {
        upcoming_exam_date: examDate.trim() || null,
        upcoming_exam_label: examLabel.trim() || null,
        upcoming_exam_scope: examScope.trim() || null,
      })
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存段考日期失敗，請稍後再試。')
    } finally {
      setSaving(false)
    }
  }

  async function handleClear() {
    setSaving(true)
    setError('')
    try {
      await updateChildExamSprint(child.id, {
        upcoming_exam_date: null,
        upcoming_exam_label: null,
        upcoming_exam_scope: null,
      })
      setExamDate('')
      setExamLabel('')
      setExamScope('')
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '清除段考設定失敗，請稍後再試。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="exam-sprint-editor" onSubmit={handleSubmit}>
      <div className="exam-sprint-editor-header">
        <div>
          <p className="overline">段考衝刺模式</p>
          <h3>設定 {child.display_name} 的下次段考</h3>
        </div>
        <button type="button" className="button button-quiet button-sm" onClick={onClose}>
          關閉
        </button>
      </div>
      <p className="muted" style={{ margin: '0.25rem 0 0.75rem', fontSize: '0.88rem' }}>
        距離段考 <strong>14 天內</strong>，系統會自動切換成考前衝刺重點，優先安排錯題複習與範圍練習。
      </p>

      <div className="exam-sprint-editor-grid">
        <label>
          <span>考試日期</span>
          <input
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            required
          />
        </label>
        <label>
          <span>考試名稱（選填）</span>
          <input
            type="text"
            placeholder="例如：第二次段考"
            value={examLabel}
            maxLength={40}
            onChange={(e) => setExamLabel(e.target.value)}
          />
        </label>
      </div>
      <label style={{ marginTop: '0.6rem' }}>
        <span>本次考試範圍（選填）</span>
        <input
          type="text"
          placeholder="例如：L3-L4 比較級、間接問句"
          value={examScope}
          maxLength={120}
          onChange={(e) => setExamScope(e.target.value)}
        />
      </label>

      {error && <p className="notice notice-error" role="alert">{error}</p>}

      <div className="exam-sprint-editor-actions">
        <button type="submit" className="button button-primary button-sm" disabled={saving}>
          {saving ? '儲存中…' : '儲存段考設定'}
        </button>
        {child.upcoming_exam_date && (
          <button type="button" className="button button-secondary button-sm" disabled={saving} onClick={handleClear}>
            清除設定
          </button>
        )}
      </div>
    </form>
  )
}

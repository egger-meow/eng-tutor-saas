import { useState } from 'react'
import { saveStudentParentFeedback } from '../../../lib/student-material-api'

type DifficultyFeel = 'easy' | 'just_right' | 'hard'
type NextTopicWish = 'keep_interest' | 'try_new' | 'exam_sprint'

const DIFFICULTY_OPTIONS: Array<{ key: DifficultyFeel; label: string; score: number }> = [
  { key: 'easy', label: '太簡單', score: 1 },
  { key: 'just_right', label: '剛剛好', score: 3 },
  { key: 'hard', label: '有點難', score: 5 },
]

const TOPIC_OPTIONS: Array<{ key: NextTopicWish; label: string; note: string }> = [
  { key: 'keep_interest', label: '延續原本興趣', note: '下一份許願：延續原本喜歡的主題' },
  { key: 'try_new', label: '換個新主題', note: '下一份許願：想換一個新的主題試試看' },
  { key: 'exam_sprint', label: '🔥 快段考了', note: '下一份許願：想加強段考準備與複習' },
]

export interface NextPacketWishCardProps {
  materialId: string
  answeredRatio: number
  onWishSaved?: () => void
}

export function NextPacketWishCard({
  materialId,
  answeredRatio,
  onWishSaved,
}: NextPacketWishCardProps) {
  const [feel, setFeel] = useState<DifficultyFeel | null>(null)
  const [topicWish, setTopicWish] = useState<NextTopicWish | null>(null)
  const [customWish, setCustomWish] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const canSubmit = Boolean(feel || topicWish || customWish.trim())

  async function handleSave() {
    if (!canSubmit || saving) return
    setSaving(true)
    setError('')
    try {
      const difficulty = DIFFICULTY_OPTIONS.find((item) => item.key === feel)?.score ?? 3
      const topicNote = TOPIC_OPTIONS.find((item) => item.key === topicWish)?.note ?? ''
      const customNote = customWish.trim()
      const childComments = [topicNote, customNote].filter(Boolean).join('；')
      const clampedRate = Math.min(100, Math.max(0, Math.round(answeredRatio * 100)))

      await saveStudentParentFeedback(materialId, {
        difficulty,
        completionRate: clampedRate,
        weakArea: null,
        comments: '',
        childComments,
      })
      setSaved(true)
      onWishSaved?.()
    } catch {
      setError('許願暫時沒有存成功，請稍後再試一次。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="next-packet-wish-card" aria-label="下份教材許願卡">
      <div className="wish-card-header">
        <p className="overline">下份教材許願卡</p>
        <h3>告訴我們這份感覺如何，下一份幫你更貼近！</h3>
      </div>

      {saved ? (
        <p className="wish-card-saved" role="status">
          ✓ 收到你的許願了！系統會把你的偏好記進下次教材安排裡。
        </p>
      ) : (
        <>
          <div className="wish-group">
            <span className="wish-group-label">這份對你來說：</span>
            <div className="wish-chip-row" role="group" aria-label="教材難度感受">
              {DIFFICULTY_OPTIONS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  className={`wish-chip${feel === option.key ? ' is-selected' : ''}`}
                  aria-pressed={feel === option.key}
                  onClick={() => setFeel(option.key)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="wish-group">
            <span className="wish-group-label">下一份想讀：</span>
            <div className="wish-chip-row" role="group" aria-label="下份主題許願">
              {TOPIC_OPTIONS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  className={`wish-chip${topicWish === option.key ? ' is-selected' : ''}`}
                  aria-pressed={topicWish === option.key}
                  onClick={() => setTopicWish(option.key)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <label className="wish-custom-input">
            <span>有特別想看的主題嗎？（選填）</span>
            <input
              type="text"
              maxLength={120}
              placeholder="例如：棒球經典賽、寶可夢、AI 機器人…"
              value={customWish}
              onChange={(e) => setCustomWish(e.target.value)}
            />
          </label>

          {error && <p className="notice notice-error" role="alert">{error}</p>}

          <div className="wish-card-actions">
            <button
              type="button"
              className="button button-primary button-sm"
              disabled={!canSubmit || saving}
              onClick={() => void handleSave()}
            >
              {saving ? '儲存許願中…' : '送出下份許願'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

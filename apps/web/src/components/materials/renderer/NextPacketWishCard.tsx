import { useState } from 'react'
import type { ChildMaterialReflection } from '../../../lib/student-material-api'

export type DifficultyFeel = 'easy' | 'just_right' | 'hard'
export type NextTopicWish = 'keep_interest' | 'try_new' | 'exam_sprint' | 'custom'

const DIFFICULTY_OPTIONS: Array<{ key: DifficultyFeel; label: string }> = [
  { key: 'easy', label: '太簡單' },
  { key: 'just_right', label: '剛剛好' },
  { key: 'hard', label: '有點難' },
]

const TOPIC_OPTIONS: Array<{ key: NextTopicWish; label: string }> = [
  { key: 'keep_interest', label: '類似的' },
  { key: 'try_new', label: '換個主題' },
  { key: 'custom', label: '我有想法' },
]

export interface NextPacketWishCardProps {
  initialReflection?: ChildMaterialReflection | null
  onSave?: (input: {
    difficultyFeel: DifficultyFeel | null
    nextTopicWish: NextTopicWish | null
    customTopicNote: string | null
  }) => Promise<unknown> | void
  disabled?: boolean
}

export function NextPacketWishCard({ initialReflection, onSave, disabled = false }: NextPacketWishCardProps) {
  const [feel, setFeel] = useState<DifficultyFeel | null>(initialReflection?.difficulty_feel ?? null)
  const [topicWish, setTopicWish] = useState<NextTopicWish | null>(initialReflection?.next_topic_wish ?? null)
  const [customWish, setCustomWish] = useState(initialReflection?.custom_topic_note ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(Boolean(initialReflection))
  const [saveError, setSaveError] = useState('')

  async function persist(
    nextFeel: DifficultyFeel | null,
    nextWish: NextTopicWish | null,
    nextNote: string | null,
  ) {
    if (!onSave || disabled) return
    setSaving(true)
    setSaveError('')
    try {
      await onSave({
        difficultyFeel: nextFeel,
        nextTopicWish: nextWish,
        customTopicNote: nextWish === 'custom' ? (nextNote?.trim() || null) : null,
      })
      setSaved(true)
    } catch {
      setSaveError('暫時沒有存到，再點一次就好。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="next-packet-wish-card" aria-label="孩子學習感受與下次想讀">
      <div className="wish-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
        <div>
          <p className="overline">給自己的小紀錄（選填）</p>
          <h3>這次的難度如何？</h3>
        </div>
        {saved && !saving && <span className="muted" role="status" style={{ fontSize: '0.85rem' }}>✓ 已記下</span>}
        {saving && <span className="muted" role="status" style={{ fontSize: '0.85rem' }}>儲存中…</span>}
      </div>

      <div className="wish-group">
        <div className="wish-chip-row" role="group" aria-label="這次的難度如何">
          {DIFFICULTY_OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              disabled={disabled || saving}
              className={`wish-chip${feel === option.key ? ' is-selected' : ''}`}
              aria-pressed={feel === option.key}
              onClick={() => {
                const next = feel === option.key ? null : option.key
                setFeel(next)
                void persist(next, topicWish, customWish)
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="wish-group">
        <span className="wish-group-label">下次想讀什麼？</span>
        <div className="wish-chip-row" role="group" aria-label="下次想讀什麼">
          {TOPIC_OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              disabled={disabled || saving}
              className={`wish-chip${topicWish === option.key ? ' is-selected' : ''}`}
              aria-pressed={topicWish === option.key}
              onClick={() => {
                const next = topicWish === option.key ? null : option.key
                setTopicWish(next)
                if (next !== 'custom') {
                  void persist(feel, next, null)
                }
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {topicWish === 'custom' && (
        <div className="wish-custom-input" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            type="text"
            maxLength={120}
            aria-label="我有想法，想看的主題"
            placeholder="例如：Minecraft、棒球經典賽、AI 機器人…"
            value={customWish}
            disabled={disabled || saving}
            onChange={(e) => setCustomWish(e.target.value)}
          />
          <button
            type="button"
            className="button button-secondary button-sm"
            disabled={disabled || saving || !customWish.trim()}
            onClick={() => void persist(feel, 'custom', customWish)}
          >
            記下來
          </button>
        </div>
      )}

      {saveError && <p className="notice notice-error" role="alert" style={{ marginTop: '0.5rem' }}>{saveError}</p>}
    </section>
  )
}

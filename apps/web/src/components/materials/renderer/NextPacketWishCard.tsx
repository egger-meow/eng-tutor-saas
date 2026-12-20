import { useState } from 'react'

type DifficultyFeel = 'easy' | 'just_right' | 'hard'
type NextTopicWish = 'keep_interest' | 'try_new' | 'exam_sprint'

const DIFFICULTY_OPTIONS: Array<{ key: DifficultyFeel; label: string }> = [
  { key: 'easy', label: '太簡單' },
  { key: 'just_right', label: '剛剛好' },
  { key: 'hard', label: '有點難' },
]

const TOPIC_OPTIONS: Array<{ key: NextTopicWish; label: string; note: string }> = [
  { key: 'keep_interest', label: '延續原本興趣', note: '下一份許願：延續原本喜歡的主題' },
  { key: 'try_new', label: '換個新主題', note: '下一份許願：想換一個新的主題試試看' },
  { key: 'exam_sprint', label: '快段考了', note: '下一份許願：想加強段考準備與複習' },
]

export interface NextPacketWishCardProps {
  onReview: (wish: string) => void
  disabled: boolean
  pending: boolean
}

export function NextPacketWishCard({ onReview, disabled, pending }: NextPacketWishCardProps) {
  const [feel, setFeel] = useState<DifficultyFeel | null>(null)
  const [topicWish, setTopicWish] = useState<NextTopicWish | null>(null)
  const [customWish, setCustomWish] = useState('')
  const difficulty = DIFFICULTY_OPTIONS.find(item => item.key === feel)?.label
  const topic = TOPIC_OPTIONS.find(item => item.key === topicWish)?.note
  const wish = [
    difficulty && `孩子覺得這份${difficulty}`,
    topic,
    customWish.trim() && `想看的主題：${customWish.trim()}`,
  ].filter(Boolean).join('；')

  return (
    <section className="next-packet-wish-card" aria-label="下份教材許願卡">
      <div className="wish-card-header">
        <p className="overline">下份教材許願卡</p>
        <h3>下次，想讀什麼？</h3>
      </div>
      {pending ? (
        <p role="status">已帶入下方家長回饋，確認並儲存後才會送出。申請教材是另外一步。</p>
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
                  onClick={() => setFeel(feel === option.key ? null : option.key)}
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
                  onClick={() => setTopicWish(topicWish === option.key ? null : option.key)}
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

          <div className="wish-card-actions">
            <button
              type="button"
              className="button button-primary button-sm"
              disabled={!wish || disabled}
              onClick={() => onReview(wish)}
            >
              帶入家長回饋，確認許願
            </button>
          </div>
        </>
      )}
    </section>
  )
}

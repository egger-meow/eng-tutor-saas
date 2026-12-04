import type { MaterialFeedback } from '../../lib/materials'

function formatFeedbackSavedTime(feedback: MaterialFeedback): string | null {
  const raw = feedback.updated_at || feedback.created_at
  if (!raw) return null
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function FeedbackSummary({ feedback, collapsed = true }: { feedback: MaterialFeedback | null; collapsed?: boolean }) {
  if (!feedback) return <p className="muted">幾個選項，記下孩子這週的感受。</p>
  const savedTime = formatFeedbackSavedTime(feedback)
  return (
    <div className="feedback-summary">
      <div className="feedback-summary-status">
        <span className="status-label status-success">{collapsed ? '已填寫 ✓' : '已收到回饋'}</span>
        {savedTime && <span className="feedback-saved-time muted">已儲存於 {savedTime}</span>}
      </div>
      <p>完成 {feedback.completion_rate ?? 0}% · {feedback.difficulty === 1 ? '覺得偏簡單' : feedback.difficulty === 5 ? '覺得偏難' : '難度剛剛好'}{feedback.weak_area ? ` · 加強 ${{ vocabulary: '單字', grammar: '文法', reading: '閱讀', writing: '寫作', mixed: '多個部分' }[feedback.weak_area] ?? '其他部分'}` : ''}</p>
    </div>
  )
}

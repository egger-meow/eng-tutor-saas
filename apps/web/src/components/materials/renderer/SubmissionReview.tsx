import type { useSubmissionReview } from './use-submission-review'

type Props = {
  review: ReturnType<typeof useSubmissionReview>
  questionNumbers: Record<string, number>
  onJump: (id: string) => void
}

export function SubmissionReview({ review, questionNumbers, onJump }: Props) {
  const { result, child, offline, retry } = review
  if (offline) return <p role="status">交卷已保存，暫時讀不到學習建議。
    <button type="button" className="button button-quiet" onClick={retry}>重新讀取建議</button>
  </p>
  if (!result?.text) return result?.pending
    ? <p className="muted review-pending" role="status">正在整理這次的學習建議，可以稍後回來看。</p> : null
  const id = result.questionId
  const number = id && questionNumbers[id]
  const split = result.text.indexOf('。') + 1
  return (
    <aside className="submission-review" aria-label="學習建議" aria-live="polite">
      <header><span>{child ? '自己試試' : '陪孩子練習'}</span>
        <strong>{result.focus || '找一個線索'}</strong></header>
      {split > 0 && split < result.text.length && <p className="review-facts">{result.text.slice(0, split)}</p>}
      <p>{split < result.text.length ? result.text.slice(split) : result.text}</p>
      {number && id && <button type="button" onClick={() => onJump(id)}>回到第 {number} 題</button>}
      <details><summary>{child ? '試過了，怎麼檢查？' : '孩子一時想不到時'}</summary>
        <p>{child ? '能說出一個理由，就是值得記下的一步。還不確定也沒關係，圈起卡住的字，明天再試一次。'
          : '給孩子一點時間，讓孩子先指出看得懂的地方。可以說「謝謝你告訴我怎麼想的，我們一起找下一個線索。」'}</p>
      </details>
      <small>{result.source === 'assisted' ? 'AI 協助挑選練習方法' : '依線上紀錄提供練習提示'}，不影響評分。</small>
    </aside>
  )
}

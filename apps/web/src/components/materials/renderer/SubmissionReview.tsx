import type { useSubmissionReview } from './use-submission-review'

import type { SubmissionResult } from '../../../lib/student-material-api'
import type { Question } from '../../../types/student-material'

function optionText(question: Question | undefined, answer?: string | null) {
  if (!answer || !question?.options) return null
  const index = question.options.findIndex((option, i) => option === answer || 'ABCDEF'[i] === answer)
  return index < 0 ? null : question.options[index]
}

type Props = {
  submission?: SubmissionResult
  questions?: Question[]
  review: ReturnType<typeof useSubmissionReview>
  questionNumbers: Record<string, number>
  onJump: (id: string) => void
}

export function SubmissionReview({ review, questionNumbers, onJump, submission, questions }: Props) {
  const { result, child, offline, retry } = review
  if (offline) return <p role="status">交卷已保存，暫時讀不到學習建議。
    <button type="button" className="button button-quiet" onClick={retry}>重新讀取建議</button>
  </p>
  if (!result?.text) return result?.pending
    ? <p className="muted review-pending" role="status">正在整理這次的學習建議，可以稍後回來看。</p> : null
  const id = result.questionId
  const number = id && questionNumbers[id]
  const item = submission?.results?.find(row => row.question_id === id)
  const question = questions?.find(q => (q.id || q.questionId) === id)
  const wrong = item?.status === 'incorrect'
  const chosen = wrong && id ? optionText(question, submission?.answers[id]) : null
  const correct = wrong ? optionText(question, item.correct_answer) : null
  const advice = result.text.replace(/^這次線上作答[^。]*。/, '') || result.text
  const clue = item?.explanation_zh?.trim()
  return (
    <aside className="submission-review" aria-label="學習建議" aria-live="polite">
      <header>
        <span>{child ? '自己試試' : '陪孩子練習'}</span>
        <small>{result.source === 'assisted' ? 'AI 協助挑選練習方法' : '依線上紀錄提供練習提示'}，不影響評分。</small>
      </header>
      <h3>{number ? `第 ${number} 題 · ` : ''}{result.focus || '找一個線索'}</h3>
      {chosen && correct && <dl className="review-comparison">
        <div><dt>{child ? '你選了' : '孩子選了'}</dt><dd>{chosen}</dd></div>
        <div><dt>正確答案</dt><dd>{correct}</dd></div>
      </dl>}
      {clue && (wrong || item?.status === 'open_review') &&
        <p><b>{wrong ? '解題關鍵' : '自我檢核（不計分）'}</b>　{clue}</p>}
      {(child || !clue) && <p>{advice}</p>}
      <div className="review-tools">
        {number && id && <button type="button" onClick={() => onJump(id)}>回到第 {number} 題</button>}
        <details>
          <summary>{child ? '試過了，怎麼檢查？' : '想陪孩子練習？（選看）'}</summary>
          {child ? <p>遮住答案，試著說出理由。還不確定就圈起卡住的字，明天再試一次。</p>
            : <>{clue && <p>{advice}</p>}<p>給孩子一點時間，讓孩子先指出看得懂的地方。</p></>}
        </details>
      </div>
    </aside>
  )
}

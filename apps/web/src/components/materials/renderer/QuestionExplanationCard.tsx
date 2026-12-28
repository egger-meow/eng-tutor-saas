import { useContext, useState } from 'react'
import type { SubmissionResultItem } from '../../../lib/student-material-api'
import { ItemReviewContext } from './use-submission-review'

export function QuestionExplanationCard({ result }: { result: SubmissionResultItem }) {
  const [choice, setChoice] = useState<'understood' | 'retry' | null>(null)
  const review = useContext(ItemReviewContext)
  // Require the exact released main result, even if homework reuses a question ID.
  const card = review?.results.includes(result) ? review.card : null
  const explanation = result.explanation_zh?.trim()
  const misconception = result.likely_misconception_zh?.trim()
  const open = result.status === 'open_review'
  const wrong = result.status === 'incorrect'

  if (result.status === 'correct') return explanation ? (
    <details className="question-explanation-card is-correct">
      <summary>看解析</summary>
      <p>{explanation}</p>
    </details>
  ) : null

  if (!open && !wrong && !explanation) return null
  const analysis = wrong && card?.analyses?.find(a => a.questionId === result.question_id)
  const advice = analysis ? analysis.text : card?.questionId === result.question_id ? card.text : undefined
  return (
    <div className={`question-explanation-card ${open ? 'is-open' : wrong ? 'is-incorrect' : 'is-unanswered'}`}
      role="note" aria-label="本題講評">
      <div className="question-explanation-block">
        <strong>{open ? '本題講評 · 自我檢核' : wrong ? '本題講評 · 為什麼？' : '解題線索'}</strong>
        <p>{explanation || (open ? '再讀一次題目。找出一個支持你答案的字或句子，再對照範例。'
          : '比較你選的和正解，找出兩個選項意思不同的地方，再回題目找線索。')}</p>
      </div>
      {!analysis && misconception && (open || wrong) && <div className="question-explanation-misconception">
        <strong>{open ? '檢查重點：' : '常見誤區：'}</strong>{misconception}
      </div>}
      {(open || wrong) && <>
        {card?.pending && !card.text && <p className="review-pending">正在整理本次練習建議…</p>}
        {advice && <div className="item-guidance">
          <strong>{analysis ? 'AI 作答分析 · ' + analysis.focus :
            (review?.child ? '自己試試' : '陪孩子練習') + (card?.focus ? ' · ' + card.focus : '')}</strong>
          <p>{analysis ? advice : advice.replace(/^(?:這次線上作答|共)[^。]*。/, '') || advice}</p>
          {!analysis && <small>{card?.source === 'assisted' ? 'AI 協助挑選練習方法' : '依線上紀錄提供練習提示'}</small>}
        </div>}
        <div className="question-self-check-row">
          <div className="question-self-check-pills">
            <button type="button" className={`question-self-check-pill ${choice === 'understood' ? 'is-selected' : ''}`}
              aria-pressed={choice === 'understood'} onClick={() => setChoice('understood')}>我懂了</button>
            <button type="button" className={`question-self-check-pill ${choice === 'retry' ? 'is-selected' : ''}`}
              aria-pressed={choice === 'retry'} onClick={() => setChoice('retry')}>想再練一次</button>
          </div>
        </div>
        <div role="status">{choice === 'understood' ? '試著不看講評，用自己的話說出理由。能說出來，就掌握了這個線索！'
          : choice === 'retry' ? (open ? '先遮住範例，口頭再答一次。和剛才相比，哪個線索幫你最多？'
            : '先遮住選項，說出你預期的答案。再比對兩個選項，哪個字讓你改變了想法？') : null}</div>
      </>}
    </div>
  )
}

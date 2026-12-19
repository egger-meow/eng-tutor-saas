import { useState } from 'react'

export type ChildToParentQuiz = {
  questionZh: string
  optionsZh: string[]
  correctIndex: number
  funFactZh: string
}

export function readChildToParentQuiz(source: unknown): ChildToParentQuiz | null {
  if (!source || typeof source !== 'object') return null
  const record = source as Record<string, unknown>
  const raw = record.childToParentQuiz
  if (!raw || typeof raw !== 'object') return null
  const q = raw as Record<string, unknown>
  const questionZh = typeof q.questionZh === 'string' ? q.questionZh.trim() : ''
  const funFactZh = typeof q.funFactZh === 'string' ? q.funFactZh.trim() : ''
  const optionsZh = Array.isArray(q.optionsZh)
    ? q.optionsZh.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).map((item) => item.trim())
    : []
  const correctIndex = typeof q.correctIndex === 'number' && Number.isInteger(q.correctIndex) ? q.correctIndex : -1
  if (!questionZh || optionsZh.length < 2 || correctIndex < 0 || correctIndex >= optionsZh.length) {
    return null
  }
  return { questionZh, optionsZh, correctIndex, funFactZh }
}

export function ChildToParentQuizCard({ quiz }: { quiz: ChildToParentQuiz | null }) {
  const [selected, setSelected] = useState<number | null>(null)
  const [revealed, setRevealed] = useState(false)

  if (!quiz) return null

  return (
    <section className="child-parent-quiz-card" aria-label="換你去考爸媽">
      <p className="overline">🏆 換你當老師！</p>
      <h3>拿這題去考考爸媽</h3>
      <p className="quiz-card-question">{quiz.questionZh}</p>

      <div className="quiz-card-options" role="group" aria-label="考爸媽選項">
        {quiz.optionsZh.map((option, index) => {
          const isChosen = selected === index
          const isCorrect = revealed && index === quiz.correctIndex
          const isWrongChosen = revealed && isChosen && index !== quiz.correctIndex
          return (
            <button
              key={`${index}-${option}`}
              type="button"
              className={`quiz-option-btn${isChosen ? ' is-chosen' : ''}${isCorrect ? ' is-correct' : ''}${isWrongChosen ? ' is-wrong' : ''}`}
              aria-pressed={isChosen}
              onClick={() => {
                setSelected(index)
                setRevealed(true)
              }}
            >
              <span className="quiz-option-letter">{String.fromCharCode(65 + index)}.</span>
              <span>{option}</span>
            </button>
          )
        })}
      </div>

      {revealed && (
        <div className="quiz-card-reveal" role="status">
          <p className="quiz-card-answer">
            正解：<strong>{String.fromCharCode(65 + quiz.correctIndex)}. {quiz.optionsZh[quiz.correctIndex]}</strong>
          </p>
          {quiz.funFactZh && <p className="quiz-card-fact">{quiz.funFactZh}</p>}
        </div>
      )}
    </section>
  )
}

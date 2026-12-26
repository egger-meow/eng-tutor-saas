import type { HomeworkSection } from '../../../types/student-material'
import { QuestionRenderer } from './QuestionRenderer'

export interface HomeworkRendererProps {
  segmented?: boolean
  homework?: HomeworkSection
  draftAnswers: Record<string, string>
  onAnswerChange: (key: string, value: string, immediate?: boolean) => void
  questionNumberOffset?: number
}

export function HomeworkRenderer({
  homework,
  draftAnswers,
  onAnswerChange,
  segmented = false,
  questionNumberOffset = 0,
}: HomeworkRendererProps) {
  if (!homework || !homework.questions || homework.questions.length === 0) return null

  return (
    <section id="chapter-homework" className="paper-sheet" aria-labelledby="heading-homework">
      <div className="paper-section-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <span className="paper-section-step">Step 7 · 延遲提取作業</span>
            <h2 id="heading-homework" className="paper-section-title">
              {segmented ? '還記得多少？' : '課後自主複習與產出作業'}
            </h2>
          </div>
          {homework.estimatedMinutes && (
            <span className="vocab-status-badge status-review">
              預計需時 {homework.estimatedMinutes} 分鐘
            </span>
          )}
        </div>
        <p className="paper-section-desc">
          {segmented ? '先不看原文，試著自己回答。想不起來時，再回去找線索。' : homework.purposeZh || '建議讀完教材隔天或週末再練習。'}
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {homework.questions.map((question, idx) => (
          <QuestionRenderer
            key={question.id || question.questionId || idx}
            question={question}
            index={questionNumberOffset + idx}
            draftAnswers={draftAnswers}
            onAnswerChange={onAnswerChange}
          />
        ))}
      </div>
    </section>
  )
}

import type {
  PracticeStage,
  AdaptiveExtension,
} from '../../../types/student-material'
import { QuestionRenderer } from './QuestionRenderer'
import { isOptionalExtensionStage } from '../../../lib/submission-quality'

export interface PracticeRendererProps {
  practice?: PracticeStage[]
  wordBank?: string[]
  adaptiveExtension?: AdaptiveExtension | null
  draftAnswers: Record<string, string>
  onAnswerChange: (key: string, value: string, immediate?: boolean) => void
  visibleQuestionIds?: Set<string>
  hideAdaptiveExtension?: boolean
}

function getStageBadge(stage?: string): string {
  switch (stage) {
    case 'mission':
      return '探索任務'
    case 'explore':
      return '深度探究'
    case 'challenge':
      return '進階挑戰'
    case 'apply':
      return '實戰應用'
    case 'guided':
      return '跟著提示試一試'
    case 'independent':
      return '換你自己試'
    case 'cap-transfer':
      return '用在會考題裡'
    case 'production':
      return '寫出自己的想法'
    case 'retrieval':
      return '不看提示，再想一次'
    default:
      return '課堂實戰練習'
  }
}

export function PracticeRenderer({
  practice,
  wordBank,
  adaptiveExtension,
  draftAnswers,
  onAnswerChange,
  visibleQuestionIds,
  hideAdaptiveExtension = false,
}: PracticeRendererProps) {
  const readOnly = useAnswerReadOnly()
  if (!practice || practice.length === 0) return null

  const isExtensionAfterPractice = adaptiveExtension && adaptiveExtension.placement === 'after-practice'

  let globalQuestionIndex = 0

  return (
    <section id="chapter-practice" className="paper-sheet" aria-labelledby="heading-practice">
      <div className="paper-section-header">
        <span className="paper-section-step">Step 5 · 綜合演練</span>
        <h2 id="heading-practice" className="paper-section-title">
          {visibleQuestionIds ? '換你試試看' : '課堂實戰與理解檢核'}
        </h2>
        {!visibleQuestionIds && <p className="paper-section-desc">
          {readOnly ? '已同步的作答會顯示在各題下方。' : '先自己想想，再回到文章找線索。'}
        </p>}
      </div>

      <div className="practice-stage-container">
        {practice.map((stage) => {
          const indexedQuestions = stage.questions.map((question) => ({
            question,
            idx: globalQuestionIndex++,
          }))
          const visibleQuestions = visibleQuestionIds
            ? indexedQuestions.filter(({ question }) => {
                const qId = question.id || question.questionId || ''
                return visibleQuestionIds.has(qId)
              })
            : indexedQuestions
          if (visibleQuestions.length === 0) return null

          const isOptional = isOptionalExtensionStage(stage)
          const missionLabel = !/\p{Script=Han}/u.test(stage.titleZh)
            ? stage.missionTagZh?.trim() : undefined
          const badgeText = isOptional ? '延伸挑戰 · 選填（不影響交卷）' : missionLabel || getStageBadge(stage.stage)

          return (
            <div key={stage.id} className="practice-stage-card">
              <div>
                <span className="practice-stage-badge">{badgeText}</span>
                <h3 style={{ margin: 'var(--space-1) 0 var(--space-2) 0', fontSize: '1.25rem', fontFamily: 'var(--font-display)', color: 'var(--color-ink)' }}>
                  {stage.titleZh}
                </h3>
                {isOptional ? (
                  <p className="paper-section-desc" style={{ margin: 0 }}>
                    選填延伸練習：想多練再用英文寫寫看，不填也能直接交卷。
                  </p>
                ) : stage.instructionsZh ? (
                  <p className="paper-section-desc" style={{ margin: 0 }}>
                    {stage.instructionsZh}
                  </p>
                ) : null}
                {stage.hintZh && (
                  <div style={{ marginTop: 'var(--space-2)', padding: 'var(--space-2) var(--space-3)', background: 'var(--color-canvas)', borderRadius: 'var(--radius-control)', fontSize: '0.875rem', color: 'var(--color-action)' }}>
                    💡 提示：{stage.hintZh.replace(/^\s*(?:提示\s*[:：]\s*)+/, '')}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {visibleQuestions.map(({ question, idx }) => (
                  <QuestionRenderer
                    key={question.id || question.questionId || idx}
                    question={question}
                    index={idx}
                    wordBank={wordBank}
                    draftAnswers={draftAnswers}
                    onAnswerChange={onAnswerChange}
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {/* Adaptive Extension (Placement: after-practice) */}
      {!hideAdaptiveExtension && isExtensionAfterPractice && adaptiveExtension && (
        <div className="adaptive-extension-card" style={{ marginTop: 'var(--space-4)' }}>
          <div className="adaptive-extension-header">
            <h4 style={{ margin: 0, fontSize: '1rem', color: 'var(--color-ink)' }}>
              🌟 {adaptiveExtension.titleZh}
            </h4>
            <span className="adaptive-badge">深入延伸</span>
          </div>

          <div style={{ fontSize: '0.9375rem', lineHeight: 1.6, color: 'var(--color-text)' }}>
            {adaptiveExtension.contentZh}
          </div>

          {adaptiveExtension.taskZh && (
            <div style={{ marginTop: 'var(--space-2)' }}>
              <p style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-action)', marginBottom: 'var(--space-2)' }}>
                ✍️ 延伸思考練習：{adaptiveExtension.taskZh}
              </p>
              <textarea
                aria-label={adaptiveExtension.taskZh}
                readOnly={readOnly}
                className="ruled-textarea"
                placeholder="寫下你的延伸思考…"
                value={draftAnswers[`adaptive-${adaptiveExtension.id}`] ?? ''}
                onChange={(e) => onAnswerChange(`adaptive-${adaptiveExtension.id}`, e.target.value)}
                rows={adaptiveExtension.taskWritingLines || 2}
              />
            </div>
          )}
        </div>
      )}
    </section>
  )
}
import { useAnswerReadOnly } from './AnswerReadOnlyContext'

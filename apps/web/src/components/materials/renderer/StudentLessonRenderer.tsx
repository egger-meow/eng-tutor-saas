import { useEffect } from 'react'
import type { StudentLesson, DraftAnswers, DraftSelfCheck } from '../../../types/student-material'
import { AnswerReadOnlyContext } from './AnswerReadOnlyContext'
import {
  FlaggedQuestionsContext,
  ResultFilterContext,
  SubmissionResultsContext,
  type ResultFilterMode,
} from './SubmissionResultsContext'
import type { SubmissionResult } from '../../../lib/student-material-api'
import { OpeningRenderer } from './OpeningRenderer'
import { VocabularyRenderer } from './VocabularyRenderer'
import { ReadingRenderer } from './ReadingRenderer'
import { InstructionRenderer } from './InstructionRenderer'
import { PracticeRenderer } from './PracticeRenderer'
import { SelfCheckRenderer } from './SelfCheckRenderer'
import { HomeworkRenderer } from './HomeworkRenderer'

export function StudentLessonRenderer({
  lesson,
  answers,
  selfCheck,
  readOnly,
  results,
  flaggedQuestionIds = [],
  resultFilter = 'all',
  onAnswerChange,
  onToggleSelfCheck,
}: {
  lesson: StudentLesson
  answers: DraftAnswers
  selfCheck: DraftSelfCheck
  readOnly: boolean
  results?: SubmissionResult['results']
  flaggedQuestionIds?: string[]
  resultFilter?: ResultFilterMode
  onAnswerChange: (key: string, value: string, immediate?: boolean) => void
  onToggleSelfCheck: (key: string) => void
}) {
  const practiceQuestionCount = (lesson.practice ?? []).reduce(
    (sum, stage) => sum + (stage.questions?.length ?? 0),
    0,
  )
  useEffect(() => {
    if (!window.IntersectionObserver || !Element.prototype.animate) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const animations = new Set<Animation>()
    const stop = () => animations.forEach(animation => animation.cancel())
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        observer.unobserve(entry.target)
        if (reduced.matches || entry.target.closest(':focus-within')) continue
        const animation = entry.target.animate([
          { opacity: .55, transform: 'translateY(10px)' },
          { opacity: 1, transform: 'none' },
        ], { duration: 420, easing: 'cubic-bezier(.18,.8,.22,1)' })
        animations.add(animation)
        animation.onfinish = () => animations.delete(animation)
      }
    })
    document.querySelectorAll('.paper-reader-container .paper-section-header, .vocab-grid .vocab-card').forEach(node => observer.observe(node))
    reduced.addEventListener('change', stop)
    return () => {
      observer.disconnect()
      reduced.removeEventListener('change', stop)
      stop()
    }
  }, [])
  return (
    <AnswerReadOnlyContext.Provider value={readOnly}>
      <SubmissionResultsContext.Provider value={results ?? []}>
        <FlaggedQuestionsContext.Provider value={flaggedQuestionIds}>
          <ResultFilterContext.Provider value={resultFilter}>
            <OpeningRenderer opening={lesson.opening} draftAnswers={answers} onAnswerChange={onAnswerChange} />
            <ReadingRenderer vocabulary={lesson.vocabulary} reading={lesson.reading} adaptiveExtension={lesson.adaptiveExtension} draftAnswers={answers} onAnswerChange={onAnswerChange} />
            <VocabularyRenderer vocabulary={lesson.vocabulary} />
            <InstructionRenderer instruction={lesson.instruction} />
            <PracticeRenderer practice={lesson.practice} adaptiveExtension={lesson.adaptiveExtension} draftAnswers={answers} onAnswerChange={onAnswerChange} />
            <SelfCheckRenderer selfCheckZh={lesson.selfCheckZh} draftSelfCheck={selfCheck} onToggleSelfCheck={onToggleSelfCheck} />
            <HomeworkRenderer homework={lesson.homework} draftAnswers={answers} onAnswerChange={onAnswerChange} questionNumberOffset={practiceQuestionCount} />
          </ResultFilterContext.Provider>
        </FlaggedQuestionsContext.Provider>
      </SubmissionResultsContext.Provider>
    </AnswerReadOnlyContext.Provider>
  )
}

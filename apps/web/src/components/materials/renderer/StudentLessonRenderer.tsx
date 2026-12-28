import { PassageContext } from './use-letter-drag'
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
import { PassagePeek } from './PassagePeek'
import { buildMaterialSessionPlan } from '../../../lib/material-session-plan'

export function StudentLessonRenderer({
  lesson,
  answers,
  selfCheck,
  readOnly,
  results,
  flaggedQuestionIds = [],
  resultFilter = 'all',
  activeStageId = null,
  homeworkReadOnly,
  homeworkAnswers,
  homeworkResults,
  onHomeworkAnswerChange,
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
  activeStageId?: string | null
  homeworkReadOnly?: boolean
  homeworkAnswers?: DraftAnswers
  homeworkResults?: SubmissionResult['results']
  onHomeworkAnswerChange?: (key: string, value: string, immediate?: boolean) => void
  onAnswerChange: (key: string, value: string, immediate?: boolean) => void
  onToggleSelfCheck: (key: string) => void
}) {
  const practiceQuestionCount = (lesson.practice ?? []).reduce(
    (sum, stage) => sum + (stage.questions?.length ?? 0),
    0,
  )
  const sessionPlan = activeStageId ? buildMaterialSessionPlan(lesson) : null
  const stage1Ids = sessionPlan?.steps.find(step => step.id === 'stage-1')?.questionIds ?? []
  const stage2Ids = sessionPlan?.steps.find(step => step.id === 'stage-2')?.questionIds ?? []
  const hasStage3 = Boolean(sessionPlan?.steps.some(step => step.id === 'stage-3'))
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
          <PassageContext.Provider value={lesson.reading}>
            {activeStageId === 'stage-1' ? (
              <>
                <OpeningRenderer opening={lesson.opening} draftAnswers={answers} onAnswerChange={onAnswerChange} />
                <ReadingRenderer vocabulary={lesson.vocabulary} reading={lesson.reading} adaptiveExtension={lesson.adaptiveExtension} draftAnswers={answers} onAnswerChange={onAnswerChange} />
                {stage1Ids.length > 0 && (
                  <PracticeRenderer
                    practice={lesson.practice}
                    adaptiveExtension={lesson.adaptiveExtension}
                    draftAnswers={answers}
                    onAnswerChange={onAnswerChange}
                    wordBank={lesson.vocabulary?.map(item => item.word) ?? []}
                    visibleQuestionIds={new Set(stage1Ids)}
                    hideAdaptiveExtension
                  />
                )}
              </>
            ) : activeStageId === 'stage-2' ? (
              <>
                <VocabularyRenderer vocabulary={lesson.vocabulary} />
                <InstructionRenderer instruction={lesson.instruction} />
                {lesson.reading && (
                  <div className="stage-passage-peek-bar">
                    <span>寫題目需要對照文章嗎？</span>
                    <PassagePeek reading={lesson.reading} vocabulary={lesson.vocabulary} />
                  </div>
                )}
                {stage2Ids.length > 0 && <PracticeRenderer
                  practice={lesson.practice}
                  adaptiveExtension={lesson.adaptiveExtension}
                  draftAnswers={answers}
                  onAnswerChange={onAnswerChange}
                  wordBank={lesson.vocabulary?.map(item => item.word) ?? []}
                  visibleQuestionIds={new Set(stage2Ids)}
                />}
                {!hasStage3 && (
                  <SelfCheckRenderer selfCheckZh={lesson.selfCheckZh} draftSelfCheck={selfCheck} onToggleSelfCheck={onToggleSelfCheck} />
                )}
              </>
            ) : activeStageId === 'stage-3' ? (
              <>
                {lesson.reading && (
                  <div className="stage-passage-peek-bar">
                    <span>想重看原本的故事嗎？</span>
                    <PassagePeek reading={lesson.reading} vocabulary={lesson.vocabulary} />
                  </div>
                )}
                <SelfCheckRenderer selfCheckZh={lesson.selfCheckZh} draftSelfCheck={selfCheck} onToggleSelfCheck={onToggleSelfCheck} />
                <AnswerReadOnlyContext.Provider value={homeworkReadOnly ?? readOnly}>
                  <SubmissionResultsContext.Provider value={homeworkResults ?? []}>
                    <HomeworkRenderer
                      segmented={activeStageId === 'stage-3'}
                      vocabulary={lesson.vocabulary}
                      homework={lesson.homework}
                      draftAnswers={homeworkAnswers ?? answers}
                      onAnswerChange={onHomeworkAnswerChange ?? onAnswerChange}
                      questionNumberOffset={practiceQuestionCount}
                    />
                  </SubmissionResultsContext.Provider>
                </AnswerReadOnlyContext.Provider>
              </>
            ) : (
              <>
                <OpeningRenderer opening={lesson.opening} draftAnswers={answers} onAnswerChange={onAnswerChange} />
                <ReadingRenderer vocabulary={lesson.vocabulary} reading={lesson.reading} adaptiveExtension={lesson.adaptiveExtension} draftAnswers={answers} onAnswerChange={onAnswerChange} />
                <VocabularyRenderer vocabulary={lesson.vocabulary} />
                <InstructionRenderer instruction={lesson.instruction} />
                <PracticeRenderer practice={lesson.practice} adaptiveExtension={lesson.adaptiveExtension} draftAnswers={answers} onAnswerChange={onAnswerChange} />
                <SelfCheckRenderer selfCheckZh={lesson.selfCheckZh} draftSelfCheck={selfCheck} onToggleSelfCheck={onToggleSelfCheck} />
                <AnswerReadOnlyContext.Provider value={homeworkReadOnly ?? readOnly}>
                  <SubmissionResultsContext.Provider value={homeworkResults ?? []}>
                    <HomeworkRenderer
                      homework={lesson.homework}
                      draftAnswers={homeworkAnswers ?? answers}
                      onAnswerChange={onHomeworkAnswerChange ?? onAnswerChange}
                      questionNumberOffset={practiceQuestionCount}
                    />
                  </SubmissionResultsContext.Provider>
                </AnswerReadOnlyContext.Provider>
              </>
            )}
          </PassageContext.Provider>
          </ResultFilterContext.Provider>
        </FlaggedQuestionsContext.Provider>
      </SubmissionResultsContext.Provider>
    </AnswerReadOnlyContext.Provider>
  )
}

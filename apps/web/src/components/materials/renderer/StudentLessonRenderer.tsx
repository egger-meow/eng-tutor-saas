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
  return (
    <AnswerReadOnlyContext.Provider value={readOnly}>
      <SubmissionResultsContext.Provider value={results ?? []}>
        <FlaggedQuestionsContext.Provider value={flaggedQuestionIds}>
          <ResultFilterContext.Provider value={resultFilter}>
            <OpeningRenderer opening={lesson.opening} draftAnswers={answers} onAnswerChange={onAnswerChange} />
            <VocabularyRenderer vocabulary={lesson.vocabulary} />
            <ReadingRenderer vocabulary={lesson.vocabulary} reading={lesson.reading} adaptiveExtension={lesson.adaptiveExtension} draftAnswers={answers} onAnswerChange={onAnswerChange} />
            <InstructionRenderer instruction={lesson.instruction} />
            <PracticeRenderer practice={lesson.practice} adaptiveExtension={lesson.adaptiveExtension} draftAnswers={answers} onAnswerChange={onAnswerChange} />
            <SelfCheckRenderer selfCheckZh={lesson.selfCheckZh} draftSelfCheck={selfCheck} onToggleSelfCheck={onToggleSelfCheck} />
            <HomeworkRenderer homework={lesson.homework} draftAnswers={answers} onAnswerChange={onAnswerChange} />
          </ResultFilterContext.Provider>
        </FlaggedQuestionsContext.Provider>
      </SubmissionResultsContext.Provider>
    </AnswerReadOnlyContext.Provider>
  )
}

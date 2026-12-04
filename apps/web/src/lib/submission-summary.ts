import type { StudentLesson } from '../types/student-material'

export type SubmissionSummaryResultItem = {
  question_id: string
  status: 'correct' | 'incorrect' | 'unanswered' | 'open_review'
}

export type SubmissionSummary = {
  answered: number
  total: number
  objectiveCorrect: number
  objectiveTotal: number
  openReview: number
}

export function summarizeSubmission(
  lesson: Pick<StudentLesson, 'practice' | 'homework'>,
  results: readonly SubmissionSummaryResultItem[],
): SubmissionSummary {
  const objectiveById = new Map<string, boolean>()
  const questions = [
    ...(lesson.practice?.flatMap((stage) => stage.questions ?? []) ?? []),
    ...(lesson.homework?.questions ?? []),
  ]
  for (const question of questions) {
    const id = question.id || question.questionId
    if (!id || objectiveById.has(id)) continue
    objectiveById.set(id, Array.isArray(question.options) && question.options.length >= 2)
  }

  let answered = 0
  let objectiveCorrect = 0
  let objectiveTotal = 0
  let openReview = 0

  for (const item of results) {
    if (item.status !== 'unanswered') answered += 1
    if (item.status === 'correct') objectiveCorrect += 1
    if (item.status === 'open_review') openReview += 1

    const isObjective =
      objectiveById.get(item.question_id) ??
      (item.status === 'correct' || item.status === 'incorrect')
    if (isObjective || item.status === 'correct' || item.status === 'incorrect') {
      objectiveTotal += 1
    }
  }

  return {
    answered,
    total: results.length,
    objectiveCorrect,
    objectiveTotal,
    openReview,
  }
}

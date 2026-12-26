import type { PracticeStage } from '../types/student-material'

export function isOptionalExtensionStage(stage?: Pick<PracticeStage, 'id' | 'stage' | 'missionTagZh' | 'questions'> & { optionalExtension?: boolean } | null): boolean {
  if (!stage) return false
  if (stage.optionalExtension === true) return true
  if (typeof stage.missionTagZh === 'string' && stage.missionTagZh.includes('延伸挑戰（選填）')) return true
  if (
    typeof stage.id === 'string' &&
    /^m-\d+$/u.test(stage.id) &&
    stage.stage === 'mission' &&
    Array.isArray(stage.questions) &&
    stage.questions.length > 0 &&
    stage.questions.every((q) => /^E\d+$/u.test((q.id || q.questionId || '').trim()))
  ) {
    return true
  }
  return false
}

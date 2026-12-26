import type { PracticeStage, Question } from '../types/student-material'
import { questionAnswerKeys } from './material-session-plan'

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

export function isOptionalExtensionQuestion(
  question: Question,
  stage?: Pick<PracticeStage, 'id' | 'stage' | 'missionTagZh' | 'questions'> & { optionalExtension?: boolean } | null,
): boolean {
  if (stage) return isOptionalExtensionStage(stage)
  const id = (question.id || question.questionId || '').trim()
  return /^E\d+$/u.test(id)
}

export interface SubmissionQualityReport {
  missingQuestionIds: string[]
  missingUnitIds: string[]
  flaggedQuestionIds: string[]
  flaggedReasons: Record<string, string>
  mcqStreakWarning: boolean
}

const KEYBOARD_MASH_RE = /(asdf|sdfg|dfgh|qwer|wert|erty|zxcv|xcvb|hjkl|jkl;|123456|654321)/i
const REPEATED_CHAR_RE = /(.)\1{3,}/u
const CONSONANT_RUN_RE = /[bcdfghjklmnpqrstvwxz]{6,}/i
const SYMBOLS_OR_DIGITS_ONLY_RE = /^[\p{P}\p{S}\d\s]+$/u

function normalizeForCompare(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function getQuestionId(question: Question): string | null {
  const id = (question.id || question.questionId || '').trim()
  return id.length > 0 ? id : null
}

function isLowEffortText(raw: string, promptTexts: string[]): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  if (REPEATED_CHAR_RE.test(trimmed)) {
    return 'repeated_chars'
  }
  if (KEYBOARD_MASH_RE.test(trimmed) || CONSONANT_RUN_RE.test(trimmed)) {
    return 'keyboard_mash'
  }
  if (SYMBOLS_OR_DIGITS_ONLY_RE.test(trimmed)) {
    return 'symbols_or_digits_only'
  }

  const normalizedAnswer = normalizeForCompare(trimmed)
  if (normalizedAnswer.length >= 12) {
    for (const prompt of promptTexts) {
      const normalizedPrompt = normalizeForCompare(prompt)
      if (normalizedPrompt.length >= 12 && normalizedAnswer === normalizedPrompt) {
        return 'copied_prompt'
      }
    }
  }

  return null
}

/**
 * Checks completeness (hard-block) and lightweight low-effort signals (WARNING ONLY).
 * Mirrors `supabase/functions/_shared/study-desk-policy.ts`.
 */
export function analyzeSubmissionQuality(
  questions: Question[],
  answers: Record<string, string> | null | undefined,
): SubmissionQualityReport {
  const safeAnswers = answers ?? {}
  const missingQuestionIds: string[] = []
  const missingUnitIds: string[] = []
  const flaggedReasons: Record<string, string> = {}
  const seenQuestionIds = new Set<string>()
  const duplicateTracker = new Map<string, string[]>()
  const mcqLetters: string[] = []

  for (const question of questions) {
    const qId = getQuestionId(question)
    if (!qId || seenQuestionIds.has(qId)) continue
    seenQuestionIds.add(qId)

    const isMcq = Array.isArray(question.options) && question.options.length > 0
    const keys = questionAnswerKeys(question)
    let questionMissing = false

    for (const key of keys) {
      const val = typeof safeAnswers[key] === 'string' ? safeAnswers[key].trim() : ''
      if (!val) {
        questionMissing = true
        missingUnitIds.push(key)
      }
    }

    if (questionMissing) {
      missingQuestionIds.push(qId)
      continue
    }

    if (isMcq) {
      const val = (safeAnswers[qId] ?? '').trim().toUpperCase()
      const letterMatch = val.match(/^([A-F])\b/i)
      if (letterMatch) {
        mcqLetters.push(letterMatch[1].toUpperCase())
      }
      continue
    }

    const promptTexts = [
      typeof question.prompt === 'string' ? question.prompt : '',
      typeof question.promptZh === 'string' ? question.promptZh : '',
    ].filter(Boolean)

    const isStructured = keys.length > 1 || Boolean(question.responseLayout)
    for (const key of keys) {
      const val = (safeAnswers[key] ?? '').trim()
      if (isStructured && val.length < 4) {
        if (REPEATED_CHAR_RE.test(val) || KEYBOARD_MASH_RE.test(val)) {
          flaggedReasons[qId] = 'keyboard_mash'
        }
        continue
      }
      const reason = isLowEffortText(val, promptTexts)
      if (reason && !flaggedReasons[qId]) {
        flaggedReasons[qId] = reason
      }
      const normalized = normalizeForCompare(val)
      if (!isStructured && normalized.length >= 4) {
        const list = duplicateTracker.get(normalized) ?? []
        list.push(qId)
        duplicateTracker.set(normalized, list)
      }
    }
  }

  for (const [, qIds] of duplicateTracker.entries()) {
    if (qIds.length >= 3) {
      for (const qId of qIds) {
        if (!flaggedReasons[qId]) {
          flaggedReasons[qId] = 'repeated_across_questions'
        }
      }
    }
  }

  let mcqStreakWarning = false
  let streak = 1
  for (let i = 1; i < mcqLetters.length; i++) {
    if (mcqLetters[i] === mcqLetters[i - 1]) {
      streak++
      if (streak >= 6) {
        mcqStreakWarning = true
        break
      }
    } else {
      streak = 1
    }
  }

  return {
    missingQuestionIds,
    missingUnitIds,
    flaggedQuestionIds: Object.keys(flaggedReasons),
    flaggedReasons,
    mcqStreakWarning,
  }
}

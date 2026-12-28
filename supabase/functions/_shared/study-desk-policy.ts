export interface PolicyQuestion {
  id?: string
  questionId?: string
  prompt?: string
  promptZh?: string
  options?: unknown[]
  responseLayout?: {
    type?: string
    rows?: Array<{
      cells?: Array<{
        responseUnitId?: string
      }>
    }>
    items?: Array<{
      responseUnitId?: string
    }>
  }
}

export interface SubmissionQualityReport {
  missingQuestionIds: string[]
  missingUnitIds: string[]
  flaggedQuestionIds: string[]
  flaggedReasons: Record<string, string>
  mcqStreakWarning: boolean
}

export interface StudyDeskSubmission {
  submitted_at: string
  answers?: Record<string, string>
  self_check?: unknown[]
  results?: Array<{
    question_id: string
    status: string
    correct_answer?: string | null
    explanation_zh?: string | null
    likely_misconception_zh?: string | null
  }>
  flagged_question_ids?: string[]
  submitted_via?: string
  next_requested?: boolean
  next_request_status?: string | null
}

export interface FilteredStudyDeskSubmission {
  submitted_at: string
  reveal_results: boolean
  submitted_via: string
  answered_count: number
  total_count: number
  answers?: Record<string, string>
  self_check?: unknown[]
  results?: Array<{
    question_id: string
    status: string
    correct_answer?: string | null
    explanation_zh?: string | null
    likely_misconception_zh?: string | null
  }>
  flagged_question_ids?: string[]
}

export function generateStudyDeskToken(): string {
  const bytes = new Uint8Array(48)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/u, '')
}

export async function hashStudyDeskToken(token: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`paper-english/study-desk-token/v1:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(token))
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function getPolicyQuestionId(question: PolicyQuestion): string | null {
  const id = (question.id || question.questionId || '').trim()
  return id.length > 0 ? id : null
}

export function getPolicyQuestionAnswerKeys(question: PolicyQuestion): string[] {
  if (Array.isArray(question.options) && question.options.length > 0) {
    const id = getPolicyQuestionId(question)
    return id ? [id] : []
  }
  const layout = question.responseLayout
  const units: string[] = []
  if (layout?.type === 'table' || layout?.type === 'organizer') {
    for (const row of layout.rows ?? []) {
      for (const cell of row.cells ?? []) {
        if (typeof cell.responseUnitId === 'string' && cell.responseUnitId.trim()) {
          units.push(cell.responseUnitId.trim())
        }
      }
    }
  } else if (layout?.type === 'sequence') {
    for (const item of layout.items ?? []) {
      if (typeof item.responseUnitId === 'string' && item.responseUnitId.trim()) {
        units.push(item.responseUnitId.trim())
      }
    }
  }
  if (units.length > 0) return units
  const id = getPolicyQuestionId(question)
  return id ? [id] : []
}

export function isOptionalExtensionStage(stage: unknown): boolean {
  if (!stage || typeof stage !== 'object') return false
  const s = stage as Record<string, unknown>
  if (s.optionalExtension === true) return true
  if (typeof s.missionTagZh === 'string' && s.missionTagZh.includes('延伸挑戰（選填）')) return true
  const questions = Array.isArray(s.questions) ? (s.questions as PolicyQuestion[]) : []
  if (
    typeof s.id === 'string' &&
    /^m-\d+$/u.test(s.id) &&
    s.stage === 'mission' &&
    questions.length > 0 &&
    questions.every((q) => /^E\d+$/u.test(getPolicyQuestionId(q) ?? ''))
  ) {
    return true
  }
  return false
}

export function extractPolicyQuestionsFromLesson(lesson: Record<string, unknown> | null | undefined): PolicyQuestion[] {
  if (!lesson || typeof lesson !== 'object') return []
  const practice = Array.isArray(lesson.practice) ? lesson.practice : []
  const practiceQuestions: PolicyQuestion[] = []
  for (const stage of practice) {
    if (isOptionalExtensionStage(stage)) continue
    if (stage && typeof stage === 'object' && Array.isArray((stage as Record<string, unknown>).questions)) {
      practiceQuestions.push(...((stage as Record<string, unknown>).questions as PolicyQuestion[]))
    }
  }
  // Wave 2 (P1-2): Homework is deferred to next-day retrieval and excluded from main-lesson submission gate.
  return practiceQuestions
}

const KEYBOARD_MASH_RE = /(asdf|sdfg|dfgh|qwer|wert|erty|zxcv|xcvb|hjkl|jkl;|123456|654321)/i
const REPEATED_CHAR_RE = /(.)\1{3,}/u
const CONSONANT_RUN_RE = /[bcdfghjklmnpqrstvwxz]{6,}/i
const SYMBOLS_OR_DIGITS_ONLY_RE = /^[\p{P}\p{S}\d\s]+$/u

function normalizeForCompare(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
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
 * Checks completeness (hard-block ready) and lightweight low-effort signals (WARNING ONLY).
 * Never flags valid short English answers like "Yes.", "No.", "He ran.", or MCQ choices.
 */
export function analyzeSubmissionQuality(
  questions: PolicyQuestion[],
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
    const qId = getPolicyQuestionId(question)
    if (!qId || seenQuestionIds.has(qId)) continue
    seenQuestionIds.add(qId)

    const isMcq = Array.isArray(question.options) && question.options.length > 0
    const keys = getPolicyQuestionAnswerKeys(question)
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

    // Written / structured cell checks (skip very short table cells < 4 chars unless repeat/mash)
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

export function filterSubmissionForStudyDesk(
  submission: StudyDeskSubmission | null | undefined,
  revealResults: boolean,
): FilteredStudyDeskSubmission | null {
  if (!submission) return null
  const results = Array.isArray(submission.results) ? submission.results : []
  const totalCount = results.length
  const answeredCount = results.filter((r) => r.status !== 'unanswered').length
  const submittedVia = submission.submitted_via === 'study_desk' ? 'study_desk' : 'parent'

  if (!revealResults) {
    return {
      submitted_at: submission.submitted_at,
      reveal_results: false,
      submitted_via: submittedVia,
      answered_count: answeredCount,
      total_count: totalCount,
    }
  }

  return {
    submitted_at: submission.submitted_at,
    reveal_results: true,
    submitted_via: submittedVia,
    answered_count: answeredCount,
    total_count: totalCount,
    answers: submission.answers ?? {},
    self_check: Array.isArray(submission.self_check) ? submission.self_check : [],
    results: results.map((r) => ({
      question_id: r.question_id,
      status: r.status,
      correct_answer: r.correct_answer ?? null,
      ...(typeof r.explanation_zh === 'string' && { explanation_zh: r.explanation_zh }),
      ...(typeof r.likely_misconception_zh === 'string' && { likely_misconception_zh: r.likely_misconception_zh }),
    })),
    flagged_question_ids: Array.isArray(submission.flagged_question_ids)
      ? submission.flagged_question_ids
      : [],
  }
}

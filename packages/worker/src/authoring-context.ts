import { buildFormatPlanningCapsule } from '@paper-english/generator'

export const TAIPEI_TIMEZONE = 'Asia/Taipei'

export function getTaipeiTodayIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TAIPEI_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

export function diffTaipeiCalendarDays(targetIso: string, now: Date = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(targetIso.trim())
  if (!match) return null
  const targetMs = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  const todayParts = getTaipeiTodayIso(now).split('-').map(Number)
  const todayMs = Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2])
  return Math.round((targetMs - todayMs) / 86_400_000)
}

export type ExamSprintContext = {
  mode: 'exam_sprint'
  daysUntilExam: number
  examDate: string
  examLabel: string | null
  examScope: string | null
}

export type SchoolGenerationContext = {
  textbook: {
    publisher: string | null
    volume: number | null
    currentUnits: string[]
  }
  exam: {
    daysUntil: number | null
    mode: 'normal' | 'exam_sprint' | 'final_countdown'
    examDate: string | null
    examLabel: string | null
    scopeUnits: string[]
    scopeConfirmed: boolean
  }
  learningPriorities: {
    grammarIds: string[]
    vocabularyIds: string[]
    recentWeaknesses: string[]
    capSkills: string[]
  }
}

export function sanitizeSchoolContext(raw: unknown): SchoolGenerationContext | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const record = raw as Record<string, unknown>
  const textbookRaw = (record.textbook && typeof record.textbook === 'object' && !Array.isArray(record.textbook)
    ? record.textbook
    : {}) as Record<string, unknown>
  const examRaw = (record.exam && typeof record.exam === 'object' && !Array.isArray(record.exam)
    ? record.exam
    : {}) as Record<string, unknown>
  const prioritiesRaw = (record.learningPriorities && typeof record.learningPriorities === 'object' && !Array.isArray(record.learningPriorities)
    ? record.learningPriorities
    : {}) as Record<string, unknown>

  const toStringArray = (val: unknown): string[] =>
    Array.isArray(val) ? val.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) : []

  const rawMode = examRaw.mode
  const mode: 'normal' | 'exam_sprint' | 'final_countdown' =
    rawMode === 'final_countdown' || rawMode === 'exam_sprint' ? rawMode : 'normal'

  return {
    textbook: {
      publisher: typeof textbookRaw.publisher === 'string' && textbookRaw.publisher.trim() ? textbookRaw.publisher.trim() : null,
      volume: typeof textbookRaw.volume === 'number' && Number.isFinite(textbookRaw.volume) ? textbookRaw.volume : null,
      currentUnits: toStringArray(textbookRaw.currentUnits),
    },
    exam: {
      daysUntil: typeof examRaw.daysUntil === 'number' && Number.isFinite(examRaw.daysUntil) ? examRaw.daysUntil : null,
      mode,
      examDate: typeof examRaw.examDate === 'string' && examRaw.examDate.trim() ? examRaw.examDate.trim() : null,
      examLabel: typeof examRaw.examLabel === 'string' && examRaw.examLabel.trim() ? examRaw.examLabel.trim() : null,
      scopeUnits: toStringArray(examRaw.scopeUnits),
      scopeConfirmed: examRaw.scopeConfirmed === true,
    },
    learningPriorities: {
      grammarIds: toStringArray(prioritiesRaw.grammarIds),
      vocabularyIds: toStringArray(prioritiesRaw.vocabularyIds),
      recentWeaknesses: toStringArray(prioritiesRaw.recentWeaknesses),
      capSkills: toStringArray(prioritiesRaw.capSkills),
    },
  }
}

export function buildExamSprintContext(
  child: Record<string, unknown> | null | undefined,
  now: Date = new Date(),
): ExamSprintContext | null {
  if (!child) return null
  const rawDate = typeof child.upcoming_exam_date === 'string' ? child.upcoming_exam_date.trim() : ''
  const daysUntilExam = diffTaipeiCalendarDays(rawDate, now)
  if (daysUntilExam === null || daysUntilExam < 0 || daysUntilExam > 14) return null
  return {
    mode: 'exam_sprint',
    daysUntilExam,
    examDate: rawDate,
    examLabel: typeof child.upcoming_exam_label === 'string' && child.upcoming_exam_label.trim() ? child.upcoming_exam_label.trim() : null,
    examScope: typeof child.upcoming_exam_scope === 'string' && child.upcoming_exam_scope.trim() ? child.upcoming_exam_scope.trim() : null,
  }
}

export function buildSchoolGenerationContext(
  context: Record<string, unknown>,
  now: Date = new Date(),
): SchoolGenerationContext | null {
  const prebuilt = sanitizeSchoolContext(context.schoolContext)
  if (prebuilt) {
    // Recompute daysUntil/mode deterministically in Asia/Taipei if examDate is present
    if (prebuilt.exam.examDate) {
      const daysUntil = diffTaipeiCalendarDays(prebuilt.exam.examDate, now)
      if (daysUntil !== null) {
        const mode: 'normal' | 'exam_sprint' | 'final_countdown' =
          daysUntil >= 0 && daysUntil <= 3
            ? 'final_countdown'
            : daysUntil >= 4 && daysUntil <= 14
              ? 'exam_sprint'
              : 'normal'
        return {
          ...prebuilt,
          exam: { ...prebuilt.exam, daysUntil, mode },
        }
      }
    }
    return prebuilt
  }

  const child = context.child && typeof context.child === 'object' && !Array.isArray(context.child)
    ? (context.child as Record<string, unknown>)
    : null
  if (!child) return null

  const publisher = typeof child.textbookVersion === 'string' && child.textbookVersion.trim()
    ? child.textbookVersion.trim()
    : null
  const sprint = buildExamSprintContext(child, now)
  if (!publisher && !sprint) return null

  const scopeUnits = sprint?.examScope ? [sprint.examScope] : []
  const mode: 'normal' | 'exam_sprint' | 'final_countdown' =
    sprint && sprint.daysUntilExam <= 3 ? 'final_countdown' : sprint ? 'exam_sprint' : 'normal'
  const grade = typeof child.grade === 'number' ? child.grade : null
  const volume = grade === 7 ? 1 : grade === 8 ? 3 : grade === 9 ? 5 : null

  return {
    textbook: { publisher, volume, currentUnits: scopeUnits },
    exam: {
      daysUntil: sprint?.daysUntilExam ?? null,
      mode,
      examDate: sprint?.examDate ?? null,
      examLabel: sprint?.examLabel ?? null,
      scopeUnits,
      scopeConfirmed: scopeUnits.length > 0,
    },
    learningPriorities: {
      grammarIds: [],
      vocabularyIds: [],
      recentWeaknesses: [],
      capSkills: [],
    },
  }
}

export type SerialContext = {
  readingMode: 'explore' | 'serial'
  examSprintPaused: boolean
  active: boolean
  nextEpisodeNumber?: 1 | 2 | 3
  totalEpisodes?: 3
  arc?: {
    id: string
    titleZh: string
    premiseZh: string
    currentEpisode: number
    continuitySummary: Array<{ episode: number; summary: string }>
    pendingChoiceId: string | null
    pendingChoiceLabelZh: string | null
    previousVocabulary?: string[]
  } | null
}

export function buildSerialContext(
  child: Record<string, unknown> | null | undefined,
  examSprint: ExamSprintContext | null,
  rawSerial?: Record<string, unknown> | null,
): SerialContext | null {
  if (!child && !rawSerial) return null
  const readingMode = rawSerial?.readingMode === 'serial' || child?.reading_mode === 'serial'
    ? 'serial'
    : 'explore'
  if (readingMode !== 'serial') {
    return { readingMode: 'explore', examSprintPaused: false, active: false }
  }
  if (examSprint) {
    return { readingMode: 'serial', examSprintPaused: true, active: false }
  }
  const arc = rawSerial?.arc && typeof rawSerial.arc === 'object' && !Array.isArray(rawSerial.arc)
    ? (rawSerial.arc as SerialContext['arc'])
    : null
  const nextEpRaw = typeof rawSerial?.nextEpisodeNumber === 'number'
    ? rawSerial.nextEpisodeNumber
    : arc ? Math.min(3, Math.max(1, (arc.currentEpisode ?? 0) + 1)) : 1
  const nextEpisodeNumber = (nextEpRaw === 2 || nextEpRaw === 3 ? nextEpRaw : 1) as 1 | 2 | 3
  return {
    readingMode: 'serial',
    examSprintPaused: false,
    active: true,
    nextEpisodeNumber,
    totalEpisodes: 3,
    arc,
  }
}

/** Presentation only. Never mutate a claimed snapshot or its input fingerprint. */
export function compactAuthoringContext(context: Record<string, unknown>, hasNewerCandidate = false): Record<string, unknown> {
  const result = { ...context }
  const schoolContext = buildSchoolGenerationContext(context)
  if (schoolContext) {
    result.schoolContext = schoolContext
  }
  if (!result.examSprint) {
    if (
      schoolContext &&
      (schoolContext.exam.mode === 'exam_sprint' || schoolContext.exam.mode === 'final_countdown') &&
      schoolContext.exam.examDate &&
      schoolContext.exam.daysUntil !== null
    ) {
      result.examSprint = {
        mode: 'exam_sprint',
        daysUntilExam: schoolContext.exam.daysUntil,
        examDate: schoolContext.exam.examDate,
        examLabel: schoolContext.exam.examLabel,
        examScope: schoolContext.exam.scopeUnits.join('、') || null,
      } satisfies ExamSprintContext
    } else if (context.child && typeof context.child === 'object' && !Array.isArray(context.child)) {
      const sprint = buildExamSprintContext(context.child as Record<string, unknown>)
      if (sprint) result.examSprint = sprint
    }
  }
  if (!result.serialContext && (context.child || context.serialArc)) {
    const serial = buildSerialContext(
      context.child && typeof context.child === 'object' && !Array.isArray(context.child)
        ? (context.child as Record<string, unknown>)
        : null,
      (result.examSprint as ExamSprintContext | undefined) ?? null,
      context.serialArc && typeof context.serialArc === 'object' && !Array.isArray(context.serialArc)
        ? (context.serialArc as Record<string, unknown>)
        : null,
    )
    if (serial?.active || serial?.examSprintPaused) result.serialContext = serial
  }
  const retry = context.retryContext
  if (retry && typeof retry === 'object' && !Array.isArray(retry)) {
    const compact = { ...retry } as Record<string, unknown>
    if (hasNewerCandidate) delete compact.previousCanonicalPackage
    const evidence = compact.failureEvidence
    if (evidence && typeof evidence === 'object' && !Array.isArray(evidence)) {
      const details = { ...evidence } as Record<string, unknown>
      if (JSON.stringify(details.findings) === JSON.stringify(compact.findings)) delete details.findings
      compact.failureEvidence = details
    }
    result.retryContext = compact
  }

  if (context.diversityCapsule && typeof context.diversityCapsule === 'object' && !Array.isArray(context.diversityCapsule)) {
    const diversity = { ...(context.diversityCapsule as Record<string, unknown>) }
    if (!diversity.formatPlanningCapsule) {
      const memory = (context.recentDeliveryMemory ?? diversity.recentDeliveryMemory ?? []) as any[]
      diversity.formatPlanningCapsule = buildFormatPlanningCapsule(memory, 4)
    }
    if (JSON.stringify(diversity.recentDeliveryMemory) === JSON.stringify(context.recentDeliveryMemory)) {
      delete diversity.recentDeliveryMemory
    }
    result.diversityCapsule = diversity
  }

  return result
}

/** Model presentation only. The compiled bundle and its audit hashes remain intact on disk. */
export function compactAuthoringBundle(bundle: string): string {
  // Build provenance is consumed by the executor, not a teaching instruction.
  let result = bundle.replace(/(\nsourceHashes:\n)[\s\S]*?(?=\n---)/u, '\n')
  // Legacy conversion implementations are not part of the current schema definition.
  result = result.replace(/export function upgradeV23ToV24[\s\S]*?(?=\n```)/u, '')
  return result
}

/**
 * Runtime presentation filter: keeps ONLY the matching quality profile subsection inside Section 3.
 * Leaves historical bundles (without `### Profile:` markers) untouched.
 */
export function filterBundleQualityProfiles(bundle: string, modelName?: string | null): string {
  const sectionStart = bundle.indexOf('## 3. Model Quality Profile Resolution')
  const sectionEnd = bundle.indexOf('\n## 4. Curriculum Package Schema')
  if (sectionStart < 0 || sectionEnd <= sectionStart) return bundle
  const section = bundle.slice(sectionStart, sectionEnd)
  if (!section.includes('### Profile: ')) return bundle

  const raw = (modelName ?? '').trim().toLowerCase().replace(/^models\//u, '')
  const targetProfile = !raw
    ? 'gpt-editorial'
    : raw.includes('gemini-')
      ? 'gemini-3.7-flash'
      : (raw.includes('gpt-') || raw.includes('chatgpt') || raw.includes('o3') || raw.includes('o4'))
        ? 'gpt-editorial'
        : 'default'

  const firstProfile = section.indexOf('### Profile: ')
  const header = section.slice(0, firstProfile)
  const blocks = section.slice(firstProfile).split(/\n(?=### Profile: )/u)
  const kept = blocks.filter((block) => block.startsWith(`### Profile: ${targetProfile}`))
  if (kept.length === 0) return bundle
  return `${bundle.slice(0, sectionStart)}${header}${kept.join('\n').trimEnd()}\n${bundle.slice(sectionEnd)}`
}

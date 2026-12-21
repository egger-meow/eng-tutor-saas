import { buildFormatPlanningCapsule } from '@paper-english/generator'

export type ExamSprintContext = {
  mode: 'exam_sprint'
  daysUntilExam: number
  examDate: string
  examLabel: string | null
  examScope: string | null
}

export function buildExamSprintContext(
  child: Record<string, unknown> | null | undefined,
  now: Date = new Date(),
): ExamSprintContext | null {
  if (!child) return null
  const rawDate = typeof child.upcoming_exam_date === 'string' ? child.upcoming_exam_date.trim() : ''
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawDate)
  if (!match) return null
  const targetMs = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  const todayMs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const daysUntilExam = Math.round((targetMs - todayMs) / 86_400_000)
  if (daysUntilExam < 0 || daysUntilExam > 14) return null
  return {
    mode: 'exam_sprint',
    daysUntilExam,
    examDate: rawDate,
    examLabel: typeof child.upcoming_exam_label === 'string' && child.upcoming_exam_label.trim() ? child.upcoming_exam_label.trim() : null,
    examScope: typeof child.upcoming_exam_scope === 'string' && child.upcoming_exam_scope.trim() ? child.upcoming_exam_scope.trim() : null,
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
  if (!result.examSprint && context.child && typeof context.child === 'object' && !Array.isArray(context.child)) {
    const sprint = buildExamSprintContext(context.child as Record<string, unknown>)
    if (sprint) result.examSprint = sprint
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

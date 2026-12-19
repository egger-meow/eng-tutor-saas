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

/** Presentation only. Never mutate a claimed snapshot or its input fingerprint. */
export function compactAuthoringContext(context: Record<string, unknown>, hasNewerCandidate = false): Record<string, unknown> {
  const result = { ...context }
  if (!result.examSprint && context.child && typeof context.child === 'object' && !Array.isArray(context.child)) {
    const sprint = buildExamSprintContext(context.child as Record<string, unknown>)
    if (sprint) result.examSprint = sprint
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

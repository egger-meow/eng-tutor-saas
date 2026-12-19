export const EXAM_SPRINT_WINDOW_DAYS = 14

export type ExamSprintState = {
  hasExamDate: boolean
  active: boolean
  daysUntil: number | null
  examDate: string | null
  label: string | null
  scope: string | null
}

function parseDateOnlyUtc(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const ms = Date.UTC(year, month - 1, day)
  const check = new Date(ms)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null
  }
  return ms
}

function todayUtcDayMs(now: Date): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
}

export function getExamSprintState(
  examDate: string | null | undefined,
  label?: string | null,
  scope?: string | null,
  now: Date = new Date(),
  windowDays: number = EXAM_SPRINT_WINDOW_DAYS,
): ExamSprintState {
  const cleanDate = examDate?.trim() || null
  const cleanLabel = label?.trim() || null
  const cleanScope = scope?.trim() || null

  if (!cleanDate) {
    return {
      hasExamDate: false,
      active: false,
      daysUntil: null,
      examDate: null,
      label: cleanLabel,
      scope: cleanScope,
    }
  }

  const targetMs = parseDateOnlyUtc(cleanDate)
  if (targetMs === null) {
    return {
      hasExamDate: false,
      active: false,
      daysUntil: null,
      examDate: null,
      label: cleanLabel,
      scope: cleanScope,
    }
  }

  const diffDays = Math.round((targetMs - todayUtcDayMs(now)) / 86_400_000)
  return {
    hasExamDate: true,
    active: diffDays >= 0 && diffDays <= windowDays,
    daysUntil: diffDays,
    examDate: cleanDate,
    label: cleanLabel,
    scope: cleanScope,
  }
}

export function formatExamSprintBadge(state: ExamSprintState): string | null {
  if (!state.active || state.daysUntil === null) return null
  const prefix = state.label ? `${state.label}衝刺中` : '段考衝刺中'
  const countdown = state.daysUntil === 0 ? '就是今天' : `倒數 ${state.daysUntil} 天`
  return `🔥 ${prefix} · ${countdown}`
}

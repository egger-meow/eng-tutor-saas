export const TAIPEI_TIMEZONE = 'Asia/Taipei' as const
export const NOTIFICATION_WINDOW_LABEL = '07:30-21:30' as const
export const TAIPEI_UTC_OFFSET_MS = 8 * 60 * 60 * 1000
export const NOTIFICATION_WINDOW_START_MINUTES = 7 * 60 + 30
export const NOTIFICATION_WINDOW_END_MINUTES = 21 * 60 + 30

export type NotificationWindowEvaluation = {
  withinWindow: boolean
  timezone: typeof TAIPEI_TIMEZONE
  window: typeof NOTIFICATION_WINDOW_LABEL
  taipeiTime: string
  nextWindowAt: string | null
}

export type PostPublishDispatchDecision = NotificationWindowEvaluation & {
  publishedCount: number
  shouldTriggerDispatch: boolean
}

function toTaipeiShiftedDate(date: Date): Date {
  return new Date(date.getTime() + TAIPEI_UTC_OFFSET_MS)
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function formatTaipeiIso(date: Date): string {
  const shifted = toTaipeiShiftedDate(date)
  const year = shifted.getUTCFullYear()
  const month = pad2(shifted.getUTCMonth() + 1)
  const day = pad2(shifted.getUTCDate())
  const hours = pad2(shifted.getUTCHours())
  const minutes = pad2(shifted.getUTCMinutes())
  const seconds = pad2(shifted.getUTCSeconds())
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}+08:00`
}

export function isWithinNotificationWindow(now: Date = new Date()): boolean {
  const shifted = toTaipeiShiftedDate(now)
  const minutesOfDay = shifted.getUTCHours() * 60 + shifted.getUTCMinutes()
  return minutesOfDay >= NOTIFICATION_WINDOW_START_MINUTES && minutesOfDay < NOTIFICATION_WINDOW_END_MINUTES
}

export function nextNotificationWindowStart(now: Date = new Date()): Date {
  const shifted = toTaipeiShiftedDate(now)
  const minutesOfDay = shifted.getUTCHours() * 60 + shifted.getUTCMinutes()
  const dayOffset = minutesOfDay < NOTIFICATION_WINDOW_START_MINUTES ? 0 : 1
  const targetShiftedUtcMs = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() + dayOffset,
    7,
    30,
    0,
    0,
  )
  return new Date(targetShiftedUtcMs - TAIPEI_UTC_OFFSET_MS)
}

export function evaluateNotificationWindow(now: Date = new Date()): NotificationWindowEvaluation {
  const withinWindow = isWithinNotificationWindow(now)
  return {
    withinWindow,
    timezone: TAIPEI_TIMEZONE,
    window: NOTIFICATION_WINDOW_LABEL,
    taipeiTime: formatTaipeiIso(now),
    nextWindowAt: withinWindow ? null : nextNotificationWindowStart(now).toISOString(),
  }
}

export function countPublishedResults(summary: unknown): number {
  if (!summary || typeof summary !== 'object') return 0
  const results = (summary as { results?: unknown }).results
  if (!Array.isArray(results)) return 0
  let count = 0
  for (const item of results) {
    if (!item || typeof item !== 'object') continue
    const status = (item as { status?: unknown }).status
    if (status === 'completed' || status === 'delivered_with_quality_override') {
      count++
    }
  }
  return count
}

export function evaluatePostPublishDispatch(
  summary: unknown,
  now: Date = new Date(),
): PostPublishDispatchDecision {
  const evaluation = evaluateNotificationWindow(now)
  const publishedCount = countPublishedResults(summary)
  return {
    ...evaluation,
    publishedCount,
    shouldTriggerDispatch: evaluation.withinWindow && publishedCount > 0,
  }
}

import { getSupabaseClient } from './supabase'
import { useEffect, useState } from 'react'

export type EnrollmentStatus = 'open' | 'waitlist' | 'closed'
export type EnrollmentState = {
  status: EnrollmentStatus
  capacity: number
  activeCount: number
  remaining: number
  foundingLimit: number
  foundingCount: number
  waitingCount?: number
  releasedCount?: number
  totalDemand?: number
  freePilotActive?: boolean
  freePilotAdmissions?: number
  freePilotLimit?: number
  rollingActiveCount?: number
  activityWindowDays?: number
  freePilotEndedAt?: string | null
}
type EnrollmentRow = {
  status: EnrollmentStatus
  capacity: number
  active_count: number
  remaining: number
  founding_limit: number
  founding_count: number
  waiting_count?: number
  released_count?: number
  total_demand?: number
  free_pilot_active?: boolean
  free_pilot_admissions?: number
  free_pilot_limit?: number
  rolling_active_count?: number
  activity_window_days?: number
  free_pilot_ended_at?: string | null
}

export async function getEnrollmentState(): Promise<EnrollmentState> {
  const { data, error } = await getSupabaseClient().rpc('get_enrollment_state')
  if (error) throw error
  const row = (data as EnrollmentRow[] | null)?.[0]
  if (!row) throw new Error('目前無法讀取招生名額，請稍後再試。')
  return {
    status: row.status,
    capacity: row.capacity,
    activeCount: row.active_count,
    remaining: row.remaining,
    foundingLimit: row.founding_limit,
    foundingCount: row.founding_count,
    waitingCount: row.waiting_count ?? 0,
    releasedCount: row.released_count ?? 0,
    totalDemand: row.total_demand,
    // Retain the historical response shape; the recurring free pilot is retired.
    freePilotActive: false,
    freePilotAdmissions: row.free_pilot_admissions ?? 0,
    freePilotLimit: row.free_pilot_limit ?? 100,
    rollingActiveCount: row.rolling_active_count ?? row.active_count,
    activityWindowDays: row.activity_window_days ?? 14,
    freePilotEndedAt: row.free_pilot_ended_at ?? null,
  }
}

export function useEnrollmentState(initialState?: EnrollmentState | null) {
  const [state, setState] = useState<EnrollmentState | null>(initialState ?? null)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (initialState !== undefined) return
    void getEnrollmentState().then(setState).catch(() => setError(true))
  }, [initialState])
  return { state: initialState === undefined ? state : initialState, error }
}

export type EnrollmentCta = { href: '#onboarding' | '#login' | '/waitlist'; label: string; isWaitlist: boolean }

export function getEnrollmentCta(state: EnrollmentState | null, error = false): EnrollmentCta {
  if (error) return { href: '#onboarding', label: '填寫孩子資料', isWaitlist: false }
  if (!state) return { href: '#onboarding', label: '確認目前名額…', isWaitlist: false }
  if (state.status !== 'open' || state.remaining <= 0) return { href: '/waitlist', label: '登記候補', isWaitlist: true }
  return { href: '#onboarding', label: '免費取得第一週教材', isWaitlist: false }
}

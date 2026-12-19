import { describe, expect, it } from 'vitest'
import { formatExamSprintBadge, getExamSprintState } from './exam-sprint'

describe('getExamSprintState (14-day window)', () => {
  const now = new Date('2026-10-01T10:00:00+08:00')

  it('stays inactive at 15 days before exam', () => {
    const state = getExamSprintState('2026-10-16', '第一次段考', 'L1-L2', now)
    expect(state.hasExamDate).toBe(true)
    expect(state.daysUntil).toBe(15)
    expect(state.active).toBe(false)
    expect(formatExamSprintBadge(state)).toBeNull()
  })

  it('activates at exactly 14 days before exam', () => {
    const state = getExamSprintState('2026-10-15', '第一次段考', 'L1-L2', now)
    expect(state.daysUntil).toBe(14)
    expect(state.active).toBe(true)
    expect(formatExamSprintBadge(state)).toBe('🔥 第一次段考衝刺中 · 倒數 14 天')
  })

  it('activates on exam day (0 days)', () => {
    const state = getExamSprintState('2026-10-01', null, null, now)
    expect(state.daysUntil).toBe(0)
    expect(state.active).toBe(true)
    expect(formatExamSprintBadge(state)).toBe('🔥 段考衝刺中 · 就是今天')
  })

  it('stays inactive after exam day (-1 days)', () => {
    const state = getExamSprintState('2026-09-30', '第一次段考', 'L1-L2', now)
    expect(state.daysUntil).toBe(-1)
    expect(state.active).toBe(false)
    expect(formatExamSprintBadge(state)).toBeNull()
  })

  it('handles missing or malformed date safely', () => {
    expect(getExamSprintState(null, null, null, now).active).toBe(false)
    expect(getExamSprintState('2026-02-30', null, null, now).hasExamDate).toBe(false)
  })
})

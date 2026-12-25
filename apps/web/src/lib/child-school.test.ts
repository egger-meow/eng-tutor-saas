import { describe, expect, it } from 'vitest'
import {
  diffTaipeiCalendarDays,
  getTaipeiTodayIso,
  resolveEffectiveExamSchedule,
  resolveSemesterSuggestions,
  searchSchoolsForSelection,
  type ChildSchoolConfirmationRecord,
  type SchoolExamSuggestion,
  type SemesterSuggestionItem,
} from './child-school'

describe('child-school domain logic (M2 & M5)', () => {
  it('computes Taiwan calendar days in Asia/Taipei accurately', () => {
    // 2026-10-01 23:30 UTC is 2026-10-02 07:30 Asia/Taipei
    const now = new Date('2026-10-01T23:30:00Z')
    expect(getTaipeiTodayIso(now)).toBe('2026-10-02')
    expect(diffTaipeiCalendarDays('2026-10-16', now)).toBe(14)
    expect(diffTaipeiCalendarDays('2026-10-17', now)).toBe(15)
    expect(diffTaipeiCalendarDays('2026-10-02', now)).toBe(0)
    expect(diffTaipeiCalendarDays('2026-10-01', now)).toBe(-1)
  })

  it('disambiguates duplicate school names across cities using MOE directory', async () => {
    const all = await searchSchoolsForSelection({ query: '中正', limit: 20 })
    const cities = new Set(all.map((s) => s.city))
    expect(cities.size).toBeGreaterThan(1)

    const taipeiOnly = await searchSchoolsForSelection({ city: '臺北市', query: '中正', limit: 10 })
    expect(taipeiOnly.length).toBeGreaterThanOrEqual(1)
    expect(taipeiOnly.every((s) => s.city === '臺北市')).toBe(true)
  })

  it('keeps unconfirmed suggestions inactive and re-prompts only revised items', () => {
    const suggestions: SemesterSuggestionItem[] = [
      {
        itemKind: 'textbook',
        targetId: 'tb-1',
        sourceRevision: 1,
        label: '英文課本版本',
        detail: '康軒',
        sourceUrl: null,
        status: 'verified',
        payload: { publisher: '康軒' },
      },
      {
        itemKind: 'exam_event',
        targetId: 'ex-1',
        sourceRevision: 1,
        label: '第一次段考',
        detail: '2026-10-13～2026-10-14',
        sourceUrl: null,
        status: 'verified',
        payload: {},
      },
      {
        itemKind: 'exam_event',
        targetId: 'ex-2',
        sourceRevision: 2,
        label: '第二次段考',
        detail: '2026-11-26～2026-11-27',
        sourceUrl: null,
        status: 'verified',
        payload: {},
      },
    ]

    // Before confirmation: all pending
    const before = resolveSemesterSuggestions(suggestions, [])
    expect(before.every((s) => s.state === 'pending_confirmation')).toBe(true)

    // Confirmed at rev 1, then ex-2 bumped to rev 2 -> only ex-2 is revision_changed
    const confirmations: ChildSchoolConfirmationRecord[] = [
      { child_id: 'c1', item_kind: 'textbook', target_id: 'tb-1', source_revision: 1, decision: 'confirmed', confirmed_payload: {} },
      { child_id: 'c1', item_kind: 'exam_event', target_id: 'ex-1', source_revision: 1, decision: 'confirmed', confirmed_payload: {} },
      { child_id: 'c1', item_kind: 'exam_event', target_id: 'ex-2', source_revision: 1, decision: 'confirmed', confirmed_payload: {} },
    ]
    const afterRevision = resolveSemesterSuggestions(suggestions, confirmations)
    expect(afterRevision[0].state).toBe('confirmed')
    expect(afterRevision[1].state).toBe('confirmed')
    expect(afterRevision[2].state).toBe('revision_changed')
  })

  it('respects parent manual override precedence, cancelled exams, and 15/14/0/-1 day transitions', () => {
    const events: SchoolExamSuggestion[] = [
      {
        id: 'ex-1',
        examCode: 'exam_1',
        examLabel: '第一次段考',
        applicableGrades: [7, 8, 9],
        startDate: '2026-10-13',
        endDate: '2026-10-14',
        englishExamDate: null,
        status: 'verified',
        revision: 1,
        sourceUrl: null,
        scopeUnitCodes: ['U1', 'U2'],
        scopeStatus: 'verified',
        scopeRevision: 1,
      },
      {
        id: 'ex-2',
        examCode: 'exam_2',
        examLabel: '第二次段考',
        applicableGrades: [7, 8, 9],
        startDate: '2026-11-26',
        endDate: '2026-11-27',
        englishExamDate: '2026-11-27',
        status: 'verified',
        revision: 1,
        sourceUrl: null,
        scopeUnitCodes: [],
        scopeStatus: 'missing',
        scopeRevision: 1,
      },
    ]

    // Unconfirmed events do NOT take effect
    const unconfirmed = resolveEffectiveExamSchedule(events, [], {}, new Date('2026-10-01T04:00:00Z'))
    expect(unconfirmed.source).toBe('none')
    expect(unconfirmed.hasPendingChanges).toBe(true)

    const confirmations: ChildSchoolConfirmationRecord[] = [
      { child_id: 'c1', item_kind: 'exam_event', target_id: 'ex-1', source_revision: 1, decision: 'confirmed', confirmed_payload: {} },
      { child_id: 'c1', item_kind: 'exam_event', target_id: 'ex-2', source_revision: 1, decision: 'confirmed', confirmed_payload: {} },
    ]

    // 15 days before 2026-10-13 -> 2026-09-28: NOT in sprint window
    const day15 = resolveEffectiveExamSchedule(events, confirmations, {}, new Date('2026-09-28T04:00:00Z'))
    expect(day15.daysUntil).toBe(15)
    expect(day15.inSprintWindow).toBe(false)
    expect(day15.englishExamDate).toBeNull() // never fabricated from range

    // 14 days before 2026-10-13 -> 2026-09-29: IN sprint window
    const day14 = resolveEffectiveExamSchedule(events, confirmations, {}, new Date('2026-09-29T04:00:00Z'))
    expect(day14.daysUntil).toBe(14)
    expect(day14.inSprintWindow).toBe(true)

    // During exam range (2026-10-14): still active (daysUntil = 0)
    const day0 = resolveEffectiveExamSchedule(events, confirmations, {}, new Date('2026-10-14T04:00:00Z'))
    expect(day0.daysUntil).toBe(0)
    expect(day0.inSprintWindow).toBe(true)

    // 1 day after ex-1 ends (2026-10-15): auto-advances to ex-2 and surfaces recentlyEndedExam
    const dayAfter = resolveEffectiveExamSchedule(events, confirmations, {}, new Date('2026-10-15T04:00:00Z'))
    expect(dayAfter.examLabel).toBe('第二次段考')
    expect(dayAfter.englishExamDate).toBe('2026-11-27')
    expect(dayAfter.recentlyEndedExam?.examLabel).toBe('第一次段考')

    // Parent manual override takes precedence over official startDate
    const overrideConf: ChildSchoolConfirmationRecord[] = [
      {
        child_id: 'c1',
        item_kind: 'exam_event',
        target_id: 'ex-1',
        source_revision: 1,
        decision: 'overridden',
        confirmed_payload: { overrideDate: '2026-10-20' },
      },
    ]
    const overridden = resolveEffectiveExamSchedule(events, overrideConf, {}, new Date('2026-10-15T04:00:00Z'))
    expect(overridden.source).toBe('parent_manual')
    expect(overridden.effectiveDate).toBe('2026-10-20')

    // Cancelled event stops auto-triggering
    const cancelledEvents = events.map((e) => (e.id === 'ex-1' ? { ...e, status: 'cancelled' as const } : e))
    const cancelled = resolveEffectiveExamSchedule(cancelledEvents, [confirmations[0]], {}, new Date('2026-10-10T04:00:00Z'))
    expect(cancelled.source).toBe('none')
    expect(cancelled.hasPendingChanges).toBe(true)
  })
})

import { updateChild, updateChildExamSprint, type Child } from './children'
import { getSupabaseClient } from './supabase'

export const TAIPEI_TIMEZONE = 'Asia/Taipei'

export type SchoolOption = {
  id: string
  moeCode: string
  name: string
  shortName: string | null
  schoolType: 'junior_high' | 'affiliated_junior_high'
  city: string
  district: string | null
  officialUrl: string | null
}

export type ChildSchoolProfileRecord = {
  child_id: string
  school_id: string | null
  academic_year: number | null
  semester: 1 | 2 | null
  selection_status: 'selected' | 'not_found' | 'skipped' | 'unselected'
  manual_textbook_override: string | null
  updated_at?: string
}

export type ChildSchoolConfirmationRecord = {
  id?: string
  child_id: string
  item_kind: 'textbook' | 'exam_event' | 'exam_scope'
  target_id: string | null
  source_revision: number
  decision: 'confirmed' | 'dismissed' | 'overridden'
  confirmed_payload: Record<string, unknown>
  confirmed_at?: string
}

export type SchoolExamSuggestion = {
  id: string
  examCode: string
  examLabel: string
  applicableGrades: number[]
  startDate: string
  endDate: string
  englishExamDate: string | null
  status: 'verified' | 'pending' | 'conflict' | 'cancelled'
  revision: number
  sourceUrl: string | null
  scopeUnitCodes: string[]
  scopeStatus: 'verified' | 'pending' | 'conflict' | 'missing'
  scopeRevision: number
}

export type SemesterSuggestionItem = {
  itemKind: 'textbook' | 'exam_event' | 'exam_scope'
  targetId: string
  sourceRevision: number
  label: string
  detail: string
  sourceUrl: string | null
  status: 'verified' | 'pending' | 'conflict' | 'cancelled' | 'missing'
  payload: Record<string, unknown>
}

export type ResolvedSuggestionState =
  | 'pending_confirmation'
  | 'confirmed'
  | 'revision_changed'
  | 'overridden'
  | 'dismissed'
  | 'cancelled'

export type ResolvedSuggestionItem = SemesterSuggestionItem & {
  state: ResolvedSuggestionState
  confirmation: ChildSchoolConfirmationRecord | null
}

export type ChildSchoolLoadedState = {
  profile: ChildSchoolProfileRecord | null
  school: SchoolOption | null
  textbookPublisher: string | null
  textbookRevision: number
  textbookSourceUrl: string | null
  exams: SchoolExamSuggestion[]
  suggestions: ResolvedSuggestionItem[]
  confirmations: ChildSchoolConfirmationRecord[]
  tablesAvailable: boolean
}

export type EffectiveExamSchedule = {
  source: 'school_confirmed' | 'parent_manual' | 'none'
  examLabel: string | null
  startDate: string | null
  endDate: string | null
  englishExamDate: string | null
  effectiveDate: string | null
  scopeText: string | null
  daysUntil: number | null
  inSprintWindow: boolean
  hasPendingChanges: boolean
  recentlyEndedExam: {
    examLabel: string
    endedDate: string
  } | null
}

function parseIsoDayUtcMs(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const ms = Date.UTC(y, mo - 1, d)
  const check = new Date(ms)
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    return null
  }
  return ms
}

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
  const targetMs = parseIsoDayUtcMs(targetIso)
  const todayMs = parseIsoDayUtcMs(getTaipeiTodayIso(now))
  if (targetMs === null || todayMs === null) return null
  return Math.round((targetMs - todayMs) / 86_400_000)
}

export function resolveSemesterSuggestions(
  suggestions: SemesterSuggestionItem[],
  confirmations: ChildSchoolConfirmationRecord[],
): ResolvedSuggestionItem[] {
  const confMap = new Map<string, ChildSchoolConfirmationRecord>()
  for (const c of confirmations) {
    if (!c.target_id) continue
    confMap.set(`${c.item_kind}:${c.target_id}`, c)
  }

  return suggestions.map((s) => {
    const conf = confMap.get(`${s.itemKind}:${s.targetId}`) ?? null

    if (s.status === 'cancelled') {
      return { ...s, state: 'cancelled', confirmation: conf }
    }

    if (!conf) {
      return { ...s, state: 'pending_confirmation', confirmation: null }
    }

    if (conf.decision === 'overridden') {
      return { ...s, state: 'overridden', confirmation: conf }
    }

    if (conf.decision === 'dismissed') {
      return { ...s, state: 'dismissed', confirmation: conf }
    }

    if (s.sourceRevision > conf.source_revision) {
      return { ...s, state: 'revision_changed', confirmation: conf }
    }

    return { ...s, state: 'confirmed', confirmation: conf }
  })
}

export function resolveEffectiveExamSchedule(
  events: SchoolExamSuggestion[],
  confirmations: ChildSchoolConfirmationRecord[],
  manualFallback: {
    upcoming_exam_date?: string | null
    upcoming_exam_label?: string | null
    upcoming_exam_scope?: string | null
  },
  now: Date = new Date(),
): EffectiveExamSchedule {
  const examConfs = new Map<string, ChildSchoolConfirmationRecord>()
  const scopeConfs = new Map<string, ChildSchoolConfirmationRecord>()
  for (const c of confirmations) {
    if (!c.target_id) continue
    if (c.item_kind === 'exam_event') examConfs.set(c.target_id, c)
    if (c.item_kind === 'exam_scope') scopeConfs.set(c.target_id, c)
  }

  let hasPendingChanges = false
  for (const ev of events) {
    const conf = examConfs.get(ev.id)
    if (!conf) {
      if (ev.status === 'verified') hasPendingChanges = true
      continue
    }
    if (ev.status === 'cancelled' || (conf.decision === 'confirmed' && ev.revision > conf.source_revision)) {
      hasPendingChanges = true
    }
  }

  // Parent manual overrides or confirmed school events
  const activeConfirmed = events
    .filter((ev) => {
      if (ev.status === 'cancelled') return false
      const conf = examConfs.get(ev.id)
      return conf?.decision === 'confirmed' || conf?.decision === 'overridden'
    })
    .map((ev) => {
      const conf = examConfs.get(ev.id)!
      const scopeConf = scopeConfs.get(ev.id)
      const overrideDate = typeof conf.confirmed_payload.overrideDate === 'string'
        ? conf.confirmed_payload.overrideDate
        : null
      const effectiveDate = conf.decision === 'overridden' && overrideDate
        ? overrideDate
        : (ev.englishExamDate ?? ev.startDate)
      const endForAdvance = conf.decision === 'overridden' && overrideDate
        ? overrideDate
        : (ev.englishExamDate ?? ev.endDate)
      const startDiff = diffTaipeiCalendarDays(effectiveDate, now)
      const endDiff = diffTaipeiCalendarDays(endForAdvance, now)
      const scopeText = scopeConf?.decision === 'confirmed' && ev.scopeUnitCodes.length > 0
        ? ev.scopeUnitCodes.join('、')
        : (typeof scopeConf?.confirmed_payload.overrideScope === 'string'
            ? scopeConf.confirmed_payload.overrideScope
            : null)

      return {
        ev,
        conf,
        effectiveDate,
        endForAdvance,
        startDiff,
        endDiff,
        scopeText,
      }
    })
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))

  const upcoming = activeConfirmed.find((item) => item.endDiff !== null && item.endDiff >= 0) ?? null
  const recentlyEnded = [...activeConfirmed]
    .reverse()
    .find((item) => item.endDiff !== null && item.endDiff < 0 && item.endDiff >= -14) ?? null

  if (upcoming && upcoming.startDiff !== null) {
    const isRangeActive = upcoming.endDiff !== null && upcoming.startDiff < 0 && upcoming.endDiff >= 0
    const daysUntil = isRangeActive ? 0 : upcoming.startDiff
    return {
      source: upcoming.conf.decision === 'overridden' ? 'parent_manual' : 'school_confirmed',
      examLabel: upcoming.ev.examLabel,
      startDate: upcoming.ev.startDate,
      endDate: upcoming.ev.endDate,
      englishExamDate: upcoming.ev.englishExamDate,
      effectiveDate: upcoming.effectiveDate,
      scopeText: upcoming.scopeText,
      daysUntil,
      inSprintWindow: daysUntil >= 0 && daysUntil <= 14,
      hasPendingChanges,
      recentlyEndedExam: recentlyEnded
        ? { examLabel: recentlyEnded.ev.examLabel, endedDate: recentlyEnded.endForAdvance }
        : null,
    }
  }

  const manualDate = manualFallback.upcoming_exam_date?.trim() || null
  if (manualDate) {
    const diff = diffTaipeiCalendarDays(manualDate, now)
    if (diff !== null && diff >= 0) {
      return {
        source: 'parent_manual',
        examLabel: manualFallback.upcoming_exam_label?.trim() || '下次段考',
        startDate: manualDate,
        endDate: manualDate,
        englishExamDate: manualDate,
        effectiveDate: manualDate,
        scopeText: manualFallback.upcoming_exam_scope?.trim() || null,
        daysUntil: diff,
        inSprintWindow: diff <= 14,
        hasPendingChanges,
        recentlyEndedExam: recentlyEnded
          ? { examLabel: recentlyEnded.ev.examLabel, endedDate: recentlyEnded.endForAdvance }
          : null,
      }
    }
    if (diff !== null && diff < 0 && diff >= -14) {
      return {
        source: 'none',
        examLabel: null,
        startDate: null,
        endDate: null,
        englishExamDate: null,
        effectiveDate: null,
        scopeText: null,
        daysUntil: null,
        inSprintWindow: false,
        hasPendingChanges,
        recentlyEndedExam: {
          examLabel: manualFallback.upcoming_exam_label?.trim() || '上次段考',
          endedDate: manualDate,
        },
      }
    }
  }

  return {
    source: 'none',
    examLabel: null,
    startDate: null,
    endDate: null,
    englishExamDate: null,
    effectiveDate: null,
    scopeText: null,
    daysUntil: null,
    inSprintWindow: false,
    hasPendingChanges,
    recentlyEndedExam: recentlyEnded
      ? { examLabel: recentlyEnded.ev.examLabel, endedDate: recentlyEnded.endForAdvance }
      : null,
  }
}

export async function searchSchoolsForSelection(params: {
  city?: string
  query?: string
  limit?: number
}): Promise<SchoolOption[]> {
  const limit = params.limit ?? 20
  const city = params.city?.trim() || ''
  const query = params.query?.trim() || ''

  try {
    const supabase = getSupabaseClient()
    let req = supabase
      .from('schools')
      .select('id, moe_code, name, short_name, school_type, city, district, official_url')
      .eq('operating_status', 'active')
      .order('city')
      .order('name')
      .limit(limit)

    if (city) req = req.eq('city', city)
    if (query) {
      req = req.or(`name.ilike.%${query}%,short_name.ilike.%${query}%,district.ilike.%${query}%`)
    }

    const { data, error } = await req
    if (!error && Array.isArray(data)) {
      return data.map((row) => ({
        id: String(row.id),
        moeCode: String(row.moe_code),
        name: String(row.name),
        shortName: row.short_name ? String(row.short_name) : null,
        schoolType: row.school_type === 'affiliated_junior_high' ? 'affiliated_junior_high' : 'junior_high',
        city: String(row.city),
        district: row.district ? String(row.district) : null,
        officialUrl: row.official_url ? String(row.official_url) : null,
      }))
    }
  } catch {
    // Fallback to MOE snapshot below
  }

  const snapshot = await import('../../../../data/schools/moe-junior-high-directory.json').then(
    (m) => (m.default ?? m) as {
      schools: Array<{
        moeCode: string
        name: string
        shortName: string | null
        schoolType: 'junior_high' | 'affiliated_junior_high'
        city: string
        district: string | null
        officialUrl: string | null
        operatingStatus: string
      }>
    },
  )

  const qLower = query.toLowerCase()
  return snapshot.schools
    .filter((s) => {
      if (s.operatingStatus !== 'active') return false
      if (city && s.city !== city) return false
      if (qLower) {
        const hay = `${s.name} ${s.shortName ?? ''} ${s.district ?? ''} ${s.moeCode}`.toLowerCase()
        if (!hay.includes(qLower)) return false
      }
      return true
    })
    .slice(0, limit)
    .map((s) => ({
      id: s.moeCode,
      moeCode: s.moeCode,
      name: s.name,
      shortName: s.shortName,
      schoolType: s.schoolType,
      city: s.city,
      district: s.district,
      officialUrl: s.officialUrl,
    }))
}

export async function loadChildSchoolState(childId: string, grade: number): Promise<ChildSchoolLoadedState> {
  const supabase = getSupabaseClient()

  try {
    const [{ data: profile, error: pErr }, { data: confirmations, error: cErr }] = await Promise.all([
      supabase.from('child_school_profiles').select('*').eq('child_id', childId).maybeSingle(),
      supabase.from('child_school_confirmations').select('*').eq('child_id', childId),
    ])

    if (pErr || cErr) {
      return {
        profile: null,
        school: null,
        textbookPublisher: null,
        textbookRevision: 1,
        textbookSourceUrl: null,
        exams: [],
        suggestions: [],
        confirmations: [],
        tablesAvailable: false,
      }
    }

    const typedProfile = (profile as ChildSchoolProfileRecord | null) ?? null
    const typedConfs = (confirmations as ChildSchoolConfirmationRecord[] | null) ?? []

    if (!typedProfile?.school_id) {
      return {
        profile: typedProfile,
        school: null,
        textbookPublisher: null,
        textbookRevision: 1,
        textbookSourceUrl: null,
        exams: [],
        suggestions: [],
        confirmations: typedConfs,
        tablesAvailable: true,
      }
    }

    const [{ data: schoolRow }, { data: adoptions }, { data: eventRows }, { data: scopeRows }] = await Promise.all([
      supabase
        .from('schools')
        .select('id, moe_code, name, short_name, school_type, city, district, official_url')
        .eq('id', typedProfile.school_id)
        .maybeSingle(),
      supabase
        .from('school_textbook_adoptions')
        .select('id, publisher, edition, status, academic_year, semester')
        .eq('school_id', typedProfile.school_id)
        .eq('grade', grade)
        .eq('subject', 'english')
        .order('academic_year', { ascending: false })
        .limit(1),
      supabase
        .from('school_exam_events')
        .select('id, exam_code, exam_label, applicable_grades, start_date, end_date, english_exam_date, status, revision')
        .eq('school_id', typedProfile.school_id)
        .order('start_date', { ascending: true }),
      supabase
        .from('school_exam_scopes')
        .select('exam_event_id, unit_codes, status, revision')
        .eq('school_id', typedProfile.school_id)
        .eq('grade', grade)
        .eq('subject', 'english'),
    ])

    const school: SchoolOption | null = schoolRow
      ? {
          id: String(schoolRow.id),
          moeCode: String(schoolRow.moe_code),
          name: String(schoolRow.name),
          shortName: schoolRow.short_name ? String(schoolRow.short_name) : null,
          schoolType: schoolRow.school_type === 'affiliated_junior_high' ? 'affiliated_junior_high' : 'junior_high',
          city: String(schoolRow.city),
          district: schoolRow.district ? String(schoolRow.district) : null,
          officialUrl: schoolRow.official_url ? String(schoolRow.official_url) : null,
        }
      : null

    const adoption = adoptions?.[0] as { id: string; publisher: string; edition: string | null; status: string } | undefined
    const scopeByExam = new Map<string, { unitCodes: string[]; status: 'verified' | 'pending' | 'conflict' | 'missing'; revision: number }>()
    for (const sc of scopeRows ?? []) {
      scopeByExam.set(String(sc.exam_event_id), {
        unitCodes: Array.isArray(sc.unit_codes) ? sc.unit_codes.map(String) : [],
        status: (sc.status as 'verified' | 'pending' | 'conflict' | 'missing') ?? 'missing',
        revision: Number(sc.revision ?? 1),
      })
    }

    const exams: SchoolExamSuggestion[] = (eventRows ?? [])
      .filter((e) => !Array.isArray(e.applicable_grades) || e.applicable_grades.includes(grade))
      .map((e) => {
        const sc = scopeByExam.get(String(e.id))
        return {
          id: String(e.id),
          examCode: String(e.exam_code),
          examLabel: String(e.exam_label),
          applicableGrades: Array.isArray(e.applicable_grades) ? e.applicable_grades.map(Number) : [7, 8, 9],
          startDate: String(e.start_date),
          endDate: String(e.end_date),
          englishExamDate: e.english_exam_date ? String(e.english_exam_date) : null,
          status: (e.status as SchoolExamSuggestion['status']) ?? 'verified',
          revision: Number(e.revision ?? 1),
          sourceUrl: school?.officialUrl ?? null,
          scopeUnitCodes: sc?.unitCodes ?? [],
          scopeStatus: sc?.status ?? 'missing',
          scopeRevision: sc?.revision ?? 1,
        }
      })

    const rawSuggestions: SemesterSuggestionItem[] = []
    if (adoption) {
      rawSuggestions.push({
        itemKind: 'textbook',
        targetId: String(adoption.id),
        sourceRevision: 1,
        label: '英文課本版本',
        detail: adoption.edition ? `${adoption.publisher}（${adoption.edition}）` : adoption.publisher,
        sourceUrl: school?.officialUrl ?? null,
        status: adoption.status === 'verified' ? 'verified' : 'pending',
        payload: { publisher: adoption.publisher, edition: adoption.edition },
      })
    }
    for (const ev of exams) {
      const dateSummary = ev.englishExamDate
        ? `${ev.startDate}～${ev.endDate}（英文科：${ev.englishExamDate}）`
        : `${ev.startDate}～${ev.endDate}（英文確切考試日尚未公告）`
      const scopeSummary = ev.scopeUnitCodes.length > 0
        ? `英文範圍：${ev.scopeUnitCodes.join('、')}`
        : '英文範圍：尚未公告'
      rawSuggestions.push({
        itemKind: 'exam_event',
        targetId: ev.id,
        sourceRevision: ev.revision,
        label: ev.examLabel,
        detail: `${dateSummary} · ${scopeSummary}`,
        sourceUrl: ev.sourceUrl,
        status: ev.status,
        payload: {
          examCode: ev.examCode,
          examLabel: ev.examLabel,
          startDate: ev.startDate,
          endDate: ev.endDate,
          englishExamDate: ev.englishExamDate,
          scopeUnitCodes: ev.scopeUnitCodes,
        },
      })
    }

    return {
      profile: typedProfile,
      school,
      textbookPublisher: adoption?.publisher ?? null,
      textbookRevision: 1,
      textbookSourceUrl: school?.officialUrl ?? null,
      exams,
      suggestions: resolveSemesterSuggestions(rawSuggestions, typedConfs),
      confirmations: typedConfs,
      tablesAvailable: true,
    }
  } catch {
    return {
      profile: null,
      school: null,
      textbookPublisher: null,
      textbookRevision: 1,
      textbookSourceUrl: null,
      exams: [],
      suggestions: [],
      confirmations: [],
      tablesAvailable: false,
    }
  }
}

export async function saveChildSchoolSelection(
  childId: string,
  input: {
    schoolId: string | null
    selectionStatus: 'selected' | 'not_found' | 'skipped'
    academicYear?: number | null
    semester?: 1 | 2 | null
    manualTextbookOverride?: string | null
  },
): Promise<void> {
  const supabase = getSupabaseClient()
  const { data: existing } = await supabase
    .from('child_school_profiles')
    .select('school_id')
    .eq('child_id', childId)
    .maybeSingle()

  const schoolChanged = Boolean(existing?.school_id && existing.school_id !== input.schoolId)

  const { error } = await supabase.from('child_school_profiles').upsert({
    child_id: childId,
    school_id: input.schoolId,
    selection_status: input.selectionStatus,
    academic_year: input.academicYear ?? null,
    semester: input.semester ?? null,
    manual_textbook_override: input.manualTextbookOverride ?? null,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error

  if (schoolChanged || input.selectionStatus !== 'selected') {
    await supabase.from('child_school_confirmations').delete().eq('child_id', childId)
  }
}

export async function submitMissingSchoolReport(input: {
  reportedCity: string
  reportedSchoolName: string
  reportedDistrict?: string
  notes?: string
}): Promise<void> {
  const supabase = getSupabaseClient()
  const { data: { user }, error: authErr } = await supabase.auth.getUser()
  if (authErr || !user) throw authErr ?? new Error('請先登入後再回報學校。')

  const { error } = await supabase.from('school_missing_reports').insert({
    parent_id: user.id,
    reported_city: input.reportedCity.trim(),
    reported_school_name: input.reportedSchoolName.trim(),
    reported_district: input.reportedDistrict?.trim() || null,
    notes: input.notes?.trim() || null,
  })
  if (error) throw error
}

export async function confirmSemesterSuggestions(
  child: Child,
  decisions: Array<{
    item: SemesterSuggestionItem
    decision: 'confirmed' | 'dismissed' | 'overridden'
    confirmedPayload?: Record<string, unknown>
  }>,
): Promise<void> {
  const supabase = getSupabaseClient()

  // Replace confirmations for these target items atomically per child
  const targetIds = decisions.map((d) => d.item.targetId)
  if (targetIds.length > 0) {
    await supabase
      .from('child_school_confirmations')
      .delete()
      .eq('child_id', child.id)
      .in('target_id', targetIds)

    const { error } = await supabase.from('child_school_confirmations').insert(
      decisions.map((d) => ({
        child_id: child.id,
        item_kind: d.item.itemKind,
        target_id: d.item.targetId,
        source_revision: d.item.sourceRevision,
        decision: d.decision,
        confirmed_payload: d.confirmedPayload ?? d.item.payload,
        confirmed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })),
    )
    if (error) throw error
  }

  // Sync confirmed textbook & next exam to children record only after parent confirmation
  const confirmedTextbook = decisions.find(
    (d) => d.item.itemKind === 'textbook' && d.decision === 'confirmed',
  )
  if (confirmedTextbook && typeof confirmedTextbook.item.payload.publisher === 'string') {
    await updateChild(child.id, {
      display_name: child.display_name,
      grade: child.grade,
      grade_stage: child.grade_stage,
      textbook_version: confirmedTextbook.item.payload.publisher,
    })
  }

  const confirmedExams = decisions
    .filter((d) => d.item.itemKind === 'exam_event' && d.decision === 'confirmed')
    .map((d) => ({
      label: String(d.item.payload.examLabel ?? d.item.label),
      date: String(d.item.payload.englishExamDate ?? d.item.payload.startDate ?? ''),
      scope: Array.isArray(d.item.payload.scopeUnitCodes) && d.item.payload.scopeUnitCodes.length > 0
        ? (d.item.payload.scopeUnitCodes as string[]).join('、')
        : null,
    }))
    .filter((e) => e.date)
    .sort((a, b) => a.date.localeCompare(b.date))

  const nextUpcoming = confirmedExams.find((e) => {
    const diff = diffTaipeiCalendarDays(e.date)
    return diff !== null && diff >= 0
  })
  if (nextUpcoming) {
    await updateChildExamSprint(child.id, {
      upcoming_exam_date: nextUpcoming.date,
      upcoming_exam_label: nextUpcoming.label,
      upcoming_exam_scope: nextUpcoming.scope,
    })
  }
}

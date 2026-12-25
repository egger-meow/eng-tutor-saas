import { getSupabaseClient } from './supabase'

export interface CoverageRatio {
  numerator: number
  denominator: number
}

export interface CityCoverageRow {
  city: string
  activeSchools: number
  checkedSchools: number
  validWebsites: number
  verifiedCalendars: number
  verifiedExamGradeSlots: number
  totalGradeSlots: number
  verifiedTextbookGradeSlots: number
}

export interface NationwideCoverageSummary {
  academicYear: number | null
  semester: 1 | 2 | null
  lastVerifiedAt: string | null
  metrics: {
    schoolVerification: CoverageRatio
    validWebsite: CoverageRatio
    termCalendar: CoverageRatio
    examDate: CoverageRatio
    englishTextbook: CoverageRatio
    exactEnglishExamDate: CoverageRatio
    englishExamScope: CoverageRatio
  }
  cities: CityCoverageRow[]
}

export interface PublicSchoolCoverageRow {
  id: string
  moeCode: string
  name: string
  shortName: string | null
  schoolType: 'junior_high' | 'affiliated_junior_high'
  city: string
  district: string | null
  officialUrl: string | null
  urlStatus: 'valid' | 'unreachable' | 'missing' | 'unverified'
  verificationStatus: 'verified' | 'partial' | 'pending' | 'unreachable' | 'conflict' | 'missing'
  lastVerifiedAt: string | null
  calendarStatus: 'verified' | 'pending' | 'conflict' | 'missing'
  verifiedExamCount: number
  verifiedTextbookGradeCount: number
  verifiedScopeCount: number
}

export interface PublicSchoolListResult {
  total: number
  limit: number
  offset: number
  schools: PublicSchoolCoverageRow[]
}

export interface SchoolCoverageSnapshotFallback {
  generatedAt: string
  academicYear: number
  schools: Array<{
    moeCode: string
    name: string
    shortName: string | null
    schoolType: 'junior_high' | 'affiliated_junior_high'
    city: string
    district: string | null
    officialUrl: string | null
    urlStatus: 'valid' | 'unreachable' | 'missing' | 'unverified'
    operatingStatus: 'active' | 'closed' | 'merged' | 'suspended'
    moeAcademicYear: number
    verificationStatus: 'verified' | 'partial' | 'pending' | 'unreachable' | 'conflict' | 'missing'
    lastVerifiedAt: string | null
  }>
}

let cachedSnapshotPromise: Promise<SchoolCoverageSnapshotFallback> | null = null

async function loadMoeSnapshotFallback(): Promise<SchoolCoverageSnapshotFallback> {
  if (!cachedSnapshotPromise) {
    cachedSnapshotPromise = import('../../../../data/schools/moe-junior-high-directory.json').then(
      (mod) => (mod.default ?? mod) as SchoolCoverageSnapshotFallback,
    )
  }
  return cachedSnapshotPromise
}

export function computeSnapshotCoverageSummary(snapshot: SchoolCoverageSnapshotFallback): NationwideCoverageSummary {
  const active = snapshot.schools.filter((s) => s.operatingStatus === 'active')
  const checked = active.filter((s) => s.verificationStatus !== 'pending').length
  const validWeb = active.filter((s) => s.urlStatus === 'valid').length

  const cityMap = new Map<string, CityCoverageRow>()
  for (const s of active) {
    const row = cityMap.get(s.city) ?? {
      city: s.city,
      activeSchools: 0,
      checkedSchools: 0,
      validWebsites: 0,
      verifiedCalendars: 0,
      verifiedExamGradeSlots: 0,
      totalGradeSlots: 0,
      verifiedTextbookGradeSlots: 0,
    }
    row.activeSchools += 1
    row.totalGradeSlots += 3
    if (s.verificationStatus !== 'pending') row.checkedSchools += 1
    if (s.urlStatus === 'valid') row.validWebsites += 1
    cityMap.set(s.city, row)
  }

  return {
    academicYear: snapshot.academicYear,
    semester: null,
    lastVerifiedAt: null,
    metrics: {
      schoolVerification: { numerator: checked, denominator: active.length },
      validWebsite: { numerator: validWeb, denominator: active.length },
      termCalendar: { numerator: 0, denominator: active.length },
      examDate: { numerator: 0, denominator: active.length * 3 },
      englishTextbook: { numerator: 0, denominator: active.length * 3 },
      exactEnglishExamDate: { numerator: 0, denominator: 0 },
      englishExamScope: { numerator: 0, denominator: 0 },
    },
    cities: [...cityMap.values()].sort(
      (a, b) => b.activeSchools - a.activeSchools || a.city.localeCompare(b.city, 'zh-Hant'),
    ),
  }
}

export async function fetchPublicSchoolCoverageSummary(): Promise<{
  summary: NationwideCoverageSummary
  source: 'supabase' | 'moe_snapshot'
}> {
  try {
    const supabase = getSupabaseClient()
    const { data, error } = await supabase.rpc('get_public_school_coverage_summary')
    if (!error && data && typeof data === 'object') {
      return { summary: data as NationwideCoverageSummary, source: 'supabase' }
    }
  } catch {
    // Fall back to verified MOE snapshot when RPC is not yet deployed
  }

  const snapshot = await loadMoeSnapshotFallback()
  return { summary: computeSnapshotCoverageSummary(snapshot), source: 'moe_snapshot' }
}

export async function fetchPublicSchoolCoverageList(params: {
  city?: string
  search?: string
  status?: string
  limit?: number
  offset?: number
}): Promise<{ list: PublicSchoolListResult; source: 'supabase' | 'moe_snapshot' }> {
  const limit = params.limit ?? 50
  const offset = params.offset ?? 0

  try {
    const supabase = getSupabaseClient()
    const { data, error } = await supabase.rpc('list_public_school_coverage', {
      p_city: params.city || null,
      p_search: params.search || null,
      p_status: params.status || null,
      p_limit: limit,
      p_offset: offset,
    })
    if (!error && data && typeof data === 'object') {
      return { list: data as PublicSchoolListResult, source: 'supabase' }
    }
  } catch {
    // Fall back to verified MOE snapshot when RPC is not yet deployed
  }

  const snapshot = await loadMoeSnapshotFallback()
  const searchLower = params.search?.trim().toLowerCase() ?? ''
  const filtered = snapshot.schools.filter((s) => {
    if (s.operatingStatus !== 'active') return false
    if (params.city && s.city !== params.city) return false
    if (params.status && s.verificationStatus !== params.status) return false
    if (searchLower) {
      const hay = `${s.name} ${s.shortName ?? ''} ${s.district ?? ''} ${s.moeCode}`.toLowerCase()
      if (!hay.includes(searchLower)) return false
    }
    return true
  })

  const page = filtered.slice(offset, offset + limit).map<PublicSchoolCoverageRow>((s) => ({
    id: s.moeCode,
    moeCode: s.moeCode,
    name: s.name,
    shortName: s.shortName,
    schoolType: s.schoolType,
    city: s.city,
    district: s.district,
    officialUrl: s.officialUrl,
    urlStatus: s.urlStatus,
    verificationStatus: s.verificationStatus,
    lastVerifiedAt: s.lastVerifiedAt,
    calendarStatus: 'missing',
    verifiedExamCount: 0,
    verifiedTextbookGradeCount: 0,
    verifiedScopeCount: 0,
  }))

  return {
    list: { total: filtered.length, limit, offset, schools: page },
    source: 'moe_snapshot',
  }
}

import type {
  CityCoverageRow,
  NationwideCoverageSummary,
  SchoolExamEvent,
  SchoolExamScope,
  SchoolRecord,
  SchoolTermRecord,
  SchoolTextbookAdoption,
} from './types.js'

export interface CoverageInput {
  schools: SchoolRecord[]
  terms?: SchoolTermRecord[]
  examEvents?: SchoolExamEvent[]
  examScopes?: SchoolExamScope[]
  textbookAdoptions?: SchoolTextbookAdoption[]
  academicYear?: number | null
  semester?: 1 | 2 | null
}

export function computeNationwideCoverage(input: CoverageInput): NationwideCoverageSummary {
  const activeSchools = input.schools.filter((s) => s.operatingStatus === 'active')
  const activeByCode = new Map(activeSchools.map((s) => [s.moeCode, s]))
  const terms = input.terms ?? []
  const examEvents = input.examEvents ?? []
  const examScopes = input.examScopes ?? []
  const adoptions = input.textbookAdoptions ?? []

  const academicYear = input.academicYear ?? (activeSchools[0]?.moeAcademicYear ?? null)
  const semester = input.semester ?? null

  const checkedSchools = activeSchools.filter((s) => s.verificationStatus !== 'pending').length
  const validWebsites = activeSchools.filter((s) => s.urlStatus === 'valid').length

  const verifiedCalendarSchools = new Set<string>()
  for (const term of terms) {
    if (!activeByCode.has(term.moeCode)) continue
    if (term.calendarStatus !== 'verified') continue
    if (academicYear !== null && term.academicYear !== academicYear) continue
    if (semester !== null && term.semester !== semester) continue
    verifiedCalendarSchools.add(term.moeCode)
  }

  const verifiedExamGradeSlots = new Set<string>()
  const verifiedEvents = examEvents.filter((e) => {
    if (!activeByCode.has(e.moeCode)) return false
    if (e.status !== 'verified') return false
    if (academicYear !== null && e.academicYear !== academicYear) return false
    if (semester !== null && e.semester !== semester) return false
    return true
  })

  const eventGradeSlots = new Set<string>()
  for (const event of verifiedEvents) {
    for (const grade of event.applicableGrades) {
      verifiedExamGradeSlots.add(`${event.moeCode}:${grade}`)
      eventGradeSlots.add(`${event.moeCode}:${event.examCode}:${grade}`)
    }
  }

  const exactEnglishDates = verifiedEvents.filter((e) => e.englishExamDate !== null).length

  const verifiedTextbookGradeSlots = new Set<string>()
  for (const adoption of adoptions) {
    if (!activeByCode.has(adoption.moeCode)) continue
    if (adoption.status !== 'verified' || adoption.subject !== 'english') continue
    if (academicYear !== null && adoption.academicYear !== academicYear) continue
    if (semester !== null && adoption.semester !== null && adoption.semester !== semester) continue
    verifiedTextbookGradeSlots.add(`${adoption.moeCode}:${adoption.grade}`)
  }

  const verifiedScopeSlots = new Set<string>()
  for (const scope of examScopes) {
    if (scope.status !== 'verified' || scope.subject !== 'english') continue
    if (scope.unitCodes.length === 0) continue
    const key = `${scope.moeCode}:${scope.examCode}:${scope.grade}`
    if (eventGradeSlots.has(key)) {
      verifiedScopeSlots.add(key)
    }
  }

  let lastVerifiedAt: string | null = null
  for (const school of activeSchools) {
    if (school.lastVerifiedAt && (!lastVerifiedAt || school.lastVerifiedAt > lastVerifiedAt)) {
      lastVerifiedAt = school.lastVerifiedAt
    }
  }

  const cityMap = new Map<string, CityCoverageRow>()
  for (const school of activeSchools) {
    const existing = cityMap.get(school.city) ?? {
      city: school.city,
      activeSchools: 0,
      checkedSchools: 0,
      validWebsites: 0,
      verifiedCalendars: 0,
      verifiedExamGradeSlots: 0,
      totalGradeSlots: 0,
      verifiedTextbookGradeSlots: 0,
    }
    existing.activeSchools += 1
    existing.totalGradeSlots += 3
    if (school.verificationStatus !== 'pending') existing.checkedSchools += 1
    if (school.urlStatus === 'valid') existing.validWebsites += 1
    if (verifiedCalendarSchools.has(school.moeCode)) existing.verifiedCalendars += 1
    for (const g of [7, 8, 9] as const) {
      if (verifiedExamGradeSlots.has(`${school.moeCode}:${g}`)) existing.verifiedExamGradeSlots += 1
      if (verifiedTextbookGradeSlots.has(`${school.moeCode}:${g}`)) existing.verifiedTextbookGradeSlots += 1
    }
    cityMap.set(school.city, existing)
  }

  const cities = [...cityMap.values()].sort((a, b) =>
    b.activeSchools - a.activeSchools || a.city.localeCompare(b.city, 'zh-Hant'),
  )

  return {
    academicYear,
    semester,
    lastVerifiedAt,
    metrics: {
      schoolVerification: { numerator: checkedSchools, denominator: activeSchools.length },
      validWebsite: { numerator: validWebsites, denominator: activeSchools.length },
      termCalendar: { numerator: verifiedCalendarSchools.size, denominator: activeSchools.length },
      examDate: { numerator: verifiedExamGradeSlots.size, denominator: activeSchools.length * 3 },
      englishTextbook: { numerator: verifiedTextbookGradeSlots.size, denominator: activeSchools.length * 3 },
      exactEnglishExamDate: { numerator: exactEnglishDates, denominator: verifiedEvents.length },
      englishExamScope: { numerator: verifiedScopeSlots.size, denominator: eventGradeSlots.size },
    },
    cities,
  }
}

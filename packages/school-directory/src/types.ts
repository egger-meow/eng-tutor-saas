export type SchoolType = 'junior_high' | 'affiliated_junior_high'
export type SchoolOwnership = 'public' | 'private' | 'national' | 'unknown'
export type UrlStatus = 'valid' | 'unreachable' | 'missing' | 'unverified'
export type OperatingStatus = 'active' | 'closed' | 'merged' | 'suspended'
export type VerificationStatus = 'verified' | 'partial' | 'pending' | 'unreachable' | 'conflict' | 'missing'

export type SourceKind =
  | 'moe_directory'
  | 'calendar'
  | 'exam_schedule'
  | 'exam_scope'
  | 'textbook_adoption'
  | 'correction_notice'
  | 'other'

export interface SchoolRecord {
  moeCode: string
  name: string
  shortName: string | null
  schoolType: SchoolType
  ownership: SchoolOwnership
  city: string
  district: string | null
  address: string | null
  phone: string | null
  officialUrl: string | null
  urlStatus: UrlStatus
  operatingStatus: OperatingStatus
  moeAcademicYear: number
  verificationStatus: VerificationStatus
  lastVerifiedAt: string | null
}

export interface SchoolSourceRecord {
  moeCode: string
  sourceKind: SourceKind
  title: string | null
  sourceUrl: string
  publishedDate: string | null
  contentHash: string | null
  mimeType: string | null
  httpStatus: number | null
  checkedAt: string
  status: 'active' | 'superseded' | 'broken' | 'parse_failed'
}

export interface SchoolTermRecord {
  moeCode: string
  academicYear: number
  semester: 1 | 2
  calendarStatus: 'verified' | 'pending' | 'conflict' | 'missing'
  calendarVersion: number
  termStartDate: string | null
  termEndDate: string | null
  lastCheckedAt: string | null
}

export interface SchoolExamEvent {
  moeCode: string
  academicYear: number
  semester: 1 | 2
  examCode: string
  examLabel: string
  applicableGrades: Array<7 | 8 | 9>
  startDate: string
  endDate: string
  englishExamDate: string | null
  status: 'verified' | 'pending' | 'conflict' | 'cancelled'
  revision: number
  sourceKind: SourceKind
  sourceUrl: string
  publishedDate: string | null
}

export interface SchoolExamScope {
  moeCode: string
  examCode: string
  grade: 7 | 8 | 9
  subject: 'english'
  unitCodes: string[]
  rawScopeText: string | null
  pageRange: string | null
  supplementalNotes: string | null
  status: 'verified' | 'pending' | 'conflict' | 'missing'
  revision: number
  sourceKind: SourceKind
  sourceUrl: string
}

export interface SchoolTextbookAdoption {
  moeCode: string
  academicYear: number
  semester: 1 | 2 | null
  grade: 7 | 8 | 9
  subject: 'english'
  publisher: string
  edition: string | null
  status: 'verified' | 'pending' | 'conflict' | 'missing'
  sourceKind: SourceKind
  sourceUrl: string
}

export interface SchoolDirectorySnapshot {
  generatedAt: string
  academicYear: number
  sources: {
    juniorHighUrl: string
    affiliatedJuniorHighUrl: string
  }
  counts: {
    total: number
    juniorHigh: number
    affiliatedJuniorHigh: number
  }
  schools: SchoolRecord[]
}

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

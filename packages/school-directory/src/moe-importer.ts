import type { SchoolDirectorySnapshot, SchoolOwnership, SchoolRecord, SchoolType } from './types.js'

export const MOE_JUNIOR_HIGH_JSON_URL = 'https://stats.moe.gov.tw/files/opendata/j1_new.json'
export const MOE_AFFILIATED_JUNIOR_HIGH_JSON_URL = 'https://stats.moe.gov.tw/files/opendata/aj_new.json'

export interface RawMoeSchoolRow {
  學年度?: string | number
  代碼?: string | number
  學校名稱?: string
  '公/私立'?: string
  縣市名稱?: string
  地址?: string
  電話?: string
  網址?: string
}

export function normalizeCityName(raw: string): string {
  const cleaned = raw.replace(/^\[[^\]]+\]\s*/, '').trim()
  return cleaned
    .replace(/^台/, '臺')
    .replace(/^桃園縣$/, '桃園市')
}

export function extractDistrictFromAddress(rawAddress: string | undefined, city: string): string | null {
  if (!rawAddress) return null
  const withoutPostal = rawAddress.replace(/^\[[^\]]+\]\s*/, '').trim()
  const afterCity = withoutPostal.startsWith(city)
    ? withoutPostal.slice(city.length)
    : withoutPostal.replace(/^[\u4e00-\u9fa5]{2,3}[縣市]/, '')
  const match = afterCity.match(/^([\u4e00-\u9fa5]{1,4}[區鄉鎮市])/)
  return match ? match[1] : null
}

export function normalizeOfficialUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed === '-' || trimmed === '無') return null
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`
  try {
    const parsed = new URL(withScheme)
    return parsed.hostname ? parsed.toString().replace(/\/$/, '') : null
  } catch {
    return null
  }
}

export function deriveShortName(name: string): string {
  return name
    .replace(/^(國立|臺北市立|新北市立|桃園市立|臺中市立|臺南市立|高雄市立|基隆市立|新竹市立|嘉義市立|市立|縣立|私立)/, '')
    .replace(/高級中等學校附設國民中學部?$/, '高中附設國中')
    .replace(/高級中學附設國民中學部?$/, '高中附設國中')
    .replace(/國民中小學附設國中$/, '國中小')
    .replace(/國民中學$/, '國中')
    .trim()
}

function normalizeOwnership(raw: string | undefined, name: string): SchoolOwnership {
  if (name.startsWith('國立')) return 'national'
  if (raw?.includes('私立')) return 'private'
  if (raw?.includes('公立')) return 'public'
  return 'unknown'
}

export function normalizeMoeRows(
  rows: RawMoeSchoolRow[],
  schoolType: SchoolType,
  targetAcademicYear?: number,
): { academicYear: number; records: SchoolRecord[] } {
  const numericYears = rows
    .map((r) => Number.parseInt(String(r.學年度 ?? '').trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0)

  if (numericYears.length === 0) {
    return { academicYear: targetAcademicYear ?? 0, records: [] }
  }

  const academicYear = targetAcademicYear ?? Math.max(...numericYears)
  const records: SchoolRecord[] = []

  for (const row of rows) {
    const rowYear = Number.parseInt(String(row.學年度 ?? '').trim(), 10)
    if (rowYear !== academicYear) continue

    const moeCode = String(row.代碼 ?? '').trim()
    const name = String(row.學校名稱 ?? '').trim()
    if (!moeCode || !name) continue

    const city = normalizeCityName(String(row.縣市名稱 ?? ''))
    const rawAddress = String(row.地址 ?? '').replace(/^\[[^\]]+\]\s*/, '').trim() || null
    const district = extractDistrictFromAddress(rawAddress ?? undefined, city)
    const officialUrl = normalizeOfficialUrl(row.網址)
    const phone = String(row.電話 ?? '').trim() || null

    records.push({
      moeCode,
      name,
      shortName: deriveShortName(name) || null,
      schoolType,
      ownership: normalizeOwnership(row['公/私立'], name),
      city,
      district,
      address: rawAddress,
      phone,
      officialUrl,
      urlStatus: officialUrl ? 'unverified' : 'missing',
      operatingStatus: 'active',
      moeAcademicYear: academicYear,
      verificationStatus: 'pending',
      lastVerifiedAt: null,
    })
  }

  return { academicYear, records }
}

export function buildMoeDirectorySnapshot(
  juniorHighRows: RawMoeSchoolRow[],
  affiliatedRows: RawMoeSchoolRow[],
  generatedAt = new Date().toISOString(),
): SchoolDirectorySnapshot {
  const jh = normalizeMoeRows(juniorHighRows, 'junior_high')
  const aj = normalizeMoeRows(affiliatedRows, 'affiliated_junior_high', jh.academicYear || undefined)

  const byCode = new Map<string, SchoolRecord>()
  for (const rec of [...jh.records, ...aj.records]) {
    if (!byCode.has(rec.moeCode)) {
      byCode.set(rec.moeCode, rec)
    }
  }

  const schools = [...byCode.values()].sort((a, b) => a.moeCode.localeCompare(b.moeCode, 'en'))
  return {
    generatedAt,
    academicYear: jh.academicYear || aj.academicYear,
    sources: {
      juniorHighUrl: MOE_JUNIOR_HIGH_JSON_URL,
      affiliatedJuniorHighUrl: MOE_AFFILIATED_JUNIOR_HIGH_JSON_URL,
    },
    counts: {
      total: schools.length,
      juniorHigh: schools.filter((s) => s.schoolType === 'junior_high').length,
      affiliatedJuniorHigh: schools.filter((s) => s.schoolType === 'affiliated_junior_high').length,
    },
    schools,
  }
}

export async function fetchMoeDirectorySnapshot(fetchImpl: typeof fetch = fetch): Promise<SchoolDirectorySnapshot> {
  const [jhRes, ajRes] = await Promise.all([
    fetchImpl(MOE_JUNIOR_HIGH_JSON_URL),
    fetchImpl(MOE_AFFILIATED_JUNIOR_HIGH_JSON_URL),
  ])
  if (!jhRes.ok) {
    throw new Error(`Failed to fetch MOE junior high directory: HTTP ${jhRes.status}`)
  }
  if (!ajRes.ok) {
    throw new Error(`Failed to fetch MOE affiliated junior high directory: HTTP ${ajRes.status}`)
  }
  const [jhRows, ajRows] = (await Promise.all([jhRes.json(), ajRes.json()])) as [RawMoeSchoolRow[], RawMoeSchoolRow[]]
  return buildMoeDirectorySnapshot(jhRows, ajRows)
}

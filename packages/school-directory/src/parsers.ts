import { createHash } from 'node:crypto'
import type { SchoolExamEvent, SchoolTextbookAdoption, SourceKind } from './types.js'

const KNOWN_PUBLISHERS = ['康軒', '翰林', '南一', '佳音', '何嘉仁', '朗文', '牛津', '三民', '龍騰'] as const

const SOURCE_PRIORITY: Record<SourceKind, number> = {
  correction_notice: 4,
  exam_schedule: 3,
  exam_scope: 3,
  textbook_adoption: 3,
  calendar: 2,
  moe_directory: 1,
  other: 1,
}

export function computeContentHash(content: string | Uint8Array): string {
  return createHash('sha256').update(content).digest('hex')
}

export function extractAcademicTerm(text: string): { academicYear: number; semester: 1 | 2 } | null {
  const yearMatch = text.match(/(1[12]\d)\s*學年度/)
  if (!yearMatch) return null
  const academicYear = Number.parseInt(yearMatch[1], 10)
  const semester: 1 | 2 | null = /(?:第\s*[1一]\s*學期|上學期)/.test(text)
    ? 1
    : /(?:第\s*[2二]\s*學期|下學期)/.test(text)
      ? 2
      : null
  if (!semester) return null
  return { academicYear, semester }
}

function rocCalendarToIsoDate(academicYear: number, semester: 1 | 2, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  // Semester 1 runs Aug–Jan; Jan belongs to academicYear + 1912.
  // Semester 2 runs Feb–Jul; all months belong to academicYear + 1912.
  const adYear = semester === 1 && month >= 8 ? academicYear + 1911 : academicYear + 1912
  return `${adYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export interface ParserSourceMeta {
  moeCode: string
  sourceKind: SourceKind
  sourceUrl: string
  publishedDate?: string | null
}

export function extractExamEvents(
  text: string,
  academicYear: number,
  semester: 1 | 2,
  meta: ParserSourceMeta,
): SchoolExamEvent[] {
  const events: SchoolExamEvent[] = []
  const examDefs: Array<{ code: string; label: string; pattern: RegExp }> = [
    { code: 'exam_1', label: '第一次段考', pattern: /(?:第\s*[1一]\s*次\s*(?:段考|定期評量|定期考查))/ },
    { code: 'exam_2', label: '第二次段考', pattern: /(?:第\s*[2二]\s*次\s*(?:段考|定期評量|定期考查))/ },
    { code: 'exam_3', label: '第三次段考', pattern: /(?:第\s*[3三]\s*次\s*(?:段考|定期評量|定期考查)|期末(?:考|評量))/ },
  ]

  const lines = text.split(/\r?\n/)
  for (const def of examDefs) {
    for (const line of lines) {
      if (!def.pattern.test(line)) continue
      const rangeMatch = line.match(/(\d{1,2})\s*[\/月.]\s*(\d{1,2})\s*日?\s*(?:[~～\-－至到])\s*(?:(\d{1,2})\s*[\/月.]\s*)?(\d{1,2})\s*日?/)
      if (!rangeMatch) continue

      const startMonth = Number.parseInt(rangeMatch[1], 10)
      const startDay = Number.parseInt(rangeMatch[2], 10)
      const endMonth = rangeMatch[3] ? Number.parseInt(rangeMatch[3], 10) : startMonth
      const endDay = Number.parseInt(rangeMatch[4], 10)

      const startDate = rocCalendarToIsoDate(academicYear, semester, startMonth, startDay)
      const endDate = rocCalendarToIsoDate(academicYear, semester, endMonth, endDay)
      if (!startDate || !endDate || endDate < startDate) continue

      // Only extract exact English exam date when explicitly stated on the line
      let englishExamDate: string | null = null
      const engMatch = line.match(/英文(?:科)?\s*[:：]?\s*(\d{1,2})\s*[\/月.]\s*(\d{1,2})\s*日?/)
      if (engMatch) {
        const engDate = rocCalendarToIsoDate(
          academicYear,
          semester,
          Number.parseInt(engMatch[1], 10),
          Number.parseInt(engMatch[2], 10),
        )
        if (engDate && engDate >= startDate && engDate <= endDate) {
          englishExamDate = engDate
        }
      }

      events.push({
        moeCode: meta.moeCode,
        academicYear,
        semester,
        examCode: def.code,
        examLabel: def.label,
        applicableGrades: [7, 8, 9],
        startDate,
        endDate,
        englishExamDate,
        status: 'verified',
        revision: 1,
        sourceKind: meta.sourceKind,
        sourceUrl: meta.sourceUrl,
        publishedDate: meta.publishedDate ?? null,
      })
      break
    }
  }

  return events
}

export function extractTextbookAdoptions(
  text: string,
  academicYear: number,
  semester: 1 | 2 | null,
  meta: ParserSourceMeta,
): SchoolTextbookAdoption[] {
  const results: SchoolTextbookAdoption[] = []
  const seenGrades = new Set<7 | 8 | 9>()
  const gradeMatchers: Array<{ grade: 7 | 8 | 9; pattern: RegExp }> = [
    { grade: 7, pattern: /(?:七年級|7年級|國一)/ },
    { grade: 8, pattern: /(?:八年級|8年級|國二)/ },
    { grade: 9, pattern: /(?:九年級|9年級|國三)/ },
  ]

  for (const line of text.split(/\r?\n/)) {
    if (!/(?:英[語文]|康軒|翰林|南一|佳音|何嘉仁|朗文|牛津|三民|龍騰)/.test(line)) continue
    const publisher = KNOWN_PUBLISHERS.find((p) => line.includes(p))
    if (!publisher) continue

    const matchedGrades = gradeMatchers.filter((g) => g.pattern.test(line)).map((g) => g.grade)
    for (const grade of matchedGrades) {
      if (seenGrades.has(grade)) continue
      seenGrades.add(grade)
      results.push({
        moeCode: meta.moeCode,
        academicYear,
        semester,
        grade,
        subject: 'english',
        publisher,
        edition: null,
        status: 'verified',
        sourceKind: meta.sourceKind,
        sourceUrl: meta.sourceUrl,
      })
    }
  }

  return results
}

export function extractExamScopes(text: string): string[] {
  const units = new Set<number>()
  const rangeRegex = /(?:Unit|Lesson|U|L)\s*(\d{1,2})\s*(?:[~～\-－至到])\s*(?:Unit|Lesson|U|L)?\s*(\d{1,2})|第\s*(\d{1,2})\s*(?:[~～\-－至到])\s*(\d{1,2})\s*課/gi
  for (const match of text.matchAll(rangeRegex)) {
    const start = Number.parseInt(match[1] ?? match[3], 10)
    const end = Number.parseInt(match[2] ?? match[4], 10)
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start && end - start <= 12) {
      for (let i = start; i <= end; i += 1) {
        units.add(i)
      }
    }
  }

  if (units.size === 0) {
    const singleRegex = /\b(?:Unit|Lesson|U|L)\s*(\d{1,2})\b/gi
    for (const match of text.matchAll(singleRegex)) {
      const n = Number.parseInt(match[1], 10)
      if (n >= 1 && n <= 12) units.add(n)
    }
  }

  return [...units].sort((a, b) => a - b).map((n) => `U${n}`)
}

export function reconcileExamEvents(candidates: SchoolExamEvent[]): SchoolExamEvent[] {
  const grouped = new Map<string, SchoolExamEvent[]>()
  for (const c of candidates) {
    const key = `${c.moeCode}:${c.academicYear}:${c.semester}:${c.examCode}`
    const list = grouped.get(key) ?? []
    list.push(c)
    grouped.set(key, list)
  }

  const resolved: SchoolExamEvent[] = []
  for (const list of grouped.values()) {
    list.sort((a, b) => {
      const pDiff = SOURCE_PRIORITY[b.sourceKind] - SOURCE_PRIORITY[a.sourceKind]
      if (pDiff !== 0) return pDiff
      return (b.publishedDate ?? '').localeCompare(a.publishedDate ?? '')
    })

    const top = list[0]
    const topPriority = SOURCE_PRIORITY[top.sourceKind]
    const samePriorityDisagree = list.some(
      (other) =>
        SOURCE_PRIORITY[other.sourceKind] === topPriority &&
        (other.publishedDate ?? '') === (top.publishedDate ?? '') &&
        (other.startDate !== top.startDate || other.endDate !== top.endDate),
    )

    resolved.push({
      ...top,
      status: samePriorityDisagree ? 'conflict' : top.status,
    })
  }

  return resolved
}

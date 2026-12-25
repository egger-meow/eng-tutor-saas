import { createHash } from 'node:crypto'
import type { SchoolExamEvent, SchoolTextbookAdoption, SourceKind } from './types.js'

const KNOWN_PUBLISHERS = ['康軒', '翰林', '南一', '佳音', '何嘉仁', '朗文', '牛津', '三民', '龍騰'] as const

const NON_ENGLISH_SUBJECT_PATTERN = /(?:國文|國語|數學|自然|社會|歷史|地理|公民|生物|理化|地科|地球科學|健體|健康與體育|健康教育|體育|藝術|音樂|美術|視覺藝術|表演藝術|科技|資訊科技|生活科技|綜合活動|本土語|閩南語|客語|原住民族語|輔導|童軍|家政|英語會話)/

export function decodeHtmlBytes(bytes: Uint8Array, contentType: string | null): string {
  const headerCharset = contentType?.match(/charset\s*=\s*["']?([a-zA-Z0-9._-]+)/i)?.[1]?.toLowerCase()
  const preview = new TextDecoder('latin1').decode(bytes.subarray(0, 2048))
  const metaCharset =
    preview.match(/<meta[^>]+charset\s*=\s*["']?([a-zA-Z0-9._-]+)/i)?.[1]?.toLowerCase() ??
    preview.match(/content\s*=\s*["'][^"']*charset\s*=\s*([a-zA-Z0-9._-]+)/i)?.[1]?.toLowerCase()

  const declared = headerCharset ?? metaCharset ?? 'utf-8'
  if (declared.includes('big5') || declared.includes('ms950') || declared.includes('cp950') || declared.includes('big-5')) {
    try {
      return new TextDecoder('big5', { fatal: false }).decode(bytes)
    } catch {
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
    }
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
}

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

export function normalizePdfSpacing(text: string): string {
  return text
    .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2')
    .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2')
    .replace(/(\d)\s+(\d)/g, '$1$2')
    .replace(/(\d)\s+(學年度|年|月|日)/g, '$1$2')
    .replace(/(第)\s*([123一二三])\s*(學期|次)/g, '$1$2$3')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
}

export function extractAcademicTerm(text: string): { academicYear: number; semester: 1 | 2 } | null {
  const normalized = normalizePdfSpacing(text)
  const yearMatch = normalized.match(/(1[12]\d)\s*學年度/)
  if (!yearMatch) return null
  const academicYear = Number.parseInt(yearMatch[1], 10)
  const semester: 1 | 2 | null = /(?:第\s*[1一]\s*學期|上學期)/.test(normalized)
    ? 1
    : /(?:第\s*[2二]\s*學期|下學期)/.test(normalized)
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

  const examNoiseRegex = /(?:命題|審題|試卷|繳交|公布|公告|日程|報名|補考|複習|成績|檢討|作業|總檢查|範圍表|高[一二三]|高中部|普[一二三]|技高)/
  const lines = text.split(/\r?\n/).map((l) => normalizePdfSpacing(l))
  for (const def of examDefs) {
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i]
      const labelMatch = def.pattern.exec(line)
      if (!labelMatch) continue
      const labelContext = line.slice(Math.max(0, labelMatch.index - 10), labelMatch.index + labelMatch[0].length + 20)
      if (examNoiseRegex.test(labelContext)) continue
      // Check current line + next line (many Taiwan school PDF tables place dates directly below exam title)
      const combined = `${line} ${lines[i + 1] ?? ''}`
      const afterText = combined.slice(labelMatch.index + labelMatch[0].length, labelMatch.index + labelMatch[0].length + 80)
      const windowStart = Math.max(0, labelMatch.index - 20)
      const windowText = combined.slice(windowStart, labelMatch.index + labelMatch[0].length + 80)
      const rangeMatch =
        afterText.match(/(\d{1,2})\s*[\/月.]\s*(\d{1,2})\s*日?\s*(?:[~～\-－至到、])\s*(?:(\d{1,2})\s*[\/月.]\s*)?(\d{1,2})\s*日?/) ??
        windowText.match(/(\d{1,2})\s*[\/月.]\s*(\d{1,2})\s*日?\s*(?:[~～\-－至到、])\s*(?:(\d{1,2})\s*[\/月.]\s*)?(\d{1,2})\s*日?/)
      if (!rangeMatch) continue

      const startMonth = Number.parseInt(rangeMatch[1], 10)
      const startDay = Number.parseInt(rangeMatch[2], 10)
      const endMonth = rangeMatch[3] ? Number.parseInt(rangeMatch[3], 10) : startMonth
      const endDay = Number.parseInt(rangeMatch[4], 10)

      const startDate = rocCalendarToIsoDate(academicYear, semester, startMonth, startDay)
      const endDate = rocCalendarToIsoDate(academicYear, semester, endMonth, endDay)
      if (!startDate || !endDate || endDate < startDate) continue
      const durationDays = (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000
      if (durationDays > 4) continue

      // Only extract exact English exam date when explicitly stated near the label
      let englishExamDate: string | null = null
      const engMatch = windowText.match(/英文(?:科)?\s*[:：]?\s*(\d{1,2})\s*[\/月.]\s*(\d{1,2})\s*日?/)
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
    { grade: 7, pattern: /(?:七年級|7年級|國一|七上|七下)/ },
    { grade: 8, pattern: /(?:八年級|8年級|國二|八上|八下)/ },
    { grade: 9, pattern: /(?:九年級|9年級|國三|九上|九下)/ },
  ]
  const publisherGlobalRegex = new RegExp(KNOWN_PUBLISHERS.join('|'), 'g')
  const englishMentionRegex = /(?:英[語文]|English)/i

  const docMentionsEnglish = englishMentionRegex.test(text)
  const docIsEnglishScoped =
    meta.sourceKind === 'textbook_adoption' && /(?:英[語文]|English)/i.test(text.slice(0, 600))
  let currentSectionIsEnglish = false
  let activeTableGrades: Array<7 | 8 | 9> = []

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue

    const hasEnglish = englishMentionRegex.test(line)
    const hasOtherSubject = NON_ENGLISH_SUBJECT_PATTERN.test(line)
    const matchedGrades = gradeMatchers.filter((g) => g.pattern.test(line)).map((g) => g.grade)
    const matchedPublishers = [...line.matchAll(publisherGlobalRegex)].map((m) => m[0])

    // Track multi-column header rows like "科目 七年級 八年級 九年級"
    if (matchedGrades.length >= 2 && matchedPublishers.length === 0) {
      activeTableGrades = matchedGrades
      continue
    }

    // Track section headers like "七年級教科書" or "英語科教科書"
    if (hasEnglish && matchedPublishers.length === 0 && !hasOtherSubject) {
      currentSectionIsEnglish = true
      continue
    }
    if (hasOtherSubject && !hasEnglish && matchedPublishers.length === 0) {
      currentSectionIsEnglish = false
      continue
    }

    if (matchedPublishers.length === 0) continue

    // Strict English guard: never attribute Math/Chinese/Social Studies rows to English.
    if (hasOtherSubject && !hasEnglish) continue
    if (!hasEnglish && !currentSectionIsEnglish) {
      // Only allow implicit English when the entire snippet header clearly targets English
      // and the line does not name any other subject.
      if (!docIsEnglishScoped || !docMentionsEnglish) continue
    }

    // Case A: table row like "英語 康軒 翰林 翰林" following a 7/8/9 grade header
    if (hasEnglish && matchedGrades.length === 0 && activeTableGrades.length > 0) {
      const count = Math.min(activeTableGrades.length, matchedPublishers.length)
      for (let i = 0; i < count; i += 1) {
        const grade = activeTableGrades[i]
        if (seenGrades.has(grade)) continue
        seenGrades.add(grade)
        results.push({
          moeCode: meta.moeCode,
          academicYear,
          semester,
          grade,
          subject: 'english',
          publisher: matchedPublishers[i],
          edition: null,
          status: 'verified',
          sourceKind: meta.sourceKind,
          sourceUrl: meta.sourceUrl,
        })
      }
      continue
    }

    // Case B: single line with grade(s) and publisher(s)
    if (matchedGrades.length === 1) {
      const grade = matchedGrades[0]
      if (!seenGrades.has(grade)) {
        seenGrades.add(grade)
        results.push({
          moeCode: meta.moeCode,
          academicYear,
          semester,
          grade,
          subject: 'english',
          publisher: matchedPublishers[0],
          edition: null,
          status: 'verified',
          sourceKind: meta.sourceKind,
          sourceUrl: meta.sourceUrl,
        })
      }
    } else if (matchedGrades.length > 1 && matchedPublishers.length === matchedGrades.length) {
      for (let i = 0; i < matchedGrades.length; i += 1) {
        const grade = matchedGrades[i]
        if (seenGrades.has(grade)) continue
        seenGrades.add(grade)
        results.push({
          moeCode: meta.moeCode,
          academicYear,
          semester,
          grade,
          subject: 'english',
          publisher: matchedPublishers[i],
          edition: null,
          status: 'verified',
          sourceKind: meta.sourceKind,
          sourceUrl: meta.sourceUrl,
        })
      }
    } else if (matchedGrades.length > 1 && matchedPublishers.length === 1) {
      for (const grade of matchedGrades) {
        if (seenGrades.has(grade)) continue
        seenGrades.add(grade)
        results.push({
          moeCode: meta.moeCode,
          academicYear,
          semester,
          grade,
          subject: 'english',
          publisher: matchedPublishers[0],
          edition: null,
          status: 'verified',
          sourceKind: meta.sourceKind,
          sourceUrl: meta.sourceUrl,
        })
      }
    }
  }

  return results
}

export function reconcileTextbookAdoptions(candidates: SchoolTextbookAdoption[]): SchoolTextbookAdoption[] {
  const grouped = new Map<string, SchoolTextbookAdoption[]>()
  for (const c of candidates) {
    const key = `${c.moeCode}:${c.academicYear}:${c.semester ?? 'null'}:${c.grade}:${c.subject}`
    const list = grouped.get(key) ?? []
    list.push(c)
    grouped.set(key, list)
  }

  const resolved: SchoolTextbookAdoption[] = []
  for (const list of grouped.values()) {
    list.sort((a, b) => SOURCE_PRIORITY[b.sourceKind] - SOURCE_PRIORITY[a.sourceKind])
    const top = list[0]
    const topPriority = SOURCE_PRIORITY[top.sourceKind]
    const conflict = list.some(
      (other) => SOURCE_PRIORITY[other.sourceKind] === topPriority && other.publisher !== top.publisher,
    )
    resolved.push({
      ...top,
      status: conflict ? 'conflict' : top.status,
    })
  }
  return resolved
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

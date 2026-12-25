import {
  computeContentHash,
  extractAcademicTerm,
  extractExamEvents,
  extractExamScopes,
  extractTextbookAdoptions,
  reconcileExamEvents,
} from './parsers.js'
import type {
  SchoolExamEvent,
  SchoolExamScope,
  SchoolRecord,
  SchoolSourceRecord,
  SchoolTermRecord,
  SchoolTextbookAdoption,
  SourceKind,
} from './types.js'

const USER_AGENT = 'PaperBondSchoolVerifier/1.0 (+https://paperbond.jjmowlab.com/schools)'

const CANDIDATE_LINK_KEYWORDS = [
  '行事曆',
  '段考',
  '定期評量',
  '定期考查',
  '考試範圍',
  '教科書',
  '教材版本',
  '課本版本',
  '教務處',
]

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|li|tr|h[1-6]|br)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

export function discoverCandidateLinks(html: string, baseUrl: string): Array<{ url: string; title: string; kind: SourceKind }> {
  const results: Array<{ url: string; title: string; kind: SourceKind }> = []
  const seen = new Set<string>()
  const anchorRegex = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi

  for (const match of html.matchAll(anchorRegex)) {
    const rawHref = match[1]?.trim()
    const rawTitle = stripHtmlToText(match[2] ?? '').trim()
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) continue
    const combined = `${rawTitle} ${rawHref}`
    if (!CANDIDATE_LINK_KEYWORDS.some((kw) => combined.includes(kw))) continue

    let resolvedUrl: string
    try {
      resolvedUrl = new URL(rawHref, baseUrl).toString()
    } catch {
      continue
    }
    if (seen.has(resolvedUrl)) continue
    seen.add(resolvedUrl)

    const kind: SourceKind = /教科書|版本|課本/.test(combined)
      ? 'textbook_adoption'
      : /範圍/.test(combined)
        ? 'exam_scope'
        : /段考|評量|考查/.test(combined)
          ? 'exam_schedule'
          : /行事曆/.test(combined)
            ? 'calendar'
            : 'other'

    results.push({ url: resolvedUrl, title: rawTitle || resolvedUrl, kind })
    if (results.length >= 12) break
  }

  return results
}

export async function extractPdfText(buffer: Uint8Array): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const loadingTask = pdfjs.getDocument({ data: buffer, verbosity: 0 })
  const doc = await loadingTask.promise
  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const line = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
    pages.push(line)
  }
  await doc.destroy()
  return pages.join('\n')
}

export interface SchoolVerificationResult {
  school: SchoolRecord
  sources: SchoolSourceRecord[]
  terms: SchoolTermRecord[]
  examEvents: SchoolExamEvent[]
  examScopes: SchoolExamScope[]
  textbookAdoptions: SchoolTextbookAdoption[]
}

export async function verifySingleSchool(
  school: SchoolRecord,
  options: {
    academicYear: number
    semester: 1 | 2
    timeoutMs?: number
    knownHashes?: Set<string>
    fetchImpl?: typeof fetch
  },
): Promise<SchoolVerificationResult> {
  const now = new Date().toISOString()
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? 12_000

  if (!school.officialUrl) {
    return {
      school: { ...school, urlStatus: 'missing', verificationStatus: 'missing', lastVerifiedAt: now },
      sources: [],
      terms: [],
      examEvents: [],
      examScopes: [],
      textbookAdoptions: [],
    }
  }

  const sources: SchoolSourceRecord[] = []
  const candidateExams: SchoolExamEvent[] = []
  const adoptions: SchoolTextbookAdoption[] = []
  const scopes: SchoolExamScope[] = []
  let hasVerifiedCalendar = false

  try {
    const homeRes = await fetchImpl(school.officialUrl, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    })

    if (!homeRes.ok) {
      return {
        school: { ...school, urlStatus: 'unreachable', verificationStatus: 'unreachable', lastVerifiedAt: now },
        sources: [{
          moeCode: school.moeCode,
          sourceKind: 'other',
          title: 'School Homepage',
          sourceUrl: school.officialUrl,
          publishedDate: null,
          contentHash: null,
          mimeType: homeRes.headers.get('content-type'),
          httpStatus: homeRes.status,
          checkedAt: now,
          status: 'broken',
        }],
        terms: [],
        examEvents: [],
        examScopes: [],
        textbookAdoptions: [],
      }
    }

    const html = await homeRes.text()
    const links = discoverCandidateLinks(html, school.officialUrl)
    for (const link of links) {
      try {
        const docRes = await fetchImpl(link.url, {
          headers: { 'User-Agent': USER_AGENT },
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs),
        })
        if (!docRes.ok) continue

        const mime = docRes.headers.get('content-type') ?? ''
        const bytes = new Uint8Array(await docRes.arrayBuffer())
        const contentHash = computeContentHash(bytes)

        sources.push({
          moeCode: school.moeCode,
          sourceKind: link.kind,
          title: link.title,
          sourceUrl: link.url,
          publishedDate: null,
          contentHash,
          mimeType: mime,
          httpStatus: docRes.status,
          checkedAt: now,
          status: 'active',
        })

        if (options.knownHashes?.has(contentHash)) {
          continue
        }

        const text = mime.includes('pdf') || link.url.toLowerCase().endsWith('.pdf')
          ? await extractPdfText(bytes)
          : stripHtmlToText(new TextDecoder('utf-8', { fatal: false }).decode(bytes))

        const detectedTerm = extractAcademicTerm(text)
        const targetYear = detectedTerm?.academicYear ?? options.academicYear
        const targetSemester = detectedTerm?.semester ?? options.semester

        if (link.kind === 'calendar' && detectedTerm) {
          hasVerifiedCalendar = true
        }

        const events = extractExamEvents(text, targetYear, targetSemester, {
          moeCode: school.moeCode,
          sourceKind: link.kind,
          sourceUrl: link.url,
        })
        candidateExams.push(...events)

        const extractedAdoptions = extractTextbookAdoptions(text, targetYear, targetSemester, {
          moeCode: school.moeCode,
          sourceKind: link.kind,
          sourceUrl: link.url,
        })
        adoptions.push(...extractedAdoptions)

        if (link.kind === 'exam_scope') {
          const unitCodes = extractExamScopes(text)
          if (unitCodes.length > 0 && events[0]) {
            for (const grade of [7, 8, 9] as const) {
              scopes.push({
                moeCode: school.moeCode,
                examCode: events[0].examCode,
                grade,
                subject: 'english',
                unitCodes,
                rawScopeText: null,
                pageRange: null,
                supplementalNotes: null,
                status: 'verified',
                revision: 1,
                sourceKind: link.kind,
                sourceUrl: link.url,
              })
            }
          }
        }
      } catch {
        // Individual document link failure does not fail the whole school check
      }
    }

    const examEvents = reconcileExamEvents(candidateExams)
    const hasConflict = examEvents.some((e) => e.status === 'conflict')
    const verificationStatus = hasConflict
      ? 'conflict'
      : hasVerifiedCalendar && examEvents.length > 0 && adoptions.length > 0
        ? 'verified'
        : 'partial'

    const terms: SchoolTermRecord[] = hasVerifiedCalendar || examEvents.length > 0
      ? [{
          moeCode: school.moeCode,
          academicYear: options.academicYear,
          semester: options.semester,
          calendarStatus: hasVerifiedCalendar ? 'verified' : 'pending',
          calendarVersion: 1,
          termStartDate: null,
          termEndDate: null,
          lastCheckedAt: now,
        }]
      : []

    return {
      school: {
        ...school,
        urlStatus: 'valid',
        verificationStatus,
        lastVerifiedAt: now,
      },
      sources,
      terms,
      examEvents,
      examScopes: scopes,
      textbookAdoptions: adoptions,
    }
  } catch {
    return {
      school: { ...school, urlStatus: 'unreachable', verificationStatus: 'unreachable', lastVerifiedAt: now },
      sources,
      terms: [],
      examEvents: [],
      examScopes: [],
      textbookAdoptions: [],
    }
  }
}

export async function verifySchoolBatch(
  schools: SchoolRecord[],
  options: {
    academicYear: number
    semester: 1 | 2
    limit?: number
    delayMs?: number
    knownHashes?: Set<string>
  },
): Promise<SchoolVerificationResult[]> {
  const target = typeof options.limit === 'number' ? schools.slice(0, options.limit) : schools
  const delayMs = options.delayMs ?? 300
  const results: SchoolVerificationResult[] = []

  for (let i = 0; i < target.length; i += 1) {
    const result = await verifySingleSchool(target[i], options)
    results.push(result)
    if (delayMs > 0 && i < target.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }

  return results
}

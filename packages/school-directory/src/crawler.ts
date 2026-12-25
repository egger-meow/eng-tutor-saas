import {
  computeContentHash,
  decodeHtmlBytes,
  extractAcademicTerm,
  extractExamEvents,
  extractExamScopes,
  extractTextbookAdoptions,
  reconcileExamEvents,
  reconcileTextbookAdoptions,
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
  '選用版本',
  '教務處',
  '教學組',
  '註冊組',
]

const SKIP_EXTENSION_REGEX = /\.(?:jpg|jpeg|png|gif|webp|svg|ico|css|js|mp4|mp3|avi|zip|rar|7z|exe)$/i

const SKIP_TITLE_REGEX = /(?:段考試題|考古題|學區範圍|教師甄選|簡章|研習|獎助學金|成績優異|滿意度問卷|榮譽榜)/

const KIND_PRIORITY: Record<SourceKind, number> = {
  textbook_adoption: 5,
  exam_scope: 4,
  exam_schedule: 4,
  calendar: 3,
  correction_notice: 3,
  other: 1,
  moe_directory: 0,
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10)
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : ''
    })
}

export function stripHtmlToText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<\/(p|div|li|tr|h[1-6]|br)\s*>/gi, '\n')
      .replace(/<td\b[^>]*>|<th\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t\r]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

export function discoverCandidateLinks(
  html: string,
  baseUrl: string,
  maxLinks = 16,
  preferredYear?: number,
): Array<{ url: string; title: string; kind: SourceKind; score: number }> {
  const results: Array<{ url: string; title: string; kind: SourceKind; score: number }> = []
  const seen = new Set<string>()
  const anchorRegex = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi

  let baseOrigin = ''
  try {
    baseOrigin = new URL(baseUrl).origin
  } catch {
    baseOrigin = ''
  }

  for (const match of html.matchAll(anchorRegex)) {
    const rawHref = decodeHtmlEntities(match[1]?.trim() ?? '')
    const rawTitle = stripHtmlToText(match[2] ?? '').trim()
    if (!rawHref || /^(?:#|javascript:|mailto:|tel:|data:)/i.test(rawHref)) continue
    if (rawTitle && SKIP_TITLE_REGEX.test(rawTitle)) continue
    const combined = `${rawTitle} ${rawHref}`
    if (!CANDIDATE_LINK_KEYWORDS.some((kw) => combined.includes(kw))) continue

    let resolvedUrl: string
    try {
      const parsed = new URL(rawHref, baseUrl)
      if (!/^https?:$/i.test(parsed.protocol)) continue
      if (SKIP_EXTENSION_REGEX.test(parsed.pathname)) continue
      // Skip Google Calendar embed iframes (no server-rendered exam text in HTML)
      if (parsed.hostname === 'calendar.google.com') continue
      // Keep external links only if they explicitly match document keywords (avoid social media)
      if (baseOrigin && parsed.origin !== baseOrigin && !/(?:行事曆|段考|定期評量|考試範圍|教科書|版本)/.test(rawTitle)) {
        continue
      }
      parsed.hash = ''
      resolvedUrl = parsed.toString()
    } catch {
      continue
    }
    if (seen.has(resolvedUrl)) continue
    seen.add(resolvedUrl)

    const kind: SourceKind = /教科書|教材版本|課本版本|選用版本/.test(combined)
      ? 'textbook_adoption'
      : /範圍/.test(combined)
        ? 'exam_scope'
        : /段考|定期評量|定期考查/.test(combined)
          ? 'exam_schedule'
          : /行事曆/.test(combined)
            ? 'calendar'
            : 'other'

    let score = KIND_PRIORITY[kind]
    if (preferredYear && combined.includes(String(preferredYear))) score += 5
    if (resolvedUrl.toLowerCase().split('?')[0].endsWith('.pdf')) score += 2
    if (/(?:114|113|112|111|110)/.test(rawTitle) && !(preferredYear && rawTitle.includes(String(preferredYear)))) {
      score -= 3
    }

    results.push({ url: resolvedUrl, title: (rawTitle || resolvedUrl).slice(0, 200), kind, score })
  }

  results.sort((a, b) => b.score - a.score)
  return results.slice(0, maxLinks)
}

export async function extractPdfText(buffer: Uint8Array): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const loadingTask = pdfjs.getDocument({ data: buffer, verbosity: 0 })
  const doc = await loadingTask.promise
  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const lines: string[] = []
    let currentLine: string[] = []
    let lastY: number | null = null
    for (const item of content.items) {
      if (!('str' in item)) continue
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4 && currentLine.length > 0) {
        lines.push(currentLine.join(' ').trim())
        currentLine = []
      }
      if (item.str) currentLine.push(item.str)
      if ('hasEOL' in item && item.hasEOL && currentLine.length > 0) {
        lines.push(currentLine.join(' ').trim())
        currentLine = []
        lastY = null
      } else if (y !== null) {
        lastY = y
      }
    }
    if (currentLine.length > 0) {
      lines.push(currentLine.join(' ').trim())
    }
    pages.push(lines.filter(Boolean).join('\n'))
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

export function buildCandidateHomeUrls(officialUrl: string): string[] {
  const candidates: string[] = []
  const seen = new Set<string>()
  const add = (url: string) => {
    const trimmed = url.trim()
    if (!trimmed || seen.has(trimmed)) return
    seen.add(trimmed)
    candidates.push(trimmed)
  }

  add(officialUrl)
  if (/^http:\/\//i.test(officialUrl)) {
    add(officialUrl.replace(/^http:\/\//i, 'https://'))
  }
  try {
    const parsed = new URL(officialUrl)
    if (parsed.hostname.toLowerCase().startsWith('www.')) {
      const bare = new URL(parsed.toString())
      bare.protocol = 'https:'
      bare.hostname = parsed.hostname.slice(4)
      add(bare.toString())
    }
  } catch {
    // Ignore malformed URLs; original URL fetch will surface failure
  }
  return candidates
}

export function extractMetaRefreshUrl(html: string, baseUrl: string): string | null {
  const metaMatch = html.match(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["']([^"']+)["'][^>]*>/i)
    ?? html.match(/<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/i)
  if (!metaMatch) return null
  const content = decodeHtmlEntities(metaMatch[1] ?? '')
  const urlMatch = content.match(/url\s*=\s*['"]?([^'";\s]+)/i)
  if (!urlMatch) return null
  const target = urlMatch[1].trim()
  if (!target || /^(?:javascript:|data:)/i.test(target)) return null
  try {
    const resolved = new URL(target, baseUrl)
    if (!/^https?:$/i.test(resolved.protocol)) return null
    return resolved.toString()
  } catch {
    return null
  }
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
    let homeRes: Response | null = null
    let lastHomeErr: unknown = null
    for (const candidateUrl of buildCandidateHomeUrls(school.officialUrl)) {
      try {
        const res = await fetchImpl(candidateUrl, {
          headers: { 'User-Agent': USER_AGENT },
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs),
        })
        homeRes = res
        if (res.ok) break
      } catch (err) {
        lastHomeErr = err
      }
    }
    if (!homeRes) {
      throw lastHomeErr ?? new Error('All candidate homepage URLs failed')
    }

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

    let homeBytes = new Uint8Array(await homeRes.arrayBuffer())
    let homeContentType = homeRes.headers.get('content-type')
    let html = decodeHtmlBytes(homeBytes, homeContentType)
    let effectiveBaseUrl = homeRes.url || school.officialUrl

    // Follow up to 2 <meta http-equiv="refresh" content="...;url=..."> redirects on stub homepages
    const seenRefresh = new Set<string>([effectiveBaseUrl])
    for (let hop = 0; hop < 2; hop += 1) {
      const refreshUrl = extractMetaRefreshUrl(html, effectiveBaseUrl)
      if (!refreshUrl || seenRefresh.has(refreshUrl)) break
      seenRefresh.add(refreshUrl)
      try {
        const refreshRes = await fetchImpl(refreshUrl, {
          headers: { 'User-Agent': USER_AGENT },
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs),
        })
        if (!refreshRes.ok) break
        homeBytes = new Uint8Array(await refreshRes.arrayBuffer())
        homeContentType = refreshRes.headers.get('content-type')
        html = decodeHtmlBytes(homeBytes, homeContentType)
        effectiveBaseUrl = refreshRes.url || refreshUrl
      } catch {
        break
      }
    }

    const queue = discoverCandidateLinks(html, effectiveBaseUrl, 12, options.academicYear)
    const visited = new Set<string>([effectiveBaseUrl])
    let expandedPages = 0

    while (queue.length > 0 && visited.size < 18) {
      const link = queue.shift()!
      if (visited.has(link.url)) continue
      visited.add(link.url)

      try {
        const docRes = await fetchImpl(link.url, {
          headers: { 'User-Agent': USER_AGENT },
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs),
        })
        if (!docRes.ok) continue

        const mime = docRes.headers.get('content-type') ?? ''
        const bytes = new Uint8Array(await docRes.arrayBuffer())
        // Skip very large binaries (> 10MB)
        if (bytes.byteLength > 10 * 1024 * 1024) continue
        const contentHash = computeContentHash(bytes)

        sources.push({
          moeCode: school.moeCode,
          sourceKind: link.kind,
          title: link.title,
          sourceUrl: link.url,
          publishedDate: null,
          contentHash,
          mimeType: mime.slice(0, 120),
          httpStatus: docRes.status,
          checkedAt: now,
          status: 'active',
        })

        if (options.knownHashes?.has(contentHash)) {
          continue
        }

        const isPdf = mime.toLowerCase().includes('pdf') || link.url.toLowerCase().split('?')[0].endsWith('.pdf')
        const isHtml = mime.toLowerCase().includes('html') || (!isPdf && mime.toLowerCase().startsWith('text/'))
        let text = ''
        if (isPdf) {
          try {
            text = await extractPdfText(bytes)
          } catch {
            sources[sources.length - 1].status = 'parse_failed'
            continue
          }
        } else if (isHtml) {
          const docHtml = decodeHtmlBytes(bytes, mime)
          // One-hop expansion from office pages or CMS category/list pages (e.g. RPage /p/412-..., /p/426-...)
          if (expandedPages < 4 && (link.kind === 'other' || /\/p\/(?:403|412|426)-/.test(link.url))) {
            expandedPages += 1
            const nested = discoverCandidateLinks(docHtml, docRes.url || link.url, 6, options.academicYear)
            for (const n of nested) {
              if (!visited.has(n.url) && n.kind !== 'other') {
                queue.unshift(n)
              }
            }
          }
          text = stripHtmlToText(docHtml)
        } else {
          continue
        }

        if (!text) continue

        const detectedTerm = extractAcademicTerm(text)
        const targetYear = detectedTerm?.academicYear ?? options.academicYear
        const targetSemester = detectedTerm?.semester ?? options.semester
        const isCurrentYear = targetYear === options.academicYear
        const isCurrentTerm = isCurrentYear && targetSemester === options.semester

        // Ignore prior/future academic-year documents so old schedules never pollute current term data
        if (detectedTerm && !isCurrentYear) {
          continue
        }

        if (link.kind === 'calendar' && isCurrentTerm) {
          hasVerifiedCalendar = true
        }

        if (isCurrentTerm) {
          const events = extractExamEvents(text, targetYear, targetSemester, {
            moeCode: school.moeCode,
            sourceKind: link.kind,
            sourceUrl: link.url,
          })
          candidateExams.push(...events)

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
        }

        if (isCurrentYear) {
          const extractedAdoptions = extractTextbookAdoptions(text, targetYear, targetSemester, {
            moeCode: school.moeCode,
            sourceKind: link.kind,
            sourceUrl: link.url,
          })
          adoptions.push(...extractedAdoptions)
        }
      } catch {
        // Individual document link failure does not fail the whole school check
      }
    }

    const examEvents = reconcileExamEvents(candidateExams)
    const reconciledAdoptions = reconcileTextbookAdoptions(adoptions)
    const hasConflict = examEvents.some((e) => e.status === 'conflict') || reconciledAdoptions.some((a) => a.status === 'conflict')
    const verificationStatus = hasConflict
      ? 'conflict'
      : hasVerifiedCalendar && examEvents.length > 0 && reconciledAdoptions.length > 0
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
      textbookAdoptions: reconciledAdoptions,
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
    concurrency?: number
    timeoutMs?: number
    delayMs?: number
    knownHashes?: Set<string>
    onResult?: (result: SchoolVerificationResult, completed: number, total: number) => Promise<void> | void
  },
): Promise<SchoolVerificationResult[]> {
  const target = typeof options.limit === 'number' ? schools.slice(0, options.limit) : schools
  const concurrency = Math.max(1, Math.min(options.concurrency ?? 6, 16))
  const delayMs = options.delayMs ?? 150
  const results = new Array<SchoolVerificationResult>(target.length)
  let nextIndex = 0
  let completed = 0

  async function worker() {
    while (true) {
      const idx = nextIndex
      nextIndex += 1
      if (idx >= target.length) break
      const result = await verifySingleSchool(target[idx], {
        academicYear: options.academicYear,
        semester: options.semester,
        timeoutMs: options.timeoutMs,
        knownHashes: options.knownHashes,
      })
      results[idx] = result
      completed += 1
      if (options.onResult) {
        await options.onResult(result, completed, target.length)
      }
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs))
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, target.length || 1) }, () => worker()))
  return results
}

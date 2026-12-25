import { readFile } from 'node:fs/promises'
import type { SchoolVerificationResult } from './crawler.js'
import type { SchoolRecord } from './types.js'

export interface SupabaseRestConfig {
  url: string
  secretKey: string
}

export async function loadSupabaseConfig(envFilePath?: string): Promise<SupabaseRestConfig> {
  let url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? ''
  let secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

  if ((!url || !secretKey) && envFilePath) {
    const raw = await readFile(envFilePath, 'utf8')
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eq = trimmed.indexOf('=')
      if (eq === -1) continue
      const key = trimmed.slice(0, eq).trim()
      let val = trimmed.slice(eq + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      if (!url && (key === 'SUPABASE_URL' || key === 'VITE_SUPABASE_URL')) url = val
      if (!secretKey && (key === 'SUPABASE_SECRET_KEY' || key === 'SUPABASE_SERVICE_ROLE_KEY')) secretKey = val
    }
  }

  if (!url || !secretKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY (pass --env-file <path> or export env vars).')
  }

  return { url: url.replace(/\/+$/, ''), secretKey }
}

function buildHeaders(config: SupabaseRestConfig, prefer?: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: config.secretKey,
    Authorization: `Bearer ${config.secretKey}`,
    'Content-Type': 'application/json',
  }
  if (prefer) headers.Prefer = prefer
  return headers
}

async function restRequest<T>(
  config: SupabaseRestConfig,
  path: string,
  init: RequestInit & { prefer?: string } = {},
): Promise<T> {
  const { prefer, ...rest } = init
  const res = await fetch(`${config.url}/rest/v1/${path}`, {
    ...rest,
    headers: {
      ...buildHeaders(config, prefer),
      ...(rest.headers as Record<string, string> | undefined),
    },
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Supabase REST ${rest.method ?? 'GET'} ${path} failed (${res.status}): ${body.slice(0, 500)}`)
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  if (!text) return undefined as T
  return JSON.parse(text) as T
}

export function toSchoolDbRow(school: SchoolRecord) {
  return {
    moe_code: school.moeCode,
    name: school.name,
    short_name: school.shortName,
    school_type: school.schoolType,
    ownership: school.ownership,
    city: school.city,
    district: school.district,
    address: school.address,
    phone: school.phone,
    official_url: school.officialUrl,
    url_status: school.urlStatus,
    operating_status: school.operatingStatus,
    moe_academic_year: school.moeAcademicYear,
    verification_status: school.verificationStatus,
    last_verified_at: school.lastVerifiedAt,
    updated_at: new Date().toISOString(),
  }
}

export async function seedSchoolsToSupabase(
  config: SupabaseRestConfig,
  schools: SchoolRecord[],
  chunkSize = 200,
): Promise<Map<string, string>> {
  const idByMoeCode = new Map<string, string>()

  for (let i = 0; i < schools.length; i += chunkSize) {
    const batch = schools.slice(i, i + chunkSize).map(toSchoolDbRow)
    const rows = await restRequest<Array<{ id: string; moe_code: string }>>(
      config,
      'schools?on_conflict=moe_code&select=id,moe_code',
      {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=representation',
        body: JSON.stringify(batch),
      },
    )
    for (const row of rows) {
      idByMoeCode.set(row.moe_code, row.id)
    }
  }

  return idByMoeCode
}

export async function fetchSchoolIdMap(config: SupabaseRestConfig): Promise<Map<string, string>> {
  const idByMoeCode = new Map<string, string>()
  let offset = 0
  const pageSize = 1000
  while (true) {
    const rows = await restRequest<Array<{ id: string; moe_code: string }>>(
      config,
      `schools?select=id,moe_code&order=moe_code.asc&limit=${pageSize}&offset=${offset}`,
    )
    for (const row of rows) {
      idByMoeCode.set(row.moe_code, row.id)
    }
    if (rows.length < pageSize) break
    offset += pageSize
  }
  return idByMoeCode
}

export async function createCollectionRun(
  config: SupabaseRestConfig,
  runKind: 'moe_sync' | 'term_batch' | 'incremental_check' | 'exam_window_check' | 'manual_audit',
  metrics: Record<string, unknown> = {},
): Promise<string> {
  const rows = await restRequest<Array<{ id: string }>>(
    config,
    'school_collection_runs?select=id',
    {
      method: 'POST',
      prefer: 'return=representation',
      body: JSON.stringify([{ run_kind: runKind, status: 'running', metrics }]),
    },
  )
  return rows[0].id
}

export async function finishCollectionRun(
  config: SupabaseRestConfig,
  runId: string,
  status: 'succeeded' | 'partial' | 'failed',
  metrics: Record<string, unknown>,
  failureReason?: string | null,
): Promise<void> {
  await restRequest(
    config,
    `school_collection_runs?id=eq.${encodeURIComponent(runId)}`,
    {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: JSON.stringify({
        status,
        finished_at: new Date().toISOString(),
        failure_reason: failureReason ?? null,
        metrics,
      }),
    },
  )
}

export interface SyncMetrics {
  schoolsUpdated: number
  sourcesUpserted: number
  termsUpserted: number
  examEventsUpserted: number
  examScopesUpserted: number
  textbookAdoptionsUpserted: number
}

export async function syncVerificationResultsToSupabase(
  config: SupabaseRestConfig,
  results: SchoolVerificationResult[],
  idByMoeCodeInput?: Map<string, string>,
): Promise<SyncMetrics> {
  const metrics: SyncMetrics = {
    schoolsUpdated: 0,
    sourcesUpserted: 0,
    termsUpserted: 0,
    examEventsUpserted: 0,
    examScopesUpserted: 0,
    textbookAdoptionsUpserted: 0,
  }

  if (results.length === 0) return metrics

  const idByMoeCode = idByMoeCodeInput ?? (await fetchSchoolIdMap(config))

  // 1. Update school verification statuses in chunks
  const missingSchools = results.filter((r) => !idByMoeCode.has(r.school.moeCode)).map((r) => r.school)
  if (missingSchools.length > 0) {
    const seeded = await seedSchoolsToSupabase(config, missingSchools)
    for (const [k, v] of seeded) idByMoeCode.set(k, v)
  }

  for (let i = 0; i < results.length; i += 200) {
    const batch = results.slice(i, i + 200).map((r) => toSchoolDbRow(r.school))
    await restRequest(config, 'schools?on_conflict=moe_code', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: JSON.stringify(batch),
    })
    metrics.schoolsUpdated += batch.length
  }

  // 2. Upsert school_sources (deduplicated by school_id + source_url)
  const sourceIdByKey = new Map<string, string>()
  const sourceRowsMap = new Map<string, Record<string, unknown>>()
  for (const r of results) {
    const schoolId = idByMoeCode.get(r.school.moeCode)
    if (!schoolId) continue
    for (const s of r.sources) {
      const key = `${schoolId}|${s.sourceUrl}`
      sourceRowsMap.set(key, {
        school_id: schoolId,
        source_kind: s.sourceKind,
        title: s.title,
        source_url: s.sourceUrl,
        published_date: s.publishedDate,
        content_hash: s.contentHash,
        mime_type: s.mimeType,
        http_status: s.httpStatus,
        checked_at: s.checkedAt,
        status: s.status,
      })
    }
  }

  const sourceRows = [...sourceRowsMap.values()]
  for (let i = 0; i < sourceRows.length; i += 100) {
    const batch = sourceRows.slice(i, i + 100)
    const returned = await restRequest<Array<{ id: string; school_id: string; source_url: string }>>(
      config,
      'school_sources?on_conflict=school_id,source_url&select=id,school_id,source_url',
      {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=representation',
        body: JSON.stringify(batch),
      },
    )
    for (const row of returned) {
      sourceIdByKey.set(`${row.school_id}|${row.source_url}`, row.id)
    }
    metrics.sourcesUpserted += returned.length
  }

  // 3. Upsert school_terms (unique: school_id, academic_year, semester)
  const termIdByKey = new Map<string, string>()
  const termRowsMap = new Map<string, Record<string, unknown>>()
  for (const r of results) {
    const schoolId = idByMoeCode.get(r.school.moeCode)
    if (!schoolId) continue
    for (const t of r.terms) {
      const key = `${schoolId}|${t.academicYear}|${t.semester}`
      termRowsMap.set(key, {
        school_id: schoolId,
        academic_year: t.academicYear,
        semester: t.semester,
        calendar_status: t.calendarStatus,
        calendar_version: t.calendarVersion,
        term_start_date: t.termStartDate,
        term_end_date: t.termEndDate,
        last_checked_at: t.lastCheckedAt,
      })
    }
    // Ensure terms exist for any exam event even if terms[] omitted it
    for (const e of r.examEvents) {
      const key = `${schoolId}|${e.academicYear}|${e.semester}`
      if (!termRowsMap.has(key)) {
        termRowsMap.set(key, {
          school_id: schoolId,
          academic_year: e.academicYear,
          semester: e.semester,
          calendar_status: 'pending',
          calendar_version: 1,
          term_start_date: null,
          term_end_date: null,
          last_checked_at: r.school.lastVerifiedAt,
        })
      }
    }
  }

  const termRows = [...termRowsMap.values()]
  for (let i = 0; i < termRows.length; i += 100) {
    const batch = termRows.slice(i, i + 100)
    const returned = await restRequest<Array<{ id: string; school_id: string; academic_year: number; semester: number }>>(
      config,
      'school_terms?on_conflict=school_id,academic_year,semester&select=id,school_id,academic_year,semester',
      {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=representation',
        body: JSON.stringify(batch),
      },
    )
    for (const row of returned) {
      termIdByKey.set(`${row.school_id}|${row.academic_year}|${row.semester}`, row.id)
    }
    metrics.termsUpserted += returned.length
  }

  // 4. Sync school_exam_events idempotently by (school_term_id, exam_code)
  const termIds = [...new Set(termIdByKey.values())]
  const existingEventIdByKey = new Map<string, string>()
  for (let i = 0; i < termIds.length; i += 100) {
    const slice = termIds.slice(i, i + 100).join(',')
    const existing = await restRequest<Array<{ id: string; school_term_id: string; exam_code: string }>>(
      config,
      `school_exam_events?school_term_id=in.(${slice})&select=id,school_term_id,exam_code`,
    )
    for (const row of existing) {
      existingEventIdByKey.set(`${row.school_term_id}|${row.exam_code}`, row.id)
    }
  }

  const eventIdBySchoolExam = new Map<string, string>()
  for (const r of results) {
    const schoolId = idByMoeCode.get(r.school.moeCode)
    if (!schoolId) continue
    for (const e of r.examEvents) {
      const termId = termIdByKey.get(`${schoolId}|${e.academicYear}|${e.semester}`)
      if (!termId) continue
      const sourceId = sourceIdByKey.get(`${schoolId}|${e.sourceUrl}`) ?? null
      const key = `${termId}|${e.examCode}`
      const payload = {
        school_term_id: termId,
        school_id: schoolId,
        exam_code: e.examCode,
        exam_label: e.examLabel,
        applicable_grades: e.applicableGrades,
        start_date: e.startDate,
        end_date: e.endDate,
        english_exam_date: e.englishExamDate,
        status: e.status,
        revision: e.revision,
        source_id: sourceId,
        updated_at: new Date().toISOString(),
      }
      const existingId = existingEventIdByKey.get(key)
      if (existingId) {
        await restRequest(config, `school_exam_events?id=eq.${encodeURIComponent(existingId)}`, {
          method: 'PATCH',
          prefer: 'return=minimal',
          body: JSON.stringify(payload),
        })
        eventIdBySchoolExam.set(`${schoolId}|${e.examCode}`, existingId)
      } else {
        const inserted = await restRequest<Array<{ id: string }>>(
          config,
          'school_exam_events?select=id',
          {
            method: 'POST',
            prefer: 'return=representation',
            body: JSON.stringify([payload]),
          },
        )
        const id = inserted[0].id
        existingEventIdByKey.set(key, id)
        eventIdBySchoolExam.set(`${schoolId}|${e.examCode}`, id)
      }
      metrics.examEventsUpserted += 1
    }
  }

  // 5. Upsert school_exam_scopes (unique: exam_event_id, grade, subject)
  const scopeRowsMap = new Map<string, Record<string, unknown>>()
  for (const r of results) {
    const schoolId = idByMoeCode.get(r.school.moeCode)
    if (!schoolId) continue
    for (const sc of r.examScopes) {
      const eventId = eventIdBySchoolExam.get(`${schoolId}|${sc.examCode}`)
      if (!eventId) continue
      const sourceId = sourceIdByKey.get(`${schoolId}|${sc.sourceUrl}`) ?? null
      scopeRowsMap.set(`${eventId}|${sc.grade}|${sc.subject}`, {
        exam_event_id: eventId,
        school_id: schoolId,
        grade: sc.grade,
        subject: sc.subject,
        unit_codes: sc.unitCodes,
        raw_scope_text: sc.rawScopeText,
        page_range: sc.pageRange,
        supplemental_notes: sc.supplementalNotes,
        status: sc.status,
        revision: sc.revision,
        source_id: sourceId,
        updated_at: new Date().toISOString(),
      })
    }
  }

  const scopeRows = [...scopeRowsMap.values()]
  for (let i = 0; i < scopeRows.length; i += 100) {
    const batch = scopeRows.slice(i, i + 100)
    await restRequest(config, 'school_exam_scopes?on_conflict=exam_event_id,grade,subject', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: JSON.stringify(batch),
    })
    metrics.examScopesUpserted += batch.length
  }

  // 6. Upsert school_textbook_adoptions (unique nulls not distinct: school_id, academic_year, semester, grade, subject)
  const adoptionRowsMap = new Map<string, Record<string, unknown>>()
  for (const r of results) {
    const schoolId = idByMoeCode.get(r.school.moeCode)
    if (!schoolId) continue
    for (const a of r.textbookAdoptions) {
      const sourceId = sourceIdByKey.get(`${schoolId}|${a.sourceUrl}`) ?? null
      const key = `${schoolId}|${a.academicYear}|${a.semester ?? 'null'}|${a.grade}|${a.subject}`
      adoptionRowsMap.set(key, {
        school_id: schoolId,
        academic_year: a.academicYear,
        semester: a.semester,
        grade: a.grade,
        subject: a.subject,
        publisher: a.publisher,
        edition: a.edition,
        status: a.status,
        source_id: sourceId,
        updated_at: new Date().toISOString(),
      })
    }
  }

  const adoptionRows = [...adoptionRowsMap.values()]
  for (let i = 0; i < adoptionRows.length; i += 100) {
    const batch = adoptionRows.slice(i, i + 100)
    await restRequest(
      config,
      'school_textbook_adoptions?on_conflict=school_id,academic_year,semester,grade,subject',
      {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: JSON.stringify(batch),
      },
    )
    metrics.textbookAdoptionsUpserted += batch.length
  }

  return metrics
}

export async function fetchProductionCoverageSummary(
  config: SupabaseRestConfig,
  academicYear: number,
  semester: 1 | 2,
): Promise<unknown> {
  return restRequest(config, 'rpc/get_public_school_coverage_summary', {
    method: 'POST',
    body: JSON.stringify({
      p_academic_year: academicYear,
      p_semester: semester,
    }),
  })
}

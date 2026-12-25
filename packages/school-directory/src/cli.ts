import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { computeNationwideCoverage } from './coverage.js'
import { verifySchoolBatch, type SchoolVerificationResult } from './crawler.js'
import { fetchMoeDirectorySnapshot } from './moe-importer.js'
import {
  createCollectionRun,
  fetchProductionCoverageSummary,
  fetchSchoolIdMap,
  finishCollectionRun,
  loadSupabaseConfig,
  seedSchoolsToSupabase,
  syncVerificationResultsToSupabase,
} from './supabase-sync.js'
import type { SchoolDirectorySnapshot } from './types.js'

const DEFAULT_SNAPSHOT_PATH = resolve(process.cwd(), 'data/schools/moe-junior-high-directory.json')
const DEFAULT_RESULTS_PATH = resolve(process.cwd(), 'output/school-verification/results.jsonl')

function getFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag)
  if (idx === -1) return undefined
  return args[idx + 1]
}

async function loadSnapshot(path = DEFAULT_SNAPSHOT_PATH): Promise<SchoolDirectorySnapshot> {
  const raw = await readFile(path, 'utf8')
  return JSON.parse(raw) as SchoolDirectorySnapshot
}

async function loadResultsJsonl(path: string): Promise<SchoolVerificationResult[]> {
  try {
    const raw = await readFile(path, 'utf8')
    const out: SchoolVerificationResult[] = []
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed) continue
      out.push(JSON.parse(trimmed) as SchoolVerificationResult)
    }
    return out
  } catch {
    return []
  }
}

async function runSyncMoe(outputPath = DEFAULT_SNAPSHOT_PATH) {
  const snapshot = await fetchMoeDirectorySnapshot()
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
  console.log(
    `Synced MOE directory (academic year ${snapshot.academicYear}): ${snapshot.counts.total} schools ` +
    `(${snapshot.counts.juniorHigh} junior high, ${snapshot.counts.affiliatedJuniorHigh} affiliated) -> ${outputPath}`,
  )
}

async function runReportCoverage(inputPath = DEFAULT_SNAPSHOT_PATH) {
  const snapshot = await loadSnapshot(inputPath)
  const summary = computeNationwideCoverage({ schools: snapshot.schools, academicYear: snapshot.academicYear })
  console.log(JSON.stringify(summary, null, 2))
}

async function runSeedDb(args: string[]) {
  const envFile = getFlag(args, '--env-file')
  const config = await loadSupabaseConfig(envFile)
  const snapshot = await loadSnapshot(getFlag(args, '--snapshot') ?? DEFAULT_SNAPSHOT_PATH)
  const idMap = await seedSchoolsToSupabase(config, snapshot.schools)
  console.log(`Seeded ${idMap.size} schools (academic year ${snapshot.academicYear}) into Supabase public.schools.`)
}

async function runVerifyBatch(args: string[]) {
  const snapshot = await loadSnapshot(getFlag(args, '--snapshot') ?? DEFAULT_SNAPSHOT_PATH)
  const limitRaw = getFlag(args, '--limit') ?? (args[0] && !args[0].startsWith('--') ? args[0] : undefined)
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : undefined
  const concurrency = Number.parseInt(getFlag(args, '--concurrency') ?? '8', 10)
  const timeoutMs = Number.parseInt(getFlag(args, '--timeout-ms') ?? '10000', 10)
  const semester = (Number.parseInt(getFlag(args, '--semester') ?? '1', 10) === 2 ? 2 : 1) as 1 | 2
  const outputPath = resolve(getFlag(args, '--output') ?? DEFAULT_RESULTS_PATH)
  const resume = args.includes('--resume')

  await mkdir(dirname(outputPath), { recursive: true })
  const existing = resume ? await loadResultsJsonl(outputPath) : []
  const existingCodes = new Set(existing.map((r) => r.school.moeCode))
  if (!resume) {
    await writeFile(outputPath, '', 'utf8')
  }

  const remaining = snapshot.schools.filter((s) => !existingCodes.has(s.moeCode))
  const target = typeof limit === 'number' && Number.isFinite(limit) && limit > 0
    ? remaining.slice(0, limit)
    : remaining

  console.log(
    `Starting verification: year=${snapshot.academicYear} sem=${semester} ` +
    `target=${target.length} (skipped=${existingCodes.size}) concurrency=${concurrency} timeoutMs=${timeoutMs} -> ${outputPath}`,
  )

  const counts = {
    verified: 0,
    partial: 0,
    conflict: 0,
    unreachable: 0,
    missing: 0,
    withExams: 0,
    withAdoptions: 0,
    withScopes: 0,
  }

  const results = await verifySchoolBatch(target, {
    academicYear: snapshot.academicYear,
    semester,
    concurrency,
    timeoutMs,
    delayMs: 100,
    onResult: async (result, completed, total) => {
      await appendFile(outputPath, `${JSON.stringify(result)}\n`, 'utf8')
      const st = result.school.verificationStatus
      if (st in counts) counts[st as keyof typeof counts] += 1
      if (result.examEvents.length > 0) counts.withExams += 1
      if (result.textbookAdoptions.length > 0) counts.withAdoptions += 1
      if (result.examScopes.length > 0) counts.withScopes += 1
      if (completed % 25 === 0 || completed === total) {
        console.log(
          `Progress ${completed}/${total}: verified=${counts.verified} partial=${counts.partial} ` +
          `conflict=${counts.conflict} unreachable=${counts.unreachable} missing=${counts.missing} ` +
          `exams=${counts.withExams} adoptions=${counts.withAdoptions} scopes=${counts.withScopes}`,
        )
      }
    },
  })

  console.log(`Completed ${results.length} schools -> ${outputPath}`)
}

async function runSyncDb(args: string[]) {
  const envFile = getFlag(args, '--env-file')
  const resultsPath = resolve(getFlag(args, '--input') ?? DEFAULT_RESULTS_PATH)
  const semester = (Number.parseInt(getFlag(args, '--semester') ?? '1', 10) === 2 ? 2 : 1) as 1 | 2
  const config = await loadSupabaseConfig(envFile)
  const results = await loadResultsJsonl(resultsPath)
  const snapshot = await loadSnapshot(getFlag(args, '--snapshot') ?? DEFAULT_SNAPSHOT_PATH)

  // Deduplicate by moeCode keeping latest entry
  const byCode = new Map<string, SchoolVerificationResult>()
  for (const r of results) byCode.set(r.school.moeCode, r)
  const deduped = [...byCode.values()]

  const runId = await createCollectionRun(config, 'term_batch', {
    academicYear: snapshot.academicYear,
    semester,
    inputSchools: deduped.length,
  })

  try {
    const idMap = await fetchSchoolIdMap(config)
    const metrics = await syncVerificationResultsToSupabase(config, deduped, idMap)
    const coverage = await fetchProductionCoverageSummary(config, snapshot.academicYear, semester)
    await finishCollectionRun(config, runId, 'succeeded', { ...metrics, coverage })
    console.log('Sync complete:', JSON.stringify(metrics, null, 2))
    console.log('Production coverage summary:', JSON.stringify(coverage, null, 2))
  } catch (error) {
    await finishCollectionRun(
      config,
      runId,
      'failed',
      { inputSchools: deduped.length },
      error instanceof Error ? error.message : String(error),
    )
    throw error
  }
}

async function runDbCoverage(args: string[]) {
  const envFile = getFlag(args, '--env-file')
  const semester = (Number.parseInt(getFlag(args, '--semester') ?? '1', 10) === 2 ? 2 : 1) as 1 | 2
  const config = await loadSupabaseConfig(envFile)
  const snapshot = await loadSnapshot(getFlag(args, '--snapshot') ?? DEFAULT_SNAPSHOT_PATH)
  const coverage = await fetchProductionCoverageSummary(config, snapshot.academicYear, semester)
  console.log(JSON.stringify(coverage, null, 2))
}

async function main() {
  const [command, ...rest] = process.argv.slice(2)
  if (command === 'sync-moe') {
    await runSyncMoe(rest[0])
    return
  }
  if (command === 'report-coverage') {
    await runReportCoverage(rest[0])
    return
  }
  if (command === 'seed-db') {
    await runSeedDb(rest)
    return
  }
  if (command === 'verify-batch') {
    await runVerifyBatch(rest)
    return
  }
  if (command === 'sync-db') {
    await runSyncDb(rest)
    return
  }
  if (command === 'db-coverage') {
    await runDbCoverage(rest)
    return
  }
  console.error(
    'Usage: pnpm school-directory <sync-moe|report-coverage|seed-db|verify-batch|sync-db|db-coverage> [options]',
  )
  process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})

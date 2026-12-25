import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { computeNationwideCoverage } from './coverage.js'
import { verifySchoolBatch } from './crawler.js'
import { fetchMoeDirectorySnapshot } from './moe-importer.js'
import type { SchoolDirectorySnapshot } from './types.js'

const DEFAULT_SNAPSHOT_PATH = resolve(process.cwd(), 'data/schools/moe-junior-high-directory.json')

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
  const raw = await readFile(inputPath, 'utf8')
  const snapshot = JSON.parse(raw) as SchoolDirectorySnapshot
  const summary = computeNationwideCoverage({ schools: snapshot.schools, academicYear: snapshot.academicYear })
  console.log(JSON.stringify(summary, null, 2))
}

async function runVerifyBatch(limitArg?: string) {
  const raw = await readFile(DEFAULT_SNAPSHOT_PATH, 'utf8')
  const snapshot = JSON.parse(raw) as SchoolDirectorySnapshot
  const limit = limitArg ? Number.parseInt(limitArg, 10) : 10
  const results = await verifySchoolBatch(snapshot.schools, {
    academicYear: snapshot.academicYear,
    semester: 1,
    limit: Number.isFinite(limit) && limit > 0 ? limit : 10,
  })
  const updatedMap = new Map(results.map((r) => [r.school.moeCode, r.school]))
  const updatedSnapshot: SchoolDirectorySnapshot = {
    ...snapshot,
    generatedAt: new Date().toISOString(),
    schools: snapshot.schools.map((s) => updatedMap.get(s.moeCode) ?? s),
  }
  await writeFile(DEFAULT_SNAPSHOT_PATH, `${JSON.stringify(updatedSnapshot, null, 2)}\n`, 'utf8')
  console.log(`Verified ${results.length} schools and updated ${DEFAULT_SNAPSHOT_PATH}`)
}

async function main() {
  const [command, arg] = process.argv.slice(2)
  if (command === 'sync-moe') {
    await runSyncMoe(arg)
    return
  }
  if (command === 'report-coverage') {
    await runReportCoverage(arg)
    return
  }
  if (command === 'verify-batch') {
    await runVerifyBatch(arg)
    return
  }
  console.error('Usage: pnpm school-directory <sync-moe|report-coverage|verify-batch> [arg]')
  process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})

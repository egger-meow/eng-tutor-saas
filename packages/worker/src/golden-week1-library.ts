import { validateConsumerRelease } from './consumer-release-policy.js'
import { buildGoldenEditions } from './golden-week1-editions.js'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { isAbsolute, resolve } from 'node:path'
import {
  CURRENT_PDF_RENDERER_VERSION,
  validateCurriculumPackageForFinisher,
  type CurriculumPackage,
} from '@paper-english/generator'
import {
  inspectCurriculumPdfPair,
  renderCurriculumPackageBytes,
  type CurriculumPdfBytes,
  type CurriculumPdfPairInspection,
} from '@paper-english/pdf'
import type { WorkerClient } from './pipeline.js'

export const DEFAULT_GOLDEN_LIBRARY_DIR = 'content/golden-week1'
const BUCKET = 'weekly-materials'
const SLUG_RE = /^[a-z0-9][a-z0-9_-]{2,80}$/u

export type GoldenLevelTier = 'support' | 'standard' | 'challenge'
export type GoldenInterestCluster = 'acg_tech' | 'sports_life'

export type GoldenWeek1PacketEnvelope = {
  targetMinutes?: number
  slug: string
  grade: 7 | 8 | 9
  levelTier: GoldenLevelTier
  interestCluster: GoldenInterestCluster
  title: string
  topicTags: string[]
  routingSummary: string
  isActive: boolean
  canonicalSource: Record<string, unknown>
}

export type GoldenValidationResult = {
  slug: string
  valid: boolean
  errors: string[]
  contentSha256: string
  pdfBytes?: CurriculumPdfBytes
  inspection?: CurriculumPdfPairInspection
}

export type GoldenRemoteCoverageCell = {
  grade: number
  levelTier: string
  activeCount: number
  totalUsage: number
  slugs: string[]
  coveredClusters: string[]
  coveredTopicTags: string[]
  realStudentCount: number
  demandInterests: Array<{ interest: string; count: number }>
}

export type GoldenRoutingStats30d = {
  total: number
  byMethod: Record<string, number>
  llmClassifierRate: number
}

export type GoldenRemoteCoverageReport = {
  mode: string
  totalActiveTemplates: number
  cells: GoldenRemoteCoverageCell[]
  routingStats30d?: GoldenRoutingStats30d
}

export type GoldenGapCell = {
  grade: 7 | 8 | 9
  levelTier: GoldenLevelTier
  localCount: number
  localSlugs: string[]
  localClusters: string[]
  localTopicTags: string[]
  remoteCount: number | null
  remoteSlugs: string[]
  realStudentCount: number | null
  topDemandInterests: Array<{ interest: string; count: number }>
  priorityScore: number
  suggestedNextTarget: string
}

export type GoldenGapPlan = {
  directory: string
  totalLocalPackets: number
  totalRemoteActive: number | null
  mode: string | null
  routingStats30d: GoldenRoutingStats30d | null
  cells: GoldenGapCell[]
  recommendedNext: Array<{
    grade: 7 | 8 | 9
    levelTier: GoldenLevelTier
    reason: string
    suggestedCluster: GoldenInterestCluster
    priorityScore: number
  }>
}

function stableSortJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableSortJson)
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {}
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = stableSortJson((value as Record<string, unknown>)[key])
    }
    return sorted
  }
  return value
}

export function computeCanonicalSha256(canonicalSource: unknown): string {
  const canonicalJson = JSON.stringify(stableSortJson(canonicalSource))
  return createHash('sha256').update(canonicalJson, 'utf8').digest('hex')
}

export function parseGoldenPacketEnvelope(raw: unknown, sourceLabel = 'packet'): GoldenWeek1PacketEnvelope {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${sourceLabel}: expected JSON object`)
  }
  const obj = raw as Record<string, unknown>

  const slug = typeof obj.slug === 'string' ? obj.slug.trim() : ''
  if (!SLUG_RE.test(slug)) {
    throw new Error(`${sourceLabel}: invalid slug "${slug}" (must match ${SLUG_RE.source})`)
  }

  const gradeNum = Number(obj.grade)
  if (gradeNum !== 7 && gradeNum !== 8 && gradeNum !== 9) {
    throw new Error(`${sourceLabel} (${slug}): grade must be 7, 8, or 9`)
  }

  const levelTier = obj.levelTier
  if (levelTier !== 'support' && levelTier !== 'standard' && levelTier !== 'challenge') {
    throw new Error(`${sourceLabel} (${slug}): levelTier must be support, standard, or challenge`)
  }

  const interestCluster = obj.interestCluster
  if (interestCluster !== 'acg_tech' && interestCluster !== 'sports_life') {
    throw new Error(`${sourceLabel} (${slug}): interestCluster must be acg_tech or sports_life`)
  }

  const title = typeof obj.title === 'string' ? obj.title.trim() : ''
  if (!title) {
    throw new Error(`${sourceLabel} (${slug}): title is required`)
  }

  if (!Array.isArray(obj.topicTags)) {
    throw new Error(`${sourceLabel} (${slug}): topicTags must be a non-empty array`)
  }
  const topicTags = obj.topicTags
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0)
  if (topicTags.length === 0) {
    throw new Error(`${sourceLabel} (${slug}): topicTags must contain at least one tag`)
  }

  const routingSummary = typeof obj.routingSummary === 'string' ? obj.routingSummary.trim() : ''
  if (!routingSummary) {
    throw new Error(`${sourceLabel} (${slug}): routingSummary is required`)
  }

  const isActive = obj.isActive === undefined ? true : Boolean(obj.isActive)

  if (!obj.canonicalSource || typeof obj.canonicalSource !== 'object' || Array.isArray(obj.canonicalSource)) {
    throw new Error(`${sourceLabel} (${slug}): canonicalSource must be an object`)
  }

  return {
    slug,
    grade: gradeNum,
    levelTier,
    interestCluster,
    title,
    topicTags: Array.from(new Set(topicTags)),
    routingSummary,
    isActive,
    canonicalSource: obj.canonicalSource as Record<string, unknown>,
  }
}

export async function loadGoldenPacketFile(filePath: string): Promise<GoldenWeek1PacketEnvelope> {
  const rawText = await readFile(filePath, 'utf8')
  const parsed = JSON.parse(rawText) as unknown
  return parseGoldenPacketEnvelope(parsed, filePath)
}

export function resolveGoldenLibraryDir(dir = DEFAULT_GOLDEN_LIBRARY_DIR): string {
  if (isAbsolute(dir)) return dir
  const baseDir = process.env.INIT_CWD?.trim() || process.cwd()
  return resolve(baseDir, dir)
}

export async function listLocalGoldenPacketFiles(dir = DEFAULT_GOLDEN_LIBRARY_DIR): Promise<string[]> {
  const absDir = resolveGoldenLibraryDir(dir)
  if (!existsSync(absDir)) return []
  const entries = await readdir(absDir, { withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => resolve(absDir, entry.name))
    .sort()
}

export async function loadLocalGoldenPackets(dir = DEFAULT_GOLDEN_LIBRARY_DIR): Promise<GoldenWeek1PacketEnvelope[]> {
  const files = await listLocalGoldenPacketFiles(dir)
  const packets: GoldenWeek1PacketEnvelope[] = []
  for (const file of files) {
    const base = await loadGoldenPacketFile(file)
    packets.push(base)
    const extension = resolve(file, '..', 'editions', base.slug + '.json')
    if (existsSync(extension)) {
      const tasks = JSON.parse(await readFile(extension, 'utf8'))
      for (const { approvedHash, ...edition } of buildGoldenEditions(base, tasks)) {
        if (approvedHash !== undefined && approvedHash !== computeCanonicalSha256(edition.canonicalSource)) {
          throw new Error(edition.slug + ': content changed since editorial approval')
        }
        packets.push({ ...edition, isActive: approvedHash !== undefined })
      }
    }
  }
  if (new Set(packets.map(p => p.slug)).size !== packets.length) throw new Error('Duplicate Golden Week 1 slug')
  return packets
}

export async function validateGoldenPacketEnvelope(
  envelope: GoldenWeek1PacketEnvelope,
  options: {
    skipPdf?: boolean
    render?: (pkg: CurriculumPackage) => Promise<CurriculumPdfBytes>
    inspect?: (pkg: CurriculumPackage, pair: CurriculumPdfBytes) => Promise<CurriculumPdfPairInspection>
  } = {},
): Promise<GoldenValidationResult> {
  const contentSha256 = computeCanonicalSha256(envelope.canonicalSource)
  const parsed = validateCurriculumPackageForFinisher(envelope.canonicalSource)
  if (!parsed.success) {
    return {
      slug: envelope.slug,
      valid: false,
      errors: parsed.issues.map((issue) => `${issue.path}:${issue.message}`),
      contentSha256,
    }
  }

  if (options.skipPdf) {
    return {
      slug: envelope.slug,
      valid: true,
      errors: [],
      contentSha256,
    }
  }

  const pkg = parsed.curriculumPackage
  const render = options.render ?? renderCurriculumPackageBytes
  const inspect = options.inspect ?? inspectCurriculumPdfPair

  const pdfBytes = await render(pkg)
  let inspection: CurriculumPdfPairInspection
  try {
    inspection = await inspect(pkg, pdfBytes)
  } catch (error) {
    return {
      slug: envelope.slug,
      valid: false,
      errors: [error instanceof Error ? error.message : String(error)],
      contentSha256,
      pdfBytes,
    }
  }

  return {
    slug: envelope.slug,
    valid: true,
    errors: [],
    contentSha256,
    pdfBytes,
    inspection,
  }
}

export type PublishGoldenPacketResult = {
  slug: string
  dryRun: boolean
  contentSha256: string
  studentPdfPath: string
  parentAnswerPdfPath: string
  remoteSummary?: unknown
}

export async function publishGoldenPacket(
  client: WorkerClient,
  envelope: GoldenWeek1PacketEnvelope,
  options: {
    dryRun?: boolean
    skipPdf?: boolean
    render?: (pkg: CurriculumPackage) => Promise<CurriculumPdfBytes>
    inspect?: (pkg: CurriculumPackage, pair: CurriculumPdfBytes) => Promise<CurriculumPdfPairInspection>
  } = {},
): Promise<PublishGoldenPacketResult> {
  const dryRun = Boolean(options.dryRun)
  const validation = await validateGoldenPacketEnvelope(envelope, {
    skipPdf: dryRun && options.skipPdf !== false ? true : options.skipPdf,
    render: options.render,
    inspect: options.inspect,
  })

  if (!validation.valid) {
    throw new Error(`Validation failed for ${envelope.slug}: ${validation.errors.join('; ')}`)
  }

  // Keep the reviewed edition bound to its own release even when the next prompt is staged.
  const metadata = envelope.canonicalSource.metadata as Record<string, unknown>
  validateConsumerRelease({}, metadata)
  if (metadata.rendererVersion !== CURRENT_PDF_RENDERER_VERSION) throw new Error('Golden edition renderer mismatch')

  const studentPdfPath = `golden-week1/${envelope.slug}/student.pdf`
  const parentAnswerPdfPath = `golden-week1/${envelope.slug}/parent-answer.pdf`

  if (dryRun) {
    return {
      slug: envelope.slug,
      dryRun: true,
      contentSha256: validation.contentSha256,
      studentPdfPath,
      parentAnswerPdfPath,
    }
  }

  if (!validation.pdfBytes) {
    throw new Error(`Missing rendered PDF bytes for ${envelope.slug}`)
  }

  const studentUpload = await client.storage.from(BUCKET).upload(studentPdfPath, validation.pdfBytes.student, {
    contentType: 'application/pdf',
    upsert: true,
  })
  if (studentUpload.error) {
    throw new Error(`Upload ${studentPdfPath}: ${studentUpload.error.message}`)
  }

  const parentUpload = await client.storage.from(BUCKET).upload(parentAnswerPdfPath, validation.pdfBytes.parentAnswer, {
    contentType: 'application/pdf',
    upsert: true,
  })
  if (parentUpload.error) {
    throw new Error(`Upload ${parentAnswerPdfPath}: ${parentUpload.error.message}`)
  }

  const upsert = await client.rpc('worker_upsert_golden_week1_template', {
    p_slug: envelope.slug,
    p_grade: envelope.grade,
    p_level_tier: envelope.levelTier,
    p_interest_cluster: envelope.interestCluster,
    p_title: envelope.title,
    p_topic_tags: envelope.topicTags,
    p_routing_summary: envelope.routingSummary,
    p_is_active: envelope.isActive,
    p_schema_version: metadata.schemaVersion,
    p_renderer_version: metadata.rendererVersion,
    p_engine_version: metadata.engineVersion,
    p_prompt_version: metadata.promptVersion,
    p_worker_version: metadata.workerVersion,
    p_release_id: metadata.releaseId,
    p_canonical_source: envelope.canonicalSource,
    p_student_pdf_path: studentPdfPath,
    p_parent_answer_pdf_path: parentAnswerPdfPath,
    p_content_sha256: validation.contentSha256,
  })
  if (upsert.error) {
    throw new Error(`Upsert ${envelope.slug}: ${upsert.error.message}`)
  }

  return {
    slug: envelope.slug,
    dryRun: false,
    contentSha256: validation.contentSha256,
    studentPdfPath,
    parentAnswerPdfPath,
    remoteSummary: upsert.data,
  }
}

export function buildGoldenGapPlan(
  localPackets: GoldenWeek1PacketEnvelope[],
  remoteCoverage?: GoldenRemoteCoverageReport | null,
  directory = DEFAULT_GOLDEN_LIBRARY_DIR,
): GoldenGapPlan {
  const grades: Array<7 | 8 | 9> = [7, 8, 9]
  const tiers: GoldenLevelTier[] = ['support', 'standard', 'challenge']
  const remoteMap = new Map<string, GoldenRemoteCoverageCell>()
  for (const cell of remoteCoverage?.cells ?? []) {
    remoteMap.set(`${cell.grade}:${cell.levelTier}`, cell)
  }

  const cells: GoldenGapCell[] = []
  for (const grade of grades) {
    for (const levelTier of tiers) {
      const articles = new Map<string, GoldenWeek1PacketEnvelope>()
      for (const p of localPackets) {
        if (p.isActive && p.grade === grade && p.levelTier === levelTier) {
          articles.set(p.slug.replace(/-m(60|90|120)$/u, ''), p)
        }
      }
      const localMatches = [...articles.values()]
      const remoteCell = remoteMap.get(`${grade}:${levelTier}`)
      const localClusters = Array.from(new Set(localMatches.map((p) => p.interestCluster))).sort()
      const localTopicTags = Array.from(new Set(localMatches.flatMap((p) => p.topicTags))).sort()
      const remoteCount = remoteCell?.slugs.length
        ? new Set(remoteCell.slugs.map(slug => slug.replace(/-m(60|90|120)$/u, ''))).size
        : remoteCell?.activeCount ?? null
      const effectiveCount = Math.max(localMatches.length, remoteCount ?? 0)
      const realStudentCount = remoteCell ? remoteCell.realStudentCount : null
      const demandWeight = realStudentCount !== null ? realStudentCount + 1 : 1
      const priorityScore = Number((demandWeight / (effectiveCount + 1)).toFixed(2))
      const missingCluster = !localClusters.includes('acg_tech')
        ? 'acg_tech'
        : !localClusters.includes('sports_life')
          ? 'sports_life'
          : 'expand_niche_interest'

      cells.push({
        grade,
        levelTier,
        localCount: localMatches.length,
        localSlugs: [...articles.keys()].sort(),
        localClusters,
        localTopicTags,
        remoteCount,
        remoteSlugs: remoteCell?.slugs ?? [],
        realStudentCount,
        topDemandInterests: (remoteCell?.demandInterests ?? []).slice(0, 5),
        priorityScore,
        suggestedNextTarget: missingCluster,
      })
    }
  }

  const recommendedNext = [...cells]
    .sort((a, b) => b.priorityScore - a.priorityScore || a.grade - b.grade)
    .slice(0, 5)
    .map((cell) => {
      const suggestedCluster: GoldenInterestCluster =
        cell.suggestedNextTarget === 'sports_life' ? 'sports_life' : 'acg_tech'
      const reason = cell.localCount === 0
        ? `Empty cell (0 local packets${cell.realStudentCount ? `, ${cell.realStudentCount} real students` : ''})`
        : `Expand diversity (current count=${Math.max(cell.localCount, cell.remoteCount ?? 0)}${cell.realStudentCount ? `, ${cell.realStudentCount} real students` : ''})`
      return {
        grade: cell.grade,
        levelTier: cell.levelTier,
        reason,
        suggestedCluster,
        priorityScore: cell.priorityScore,
      }
    })

  return {
    directory,
    totalLocalPackets: localPackets.length,
    totalRemoteActive: remoteCoverage ? remoteCoverage.totalActiveTemplates : null,
    mode: remoteCoverage ? remoteCoverage.mode : null,
    routingStats30d: remoteCoverage?.routingStats30d ?? null,
    cells,
    recommendedNext,
  }
}

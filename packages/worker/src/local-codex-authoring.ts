import { claimAuthoringContract, readClaimAuthoringBundle } from './authoring-claim-contract.js'
import { compactAuthoringContext, compactAuthoringBundle, filterBundleQualityProfiles } from './authoring-context.js'
import { buildStageAwareAuthoringBundleCandidate, type AuthoringBundleCandidateMode } from './bundle-presentation-candidate.js'
import { serializeModelContext, measureContextText } from './model-context.js'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { hostname, tmpdir } from 'node:os'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  auditCurriculumPackage,
  validateCurriculumPackage,
  filterAndRankCapPrecedents,
  expandCapPrecedents,
  prepareSelectiveAuthoringBundle,
  assembleSelectiveAuthoringBundle,
  retrievePrecedentsForAssessmentPlans,
  adaptAssessmentIntent,
  type CapRetrievalIntent,
  type ItemPrecedentRetrievalResult,
  isPromptVersionGte,
  normalizePromptVersion,
  type CurriculumPackage,
} from '@paper-english/generator'
import type { WorkerClient } from './pipeline.js'
import { fetchTargetedStudentHistory } from './history-client.js'
import {
  buildPacketPlanningPrompt,
  validatePacketPlan,
  type PacketPlan,
} from './packet-planning.js'

export interface LocalCodexConfig {
  model: string | null
  reasoning: string | null
}

export function resolveLocalCodexConfig(env: NodeJS.ProcessEnv = process.env): LocalCodexConfig {
  const model = env.PAPERBOND_CODEX_MODEL?.trim() || null
  const reasoning = env.PAPERBOND_CODEX_REASONING?.trim() || null
  return { model, reasoning }
}

export function buildCodexExecArgs(config: LocalCodexConfig, extraArgs: string[]): string[] {
  const args = ['exec']
  if (config.model) args.push('--model', config.model)
  if (config.reasoning) args.push('-c', `model_reasoning_effort="${config.reasoning}"`)
  return [...args, ...extraArgs]
}

export const MINIMUM_CODEX_VERSION = '0.144.0'
export const LOCAL_AUTHORING_WORKER_PREFIX = 'local-codex'
const MAX_REPAIR_ROUNDS = 2
const PRIVATE_CODEX_CONFIG = 'web_search="disabled"'
const PUBLIC_RESEARCH_CODEX_CONFIG = 'web_search="live"'

export function defaultRepoRoot(): string {
  return fileURLToPath(new URL('../../../', import.meta.url))
}

export function stableCodexExecutable(environment: NodeJS.ProcessEnv = process.env): string {
  if (process.platform !== 'win32') return 'codex'
  const appData = environment.APPDATA
  if (!appData) throw new Error('STABLE_CODEX_CLI_NOT_FOUND: APPDATA is unavailable')
  return resolve(
    appData,
    'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe',
  )
}

type ClaimBatch = {
  bridgeVersion: string
  claimed: Array<Record<string, unknown>>
  claimedCount: number
  normalCapacity: number | null
  mandatoryCapacityOverride: boolean
  oldestOutstandingDeadline: string | null
}

type ProcessRunner = (file: string, args: string[], options?: { cwd?: string; input?: string }) => Promise<{ stdout: string; stderr: string }>

/** Runtime/authentication paths only. Authoring subprocesses never inherit worker credentials. */
export function codexProcessEnvironment(environment: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const allowed = new Set([
    'PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'HOME', 'USERPROFILE',
    'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP', 'TMPDIR', 'CODEX_HOME',
    'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY',
    'SSL_CERT_FILE', 'SSL_CERT_DIR', 'NODE_EXTRA_CA_CERTS', 'LANG', 'LC_ALL', 'TERM',
  ])
  return Object.fromEntries(Object.entries(environment).filter(([key]) => allowed.has(key.toUpperCase())))
}

const runProcess: ProcessRunner = (file, args, options = {}) => new Promise((resolvePromise, reject) => {
  const child = spawn(file, args, { cwd: options.cwd, env: codexProcessEnvironment(), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  let stdout = ''
  let stderr = ''
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', (chunk: string) => { stdout += chunk })
  child.stderr.on('data', (chunk: string) => { stderr += chunk })
  child.on('error', () => reject(new Error('LOCAL_PROCESS_START_FAILED')))
  child.on('close', (code) => {
    if (code === 0) resolvePromise({ stdout, stderr })
    else reject(new Error(`LOCAL_PROCESS_FAILED:${code ?? 'unknown'}`))
  })
  child.stdin.end(options.input ?? '')
})

type ContextPresentationMetric = {
  claimBundleSha256: string
  sourceBundleSha256: string
  stageBundleSha256: string
  presentedBundleSha256: string
  stageMode: AuthoringBundleCandidateMode
  omittedStageHeadings: string[]
  promptSha256: string
  learnerBeforeChars: number
  learnerAfterChars: number
  referenceCount: number
}

export type LocalAuthoringSummary = {
  gitSha: string
  codexVersion: string
  model: string | null
  reasoning: string | null
  claimed: number
  submitted: number
  recovered: number
  failed: number
  mandatoryCapacityOverride: boolean
  oldestOutstandingDeadline: string | null
  jobs: Array<{ jobId: string; status: string; errorCode?: string; contextPresentations?: ContextPresentationMetric[] }>
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }, operation: string): T {
  if (result.error) throw new Error(`${operation}: ${result.error.message}`)
  if (result.data === null) throw new Error(`${operation}: empty response`)
  return result.data
}

function parseVersion(text: string): [number, number, number] {
  const match = text.match(/(\d+)\.(\d+)\.(\d+)/u)
  if (!match) throw new Error('CODEX_VERSION_UNRECOGNIZED')
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function versionAtLeast(actual: string, minimum: string): boolean {
  const left = parseVersion(actual)
  const right = parseVersion(minimum)
  return left[0] > right[0] || (left[0] === right[0] && (left[1] > right[1] || (left[1] === right[1] && left[2] >= right[2])))
}

export async function verifyCodexCli(run: ProcessRunner = runProcess): Promise<{ version: string; executable: string }> {
  const executable = stableCodexExecutable()
  const versionResult = await run(executable, ['--version'])
  const version = versionResult.stdout.trim()
  if (!versionAtLeast(version, MINIMUM_CODEX_VERSION)) {
    throw new Error(`CODEX_VERSION_UNSUPPORTED: require >= ${MINIMUM_CODEX_VERSION}, found ${version}`)
  }
  const help = await run(executable, ['exec', '--help'])
  for (const flag of ['--ephemeral', '--model', '--config', '--sandbox', '--ignore-user-config', '--skip-git-repo-check', '--output-last-message']) {
    if (!help.stdout.includes(flag)) throw new Error(`CODEX_EXEC_UNSUPPORTED: missing ${flag}`)
  }
  const auth = await run(executable, ['login', 'status'])
  if (!/Logged in using ChatGPT/iu.test(`${auth.stdout}\n${auth.stderr}`)) {
    throw new Error('CODEX_CHATGPT_AUTH_REQUIRED: run codex login and choose ChatGPT; API-key authentication is not accepted')
  }
  return { version, executable }
}

function contextIdentity(context: Record<string, unknown>): { jobId: string; childId: string; fingerprint: string } {
  const job = context.job as Record<string, unknown> | undefined
  const jobId = typeof job?.id === 'string' ? job.id : ''
  const childId = typeof job?.childId === 'string' ? job.childId : ''
  const fingerprint = typeof context.inputFingerprint === 'string' ? context.inputFingerprint : ''
  if (!jobId || !childId || !fingerprint) throw new Error('CLAIM_CONTEXT_INVALID')
  return { jobId, childId, fingerprint }
}

function parseCodexJson(text: string): unknown {
  const trimmed = text.trim()
  try { return JSON.parse(trimmed) } catch {}
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/iu)
  if (!fenced) throw new Error('CODEX_OUTPUT_NOT_JSON')
  return JSON.parse(fenced[1])
}

export function validateAuthoredPackage(raw: unknown, context: Record<string, unknown>): CurriculumPackage {
  const parsed = validateCurriculumPackage(raw)
  if (!parsed.success) {
    throw new Error(`LOCAL_VALIDATION_FAILED: ${parsed.issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ')}`)
  }
  const pkg = parsed.curriculumPackage
  const identity = contextIdentity(context)
  const contract = claimAuthoringContract(context)
  if (pkg.metadata.jobId !== identity.jobId || pkg.metadata.childId !== identity.childId) throw new Error('LOCAL_METADATA_CONTEXT_MISMATCH')
  if (pkg.metadata.inputFingerprint !== identity.fingerprint) throw new Error('LOCAL_INPUT_FINGERPRINT_MISMATCH')
  if (!pkg.metadata.model.trim()) throw new Error('LOCAL_MODEL_METADATA_REQUIRED')
  if (pkg.metadata.schemaVersion !== contract.schemaVersion) throw new Error('LOCAL_SCHEMA_VERSION_MISMATCH')
  if (normalizePromptVersion(pkg.metadata.promptVersion) !== normalizePromptVersion(contract.promptVersion)) throw new Error('LOCAL_PROMPT_VERSION_MISMATCH')
  if (pkg.metadata.engineVersion !== contract.engineVersion) throw new Error('LOCAL_ENGINE_VERSION_MISMATCH')
  if (context.activeAuthoringContract && (pkg.metadata.releaseId !== contract.releaseId || pkg.metadata.promptVersion !== contract.promptVersion || pkg.metadata.workerVersion !== contract.workerVersion || pkg.metadata.rendererVersion !== contract.rendererVersion)) throw new Error('LOCAL_AUTHORING_CONTRACT_MISMATCH')
  const audit = auditCurriculumPackage(pkg, {
    targetMinutes: typeof (context.profile as Record<string, unknown> | undefined)?.weekly_minutes === 'number'
      ? (context.profile as Record<string, number>).weekly_minutes
      : undefined,
  })
  const critical = audit.findings.filter((finding) => finding.severity === 'critical')
  if (critical.length > 0) throw new Error(`LOCAL_AUDIT_FAILED: ${critical.map((finding) => finding.message).join('; ')}`)
  return pkg
}

export function planningPrompt(capsule: Record<string, unknown>, policy: string): string {
  return [
    'You are a privacy boundary inside a local curriculum runner. Web access is disabled.',
    `Use this bounded private topic capsule: ${JSON.stringify(capsule)}`,
    policy,
    'Extract only public interest entities and research questions. Preserve exact public artists, groups, works, characters and meaningful title numbers; do not flatten them into broad school topics.',
    'Never include or paraphrase learner/private names, UUIDs, email addresses, school, age, grade/level, textbook state, feedback, mistakes, learning history, profile prose, private notes, or quotations from the context.',
    'Public title numbers are allowed. Return only JSON shaped exactly as {"queries":["..."],"topicSummary":"..."}, with 1-4 short queries.',
  ].join('\n')
}

function collectTopicStrings(value: unknown, output: string[], key = ''): void {
  if (output.length >= 20) return
  if (typeof value === 'string' && /^(interests?|topics?|themes?|genres?|subjects?|hobb(?:y|ies)|favorite_?(?:music|games|stories|anime|movies|sports|topics|artists|characters|groups)|activities|current_?fascinations)$/iu.test(key)) {
    const normalized = value.trim().replace(/\s+/gu, ' ')
    if (normalized.length >= 1) output.push(normalized.slice(0, 120))
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectTopicStrings(item, output, key)
    return
  }
  if (value && typeof value === 'object') {
    for (const [nestedKey, item] of Object.entries(value)) collectTopicStrings(item, output, nestedKey)
  }
}

export function buildPrivatePlanningCapsule(context: Record<string, unknown>): Record<string, unknown> {
  const topics: string[] = []
  // Only known preference containers; never mine retry packages or private notes.
  collectTopicStrings((context.child as Record<string, unknown> | undefined)?.preferences, topics)
  collectTopicStrings(context.preferences, topics)
  collectTopicStrings(context.profile, topics)
  return {
    purpose: 'generalized English-learning public research',
    topics: [...new Set(topics)].slice(0, 20),
    repairMode: context.retryContext !== undefined,
  }
}

function collectPrivateStrings(value: unknown, output: Set<string>, key = ''): void {
  if (typeof value === 'string' && /(id|name|email|school|grade|level|textbook|feedback|mistake|history|note|prose)/iu.test(key)) {
    const normalized = value.trim().toLowerCase()
    if (normalized.length >= 2) output.add(normalized)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectPrivateStrings(item, output, key)
    return
  }
  if (value && typeof value === 'object') {
    for (const [nestedKey, item] of Object.entries(value)) collectPrivateStrings(item, output, nestedKey)
  }
}

export function validatePublicResearchBrief(raw: unknown, context: Record<string, unknown>): string {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('PUBLIC_RESEARCH_BRIEF_INVALID')
  const record = raw as Record<string, unknown>
  if (!Array.isArray(record.queries) || record.queries.length < 1 || record.queries.length > 4
    || record.queries.some((query) => typeof query !== 'string' || query.trim().length < 3 || query.length > 160)
    || typeof record.topicSummary !== 'string' || record.topicSummary.trim().length < 3 || record.topicSummary.length > 500) {
    throw new Error('PUBLIC_RESEARCH_BRIEF_INVALID')
  }
  const serialized = JSON.stringify({ queries: record.queries, topicSummary: record.topicSummary })
  const normalized = serialized.toLowerCase()
  if (/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|[\w.+-]+@[\w.-]+|https?:\/\/|\b(grade|level|textbook|feedback|mistake|profile|child|student|uuid)s?\b/iu.test(normalized)) {
    throw new Error('PUBLIC_RESEARCH_BRIEF_PRIVATE_DATA')
  }
  const privateStrings = new Set<string>()
  collectPrivateStrings(context, privateStrings)
  for (const privateString of privateStrings) {
    if (normalized.includes(privateString)) throw new Error('PUBLIC_RESEARCH_BRIEF_PRIVATE_DATA')
  }
  return serialized
}

export function researchPrompt(brief: string, policy: string): string {
  return [
    'Research the following privacy-screened public-interest research brief using first-party live web search.',
    'Do not inspect local files. Do not infer or request learner identity or personal context.',
    policy,
    `Brief: ${brief}`,
    'Compare distinct promising angles, then drill into the strongest evidence. Return a concise candidate comparison plus source URLs, titles, dates when relevant, supported propositions and uncertainties. Do not write curriculum JSON or infer a learner profile.',
  ].join('\n')
}

export function authoringPrompt(bundle: string, context: Record<string, unknown>, grounding: string, previousOutput?: string, issue?: string): string {
  return buildAuthoringPresentation(bundle, context, grounding, previousOutput, issue).prompt
}

export function buildAuthoringPresentation(bundle: string, context: Record<string, unknown>, grounding: string, previousOutput?: string, issue?: string, codexConfig: LocalCodexConfig = resolveLocalCodexConfig()) {
  const contract = claimAuthoringContract(context)
  const learner = serializeModelContext(compactAuthoringContext(context, Boolean(previousOutput)))
  const stageMode: AuthoringBundleCandidateMode = previousOutput ? 'repair' : 'author'
  const stageBundle = buildStageAwareAuthoringBundleCandidate(bundle, stageMode)
  const presentedBundle = filterBundleQualityProfiles(compactAuthoringBundle(stageBundle.content), codexConfig.model)
  const retry = previousOutput
    ? `This is a surgical repair round. Repair only the listed failures and dependent answer/tracking fragments while preserving valid content, stable question IDs, mappings, and metadata.inputFingerprint byte-for-byte. Failures: ${issue}\nPREVIOUS PACKAGE:\n${previousOutput}`
    : 'Author the claimed package. If retryContext exists, preserve the previous valid package and surgically repair only its deterministic findings.'
  const prompt = [
    'You are the private curriculum author inside a reviewed local runner. Do not access Supabase or mutate repository files.',
    `AUTHORITATIVE PRODUCTION BUNDLE:\n${presentedBundle}`,
    `PRIVATE CLAIMED CONTEXT (never quote or expose):\n${learner.text}`,
    `PUBLIC FACTUAL GROUNDING (web access is disabled in this private stage):\n${grounding}`,
    retry,
    codexConfig.model
      ? `Set metadata.model exactly to ${codexConfig.model}, schemaVersion to ${contract.schemaVersion}, promptVersion to ${context.activeAuthoringContract ? contract.promptVersion : `prompt/${contract.promptVersion}`}, engineVersion to ${contract.engineVersion}, releaseId to ${contract.releaseId}, workerVersion to ${contract.workerVersion}, rendererVersion to ${contract.rendererVersion}, and copy the server inputFingerprint exactly.`
      : `Set metadata.model to your actual active runtime model identifier (never invent or hardcode a legacy version), schemaVersion to ${contract.schemaVersion}, promptVersion to ${context.activeAuthoringContract ? contract.promptVersion : `prompt/${contract.promptVersion}`}, engineVersion to ${contract.engineVersion}, releaseId to ${contract.releaseId}, workerVersion to ${contract.workerVersion}, rendererVersion to ${contract.rendererVersion}, and copy the server inputFingerprint exactly.`,
    'Every translation, sentence-production, or short-response item without options must provide writingLines >= 1 or a valid non-empty responseLayout.',
    'Return only the complete canonical Curriculum Package JSON object. Do not use Markdown fences or commentary.',
  ].join('\n')
  return { prompt, diagnostics: {
    measurement: 'model-input-presentation',
    scope: 'chars are UTF-16 code units; bytes are UTF-8; not provider tokens or teaching-quality evidence',
    sourceBundle: measureContextText(bundle),
    stageBundle: {
      mode: stageMode,
      sourceSha256: stageBundle.sourceSha256,
      candidateSha256: stageBundle.candidateSha256,
      omitted: stageBundle.omitted,
      measurement: measureContextText(stageBundle.content),
    },
    presentedBundle: measureContextText(presentedBundle),
    learner: { before: learner.before, after: learner.after, references: learner.references },
    grounding: measureContextText(grounding), candidate: measureContextText(previousOutput ?? ''),
    findings: measureContextText(issue ?? ''), prompt: measureContextText(prompt),
  } }
}

/** Count exact inputs; a byte/character count is not a provider token count. */
export interface CriticVerdictFinding {
  dimension: string
  severity: 'info' | 'warning' | 'critical'
  finding: string
  suggestedFix?: string
}

export interface CriticVerdict {
  approved: boolean
  readerPullScore: number
  openingSentenceQuote: string
  findings: CriticVerdictFinding[]
}

export function parseCriticVerdict(raw: unknown): CriticVerdict {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('CRITIC_VERDICT_INVALID: expected object')
  }
  const obj = raw as Record<string, unknown>
  const findings: CriticVerdictFinding[] = Array.isArray(obj.findings)
    ? obj.findings
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && !Array.isArray(item)))
      .map((item) => ({
        dimension: typeof item.dimension === 'string' && item.dimension.trim() ? item.dimension.trim() : 'general',
        severity: (item.severity === 'critical' || item.severity === 'warning' ? item.severity : 'info') as 'info' | 'warning' | 'critical',
        finding: typeof item.finding === 'string' ? item.finding.trim() : '',
        suggestedFix: typeof item.suggestedFix === 'string' ? item.suggestedFix.trim() : undefined,
      }))
      .filter((item) => item.finding.length > 0)
    : []
  const readerPullScore = typeof obj.readerPullScore === 'number' && Number.isFinite(obj.readerPullScore)
    ? obj.readerPullScore
    : 0
  const openingSentenceQuote = typeof obj.openingSentenceQuote === 'string' ? obj.openingSentenceQuote.trim() : ''
  const hasCritical = findings.some((f) => f.severity === 'critical')
  const approved = obj.approved === true && !hasCritical && readerPullScore >= 7
  return { approved, readerPullScore, openingSentenceQuote, findings }
}

export function buildIndependentCriticPrompt(
  bundle: string,
  context: Record<string, unknown>,
  grounding: string,
  candidateJson: string,
  codexConfig: LocalCodexConfig = resolveLocalCodexConfig(),
): string {
  const stageBundle = buildStageAwareAuthoringBundleCandidate(bundle, 'critic')
  const presentedBundle = filterBundleQualityProfiles(compactAuthoringBundle(stageBundle.content), codexConfig.model)
  const learner = serializeModelContext(compactAuthoringContext(context, true))
  return [
    'You are the independent senior curriculum Critic inside a fresh read-only review session. Do not rewrite the package.',
    `AUTHORITATIVE CRITIC BUNDLE:\n${presentedBundle}`,
    `PRIVATE CLAIMED CONTEXT:\n${learner.text}`,
    `PUBLIC FACTUAL GROUNDING:\n${grounding}`,
    `CANDIDATE PACKAGE JSON:\n${candidateJson}`,
    'Return ONLY valid JSON: {"approved":boolean,"readerPullScore":number,"openingSentenceQuote":string,"findings":[{"dimension":string,"severity":"info|warning|critical","finding":string,"suggestedFix":string}]}.',
  ].join('\n')
}

export function measurePromptInput(input: string) {
  const stage = input.includes('independent senior curriculum Critic') ? 'independent-critic'
    : input.includes('Private Packet Planner') ? (input.includes('## 4. Plan Repair Required') ? 'packet-plan-repair' : 'packet-plan')
    : input.includes('bounded private topic capsule') ? 'topic-screen'
    : input.includes('privacy-screened public-interest research brief') ? 'public-research'
    : input.includes('PREVIOUS PACKAGE:') ? 'author-repair' : 'author'
  return { stage, chars: input.length, bytes: Buffer.byteLength(input, 'utf8'),
    sha256: createHash('sha256').update(input).digest('hex') }
}

async function cleanupRuntime(runtimeRoot: string): Promise<void> {
  await mkdir(runtimeRoot, { recursive: true })
  const root = resolve(runtimeRoot)
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const path = resolve(root, entry.name)
    if (!path.startsWith(root + '\\') && !path.startsWith(root + '/')) continue
    const info = await stat(path)
    if (Date.now() - info.mtimeMs > 24 * 60 * 60 * 1000) await rm(path, { recursive: true, force: true })
  }
}

export async function prepareAuthoringBundleWithPrecedents(
  bundle: string,
  context: Record<string, unknown>,
  options: {
    repoRoot?: string
    assessmentPlans?: Array<{
      itemId?: string
      targetSkill?: string
      cognitiveDepth?: 'literal' | 'inferential' | 'evaluative' | 'applied'
      genre?: string
      keywords?: string[]
      difficulty?: 'A1_elementary' | 'A2_basic' | 'B1_intermediate' | 'B2_independent'
    }>
  } = {},
): Promise<{
  bundle: string
  candidateRefs: string[]
  expandedCount: number
  noPrecedentReason?: string | null
  itemResults?: ItemPrecedentRetrievalResult[]
}> {
  const profile = (context.profile ?? {}) as Record<string, unknown>
  const preferences = (context.preferences ?? {}) as Record<string, unknown>
  const plans = options.assessmentPlans ?? (Array.isArray(context.assessmentPlans) ? (context.assessmentPlans as any[]) : undefined)

  let candidateRefs: string[] = []
  let expandedCards: any[] = []
  let noPrecedentReason: string | null | undefined
  let itemResults: ItemPrecedentRetrievalResult[] | undefined

  if (plans && plans.length > 0) {
    const assessmentIntents: CapRetrievalIntent[] = plans.map((p) =>
      adaptAssessmentIntent(p, profile, preferences),
    )

    const multi = await retrievePrecedentsForAssessmentPlans(assessmentIntents, {
      limit: 3,
      repoRoot: options.repoRoot,
      preferences: {
        recentPrecedentRefs: Array.isArray(context.recentPrecedentRefs) ? (context.recentPrecedentRefs as string[]) : undefined,
      },
    })
    candidateRefs = multi.uniqueCandidateRefs
    expandedCards = multi.expandedCards
    itemResults = multi.itemResults
    if (candidateRefs.length === 0) {
      noPrecedentReason = 'no_matching_precedents'
    }
  } else if (typeof context.primarySkill === 'string' && context.primarySkill.trim().length > 0) {
    const targetDifficulty = typeof profile.grade_level === 'string'
      ? (profile.grade_level.includes('A2') ? 'A2_basic' : profile.grade_level.includes('B1') ? 'B1_intermediate' : 'A1_elementary')
      : undefined
    const retrievalIntent: CapRetrievalIntent = {
      primarySkill: context.primarySkill.trim(),
      targetLanguageDifficulty: targetDifficulty,
      targetCognitiveDepth: typeof context.cognitiveDepth === 'string' ? (context.cognitiveDepth as any) : undefined,
      genre: typeof context.genre === 'string' ? context.genre : undefined,
      keywords: Array.isArray(preferences.topics) ? (preferences.topics as string[]) : undefined,
    }

    const retrievalResult = filterAndRankCapPrecedents(retrievalIntent, {
      limit: 5,
      preferences: {
        recentPrecedentRefs: Array.isArray(context.recentPrecedentRefs) ? (context.recentPrecedentRefs as string[]) : undefined,
      },
    })

    candidateRefs = retrievalResult.candidates.map((c) => c.ref)
    noPrecedentReason = retrievalResult.noPrecedentReason
    if (candidateRefs.length > 0) {
      expandedCards = await expandCapPrecedents(candidateRefs, { repoRoot: options.repoRoot })
    }
  } else {
    candidateRefs = []
    noPrecedentReason = 'missing_primary_skill'
  }

  const activeBundle = assembleSelectiveAuthoringBundle(bundle, expandedCards)
  return {
    bundle: activeBundle,
    candidateRefs,
    expandedCount: expandedCards.length,
    noPrecedentReason,
    itemResults,
  }
}

export function extractTargetIdsForHistory(context: Record<string, unknown>): string[] {
  const ids = new Set<string>()
  if (Array.isArray(context.targetIds)) {
    for (const id of context.targetIds) {
      if (typeof id === 'string' && id.trim().length > 0) ids.add(id.trim())
    }
  }
  const lifetime = context.lifetimeLearningMemory as Record<string, Record<string, unknown>> | undefined
  if (lifetime && typeof lifetime === 'object') {
    for (const category of Object.values(lifetime)) {
      if (category && typeof category === 'object') {
        for (const key of ['dueTargetIds', 'verifiedWeakTargetIds', 'regressionTargetIds']) {
          const arr = category[key]
          if (Array.isArray(arr)) {
            for (const id of arr) {
              if (typeof id === 'string' && id.trim().length > 0) ids.add(id.trim())
            }
          }
        }
      }
    }
  }
  return [...ids].slice(0, 20)
}

async function authorOne(
  repoRoot: string,
  context: Record<string, unknown>,
  codexExecutable: string,
  execute: ProcessRunner,
  client?: WorkerClient,
  workerId?: string,
  sourceRevision?: string,
  contextPresentations: ContextPresentationMetric[] = [],
): Promise<CurriculumPackage> {
  const { jobId, childId } = contextIdentity(context)
  const contract = claimAuthoringContract(context)
  const jobDir = resolve(repoRoot, '.runtime/private-generation', jobId)
  await mkdir(jobDir, { recursive: true })
  const promptMetrics: Array<ReturnType<typeof measurePromptInput> & { status: string }> = []
  const run: ProcessRunner = async (file, args, options) => {
    const metric = measurePromptInput(options?.input ?? '')
    let status = 'failed'
    try {
      const result = await execute(file, args, options)
      status = 'completed'
      return result
    } finally {
      promptMetrics.push({ ...metric, status })
      await writeFile(resolve(jobDir, 'prompt-metrics.json'), JSON.stringify({
        measurement: 'actual-runner-inputs', engineVersion: contract.engineVersion,
        promptVersion: contract.promptVersion, calls: promptMetrics,
        totalChars: promptMetrics.reduce((sum, row) => sum + row.chars, 0),
        totalBytes: promptMetrics.reduce((sum, row) => sum + row.bytes, 0),
        scope: 'stdin prompts only; excludes provider tool responses, hidden/system input and billed tokens',
      }), { encoding: 'utf8', mode: 0o600 })
    }
  }
  const contextPath = resolve(jobDir, 'context.json')
  await writeFile(contextPath, JSON.stringify(context), { encoding: 'utf8', mode: 0o600 })
  const interestPolicy = await readFile(resolve(repoRoot, 'packages/generator/curriculum/interest-exploration.md'), 'utf8')

  const codexConfig = resolveLocalCodexConfig()
  // STAGE 1: Private Topic Planning
  const planningDir = await mkdtemp(resolve(tmpdir(), 'paper-english-private-plan-'))
  let brief: string
  try {
    const briefPath = resolve(planningDir, 'research-brief.json')
    await run(codexExecutable, buildCodexExecArgs(codexConfig, [
      '--ephemeral',
      '--config', PRIVATE_CODEX_CONFIG,
      '--sandbox', 'read-only', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check', '--color', 'never',
      '--output-last-message', briefPath,
      '-',
    ]), { cwd: planningDir, input: planningPrompt(buildPrivatePlanningCapsule(context), interestPolicy) })
    brief = validatePublicResearchBrief(parseCodexJson(await readFile(briefPath, 'utf8')), context)
  } finally {
    await rm(planningDir, { recursive: true, force: true })
  }

  // STAGE 2: Targeted Student History (Production Bridge)
  if (client) {
    const targetIds = extractTargetIdsForHistory(context)
    const historyResult = await fetchTargetedStudentHistory(client, {
      jobId,
      workerId: workerId ?? LOCAL_AUTHORING_WORKER_PREFIX,
      claimSnapshotId: (context.claimSnapshotId as string) || jobId,
      targetIds,
      cutoffTimestamp: context.cutoffTimestamp as string | undefined,
      evidenceLimit: 20,
    })
    context.targetedOlderEvidence = historyResult.evidence
    context.targetedHistoryManifestHash = historyResult.manifestHash
  }

  // STAGE 3: Public Factual Grounding
  const publicDir = await mkdtemp(resolve(tmpdir(), 'paper-english-public-research-'))
  const groundingPath = resolve(jobDir, 'grounding.md')
  const publicGroundingPath = resolve(publicDir, 'grounding.md')
  try {
    await run(codexExecutable, buildCodexExecArgs(codexConfig, [
      '--ephemeral',
      '--config', PUBLIC_RESEARCH_CODEX_CONFIG,
      '--sandbox', 'read-only', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check', '--color', 'never',
      '--output-last-message', publicGroundingPath,
      '-',
    ]), { cwd: publicDir, input: researchPrompt(brief, interestPolicy) })
    await writeFile(groundingPath, await readFile(publicGroundingPath, 'utf8'), { encoding: 'utf8', mode: 0o600 })
  } finally {
    await rm(publicDir, { recursive: true, force: true })
  }
  const grounding = await readFile(groundingPath, 'utf8')

  // Ensure formatPlanningCapsule and authoring context compaction are in place before Stage 4
  context = compactAuthoringContext(context)

  // STAGE 4: Private Packet Planning with Limited Repair (fail-closed, no generic mock fallback)
  const packetPlanningDir = await mkdtemp(resolve(tmpdir(), 'paper-english-packet-plan-'))
  let packetPlan: PacketPlan | undefined
  let previousPlanOutput: string | undefined
  let planIssue: string | undefined
  const MAX_PLANNING_ROUNDS = 2

  try {
    for (let planRound = 0; planRound < MAX_PLANNING_ROUNDS; planRound += 1) {
      const planOutputPath = resolve(packetPlanningDir, `packet-plan-${planRound}.json`)
      try {
        await run(codexExecutable, buildCodexExecArgs(codexConfig, [
          '--ephemeral',
          '--config', PRIVATE_CODEX_CONFIG,
          '--sandbox', 'read-only', '--ignore-user-config', '--ignore-rules', '--color', 'never',
          '--output-last-message', planOutputPath,
          '-',
        ]), {
          cwd: packetPlanningDir,
          input: buildPacketPlanningPrompt(context, grounding, previousPlanOutput, planIssue),
        })
        const rawContent = await readFile(planOutputPath, 'utf8')
        previousPlanOutput = rawContent
        const rawPlan = parseCodexJson(rawContent)
        packetPlan = validatePacketPlan(rawPlan, context)
        break
      } catch (error) {
        planIssue = error instanceof Error ? error.message : String(error)
        if (planRound === MAX_PLANNING_ROUNDS - 1) {
          throw new Error(`PACKET_PLANNING_FAILED: ${planIssue}`)
        }
      }
    }
  } finally {
    await rm(packetPlanningDir, { recursive: true, force: true })
  }

  if (!packetPlan) {
    throw new Error(`PACKET_PLANNING_FAILED: ${planIssue || 'Unknown planning error'}`)
  }
  context.packetPlan = packetPlan
  const rawBundle = await readClaimAuthoringBundle(repoRoot, context)
  const { bundle: activeBundle, itemResults } = await prepareAuthoringBundleWithPrecedents(rawBundle, context, {
    repoRoot,
    assessmentPlans: packetPlan.assessmentPlans,
  })
  if (itemResults && itemResults.length > 0) {
    context.perItemPrecedents = itemResults
  }

  // STAGE 5: Private Authoring & Repair
  let previousPath: string | undefined
  let issue: string | undefined
  for (let round = 0; round <= MAX_REPAIR_ROUNDS; round += 1) {
    const outputPath = resolve(jobDir, `package-${round}.json`)
    const presentation = buildAuthoringPresentation(activeBundle, context, grounding, previousPath ? await readFile(previousPath, 'utf8') : undefined, issue, codexConfig)
    contextPresentations.push({
      claimBundleSha256: measureContextText(rawBundle).sha256,
      sourceBundleSha256: presentation.diagnostics.sourceBundle.sha256,
      stageBundleSha256: presentation.diagnostics.stageBundle.candidateSha256,
      presentedBundleSha256: presentation.diagnostics.presentedBundle.sha256,
      stageMode: presentation.diagnostics.stageBundle.mode,
      omittedStageHeadings: presentation.diagnostics.stageBundle.omitted.map(({ heading }) => heading),
      promptSha256: presentation.diagnostics.prompt.sha256,
      learnerBeforeChars: presentation.diagnostics.learner.before.chars,
      learnerAfterChars: presentation.diagnostics.learner.after.chars,
      referenceCount: presentation.diagnostics.learner.references.length,
    })
    await writeFile(resolve(jobDir, `context-presentation-${round}.json`), JSON.stringify({ sourceRevision, claimBundle: measureContextText(rawBundle), ...presentation.diagnostics }), { encoding: 'utf8', mode: 0o600 })
    await run(codexExecutable, buildCodexExecArgs(codexConfig, [
      '--ephemeral',
      '--config', PRIVATE_CODEX_CONFIG,
      '--sandbox', 'read-only', '--ignore-user-config', '--ignore-rules', '--color', 'never',
      '--output-last-message', outputPath,
      '-',
    ]), {
      cwd: repoRoot,
      input: presentation.prompt,
    })
    const raw = parseCodexJson(await readFile(outputPath, 'utf8'))
    try {
      const validated = validateAuthoredPackage(raw, context)
      if (isPromptVersionGte(contract.promptVersion, 3, 0)) {
        const criticPath = resolve(jobDir, `critic-${round}.json`)
        await run(codexExecutable, buildCodexExecArgs(codexConfig, [
          '--ephemeral',
          '--config', PRIVATE_CODEX_CONFIG,
          '--sandbox', 'read-only', '--ignore-user-config', '--ignore-rules', '--color', 'never',
          '--output-last-message', criticPath,
          '-',
        ]), {
          cwd: repoRoot,
          input: buildIndependentCriticPrompt(activeBundle, context, grounding, JSON.stringify(validated), codexConfig),
        })
        const verdict = parseCriticVerdict(parseCodexJson(await readFile(criticPath, 'utf8')))
        if (!verdict.approved) {
          const summary = verdict.findings
            .filter((f) => f.severity === 'critical' || f.severity === 'warning')
            .map((f) => `[${f.severity}:${f.dimension}] ${f.finding}${f.suggestedFix ? ` (fix: ${f.suggestedFix})` : ''}`)
            .join('; ')
          throw new Error(`INDEPENDENT_CRITIC_REJECTED (readerPull=${verdict.readerPullScore}): ${summary || 'readerPullScore below threshold'}`)
        }
      }
      return validated
    } catch (error) {
      issue = error instanceof Error ? error.message.slice(0, 6000) : 'LOCAL_VALIDATION_FAILED'
      previousPath = outputPath
      if (round === MAX_REPAIR_ROUNDS) throw error
    }
  }
  throw new Error('LOCAL_REPAIR_EXHAUSTED')
}

async function recoverSubmission(client: WorkerClient, jobId: string, workerId: string): Promise<boolean> {
  const status = unwrap(await client.rpc('worker_local_curriculum_submission_status', { job_id: jobId, worker_id: workerId }), 'read submission status') as Record<string, unknown>
  return status.submissionFound === true
}

async function releaseConfirmedUnsubmitted(client: WorkerClient, jobId: string, workerId: string, code: string): Promise<void> {
  if (await recoverSubmission(client, jobId, workerId)) return
  unwrap(await client.rpc('worker_release_local_unsubmitted_claim', {
    job_id: jobId,
    worker_id: workerId,
    error_code: code,
    error_message: 'Local authoring ended before an immutable submission was confirmed.',
  }), 'release unsubmitted claim')
}

export async function runLocalCodexAuthoringBatch(
  client: WorkerClient,
  repoRoot = defaultRepoRoot(),
  run: ProcessRunner = runProcess,
): Promise<LocalAuthoringSummary> {
  const preflight = await verifyCodexCli(run)
  const git = await run('git', ['rev-parse', 'HEAD'], { cwd: repoRoot })
  const gitSha = git.stdout.trim()
  if (!/^[a-f0-9]{40}$/u.test(gitSha)) throw new Error('GIT_SHA_UNAVAILABLE')
  await stat(resolve(repoRoot, 'packages/generator/bundles/production-authoring-bundle.md'))
  const runtimeRoot = resolve(repoRoot, '.runtime/private-generation')
  await cleanupRuntime(runtimeRoot)
  const workerId = `${LOCAL_AUTHORING_WORKER_PREFIX}-${hostname().toLowerCase().replace(/[^a-z0-9-]/gu, '-')}`
  const claim = unwrap(await client.rpc('worker_claim_local_authoring_batch', { worker_id: workerId }), 'claim local authoring batch') as ClaimBatch
  const codexConfig = resolveLocalCodexConfig()
  const summary: LocalAuthoringSummary = {
    gitSha, codexVersion: preflight.version, model: codexConfig.model, reasoning: codexConfig.reasoning,
    claimed: claim.claimed.length, submitted: 0, recovered: 0, failed: 0,
    mandatoryCapacityOverride: claim.mandatoryCapacityOverride,
    oldestOutstandingDeadline: claim.oldestOutstandingDeadline,
    jobs: [],
  }
  for (const context of claim.claimed) {
    const { jobId } = contextIdentity(context)
    const jobDir = resolve(runtimeRoot, jobId)
    const contextPresentations: ContextPresentationMetric[] = []
    try {
      const pkg = await authorOne(repoRoot, context, preflight.executable, run, client, workerId, gitSha, contextPresentations)
      const payload = JSON.stringify(pkg)
      const submitted = await client.rpc('worker_submit_local_curriculum_package', {
        p_job_id: jobId, p_generation_worker_id: workerId, p_payload_text: payload,
      })
      if (submitted.error) {
        if (await recoverSubmission(client, jobId, workerId)) {
          summary.recovered += 1
          summary.jobs.push({ jobId, status: 'SUBMITTED_RECOVERED', contextPresentations })
        } else {
          await releaseConfirmedUnsubmitted(client, jobId, workerId, 'SUBMIT_TRANSPORT_FAILED')
          throw new Error('SUBMIT_TRANSPORT_FAILED')
        }
      } else {
        summary.submitted += 1
        summary.jobs.push({ jobId, status: 'SUBMITTED_AWAITING_FINISHER', contextPresentations })
      }
      await rm(jobDir, { recursive: true, force: true })
    } catch (error) {
      const code = error instanceof Error && /^[A-Z][A-Z0-9_]+/u.test(error.message)
        ? error.message.match(/^[A-Z][A-Z0-9_]+/u)?.[0] ?? 'LOCAL_AUTHORING_FAILED'
        : 'LOCAL_AUTHORING_FAILED'
      try { await releaseConfirmedUnsubmitted(client, jobId, workerId, code) } catch {}
      summary.failed += 1
      summary.jobs.push({ jobId, status: 'FAILED_RELEASED', errorCode: code, contextPresentations })
      await rm(jobDir, { recursive: true, force: true })
    }
  }
  return summary
}

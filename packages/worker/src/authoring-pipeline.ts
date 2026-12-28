import { claimAuthoringContract, readClaimAuthoringBundle } from './authoring-claim-contract.js'
import { compactAuthoringContext, compactAuthoringBundle, filterBundleQualityProfiles } from './authoring-context.js'
import { buildStageAwareAuthoringBundleCandidate, type AuthoringBundleCandidateMode } from './bundle-presentation-candidate.js'
import { serializeModelContext, measureContextText } from './model-context.js'
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  filterAndRankCapPrecedents,
  expandCapPrecedents,
  assembleSelectiveAuthoringBundle,
  buildCriticAdvisorySummary,
  retrievePrecedentsForAssessmentPlans,
  adaptAssessmentIntent,
  capRuntimeMetadata,
  type CapRetrievalIntent,
  type ItemPrecedentRetrievalResult,
  isPromptVersionGte,
  type CurriculumPackage,
} from '@paper-english/generator'
import { validatePreSubmitPackage } from './authoring-helpers.js'
import { normalizeAuthoredPackageCandidate } from './authoring-normalizer.js'
import { applySurgicalJsonPatch, buildSurgicalRepairDirectives } from './surgical-json-patch.js'
import type { WorkerClient } from './pipeline.js'
import { fetchTargetedStudentHistory } from './history-client.js'
import {
  buildPacketPlanningPrompt,
  validatePacketPlan,
  type PacketPlan,
} from './packet-planning.js'
import type {
  AuthoringStageExecutor,
  AuthoringStageName,
  AuthoringStageUsage,
  JobUsageSummary,
} from './llm/types.js'

export const MAX_REPAIR_ROUNDS = 2
export const MAX_PLANNING_ROUNDS = 2

export type ContextPresentationMetric = {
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

export type AuthoringBatchJobResult = {
  jobId: string
  status: string
  errorCode?: string
  contextPresentations?: ContextPresentationMetric[]
  usage?: JobUsageSummary
  artifactDir?: string
}

export function defaultRepoRoot(): string {
  return fileURLToPath(new URL('../../../', import.meta.url))
}

export function unwrapRpc<T>(result: { data: T | null; error: { message: string } | null }, operation: string): T {
  if (result.error) throw new Error(`${operation}: ${result.error.message}`)
  if (result.data === null) throw new Error(`${operation}: empty response`)
  return result.data
}

export function contextIdentity(context: Record<string, unknown>): { jobId: string; childId: string; fingerprint: string } {
  const job = context.job as Record<string, unknown> | undefined
  const jobId = typeof job?.id === 'string' ? job.id : ''
  const childId = typeof job?.childId === 'string' ? job.childId : ''
  const fingerprint = typeof context.inputFingerprint === 'string' ? context.inputFingerprint : ''
  if (!jobId || !childId || !fingerprint) throw new Error('CLAIM_CONTEXT_INVALID')
  return { jobId, childId, fingerprint }
}

export function parseAuthoringJson(text: string): unknown {
  const trimmed = text.trim()
  try {
    return JSON.parse(trimmed)
  } catch {}
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/iu)
  if (!fenced) throw new Error('CODEX_OUTPUT_NOT_JSON')
  return JSON.parse(fenced[1])
}

export function validateAuthoredPackage(raw: unknown, context: Record<string, unknown>): CurriculumPackage {
  const result = validatePreSubmitPackage(raw, context)
  if (!result.curriculumPackage) {
    const code = result.issues.some((issue) => issue.startsWith('AUDIT_CRITICAL:'))
      ? 'LOCAL_AUDIT_FAILED'
      : 'LOCAL_VALIDATION_FAILED'
    throw new Error(`${code}: ${result.issues.join('; ')}`)
  }
  return result.curriculumPackage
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
  if (
    typeof value === 'string' &&
    /^(interests?|topics?|themes?|genres?|subjects?|hobb(?:y|ies)|favorite_?(?:music|games|stories|anime|movies|sports|topics|artists|characters|groups)|activities|current_?fascinations)$/iu.test(
      key,
    )
  ) {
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
  // "confidence" contains "id". Only exempt the two public enum literals.
  if (key === 'confidence' && (value === 'low' || value === 'medium')) return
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
  if (
    !Array.isArray(record.queries) ||
    record.queries.length < 1 ||
    record.queries.length > 4 ||
    record.queries.some((query) => typeof query !== 'string' || query.trim().length < 3 || query.length > 160) ||
    typeof record.topicSummary !== 'string' ||
    record.topicSummary.trim().length < 3 ||
    record.topicSummary.length > 500
  ) {
    throw new Error('PUBLIC_RESEARCH_BRIEF_INVALID')
  }
  const serialized = JSON.stringify({ queries: record.queries, topicSummary: record.topicSummary })
  const normalized = serialized.toLowerCase()
  if (
    /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|[\w.+-]+@[\w.-]+|https?:\/\/|\b(grade|level|textbook|feedback|mistake|profile|child|student|uuid)s?\b/iu.test(
      normalized,
    )
  ) {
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

export function authoringPrompt(
  bundle: string,
  context: Record<string, unknown>,
  grounding: string,
  previousOutput?: string,
  issue?: string,
  modelConfig: { model: string | null } = { model: null },
): string {
  return buildAuthoringPresentation(bundle, context, grounding, previousOutput, issue, modelConfig).prompt
}

export function buildAuthoringPresentation(
  bundle: string,
  context: Record<string, unknown>,
  grounding: string,
  previousOutput?: string,
  issue?: string,
  modelConfig: { model: string | null } = { model: null },
  options: { usePatchRepair?: boolean } = {},
) {
  const contract = claimAuthoringContract(context)
  const learner = serializeModelContext(compactAuthoringContext(context, Boolean(previousOutput)))
  const stageMode: AuthoringBundleCandidateMode = previousOutput ? 'repair' : 'author'
  const stageBundle = buildStageAwareAuthoringBundleCandidate(bundle, stageMode)
  const presentedBundle = filterBundleQualityProfiles(compactAuthoringBundle(stageBundle.content), modelConfig.model)
  const retry = previousOutput
    ? options.usePatchRepair && issue
      ? `${buildSurgicalRepairDirectives(issue)}\nPREVIOUS PACKAGE:\n${previousOutput}`
      : `This is a surgical repair round. Repair only the listed failures and dependent answer/tracking fragments while preserving valid content, stable question IDs, mappings, and metadata.inputFingerprint byte-for-byte. Failures: ${issue}\nPREVIOUS PACKAGE:\n${previousOutput}`
    : 'Author the claimed package. If retryContext exists, preserve the previous valid package and surgically repair only its deterministic findings.'
  const systemInstruction = [
    'You are the private curriculum author inside a reviewed local runner. Do not access Supabase or mutate repository files.',
    `AUTHORITATIVE PRODUCTION BUNDLE:\n${presentedBundle}`,
  ].join('\n')
  const userPrompt = [
    `PRIVATE CLAIMED CONTEXT (never quote or expose):\n${learner.text}`,
    `PUBLIC FACTUAL GROUNDING (web access is disabled in this private stage):\n${grounding}`,
    retry,
    modelConfig.model
      ? `Set metadata.model exactly to ${modelConfig.model}, schemaVersion to ${contract.schemaVersion}, promptVersion to ${context.activeAuthoringContract ? contract.promptVersion : `prompt/${contract.promptVersion}`}, engineVersion to ${contract.engineVersion}, releaseId to ${contract.releaseId}, workerVersion to ${contract.workerVersion}, rendererVersion to ${contract.rendererVersion}, and copy the server inputFingerprint exactly.`
      : `Set metadata.model to your actual active runtime model identifier (never invent or hardcode a legacy version), schemaVersion to ${contract.schemaVersion}, promptVersion to ${context.activeAuthoringContract ? contract.promptVersion : `prompt/${contract.promptVersion}`}, engineVersion to ${contract.engineVersion}, releaseId to ${contract.releaseId}, workerVersion to ${contract.workerVersion}, rendererVersion to ${contract.rendererVersion}, and copy the server inputFingerprint exactly.`,
    `Set qualityEvidence.criticalChecks entry id="cap-provenance" evidence verbatim to ${JSON.stringify(capRuntimeMetadata())}, and ensure qualityEvidence.precedentRefs is the exact deduplicated union of every cap-plan:<id> precedentRefs.`,
    'Every 4-option MCQ in practice (mission/explore/challenge/apply/independent/cap-transfer) and homework — including grammar and vocabulary MCQs — MUST include a passing cap-plan:<id> entry in qualityEvidence.criticalChecks (set intentionalRecall: true only for explicit vocabulary/grammar retrieval outside cap-transfer; otherwise cite 1-3 relevant cap-... refs from Section 2B and never leave precedentRefs empty when relevant cards exist).',
    'Schema strictness: learningPlan.reviewStrategy MUST be a non-empty JSON array of 1-12 strings (never a plain string); all ISO timestamps (metadata.generatedAt, grounding.researchedAt, grounding.sources[*].accessedAt, publishedAt) MUST end with Z (UTC); every grounding.facts entry MUST be cited by at least one grounding.claims[*].factIds, and every grounding.sources entry by at least one grounding.facts[*].sourceIds.',
    'Grounding integrity: every grounding.claims[*].text must be an exact verbatim substring of the field named by its location; when grounding.temporalMode is "current", every source in grounding.sources must include publishedAt (omit undated sources or use "evergreen" if timeless).',
    'MCQ quality: all 4 options must be plausible and parallel (for vocabulary-in-context MCQs, every option must test the target word/expression; avoid implausible joke distractors). Avoid hardcoding a specific total-minute number in opening.howToUseZh or parentSummary.completionCheckZh because learningPlan.estimatedMinutes is computed deterministically.',
    'Every translation, sentence-production, or short-response item without options must provide writingLines >= 1 or a valid non-empty responseLayout.',
    previousOutput && options.usePatchRepair
      ? 'Return ONLY the compact JSON patch object (or complete Curriculum Package JSON if >40% must change). Do not use Markdown fences or commentary.'
      : 'Return only the complete canonical Curriculum Package JSON object. Do not use Markdown fences or commentary.',
  ].join('\n')
  const prompt = `${systemInstruction}\n${userPrompt}`
  return {
    prompt,
    systemInstruction,
    userPrompt,
    diagnostics: {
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
      grounding: measureContextText(grounding),
      candidate: measureContextText(previousOutput ?? ''),
      findings: measureContextText(issue ?? ''),
      prompt: measureContextText(prompt),
    },
  }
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
          severity: (item.severity === 'critical' || item.severity === 'warning' ? item.severity : 'info') as
            | 'info'
            | 'warning'
            | 'critical',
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

export function buildIndependentCriticPresentation(
  bundle: string,
  context: Record<string, unknown>,
  grounding: string,
  candidateJson: string,
  modelConfig: { model: string | null } = { model: null },
) {
  const stageBundle = buildStageAwareAuthoringBundleCandidate(bundle, 'critic')
  const presentedBundle = filterBundleQualityProfiles(compactAuthoringBundle(stageBundle.content), modelConfig.model)
  const learner = serializeModelContext(compactAuthoringContext(context, true))
  let advisoryBlock = ''
  try {
    const parsedCandidate = JSON.parse(candidateJson) as unknown
    const profileMinutes = (context.profile as { weekly_minutes?: unknown } | undefined)?.weekly_minutes
    const advisory = buildCriticAdvisorySummary(
      parsedCandidate,
      typeof profileMinutes === 'number' ? profileMinutes : undefined,
    )
    if (advisory) {
      advisoryBlock = `PRE-CRITIC ADVISORY DIAGNOSTICS (inspect semantically; mark critical if genuinely harmful to learner):\n${advisory}`
    }
  } catch {
    // Non-JSON candidates skip pre-critic advisory dossier cleanly.
  }
  const systemInstruction = [
    'You are the independent senior curriculum Critic inside a fresh read-only review session. Do not rewrite the package.',
    `AUTHORITATIVE CRITIC BUNDLE:\n${presentedBundle}`,
  ].join('\n')
  const userPrompt = [
    `PRIVATE CLAIMED CONTEXT:\n${learner.text}`,
    `PUBLIC FACTUAL GROUNDING:\n${grounding}`,
    ...(advisoryBlock ? [advisoryBlock] : []),
    `CANDIDATE PACKAGE JSON:\n${candidateJson}`,
    'Return ONLY valid JSON: {"approved":boolean,"readerPullScore":number,"openingSentenceQuote":string,"findings":[{"dimension":string,"severity":"info|warning|critical","finding":string,"suggestedFix":string}]}.',
  ].join('\n')
  return {
    prompt: `${systemInstruction}\n${userPrompt}`,
    systemInstruction,
    userPrompt,
  }
}

export function buildIndependentCriticPrompt(
  bundle: string,
  context: Record<string, unknown>,
  grounding: string,
  candidateJson: string,
  modelConfig: { model: string | null } = { model: null },
): string {
  return buildIndependentCriticPresentation(bundle, context, grounding, candidateJson, modelConfig).prompt
}

export function measurePromptInput(input: string) {
  const stage = input.includes('independent senior curriculum Critic')
    ? 'independent-critic'
    : input.includes('Private Packet Planner')
      ? input.includes('## 4. Plan Repair Required')
        ? 'packet-plan-repair'
        : 'packet-plan'
      : input.includes('bounded private topic capsule')
        ? 'topic-screen'
        : input.includes('privacy-screened public-interest research brief')
          ? 'public-research'
          : input.includes('PREVIOUS PACKAGE:')
            ? 'author-repair'
            : 'author'
  return {
    stage,
    chars: input.length,
    bytes: Buffer.byteLength(input, 'utf8'),
    sha256: createHash('sha256').update(input).digest('hex'),
  }
}

export async function cleanupRuntime(runtimeRoot: string): Promise<void> {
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
        recentPrecedentRefs: Array.isArray(context.recentPrecedentRefs)
          ? (context.recentPrecedentRefs as string[])
          : undefined,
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
      ? profile.grade_level.includes('A2')
        ? 'A2_basic'
        : profile.grade_level.includes('B1')
          ? 'B1_intermediate'
          : 'A1_elementary'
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
        recentPrecedentRefs: Array.isArray(context.recentPrecedentRefs)
          ? (context.recentPrecedentRefs as string[])
          : undefined,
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

export function aggregateJobUsage(calls: AuthoringStageUsage[]): JobUsageSummary {
  let repairRounds = 0
  let groundingQueries = 0
  let totalPromptTokens = 0
  let totalCachedPromptTokens = 0
  let totalOutputTokens = 0
  let totalThoughtsTokens = 0
  let totalTokens = 0
  let tokenCostUsd = 0
  let groundingCostUsd = 0
  let totalEstimatedCostUsd = 0
  let totalLatencyMs = 0

  for (const call of calls) {
    if (call.stage === 'author_repair') repairRounds += 1
    groundingQueries += call.groundingQueries ?? 0
    totalPromptTokens += call.promptTokens ?? 0
    totalCachedPromptTokens += call.cachedPromptTokens ?? 0
    totalOutputTokens += call.outputTokens ?? 0
    totalThoughtsTokens += call.thoughtsTokens ?? 0
    totalTokens += call.totalTokens ?? 0
    const callGroundingCost = call.groundingCostUsd ?? 0
    const callEstimated = call.estimatedCostUsd ?? 0
    const callTokenCost = call.tokenCostUsd ?? Math.max(0, callEstimated - callGroundingCost)
    tokenCostUsd += callTokenCost
    groundingCostUsd += callGroundingCost
    totalEstimatedCostUsd += callEstimated > 0 ? callEstimated : callTokenCost + callGroundingCost
    totalLatencyMs += call.latencyMs ?? 0
  }

  const roundedTotal = Number(totalEstimatedCostUsd.toFixed(6))
  return {
    calls,
    repairRounds,
    groundingQueries,
    totalPromptTokens,
    totalCachedPromptTokens,
    totalOutputTokens,
    totalThoughtsTokens,
    totalTokens,
    tokenCostUsd: Number(tokenCostUsd.toFixed(6)),
    groundingCostUsd: Number(groundingCostUsd.toFixed(6)),
    totalEstimatedCostUsd: roundedTotal,
    estimatedCostUsd: roundedTotal,
    totalLatencyMs,
  }
}

export async function authorSingleClaim(params: {
  repoRoot: string
  context: Record<string, unknown>
  executor: AuthoringStageExecutor
  client?: WorkerClient
  workerId?: string
  sourceRevision?: string
  contextPresentations?: ContextPresentationMetric[]
  stageUsages?: AuthoringStageUsage[]
  maxRepairRounds?: number
  maxCostUsd?: number
  priorBatchCostUsd?: number
  onProgress?: (message: string) => void
}): Promise<CurriculumPackage> {
  const {
    repoRoot,
    executor,
    client,
    workerId,
    sourceRevision,
    contextPresentations = [],
    stageUsages = [],
    maxRepairRounds = MAX_REPAIR_ROUNDS,
    maxCostUsd,
    priorBatchCostUsd = 0,
    onProgress,
  } = params
  let context = params.context
  const { jobId } = contextIdentity(context)
  const contract = claimAuthoringContract(context)
  const jobDir = resolve(repoRoot, '.runtime/private-generation', jobId)
  await mkdir(jobDir, { recursive: true })

  const currentTotalCostUsd = () => priorBatchCostUsd + aggregateJobUsage(stageUsages).estimatedCostUsd

  const promptMetrics: Array<ReturnType<typeof measurePromptInput> & { status: string }> = []
  const runStage = async (
    stage: AuthoringStageName,
    prompt: string,
    options: { webSearch: boolean; expectJson: boolean; round?: number; systemInstruction?: string; measuredPrompt?: string },
  ): Promise<string> => {
    const metric = measurePromptInput(options.measuredPrompt ?? (options.systemInstruction ? `${options.systemInstruction}\n${prompt}` : prompt))
    let status = 'failed'
    try {
      const result = await executor.executeStage({
        stage,
        prompt,
        systemInstruction: options.systemInstruction,
        webSearch: options.webSearch,
        expectJson: options.expectJson,
        jobDir,
        repoRoot,
        round: options.round,
      })
      status = 'completed'
      if (result.usage) {
        stageUsages.push(result.usage)
        onProgress?.(
          `job=${jobId.slice(0, 8)} stage=${stage}${options.round !== undefined ? ` r=${options.round}` : ''} model=${result.usage.model} cached=${result.usage.cachedPromptTokens ?? 0}/${result.usage.promptTokens ?? 0} out=${result.usage.outputTokens ?? 0} cost=\$${(result.usage.estimatedCostUsd ?? 0).toFixed(4)} (${((result.usage.latencyMs ?? 0) / 1000).toFixed(1)}s)`,
        )
      }
      return result.text
    } finally {
      promptMetrics.push({ ...metric, status })
      await writeFile(
        resolve(jobDir, 'prompt-metrics.json'),
        JSON.stringify({
          measurement: 'actual-runner-inputs',
          engineVersion: contract.engineVersion,
          promptVersion: contract.promptVersion,
          calls: promptMetrics,
          totalChars: promptMetrics.reduce((sum, row) => sum + row.chars, 0),
          totalBytes: promptMetrics.reduce((sum, row) => sum + row.bytes, 0),
          scope: 'stdin prompts only; excludes provider tool responses, hidden/system input and billed tokens',
        }),
        { encoding: 'utf8', mode: 0o600 },
      )
      if (stageUsages.length > 0) {
        await writeFile(resolve(jobDir, 'usage-summary.json'), JSON.stringify(aggregateJobUsage(stageUsages), null, 2), {
          encoding: 'utf8',
          mode: 0o600,
        })
      }
    }
  }

  const contextPath = resolve(jobDir, 'context.json')
  await writeFile(contextPath, JSON.stringify(context), { encoding: 'utf8', mode: 0o600 })
  const rawBundle = await readClaimAuthoringBundle(repoRoot, context)
  const interestPolicy = await readFile(resolve(repoRoot, 'packages/generator/curriculum/interest-exploration.md'), 'utf8')

  // STAGE 1: Private Topic Planning
  const briefRaw = await runStage(
    'topic_screen',
    planningPrompt(buildPrivatePlanningCapsule(context), interestPolicy),
    { webSearch: false, expectJson: true },
  )
  const brief = validatePublicResearchBrief(parseAuthoringJson(briefRaw), context)

  // STAGE 2: Targeted Student History (Production Bridge)
  if (client) {
    const targetIds = extractTargetIdsForHistory(context)
    const historyResult = await fetchTargetedStudentHistory(client, {
      jobId,
      workerId: workerId ?? 'author-pipeline',
      claimSnapshotId: (context.claimSnapshotId as string) || jobId,
      targetIds,
      cutoffTimestamp: context.cutoffTimestamp as string | undefined,
      evidenceLimit: 20,
    })
    context.targetedOlderEvidence = historyResult.evidence
    context.targetedHistoryManifestHash = historyResult.manifestHash
  }

  // STAGE 3: Public Factual Grounding
  const groundingPath = resolve(jobDir, 'grounding.md')
  const grounding = await runStage(
    'public_research',
    researchPrompt(brief, interestPolicy),
    { webSearch: true, expectJson: false },
  )
  await writeFile(groundingPath, grounding, { encoding: 'utf8', mode: 0o600 })

  // Ensure formatPlanningCapsule and authoring context compaction are in place before Stage 4
  context = compactAuthoringContext(context)

  // STAGE 4: Private Packet Planning with Limited Repair (fail-closed, no generic mock fallback)
  let packetPlan: PacketPlan | undefined
  let previousPlanOutput: string | undefined
  let planIssue: string | undefined
  for (let planRound = 0; planRound < MAX_PLANNING_ROUNDS; planRound += 1) {
    try {
      const stage: AuthoringStageName = planRound === 0 ? 'packet_plan' : 'packet_plan_repair'
      const rawContent = await runStage(
        stage,
        buildPacketPlanningPrompt(context, grounding, previousPlanOutput, planIssue, rawBundle),
        { webSearch: false, expectJson: true, round: planRound },
      )
      previousPlanOutput = rawContent
      const rawPlan = parseAuthoringJson(rawContent)
      packetPlan = validatePacketPlan(rawPlan, context)
      break
    } catch (error) {
      planIssue = error instanceof Error ? error.message : String(error)
      if (planRound === MAX_PLANNING_ROUNDS - 1) {
        throw new Error(`PACKET_PLANNING_FAILED: ${planIssue}`)
      }
    }
  }

  if (!packetPlan) {
    throw new Error(`PACKET_PLANNING_FAILED: ${planIssue || 'Unknown planning error'}`)
  }
  context.packetPlan = packetPlan
  const { bundle: activeBundle, itemResults } = await prepareAuthoringBundleWithPrecedents(rawBundle, context, {
    repoRoot,
    assessmentPlans: packetPlan.assessmentPlans,
  })
  if (itemResults && itemResults.length > 0) {
    context.perItemPrecedents = itemResults
  }

  // STAGE 5: Private Authoring & Repair
  let previousPath: string | undefined
  let previousParsedPackage: Record<string, unknown> | undefined
  let lastPatchFailed = false
  let issue: string | undefined
  const boundedRepairRounds = Math.max(0, maxRepairRounds)
  for (let round = 0; round <= boundedRepairRounds; round += 1) {
    if (round > 0 && typeof maxCostUsd === 'number' && currentTotalCostUsd() >= maxCostUsd) {
      throw new Error(`COST_CAP_EXCEEDED: current=\$${currentTotalCostUsd().toFixed(4)} >= limit=\$${maxCostUsd.toFixed(4)} before repair round ${round}`)
    }

    const outputPath = resolve(jobDir, `package-${round}.json`)
    const authorStage: AuthoringStageName = round === 0 ? 'author' : 'author_repair'
    const authorModelConfig = { model: executor.modelForStage(authorStage) }
    const usePatchRepair =
      round === 1 &&
      Boolean(executor.supportsPatchRepair) &&
      Boolean(previousParsedPackage) &&
      !lastPatchFailed
    const presentation = buildAuthoringPresentation(
      activeBundle,
      context,
      grounding,
      previousPath ? await readFile(previousPath, 'utf8') : undefined,
      issue,
      authorModelConfig,
      { usePatchRepair },
    )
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
    await writeFile(
      resolve(jobDir, `context-presentation-${round}.json`),
      JSON.stringify({ sourceRevision, claimBundle: measureContextText(rawBundle), ...presentation.diagnostics }),
      { encoding: 'utf8', mode: 0o600 },
    )
    const authorOutput = await runStage(authorStage, presentation.userPrompt, {
      webSearch: false,
      expectJson: true,
      round,
      systemInstruction: presentation.systemInstruction,
      measuredPrompt: presentation.prompt,
    })
    let rawCandidate = parseAuthoringJson(authorOutput)
    if (usePatchRepair && previousParsedPackage) {
      try {
        const patched = applySurgicalJsonPatch(previousParsedPackage, rawCandidate)
        rawCandidate = patched.pkg
        if (patched.mode === 'patch') {
          onProgress?.(`job=${jobId.slice(0, 8)} applied surgical JSON patch (${patched.appliedOps} ops) on round ${round}`)
        }
      } catch (patchError) {
        lastPatchFailed = true
        await writeFile(outputPath, authorOutput, { encoding: 'utf8', mode: 0o600 })
        issue = patchError instanceof Error ? patchError.message : 'SURGICAL_PATCH_FAILED'
        if (round === boundedRepairRounds) throw patchError
        continue
      }
    }

    const { normalized, appliedFixes } = await normalizeAuthoredPackageCandidate(rawCandidate, {
      model: authorModelConfig.model,
      engineVersion: contract.engineVersion,
    })
    if (appliedFixes.length > 0) {
      onProgress?.(`job=${jobId.slice(0, 8)} normalized r=${round}: ${appliedFixes.join(', ')}`)
    }
    const serializedCandidate = JSON.stringify(normalized, null, 2)
    await writeFile(outputPath, serializedCandidate, { encoding: 'utf8', mode: 0o600 })
    if (normalized && typeof normalized === 'object' && !Array.isArray(normalized)) {
      previousParsedPackage = normalized as Record<string, unknown>
    }

    try {
      const validated = validateAuthoredPackage(normalized, context)
      if (isPromptVersionGte(contract.promptVersion, 3, 0)) {
        const criticModelConfig = { model: executor.modelForStage('independent_critic') }
        const criticPresentation = buildIndependentCriticPresentation(
          activeBundle,
          context,
          grounding,
          JSON.stringify(validated),
          criticModelConfig,
        )
        const criticOutput = await runStage(
          'independent_critic',
          criticPresentation.userPrompt,
          {
            webSearch: false,
            expectJson: true,
            round,
            systemInstruction: criticPresentation.systemInstruction,
            measuredPrompt: criticPresentation.prompt,
          },
        )
        await writeFile(resolve(jobDir, `critic-${round}.json`), criticOutput, { encoding: 'utf8', mode: 0o600 })
        const verdict = parseCriticVerdict(parseAuthoringJson(criticOutput))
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
      if (round === boundedRepairRounds) throw error
    }
  }
  throw new Error('LOCAL_REPAIR_EXHAUSTED')
}

export async function recoverSubmission(client: WorkerClient, jobId: string, workerId: string): Promise<boolean> {
  const status = unwrapRpc(
    await client.rpc('worker_local_curriculum_submission_status', { job_id: jobId, worker_id: workerId }),
    'read submission status',
  ) as Record<string, unknown>
  return status.submissionFound === true
}

export async function releaseConfirmedUnsubmitted(
  client: WorkerClient,
  jobId: string,
  workerId: string,
  code: string,
  errorMessage = 'Authoring ended before an immutable submission was confirmed.',
): Promise<void> {
  if (await recoverSubmission(client, jobId, workerId)) return
  unwrapRpc(
    await client.rpc('worker_release_local_unsubmitted_claim', {
      job_id: jobId,
      worker_id: workerId,
      error_code: code,
      error_message: errorMessage,
    }),
    'release unsubmitted claim',
  )
}

export async function submitClaimedPackage(
  client: WorkerClient,
  jobId: string,
  workerId: string,
  pkg: CurriculumPackage,
): Promise<'SUBMITTED_AWAITING_FINISHER' | 'SUBMITTED_RECOVERED'> {
  const payload = JSON.stringify(pkg)
  const submitted = await client.rpc('worker_submit_local_curriculum_package', {
    p_job_id: jobId,
    p_generation_worker_id: workerId,
    p_payload_text: payload,
  })
  if (submitted.error) {
    if (await recoverSubmission(client, jobId, workerId)) {
      return 'SUBMITTED_RECOVERED'
    }
    await releaseConfirmedUnsubmitted(client, jobId, workerId, 'SUBMIT_TRANSPORT_FAILED')
    throw new Error('SUBMIT_TRANSPORT_FAILED')
  }
  return 'SUBMITTED_AWAITING_FINISHER'
}

export function extractFailureCode(error: unknown, fallback = 'LOCAL_AUTHORING_FAILED'): string {
  return error instanceof Error && /^[A-Z][A-Z0-9_]+/u.test(error.message)
    ? error.message.match(/^[A-Z][A-Z0-9_]+/u)?.[0] ?? fallback
    : fallback
}

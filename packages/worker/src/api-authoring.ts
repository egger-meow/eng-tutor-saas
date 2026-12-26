import { execFile } from 'node:child_process'
import { rm, stat } from 'node:fs/promises'
import { hostname } from 'node:os'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import {
  aggregateJobUsage,
  authorSingleClaim,
  cleanupRuntime,
  contextIdentity,
  defaultRepoRoot,
  extractFailureCode,
  releaseConfirmedUnsubmitted,
  submitClaimedPackage,
  unwrapRpc,
  type AuthoringBatchJobResult,
  type ContextPresentationMetric,
} from './authoring-pipeline.js'
import {
  createLlmApiStageExecutor,
  describeLlmApiConfig,
  resolveLlmApiConfig,
  type ApiAuthoringScope,
  type AuthoringStageExecutor,
  type AuthoringStageUsage,
  type JobUsageSummary,
} from './llm/index.js'
import type { WorkerClient } from './pipeline.js'
import { processWeek1FastSubmissions, type Week1FastPublishResult } from './week1-fast-publisher.js'

const execFileAsync = promisify(execFile)

async function persistAuthoringUsage(
  client: WorkerClient,
  params: {
    jobId: string
    workerId: string
    modelPreset?: string
    status: 'submitted' | 'failed' | 'cost_cap' | 'released'
    usage: JobUsageSummary
  },
): Promise<void> {
  try {
    const idempotencyKey = `${params.jobId}:${params.workerId}:${params.status}:${params.usage.totalTokens}:${params.usage.calls.length}`
    const res = await client.rpc('worker_record_authoring_usage', {
      p_job_id: params.jobId,
      p_worker_id: params.workerId,
      p_status: params.status,
      p_model_preset: params.modelPreset ?? null,
      p_repair_rounds: params.usage.repairRounds,
      p_grounding_queries: params.usage.groundingQueries,
      p_total_prompt_tokens: params.usage.totalPromptTokens,
      p_total_cached_prompt_tokens: params.usage.totalCachedPromptTokens,
      p_total_output_tokens: params.usage.totalOutputTokens,
      p_total_thoughts_tokens: params.usage.totalThoughtsTokens,
      p_total_tokens: params.usage.totalTokens,
      p_token_cost_usd: params.usage.tokenCostUsd,
      p_grounding_cost_usd: params.usage.groundingCostUsd,
      p_total_estimated_cost_usd: params.usage.totalEstimatedCostUsd,
      p_total_latency_ms: params.usage.totalLatencyMs,
      p_stages_json: params.usage.calls,
      p_idempotency_key: idempotencyKey,
    })
    if (res?.error) {
      console.error('[AUDIT] authoring_usage_persist_failed', {
        jobId: params.jobId,
        status: params.status,
        error: res.error.message,
      })
    }
  } catch (err) {
    // Telemetry persistence must never block or fail curriculum authoring.
    console.error('[AUDIT] authoring_usage_persist_failed', {
      jobId: params.jobId,
      status: params.status,
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

export const PINNED_WEEK1_FAST_WORKER_ID = 'chatgpt-week1-fast'
export const API_NORMAL_WORKER_PREFIX = 'api-author'

type ClaimBatch = {
  bridgeVersion?: string
  claimed: Array<Record<string, unknown>>
  claimedCount: number
  normalCapacity?: number | null
  mandatoryCapacityOverride?: boolean
  oldestOutstandingDeadline?: string | null
}

export type ApiAuthoringOptions = {
  repoRoot?: string
  scope?: ApiAuthoringScope
  preset?: string
  workerId?: string
  keepArtifacts?: boolean
  publishWeek1?: boolean
  childId?: string
  jobId?: string
  maxJobs?: number
  maxCostUsd?: number
  maxRepairRounds?: number
  onProgress?: (message: string) => void
  env?: NodeJS.ProcessEnv
  fetchImpl?: typeof fetch
  executor?: AuthoringStageExecutor
  publishSubmissions?: typeof processWeek1FastSubmissions
  getGitSha?: (repoRoot: string) => Promise<string>
}

export type ApiAuthoringSummary = {
  gitSha: string
  workerId: string
  scope: ApiAuthoringScope
  config: ReturnType<typeof describeLlmApiConfig>
  claimed: number
  submitted: number
  recovered: number
  skipped: number
  failed: number
  mandatoryCapacityOverride: boolean
  oldestOutstandingDeadline: string | null
  usage: JobUsageSummary
  jobs: AuthoringBatchJobResult[]
  publishResults?: Week1FastPublishResult[]
}

async function resolveGitSha(repoRoot: string, env: NodeJS.ProcessEnv): Promise<string> {
  const fromEnv = env.GITHUB_SHA?.trim()
  if (fromEnv && /^[a-f0-9]{40}$/u.test(fromEnv)) return fromEnv
  const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], { cwd: repoRoot })
  const sha = stdout.trim()
  if (!/^[a-f0-9]{40}$/u.test(sha)) {
    throw new Error('GIT_SHA_UNAVAILABLE')
  }
  return sha
}

function resolveMaxCostUsd(options: ApiAuthoringOptions, env: NodeJS.ProcessEnv): number | undefined {
  if (typeof options.maxCostUsd === 'number') {
    if (!Number.isFinite(options.maxCostUsd) || options.maxCostUsd <= 0) {
      throw new Error('INVALID_MAX_COST_USD: expected positive number')
    }
    return options.maxCostUsd
  }
  const raw = env.PAPERBOND_API_MAX_COST_USD?.trim()
  if (!raw) return undefined
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error('INVALID_PAPERBOND_API_MAX_COST_USD: expected positive number')
  }
  return parsed
}

export async function runApiAuthoringBatch(
  client: WorkerClient,
  options: ApiAuthoringOptions = {},
): Promise<ApiAuthoringSummary> {
  const env = options.env ?? process.env
  const repoRoot = options.repoRoot ?? defaultRepoRoot()
  const maxCostUsd = resolveMaxCostUsd(options, env)
  const targetChildId = options.childId?.trim().toLowerCase() || undefined
  const targetJobId = options.jobId?.trim().toLowerCase() || undefined
  const maxJobs = options.maxJobs
  if (maxJobs !== undefined && (!Number.isInteger(maxJobs) || maxJobs < 1)) {
    throw new Error('INVALID_MAX_JOBS: expected integer >= 1')
  }
  const maxRepairRounds = options.maxRepairRounds
  if (maxRepairRounds !== undefined && (!Number.isInteger(maxRepairRounds) || maxRepairRounds < 0 || maxRepairRounds > 2)) {
    throw new Error('INVALID_MAX_REPAIR_ROUNDS: expected integer between 0 and 2')
  }

  const config = resolveLlmApiConfig(env, {
    preset: options.preset,
    scope: options.scope,
  })
  const executor = options.executor ?? createLlmApiStageExecutor(config, { fetchImpl: options.fetchImpl })

  const gitSha = await (options.getGitSha ?? ((root) => resolveGitSha(root, env)))(repoRoot)
  await stat(resolve(repoRoot, 'packages/generator/bundles/production-authoring-bundle.md'))

  const runtimeRoot = resolve(repoRoot, '.runtime/private-generation')
  await cleanupRuntime(runtimeRoot)

  const workerId = options.workerId
    ?? (config.scope === 'week1'
      ? PINNED_WEEK1_FAST_WORKER_ID
      : `${API_NORMAL_WORKER_PREFIX}-${hostname().toLowerCase().replace(/[^a-z0-9-]/gu, '-')}`)

  const claimRpc = config.scope === 'week1'
    ? 'worker_start_week1_fast_batch'
    : 'worker_claim_local_authoring_batch'

  const claim = unwrapRpc(
    await client.rpc(claimRpc, { worker_id: workerId }),
    `claim API authoring batch (${config.scope})`,
  ) as ClaimBatch

  const claimedContexts = Array.isArray(claim.claimed) ? claim.claimed : []
  options.onProgress?.(`claimed=${claimedContexts.length} scope=${config.scope} preset=${config.preset}${maxCostUsd !== undefined ? ` maxCostUsd=\$${maxCostUsd.toFixed(2)}` : ''}`)

  const summary: ApiAuthoringSummary = {
    gitSha,
    workerId,
    scope: config.scope,
    config: describeLlmApiConfig(config),
    claimed: claimedContexts.length,
    submitted: 0,
    recovered: 0,
    skipped: 0,
    failed: 0,
    mandatoryCapacityOverride: Boolean(claim.mandatoryCapacityOverride),
    oldestOutstandingDeadline: claim.oldestOutstandingDeadline ?? null,
    usage: aggregateJobUsage([]),
    jobs: [],
  }

  const allStageUsages: AuthoringStageUsage[] = []
  let processedMatchingJobs = 0

  for (const context of claimedContexts) {
    const { jobId, childId } = contextIdentity(context)
    const jobDir = resolve(runtimeRoot, jobId)
    const contextPresentations: ContextPresentationMetric[] = []
    const stageUsages: AuthoringStageUsage[] = []

    const matchesChild = !targetChildId || childId.toLowerCase() === targetChildId
    const matchesJob = !targetJobId || jobId.toLowerCase() === targetJobId
    const withinMaxJobs = maxJobs === undefined || processedMatchingJobs < maxJobs

    if (!matchesChild || !matchesJob || !withinMaxJobs) {
      const reason = !matchesChild
        ? `Released by --child-id filter (${targetChildId})`
        : !matchesJob
          ? `Released by --job-id filter (${targetJobId})`
          : `Released by --max-jobs limit (${maxJobs})`
      try {
        await releaseConfirmedUnsubmitted(client, jobId, workerId, 'SKIPPED_BY_FILTER', reason)
      } catch {}
      summary.skipped += 1
      summary.jobs.push({
        jobId,
        status: 'SKIPPED_RELEASED',
        errorCode: 'SKIPPED_BY_FILTER',
      })
      options.onProgress?.(`job=${jobId.slice(0, 8)} child=${childId.slice(0, 8)} SKIPPED_RELEASED (${reason})`)
      continue
    }

    const priorBatchCostUsd = aggregateJobUsage(allStageUsages).estimatedCostUsd
    if (maxCostUsd !== undefined && priorBatchCostUsd >= maxCostUsd) {
      const capMessage = `Batch cost \$${priorBatchCostUsd.toFixed(4)} reached --max-cost-usd \$${maxCostUsd.toFixed(4)}`
      try {
        await releaseConfirmedUnsubmitted(client, jobId, workerId, 'COST_CAP_EXCEEDED', capMessage)
      } catch {}
      await persistAuthoringUsage(client, {
        jobId,
        workerId,
        modelPreset: config.preset,
        status: 'cost_cap',
        usage: aggregateJobUsage([]),
      })
      summary.failed += 1
      summary.jobs.push({
        jobId,
        status: 'FAILED_RELEASED',
        errorCode: 'COST_CAP_EXCEEDED',
      })
      options.onProgress?.(`job=${jobId.slice(0, 8)} COST_CAP_EXCEEDED (${capMessage})`)
      continue
    }

    processedMatchingJobs += 1
    options.onProgress?.(`job=${jobId.slice(0, 8)} child=${childId.slice(0, 8)} starting...`)

    try {
      const pkg = await authorSingleClaim({
        repoRoot,
        context,
        executor,
        client,
        workerId,
        sourceRevision: gitSha,
        contextPresentations,
        stageUsages,
        maxRepairRounds,
        maxCostUsd,
        priorBatchCostUsd,
        onProgress: options.onProgress,
      })
      const submitStatus = await submitClaimedPackage(client, jobId, workerId, pkg)
      if (submitStatus === 'SUBMITTED_RECOVERED') {
        summary.recovered += 1
      } else {
        summary.submitted += 1
      }
      allStageUsages.push(...stageUsages)
      const jobUsage = aggregateJobUsage(stageUsages)
      await persistAuthoringUsage(client, {
        jobId,
        workerId,
        modelPreset: config.preset,
        status: 'submitted',
        usage: jobUsage,
      })
      summary.jobs.push({
        jobId,
        status: submitStatus,
        contextPresentations,
        usage: jobUsage,
        ...(options.keepArtifacts ? { artifactDir: jobDir } : {}),
      })
      options.onProgress?.(
        `job=${jobId.slice(0, 8)} ${submitStatus} cost=\$${jobUsage.estimatedCostUsd.toFixed(4)} cached=${jobUsage.totalCachedPromptTokens}/${jobUsage.totalPromptTokens}`,
      )
      if (!options.keepArtifacts) {
        await rm(jobDir, { recursive: true, force: true })
      }
    } catch (error) {
      const code = extractFailureCode(error, 'API_AUTHORING_FAILED')
      const message = error instanceof Error ? error.message.slice(0, 1000) : 'API authoring failed'
      try {
        await releaseConfirmedUnsubmitted(client, jobId, workerId, code, message)
      } catch {}
      summary.failed += 1
      allStageUsages.push(...stageUsages)
      const jobUsage = aggregateJobUsage(stageUsages)
      if (stageUsages.length > 0) {
        await persistAuthoringUsage(client, {
          jobId,
          workerId,
          modelPreset: config.preset,
          status: 'failed',
          usage: jobUsage,
        })
      }
      summary.jobs.push({
        jobId,
        status: 'FAILED_RELEASED',
        errorCode: code,
        contextPresentations,
        usage: jobUsage,
        ...(options.keepArtifacts ? { artifactDir: jobDir } : {}),
      })
      options.onProgress?.(`job=${jobId.slice(0, 8)} FAILED_RELEASED code=${code} cost=\$${jobUsage.estimatedCostUsd.toFixed(4)}`)
      if (!options.keepArtifacts) {
        await rm(jobDir, { recursive: true, force: true })
      }
    }
  }

  summary.usage = aggregateJobUsage(allStageUsages)

  if (options.publishWeek1 && config.scope === 'week1' && summary.submitted + summary.recovered > 0) {
    const publish = options.publishSubmissions ?? processWeek1FastSubmissions
    summary.publishResults = await publish(
      client,
      'local-week1-fast-publisher',
      Math.min(25, Math.max(1, summary.submitted + summary.recovered)),
    )
  }

  return summary
}

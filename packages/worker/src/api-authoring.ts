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

export async function runApiAuthoringBatch(
  client: WorkerClient,
  options: ApiAuthoringOptions = {},
): Promise<ApiAuthoringSummary> {
  const env = options.env ?? process.env
  const repoRoot = options.repoRoot ?? defaultRepoRoot()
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
  const summary: ApiAuthoringSummary = {
    gitSha,
    workerId,
    scope: config.scope,
    config: describeLlmApiConfig(config),
    claimed: claimedContexts.length,
    submitted: 0,
    recovered: 0,
    failed: 0,
    mandatoryCapacityOverride: Boolean(claim.mandatoryCapacityOverride),
    oldestOutstandingDeadline: claim.oldestOutstandingDeadline ?? null,
    usage: aggregateJobUsage([]),
    jobs: [],
  }

  const allStageUsages: AuthoringStageUsage[] = []

  for (const context of claimedContexts) {
    const { jobId } = contextIdentity(context)
    const jobDir = resolve(runtimeRoot, jobId)
    const contextPresentations: ContextPresentationMetric[] = []
    const stageUsages: AuthoringStageUsage[] = []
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
      })
      const submitStatus = await submitClaimedPackage(client, jobId, workerId, pkg)
      if (submitStatus === 'SUBMITTED_RECOVERED') {
        summary.recovered += 1
      } else {
        summary.submitted += 1
      }
      allStageUsages.push(...stageUsages)
      summary.jobs.push({
        jobId,
        status: submitStatus,
        contextPresentations,
        usage: aggregateJobUsage(stageUsages),
        ...(options.keepArtifacts ? { artifactDir: jobDir } : {}),
      })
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
      summary.jobs.push({
        jobId,
        status: 'FAILED_RELEASED',
        errorCode: code,
        contextPresentations,
        usage: aggregateJobUsage(stageUsages),
        ...(options.keepArtifacts ? { artifactDir: jobDir } : {}),
      })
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

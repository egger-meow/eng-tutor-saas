import { claimAuthoringContract } from './authoring-claim-contract.js'
import {
  auditCurriculumPackage,
  validateCurriculumPackage,
  normalizePromptVersion,
  type CurriculumPackage,
} from '@paper-english/generator'
import type { WorkerClient } from './pipeline.js'

export const DEFAULT_PRODUCTION_MODEL = 'gpt-5.6-sol'

export type LeaseStatus = {
  hasActiveClaim: boolean
  isOwnedByCaller: boolean
  claimedBy: string | null
  jobIds: string[]
  canClaim: boolean
  message: string
}

export type ClaimBatchResult = {
  source: 'new_claim' | 'active_recovery'
  bridgeVersion?: string
  claimed: Array<Record<string, unknown>>
  claimedCount: number
  normalCapacity?: number | null
  mandatoryCapacityOverride?: boolean
  oldestOutstandingDeadline?: string | null
}

export type PreSubmitValidationResult = {
  valid: boolean
  issues: string[]
  curriculumPackage?: CurriculumPackage
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }, operation: string): T {
  if (result.error) throw new Error(`${operation}: ${result.error.message}`)
  if (result.data === null) throw new Error(`${operation}: empty response`)
  return result.data
}

export async function checkActiveLeaseState(client: WorkerClient, workerId?: string): Promise<LeaseStatus> {
  const leasesResult = await client.rpc('worker_get_active_generation_leases', {})
  if (leasesResult.error) {
    // Fail-closed for production collision safety: if lease state cannot be verified, block claiming
    return {
      hasActiveClaim: true,
      isOwnedByCaller: false,
      claimedBy: 'unknown',
      jobIds: [],
      canClaim: false,
      message: `Active lease check failed (${leasesResult.error.message}); claiming blocked for collision safety (fail-closed)`,
    }
  }

  const activeLeases = (leasesResult.data ?? []) as Array<{ id?: string; jobId?: string; claimed_by?: string; workerId?: string; lease_expires_at?: string; claimExpiresAt?: string }>
  if (!Array.isArray(activeLeases) || activeLeases.length === 0) {
    return {
      hasActiveClaim: false,
      isOwnedByCaller: false,
      claimedBy: null,
      jobIds: [],
      canClaim: true,
      message: 'No active lease. Ready to claim.',
    }
  }

  const callerLeases = workerId
    ? activeLeases.filter((l) => (l.claimed_by ?? l.workerId ?? 'unknown') === workerId)
    : []
  const callerJobIds = callerLeases.map((l) => l.id ?? l.jobId ?? '')

  if (callerLeases.length > 0) {
    return {
      hasActiveClaim: true,
      isOwnedByCaller: true,
      claimedBy: workerId ?? null,
      jobIds: callerJobIds,
      canClaim: false,
      message: `Active lease held by current worker: ${workerId} (${callerJobIds.length} jobs). Recover this batch instead of claiming again.`,
    }
  }

  const primaryClaimant = activeLeases[0]?.claimed_by ?? activeLeases[0]?.workerId ?? 'unknown'
  return {
    hasActiveClaim: true,
    isOwnedByCaller: false,
    claimedBy: primaryClaimant,
    jobIds: activeLeases.map((l) => l.id ?? l.jobId ?? ''),
    canClaim: true,
    message: `Other workers are active (${activeLeases.length} jobs); concurrent claiming is allowed and protected by atomic row claims.`,
  }
}

export async function claimProductionBatch(
  client: WorkerClient,
  workerId: string,
  options?: { force?: boolean },
): Promise<ClaimBatchResult> {
  if (!workerId || workerId.trim().length < 3) {
    throw new Error('workerId is required (min 3 chars)')
  }

  const leaseState = await checkActiveLeaseState(client, workerId)
  if (!leaseState.canClaim && !leaseState.isOwnedByCaller && !options?.force) {
    throw new Error(`LEASE_STATE_UNVERIFIED: ${leaseState.message}`)
  }

  if (leaseState.hasActiveClaim && leaseState.isOwnedByCaller) {
      // Recover existing active batch for this worker
      const recovery = await client.rpc('worker_recover_active_authoring_batch', { worker_id: workerId })
      if (!recovery.error && recovery.data) {
        const data = recovery.data as Record<string, unknown>
        return {
          source: 'active_recovery',
          bridgeVersion: typeof data.bridgeVersion === 'string' ? data.bridgeVersion : '1.4.0',
          claimed: Array.isArray(data.claimed) ? data.claimed as Array<Record<string, unknown>> : [],
          claimedCount: typeof data.claimedCount === 'number' ? data.claimedCount : 0,
          normalCapacity: typeof data.normalCapacity === 'number' ? data.normalCapacity : null,
          mandatoryCapacityOverride: Boolean(data.mandatoryCapacityOverride),
          oldestOutstandingDeadline: typeof data.oldestOutstandingDeadline === 'string' ? data.oldestOutstandingDeadline : null,
        }
      }
  }

  const claimResult = unwrap(
    await client.rpc('worker_claim_local_authoring_batch', { worker_id: workerId }),
    'claim production batch',
  ) as Record<string, unknown>

  return {
    source: 'new_claim',
    bridgeVersion: typeof claimResult.bridgeVersion === 'string' ? claimResult.bridgeVersion : undefined,
    claimed: Array.isArray(claimResult.claimed) ? claimResult.claimed as Array<Record<string, unknown>> : [],
    claimedCount: typeof claimResult.claimedCount === 'number' ? claimResult.claimedCount : 0,
    normalCapacity: typeof claimResult.normalCapacity === 'number' ? claimResult.normalCapacity : null,
    mandatoryCapacityOverride: Boolean(claimResult.mandatoryCapacityOverride),
    oldestOutstandingDeadline: typeof claimResult.oldestOutstandingDeadline === 'string' ? claimResult.oldestOutstandingDeadline : null,
  }
}

export function validatePreSubmitPackage(
  rawPackage: unknown,
  context: Record<string, unknown>,
): PreSubmitValidationResult {
  const issues: string[] = []

  const rawMeta = (rawPackage && typeof rawPackage === 'object' && 'metadata' in rawPackage && typeof (rawPackage as any).metadata === 'object')
    ? (rawPackage as any).metadata
    : null
  const job = (context.job ?? {}) as Record<string, unknown>
  const expectedJobId = typeof job.id === 'string' ? job.id : ''
  const expectedChildId = typeof job.childId === 'string' ? job.childId : ''
  const expectedFingerprint = typeof context.inputFingerprint === 'string' ? context.inputFingerprint : ''
  const child = (context.child ?? {}) as Record<string, unknown>
  const expectedGrade = typeof child.grade === 'number' ? child.grade : undefined
  const expectedGradeStage = typeof child.gradeStage === 'string' ? child.gradeStage : undefined

  if (rawMeta) {
    if (expectedJobId && rawMeta.jobId !== expectedJobId) {
      issues.push(`METADATA_JOB_ID_MISMATCH: expected ${expectedJobId}, got ${rawMeta.jobId}`)
    }
    if (expectedChildId && rawMeta.childId !== expectedChildId) {
      issues.push(`METADATA_CHILD_ID_MISMATCH: expected ${expectedChildId}, got ${rawMeta.childId}`)
    }
    if (expectedFingerprint && rawMeta.inputFingerprint !== expectedFingerprint) {
      issues.push(`FINGERPRINT_MISMATCH: expected ${expectedFingerprint}, got ${rawMeta.inputFingerprint}`)
    }
    if (expectedGrade !== undefined && rawMeta.grade !== expectedGrade) {
      issues.push(`METADATA_GRADE_MISMATCH: expected ${expectedGrade}, got ${rawMeta.grade}`)
    }
    if (expectedGradeStage && rawMeta.gradeStage !== expectedGradeStage) {
      issues.push(`METADATA_GRADE_STAGE_MISMATCH: expected ${expectedGradeStage}, got ${rawMeta.gradeStage}`)
    }
  }

  const parsed = validateCurriculumPackage(rawPackage)
  if (!parsed.success) {
    for (const issue of parsed.issues) {
      issues.push(`${issue.path}: ${issue.message}`)
    }
    return {
      valid: false,
      issues,
    }
  }

  const pkg = parsed.curriculumPackage
  let contract
  try { contract = claimAuthoringContract(context) } catch (error) {
    return { valid: false, issues: [...issues, String(error)] }
  }

  // Model is provenance, not a curriculum compatibility gate.
  if (!pkg.metadata.model.trim()) {
    issues.push('MODEL_METADATA_REQUIRED: record the actual authoring model')
  }

  if (pkg.metadata.schemaVersion !== contract.schemaVersion) {
    issues.push(`SCHEMA_VERSION_MISMATCH: expected ${contract.schemaVersion}, got ${pkg.metadata.schemaVersion}`)
  }
  const normalizedPrompt = normalizePromptVersion(pkg.metadata.promptVersion)
  const expectedPrompt = normalizePromptVersion(contract.promptVersion)
  if (normalizedPrompt !== expectedPrompt) {
    issues.push(`PROMPT_VERSION_MISMATCH: expected prompt/${contract.promptVersion}, got ${pkg.metadata.promptVersion}`)
  }
  if (pkg.metadata.engineVersion !== contract.engineVersion) {
    issues.push(`ENGINE_VERSION_MISMATCH: expected ${contract.engineVersion}, got ${pkg.metadata.engineVersion}`)
  }

  if (context.activeAuthoringContract) {
    for (const key of ['releaseId', 'promptVersion', 'workerVersion', 'rendererVersion'] as const) {
      if (pkg.metadata[key] !== contract[key]) issues.push(`AUTHORING_CONTRACT_MISMATCH: ${key}`)
    }
  }

  // Verify written response questions have writing space
  const allPracticeQuestions = (pkg.studentLesson?.practice ?? []).flatMap((stage) => stage.questions ?? [])
  const homeworkQuestions = pkg.studentLesson?.homework?.questions ?? []
  const allQuestions: Array<{ id: string; itemType?: string; options?: string[]; writingLines?: number; responseLayout?: unknown }> = [
    ...allPracticeQuestions,
    ...homeworkQuestions,
  ]

  for (const q of allQuestions) {
    const hasOptions = Array.isArray(q.options) && q.options.length > 0
    const itemType = typeof q.itemType === 'string' ? q.itemType : ''
    const isWrittenResponse = !hasOptions || ['short-response', 'sentence-production', 'translation', 'open-response'].includes(itemType)

    if (isWrittenResponse) {
      const writingLines = typeof q.writingLines === 'number' ? q.writingLines : undefined
      const responseLayout = q.responseLayout
      const hasLayout = responseLayout && typeof responseLayout === 'object' && Object.keys(responseLayout).length > 0

      if ((writingLines === undefined || writingLines < 1) && !hasLayout) {
        issues.push(`questions.${q.id}.writingLines: Written responses require writing space (writingLines >= 1 or non-empty responseLayout)`)
      }
    }
  }

  const targetMinutes = typeof (context.profile as Record<string, unknown> | undefined)?.weekly_minutes === 'number'
    ? (context.profile as Record<string, number>).weekly_minutes
    : undefined

  const audit = auditCurriculumPackage(pkg, { targetMinutes })
  for (const finding of audit.findings) {
    if (finding.severity === 'critical') {
      issues.push(`AUDIT_CRITICAL:${finding.dimension}: ${finding.message}`)
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    curriculumPackage: issues.length === 0 ? pkg : undefined,
  }
}

export async function submitProductionPackage(
  client: WorkerClient,
  jobId: string,
  workerId: string,
  payload: unknown,
): Promise<{ submitted: boolean; status: string; jobId: string }> {
  const payloadText = typeof payload === 'string' ? payload : JSON.stringify(payload)
  const submitted = await client.rpc('worker_submit_local_curriculum_package', {
    p_job_id: jobId,
    p_generation_worker_id: workerId,
    p_payload_text: payloadText,
  })

  if (submitted.error) {
    // Attempt read-after-write recovery
    const status = await getSubmissionStatus(client, jobId, workerId)
    if (status.submissionFound) {
      return { submitted: true, status: 'SUBMITTED_RECOVERED', jobId }
    }
    throw new Error(`SUBMIT_FAILED: ${submitted.error.message}`)
  }

  return { submitted: true, status: 'SUBMITTED_AWAITING_FINISHER', jobId }
}

export async function getSubmissionStatus(
  client: WorkerClient,
  jobId: string,
  workerId: string,
): Promise<{ submissionFound: boolean; status?: string; [key: string]: unknown }> {
  const result = unwrap(
    await client.rpc('worker_local_curriculum_submission_status', { job_id: jobId, worker_id: workerId }),
    'read submission status',
  ) as Record<string, unknown>
  return {
    submissionFound: result.submissionFound === true,
    status: typeof result.status === 'string' ? result.status : undefined,
    ...result,
  }
}

export async function releaseUnsubmittedClaim(
  client: WorkerClient,
  jobId: string,
  workerId: string,
  code: string,
  message?: string,
): Promise<void> {
  const status = await getSubmissionStatus(client, jobId, workerId)
  if (status.submissionFound) {
    throw new Error(`CANNOT_RELEASE_SUBMITTED_CLAIM: Submission already exists for job ${jobId}`)
  }

  unwrap(
    await client.rpc('worker_release_local_unsubmitted_claim', {
      job_id: jobId,
      worker_id: workerId,
      error_code: code,
      error_message: message ?? 'Local authoring ended before an immutable submission was confirmed.',
    }),
    'release unsubmitted claim',
  )
}

export async function getSchedulerMode(client: WorkerClient): Promise<{ mode: 'local' | 'online' }> {
  const res = await client.rpc('worker_get_scheduler_mode', {})
  if (!res.error && res.data) {
    const mode = String(res.data).toLowerCase()
    if (mode === 'online') return { mode: 'online' }
  }
  return { mode: 'local' }
}

export async function setSchedulerMode(client: WorkerClient, mode: 'local' | 'online'): Promise<{ mode: 'local' | 'online' }> {
  if (mode !== 'local' && mode !== 'online') {
    throw new Error("Mode must be 'local' or 'online'")
  }
  unwrap(await client.rpc('worker_set_scheduler_mode', { mode }), 'set scheduler mode')
  return { mode }
}

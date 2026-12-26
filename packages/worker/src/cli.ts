import { readFile, writeFile } from 'node:fs/promises'
import { createWorkerClient, loadRootEnv } from './client.js'
import { runApiAuthoringBatch } from './api-authoring.js'
import { describeLlmApiConfig, resolveLlmApiConfig, type ApiAuthoringScope } from './llm/index.js'
import { processMaterialPdfs, purgeMaterialPdfGarbage } from './material-pdf.js'
import { claimJobs, completeCurriculumJob, completeJob, failClaimedJob, loadGenerationContext } from './pipeline.js'
import { buildCurriculumPromptBundle } from './prompt-v2.js'
import { drainCurriculumSubmissions, processCurriculumSubmissions } from './submission-processor.js'
import { dispatchMaterialEmails } from './material-email.js'
import { dispatchLearningNudges } from './learning-nudges.js'
import { evaluateNotificationWindow, evaluatePostPublishDispatch } from './notification-window.js'
import { dispatchBillingNotices } from './billing-notices.js'
import { createSmtpEmailProvider } from './transactional-email.js'
import { runLocalCodexAuthoringBatch } from './local-codex-authoring.js'
import {
  checkActiveLeaseState,
  claimProductionBatch,
  getSchedulerMode,
  getSubmissionStatus,
  releaseUnsubmittedClaim,
  setSchedulerMode,
  submitProductionPackage,
  validatePreSubmitPackage,
} from './authoring-helpers.js'
import {
  buildGoldenGapPlan,
  DEFAULT_GOLDEN_LIBRARY_DIR,
  loadLocalGoldenPackets,
  publishGoldenPacket,
  validateGoldenPacketEnvelope,
  type GoldenRemoteCoverageReport,
} from './golden-week1-library.js'
import {
  filterAndRankCapPrecedents,
  expandCapPrecedents,
  retrieveTargetedStudentHistory,
} from '@paper-english/generator'

function option(name: string, required = true): string | undefined {
  const index = process.argv.indexOf(`--${name}`)
  const value = index >= 0 ? process.argv[index + 1] : undefined
  if (required && !value) throw new Error(`--${name} is required`)
  return value
}

async function main(): Promise<void> {
  const command = process.argv[2]
  if (command === 'author-api' && process.argv.includes('--dry-run-config')) {
    loadRootEnv()
    const preset = option('preset', false)
    const scope = option('scope', false) as ApiAuthoringScope | undefined
    const config = resolveLlmApiConfig(process.env, { preset, scope })
    process.stdout.write(`${JSON.stringify(describeLlmApiConfig(config), null, 2)}\n`)
    return
  }

  if (command === 'check-notification-window') {
    const summaryFile = option('summary-file', false)
    if (summaryFile) {
      let summary: unknown = null
      try {
        summary = JSON.parse(await readFile(summaryFile, 'utf8')) as unknown
      } catch {
        summary = null
      }
      process.stdout.write(`${JSON.stringify(evaluatePostPublishDispatch(summary))}\n`)
      return
    }
    process.stdout.write(`${JSON.stringify(evaluateNotificationWindow())}\n`)
    return
  }

  if (command === 'dispatch-material-emails') {
    const workerId = option('worker') ?? ''
    const limit = Number(option('limit', false) ?? '10')
    const ignoreQuietHours = process.argv.includes('--ignore-quiet-hours')
    if (!ignoreQuietHours) {
      const windowEval = evaluateNotificationWindow()
      if (!windowEval.withinWindow) {
        process.stdout.write(`${JSON.stringify({
          claimed: 0,
          sent: 0,
          failed: 0,
          skippedQuietHours: true,
          nextWindowAt: windowEval.nextWindowAt,
          taipeiTime: windowEval.taipeiTime,
        }, null, 2)}\n`)
        return
      }
    }

    const client = createWorkerClient()
    const smtpPort = Number(process.env.SMTP_PORT?.trim() || '465')
    const settings = {
      materialLinkSecret: process.env.MATERIAL_LINK_SECRET ?? '',
      siteUrl: process.env.SITE_URL?.trim() || 'https://paperbond.jjmowlab.com',
      emailFrom: process.env.EMAIL_FROM?.trim() || '紙屬英文 <noreply@paperenglish.com>',
      lineAccessToken: (process.env.LINE_MSG_CHANNEL_ACCESS_TOKEN ?? process.env.CHANNEL_ACCESS_TOKEN_MSG ?? process.env.CHANNEL_ACCESS_TOKEN)?.trim() || undefined,
    }
    const smtp = createSmtpEmailProvider({
      host: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
      port: smtpPort,
      secure: (process.env.SMTP_SECURE?.trim() || String(smtpPort === 465)).toLowerCase() === 'true',
      user: process.env.SMTP_USER?.trim() || '',
      password: process.env.SMTP_PASS ?? '',
    })
    const material = await dispatchMaterialEmails(client, workerId, settings, smtp, limit, { ignoreQuietHours })
    const billing = await dispatchBillingNotices(client, smtp, settings.emailFrom, settings.lineAccessToken, limit)
    const result = { ...material, billing, failed: material.failed + billing.failed }
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    if (result.failed > 0) process.exitCode = 1
    return
  }

  if (command === 'dispatch-learning-nudges') {
    const limit = Number(option('limit', false) ?? '25')
    const ignoreQuietHours = process.argv.includes('--ignore-quiet-hours')
    const client = createWorkerClient()
    const result = await dispatchLearningNudges(client, {
      siteUrl: process.env.SITE_URL?.trim() || 'https://paperbond.jjmowlab.com',
      lineAccessToken: (process.env.LINE_MSG_CHANNEL_ACCESS_TOKEN ?? process.env.CHANNEL_ACCESS_TOKEN_MSG ?? process.env.CHANNEL_ACCESS_TOKEN)?.trim() || undefined,
    }, limit, { ignoreQuietHours })
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    if (result.failed > 0) process.exitCode = 1
    return
  }

  const client = createWorkerClient()

  if (command === 'purge-material-pdf-cache') {
    const result = await purgeMaterialPdfGarbage(client)
    process.stdout.write(`${JSON.stringify(result)}\n`)
    return
  }

  if (command === 'purge-learning-events') {
    const { data, error } = await client.rpc('purge_expired_material_learning_events', {})
    if (error) throw new Error('Learning event retention cleanup failed')
    if (Number(data) > 0) process.stdout.write(`${JSON.stringify({ expiredLearningEventsRemoved: data })}\n`)
    return
  }

  if (command === 'process-material-pdfs') {
    const result = await processMaterialPdfs(client, Number(option('limit', false) ?? 5))
    process.stdout.write(`${JSON.stringify(result)}\n`)
    if (result.failed > 0) process.exitCode = 1
    return
  }

  if (command === 'production-authoring') {
    const action = process.argv[3]
    if (!action) {
      throw new Error('Action required: status, claim, validate, submit, submission-status, release, mode')
    }

    if (action === 'status') {
      const workerId = option('worker', false)
      const result = await checkActiveLeaseState(client, workerId)
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
      return
    }

    if (action === 'claim') {
      const workerId = option('worker')!
      const result = await claimProductionBatch(client, workerId)
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
      return
    }

    if (action === 'validate') {
      const pkgPath = option('package')!
      const ctxPath = option('context')!
      const rawPackage = JSON.parse(await readFile(pkgPath, 'utf8')) as unknown
      const rawContext = JSON.parse(await readFile(ctxPath, 'utf8')) as Record<string, unknown>
      const result = validatePreSubmitPackage(rawPackage, rawContext)
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
      if (!result.valid) process.exitCode = 1
      return
    }

    if (action === 'submit') {
      const workerId = option('worker')!
      const jobId = option('job')!
      const pkgPath = option('package')!
      const rawPackage = JSON.parse(await readFile(pkgPath, 'utf8')) as unknown
      const result = await submitProductionPackage(client, jobId, workerId, rawPackage)
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
      if (!result.submitted) process.exitCode = 1
      return
    }

    if (action === 'submission-status') {
      const workerId = option('worker')!
      const jobId = option('job')!
      const result = await getSubmissionStatus(client, jobId, workerId)
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
      return
    }

    if (action === 'release') {
      const workerId = option('worker')!
      const jobId = option('job')!
      const code = option('code')!
      const message = option('message')!
      const result = await releaseUnsubmittedClaim(client, jobId, workerId, code, message)
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
      return
    }

    if (action === 'mode') {
      const modeArg = process.argv[4] ?? option('set', false)
      if (modeArg) {
        if (modeArg !== 'local' && modeArg !== 'online') {
          throw new Error('Mode must be "local" or "online"')
        }
        const updated = await setSchedulerMode(client, modeArg)
        process.stdout.write(`${JSON.stringify({ mode: updated }, null, 2)}\n`)
        return
      }
      const current = await getSchedulerMode(client)
      process.stdout.write(`${JSON.stringify({ mode: current }, null, 2)}\n`)
      return
    }

    if (action === 'retrieve-cap') {
      const intentPath = option('intent')!
      const limitStr = option('limit', false)
      const shouldExpand = process.argv.includes('--expand')
      const rawIntent = JSON.parse(await readFile(intentPath, 'utf8')) as unknown
      const result = filterAndRankCapPrecedents(rawIntent as any, { limit: limitStr ? Number(limitStr) : 5 })
      if (shouldExpand && result.candidates.length > 0) {
        const expanded = await expandCapPrecedents(result.candidates.map((c) => c.ref))
        process.stdout.write(`${JSON.stringify({ ...result, expandedCards: expanded }, null, 2)}\n`)
      } else {
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
      }
      return
    }

    if (action === 'retrieve-history') {
      const ctxPath = option('context')!
      const targetIdsArg = option('targets', false)
      const targetTypeArg = option('type', false) as any
      const limitStr = option('limit', false)
      const rawContext = JSON.parse(await readFile(ctxPath, 'utf8')) as any
      const targetIds = targetIdsArg ? targetIdsArg.split(',').map((s) => s.trim()) : undefined
      const result = retrieveTargetedStudentHistory(rawContext, {
        targetIds,
        targetType: targetTypeArg,
        limit: limitStr ? Number(limitStr) : 3,
      })
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
      return
    }

    throw new Error(`Unknown production-authoring action: ${action}`)
  }

  if (command === 'author-api') {
    const preset = option('preset', false)
    const scope = option('scope', false) as ApiAuthoringScope | undefined
    const workerId = option('worker', false)
    const childId = option('child-id', false)
    const jobId = option('job-id', false)
    const maxJobsRaw = option('max-jobs', false)
    const maxCostRaw = option('max-cost-usd', false)
    const maxRepairRoundsRaw = option('max-repair-rounds', false)
    const quiet = process.argv.includes('--quiet')
    const result = await runApiAuthoringBatch(client, {
      preset,
      scope,
      workerId,
      childId,
      jobId,
      maxJobs: maxJobsRaw !== undefined ? Number(maxJobsRaw) : undefined,
      maxCostUsd: maxCostRaw !== undefined ? Number(maxCostRaw) : undefined,
      maxRepairRounds: maxRepairRoundsRaw !== undefined ? Number(maxRepairRoundsRaw) : undefined,
      publishWeek1: process.argv.includes('--publish'),
      keepArtifacts: process.argv.includes('--keep-artifacts'),
      onProgress: quiet ? undefined : (msg) => { process.stderr.write(`[author-api] ${msg}\n`) },
    })
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    if (result.failed > 0 || result.publishResults?.some((item) => item.status !== 'completed')) {
      process.exitCode = 1
    }
    return
  }

  if (command === 'author-local-codex') {
    const workerId = option('worker', false)
    const result = await runLocalCodexAuthoringBatch(client, undefined, undefined, { workerId })
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    if (result.failed > 0) process.exitCode = 1
    return
  }

  if (command === 'dispatch-learning-nudges') {
    const limit = Number(option('limit', false) ?? '25')
    const ignoreQuietHours = process.argv.includes('--ignore-quiet-hours')
    const client = createWorkerClient()
    const result = await dispatchLearningNudges(client, {
      siteUrl: process.env.SITE_URL?.trim() || 'https://paperbond.jjmowlab.com',
      lineAccessToken: (process.env.LINE_MSG_CHANNEL_ACCESS_TOKEN ?? process.env.CHANNEL_ACCESS_TOKEN_MSG ?? process.env.CHANNEL_ACCESS_TOKEN)?.trim() || undefined,
    }, limit, { ignoreQuietHours })
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    if (result.failed > 0) process.exitCode = 1
    return
  }

  if (command === 'process-submissions') {
    const processorId = option('processor') ?? ''
    const claimLimit = Number(option('limit', false) ?? '5')
    const summaryFile = option('summary-file', false)
    if (!Number.isInteger(claimLimit) || claimLimit < 1 || claimLimit > 25) {
      throw new Error('--limit must be an integer between 1 and 25')
    }
    if (process.argv.includes('--drain')) {
      const summary = await drainCurriculumSubmissions(client, processorId, claimLimit)
      const serialized = `${JSON.stringify(summary, null, 2)}\n`
      if (summaryFile) await writeFile(summaryFile, serialized, 'utf8')
      process.stdout.write(serialized)
      if (summary.results.some((result) => result.status !== 'completed')) process.exitCode = 1
      return
    }

    const results = await processCurriculumSubmissions(client, processorId, claimLimit)
    const serialized = `${JSON.stringify({ claimed: results.length, results }, null, 2)}\n`
    if (summaryFile) await writeFile(summaryFile, serialized, 'utf8')
    process.stdout.write(serialized)
    if (results.some((result) => result.status !== 'completed')) process.exitCode = 1
    return
  }

  if (command === 'golden-gaps') {
    loadRootEnv()
    const dir = option('dir', false) ?? DEFAULT_GOLDEN_LIBRARY_DIR
    const localPackets = await loadLocalGoldenPackets(dir)
    let remoteCoverage: GoldenRemoteCoverageReport | null = null
    if (process.argv.includes('--remote')) {
      const client = createWorkerClient()
      const res = await client.rpc('worker_golden_week1_coverage_report', {})
      if (res.error) throw new Error(`worker_golden_week1_coverage_report: ${res.error.message}`)
      remoteCoverage = res.data as GoldenRemoteCoverageReport
    }
    const plan = buildGoldenGapPlan(localPackets, remoteCoverage, dir)
    process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`)
    return
  }

  if (command === 'golden-validate') {
    const dir = option('dir', false) ?? DEFAULT_GOLDEN_LIBRARY_DIR
    const targetSlug = option('slug', false)
    const skipPdf = process.argv.includes('--skip-pdf')
    const packets = await loadLocalGoldenPackets(dir)
    const selected = targetSlug ? packets.filter((p) => p.slug === targetSlug) : packets
    if (targetSlug && selected.length === 0) {
      throw new Error(`Golden packet not found for slug: ${targetSlug}`)
    }
    const results = []
    let failed = 0
    for (const packet of selected) {
      const res = await validateGoldenPacketEnvelope(packet, { skipPdf })
      if (!res.valid) failed += 1
      results.push({
        slug: res.slug,
        valid: res.valid,
        errors: res.errors,
        contentSha256: res.contentSha256,
      })
    }
    process.stdout.write(`${JSON.stringify({ total: results.length, failed, results }, null, 2)}\n`)
    if (failed > 0) process.exitCode = 1
    return
  }

  if (command === 'golden-publish') {
    loadRootEnv()
    const dir = option('dir', false) ?? DEFAULT_GOLDEN_LIBRARY_DIR
    const targetSlug = option('slug', false)
    const dryRun = process.argv.includes('--dry-run')
    const packets = await loadLocalGoldenPackets(dir)
    const selected = targetSlug ? packets.filter((p) => p.slug === targetSlug) : packets
    if (targetSlug && selected.length === 0) {
      throw new Error(`Golden packet not found for slug: ${targetSlug}`)
    }
    const client = createWorkerClient()
    const published = []
    for (const packet of selected) {
      published.push(await publishGoldenPacket(client, packet, { dryRun }))
    }
    process.stdout.write(`${JSON.stringify({ total: published.length, dryRun, published }, null, 2)}\n`)
    return
  }

  const workerId = option('worker') ?? ''

  if (command === 'claim') {
    const jobs = await claimJobs(client, workerId)
    const contexts = await Promise.all(jobs.map((job) => loadGenerationContext(client, job.id, workerId)))
    process.stdout.write(`${JSON.stringify(contexts, null, 2)}\n`)
    return
  }

  if (command === 'context') {
    const context = await loadGenerationContext(client, option('job') ?? '', workerId)
    process.stdout.write(`${JSON.stringify(context, null, 2)}\n`)
    return
  }

  if (command === 'prompt-v2') {
    const context = await loadGenerationContext(client, option('job') ?? '', workerId)
    process.stdout.write(`${await buildCurriculumPromptBundle(context)}\n`)
    return
  }

  if (command === 'fail') {
    const jobId = option('job') ?? ''
    const errorCode = option('code') ?? ''
    const errorMessage = option('message') ?? ''
    await failClaimedJob(client, workerId, jobId, errorCode, errorMessage)
    process.stdout.write(`${JSON.stringify({ jobId, status: 'failed', errorCode })}\n`)
    return
  }

  if (command === 'complete') {
    const jobId = option('job') ?? ''
    const context = await loadGenerationContext(client, jobId, workerId)
    const lesson = JSON.parse(await readFile(option('lesson') ?? '', 'utf8')) as unknown
    const materialId = await completeJob({
      client,
      workerId,
      context,
      lesson,
      promptVersion: option('prompt-version') ?? '',
      generatorVersion: option('generator-version') ?? '',
      modelName: option('model') ?? '',
    })
    process.stdout.write(`${JSON.stringify({ jobId, materialId })}\n`)
    return
  }

  if (command === 'complete-v2') {
    const jobId = option('job') ?? ''
    const context = await loadGenerationContext(client, jobId, workerId)
    const curriculumPackage = JSON.parse(await readFile(option('package') ?? '', 'utf8')) as unknown
    const materialId = await completeCurriculumJob({ client, workerId, context, curriculumPackage })
    process.stdout.write(`${JSON.stringify({ jobId, materialId, schema: '2.3.0' })}\n`)
    return
  }

  throw new Error('Usage: worker <author-api|author-local-codex|claim|context|prompt-v2|fail|complete|complete-v2|process-submissions|dispatch-material-emails|check-notification-window|golden-gaps|golden-validate|golden-publish> [options]')
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown worker error'
  process.stderr.write(`${message}\n`)
  process.exitCode = 1
})

import { reservation, openAiReviewer, prepare, settings, evaluate, version } from './review.js'

export function liveSettings(env: NodeJS.ProcessEnv) {
  if (env.REVIEWER_ENABLED !== 'true' || env.REVIEWER_LIVE_APPROVED !== 'true') return null
  const config = settings(env)
  if (!config) throw new Error('MISSING_REVIEWER_KEY')
  const daily = Number(env.REVIEWER_DAILY_MICRO_USD)
  const inputRate = Number(env.REVIEWER_INPUT_USD_PER_MILLION)
  const outputRate = Number(env.REVIEWER_OUTPUT_USD_PER_MILLION)
  if (!Number.isSafeInteger(daily) || daily <= 0 || daily > 1_000_000_000 ||
    ![inputRate, outputRate].every(n => Number.isFinite(n) && n > 0 && n <= 1000)) throw new Error('INVALID_REVIEW_BUDGET')
  return { ...config, daily, inputRate, outputRate }
}

type Rpc = (name: string, args: Record<string, unknown>) => Promise<unknown>
type Config = NonNullable<ReturnType<typeof liveSettings>>

export async function runOne(rpc: Rpc, config: Config, fetchImpl = fetch) {
  const job = await rpc('claim_submission_review', {}) as {
    materialId: string, lease: string, evidence: unknown
  } | null
  if (!job) return 'idle'
  const telemetry: Record<string, unknown> = { version, model: config.model, provider: config.provider }
  let report = null
  let retry = false
  try {
    const prepared = prepare(job.evidence)
    if (prepared.materialId !== job.materialId) throw new Error('SOURCE_MISMATCH')
    const result = await evaluate(prepared, async input => {
      const reserved = await rpc('reserve_submission_review', {
        p_material_id: job.materialId, p_lease: job.lease,
        p_daily: config.daily, p_reserve: reservation(input, config),
      })
      if (reserved !== true) throw new Error('REVIEW_BUDGET')
      return openAiReviewer(config, async (url, init) => {
        const response = await fetchImpl(url, init)
        const requestId = response.headers.get('x-request-id')
        if (requestId && /^[a-zA-Z0-9_-]{1,128}$/.test(requestId)) telemetry.requestId = requestId
        return response
      })(input)
    })
    Object.assign(telemetry, result.usage)
    report = result.report
  } catch (error) {
    const status = error instanceof Error && /^OPENAI_HTTP_(\d{3}):/.exec(error.message)
    telemetry.error = status ? status[1] : error instanceof Error && error.message === 'REVIEW_BUDGET' ? 'budget' : 'REVIEW_FAILED'
    retry = !!status && ['429', '503'].includes(status[1])
  }
  const saved = await rpc('finish_submission_review', {
    p_material_id: job.materialId, p_lease: job.lease, p_report: report, p_telemetry: telemetry, p_retry: retry,
  })
  if (saved !== true) throw new Error('LEASE_LOST')
  return report ? 'completed' : 'failed'
}

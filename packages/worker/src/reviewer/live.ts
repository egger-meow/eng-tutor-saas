import { openAiReviewer, prepare, settings, validate, version } from './review.js'

export function liveSettings(env: NodeJS.ProcessEnv) {
  if (env.REVIEWER_ENABLED !== 'true' || env.REVIEWER_LIVE_APPROVED !== 'true') return null
  const config = settings(env)
  if (!config) throw new Error('MISSING_REVIEWER_KEY')
  return config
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
    const { current, details } = prepared.input
    if (!current.correct && !current.incorrect && !current.ungraded) {
      report = {
        childZh: '這次沒有線上作答紀錄。可以先挑一題，圈出看得懂的字。',
        parentZh: '這次沒有線上作答紀錄，可以一起看看紙本或討論想先試哪一題。',
        quality: 'limited_evidence',
        reviewerGuidance: { materialId: job.materialId, advisoryOnly: true, observations: [] },
      }
      telemetry.skipped = 'no_online_answers'
    } else {
      // Keep arbitrary learner prose on our side. Derive repetition locally.
      const seen = new Set<string>()
      let repeats = 0
      for (const item of details) {
        if (item.status === 'open_review' && item.response) {
          const value = item.response.trim().toLowerCase()
          if (value.length >= 5 && seen.has(value)) repeats++
          seen.add(value)
        }
        if (item.status !== 'incorrect' || !item.response ||
          (!/^[A-F]$/i.test(item.response) && !item.options?.includes(item.response))) item.response = null
      }
      const input = { ...prepared.input, repeatedOpenResponses: repeats }
      const { raw, ...usage } = await openAiReviewer(config, fetchImpl, 0)(input)
      Object.assign(telemetry, usage)
      const result = validate(raw, prepared)
      if (result.quality === 'repetitive' && !repeats || result.quality === 'off_topic') {
        result.quality = 'limited_evidence'
      }
      const observations = result.reviewerGuidance.observations.map(
        ({ focusZh, suggestionZh, ...rest }) => ({ ...rest, focusNote: focusZh, suggestionNote: suggestionZh }))
      report = { ...result, reviewerGuidance: { ...result.reviewerGuidance, observations } }
    }
  } catch (error) {
    const status = error instanceof Error && /^OPENAI_HTTP_(\d{3}):/.exec(error.message)
    telemetry.error = status ? status[1] : 'REVIEW_FAILED'
    retry = !!status && ['429', '503'].includes(status[1])
  }
  const saved = await rpc('finish_submission_review', {
    p_material_id: job.materialId, p_lease: job.lease, p_report: report, p_telemetry: telemetry, p_retry: retry,
  })
  if (saved !== true) throw new Error('LEASE_LOST')
  return report ? 'completed' : 'failed'
}

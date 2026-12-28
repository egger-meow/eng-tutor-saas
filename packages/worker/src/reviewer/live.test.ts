import { expect, it, vi } from 'vitest'
import { buildPacketPlanningPrompt } from '../packet-planning.js'
import { liveSettings, runOne } from './live.js'
import { synthetic, sampleOutput } from './sample.js'
import { validatePublicResearchBrief } from '../authoring-pipeline.js'
import { prepare, validate, evaluate } from './review.js'

const config = { daily: 1000000, inputRate: 1, outputRate: 5, key: 'fake', provider: 'openai', model: 'gpt-6.1-terra' }
const job = { materialId: 'demo-week-2', lease: 'lease', evidence: synthetic }

it('requires explicit approval independent of the synthetic CLI', () => {
  const env = { REVIEWER_DAILY_MICRO_USD: '1000000', REVIEWER_INPUT_USD_PER_MILLION: '1', REVIEWER_OUTPUT_USD_PER_MILLION: '5', REVIEWER_ENABLED: 'true', REVIEWER_API_KEY: 'fake' }
  expect(liveSettings(env)).toBeNull()
  expect(liveSettings({ ...env, REVIEWER_LIVE_APPROVED: 'true' })).toEqual(config)
})

it('keeps free text local, binds claims and limits downstream memory to advice', async () => {
  const rpc = vi.fn().mockResolvedValueOnce(job).mockResolvedValue(true)
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
    output_text: JSON.stringify(sampleOutput), usage: { input_tokens: 500, output_tokens: 100 },
  }, { headers: { 'x-request-id': 'req_test123' } }))
  expect(await runOne(rpc, config, fetcher)).toBe('completed')
  expect(rpc.mock.calls.at(-1)![1].p_telemetry.requestId).toBe('req_test123')
  expect(JSON.stringify(rpc.mock.calls.at(-1)![1].p_report)).not.toContain('req_test123')
  const req = await new Request(...fetcher.mock.calls[0]).json()
  expect(JSON.parse(req.input)).toEqual(prepare(synthetic).input)
  expect(rpc.mock.calls[1]).toEqual(['reserve_submission_review', expect.objectContaining({
    p_daily: config.daily, p_reserve: expect.any(Number),
  })])
  expect(JSON.stringify(req)).not.toMatch(/I want to tell|demo-week|past-a|lease/)
  expect(JSON.stringify(req)).toContain('previousNewestFirst')
  const finish = rpc.mock.calls.at(-1)![1]
  expect(finish).toMatchObject({ p_material_id: job.materialId, p_lease: job.lease, p_retry: false,
    p_telemetry: { promptTokens: 500, outputTokens: 100, estimatedUsd: 0.001 } })
  const { reviewerGuidance } = finish.p_report
  expect(reviewerGuidance.observations.flatMap((o: { questionIds: string[] }) => o.questionIds)).toEqual(['past-a', 'past-b'])
  const prompt = buildPacketPlanningPrompt({ learningMemory: { reviewerGuidance } }, '')
  expect(prompt).toContain('suggestionNote')
  expect(prompt).not.toContain(finish.p_report.parentZh)
})

it('rejects accusations even when the quoted evidence is valid', async () => {
  const raw = structuredClone(sampleOutput)
  raw.observations[0].parentZh = '孩子亂寫'
  const result = await evaluate(prepare(synthetic), async () => ({ raw, promptTokens: 20, outputTokens: 10, totalTokens: 30, latencyMs: 50, estimatedUsd: null }))
  expect(result.usage).toMatchObject({ skipped: 'invalid_advice' })
  expect(result.report.source).toBe('local')
  expect(result.report.analyses).toEqual([])
})

it('does not analyze ungraded responses', async () => {
  const evidence = structuredClone(synthetic)
  evidence.recentSubmissions[0].counts = { incorrect: 0, correct: 0, unanswered: 7, ungraded: 1 }
  evidence.items = evidence.items.slice(-1)
  for (const raw of [
    { childZh: '你都答錯了，第一題選 B。', parentZh: '孩子亂寫，八題全錯。', observations: [] },
    { observations: [{ strategy: 'time', evidence: ['Q1'] }] },
    { observations: [{ strategy: 'explain', evidence: ['Q1'], suggestionNote: '孩子亂寫' }] },
  ]) {
    const rpc = vi.fn().mockResolvedValueOnce({ ...job, evidence }).mockResolvedValue(true)
    await runOne(rpc, config, async () => Response.json({ output_text: JSON.stringify(raw) }))
    const saved = rpc.mock.calls.at(-1)![1]
    expect(saved.p_report.childZh).toContain('未評分 1 題')
    expect(saved.p_report.parentZh).toContain('未評分 1 題')
    expect(saved.p_report.source).toEqual('local')
    expect(saved.p_report.reviewerGuidance.observations).toEqual([])
    expect(JSON.stringify(saved)).not.toMatch(/亂寫|答錯|選 B|全錯/)
  }
})

it('keeps low confidence guidance private without blocking flowers', () => {
  const result = validate(sampleOutput, prepare(synthetic))
  const context = { learningMemory: { reviewerGuidance: result.reviewerGuidance } }
  const check = (query: string) => validatePublicResearchBrief({ queries: [query], topicSummary: 'botany' }, context)
  expect(check('how flowers bloom')).toContain('flowers')
  for (const term of ['past-a', 'demo-week-2', '昨天的動作', result.reviewerGuidance.observations[0].suggestionNote]) {
    expect(() => check(term)).toThrow('PUBLIC_RESEARCH_BRIEF_PRIVATE_DATA')
  }
})

it('refuses payments without prices, budget or a successful reservation', async () => {
  expect(() => liveSettings({ REVIEWER_ENABLED: 'true', REVIEWER_LIVE_APPROVED: 'true',
    REVIEWER_API_KEY: 'fake' })).toThrow('INVALID_REVIEW_BUDGET')
  const rpc = vi.fn().mockResolvedValueOnce(job).mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  const fetcher = vi.fn()
  expect(await runOne(rpc, config, fetcher)).toBe('failed')
  expect(fetcher).not.toHaveBeenCalled()
  expect(rpc.mock.calls.at(-1)![1]).toMatchObject({ p_retry: false, p_telemetry: { error: 'budget' } })
})

it('keeps retrieval advice local when no useful question evidence exists', async () => {
  const generate = vi.fn()
  const result = await evaluate(prepare({ ...synthetic, items: [], recentSubmissions: [{
    materialId: job.materialId, counts: { correct: 2, incorrect: 0, unanswered: 6, ungraded: 0 },
  }] }), generate)
  expect(generate).not.toHaveBeenCalled()
  expect(result.report.childZh).toContain('答對 2 題')
  expect(result.report.source).toBe('local')
})

it.each([429, 503, 401, 400])('does not retry inside a paid job or persist error bodies (%i)', async status => {
  const rpc = vi.fn().mockResolvedValueOnce(job).mockResolvedValue(true)
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('private body', { status }))
  expect(await runOne(rpc, config, fetcher)).toBe('failed')
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(rpc.mock.calls.at(-1)![1]).toMatchObject({ p_retry: status === 429 || status === 503, p_report: null })
  expect(JSON.stringify(rpc.mock.calls)).not.toContain('private body')
})

it('skips billing when all answers are blank and rejects a lost lease', async () => {
  const evidence = structuredClone(synthetic)
  evidence.recentSubmissions[0].counts = { incorrect: 0, correct: 0, unanswered: 8, ungraded: 0 }
  evidence.items = []
  const rpc = vi.fn().mockResolvedValueOnce({ ...job, evidence }).mockResolvedValueOnce(false)
  const fetcher = vi.fn()
  await expect(runOne(rpc, config, fetcher)).rejects.toThrow('LEASE_LOST')
  expect(fetcher).not.toHaveBeenCalled()
  expect(rpc.mock.calls.at(-1)![1].p_report.reviewerGuidance.observations).toEqual([])
})

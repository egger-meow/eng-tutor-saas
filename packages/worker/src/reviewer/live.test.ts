import { expect, it, vi } from 'vitest'
import { buildPacketPlanningPrompt } from '../packet-planning.js'
import { liveSettings, runOne } from './live.js'
import { synthetic, sampleOutput } from './sample.js'

const config = { key: 'fake', provider: 'openai', model: 'gpt-6.1-terra' }
const job = { materialId: 'demo-week-2', lease: 'lease', evidence: synthetic }

it('requires explicit approval independent of the synthetic CLI', () => {
  const env = { REVIEWER_ENABLED: 'true', REVIEWER_API_KEY: 'fake' }
  expect(liveSettings(env)).toBeNull()
  expect(liveSettings({ ...env, REVIEWER_LIVE_APPROVED: 'true' })).toEqual(config)
})

it('keeps free text local, binds claims and limits downstream memory to advice', async () => {
  const rpc = vi.fn().mockResolvedValueOnce(job).mockResolvedValueOnce(true)
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
    output_text: JSON.stringify(sampleOutput), usage: { input_tokens: 500, output_tokens: 100 },
  }))
  expect(await runOne(rpc, config, fetcher)).toBe('completed')
  const req = await new Request(...fetcher.mock.calls[0]).json()
  expect(JSON.stringify(req)).not.toMatch(/I want to tell|demo-week|past-a|lease/)
  expect(JSON.stringify(req)).toContain('previousNewestFirst')
  const finish = rpc.mock.calls[1][1]
  expect(finish).toMatchObject({ p_material_id: job.materialId, p_lease: job.lease, p_retry: false,
    p_telemetry: { promptTokens: 500, outputTokens: 100, estimatedUsd: 0.001 } })
  const { reviewerGuidance } = finish.p_report
  expect(reviewerGuidance.observations[0].questionIds).toEqual(['past-a', 'past-b'])
  const prompt = buildPacketPlanningPrompt({ learningMemory: { reviewerGuidance } }, '')
  expect(prompt).toContain('suggestionNote')
  expect(prompt).not.toContain(sampleOutput.parentZh)
})

it.each([429, 503, 401, 400])('does not retry inside a paid job or persist error bodies (%i)', async status => {
  const rpc = vi.fn().mockResolvedValueOnce(job).mockResolvedValueOnce(true)
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('private body', { status }))
  expect(await runOne(rpc, config, fetcher)).toBe('failed')
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(rpc.mock.calls[1][1]).toMatchObject({ p_retry: status === 429 || status === 503, p_report: null })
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
  expect(rpc.mock.calls[1][1].p_report.reviewerGuidance.observations).toEqual([])
})

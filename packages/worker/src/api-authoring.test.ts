import { describe, expect, it, vi } from 'vitest'
import {
  CURRENT_ENGINE_VERSION,
  CURRENT_PROMPT_VERSION,
} from '@paper-english/generator'
import { PINNED_WEEK1_FAST_WORKER_ID, runApiAuthoringBatch } from './api-authoring.js'
import { makeValidV24Package } from './authoring-helpers.test.js'
import { defaultRepoRoot } from './authoring-pipeline.js'
import type { WorkerClient } from './pipeline.js'

describe('Direct LLM API Authoring (Hybrid Week 1 & Shared Pipeline)', () => {
  it('fails fast with MISSING_GEMINI_API_KEY before claiming any database job', async () => {
    const rpc = vi.fn()
    const client: WorkerClient = {
      rpc,
      storage: { from: () => { throw new Error('unused') } },
    }

    await expect(runApiAuthoringBatch(client, {
      repoRoot: defaultRepoRoot(),
      env: {},
      getGitSha: async () => '0123456789abcdef0123456789abcdef01234567',
    })).rejects.toThrow('MISSING_GEMINI_API_KEY')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('claims Week 1 via worker_start_week1_fast_batch, runs shared 5-stage pipeline with Gemini Helium, repairs Critic rejection, submits, and optionally publishes', async () => {
    // Each runner deletes its job directory. Never share it with the parallel local runner.
    const jobId = 'ab000001-89ab-4def-8123-456789abcdef'
    const childId = 'fedcba98-7654-3210-fedc-ba9876543210'
    const fingerprint = 'abcdef0123456789abcdef0123456789'

    const claimedContext = {
      job: { id: jobId, childId },
      profile: {
        id: childId,
        name: 'PAX Learner',
        grade: 'A2_basic',
        grade_level: 'A2_basic',
        interests: ['Steph Curry'],
        weekly_minutes: 45,
      },
      preferences: { topics: ['Steph Curry shooting mechanics'] },
      targetIds: ['v_arc'],
      cutoffTimestamp: '2026-09-06T12:00:00.000Z',
      claimSnapshotId: jobId,
      inputFingerprint: fingerprint,
    }

    const rpcCalls: Array<{ name: string; params: Record<string, unknown> }> = []
    let submittedPkg: any = null

    const client: WorkerClient = {
      rpc: vi.fn(async (name: string, params: Record<string, unknown>) => {
        rpcCalls.push({ name, params })
        if (name === 'worker_start_week1_fast_batch') {
          expect(params.worker_id).toBe(PINNED_WEEK1_FAST_WORKER_ID)
          return { data: { claimed: [claimedContext], claimedCount: 1 }, error: null }
        }
        if (name === 'worker_fetch_targeted_student_history') {
          return {
            data: {
              jobId,
              childId,
              cutoffTimestamp: claimedContext.cutoffTimestamp,
              targetIds: ['v_arc'],
              evidence: [],
              evidenceCount: 0,
              manifestHash: 'sha256:test',
            },
            error: null,
          }
        }
        if (name === 'worker_submit_local_curriculum_package') {
          submittedPkg = JSON.parse(String(params.p_payload_text))
          return { data: { success: true }, error: null }
        }
        if (name === 'worker_record_authoring_usage') {
          return { data: 'usage-log-1', error: null }
        }
        throw new Error(`Unexpected RPC: ${name}`)
      }),
      storage: { from: () => ({ upload: vi.fn() } as any) },
    }

    let authorCalls = 0
    let criticCalls = 0
    let sawGeminiProfileInAuthor = false
    let sawGeminiModelDirective = false
    let sawCriticRejectionInRepair = false

    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body))
      const systemText = String(body.systemInstruction?.parts?.[0]?.text ?? '')
      const userText = String(body.contents?.[0]?.parts?.[0]?.text ?? '')
      const prompt = `${systemText}\n${userText}`

      let text = ''
      let groundingMetadata: Record<string, unknown> | undefined

      if (prompt.includes('bounded private topic capsule')) {
        expect(body.tools).toBeUndefined()
        text = JSON.stringify({
          queries: ['Steph Curry swish drill'],
          topicSummary: 'Why Steph Curry counts only swishes during pre-game warmup',
        })
      } else if (prompt.includes('privacy-screened public-interest research brief')) {
        expect(body.tools).toEqual([{ google_search: {} }])
        text = '# Grounding\nSteph Curry tracks swish-only makes during warmup.'
        groundingMetadata = {
          webSearchQueries: ['Steph Curry swish drill'],
          groundingChunks: [{ web: { uri: 'https://nba.com/example', title: 'NBA Warmup' } }],
        }
      } else if (prompt.includes('Private Packet Planner')) {
        expect(body.tools).toBeUndefined()
        text = JSON.stringify({
          selectedAngle: 'Why rim bounces score zero in Steph Curry warmup',
          evidenceRationale: 'Grounded in shooting mechanics',
          hookPitch: 'Only clean swishes count before tip-off.',
          wtfFact: 'A bounce off the rim scores zero in his warmup drill.',
          selectedLearningTargets: { vocabulary: ['v_arc'], grammar: [] },
          assessmentPlans: [
            {
              itemId: 'q1',
              targetSkill: 'detail_extraction',
              primarySkill: 'detail_extraction',
              targetLanguageDifficulty: 'A2_basic',
              targetCognitiveDepth: 'D2_single_step_inference',
              learningFunction: 'locate detail',
              reasoningOperation: 'locate',
              responseFormat: 'lines',
              formatRationale: 'lines',
              scaffoldLevel: 'on-level',
            },
          ],
        })
      } else if (prompt.includes('independent senior curriculum Critic')) {
        expect(systemText).toContain('AUTHORITATIVE CRITIC BUNDLE:')
        criticCalls += 1
        text = JSON.stringify(
          criticCalls === 1
            ? {
                approved: false,
                readerPullScore: 5,
                openingSentenceQuote: 'Basketball is popular.',
                findings: [
                  {
                    dimension: 'reader-pull',
                    severity: 'critical',
                    finding: 'Opening is too generic.',
                    suggestedFix: 'Open inside the swish-only drill.',
                  },
                ],
              }
            : {
                approved: true,
                readerPullScore: 8,
                openingSentenceQuote: 'Only swishes count.',
                findings: [],
              },
        )
      } else if (prompt.includes('You are the private curriculum author')) {
        expect(systemText).toContain('AUTHORITATIVE PRODUCTION BUNDLE:')
        authorCalls += 1
        if (prompt.includes('### Profile: gemini-3.7-flash')) sawGeminiProfileInAuthor = true
        if (prompt.includes('Set metadata.model exactly to gemini-helium')) sawGeminiModelDirective = true
        if (authorCalls === 2 && prompt.includes('INDEPENDENT_CRITIC_REJECTED')) {
          sawCriticRejectionInRepair = true
          // Exercise surgical JSON patch repair on round 1!
          text = JSON.stringify({
            mode: 'patch',
            operations: [
              {
                op: 'replace',
                path: '/studentLesson/opening/howToUseZh',
                value: '先從投籃手感開頭閱讀，再完成練習。',
              },
            ],
          })
        } else {
          const pkg = makeValidV24Package(jobId, childId, fingerprint)
          pkg.metadata.model = 'gemini-helium'
          const keep = new Set(['G1', 'C1', 'H1', 'H2', 'H3'])
          pkg.studentLesson.practice = pkg.studentLesson.practice
            .filter((section) => section.stage === 'guided' || section.stage === 'cap-transfer')
            .map((section) => ({ ...section, questions: section.questions.slice(0, 1) }))
          pkg.answers = pkg.answers.filter((answer) => keep.has(answer.questionId))
          pkg.qualityEvidence.criticalChecks = pkg.qualityEvidence.criticalChecks.filter((check) => {
            const plan = /^(?:cap|evidence)-plan:(.+)$/u.exec(check.id)
            return !plan || keep.has(plan[1]!)
          })
          text = JSON.stringify(pkg)
        }
      } else {
        throw new Error(`Unexpected prompt: ${prompt.slice(0, 120)}`)
      }

      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: { parts: [{ text }] },
              ...(groundingMetadata ? { groundingMetadata } : {}),
            },
          ],
          usageMetadata: {
            promptTokenCount: 2000,
            cachedContentTokenCount: 500,
            candidatesTokenCount: 400,
            thoughtsTokenCount: 100,
            totalTokenCount: 2500,
          },
        }),
        { status: 200 },
      )
    })

    const publishSubmissions = vi.fn(async () => [
      { jobId, status: 'completed' as const, materialId: 'mat-week1-1' },
    ])

    const summary = await runApiAuthoringBatch(client, {
      repoRoot: defaultRepoRoot(),
      env: { GEMINI_API_KEY: 'test-key' },
      fetchImpl: fetchImpl as unknown as typeof fetch,
      publishWeek1: true,
      publishSubmissions,
      getGitSha: async () => '0123456789abcdef0123456789abcdef01234567',
    })

    expect(summary.scope).toBe('week1')
    expect(summary.workerId).toBe(PINNED_WEEK1_FAST_WORKER_ID)
    expect(summary.claimed).toBe(1)
    expect(summary.submitted).toBe(1)
    expect(summary.failed).toBe(0)
    expect(authorCalls).toBe(2)
    expect(criticCalls).toBe(2)
    expect(sawGeminiProfileInAuthor).toBe(true)
    expect(sawGeminiModelDirective).toBe(true)
    expect(sawCriticRejectionInRepair).toBe(true)

    // 1 topic + 1 research + 1 plan + 2 author + 2 critic = 7 calls
    expect(summary.usage.calls).toHaveLength(7)
    expect(summary.usage.totalPromptTokens).toBe(14_000)
    expect(summary.usage.totalCachedPromptTokens).toBe(3_500)
    expect(summary.usage.estimatedCostUsd).toBeGreaterThan(0)
    expect(summary.publishResults).toEqual([{ jobId, status: 'completed', materialId: 'mat-week1-1' }])
    expect(publishSubmissions).toHaveBeenCalledTimes(1)

    expect(rpcCalls.map((c) => c.name)).toEqual([
      'worker_start_week1_fast_batch',
      'worker_fetch_targeted_student_history',
      'worker_submit_local_curriculum_package',
      'worker_record_authoring_usage',
    ])
    expect(submittedPkg.metadata.model).toBe('gemini-helium')
    expect(submittedPkg.metadata.schemaVersion).toBe('3.0.0')
    expect(submittedPkg.metadata.promptVersion).toBe(`prompt/${CURRENT_PROMPT_VERSION}`)
    expect(submittedPkg.metadata.engineVersion).toBe(CURRENT_ENGINE_VERSION)
  })

  it('uses worker_claim_local_authoring_batch when scope is all and releases claim on fatal failure', async () => {
    const jobId = 'ab000002-89ab-4def-8123-456789abcdef'
    const childId = 'fedcba98-7654-3210-fedc-ba9876543210'
    const fingerprint = 'abcdef0123456789abcdef0123456789'

    let releasedCode: string | undefined
    const rpc = vi.fn(async (name: string, params: Record<string, unknown>) => {
      if (name === 'worker_claim_local_authoring_batch') {
        return {
          data: {
            claimed: [{ job: { id: jobId, childId }, profile: { interests: ['chess'] }, inputFingerprint: fingerprint }],
            claimedCount: 1,
          },
          error: null,
        }
      }
      if (name === 'worker_local_curriculum_submission_status') {
        return { data: { submissionFound: false }, error: null }
      }
      if (name === 'worker_release_local_unsubmitted_claim') {
        releasedCode = String(params.error_code)
        return { data: true, error: null }
      }
      throw new Error(`Unexpected RPC: ${name}`)
    })

    const client: WorkerClient = {
      rpc,
      storage: { from: () => ({ upload: vi.fn() } as any) },
    }

    const fetchImpl = vi.fn(async () => new Response('unauthorized', { status: 401 }))

    const summary = await runApiAuthoringBatch(client, {
      repoRoot: defaultRepoRoot(),
      scope: 'all',
      env: { GEMINI_API_KEY: 'bad-key' },
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getGitSha: async () => '0123456789abcdef0123456789abcdef01234567',
    })

    expect(summary.scope).toBe('all')
    expect(summary.failed).toBe(1)
    expect(summary.jobs[0]?.status).toBe('FAILED_RELEASED')
    expect(releasedCode).toBe('GEMINI_HTTP_401')
  })

  it('safely releases non-matching jobs with SKIPPED_BY_FILTER without calling the LLM', async () => {
    const paxJobId = '11111111-1111-1111-1111-111111111111'
    const paxChildId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    const otherJobId = '22222222-2222-2222-2222-222222222222'
    const otherChildId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'

    const released: Array<{ jobId: string; code: string }> = []
    const rpc = vi.fn(async (name: string, params: Record<string, unknown>) => {
      if (name === 'worker_start_week1_fast_batch') {
        return {
          data: {
            claimed: [
              { job: { id: otherJobId, childId: otherChildId }, profile: { interests: ['chess'] }, inputFingerprint: 'fp-other' },
              { job: { id: paxJobId, childId: paxChildId }, profile: { interests: ['guitar'] }, inputFingerprint: 'fp-pax' },
            ],
            claimedCount: 2,
          },
          error: null,
        }
      }
      if (name === 'worker_local_curriculum_submission_status') {
        return { data: { submissionFound: false }, error: null }
      }
      if (name === 'worker_release_local_unsubmitted_claim') {
        released.push({ jobId: String(params.job_id), code: String(params.error_code) })
        return { data: true, error: null }
      }
      if (name === 'worker_fetch_targeted_student_history') {
        return {
          data: { jobId: paxJobId, childId: paxChildId, evidence: [], evidenceCount: 0, manifestHash: 'sha256:test' },
          error: null,
        }
      }
      if (name === 'worker_submit_local_curriculum_package') {
        return { data: { success: true }, error: null }
      }
      if (name === 'worker_record_authoring_usage') {
        return { data: 'usage-log-1', error: null }
      }
      throw new Error(`Unexpected RPC: ${name}`)
    })

    const client: WorkerClient = { rpc, storage: { from: () => ({ upload: vi.fn() } as any) } }

    // Enforce maxCostUsd circuit breaker on the matching job after 1st LLM call to also prove zero calls for skipped job
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"queries":["guitar"],"topicSummary":"Guitar"}' }] } }],
          usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 10000, totalTokenCount: 11000 },
        }),
        { status: 200 },
      ),
    )

    const summary = await runApiAuthoringBatch(client, {
      repoRoot: defaultRepoRoot(),
      childId: paxChildId,
      maxCostUsd: 0.001,
      env: { GEMINI_API_KEY: 'test-key' },
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getGitSha: async () => '0123456789abcdef0123456789abcdef01234567',
    })

    expect(summary.claimed).toBe(2)
    expect(summary.skipped).toBe(1)
    expect(summary.jobs[0]).toMatchObject({ jobId: otherJobId, status: 'SKIPPED_RELEASED', errorCode: 'SKIPPED_BY_FILTER' })
    expect(released[0]).toEqual({ jobId: otherJobId, code: 'SKIPPED_BY_FILTER' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('logs structured audit error without failing job when worker_record_authoring_usage returns an error', async () => {
    const jobId = '33333333-3333-3333-3333-333333333333'
    const childId = 'cccccccc-cccc-cccc-cccc-cccccccccccc'
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const rpc = vi.fn(async (name: string) => {
      if (name === 'worker_start_week1_fast_batch') {
        return {
          data: {
            claimed: [{ job: { id: jobId, childId }, profile: { interests: ['chess'] }, inputFingerprint: 'fp-usage' }],
            claimedCount: 1,
          },
          error: null,
        }
      }
      if (name === 'worker_local_curriculum_submission_status') {
        return { data: { submissionFound: false }, error: null }
      }
      if (name === 'worker_release_local_unsubmitted_claim') {
        return { data: true, error: null }
      }
      if (name === 'worker_fetch_targeted_student_history') {
        return {
          data: { jobId, childId, evidence: [], evidenceCount: 0, manifestHash: 'sha256:test' },
          error: null,
        }
      }
      if (name === 'worker_record_authoring_usage') {
        return { data: null, error: { message: 'usage_table_unavailable' } }
      }
      throw new Error(`Unexpected RPC: ${name}`)
    })

    const client: WorkerClient = { rpc, storage: { from: () => ({ upload: vi.fn() } as any) } }
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"queries":["chess"],"topicSummary":"Chess"}' }] } }],
          usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 10000, totalTokenCount: 11000 },
        }),
        { status: 200 },
      ),
    )

    try {
      const summary = await runApiAuthoringBatch(client, {
        repoRoot: defaultRepoRoot(),
        maxCostUsd: 0.001,
        env: { GEMINI_API_KEY: 'test-key' },
        fetchImpl: fetchImpl as unknown as typeof fetch,
        getGitSha: async () => '0123456789abcdef0123456789abcdef01234567',
      })
      expect(summary.failed).toBe(1)
      expect(errorSpy).toHaveBeenCalledWith(
        '[AUDIT] authoring_usage_persist_failed',
        expect.objectContaining({ jobId, error: 'usage_table_unavailable' }),
      )
    } finally {
      errorSpy.mockRestore()
    }
  })
})

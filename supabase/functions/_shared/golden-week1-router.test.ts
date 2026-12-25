import { describe, expect, it } from 'vitest'
import {
  buildGoldenDecisionRequest,
  resolveGoldenWeek1Route,
  routeGoldenWeek1ForOnboardingToken,
  sanitizeLearnerRoutingProfile,
  type GoldenWeek1Candidate,
} from './golden-week1-router.ts'

const sampleCandidates: GoldenWeek1Candidate[] = [
  {
    slug: 'g8-standard-minecraft-v1',
    grade: 8,
    levelTier: 'standard',
    interestCluster: 'acg_tech',
    topicTags: ['遊戲', 'Minecraft', '程式'],
    title: 'Minecraft 紅石邏輯與城市規劃',
    routingSummary: '適合喜歡沙盒建造、邏輯與遊戲設計的國二學生',
  },
  {
    slug: 'g8-standard-badminton-v1',
    grade: 8,
    levelTier: 'standard',
    interestCluster: 'sports_life',
    topicTags: ['運動', '羽球', '比賽'],
    title: '羽球雙打的戰術與節奏',
    routingSummary: '適合喜歡球類運動與團隊合作的國二學生',
  },
]

describe('golden-week1-router (Gemini Decision 2)', () => {
  it('strips displayName, email, and phone numbers from sanitized routing profile and decision input', () => {
    const sanitized = sanitizeLearnerRoutingProfile({
      displayName: '王小明',
      email: 'parent@example.com',
      grade: 8,
      baselineLevel: 'on-level',
      interests: ['遊戲', '動漫與漫畫'],
      notes: '聯絡電話 0912-345-678 或找 test@domain.tw',
    })

    const request = buildGoldenDecisionRequest(sanitized, sampleCandidates)
    const serialized = JSON.stringify(request)
    expect(serialized).not.toContain('王小明')
    expect(serialized).not.toContain('parent@example.com')
    expect(serialized).not.toContain('0912-345-678')
    expect(serialized).not.toContain('test@domain.tw')
    expect(request.input).toContain('[redacted]')
    expect(request.model).toBe('gemini-decision-2')
    expect(request.questions.best_packet.type).toBe('choice')
    expect(Object.keys(request.questions.best_packet.criteria)).toEqual([
      'g8-standard-minecraft-v1',
      'g8-standard-badminton-v1',
    ])
  })

  it('returns null when mode is live_api or catalog has 0 candidates', async () => {
    expect(
      await resolveGoldenWeek1Route({}, { mode: 'live_api', candidates: sampleCandidates }),
    ).toBeNull()
    expect(
      await resolveGoldenWeek1Route({}, { mode: 'golden_instant', candidates: [] }),
    ).toBeNull()
  })

  it('short-circuits with 0 API calls when only 1 active candidate exists', async () => {
    let called = false
    const decision = await resolveGoldenWeek1Route(
      { grade: 8, interests: ['遊戲'] },
      { mode: 'golden_instant', candidates: [sampleCandidates[0]!] },
      {
        geminiApiKey: 'test-key',
        fetchImpl: async () => {
          called = true
          throw new Error('should_not_call')
        },
      },
    )

    expect(called).toBe(false)
    expect(decision).toEqual({
      slug: 'g8-standard-minecraft-v1',
      method: 'single_candidate',
      reason: 'only_active_candidate',
    })
  })

  it('calls POST /v1beta/decisions with gemini-decision-2 choice question and returns confidence', async () => {
    let capturedUrl = ''
    let capturedBody: Record<string, unknown> = {}

    const decision = await resolveGoldenWeek1Route(
      { grade: 8, baselineLevel: 'on-level', interests: ['運動'], favoriteGames: '羽球比賽' },
      { mode: 'golden_instant', candidates: sampleCandidates },
      {
        geminiApiKey: 'AIzaTestKey',
        fetchImpl: async (url, init) => {
          capturedUrl = String(url)
          capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
          return new Response(
            JSON.stringify({
              answers: {
                best_packet: {
                  type: 'choice',
                  choice: 'g8-standard-badminton-v1',
                  confidence: 0.94,
                  probabilities: {
                    'g8-standard-minecraft-v1': 0.06,
                    'g8-standard-badminton-v1': 0.94,
                  },
                },
              },
              usage: { input_tokens: 180, output_tokens: 0, total_tokens: 180 },
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          )
        },
      },
    )

    expect(capturedUrl).toBe('https://generativelanguage.googleapis.com/v1beta/decisions')
    expect(capturedBody.model).toBe('gemini-decision-2')
    expect(capturedBody).not.toHaveProperty('generationConfig')
    expect(decision).toEqual({
      slug: 'g8-standard-badminton-v1',
      method: 'llm_classifier',
      reason: 'gemini-decision-2 choice (confidence=0.94)',
      confidence: 0.94,
    })
  })

  it('caps criteria to 255 choices while preserving tag-matched candidates', () => {
    const many: GoldenWeek1Candidate[] = Array.from({ length: 270 }, (_, idx) => ({
      slug: `g8-standard-topic-${String(idx).padStart(3, '0')}`,
      grade: 8,
      levelTier: 'standard',
      interestCluster: 'acg_tech',
      topicTags: idx === 265 ? ['羽球', '雙打'] : ['一般'],
      title: `Topic ${idx}`,
      routingSummary: `Summary ${idx}`,
      usageCount: idx,
    }))

    const profile = sanitizeLearnerRoutingProfile({
      grade: 8,
      interests: ['羽球'],
      activities: '雙打訓練',
    })
    const req = buildGoldenDecisionRequest(profile, many)
    const keys = Object.keys(req.questions.best_packet.criteria)
    expect(keys).toHaveLength(255)
    expect(keys).toContain('g8-standard-topic-265')
  })

  it('falls back deterministically on missing key, invalid choice, HTTP error, or timeout', async () => {
    const missingKey = await resolveGoldenWeek1Route(
      { grade: 8 },
      { mode: 'golden_instant', candidates: sampleCandidates },
    )
    expect(missingKey).toEqual({
      slug: null,
      method: 'deterministic_fallback',
      reason: 'router_api_key_unconfigured',
    })

    const invalidChoice = await resolveGoldenWeek1Route(
      { grade: 8 },
      { mode: 'golden_instant', candidates: sampleCandidates },
      {
        geminiApiKey: 'AIzaTestKey',
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              answers: { best_packet: { type: 'choice', choice: 'g9-evil-slug', confidence: 0.5 } },
            }),
            { status: 200 },
          ),
      },
    )
    expect(invalidChoice).toEqual({
      slug: null,
      method: 'deterministic_fallback',
      reason: 'router_invalid_choice',
    })

    const httpErr = await resolveGoldenWeek1Route(
      { grade: 8 },
      { mode: 'golden_instant', candidates: sampleCandidates },
      {
        geminiApiKey: 'AIzaTestKey',
        fetchImpl: async () => new Response('rate limited', { status: 429 }),
      },
    )
    expect(httpErr).toEqual({
      slug: null,
      method: 'deterministic_fallback',
      reason: 'router_http_429',
    })

    const aborted = await resolveGoldenWeek1Route(
      { grade: 8 },
      { mode: 'golden_instant', candidates: sampleCandidates },
      {
        geminiApiKey: 'AIzaTestKey',
        fetchImpl: async () => {
          const err = new Error('aborted')
          err.name = 'AbortError'
          throw err
        },
      },
    )
    expect(aborted).toEqual({
      slug: null,
      method: 'deterministic_fallback',
      reason: 'router_timeout',
    })
  })

  it('routeGoldenWeek1ForOnboardingToken fetches candidates, routes via gemini-decision-2, and stages route', async () => {
    const calls: Array<{ fn: string; params?: Record<string, unknown> }> = []
    const client = {
      rpc: async (fn: string, params?: Record<string, unknown>) => {
        calls.push({ fn, params })
        if (fn === 'worker_list_golden_week1_candidates') {
          return {
            data: { mode: 'golden_instant', candidates: sampleCandidates },
            error: null,
          }
        }
        if (fn === 'worker_set_onboarding_golden_route') {
          return { data: true, error: null }
        }
        throw new Error(`unexpected rpc ${fn}`)
      },
    }

    const decision = await routeGoldenWeek1ForOnboardingToken(
      client,
      {
        token: 'a'.repeat(64),
        draft: { grade: 8, baselineLevel: 'on-level', interests: ['運動'] },
      },
      {
        geminiApiKey: 'AIzaTestKey',
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              answers: {
                best_packet: {
                  type: 'choice',
                  choice: 'g8-standard-badminton-v1',
                  confidence: 0.91,
                },
              },
            }),
            { status: 200 },
          ),
      },
    )

    expect(decision?.slug).toBe('g8-standard-badminton-v1')
    expect(decision?.method).toBe('llm_classifier')
    expect(calls.map((c) => c.fn)).toEqual([
      'worker_list_golden_week1_candidates',
      'worker_set_onboarding_golden_route',
    ])
    expect(calls[1]?.params).toEqual({
      p_onboarding_token: 'a'.repeat(64),
      p_slug: 'g8-standard-badminton-v1',
      p_method: 'llm_classifier',
      p_reason: 'gemini-decision-2 choice (confidence=0.91)',
    })
  })

  it('routeGoldenWeek1ForOnboardingToken skips staging when mode is live_api or catalog RPC fails', async () => {
    const liveCalls: string[] = []
    const liveClient = {
      rpc: async (fn: string) => {
        liveCalls.push(fn)
        return { data: { mode: 'live_api', candidates: sampleCandidates }, error: null }
      },
    }
    expect(
      await routeGoldenWeek1ForOnboardingToken(liveClient, {
        token: 'b'.repeat(64),
        draft: { grade: 8 },
      }),
    ).toBeNull()
    expect(liveCalls).toEqual(['worker_list_golden_week1_candidates'])

    const errCalls: string[] = []
    const errClient = {
      rpc: async (fn: string) => {
        errCalls.push(fn)
        return { data: null, error: new Error('db unavailable') }
      },
    }
    expect(
      await routeGoldenWeek1ForOnboardingToken(errClient, {
        token: 'c'.repeat(64),
        draft: { grade: 8 },
      }),
    ).toBeNull()
    expect(errCalls).toEqual(['worker_list_golden_week1_candidates'])
  })
})

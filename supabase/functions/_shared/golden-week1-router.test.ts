import { describe, expect, it } from 'vitest'
import {
  buildGoldenRouterPrompt,
  resolveGoldenWeek1Route,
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

describe('golden-week1-router', () => {
  it('strips displayName, email, and phone numbers from sanitized routing profile and prompt', () => {
    const sanitized = sanitizeLearnerRoutingProfile({
      displayName: '王小明',
      email: 'parent@example.com',
      grade: 8,
      baselineLevel: 'on-level',
      interests: ['遊戲', '動漫與漫畫'],
      notes: '聯絡電話 0912-345-678 或找 test@domain.tw',
    })

    const prompt = buildGoldenRouterPrompt(sanitized, sampleCandidates)
    expect(prompt).not.toContain('王小明')
    expect(prompt).not.toContain('parent@example.com')
    expect(prompt).not.toContain('0912-345-678')
    expect(prompt).not.toContain('test@domain.tw')
    expect(prompt).toContain('[redacted]')
    expect(prompt).toContain('g8-standard-minecraft-v1')
  })

  it('returns null when mode is live_api or catalog has 0 candidates', async () => {
    expect(
      await resolveGoldenWeek1Route({}, { mode: 'live_api', candidates: sampleCandidates }),
    ).toBeNull()
    expect(
      await resolveGoldenWeek1Route({}, { mode: 'golden_instant', candidates: [] }),
    ).toBeNull()
  })

  it('short-circuits with 0 LLM calls when only 1 active candidate exists', async () => {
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

  it('routes to LLM-selected slug when valid and in allow-list', async () => {
    const decision = await resolveGoldenWeek1Route(
      { grade: 8, baselineLevel: 'on-level', interests: ['運動'], favoriteGames: '羽球比賽' },
      { mode: 'golden_instant', candidates: sampleCandidates },
      {
        geminiApiKey: 'AIzaTestKey',
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: '```json\n{"selectedSlug":"g8-standard-badminton-v1","reason":"matches badminton interest"}\n```',
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
      },
    )

    expect(decision).toEqual({
      slug: 'g8-standard-badminton-v1',
      method: 'llm_classifier',
      reason: 'matches badminton interest',
    })
  })

  it('falls back deterministically on hallucinated slug, HTTP 500, timeout, or missing API key', async () => {
    const missingKey = await resolveGoldenWeek1Route(
      { grade: 8 },
      { mode: 'golden_instant', candidates: sampleCandidates },
    )
    expect(missingKey).toEqual({
      slug: null,
      method: 'deterministic_fallback',
      reason: 'router_api_key_unconfigured',
    })

    const hallucinated = await resolveGoldenWeek1Route(
      { grade: 8 },
      { mode: 'golden_instant', candidates: sampleCandidates },
      {
        geminiApiKey: 'AIzaTestKey',
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: '{"selectedSlug":"g9-evil-slug"}' }] } }],
            }),
            { status: 200 },
          ),
      },
    )
    expect(hallucinated).toEqual({
      slug: null,
      method: 'deterministic_fallback',
      reason: 'router_invalid_slug',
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
})

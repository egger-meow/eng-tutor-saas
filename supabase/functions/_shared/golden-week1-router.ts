export interface GoldenWeek1Candidate {
  slug: string
  grade: number
  levelTier: 'support' | 'standard' | 'challenge' | string
  interestCluster: 'acg_tech' | 'sports_life' | string
  topicTags: string[]
  title: string
  routingSummary: string
  usageCount?: number
}

export interface GoldenWeek1CandidateCatalog {
  mode: string
  resolvedGrade?: number | null
  resolvedLevelTier?: string | null
  candidates: GoldenWeek1Candidate[]
}

export interface GoldenWeek1RouteDecision {
  slug: string | null
  method: 'llm_classifier' | 'single_candidate' | 'deterministic_fallback'
  reason: string
  confidence?: number
}

export interface GoldenWeek1RouterOptions {
  geminiApiKey?: string | null
  geminiBaseUrl?: string | null
  model?: string | null
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

export interface GoldenWeek1RpcClient {
  rpc: (
    fn: string,
    params?: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: unknown }>
}

export interface SanitizedLearnerRoutingProfile {
  grade: number | null
  baselineLevel: string | null
  interests: string[]
  favoriteGames: string
  favoriteStories: string
  favoriteMusic: string
  activities: string
  currentFascinations: string
  dislikedTopics: string
  notes: string
}

export interface GoldenDecisionRequestPayload {
  model: string
  input: string
  questions: {
    best_packet: {
      type: 'choice'
      instructions: string
      criteria: Record<string, string>
    }
  }
}

const DEFAULT_ROUTER_MODEL = 'gemini-decision-2'
const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta'
const DEFAULT_TIMEOUT_MS = 1200
const MAX_DECISION_CHOICES = 255

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu
const PHONE_RE = /(?:\+?\d[\d\s\-()]{7,}\d)/gu

function scrubText(value: unknown, maxLen = 160): string {
  if (typeof value !== 'string') return ''
  return value
    .replace(EMAIL_RE, '[redacted]')
    .replace(PHONE_RE, '[redacted]')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, maxLen)
}

export function sanitizeLearnerRoutingProfile(
  draft: Record<string, unknown>,
): SanitizedLearnerRoutingProfile {
  const rawInterests = Array.isArray(draft.interests) ? draft.interests : []
  const interests = rawInterests
    .map((item) => scrubText(item, 40))
    .filter((item) => item.length > 0)
    .slice(0, 12)

  const gradeNum = Number(draft.grade)
  const grade = Number.isFinite(gradeNum) && gradeNum >= 7 && gradeNum <= 9 ? gradeNum : null

  return {
    grade,
    baselineLevel: scrubText(draft.baselineLevel, 32) || null,
    interests,
    favoriteGames: scrubText(draft.favoriteGames, 120),
    favoriteStories: scrubText(draft.favoriteStories, 120),
    favoriteMusic: scrubText(draft.favoriteMusic, 120),
    activities: scrubText(draft.activities, 120),
    currentFascinations: scrubText(draft.currentFascinations, 120),
    dislikedTopics: scrubText(draft.dislikedTopics, 120),
    notes: scrubText(draft.notes, 160),
  }
}

export function buildGoldenDecisionInput(profile: SanitizedLearnerRoutingProfile): string {
  const lines = [
    `Grade: ${profile.grade ?? 'unspecified'}`,
    `Level: ${profile.baselineLevel ?? 'standard'}`,
    `Interests: ${profile.interests.length > 0 ? profile.interests.join(', ') : 'none specified'}`,
  ]
  if (profile.favoriteGames) lines.push(`Favorite Games: ${profile.favoriteGames}`)
  if (profile.favoriteStories) lines.push(`Favorite Stories: ${profile.favoriteStories}`)
  if (profile.favoriteMusic) lines.push(`Favorite Music: ${profile.favoriteMusic}`)
  if (profile.activities) lines.push(`Activities: ${profile.activities}`)
  if (profile.currentFascinations) lines.push(`Current Fascinations: ${profile.currentFascinations}`)
  if (profile.dislikedTopics) lines.push(`Disliked Topics (MUST AVOID): ${profile.dislikedTopics}`)
  if (profile.notes) lines.push(`Notes: ${profile.notes}`)
  return lines.join('\n')
}

function preRankCandidatesForDecisionCap(
  profile: SanitizedLearnerRoutingProfile,
  candidates: GoldenWeek1Candidate[],
): GoldenWeek1Candidate[] {
  if (candidates.length <= MAX_DECISION_CHOICES) return candidates

  const prefText = [
    profile.interests.join(' '),
    profile.favoriteGames,
    profile.favoriteStories,
    profile.favoriteMusic,
    profile.activities,
    profile.currentFascinations,
    profile.notes,
  ]
    .join(' ')
    .toLowerCase()

  return [...candidates]
    .sort((a, b) => {
      const aHits = a.topicTags.filter((tag) => tag.trim() && prefText.includes(tag.trim().toLowerCase())).length
      const bHits = b.topicTags.filter((tag) => tag.trim() && prefText.includes(tag.trim().toLowerCase())).length
      if (bHits !== aHits) return bHits - aHits
      const aUsage = a.usageCount ?? 0
      const bUsage = b.usageCount ?? 0
      if (aUsage !== bUsage) return aUsage - bUsage
      return a.slug.localeCompare(b.slug)
    })
    .slice(0, MAX_DECISION_CHOICES)
}

export function buildGoldenDecisionRequest(
  profile: SanitizedLearnerRoutingProfile,
  candidates: GoldenWeek1Candidate[],
  model = DEFAULT_ROUTER_MODEL,
): GoldenDecisionRequestPayload {
  const capped = preRankCandidatesForDecisionCap(profile, candidates)
  const criteria: Record<string, string> = {}
  for (const c of capped) {
    const tags = c.topicTags.slice(0, 8).join(', ')
    const summary = c.routingSummary.slice(0, 160)
    criteria[c.slug] = `[${c.interestCluster}] ${c.title}${tags ? ` | tags: ${tags}` : ''}${summary ? ` | ${summary}` : ''}`
  }

  return {
    model: model.replace(/^models\//iu, ''),
    input: buildGoldenDecisionInput(profile),
    questions: {
      best_packet: {
        type: 'choice',
        instructions:
          'Select the single best-matching English reading packet for this Taiwanese junior-high learner based on their interests and fascinations. Strictly avoid any topic that conflicts with dislikedTopics.',
        criteria,
      },
    },
  }
}

type DecisionsApiResponse = {
  answers?: {
    best_packet?: {
      type?: string
      choice?: string
      confidence?: number
      probabilities?: Record<string, number>
    }
  }
  usage?: {
    input_tokens?: number
    output_tokens?: number
    total_tokens?: number
  }
}

export async function resolveGoldenWeek1Route(
  draft: Record<string, unknown>,
  catalog: GoldenWeek1CandidateCatalog,
  options: GoldenWeek1RouterOptions = {},
): Promise<GoldenWeek1RouteDecision | null> {
  if (catalog.mode !== 'golden_instant' || !Array.isArray(catalog.candidates) || catalog.candidates.length === 0) {
    return null
  }

  if (catalog.candidates.length === 1) {
    return {
      slug: catalog.candidates[0]!.slug,
      method: 'single_candidate',
      reason: 'only_active_candidate',
    }
  }

  const apiKey = options.geminiApiKey?.trim()
  if (!apiKey) {
    return {
      slug: null,
      method: 'deterministic_fallback',
      reason: 'router_api_key_unconfigured',
    }
  }

  const baseUrl = (options.geminiBaseUrl?.trim() || DEFAULT_GEMINI_BASE_URL).replace(/\/+$/u, '')
  const model = (options.model?.trim() || DEFAULT_ROUTER_MODEL).replace(/^models\//iu, '')
  const timeoutMs = Math.max(300, Math.min(options.timeoutMs ?? DEFAULT_TIMEOUT_MS, 5000))
  const fetchImpl = options.fetchImpl ?? fetch

  const profile = sanitizeLearnerRoutingProfile(draft)
  const payload = buildGoldenDecisionRequest(profile, catalog.candidates, model)
  const allowedSlugs = new Set(Object.keys(payload.questions.best_packet.criteria))

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImpl(`${baseUrl}/decisions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      return {
        slug: null,
        method: 'deterministic_fallback',
        reason: `router_http_${response.status}`,
      }
    }

    const body = (await response.json()) as DecisionsApiResponse
    const answer = body.answers?.best_packet
    if (
      !answer ||
      answer.type !== 'choice' ||
      typeof answer.choice !== 'string' ||
      !allowedSlugs.has(answer.choice)
    ) {
      return {
        slug: null,
        method: 'deterministic_fallback',
        reason: 'router_invalid_choice',
      }
    }

    const confidence =
      typeof answer.confidence === 'number' && Number.isFinite(answer.confidence)
        ? Number(answer.confidence.toFixed(4))
        : undefined

    return {
      slug: answer.choice,
      method: 'llm_classifier',
      reason:
        confidence !== undefined
          ? `${model} choice (confidence=${confidence})`
          : `${model} choice`,
      ...(confidence !== undefined ? { confidence } : {}),
    }
  } catch (error) {
    const isAbort = error instanceof Error && error.name === 'AbortError'
    return {
      slug: null,
      method: 'deterministic_fallback',
      reason: isAbort ? 'router_timeout' : 'router_request_error',
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function routeGoldenWeek1ForOnboardingToken(
  client: GoldenWeek1RpcClient,
  input: { token: string; draft: Record<string, unknown> },
  options: GoldenWeek1RouterOptions = {},
): Promise<GoldenWeek1RouteDecision | null> {
  const rawGrade = Number(input.draft.grade)
  const p_grade = Number.isFinite(rawGrade) ? rawGrade : null
  const p_baseline_level = typeof input.draft.baselineLevel === 'string'
    ? input.draft.baselineLevel
    : null

  const { data: catalogData, error: catalogError } = await client.rpc(
    'worker_list_golden_week1_candidates',
    {
      p_grade,
      p_baseline_level,
    },
  )
  if (catalogError || !catalogData || typeof catalogData !== 'object') {
    return null
  }

  const decision = await resolveGoldenWeek1Route(
    input.draft,
    catalogData as GoldenWeek1CandidateCatalog,
    options,
  )
  if (!decision) return null

  await client.rpc('worker_set_onboarding_golden_route', {
    p_onboarding_token: input.token,
    p_slug: decision.slug,
    p_method: decision.method,
    p_reason: decision.reason,
  })

  return decision
}

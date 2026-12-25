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
}

export interface GoldenWeek1RouterOptions {
  geminiApiKey?: string | null
  geminiBaseUrl?: string | null
  model?: string | null
  timeoutMs?: number
  fetchImpl?: typeof fetch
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

const DEFAULT_ROUTER_MODEL = 'gemini-2.5-flash-lite'
const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta'
const DEFAULT_TIMEOUT_MS = 2500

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

export function buildGoldenRouterPrompt(
  profile: SanitizedLearnerRoutingProfile,
  candidates: GoldenWeek1Candidate[],
): string {
  const compactCandidates = candidates.map((c) => ({
    slug: c.slug,
    cluster: c.interestCluster,
    title: c.title,
    tags: c.topicTags.slice(0, 8),
    summary: c.routingSummary.slice(0, 160),
  }))

  return [
    'You are a fast curriculum packet classifier for a Taiwanese junior-high English learner.',
    'Select the single best-matching packet slug from the provided candidates.',
    'Avoid any topic that conflicts with dislikedTopics.',
    'Respond ONLY with valid JSON: {"selectedSlug":"<exact slug from candidates>","reason":"<brief reason <=100 chars>"}',
    `LearnerProfile=${JSON.stringify(profile)}`,
    `Candidates=${JSON.stringify(compactCandidates)}`,
  ].join('\n')
}

function parseClassifierJson(rawText: string): { selectedSlug?: string; reason?: string } | null {
  const trimmed = rawText.trim()
  if (!trimmed) return null
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/iu, '')
    .replace(/\s*```$/iu, '')
    .trim()
  try {
    const parsed = JSON.parse(unfenced) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const obj = parsed as Record<string, unknown>
    return {
      selectedSlug: typeof obj.selectedSlug === 'string' ? obj.selectedSlug.trim() : undefined,
      reason: typeof obj.reason === 'string' ? obj.reason.trim().slice(0, 120) : undefined,
    }
  } catch {
    return null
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

  const allowedSlugs = new Set(catalog.candidates.map((c) => c.slug))
  const baseUrl = (options.geminiBaseUrl?.trim() || DEFAULT_GEMINI_BASE_URL).replace(/\/+$/u, '')
  const model = (options.model?.trim() || DEFAULT_ROUTER_MODEL).replace(/^models\//iu, '')
  const timeoutMs = Math.max(300, Math.min(options.timeoutMs ?? DEFAULT_TIMEOUT_MS, 5000))
  const fetchImpl = options.fetchImpl ?? fetch

  const profile = sanitizeLearnerRoutingProfile(draft)
  const prompt = buildGoldenRouterPrompt(profile, catalog.candidates)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImpl(
      `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 120,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      },
    )

    if (!response.ok) {
      return {
        slug: null,
        method: 'deterministic_fallback',
        reason: `router_http_${response.status}`,
      }
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    const text = payload.candidates?.[0]?.content?.parts
      ?.map((p) => (typeof p.text === 'string' ? p.text : ''))
      .join('') ?? ''

    const parsed = parseClassifierJson(text)
    if (!parsed?.selectedSlug || !allowedSlugs.has(parsed.selectedSlug)) {
      return {
        slug: null,
        method: 'deterministic_fallback',
        reason: 'router_invalid_slug',
      }
    }

    return {
      slug: parsed.selectedSlug,
      method: 'llm_classifier',
      reason: parsed.reason || 'llm_selected',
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

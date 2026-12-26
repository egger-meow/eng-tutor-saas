import type {
  AuthoringRoleName,
  AuthoringStageName,
  LlmProviderName,
  ThinkingLevel,
} from './types.js'

export type ModelPricing = {
  inputPer1M: number
  cachedInputPer1M: number
  outputPer1M: number
}

/**
 * Verified Google Gemini 4 Paid Tier pricing (USD per 1M tokens).
 * Thinking tokens (`thoughtsTokenCount`) are billed at `outputPer1M`.
 * `promptTokenCount` includes `cachedContentTokenCount`.
 */
export const GEMINI_MODEL_PRICING_USD: Record<string, ModelPricing> = {
  'gemini-helium': { inputPer1M: 1.5, cachedInputPer1M: 0.15, outputPer1M: 7.5 },
  'gemini-4-hydrogen': { inputPer1M: 1.5, cachedInputPer1M: 0.15, outputPer1M: 7.5 },
  'gemini-4-neon': { inputPer1M: 3.0, cachedInputPer1M: 0.3, outputPer1M: 15.0 },
  'gemini-4-carbon': { inputPer1M: 4.0, cachedInputPer1M: 0.4, outputPer1M: 20.0 },
}

/**
 * Estimated Google Search grounding rate per executed search query (USD).
 * Note: This is an internal cost estimate, distinct from actual vendor billing.
 */
export const GOOGLE_SEARCH_GROUNDING_COST_PER_QUERY_USD = 0.035

export function estimateGroundingCostUsd(groundingQueries?: number): number {
  const queries = Math.max(0, Math.floor(groundingQueries ?? 0))
  return Number((queries * GOOGLE_SEARCH_GROUNDING_COST_PER_QUERY_USD).toFixed(6))
}

export function normalizeModelId(model: string): string {
  return model.trim().replace(/^models\//iu, '')
}

export function estimateUsageCostUsd(
  model: string,
  usage: {
    promptTokens?: number
    cachedPromptTokens?: number
    outputTokens?: number
    thoughtsTokens?: number
    billableOutputTokens?: number
    groundingQueries?: number
  },
): number | undefined {
  const pricing = GEMINI_MODEL_PRICING_USD[normalizeModelId(model)]
  if (!pricing) return undefined

  const totalPrompt = Math.max(0, usage.promptTokens ?? 0)
  const cachedPrompt = Math.min(totalPrompt, Math.max(0, usage.cachedPromptTokens ?? 0))
  const uncachedPrompt = totalPrompt - cachedPrompt
  const billableOutput = Math.max(
    0,
    usage.billableOutputTokens ?? ((usage.outputTokens ?? 0) + (usage.thoughtsTokens ?? 0)),
  )

  const tokenCost =
    (uncachedPrompt * pricing.inputPer1M +
      cachedPrompt * pricing.cachedInputPer1M +
      billableOutput * pricing.outputPer1M) /
    1_000_000
  const groundingCost = estimateGroundingCostUsd(usage.groundingQueries)

  return Number((tokenCost + groundingCost).toFixed(6))
}

export type RoleModelsConfig = Record<AuthoringRoleName, string>

export type ApiModelPresetName =
  | 'helium-all'
  | 'helium-neon'
  | 'helium-carbon'
  | 'neon-all'
  | 'neon-carbon'
  | 'openai-default'

export const DEFAULT_API_MODEL_PRESET: ApiModelPresetName = 'helium-all'

export const API_MODEL_PRESETS: Record<ApiModelPresetName, RoleModelsConfig> = {
  'helium-all': {
    planner: 'gemini-helium',
    research: 'gemini-helium',
    author: 'gemini-helium',
    critic: 'gemini-helium',
    repair: 'gemini-helium',
    vision: 'gemini-helium',
  },
  'helium-neon': {
    planner: 'gemini-helium',
    research: 'gemini-helium',
    author: 'gemini-helium',
    critic: 'gemini-4-neon',
    repair: 'gemini-helium',
    vision: 'gemini-helium',
  },
  'helium-carbon': {
    planner: 'gemini-helium',
    research: 'gemini-helium',
    author: 'gemini-helium',
    critic: 'gemini-4-carbon',
    repair: 'gemini-helium',
    vision: 'gemini-helium',
  },
  'neon-all': {
    planner: 'gemini-helium',
    research: 'gemini-helium',
    author: 'gemini-4-neon',
    critic: 'gemini-4-neon',
    repair: 'gemini-4-neon',
    vision: 'gemini-helium',
  },
  'neon-carbon': {
    planner: 'gemini-helium',
    research: 'gemini-helium',
    author: 'gemini-4-neon',
    critic: 'gemini-4-carbon',
    repair: 'gemini-4-neon',
    vision: 'gemini-helium',
  },
  'openai-default': {
    planner: 'gpt-5-mini',
    research: 'gpt-5-mini',
    author: 'gpt-5',
    critic: 'gpt-5',
    repair: 'gpt-5',
    vision: 'gpt-5-mini',
  },
}

export type RoleThinkingConfig = Record<Exclude<AuthoringRoleName, 'vision'>, ThinkingLevel>

export const DEFAULT_ROLE_THINKING: RoleThinkingConfig = {
  planner: 'low',
  research: 'low',
  author: 'medium',
  critic: 'medium',
  repair: 'medium',
}

export type ApiAuthoringScope = 'week1' | 'all'

export type LlmApiConfig = {
  preset: ApiModelPresetName
  defaultProvider: LlmProviderName
  scope: ApiAuthoringScope
  models: RoleModelsConfig
  thinking: RoleThinkingConfig
  timeoutMs: number
  maxRetries: number
  enableGoogleSearch: boolean
  geminiApiKey: string | null
  geminiBaseUrl: string
  openaiApiKey: string | null
  openaiBaseUrl: string
}

const VALID_THINKING_LEVELS = new Set<ThinkingLevel>(['minimal', 'low', 'medium', 'high', 'xhigh'])

export function roleForStage(stage: AuthoringStageName): Exclude<AuthoringRoleName, 'vision'> {
  switch (stage) {
    case 'topic_screen':
    case 'packet_plan':
    case 'packet_plan_repair':
      return 'planner'
    case 'public_research':
      return 'research'
    case 'author':
      return 'author'
    case 'author_repair':
      return 'repair'
    case 'independent_critic':
      return 'critic'
  }
}

export function inferProviderForModel(model: string, defaultProvider: LlmProviderName = 'gemini'): LlmProviderName {
  const normalized = normalizeModelId(model).toLowerCase()
  if (normalized.startsWith('gemini-')) return 'gemini'
  if (
    normalized.startsWith('gpt-') ||
    normalized.startsWith('o1') ||
    normalized.startsWith('o3') ||
    normalized.startsWith('o4') ||
    normalized.startsWith('chatgpt')
  ) {
    return 'openai'
  }
  return defaultProvider
}

function parseThinkingLevel(raw: string | undefined, fallback: ThinkingLevel, envName: string): ThinkingLevel {
  const trimmed = raw?.trim().toLowerCase()
  if (!trimmed) return fallback
  if (!VALID_THINKING_LEVELS.has(trimmed as ThinkingLevel)) {
    throw new Error(`INVALID_${envName}: unsupported thinking level '${raw}'`)
  }
  return trimmed as ThinkingLevel
}

function parseBooleanEnv(raw: string | undefined, fallback: boolean): boolean {
  const trimmed = raw?.trim().toLowerCase()
  if (!trimmed) return fallback
  if (trimmed === 'true' || trimmed === '1' || trimmed === 'yes') return true
  if (trimmed === 'false' || trimmed === '0' || trimmed === 'no') return false
  return fallback
}

function parsePositiveIntEnv(raw: string | undefined, fallback: number, min: number, envName: string): number {
  const trimmed = raw?.trim()
  if (!trimmed) return fallback
  const parsed = Number(trimmed)
  if (!Number.isInteger(parsed) || parsed < min) {
    throw new Error(`INVALID_${envName}: expected integer >= ${min}`)
  }
  return parsed
}

export function resolveLlmApiConfig(
  env: NodeJS.ProcessEnv = process.env,
  overrides: { preset?: string; scope?: string } = {},
): LlmApiConfig {
  const rawPreset = (overrides.preset ?? env.PAPERBOND_API_MODEL_PRESET ?? DEFAULT_API_MODEL_PRESET).trim()
  if (!(rawPreset in API_MODEL_PRESETS)) {
    throw new Error(
      `INVALID_API_MODEL_PRESET: '${rawPreset}' is not one of ${Object.keys(API_MODEL_PRESETS).join(', ')}`,
    )
  }
  const preset = rawPreset as ApiModelPresetName

  const rawScope = (overrides.scope ?? env.PAPERBOND_API_SCOPE ?? 'week1').trim().toLowerCase()
  if (rawScope !== 'week1' && rawScope !== 'all') {
    throw new Error(`INVALID_API_SCOPE: '${rawScope}' must be 'week1' or 'all'`)
  }
  const scope = rawScope as ApiAuthoringScope

  const rawProvider = env.PAPERBOND_API_PROVIDER?.trim().toLowerCase()
  let defaultProvider: LlmProviderName = preset === 'openai-default' ? 'openai' : 'gemini'
  if (rawProvider) {
    if (rawProvider !== 'gemini' && rawProvider !== 'openai') {
      throw new Error(`INVALID_API_PROVIDER: '${rawProvider}' must be 'gemini' or 'openai'`)
    }
    defaultProvider = rawProvider
  }

  const baseModels = API_MODEL_PRESETS[preset]
  const models: RoleModelsConfig = {
    planner: env.PAPERBOND_API_MODEL_PLANNER?.trim() || baseModels.planner,
    research: env.PAPERBOND_API_MODEL_RESEARCH?.trim() || baseModels.research,
    author: env.PAPERBOND_API_MODEL_AUTHOR?.trim() || baseModels.author,
    critic: env.PAPERBOND_API_MODEL_CRITIC?.trim() || baseModels.critic,
    repair: env.PAPERBOND_API_MODEL_REPAIR?.trim() || baseModels.repair,
    vision: env.PAPERBOND_API_MODEL_VISION?.trim() || baseModels.vision,
  }

  const thinking: RoleThinkingConfig = {
    planner: parseThinkingLevel(env.PAPERBOND_API_THINKING_PLANNER, DEFAULT_ROLE_THINKING.planner, 'PAPERBOND_API_THINKING_PLANNER'),
    research: parseThinkingLevel(env.PAPERBOND_API_THINKING_RESEARCH, DEFAULT_ROLE_THINKING.research, 'PAPERBOND_API_THINKING_RESEARCH'),
    author: parseThinkingLevel(env.PAPERBOND_API_THINKING_AUTHOR, DEFAULT_ROLE_THINKING.author, 'PAPERBOND_API_THINKING_AUTHOR'),
    critic: parseThinkingLevel(env.PAPERBOND_API_THINKING_CRITIC, DEFAULT_ROLE_THINKING.critic, 'PAPERBOND_API_THINKING_CRITIC'),
    repair: parseThinkingLevel(env.PAPERBOND_API_THINKING_REPAIR, DEFAULT_ROLE_THINKING.repair, 'PAPERBOND_API_THINKING_REPAIR'),
  }

  return {
    preset,
    defaultProvider,
    scope,
    models,
    thinking,
    timeoutMs: parsePositiveIntEnv(env.PAPERBOND_API_TIMEOUT_MS, 180_000, 1000, 'PAPERBOND_API_TIMEOUT_MS'),
    maxRetries: parsePositiveIntEnv(env.PAPERBOND_API_MAX_RETRIES, 2, 0, 'PAPERBOND_API_MAX_RETRIES'),
    enableGoogleSearch: parseBooleanEnv(env.PAPERBOND_API_ENABLE_GOOGLE_SEARCH, true),
    geminiApiKey: env.GEMINI_API_KEY?.trim() || null,
    geminiBaseUrl: (env.GEMINI_API_BASE_URL?.trim() || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/u, ''),
    openaiApiKey: env.OPENAI_API_KEY?.trim() || null,
    openaiBaseUrl: (env.OPENAI_API_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/+$/u, ''),
  }
}

export function describeLlmApiConfig(config: LlmApiConfig) {
  return {
    preset: config.preset,
    defaultProvider: config.defaultProvider,
    scope: config.scope,
    enableGoogleSearch: config.enableGoogleSearch,
    timeoutMs: config.timeoutMs,
    maxRetries: config.maxRetries,
    roles: {
      planner: {
        provider: inferProviderForModel(config.models.planner, config.defaultProvider),
        model: config.models.planner,
        thinkingLevel: config.thinking.planner,
      },
      research: {
        provider: inferProviderForModel(config.models.research, config.defaultProvider),
        model: config.models.research,
        thinkingLevel: config.thinking.research,
      },
      author: {
        provider: inferProviderForModel(config.models.author, config.defaultProvider),
        model: config.models.author,
        thinkingLevel: config.thinking.author,
      },
      critic: {
        provider: inferProviderForModel(config.models.critic, config.defaultProvider),
        model: config.models.critic,
        thinkingLevel: config.thinking.critic,
      },
      repair: {
        provider: inferProviderForModel(config.models.repair, config.defaultProvider),
        model: config.models.repair,
        thinkingLevel: config.thinking.repair,
      },
      vision: {
        provider: inferProviderForModel(config.models.vision, config.defaultProvider),
        model: config.models.vision,
      },
    },
    credentials: {
      geminiKeyConfigured: Boolean(config.geminiApiKey),
      openaiKeyConfigured: Boolean(config.openaiApiKey),
    },
  }
}

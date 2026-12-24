import { inferProviderForModel, roleForStage, type LlmApiConfig } from './config.js'
import { createGeminiProvider } from './gemini.js'
import { createOpenAiProvider } from './openai.js'
import type {
  AuthoringStageExecutor,
  AuthoringStageName,
  AuthoringStageRequest,
  AuthoringStageResponse,
  LlmProvider,
  LlmProviderName,
} from './types.js'

const ACTIVE_AUTHORING_STAGES: AuthoringStageName[] = [
  'topic_screen',
  'public_research',
  'packet_plan',
  'packet_plan_repair',
  'author',
  'author_repair',
  'independent_critic',
]

export function maxOutputTokensForStage(stage: AuthoringStageName): number {
  switch (stage) {
    case 'author':
    case 'author_repair':
      return 32_768
    case 'packet_plan':
    case 'packet_plan_repair':
    case 'independent_critic':
      return 16_384
    case 'topic_screen':
    case 'public_research':
      return 8_192
  }
}

export function createLlmApiStageExecutor(
  config: LlmApiConfig,
  deps: {
    fetchImpl?: typeof fetch
    providers?: Partial<Record<LlmProviderName, LlmProvider>>
  } = {},
): AuthoringStageExecutor {
  const providers: Partial<Record<LlmProviderName, LlmProvider>> = { ...deps.providers }

  // Fail-fast validation before claiming any DB jobs: ensure every active stage's provider is ready.
  const requiredProviders = new Set<LlmProviderName>()
  for (const stage of ACTIVE_AUTHORING_STAGES) {
    const role = roleForStage(stage)
    requiredProviders.add(inferProviderForModel(config.models[role], config.defaultProvider))
  }

  if (requiredProviders.has('gemini') && !providers.gemini) {
    if (!config.geminiApiKey) {
      throw new Error('MISSING_GEMINI_API_KEY: set GEMINI_API_KEY in .env or environment before running API authoring')
    }
    providers.gemini = createGeminiProvider({
      apiKey: config.geminiApiKey,
      baseUrl: config.geminiBaseUrl,
      enableGoogleSearch: config.enableGoogleSearch,
      fetchImpl: deps.fetchImpl,
    })
  }

  if (requiredProviders.has('openai') && !providers.openai) {
    if (!config.openaiApiKey) {
      throw new Error('MISSING_OPENAI_API_KEY: set OPENAI_API_KEY in .env or environment before running OpenAI stages')
    }
    providers.openai = createOpenAiProvider({
      apiKey: config.openaiApiKey,
      baseUrl: config.openaiBaseUrl,
      fetchImpl: deps.fetchImpl,
    })
  }

  return {
    supportsPatchRepair: true,
    modelForStage(stage: AuthoringStageName): string {
      const role = roleForStage(stage)
      return config.models[role]
    },
    async executeStage(request: AuthoringStageRequest): Promise<AuthoringStageResponse> {
      const role = roleForStage(request.stage)
      const model = config.models[role]
      const providerName = inferProviderForModel(model, config.defaultProvider)
      const provider = providers[providerName]
      if (!provider) {
        throw new Error(`LLM_PROVIDER_NOT_INITIALIZED: ${providerName}`)
      }

      return provider.generate({
        stage: request.stage,
        model,
        prompt: request.prompt,
        systemInstruction: request.systemInstruction,
        webSearch: request.webSearch,
        expectJson: request.expectJson,
        thinkingLevel: config.thinking[role],
        maxOutputTokens: maxOutputTokensForStage(request.stage),
        timeoutMs: config.timeoutMs,
        maxRetries: config.maxRetries,
      })
    },
  }
}

import { estimateGroundingCostUsd, estimateUsageCostUsd, normalizeModelId } from './config.js'
import type { AuthoringStageResponse, LlmCallRequest, LlmProvider } from './types.js'

type FetchLike = typeof fetch

export type GeminiProviderOptions = {
  apiKey: string
  baseUrl?: string
  enableGoogleSearch?: boolean
  fetchImpl?: FetchLike
}

type GeminiResponsePart = {
  text?: string
  thought?: boolean
}

type GeminiGroundingChunk = {
  web?: {
    uri?: string
    title?: string
  }
}

type GeminiGenerateContentResponse = {
  candidates?: Array<{
    content?: {
      parts?: GeminiResponsePart[]
    }
    finishReason?: string
    groundingMetadata?: {
      webSearchQueries?: string[]
      groundingChunks?: GeminiGroundingChunk[]
    }
  }>
  usageMetadata?: {
    promptTokenCount?: number
    cachedContentTokenCount?: number
    candidatesTokenCount?: number
    thoughtsTokenCount?: number
    toolUsePromptTokenCount?: number
    totalTokenCount?: number
  }
  error?: {
    code?: number
    message?: string
    status?: string
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

function extractGroundingSources(
  chunks: GeminiGroundingChunk[] | undefined,
): Array<{ uri: string; title?: string }> {
  if (!Array.isArray(chunks)) return []
  const seen = new Set<string>()
  const sources: Array<{ uri: string; title?: string }> = []
  for (const chunk of chunks) {
    const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : ''
    if (!uri || seen.has(uri)) continue
    seen.add(uri)
    const title = typeof chunk?.web?.title === 'string' && chunk.web.title.trim()
      ? chunk.web.title.trim()
      : undefined
    sources.push({ uri, ...(title ? { title } : {}) })
  }
  return sources
}

export function createGeminiProvider(options: GeminiProviderOptions): LlmProvider {
  const apiKey = options.apiKey.trim()
  if (!apiKey) throw new Error('MISSING_GEMINI_API_KEY')
  const baseUrl = (options.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/u, '')
  const enableGoogleSearch = options.enableGoogleSearch ?? true
  const fetchImpl = options.fetchImpl ?? fetch

  return {
    name: 'gemini',
    async generate(request: LlmCallRequest): Promise<AuthoringStageResponse> {
      const modelId = normalizeModelId(request.model)
      const url = `${baseUrl}/models/${encodeURIComponent(modelId)}:generateContent`
      const useSearch = Boolean(request.webSearch && enableGoogleSearch)

      const generationConfig: Record<string, unknown> = {
        maxOutputTokens: request.maxOutputTokens,
        thinkingConfig: {
          thinkingLevel: request.thinkingLevel,
          includeThoughts: false,
        },
      }
      // Gemini API disallows combining responseMimeType='application/json' with google_search.
      if (request.expectJson && !useSearch) {
        generationConfig.responseMimeType = 'application/json'
      }

      const body: Record<string, unknown> = {
        contents: [
          {
            role: 'user',
            parts: [{ text: request.prompt }],
          },
        ],
        generationConfig,
      }
      if (request.systemInstruction?.trim()) {
        body.systemInstruction = {
          parts: [{ text: request.systemInstruction }],
        }
      }
      if (useSearch) {
        body.tools = [{ google_search: {} }]
      }

      let lastError: Error | undefined
      for (let attempt = 0; attempt <= request.maxRetries; attempt += 1) {
        const startedAt = Date.now()
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), request.timeoutMs)
        try {
          const response = await fetchImpl(url, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify(body),
            signal: controller.signal,
          })

          if (!response.ok) {
            const errText = await response.text().catch(() => '')
            const message = `GEMINI_HTTP_${response.status}: ${errText.slice(0, 400)}`
            if (isRetryableStatus(response.status) && attempt < request.maxRetries) {
              lastError = new Error(message)
              await sleep(Math.min(10_000, 600 * 2 ** attempt))
              continue
            }
            throw new Error(message)
          }

          const payload = (await response.json()) as GeminiGenerateContentResponse
          const candidate = payload.candidates?.[0]
          if (!candidate) {
            throw new Error(`GEMINI_EMPTY_CANDIDATES: ${payload.error?.message ?? 'no candidates returned'}`)
          }

          const finishReason = candidate.finishReason ?? 'UNKNOWN'
          if (finishReason === 'MAX_TOKENS') {
            throw new Error(`GEMINI_OUTPUT_TRUNCATED: model=${modelId} hit maxOutputTokens=${request.maxOutputTokens}`)
          }
          if (finishReason === 'SAFETY' || finishReason === 'RECITATION' || finishReason === 'PROHIBITED_CONTENT') {
            throw new Error(`GEMINI_BLOCKED_${finishReason}`)
          }

          const parts = Array.isArray(candidate.content?.parts) ? candidate.content.parts : []
          let text = parts
            .filter((part) => part.thought !== true && typeof part.text === 'string')
            .map((part) => part.text as string)
            .join('')
            .trim()

          if (!text) {
            throw new Error('GEMINI_EMPTY_OUTPUT')
          }

          const groundingSources = extractGroundingSources(candidate.groundingMetadata?.groundingChunks)
          if (useSearch && groundingSources.length > 0) {
            const missingSources = groundingSources.filter((src) => !text.includes(src.uri))
            if (missingSources.length > 0) {
              const sourceLines = missingSources.map((src) => `- ${src.title ? `${src.title}: ` : ''}${src.uri}`)
              text = `${text}\n\n## Verified Grounding Sources\n${sourceLines.join('\n')}`
            }
          }

          const meta = payload.usageMetadata
          const promptTokens = meta?.promptTokenCount
          const cachedPromptTokens = meta?.cachedContentTokenCount
          const outputTokens = meta?.candidatesTokenCount
          const thoughtsTokens = meta?.thoughtsTokenCount
          const toolUsePromptTokens = meta?.toolUsePromptTokenCount
          const totalTokens = meta?.totalTokenCount
          const groundingQueries = Array.isArray(candidate.groundingMetadata?.webSearchQueries)
            ? candidate.groundingMetadata.webSearchQueries.length
            : undefined

          const tokenCostUsd = estimateUsageCostUsd(modelId, {
            promptTokens,
            cachedPromptTokens,
            outputTokens,
            thoughtsTokens,
          })
          const groundingCostUsd = estimateGroundingCostUsd(groundingQueries)
          const totalCostUsd = tokenCostUsd !== undefined
            ? Number((tokenCostUsd + groundingCostUsd).toFixed(6))
            : groundingCostUsd > 0
              ? groundingCostUsd
              : undefined

          return {
            text,
            groundingSources,
            usage: {
              stage: request.stage,
              provider: 'gemini',
              model: modelId,
              thinkingLevel: request.thinkingLevel,
              promptTokens,
              cachedPromptTokens,
              outputTokens,
              thoughtsTokens,
              toolUsePromptTokens,
              totalTokens,
              tokenCostUsd,
              groundingCostUsd,
              estimatedCostUsd: totalCostUsd,
              groundingQueries,
              latencyMs: Date.now() - startedAt,
            },
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          const isAbortOrNetwork =
            (error instanceof Error && error.name === 'AbortError') ||
            /fetch failed|network|ECONNRESET|ETIMEDOUT|UND_ERR/iu.test(message)
          if (isAbortOrNetwork && attempt < request.maxRetries) {
            lastError = error instanceof Error ? error : new Error(message)
            await sleep(Math.min(10_000, 600 * 2 ** attempt))
            continue
          }
          throw error
        } finally {
          clearTimeout(timer)
        }
      }

      throw lastError ?? new Error('GEMINI_REQUEST_FAILED')
    },
  }
}

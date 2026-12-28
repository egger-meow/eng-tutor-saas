import { estimateUsageCostUsd } from './config.js'
import type { AuthoringStageUsage, LlmCallRequest, LlmProvider, ThinkingLevel } from './types.js'

type FetchLike = typeof fetch

export type OpenAiProviderOptions = {
  apiKey: string
  baseUrl?: string
  fetchImpl?: FetchLike
}

type OpenAiResponsesPayload = {
  output_text?: string
  output?: Array<{
    type?: string
    content?: Array<{
      type?: string
      text?: string
    }>
  }>
  usage?: {
    input_tokens?: number
    input_tokens_details?: {
      cached_tokens?: number
    }
    output_tokens?: number
    output_tokens_details?: {
      reasoning_tokens?: number
    }
    total_tokens?: number
  }
  incomplete_details?: {
    reason?: string
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

function mapReasoningEffort(level: ThinkingLevel): 'low' | 'medium' | 'high' {
  if (level === 'minimal' || level === 'low') return 'low'
  if (level === 'high' || level === 'xhigh') return 'high'
  return 'medium'
}

function extractOpenAiText(payload: OpenAiResponsesPayload): string {
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text.trim()
  }
  if (Array.isArray(payload.output)) {
    const chunks: string[] = []
    for (const item of payload.output) {
      if (!Array.isArray(item?.content)) continue
      for (const part of item.content) {
        if (typeof part?.text === 'string' && part.text.trim()) {
          chunks.push(part.text)
        }
      }
    }
    const joined = chunks.join('\n').trim()
    if (joined) return joined
  }
  return ''
}

export function createOpenAiProvider(options: OpenAiProviderOptions): LlmProvider {
  return createResponsesClient<LlmCallRequest['stage']>(options)
}

type ResponsesRequest<S> = Omit<LlmCallRequest, 'stage'> & {
  stage: S
  privateSchema?: { name: string; schema: Record<string, unknown> }
}

export function createResponsesClient<S extends string>(options: OpenAiProviderOptions) {
  const apiKey = options.apiKey.trim()
  if (!apiKey) throw new Error('MISSING_OPENAI_API_KEY')
  const baseUrl = (options.baseUrl ?? 'https://api.openai.com/v1').replace(/\/+$/u, '')
  const fetchImpl = options.fetchImpl ?? fetch

  return {
    name: 'openai' as const,
    async generate(request: ResponsesRequest<S>): Promise<{
      text: string
      usage: Omit<AuthoringStageUsage, 'stage'> & { stage: S }
    }> {
      const url = `${baseUrl}/responses`
      const body: Record<string, unknown> = {
        model: request.model,
        input: request.prompt,
        max_output_tokens: request.maxOutputTokens,
        reasoning: {
          effort: mapReasoningEffort(request.thinkingLevel),
        },
      }
      if (request.systemInstruction?.trim()) {
        body.instructions = request.systemInstruction
      }
      if (request.privateSchema) {
        body.store = false
        body.text = { format: { type: 'json_schema', strict: true, ...request.privateSchema } }
      } else if (request.webSearch) {
        body.tools = [{ type: 'web_search_preview' }]
      } else if (request.expectJson) {
        body.text = { format: { type: 'json_object' } }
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
              authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify(body),
            signal: controller.signal,
          })

          if (!response.ok) {
            const errText = request.privateSchema ? '' : await response.text().catch(() => '')
            const message = `OPENAI_HTTP_${response.status}: ${errText.slice(0, 400)}`
            if (isRetryableStatus(response.status) && attempt < request.maxRetries) {
              lastError = new Error(message)
              await sleep(Math.min(10_000, 600 * 2 ** attempt))
              continue
            }
            throw new Error(message)
          }

          const payload = (await response.json()) as OpenAiResponsesPayload
          if (payload.incomplete_details?.reason === 'max_output_tokens') {
            throw new Error(`OPENAI_OUTPUT_TRUNCATED: model=${request.model} hit maxOutputTokens=${request.maxOutputTokens}`)
          }

          const text = extractOpenAiText(payload)
          if (!text) {
            throw new Error('OPENAI_EMPTY_OUTPUT')
          }

          const usage = payload.usage
          const promptTokens = usage?.input_tokens
          const cachedPromptTokens = usage?.input_tokens_details?.cached_tokens
          const outputTokens = usage?.output_tokens
          const thoughtsTokens = usage?.output_tokens_details?.reasoning_tokens
          const totalTokens = usage?.total_tokens

          return {
            text,
            usage: {
              stage: request.stage,
              provider: 'openai',
              model: request.model,
              thinkingLevel: request.thinkingLevel,
              promptTokens,
              cachedPromptTokens,
              outputTokens,
              thoughtsTokens,
              totalTokens,
              estimatedCostUsd: estimateUsageCostUsd(request.model, {
                promptTokens,
                cachedPromptTokens,
                billableOutputTokens: outputTokens,
              }),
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

      throw lastError ?? new Error('OPENAI_REQUEST_FAILED')
    },
  }
}

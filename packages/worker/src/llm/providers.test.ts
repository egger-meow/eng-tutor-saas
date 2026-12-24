import { describe, expect, it, vi } from 'vitest'
import { createGeminiProvider } from './gemini.js'
import { createOpenAiProvider } from './openai.js'

describe('Gemini provider adapter', () => {
  it('uses x-goog-api-key header, filters thought parts, sets responseMimeType for JSON private stages, and parses usageMetadata', async () => {
    let capturedUrl = ''
    let capturedHeaders: Record<string, string> = {}
    let capturedBody: Record<string, any> = {}

    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input)
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>
      capturedBody = JSON.parse(String(init?.body))
      return new Response(JSON.stringify({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                { thought: true, text: 'Internal reasoning should be ignored' },
                { text: '{"queries":["keshi bedroom studio"],"topicSummary":"Home recording"}' },
              ],
            },
          },
        ],
        usageMetadata: {
          promptTokenCount: 1000,
          cachedContentTokenCount: 400,
          candidatesTokenCount: 120,
          thoughtsTokenCount: 80,
          totalTokenCount: 1200,
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    })

    const provider = createGeminiProvider({
      apiKey: 'test-gemini-key',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    const res = await provider.generate({
      stage: 'topic_screen',
      model: 'gemini-helium',
      prompt: 'Screen this topic',
      systemInstruction: 'Static authoring bundle prefix',
      webSearch: false,
      expectJson: true,
      thinkingLevel: 'low',
      maxOutputTokens: 8192,
      timeoutMs: 10_000,
      maxRetries: 1,
    })

    expect(capturedUrl).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent')
    expect(capturedUrl).not.toContain('test-gemini-key')
    expect(capturedHeaders['x-goog-api-key']).toBe('test-gemini-key')
    expect(capturedBody.systemInstruction).toEqual({ parts: [{ text: 'Static authoring bundle prefix' }] })
    expect(capturedBody.generationConfig.responseMimeType).toBe('application/json')
    expect(capturedBody.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low', includeThoughts: false })
    expect(capturedBody.tools).toBeUndefined()

    expect(res.text).toBe('{"queries":["keshi bedroom studio"],"topicSummary":"Home recording"}')
    expect(res.text).not.toContain('Internal reasoning')
    expect(res.usage?.promptTokens).toBe(1000)
    expect(res.usage?.cachedPromptTokens).toBe(400)
    expect(res.usage?.outputTokens).toBe(120)
    expect(res.usage?.thoughtsTokens).toBe(80)
    expect(res.usage?.estimatedCostUsd).toBeGreaterThan(0)
  })

  it('enables google_search without responseMimeType on public_research and appends verified grounding sources', async () => {
    let capturedBody: Record<string, any> = {}

    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body))
      return new Response(JSON.stringify({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [{ text: '# Grounding\nVerified facts from official interview.' }],
            },
            groundingMetadata: {
              webSearchQueries: ['keshi interview recording'],
              groundingChunks: [
                { web: { uri: 'https://example.com/interview', title: 'Official Interview' } },
              ],
            },
          },
        ],
        usageMetadata: {
          promptTokenCount: 500,
          candidatesTokenCount: 200,
          totalTokenCount: 700,
        },
      }), { status: 200 })
    })

    const provider = createGeminiProvider({
      apiKey: 'test-gemini-key',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    const res = await provider.generate({
      stage: 'public_research',
      model: 'gemini-helium',
      prompt: 'Research brief',
      webSearch: true,
      expectJson: true,
      thinkingLevel: 'low',
      maxOutputTokens: 8192,
      timeoutMs: 10_000,
      maxRetries: 0,
    })

    expect(capturedBody.tools).toEqual([{ google_search: {} }])
    expect(capturedBody.generationConfig.responseMimeType).toBeUndefined()
    expect(res.text).toContain('## Verified Grounding Sources')
    expect(res.text).toContain('https://example.com/interview')
    expect(res.usage?.groundingQueries).toBe(1)
  })

  it('retries transient 429 errors and fails fast on MAX_TOKENS or 401', async () => {
    let attempts = 0
    const retryFetch = vi.fn(async () => {
      attempts += 1
      if (attempts === 1) return new Response('rate limited', { status: 429 })
      return new Response(JSON.stringify({
        candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"ok":true}' }] } }],
      }), { status: 200 })
    })

    const provider = createGeminiProvider({
      apiKey: 'test-key',
      fetchImpl: retryFetch as unknown as typeof fetch,
    })
    const ok = await provider.generate({
      stage: 'topic_screen',
      model: 'gemini-helium',
      prompt: 'hi',
      webSearch: false,
      expectJson: true,
      thinkingLevel: 'low',
      maxOutputTokens: 1024,
      timeoutMs: 5000,
      maxRetries: 1,
    })
    expect(ok.text).toBe('{"ok":true}')
    expect(attempts).toBe(2)

    const truncatedProvider = createGeminiProvider({
      apiKey: 'test-key',
      fetchImpl: (async () =>
        new Response(JSON.stringify({
          candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{"partial":' }] } }],
        }), { status: 200 })) as unknown as typeof fetch,
    })
    await expect(truncatedProvider.generate({
      stage: 'author',
      model: 'gemini-helium',
      prompt: 'hi',
      webSearch: false,
      expectJson: true,
      thinkingLevel: 'medium',
      maxOutputTokens: 1024,
      timeoutMs: 5000,
      maxRetries: 0,
    })).rejects.toThrow('GEMINI_OUTPUT_TRUNCATED')

    const authFailFetch = vi.fn(async () => new Response('unauthorized', { status: 401 }))
    const authFailProvider = createGeminiProvider({
      apiKey: 'bad-key',
      fetchImpl: authFailFetch as unknown as typeof fetch,
    })
    await expect(authFailProvider.generate({
      stage: 'author',
      model: 'gemini-helium',
      prompt: 'hi',
      webSearch: false,
      expectJson: true,
      thinkingLevel: 'medium',
      maxOutputTokens: 1024,
      timeoutMs: 5000,
      maxRetries: 2,
    })).rejects.toThrow('GEMINI_HTTP_401')
    expect(authFailFetch).toHaveBeenCalledTimes(1)
  })
})

describe('OpenAI provider adapter', () => {
  it('calls /responses with Bearer auth, json_object on private JSON stages, and web_search_preview on research', async () => {
    const calls: Array<{ url: string; auth: string; body: Record<string, any> }> = []
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>
      const body = JSON.parse(String(init?.body))
      calls.push({ url: String(input), auth: headers.authorization, body })
      return new Response(JSON.stringify({
        output_text: '{"ok":true}',
        usage: {
          input_tokens: 400,
          input_tokens_details: { cached_tokens: 100 },
          output_tokens: 90,
          output_tokens_details: { reasoning_tokens: 30 },
          total_tokens: 490,
        },
      }), { status: 200 })
    })

    const provider = createOpenAiProvider({
      apiKey: 'sk-test',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    const jsonRes = await provider.generate({
      stage: 'packet_plan',
      model: 'gpt-5',
      prompt: 'plan',
      systemInstruction: 'Static OpenAI system prefix',
      webSearch: false,
      expectJson: true,
      thinkingLevel: 'high',
      maxOutputTokens: 4096,
      timeoutMs: 5000,
      maxRetries: 0,
    })

    expect(calls[0].url).toBe('https://api.openai.com/v1/responses')
    expect(calls[0].auth).toBe('Bearer sk-test')
    expect(calls[0].body.instructions).toBe('Static OpenAI system prefix')
    expect(calls[0].body.text).toEqual({ format: { type: 'json_object' } })
    expect(calls[0].body.reasoning).toEqual({ effort: 'high' })
    expect(jsonRes.usage?.cachedPromptTokens).toBe(100)
    expect(jsonRes.usage?.thoughtsTokens).toBe(30)

    await provider.generate({
      stage: 'public_research',
      model: 'gpt-5-mini',
      prompt: 'search',
      webSearch: true,
      expectJson: false,
      thinkingLevel: 'low',
      maxOutputTokens: 4096,
      timeoutMs: 5000,
      maxRetries: 0,
    })

    expect(calls[1].body.tools).toEqual([{ type: 'web_search_preview' }])
    expect(calls[1].body.text).toBeUndefined()
  })
})

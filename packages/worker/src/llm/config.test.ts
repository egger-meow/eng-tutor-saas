import { describe, expect, it } from 'vitest'
import {
  API_MODEL_PRESETS,
  DEFAULT_API_MODEL_PRESET,
  GOOGLE_SEARCH_GROUNDING_COST_PER_QUERY_USD,
  describeLlmApiConfig,
  estimateGroundingCostUsd,
  estimateUsageCostUsd,
  inferProviderForModel,
  resolveLlmApiConfig,
} from './config.js'
import { aggregateJobUsage } from '../authoring-pipeline.js'

describe('LLM API config and presets', () => {
  it('defaults to helium-all preset and week1 scope', () => {
    const config = resolveLlmApiConfig({})
    expect(config.preset).toBe(DEFAULT_API_MODEL_PRESET)
    expect(config.preset).toBe('helium-all')
    expect(config.scope).toBe('week1')
    expect(config.defaultProvider).toBe('gemini')
    expect(config.models).toEqual(API_MODEL_PRESETS['helium-all'])
    expect(config.thinking).toEqual({
      planner: 'low',
      research: 'low',
      author: 'medium',
      critic: 'medium',
      repair: 'medium',
    })
  })

  it('supports all named presets including helium-neon, helium-carbon, and openai-default', () => {
    const heliumNeon = resolveLlmApiConfig({ PAPERBOND_API_MODEL_PRESET: 'helium-neon' })
    expect(heliumNeon.models.author).toBe('gemini-helium')
    expect(heliumNeon.models.critic).toBe('gemini-4-neon')

    const heliumCarbon = resolveLlmApiConfig({ PAPERBOND_API_MODEL_PRESET: 'helium-carbon' })
    expect(heliumCarbon.models.author).toBe('gemini-helium')
    expect(heliumCarbon.models.critic).toBe('gemini-4-carbon')

    const openai = resolveLlmApiConfig({ PAPERBOND_API_MODEL_PRESET: 'openai-default' })
    expect(openai.defaultProvider).toBe('openai')
    expect(openai.models.author).toBe('gpt-5')
    expect(openai.models.planner).toBe('gpt-5-mini')
  })

  it('supports per-role model and thinking overrides and cross-provider mixing', () => {
    const config = resolveLlmApiConfig({
      PAPERBOND_API_MODEL_PRESET: 'helium-all',
      PAPERBOND_API_MODEL_CRITIC: 'gpt-5',
      PAPERBOND_API_THINKING_AUTHOR: 'high',
      PAPERBOND_API_SCOPE: 'all',
    })
    expect(config.scope).toBe('all')
    expect(config.models.author).toBe('gemini-helium')
    expect(config.models.critic).toBe('gpt-5')
    expect(config.thinking.author).toBe('high')
    expect(inferProviderForModel(config.models.author)).toBe('gemini')
    expect(inferProviderForModel(config.models.critic)).toBe('openai')
  })

  it('rejects invalid presets, scopes, and thinking levels', () => {
    expect(() => resolveLlmApiConfig({ PAPERBOND_API_MODEL_PRESET: 'unknown-preset' })).toThrow('INVALID_API_MODEL_PRESET')
    expect(() => resolveLlmApiConfig({ PAPERBOND_API_SCOPE: 'week2' })).toThrow('INVALID_API_SCOPE')
    expect(() => resolveLlmApiConfig({ PAPERBOND_API_THINKING_AUTHOR: 'ultra' })).toThrow('INVALID_PAPERBOND_API_THINKING_AUTHOR')
  })

  it('computes accurate Gemini 4 Paid Tier costs including cached discount and thinking tokens', () => {
    // 100k prompt (50k cached + 50k uncached), 10k output + 5k thinking = 15k output @ $7.50/1M
    const heliumCost = estimateUsageCostUsd('gemini-helium', {
      promptTokens: 100_000,
      cachedPromptTokens: 50_000,
      outputTokens: 10_000,
      thoughtsTokens: 5_000,
    })
    // Uncached: 50k * 1.5/1M = 0.075; Cached: 50k * 0.15/1M = 0.0075; Output: 15k * 7.5/1M = 0.1125 -> total 0.195
    expect(heliumCost).toBe(0.195)

    const neonCost = estimateUsageCostUsd('models/gemini-4-neon', {
      promptTokens: 10_000,
      cachedPromptTokens: 0,
      outputTokens: 2_000,
      thoughtsTokens: 1_000,
    })
    // 10k * 3.0/1M = 0.03; 3k * 15.0/1M = 0.045 -> 0.075
    expect(neonCost).toBe(0.075)

    expect(estimateUsageCostUsd('gpt-5', { promptTokens: 1000, outputTokens: 1000 })).toBeUndefined()
  })

  it('redacts API keys in describeLlmApiConfig', () => {
    const config = resolveLlmApiConfig({
      GEMINI_API_KEY: 'AIzaSySecretTestKey123456',
      OPENAI_API_KEY: 'sk-secret-test',
    })
    const summary = describeLlmApiConfig(config)
    const serialized = JSON.stringify(summary)
    expect(serialized).not.toContain('AIzaSySecretTestKey123456')
    expect(serialized).not.toContain('sk-secret-test')
    expect(summary.credentials).toEqual({
      geminiKeyConfigured: true,
      openaiKeyConfigured: true,
    })
  })

  it('estimates Google Search grounding cost and aggregates job usage accurately', () => {
    expect(estimateGroundingCostUsd(0)).toBe(0)
    expect(estimateGroundingCostUsd(2)).toBe(Number((2 * GOOGLE_SEARCH_GROUNDING_COST_PER_QUERY_USD).toFixed(6)))

    const withGrounding = estimateUsageCostUsd('gemini-helium', {
      promptTokens: 100_000,
      cachedPromptTokens: 50_000,
      outputTokens: 10_000,
      thoughtsTokens: 5_000,
      groundingQueries: 2,
    })
    expect(withGrounding).toBe(Number((0.195 + 2 * GOOGLE_SEARCH_GROUNDING_COST_PER_QUERY_USD).toFixed(6)))

    const aggregated = aggregateJobUsage([
      {
        stage: 'public_research',
        provider: 'gemini',
        model: 'gemini-helium',
        promptTokens: 1000,
        cachedPromptTokens: 200,
        outputTokens: 300,
        thoughtsTokens: 100,
        totalTokens: 1400,
        groundingQueries: 2,
        tokenCostUsd: 0.004,
        groundingCostUsd: 0.07,
        estimatedCostUsd: 0.074,
        latencyMs: 500,
      },
      {
        stage: 'author_repair',
        provider: 'gemini',
        model: 'gemini-helium',
        promptTokens: 2000,
        cachedPromptTokens: 1000,
        outputTokens: 500,
        thoughtsTokens: 200,
        totalTokens: 2700,
        tokenCostUsd: 0.01,
        groundingCostUsd: 0,
        estimatedCostUsd: 0.01,
        latencyMs: 800,
      },
    ])

    expect(aggregated.repairRounds).toBe(1)
    expect(aggregated.groundingQueries).toBe(2)
    expect(aggregated.tokenCostUsd).toBe(0.014)
    expect(aggregated.groundingCostUsd).toBe(0.07)
    expect(aggregated.totalEstimatedCostUsd).toBe(0.084)
    expect(aggregated.estimatedCostUsd).toBe(0.084)
    expect(aggregated.totalLatencyMs).toBe(1300)
  })
})

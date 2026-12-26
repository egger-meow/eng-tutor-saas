import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { legacyPlan, getPaddleApiBaseUrl, getWebhookPlan } from './paddle-plans'

const priceIds = { monthly: 'pri_monthly', annual: 'pri_annual' }

describe('Paddle plan allowlist', () => {
  it('recognizes historical prices', () => {
    expect(legacyPlan('monthly', priceIds)).toMatchObject({ planCode: 'standard_monthly', billingInterval: 'month', priceTwd: 149 })
    expect(legacyPlan('annual', priceIds)).toMatchObject({ planCode: 'standard_annual', billingInterval: 'year', priceTwd: 990 })
    expect(() => legacyPlan('pri_attacker', priceIds)).toThrow('Unsupported billing plan')
  })

  it('accepts only the configured annual price with matching recurring details', () => {
    expect(getWebhookPlan([{
      quantity: 1,
      price: {
        id: 'pri_annual',
        unit_price: { amount: '99000', currency_code: 'TWD' },
        billing_cycle: { interval: 'year', frequency: 1 },
      },
    }], priceIds)).toMatchObject({ key: 'annual', planCode: 'standard_annual', priceTwd: 990 })
  })

  it('rejects unknown prices and mismatched amounts or intervals', () => {
    expect(() => getWebhookPlan([{ quantity: 1, price: { id: 'pri_unknown' } }], priceIds)).toThrow('Unknown')
    expect(() => getWebhookPlan([{
      quantity: 1,
      price: {
        id: 'pri_annual',
        unit_price: { amount: '14900', currency_code: 'TWD' },
        billing_cycle: { interval: 'month', frequency: 1 },
      },
    }], priceIds)).toThrow('do not match')
  })

  it('rejects legacy annual prices on the current catalog price IDs', () => {
    for (const [id, amount, interval] of [
      ['pri_monthly', '49900', 'month'],
      ['pri_annual', '149900', 'year'],
      ['pri_annual', '499900', 'year'],
    ] as const) {
      const items = [{ quantity: 1, price: { id, unit_price: { amount, currency_code: 'TWD' }, billing_cycle: { interval, frequency: 1 } } }]
      expect(() => getWebhookPlan(items, priceIds)).toThrow('do not match')
    }
    expect(legacyPlan('monthly', priceIds)).toMatchObject({ priceTwd: 149, priceId: 'pri_monthly' })
    expect(legacyPlan('annual', priceIds)).toMatchObject({ priceTwd: 990, priceId: 'pri_annual' })
  })

  it('resolves sandbox and production base URLs with trailing slash normalization', () => {
    expect(getPaddleApiBaseUrl('https://sandbox-api.paddle.com')).toBe('https://sandbox-api.paddle.com')
    expect(getPaddleApiBaseUrl('https://api.paddle.com')).toBe('https://api.paddle.com')
    expect(getPaddleApiBaseUrl('https://api.paddle.com/')).toBe('https://api.paddle.com')
  })

  it('fails closed when PADDLE_API_BASE_URL is missing or empty and does not fall back to sandbox', () => {
    expect(() => getPaddleApiBaseUrl(undefined)).toThrow('PADDLE_API_BASE_URL is not configured')
    expect(() => getPaddleApiBaseUrl('')).toThrow('PADDLE_API_BASE_URL is not configured')
    expect(() => getPaddleApiBaseUrl('   ')).toThrow('PADDLE_API_BASE_URL is not configured')
  })

  it('ensures no server-side edge function hardcodes sandbox-api.paddle.com in runtime code', () => {
    const functionsDir = join(__dirname, '..')
    const findTsFiles = (dir: string): string[] => {
      const files: string[] = []
      for (const entry of readdirSync(dir)) {
        const fullPath = join(dir, entry)
        if (statSync(fullPath).isDirectory()) {
          files.push(...findTsFiles(fullPath))
        } else if (fullPath.endsWith('.ts') && !fullPath.endsWith('.test.ts') && !fullPath.endsWith('.d.ts')) {
          files.push(fullPath)
        }
      }
      return files
    }

    const runtimeFiles = findTsFiles(functionsDir)
    expect(runtimeFiles.length).toBeGreaterThan(0)

    for (const file of runtimeFiles) {
      const content = readFileSync(file, 'utf-8')
      expect(
        content.includes('sandbox-api.paddle.com'),
        `Found hardcoded sandbox-api.paddle.com in server runtime file: ${file}`,
      ).toBe(false)
    }
  })

  it('ensures all paddle server functions use getPaddleApiBaseUrl for runtime resolution', () => {
    const targetFunctions = [
      'paddle-cancel-subscription/index.ts',
      'paddle-update-subscription/index.ts',
      'paddle-capacity-claim-cleanup/index.ts',
    ]

    for (const relPath of targetFunctions) {
      const fullPath = join(__dirname, '..', relPath)
      const content = readFileSync(fullPath, 'utf-8')
      expect(
        content.includes("getPaddleApiBaseUrl(Deno.env.get('PADDLE_API_BASE_URL'))"),
        `Expected ${relPath} to call getPaddleApiBaseUrl(Deno.env.get('PADDLE_API_BASE_URL'))`,
      ).toBe(true)
    }
  })
})

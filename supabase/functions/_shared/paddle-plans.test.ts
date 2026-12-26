import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { legacyPlan, getWebhookPlan } from './paddle-plans'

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

  it('cannot create, resume or mutate payments through retired endpoints', () => {
    for (const name of ['checkout', 'cancel-subscription', 'update-subscription', 'capacity-claim-cleanup']) {
      const source = readFileSync(join(__dirname, '..', 'paddle-' + name, 'index.ts'), 'utf8')
      expect(source).toContain('status: 410')
      expect(source).not.toMatch(/fetch\(|Deno\.env|\.rpc\(/)
    }
  })
})

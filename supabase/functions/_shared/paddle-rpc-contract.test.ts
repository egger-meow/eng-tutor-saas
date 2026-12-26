import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

describe('Paddle RPC Contract & Webhook Integration Tests', () => {
  it('1. verifies paddle-webhook calls process_paddle_subscription_event_v2 with exact named parameters matching migration', () => {
    const webhookCode = readFileSync(join(__dirname, '../paddle-webhook/index.ts'), 'utf-8')
    const migrationCode = readFileSync(join(__dirname, '../../migrations/20260827133000_restore_capacity_claim_authority_and_keep_discount_fix.sql'), 'utf-8')

    const expectedRpcParams = [
      'p_event_id',
      'p_event_type',
      'p_occurred_at',
      'p_child_id',
      'p_provider_subscription_id',
      'p_provider_customer_id',
      'p_status',
      'p_plan_code',
      'p_billing_interval',
      'p_price_twd',
      'p_current_period_start',
      'p_current_period_end',
      'p_cancel_at_period_end',
      'p_expected_founding_discount_id',
      'p_discount_id',
      'p_discount_status',
      'p_discount_type',
      'p_discount_ends_at',
      'p_discount_ends_at_present',
      'p_founder_claim_id',
      'p_originating_transaction_id',
    ]

    for (const param of expectedRpcParams) {
      expect(webhookCode).toContain(`${param}:`)
      expect(migrationCode).toContain(`${param} `)
    }
  })

  it('rejects new checkout and only reconciles existing provider IDs', () => {
    const checkout = readFileSync(join(__dirname, '../paddle-checkout/index.ts'), 'utf8')
    const webhook = readFileSync(join(__dirname, '../paddle-webhook/index.ts'), 'utf8')
    expect(checkout).toContain('status: 410')
    expect(checkout).not.toContain('fetch(')
    expect(webhook).toContain(".eq('provider_subscription_id', subscription.id)")
    expect(webhook).toContain("if (!existing.data) return")
  })
})

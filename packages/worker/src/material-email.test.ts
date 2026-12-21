import { describe, expect, it, vi } from 'vitest'
import { buildMaterialReadyEmailHtml, dispatchMaterialEmails, materialAccessToken, materialAccessTokenHash } from './material-email.js'
import type { WorkerClient } from './pipeline.js'
import type { TransactionalEmail, TransactionalEmailProvider } from './transactional-email.js'

const env = { materialLinkSecret: 'x'.repeat(32), siteUrl: 'https://paperbond.jjmowlab.com', emailFrom: '紙屬英文 <noreply@example.com>' }

function clientWithClaims(claims: unknown[]): WorkerClient {
  return {
    rpc: vi.fn(async (name: string) => ({ data: name === 'worker_claim_material_email_deliveries' ? claims : true, error: null })),
    storage: { from: vi.fn() as never },
  }
}

describe('material release email dispatcher', () => {
  it('derives a stable opaque token and stores only its hash', () => {
    const token = materialAccessToken('delivery-1', env.materialLinkSecret)
    expect(token).toHaveLength(43)
    expect(token).toBe(materialAccessToken('delivery-1', env.materialLinkSecret))
    expect(materialAccessTokenHash(token)).toMatch(/^[0-9a-f]{64}$/)
    expect(materialAccessTokenHash(token)).not.toContain('delivery-1')
  })

  it('sends one attachment-free email with the required CTA and provider-neutral idempotency key', async () => {
    const client = clientWithClaims([{ delivery_id: 'delivery-1', material_id: 'm1', parent_id: 'p1', child_id: 'c1', recipient_email: 'login@example.com', attempt_count: 1 }])
    let message: TransactionalEmail | undefined
    const provider: TransactionalEmailProvider = { send: vi.fn(async (input) => { message = input; return { messageId: 'smtp-message-1' } }) }
    await expect(dispatchMaterialEmails(client, 'worker-1', env, provider)).resolves.toEqual({ claimed: 1, sent: 1, failed: 0 })
    expect(provider.send).toHaveBeenCalledWith(expect.objectContaining({
      to: 'login@example.com', idempotencyKey: 'material-ready/delivery-1',
    }))
    expect(message).not.toHaveProperty('attachments')
    expect(message?.html).toContain('查看本週教材')
    expect(message?.html).toContain('今天先安排約 10 分鐘，可分次完成')
    expect(message?.html).not.toContain('.pdf')
    expect(client.rpc).toHaveBeenCalledWith('worker_complete_material_email_delivery', expect.objectContaining({ p_provider_message_id: 'smtp-message-1' }))
  })

  it('records SMTP/API failure without touching material release state', async () => {
    const client = clientWithClaims([{ delivery_id: 'delivery-2', material_id: 'm2', parent_id: 'p1', child_id: 'c1', recipient_email: 'login@example.com', attempt_count: 2 }])
    const result = await dispatchMaterialEmails(client, 'worker-1', env, { send: async () => { throw new Error('temporary SMTP failure') } })
    expect(result).toEqual({ claimed: 1, sent: 0, failed: 1 })
    expect(client.rpc).toHaveBeenCalledWith('worker_fail_material_email_delivery', expect.objectContaining({ p_delivery_id: 'delivery-2' }))
    expect(client.rpc).not.toHaveBeenCalledWith('worker_complete_generation_job', expect.anything())
  })

  it('keeps the provisioned token when SMTP accepts but recording success fails', async () => {
    const client = clientWithClaims([{ delivery_id: 'delivery-3', material_id: 'm3', parent_id: 'p1', child_id: 'c1', recipient_email: 'login@example.com', attempt_count: 1 }])
    vi.mocked(client.rpc).mockImplementation(async (name: string) => {
      if (name === 'worker_claim_material_email_deliveries') return { data: [{ delivery_id: 'delivery-3', material_id: 'm3', parent_id: 'p1', child_id: 'c1', recipient_email: 'login@example.com', attempt_count: 1 }], error: null }
      if (name === 'worker_complete_material_email_delivery') return { data: null, error: { message: 'connection lost' } }
      return { data: true, error: null }
    })
    const provider = { send: vi.fn(async () => ({ messageId: 'accepted-by-smtp' })) }

    await expect(dispatchMaterialEmails(client, 'worker-1', env, provider)).resolves.toEqual({ claimed: 1, sent: 0, failed: 1 })
    expect(provider.send).toHaveBeenCalledOnce()
    expect(client.rpc).toHaveBeenCalledWith('worker_set_material_email_token', expect.objectContaining({ p_delivery_id: 'delivery-3' }))
    expect(client.rpc).not.toHaveBeenCalledWith('worker_fail_material_email_delivery', expect.anything())
  })

  it('renders minimal transactional content', () => {
    const html = buildMaterialReadyEmailHtml('https://example.com/material?t=secret')
    expect(html).toContain('孩子的本週教材已經完成，可以開始使用。')
    expect(html).toContain('你也可以登入紙屬英文查看過去教材與學習紀錄。')
  })

  it('sends both SMTP email and LINE push when a real email parent has an active LINE binding', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))
    try {
      const client = {
        rpc: vi.fn(async (name: string) => {
          if (name === 'worker_claim_material_email_deliveries') {
            return { data: [{ delivery_id: 'delivery-line-1', material_id: 'm4', parent_id: 'p1', child_id: 'c1', recipient_email: 'parent@example.com', attempt_count: 1 }], error: null }
          }
          if (name === 'worker_get_parent_line_binding') {
            return { data: [{ line_user_id: 'U123456', is_friend: true, unfollowed_at: null }], error: null }
          }
          return { data: true, error: null }
        }),
        storage: { from: vi.fn() as never },
      }
      const provider: TransactionalEmailProvider = { send: vi.fn(async () => ({ messageId: 'smtp-both-1' })) }

      const result = await dispatchMaterialEmails(client, 'worker-1', { ...env, lineAccessToken: 'line-token' }, provider)
      expect(result).toEqual({ claimed: 1, sent: 1, failed: 0 })
      expect(provider.send).toHaveBeenCalledOnce()
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://api.line.me/v2/bot/message/push',
        expect.objectContaining({ method: 'POST' }),
      )
      expect(client.rpc).toHaveBeenCalledWith('worker_record_material_line_push_result', {
        p_delivery_id: 'delivery-line-1',
        p_status: 'sent',
        p_error: null,
      })
      const body = String(fetchSpy.mock.calls[0]?.[1]?.body ?? '')
      expect(body).toContain('U123456')
      expect(body).not.toContain('openExternalBrowser=1')
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('skips SMTP and delivers via LINE push for synthetic LINE-only emails', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))
    try {
      const client = {
        rpc: vi.fn(async (name: string) => {
          if (name === 'worker_claim_material_email_deliveries') {
            return { data: [{ delivery_id: 'delivery-line-2', material_id: 'm5', parent_id: 'p2', child_id: 'c2', recipient_email: 'line_0123456789abcdef@line.paperbond.internal', attempt_count: 1 }], error: null }
          }
          if (name === 'worker_get_parent_line_binding') {
            return { data: [{ line_user_id: 'U999999', is_friend: true, unfollowed_at: null }], error: null }
          }
          return { data: true, error: null }
        }),
        storage: { from: vi.fn() as never },
      }
      const provider: TransactionalEmailProvider = { send: vi.fn(async () => ({ messageId: 'should-not-send' })) }

      const result = await dispatchMaterialEmails(client, 'worker-1', { ...env, lineAccessToken: 'line-token' }, provider)
      expect(result).toEqual({ claimed: 1, sent: 1, failed: 0 })
      expect(provider.send).not.toHaveBeenCalled()
      expect(fetchSpy).toHaveBeenCalledOnce()
      expect(client.rpc).toHaveBeenCalledWith('worker_record_material_line_push_result', {
        p_delivery_id: 'delivery-line-2',
        p_status: 'sent',
        p_error: null,
      })
      expect(client.rpc).toHaveBeenCalledWith('worker_complete_material_email_delivery', expect.objectContaining({ p_provider_message_id: 'line-push' }))
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('skips SMTP and fails cleanly when synthetic LINE email has no deliverable LINE binding', async () => {
    const client = {
      rpc: vi.fn(async (name: string) => {
        if (name === 'worker_claim_material_email_deliveries') {
          return { data: [{ delivery_id: 'delivery-line-3', material_id: 'm6', parent_id: 'p3', child_id: 'c3', recipient_email: 'line_fedcba9876543210@line.paperbond.internal', attempt_count: 1 }], error: null }
        }
        if (name === 'worker_get_parent_line_binding') {
          return { data: [{ line_user_id: 'U000000', is_friend: false, unfollowed_at: '2026-12-19T00:00:00Z' }], error: null }
        }
        return { data: true, error: null }
      }),
      storage: { from: vi.fn() as never },
    }
    const provider: TransactionalEmailProvider = { send: vi.fn(async () => ({ messageId: 'should-not-send' })) }

    const result = await dispatchMaterialEmails(client, 'worker-1', { ...env, lineAccessToken: 'line-token' }, provider)
    expect(result).toEqual({ claimed: 1, sent: 0, failed: 1 })
    expect(provider.send).not.toHaveBeenCalled()
    expect(client.rpc).toHaveBeenCalledWith('worker_record_material_line_push_result', {
      p_delivery_id: 'delivery-line-3',
      p_status: 'skipped',
      p_error: 'no_deliverable_line_binding_for_synthetic_email',
    })
    expect(client.rpc).toHaveBeenCalledWith('worker_fail_material_email_delivery', expect.objectContaining({
      p_delivery_id: 'delivery-line-3',
      p_max_attempts: 1,
    }))
  })

  it('records line_push_status failed when SMTP succeeds but LINE push fails', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('bad request', { status: 400 }))
    try {
      const client = {
        rpc: vi.fn(async (name: string) => {
          if (name === 'worker_claim_material_email_deliveries') {
            return { data: [{ delivery_id: 'delivery-line-4', material_id: 'm7', parent_id: 'p4', child_id: 'c4', recipient_email: 'parent@example.com', attempt_count: 1 }], error: null }
          }
          if (name === 'worker_get_parent_line_binding') {
            return { data: [{ line_user_id: 'U444444', is_friend: true, unfollowed_at: null }], error: null }
          }
          return { data: true, error: null }
        }),
        storage: { from: vi.fn() as never },
      }
      const provider: TransactionalEmailProvider = { send: vi.fn(async () => ({ messageId: 'smtp-ok-line-fail' })) }

      const result = await dispatchMaterialEmails(client, 'worker-1', { ...env, lineAccessToken: 'line-token' }, provider)
      expect(result).toEqual({ claimed: 1, sent: 1, failed: 0 })
      expect(client.rpc).toHaveBeenCalledWith('worker_record_material_line_push_result', expect.objectContaining({
        p_delivery_id: 'delivery-line-4',
        p_status: 'failed',
      }))
      expect(client.rpc).toHaveBeenCalledWith('worker_complete_material_email_delivery', expect.objectContaining({
        p_provider_message_id: 'smtp-ok-line-fail',
      }))
    } finally {
      fetchSpy.mockRestore()
    }
  })
})

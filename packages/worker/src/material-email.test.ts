import { describe, expect, it, vi } from 'vitest'
import {
  buildMaterialReadyEmailHtml,
  dispatchMaterialEmails,
  evaluateNotificationWindow,
  isWithinNotificationWindow,
  materialAccessToken,
  materialAccessTokenHash,
  nextNotificationWindowStart,
} from './material-email.js'
import { evaluatePostPublishDispatch } from './notification-window.js'
import type { WorkerClient } from './pipeline.js'
import type { TransactionalEmail, TransactionalEmailProvider } from './transactional-email.js'

const env = { materialLinkSecret: 'x'.repeat(32), siteUrl: 'https://paperbond.jjmowlab.com', emailFrom: '紙屬英文 <noreply@example.com>' }
const DAYTIME_TAIPEI = new Date('2026-12-25T04:00:00.000Z') // 2026-12-25T12:00:00+08:00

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
    await expect(dispatchMaterialEmails(client, 'worker-1', env, provider, 10, { now: DAYTIME_TAIPEI })).resolves.toEqual({ claimed: 1, sent: 1, failed: 0 })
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
    const result = await dispatchMaterialEmails(client, 'worker-1', env, { send: async () => { throw new Error('temporary SMTP failure') } }, 10, { now: DAYTIME_TAIPEI })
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

    await expect(dispatchMaterialEmails(client, 'worker-1', env, provider, 10, { now: DAYTIME_TAIPEI })).resolves.toEqual({ claimed: 1, sent: 0, failed: 1 })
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

      const result = await dispatchMaterialEmails(client, 'worker-1', { ...env, lineAccessToken: 'line-token' }, provider, 10, { now: DAYTIME_TAIPEI })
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

      const result = await dispatchMaterialEmails(client, 'worker-1', { ...env, lineAccessToken: 'line-token' }, provider, 10, { now: DAYTIME_TAIPEI })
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

    const result = await dispatchMaterialEmails(client, 'worker-1', { ...env, lineAccessToken: 'line-token' }, provider, 10, { now: DAYTIME_TAIPEI })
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

      const result = await dispatchMaterialEmails(client, 'worker-1', { ...env, lineAccessToken: 'line-token' }, provider, 10, { now: DAYTIME_TAIPEI })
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

describe('Asia/Taipei quiet-hours notification window', () => {
  it('enforces exact 07:30-21:30 Asia/Taipei boundaries and nextWindowAt calculation', () => {
    const beforeOpen = new Date('2026-12-24T23:29:59.000Z') // 07:29:59+08:00
    expect(isWithinNotificationWindow(beforeOpen)).toBe(false)
    expect(nextNotificationWindowStart(beforeOpen).toISOString()).toBe('2026-12-24T23:30:00.000Z')
    expect(evaluateNotificationWindow(beforeOpen)).toEqual({
      withinWindow: false,
      timezone: 'Asia/Taipei',
      window: '07:30-21:30',
      taipeiTime: '2026-12-25T07:29:59+08:00',
      nextWindowAt: '2026-12-24T23:30:00.000Z',
    })

    const atOpen = new Date('2026-12-24T23:30:00.000Z') // 07:30:00+08:00
    expect(isWithinNotificationWindow(atOpen)).toBe(true)
    expect(evaluateNotificationWindow(atOpen)).toEqual({
      withinWindow: true,
      timezone: 'Asia/Taipei',
      window: '07:30-21:30',
      taipeiTime: '2026-12-25T07:30:00+08:00',
      nextWindowAt: null,
    })

    const beforeClose = new Date('2026-12-25T13:29:59.000Z') // 21:29:59+08:00
    expect(isWithinNotificationWindow(beforeClose)).toBe(true)

    const atClose = new Date('2026-12-25T13:30:00.000Z') // 21:30:00+08:00
    expect(isWithinNotificationWindow(atClose)).toBe(false)
    expect(nextNotificationWindowStart(atClose).toISOString()).toBe('2026-12-25T23:30:00.000Z')

    const afterMidnight = new Date('2026-12-25T16:15:00.000Z') // 2026-12-26T00:15:00+08:00
    expect(isWithinNotificationWindow(afterMidnight)).toBe(false)
    expect(nextNotificationWindowStart(afterMidnight).toISOString()).toBe('2026-12-25T23:30:00.000Z')

    const yearRollover = new Date('2026-12-31T15:45:00.000Z') // 2026-12-31T23:45:00+08:00
    expect(isWithinNotificationWindow(yearRollover)).toBe(false)
    expect(nextNotificationWindowStart(yearRollover).toISOString()).toBe('2026-12-31T23:30:00.000Z')
  })

  it('evaluates post-publish immediate dispatch only during awake hours with published materials', () => {
    expect(evaluatePostPublishDispatch({
      claimed: 2,
      results: [{ status: 'completed' }, { status: 'technical_failed' }],
    }, DAYTIME_TAIPEI)).toMatchObject({
      withinWindow: true,
      publishedCount: 1,
      shouldTriggerDispatch: true,
    })

    expect(evaluatePostPublishDispatch({
      claimed: 1,
      results: [{ status: 'delivered_with_quality_override' }],
    }, DAYTIME_TAIPEI)).toMatchObject({
      withinWindow: true,
      publishedCount: 1,
      shouldTriggerDispatch: true,
    })

    expect(evaluatePostPublishDispatch({
      claimed: 1,
      results: [{ status: 'technical_failed' }, { status: 'quality_rejected' }],
    }, DAYTIME_TAIPEI)).toMatchObject({
      withinWindow: true,
      publishedCount: 0,
      shouldTriggerDispatch: false,
    })

    expect(evaluatePostPublishDispatch(null, DAYTIME_TAIPEI)).toMatchObject({
      withinWindow: true,
      publishedCount: 0,
      shouldTriggerDispatch: false,
    })

    const quietNight = new Date('2026-12-25T16:30:00.000Z') // 2026-12-26T00:30:00+08:00
    expect(evaluatePostPublishDispatch({
      claimed: 1,
      results: [{ status: 'completed' }],
    }, quietNight)).toMatchObject({
      withinWindow: false,
      publishedCount: 1,
      shouldTriggerDispatch: false,
    })
  })

  it('skips claiming, email, and LINE push during quiet hours without touching the database', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    try {
      for (const quietAt of [
        new Date('2026-12-25T16:30:00.000Z'), // 00:30+08:00
        new Date('2026-12-24T23:29:00.000Z'), // 07:29+08:00
        new Date('2026-12-25T13:30:00.000Z'), // 21:30+08:00
      ]) {
        const client = clientWithClaims([{ delivery_id: 'delivery-q1', material_id: 'm1', parent_id: 'p1', child_id: 'c1', recipient_email: 'parent@example.com', attempt_count: 1 }])
        const provider: TransactionalEmailProvider = { send: vi.fn(async () => ({ messageId: 'should-not-send' })) }

        const result = await dispatchMaterialEmails(client, 'worker-1', { ...env, lineAccessToken: 'line-token' }, provider, 10, { now: quietAt })
        expect(result.claimed).toBe(0)
        expect(result.sent).toBe(0)
        expect(result.failed).toBe(0)
        expect(result.skippedQuietHours).toBe(true)
        expect(result.nextWindowAt).toBeTruthy()
        expect(client.rpc).not.toHaveBeenCalled()
        expect(provider.send).not.toHaveBeenCalled()
        expect(fetchSpy).not.toHaveBeenCalled()
      }
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('dispatches during quiet hours when ignoreQuietHours is true and at exact 07:30 morning flush', async () => {
    const quietNight = new Date('2026-12-25T16:30:00.000Z') // 00:30+08:00
    const clientNight = clientWithClaims([{ delivery_id: 'delivery-override', material_id: 'm1', parent_id: 'p1', child_id: 'c1', recipient_email: 'login@example.com', attempt_count: 1 }])
    const providerNight: TransactionalEmailProvider = { send: vi.fn(async () => ({ messageId: 'smtp-override' })) }
    await expect(dispatchMaterialEmails(clientNight, 'worker-1', env, providerNight, 10, {
      now: quietNight,
      ignoreQuietHours: true,
    })).resolves.toEqual({ claimed: 1, sent: 1, failed: 0 })
    expect(providerNight.send).toHaveBeenCalledOnce()

    const morningFlush = new Date('2026-12-24T23:30:00.000Z') // 07:30:00+08:00
    const clientMorning = clientWithClaims([{ delivery_id: 'delivery-morning', material_id: 'm2', parent_id: 'p1', child_id: 'c1', recipient_email: 'login@example.com', attempt_count: 1 }])
    const providerMorning: TransactionalEmailProvider = { send: vi.fn(async () => ({ messageId: 'smtp-morning' })) }
    await expect(dispatchMaterialEmails(clientMorning, 'worker-1', env, providerMorning, 10, {
      now: morningFlush,
    })).resolves.toEqual({ claimed: 1, sent: 1, failed: 0 })
    expect(providerMorning.send).toHaveBeenCalledOnce()
  })
})

describe('Enriched parent & child dual-track LINE push notifications', () => {
  it('pushes dedicated Child LINE study card and 2-button Parent LINE confirmation card with real metadata', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))
    try {
      const client = {
        rpc: vi.fn(async (name: string) => {
          if (name === 'worker_claim_material_email_deliveries') {
            return {
              data: [{
                delivery_id: 'delivery-dual-1',
                material_id: 'm-dual-1',
                parent_id: 'p1',
                child_id: 'c1',
                recipient_email: 'line_0123456789abcdef@line.paperbond.internal',
                attempt_count: 1,
              }],
              error: null,
            }
          }
          if (name === 'worker_get_material_notification_context') {
            return {
              data: [{
                child_name: '小明',
                week_number: 3,
                title: 'Why F1 Pit Stops Take 2 Seconds',
                personalization_reasons: ['上次答對率提升，這週加長閱讀段落', 'internal feedbackMissing=false token'],
                estimated_minutes: 12,
                serial_episode_number: 2,
                serial_arc_title_zh: '賽車場上的秘密',
                exam_sprint_active: true,
                exam_label: '第二次段考',
                parent_line_user_id: 'U_PARENT_1',
                parent_line_is_friend: true,
                parent_line_unfollowed_at: null,
                child_line_user_id: 'U_CHILD_1',
                child_line_is_friend: true,
                child_line_unfollowed_at: null,
              }],
              error: null,
            }
          }
          return { data: true, error: null }
        }),
        storage: { from: vi.fn() as never },
      }
      const provider: TransactionalEmailProvider = { send: vi.fn(async () => ({ messageId: 'unused' })) }

      const result = await dispatchMaterialEmails(
        client,
        'worker-1',
        { ...env, lineAccessToken: 'line-token' },
        provider,
        10,
        { now: DAYTIME_TAIPEI },
      )
      expect(result).toEqual({ claimed: 1, sent: 1, failed: 0 })
      expect(fetchSpy).toHaveBeenCalledTimes(2)

      expect(client.rpc).toHaveBeenCalledWith('service_issue_child_line_access_token', expect.objectContaining({
        p_child_id: 'c1',
        p_line_user_id: 'U_CHILD_1',
        p_material_id: 'm-dual-1',
        p_token_hash: expect.stringMatching(/^[0-9a-f]{64}$/),
      }))
      expect(client.rpc).toHaveBeenCalledWith('worker_record_child_line_push_result', {
        p_delivery_id: 'delivery-dual-1',
        p_status: 'sent',
        p_error: null,
      })

      const childPushBody = String(fetchSpy.mock.calls[0]?.[1]?.body ?? '')
      expect(childPushBody).toContain('U_CHILD_1')
      expect(childPushBody).toContain('/study/m-dual-1?t=')
      expect(childPushBody).toContain('Why F1 Pit Stops Take 2 Seconds')
      expect(childPushBody).toContain('開始寫本週教材')
      expect(childPushBody).not.toContain('/dashboard')

      const parentPushBody = String(fetchSpy.mock.calls[1]?.[1]?.body ?? '')
      expect(parentPushBody).toContain('U_PARENT_1')
      expect(parentPushBody).toContain('已同步送到 小明 的 LINE')
      expect(parentPushBody).toContain('上次答對率提升，這週加長閱讀段落')
      expect(parentPushBody).not.toContain('feedbackMissing')
      expect(parentPushBody).toContain('前往家長總覽')
      expect(parentPushBody).toContain('查看教材與家長資訊')
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('keeps parent notification working and shows bind-child button when child LINE push fails or is unbound', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const body = String(init?.body ?? '')
      if (body.includes('U_CHILD_FAIL')) {
        return new Response('blocked', { status: 400 })
      }
      return new Response('{}', { status: 200 })
    })
    try {
      const client = {
        rpc: vi.fn(async (name: string) => {
          if (name === 'worker_claim_material_email_deliveries') {
            return {
              data: [{
                delivery_id: 'delivery-dual-2',
                material_id: 'm-dual-2',
                parent_id: 'p1',
                child_id: 'c1',
                recipient_email: 'parent@example.com',
                attempt_count: 1,
              }],
              error: null,
            }
          }
          if (name === 'worker_get_material_notification_context') {
            return {
              data: [{
                child_name: '小華',
                week_number: 2,
                title: 'Ocean Plastics',
                personalization_reasons: ['配合學校進度練習比較級'],
                estimated_minutes: 15,
                serial_episode_number: null,
                serial_arc_title_zh: null,
                exam_sprint_active: false,
                exam_label: null,
                parent_line_user_id: 'U_PARENT_2',
                parent_line_is_friend: true,
                parent_line_unfollowed_at: null,
                child_line_user_id: 'U_CHILD_FAIL',
                child_line_is_friend: true,
                child_line_unfollowed_at: null,
              }],
              error: null,
            }
          }
          return { data: true, error: null }
        }),
        storage: { from: vi.fn() as never },
      }
      const provider: TransactionalEmailProvider = { send: vi.fn(async () => ({ messageId: 'smtp-ok' })) }

      const result = await dispatchMaterialEmails(
        client,
        'worker-1',
        { ...env, lineAccessToken: 'line-token' },
        provider,
        10,
        { now: DAYTIME_TAIPEI },
      )
      expect(result).toEqual({ claimed: 1, sent: 1, failed: 0 })
      expect(provider.send).toHaveBeenCalledOnce()
      expect(client.rpc).toHaveBeenCalledWith('worker_record_child_line_push_result', expect.objectContaining({
        p_delivery_id: 'delivery-dual-2',
        p_status: 'failed',
      }))

      const parentPushBody = String(fetchSpy.mock.calls[1]?.[1]?.body ?? '')
      expect(parentPushBody).toContain('綁定孩子 LINE 自動送')
      expect(parentPushBody).toContain('Ocean Plastics')
    } finally {
      fetchSpy.mockRestore()
    }
  })
})

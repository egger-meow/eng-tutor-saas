import { createHmac } from 'node:crypto'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

// Signed synthetic callbacks through both real Edge entry points. No external transport.
vi.mock('jsr:@supabase/functions-js/edge-runtime.d.ts', () => ({}))
vi.mock('npm:@supabase/supabase-js@2.57.4', () =>
  createRequire(resolve('apps/web/package.json'))('@supabase/supabase-js'),
)
const env = {
  SUPABASE_URL: 'https://example.test',
  SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service',
  LINE_MSG_CHANNEL_SECRET: 'line-secret',
  LINE_MSG_CHANNEL_ACCESS_TOKEN: 'line-token',
  PADDLE_WEBHOOK_SECRET: 'payment-secret',
  PADDLE_STANDARD_PRICE_ID: 'pri_monthly',
  PADDLE_ANNUAL_PRICE_ID: 'pri_annual',
}
type Handler = (request: Request) => Promise<Response>
const handlers: Handler[] = []
const preference = vi.fn<(request: Request) => Response>()
const requestWeek2 = vi.fn<(request: Request) => Response>()
const replies: string[] = []

beforeAll(async () => {
  vi.stubGlobal('Deno', {
    env: { get: (key: keyof typeof env) => env[key] },
    serve: (handler: Handler) => handlers.push(handler),
  })
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init)
    const url = new URL(req.url)
    if (url.href === 'https://api.line.me/v2/bot/message/reply') {
      replies.push((await req.json()).messages[0].text)
      return Response.json({})
    }
    if (url.origin !== env.SUPABASE_URL) throw new Error('Unexpected transport')
    switch (url.pathname) {
      case '/rest/v1/parent_line_bindings':
        return req.method === 'PATCH' ? preference(req) : Response.json([{ parent_id: 'parent' }])
      case '/rest/v1/child_line_bindings':
      case '/rest/v1/line_chat_states':
        return Response.json([])
      case '/rest/v1/subscriptions':
        if (url.searchParams.get('child_id') !== 'eq.child'
          || url.searchParams.get('provider') !== 'eq.paddle'
          || url.searchParams.get('provider_subscription_id') !== 'eq.sub_test') throw Error('Unexpected legacy subscription')
        return Response.json([{ id: 'legacy' }])
      case '/rest/v1/rpc/process_paddle_subscription_event_v2':
        return Response.json([{ processed: true }])
      case '/rest/v1/rpc/service_auto_request_week2_on_paid_activation':
        return requestWeek2(req)
      default: throw new Error('Unexpected fixture request')
    }
  })
  await import('../line-webhook/index')
  await import('../paddle-webhook/index')
})
afterAll(() => vi.unstubAllGlobals())

async function line(text: string) {
  const body = JSON.stringify({ events: [{
    type: 'message', source: { userId: 'line-user' }, replyToken: 'reply',
    message: { type: 'text', text },
  }] })
  const signature = createHmac('sha256', env.LINE_MSG_CHANNEL_SECRET).update(body).digest('base64')
  const response = await handlers[0](new Request('https://example.test/line', {
    method: 'POST', body, headers: { 'x-line-signature': signature },
  }))
  expect(response.status).toBe(200)
  return replies.pop()
}

describe('family webhook delivery', () => {
  it('confirms stop and resume only for the matching binding and stored value', async () => {
    for (const optOut of [true, false]) {
      preference.mockReturnValueOnce(Response.json({ nudge_opt_out: optOut }))
      expect(await line(optOut ? '停止提醒' : '開啟提醒')).toContain(optOut ? '已關閉' : '已恢復')
      const [patch] = preference.mock.lastCall!
      const filter = new URL(patch.url).searchParams
      expect(filter.get('parent_id')).toBe('eq.parent')
      expect(filter.get('line_user_id')).toBe('eq.line-user')
      expect(await patch.json()).toEqual({ nudge_opt_out: optOut })
    }
    for (const result of [Response.json(null), Response.json({ nudge_opt_out: false }), Response.json({}, { status: 403 })]) {
      preference.mockReturnValueOnce(result)
      expect(await line('停止提醒')).toContain('無法確認')
    }
  })

  it('keeps an unsuccessful follow-up request retryable after subscription activation', async () => {
    const body = JSON.stringify({
      event_id: 'evt_test', event_type: 'subscription.activated', occurred_at: new Date().toISOString(),
      data: { id: 'sub_test', customer_id: 'customer', status: 'active', custom_data: { child_id: 'child' },
        items: [{ quantity: 1, price: { id: 'pri_monthly',
          unit_price: { amount: '14900', currency_code: 'TWD' },
          billing_cycle: { interval: 'month', frequency: 1 } } }] },
    })
    const ts = Math.floor(Date.now() / 1000)
    const digest = createHmac('sha256', env.PADDLE_WEBHOOK_SECRET).update(ts + ':' + body).digest('hex')
    const deliver = () => handlers[1](new Request('https://example.test/payment', {
      method: 'POST', body, headers: { 'paddle-signature': 'ts=' + ts + ';h1=' + digest },
    }))
    requestWeek2.mockReturnValueOnce(Response.json({ message: 'temporary' }, { status: 500 }))
    expect((await deliver()).status).toBe(503)
    for (const reason of ['ALREADY_REQUESTED', 'NO_SUBMITTED_WEEK1', 'MONTHLY_LIMIT']) {
      requestWeek2.mockReturnValueOnce(Response.json({ auto_requested: false, reason }))
      expect((await deliver()).status).toBe(200)
    }
    expect(await requestWeek2.mock.lastCall![0].json()).toEqual({ p_child_id: 'child' })
  })
})

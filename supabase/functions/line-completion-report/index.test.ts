import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// Run the Edge entry point with the workspace's Supabase client. All network
// traffic, including the outbound LINE call, is intercepted below.
vi.mock('jsr:@supabase/functions-js/edge-runtime.d.ts', () => ({}))
vi.mock('npm:@supabase/supabase-js@2.57.4', () =>
  createRequire(resolve('apps/web/package.json'))('@supabase/supabase-js'),
)

const materialId = '52e473bb-4916-42f7-ac88-610750a0e383'
const env = {
  SUPABASE_URL: 'https://example.test',
  SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service',
  LINE_MSG_CHANNEL_ACCESS_TOKEN: 'synthetic-line',
}
let handle: (request: Request) => Promise<Response>
const push = vi.fn<(request: Request) => Response>()
let parent: string
let isFriend: boolean
let submission: Response
let query: URLSearchParams

async function report() {
  const response = await handle(new Request('https://example.test/functions/v1/line-completion-report', {
    method: 'POST',
    headers: { authorization: 'Bearer synthetic-parent' },
    body: JSON.stringify({ materialId }),
  }))
  return [response.status, await response.json()]
}

beforeAll(async () => {
  vi.stubGlobal('Deno', {
    env: { get: (key: keyof typeof env) => env[key] },
    serve: (handler: typeof handle) => { handle = handler },
  })
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    if (url.href === 'https://api.line.me/v2/bot/message/push') return push(request)
    if (url.origin !== env.SUPABASE_URL) throw new Error('Unexpected destination')
    switch (url.pathname) {
      case '/auth/v1/user':
        return Response.json({ id: 'parent' })
      case '/rest/v1/materials':
        return Response.json([{
          id: materialId, child_id: 'child',
          children: { id: 'child', display_name: '小明', parent_id: parent },
          generation_summary: { title: 'The Last Shot' },
        }])
      case '/rest/v1/parent_line_bindings':
        return Response.json([{ line_user_id: 'recipient', is_friend: isFriend, unfollowed_at: null }])
      case '/rest/v1/student_material_submissions':
        query = url.searchParams
        return submission.clone()
      case '/rest/v1/child_material_reflections':
        return Response.json([])
      case '/rest/v1/child_weekly_learning_snapshots':
        return Response.json([])
      case '/rest/v1/rpc/service_has_followup_entitlement':
        return Response.json(true)
      default:
        throw new Error('Unexpected request')
    }
  })
  await import('./index')
})

beforeEach(() => {
  push.mockReset().mockReturnValue(Response.json({}))
  parent = 'parent'
  isFriend = true
  submission = Response.json([{
    submitted_at: new Date().toISOString(),
    results: ['correct', 'correct', 'incorrect', 'open_review', 'unanswered'].map(status => ({ status })),
  }])
})
afterAll(() => vi.unstubAllGlobals())

describe('LINE completion report delivery', () => {
  it('reads the child’s stored results, reports the four outcomes and links to that packet', async () => {
    expect(await report()).toEqual([200, { status: 'sent' }])
    expect(query.get('select')).toBe('submitted_at,results,submitted_via,flagged_question_ids')
    expect(query.get('child_id')).toBe('eq.child')
    expect(query.get('material_id')).toBe('eq.' + materialId)
    const request = push.mock.calls[0][0]
    expect(request.headers.get('X-Line-Retry-Key')).toBe(materialId)
    const { to, messages: [message] } = await request.json()
    expect(to).toBe('recipient')
    expect(message.altText).toContain('小明 完成了《The Last Shot》｜答對 2 題、待複習 1 題')
    const contents = JSON.stringify(message.contents)
    expect(contents).toContain('未作答')
    expect(contents).toContain('寫作題（對照參考答案）')
    expect(contents).toContain('/materials/' + materialId + '#results')
    expect(contents).not.toContain('openExternalBrowser=1')
  })

  it('recognizes a retry accepted earlier, but reports other provider errors without leaking details', async () => {
    push.mockReturnValueOnce(new Response('', { status: 409, headers: { 'x-line-accepted-request-id': 'previous' } }))
    expect(await report()).toEqual([200, { status: 'sent' }])
    push.mockReturnValueOnce(new Response('private error', { status: 409 }))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(await report()).toEqual([502, { status: 'failed', reason: 'line_push_failed' }])
    } finally {
      log.mockRestore()
    }
    expect(push.mock.calls.map(([r]) => r.headers.get('X-Line-Retry-Key'))).toEqual([materialId, materialId])
  })

  it('distinguishes a database error from a missing or expired submission', async () => {
    submission = Response.json({ message: 'column does not exist' }, { status: 400 })
    expect(await report()).toEqual([503, { error: 'submission_lookup_failed' }])
    submission = Response.json([])
    expect(await report()).toEqual([200, { status: 'skipped', reason: 'submission_not_found' }])
    submission = Response.json([{ submitted_at: new Date(Date.now() - 86400000).toISOString(), results: [] }])
    expect(await report()).toEqual([200, { status: 'skipped', reason: 'submission_expired' }])
    expect(push).not.toHaveBeenCalled()
  })

  it('does not notify for a different family or an account that is no longer a friend', async () => {
    parent = 'other'
    expect(await report()).toEqual([403, { error: 'forbidden' }])
    parent = 'parent'
    isFriend = false
    expect(await report()).toEqual([200, { status: 'skipped', reason: 'line_not_deliverable' }])
    expect(push).not.toHaveBeenCalled()
  })
})
